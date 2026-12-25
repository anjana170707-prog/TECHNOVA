import type { Request, Response, NextFunction } from 'express';
import { and, eq, gt, sql } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { loginSessions, profiles, userLanguages } from '../db/schema.ts';

export type ProfileRow = typeof profiles.$inferSelect;

export interface AuthRequest extends Request {
  profile?: ProfileRow;
  sessionToken?: string;
}

export function sanitizeProfile(p: ProfileRow) {
  const { passwordHash: _removed, ...safe } = p;
  return safe;
}

async function ensureAdminIfEligible(email: string): Promise<string> {
  const bootstrapEmail = (process.env['ADMIN_BOOTSTRAP_EMAIL'] || 'anjana170707@gmail.com').toLowerCase();
  if (email.toLowerCase() === bootstrapEmail) {
    return 'admin';
  }
  const existingAdmins = await db
    .select({ id: profiles.id })
    .from(profiles)
    .where(eq(profiles.role, 'admin'))
    .limit(1);
  if (existingAdmins.length === 0) {
    return 'admin';
  }
  return 'free_user';
}

export async function upsertFirebaseProfile(
  uid: string,
  email: string,
  displayName?: string,
  photoURL?: string,
): Promise<ProfileRow> {
  const existing = await db.select().from(profiles).where(eq(profiles.uid, uid)).limit(1);
  if (existing[0]) {
    if (email && existing[0].email !== email) {
      const [updated] = await db
        .update(profiles)
        .set({ email, emailVerified: true, updatedAt: new Date() })
        .where(eq(profiles.id, existing[0].id))
        .returning();
      return updated;
    }
    return existing[0];
  }

  // Check if email matches an existing local profile and link uid safely
  if (email) {
    const byEmail = await db.select().from(profiles).where(eq(profiles.email, email.toLowerCase())).limit(1);
    if (byEmail[0]) {
      const [linked] = await db
        .update(profiles)
        .set({ uid, emailVerified: true, updatedAt: new Date() })
        .where(eq(profiles.id, byEmail[0].id))
        .returning();
      return linked;
    }
  }

  const baseUsername = (email.split('@')[0] || displayName || 'developer')
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, 20) || 'developer';

  let username = baseUsername;
  const taken = await db.select({ id: profiles.id }).from(profiles).where(eq(profiles.username, username)).limit(1);
  if (taken.length > 0) {
    username = `${baseUsername}_${Math.floor(1000 + Math.random() * 9000)}`;
  }

  const role = await ensureAdminIfEligible(email);
  const [created] = await db
    .insert(profiles)
    .values({
      uid,
      username,
      email: email.toLowerCase(),
      fullName: displayName || username,
      avatarUrl: photoURL || null,
      role,
      emailVerified: true,
      reputation: 10,
      membershipTier: 'free',
      preferredLanguage: 'en',
      theme: 'dark',
    })
    .onConflictDoNothing()
    .returning();

  if (created) {
    await db
      .insert(userLanguages)
      .values({ userId: created.id, language: 'en' })
      .onConflictDoNothing();
    return created;
  }

  const [fallback] = await db.select().from(profiles).where(eq(profiles.uid, uid)).limit(1);
  return fallback;
}

async function resolveAuth(req: AuthRequest): Promise<ProfileRow | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return null;
  }

  // 1. Check server-issued opaque session token
  if (token.startsWith('tn_')) {
    const now = new Date();
    const rows = await db
      .select({
        profile: profiles,
        session: loginSessions,
      })
      .from(loginSessions)
      .innerJoin(profiles, eq(loginSessions.userId, profiles.id))
      .where(
        and(
          eq(loginSessions.sessionToken, token),
          eq(loginSessions.isActive, true),
          gt(loginSessions.expiresAt, now),
        ),
      )
      .limit(1);

    if (rows[0]) {
      req.sessionToken = token;
      // Fire-and-forget update of lastActiveAt
      db.update(loginSessions)
        .set({ lastActiveAt: now })
        .where(eq(loginSessions.id, rows[0].session.id))
        .catch(() => {});
      return rows[0].profile;
    }
    return null;
  }

  // 2. Verify Firebase ID Token
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const email = decoded.email ?? `${decoded.uid}@firebase.local`;
    return await upsertFirebaseProfile(decoded.uid, email, decoded.name, decoded.picture);
  } catch {
    return null;
  }
}

export const optionalAuth = async (req: AuthRequest, _res: Response, next: NextFunction): Promise<void> => {
  try {
    const profile = await resolveAuth(req);
    if (profile && !profile.isSuspended) {
      req.profile = profile;
    }
  } catch (err) {
    console.error('optionalAuth error:', err);
  }
  next();
};

export const requireAuth = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const profile = await resolveAuth(req);
    if (!profile) {
      res.status(401).json({ error: 'Authentication required. Please sign in.' });
      return;
    }
    if (profile.isSuspended) {
      res.status(403).json({
        error: `Account suspended${profile.suspendedReason ? `: ${profile.suspendedReason}` : '.'}`,
      });
      return;
    }
    req.profile = profile;
    next();
  } catch (err) {
    console.error('requireAuth error:', err);
    res.status(500).json({ error: 'Authentication service error.' });
  }
};

