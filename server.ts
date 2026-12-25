import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { authRouter } from './src/server/routes/auth.ts';
import { communityRouter } from './src/server/routes/community.ts';
import { featuresRouter } from './src/server/routes/features.ts';
import { adminRouter } from './src/server/routes/admin.ts';
import { setupRealtimeServer } from './src/server/realtime.ts';
import { runSeed } from './src/db/seed.ts';

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(express.json({ limit: '2mb' }));

  // Security headers (no X-Frame-Options so AI Studio iframe works cleanly)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // API Routes
  app.use('/api/auth', authRouter);
  app.use('/api', communityRouter);
  app.use('/api', featuresRouter);
  app.use('/api/admin', adminRouter);

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'technova' });
  });

  // Attach Vite middleware in dev, or serve dist static build in production
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = http.createServer(app);
  setupRealtimeServer(server);

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`TECHNOVA server running on http://0.0.0.0:${PORT}`);
  });

  // Idempotent seed in background after boot (non-blocking, no startup probes if DB unavailable)
  setTimeout(() => {
    runSeed().catch((err) => {
      console.error('Background seed skipped:', err instanceof Error ? err.message : err);
    });
  }, 1500);
}

startServer().catch((err) => {
  console.error('Failed to start TECHNOVA server:', err);
  process.exit(1);
});
