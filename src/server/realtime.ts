import { WebSocketServer, WebSocket } from 'ws';
import type { Server } from 'node:http';
import { and, eq, gt } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { loginSessions, profiles } from '../db/schema.ts';

interface AuthedSocket extends WebSocket {
  userId?: number;
  isAlive?: boolean;
}

const clientsByUser = new Map<number, Set<AuthedSocket>>();

export function setupRealtimeServer(httpServer: Server) {
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

  wss.on('connection', (ws: AuthedSocket) => {
    ws.isAlive = true;
    ws.on('pong', () => {
      ws.isAlive = true;
    });

    ws.on('message', async (raw) => {
      try {
        const msg = JSON.parse(String(raw));
        if (msg.type === 'auth' && typeof msg.token === 'string') {
          const token = msg.token.replace(/^Bearer\s+/i, '').trim();
          let userId: number | null = null;

          if (token.startsWith('tn_')) {
            const rows = await db
              .select({ userId: loginSessions.userId })
              .from(loginSessions)
              .where(
                and(
                  eq(loginSessions.sessionToken, token),
                  eq(loginSessions.isActive, true),
                  gt(loginSessions.expiresAt, new Date()),
                ),
              )
              .limit(1);
            userId = rows[0]?.userId ?? null;
          } else {
            const decoded = await adminAuth.verifyIdToken(token);
            const rows = await db
              .select({ id: profiles.id })
              .from(profiles)
              .where(eq(profiles.uid, decoded.uid))
              .limit(1);
            userId = rows[0]?.id ?? null;
          }

          if (userId) {
            ws.userId = userId;
            if (!clientsByUser.has(userId)) {
              clientsByUser.set(userId, new Set());
            }
            clientsByUser.get(userId)!.add(ws);
            ws.send(JSON.stringify({ type: 'auth:ok', userId }));
          } else {
            ws.send(JSON.stringify({ type: 'auth:error' }));
          }
        }
      } catch {
        // ignore malformed client messages
      }
    });

    ws.on('close', () => {
      if (ws.userId) {
        const set = clientsByUser.get(ws.userId);
        if (set) {
          set.delete(ws);
          if (set.size === 0) clientsByUser.delete(ws.userId);
        }
      }
    });
  });

  const interval = setInterval(() => {
    wss.clients.forEach((client) => {
      const s = client as AuthedSocket;
      if (s.isAlive === false) return s.terminate();
      s.isAlive = false;
      s.ping();
    });
  }, 30000);

  wss.on('close', () => clearInterval(interval));
  return wss;
}

export function emitToUser(userId: number, event: string, payload: unknown) {
  const set = clientsByUser.get(userId);
  if (!set) return;
  const serialized = JSON.stringify({ type: event, payload, ts: Date.now() });
  for (const ws of set) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(serialized);
    }
  }
}