export const requireAdmin = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  await requireAuth(req, res, () => {
    if (req.profile?.role !== 'admin') {
      res.status(403).json({ error: 'Administrator access required.' });
      return;
    }
    next();
  });
};

export const requireModeratorOrAdmin = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  await requireAuth(req, res, () => {
    if (req.profile?.role !== 'admin' && req.profile?.role !== 'moderator') {
      res.status(403).json({ error: 'Moderator or administrator access required.' });
      return;
    }
    next();
  });
};

export function getDailyQuestionLimit(tier: string): number {
  switch (tier) {
    case 'bronze':
      return 5;
    case 'silver':
      return 15;
    case 'gold':
      return Infinity;
    default:
      return 1;
  }
}

export function getDailyAiLimit(tier: string): number {
  switch (tier) {
    case 'bronze':
      return 20;
    case 'silver':
      return 60;
    case 'gold':
      return 250;
    default:
      return 5;
  }
}

export function parseUserAgent(ua: string) {
  const s = ua || '';
  let browser = 'Unknown';
  let browserVersion = '';
  let os = 'Unknown';
  let deviceType = 'desktop';

  if (/Edg\/([\d.]+)/.test(s)) {
    browser = 'Edge';
    browserVersion = RegExp.$1;
  } else if (/Chrome\/([\d.]+)/.test(s)) {
    browser = 'Chrome';
    browserVersion = RegExp.$1;
  } else if (/Firefox\/([\d.]+)/.test(s)) {
    browser = 'Firefox';
    browserVersion = RegExp.$1;
  } else if (/Version\/([\d.]+).*Safari/.test(s)) {
    browser = 'Safari';
    browserVersion = RegExp.$1;
  }

  if (/Windows NT 10/.test(s)) os = 'Windows 10/11';
  else if (/Mac OS X ([\d_]+)/.test(s)) os = `macOS ${RegExp.$1.replace(/_/g, '.')}`;
  else if (/Android ([\d.]+)/.test(s)) {
    os = `Android ${RegExp.$1}`;
    deviceType = 'mobile';
  } else if (/iPhone OS ([\d_]+)/.test(s)) {
    os = `iOS ${RegExp.$1.replace(/_/g, '.')}`;
    deviceType = 'mobile';
  } else if (/iPad/.test(s)) {
    os = 'iPadOS';
    deviceType = 'tablet';
  } else if (/Linux/.test(s)) os = 'Linux';

  return { browser, browserVersion, os, deviceType };
}

export function getClientIp(req: Request): string {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || '0.0.0.0';
}

export async function awardReputation(params: {
  userId: number;
  amount: number;
  reason: string;
  actionType: string;
  referenceType?: string;
  referenceId?: number;
  dedupKey?: string;
}): Promise<boolean> {
  try {
    return await db.transaction(async (tx) => {
      if (params.dedupKey) {
        const inserted = await tx
          .insert(
            // dynamic import avoided via top-level usage in server routes
            (await import('../db/schema.ts')).reputationTransactions,
          )
          .values({
            userId: params.userId,
            amount: params.amount,
            reason: params.reason,
            actionType: params.actionType,
            referenceType: params.referenceType,
            referenceId: params.referenceId,
            dedupKey: params.dedupKey,
          })
          .onConflictDoNothing()
          .returning();
        if (inserted.length === 0) return false;
      } else {
        const { reputationTransactions } = await import('../db/schema.ts');
        await tx.insert(reputationTransactions).values({
          userId: params.userId,
          amount: params.amount,
          reason: params.reason,
          actionType: params.actionType,
          referenceType: params.referenceType,
          referenceId: params.referenceId,
        });
      }

      const [updated] = await tx
        .update(profiles)
        .set({
          reputation: sql`GREATEST(0, ${profiles.reputation} + ${params.amount})`,
          updatedAt: new Date(),
        })
        .where(eq(profiles.id, params.userId))
        .returning({ reputation: profiles.reputation });

      // Check reputation achievement badges
      if (updated) {
        const { userAchievements } = await import('../db/schema.ts');
        if (updated.reputation >= 100) {
          await tx
            .insert(userAchievements)
            .values({
              userId: params.userId,
              badgeKey: 'rep_100',
              title: '100 Reputation',
              description: 'Earned 100 community reputation points.',
            })
            .onConflictDoNothing();
        }
        if (updated.reputation >= 500) {
          await tx
            .insert(userAchievements)
            .values({
              userId: params.userId,
              badgeKey: 'rep_500',
              title: '500 Reputation',
              description: 'Reached 500 reputation and unlocked moderation reporting privileges.',
            })
            .onConflictDoNothing();
        }
      }
      return true;
    });
  } catch (err) {
    console.error('awardReputation failed:', err);
    return false;
  }
}
