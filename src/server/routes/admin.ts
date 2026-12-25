import { Router } from 'express';
import { desc, eq, ilike, or, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  adminAuditLogs,
  answers,
  loginSessions,
  payments,
  posts,
  profiles,
  questions,
  reports,
  subscriptions,
} from '../../db/schema.ts';
import {
  awardReputation,
  getClientIp,
  requireAdmin,
  type AuthRequest,
} from '../../middleware/auth.ts';

export const adminRouter = Router();

async function logAdminAction(
  req: AuthRequest,
  action: string,
  targetType: string,
  targetId: string,
  details: Record<string, unknown> = {},
) {
  await db.insert(adminAuditLogs).values({
    adminId: req.profile!.id,
    action,
    targetType,
    targetId,
    details,
    ipAddress: getClientIp(req),
  });
}

adminRouter.get('/overview', requireAdmin, async (_req, res) => {
  try {
    const [totalUsers] = await db.select({ count: sql<number>`count(*)::int` }).from(profiles);
    const [suspendedUsers] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(profiles)
      .where(eq(profiles.isSuspended, true));
    const [premiumSubscribers] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(profiles)
      .where(sql`${profiles.membershipTier} != 'free'`);
    const [totalPosts] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(posts)
      .where(eq(posts.isRemoved, false));
    const [totalQuestions] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(questions)
      .where(eq(questions.isRemoved, false));
    const [totalAnswers] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(answers)
      .where(eq(answers.isRemoved, false));
    const [pendingReports] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(reports)
      .where(eq(reports.status, 'pending'));
    const [revenue] = await db
      .select({ total: sql<number>`COALESCE(SUM(${payments.amountInr}), 0)::int` })
      .from(payments)
      .where(eq(payments.status, 'verified'));
    const [activeSessions] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(loginSessions)
      .where(eq(loginSessions.isActive, true));

    const recentRegistrations = await db
      .select({
        id: profiles.id,
        username: profiles.username,
        fullName: profiles.fullName,
        email: profiles.email,
        role: profiles.role,
        membershipTier: profiles.membershipTier,
        reputation: profiles.reputation,
        createdAt: profiles.createdAt,
      })
      .from(profiles)
      .orderBy(desc(profiles.createdAt))
      .limit(8);

    res.json({
      stats: {
        totalUsers: totalUsers?.count ?? 0,
        activeUsers: Math.max(activeSessions?.count ?? 0, 1),
        premiumSubscribers: premiumSubscribers?.count ?? 0,
        totalPosts: totalPosts?.count ?? 0,
        totalQuestions: totalQuestions?.count ?? 0,
        totalAnswers: totalAnswers?.count ?? 0,
        reportsReceived: pendingReports?.count ?? 0,
        suspendedUsers: suspendedUsers?.count ?? 0,
        subscriptionRevenueInr: revenue?.total ?? 0,
      },
      recentRegistrations,
    });
  } catch (err) {
    console.error('GET /admin/overview error:', err);
    res.status(500).json({ error: 'Unable to load admin overview.' });
  }
});

adminRouter.get('/users', requireAdmin, async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    const rows = q
      ? await db
          .select({
            id: profiles.id,
            username: profiles.username,
            fullName: profiles.fullName,
            email: profiles.email,
            role: profiles.role,
            membershipTier: profiles.membershipTier,
            reputation: profiles.reputation,
            isSuspended: profiles.isSuspended,
            suspendedReason: profiles.suspendedReason,
            createdAt: profiles.createdAt,
          })
          .from(profiles)
          .where(or(ilike(profiles.username, `%${q}%`), ilike(profiles.email, `%${q}%`), ilike(profiles.fullName, `%${q}%`)))
          .orderBy(desc(profiles.createdAt))
          .limit(100)
      : await db
          .select({
            id: profiles.id,
            username: profiles.username,
            fullName: profiles.fullName,
            email: profiles.email,
            role: profiles.role,
            membershipTier: profiles.membershipTier,
            reputation: profiles.reputation,
            isSuspended: profiles.isSuspended,
            suspendedReason: profiles.suspendedReason,
            createdAt: profiles.createdAt,
          })
          .from(profiles)
          .orderBy(desc(profiles.createdAt))
          .limit(100);

    res.json({ users: rows });
  } catch (err) {
    console.error('GET /admin/users error:', err);
    res.status(500).json({ error: 'Unable to fetch users.' });
  }
});

adminRouter.patch('/users/:id/role', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const role = String(req.body?.role || '');
    if (!['free_user', 'premium_user', 'moderator', 'admin'].includes(role)) {
      res.status(400).json({ error: 'Invalid role.' });
      return;
    }
    const [updated] = await db
      .update(profiles)
      .set({ role, updatedAt: new Date() })
      .where(eq(profiles.id, id))
      .returning({ id: profiles.id, username: profiles.username, role: profiles.role });

    await logAdminAction(req, 'UPDATE_ROLE', 'user', String(id), { newRole: role });
    res.json({ user: updated });
  } catch (err) {
    console.error('role update error:', err);
    res.status(500).json({ error: 'Unable to update user role.' });
  }
});

adminRouter.post('/users/:id/suspend', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const reason = String(req.body?.reason || 'Policy violation').slice(0, 200);
    await db
      .update(profiles)
      .set({ isSuspended: true, suspendedReason: reason, updatedAt: new Date() })
      .where(eq(profiles.id, id));
    await db.update(loginSessions).set({ isActive: false }).where(eq(loginSessions.userId, id));
    await logAdminAction(req, 'SUSPEND_USER', 'user', String(id), { reason });
    res.json({ ok: true });
  } catch (err) {
    console.error('suspend error:', err);
    res.status(500).json({ error: 'Unable to suspend user.' });
  }
});

adminRouter.post('/users/:id/unsuspend', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    await db
      .update(profiles)
      .set({ isSuspended: false, suspendedReason: null, updatedAt: new Date() })
      .where(eq(profiles.id, id));
    await logAdminAction(req, 'UNSUSPEND_USER', 'user', String(id));
    res.json({ ok: true });
  } catch (err) {
    console.error('unsuspend error:', err);
    res.status(500).json({ error: 'Unable to unsuspend user.' });
  }
});

adminRouter.get('/reports', requireAdmin, async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: reports.id,
        targetType: reports.targetType,
        targetId: reports.targetId,
        reason: reports.reason,
        details: reports.details,
        status: reports.status,
        resolutionNotes: reports.resolutionNotes,
        createdAt: reports.createdAt,
        reporter: {
          id: profiles.id,
          username: profiles.username,
          fullName: profiles.fullName,
        },
      })
      .from(reports)
      .innerJoin(profiles, eq(reports.reporterId, profiles.id))
      .orderBy(desc(reports.createdAt))
      .limit(100);
    res.json({ reports: rows });
  } catch (err) {
    console.error('GET /admin/reports error:', err);
    res.status(500).json({ error: 'Unable to load reports.' });
  }
});

adminRouter.patch('/reports/:id', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const status = String(req.body?.status || 'under_review');
    const resolutionNotes = String(req.body?.resolutionNotes || '').slice(0, 500);
    const removeContent = Boolean(req.body?.removeContent);

    if (!['pending', 'under_review', 'resolved', 'rejected'].includes(status)) {
      res.status(400).json({ error: 'Invalid report status.' });
      return;
    }

    const [updated] = await db
      .update(reports)
      .set({ status, resolutionNotes, resolvedBy: req.profile!.id, updatedAt: new Date() })
      .where(eq(reports.id, id))
      .returning();

    if (removeContent && updated) {
      let violatorId: number | null = null;
      if (updated.targetType === 'post') {
        const [p] = await db
          .update(posts)
          .set({ isRemoved: true, removedReason: resolutionNotes || 'Removed by administrator' })
          .where(eq(posts.id, updated.targetId))
          .returning({ authorId: posts.authorId });
        violatorId = p?.authorId ?? null;
      } else if (updated.targetType === 'question') {
        const [q] = await db
          .update(questions)
          .set({ isRemoved: true })
          .where(eq(questions.id, updated.targetId))
          .returning({ authorId: questions.authorId });
        violatorId = q?.authorId ?? null;
      } else if (updated.targetType === 'answer') {
        const [a] = await db
          .update(answers)
          .set({ isRemoved: true })
          .where(eq(answers.id, updated.targetId))
          .returning({ authorId: answers.authorId });
        violatorId = a?.authorId ?? null;
      }

      if (violatorId) {
        await awardReputation({
          userId: violatorId,
          amount: -10,
          reason: `Administrator removed violating ${updated.targetType}`,
          actionType: 'admin_removal',
          referenceType: updated.targetType,
          referenceId: updated.targetId,
          dedupKey: `admin_removal_${updated.targetType}_${updated.targetId}`,
        });
      }
    }

    await logAdminAction(req, 'RESOLVE_REPORT', 'report', String(id), { status, removeContent });
    res.json({ report: updated });
  } catch (err) {
    console.error('PATCH /admin/reports/:id error:', err);
    res.status(500).json({ error: 'Unable to update report.' });
  }
});

adminRouter.get('/payments', requireAdmin, async (_req, res) => {
  try {
    const payRows = await db
      .select({
        id: payments.id,
        provider: payments.provider,
        providerOrderId: payments.providerOrderId,
        providerPaymentId: payments.providerPaymentId,
        amountInr: payments.amountInr,
        status: payments.status,
        plan: payments.plan,
        createdAt: payments.createdAt,
        user: { username: profiles.username, email: profiles.email },
      })
      .from(payments)
      .innerJoin(profiles, eq(payments.userId, profiles.id))
      .orderBy(desc(payments.createdAt))
      .limit(100);

    const subs = await db
      .select({
        id: subscriptions.id,
        plan: subscriptions.plan,
        status: subscriptions.status,
        amountInr: subscriptions.amountInr,
        currentPeriodEnd: subscriptions.currentPeriodEnd,
        user: { username: profiles.username, email: profiles.email },
      })
      .from(subscriptions)
      .innerJoin(profiles, eq(subscriptions.userId, profiles.id))
      .orderBy(desc(subscriptions.createdAt))
      .limit(100);

    res.json({ payments: payRows, subscriptions: subs });
  } catch (err) {
    console.error('GET /admin/payments error:', err);
    res.status(500).json({ error: 'Unable to fetch payment records.' });
  }
});

adminRouter.get('/security', requireAdmin, async (_req, res) => {
  try {
    const sessions = await db
      .select({
        id: loginSessions.id,
        browser: loginSessions.browser,
        os: loginSessions.os,
        deviceType: loginSessions.deviceType,
        ipAddress: loginSessions.ipAddress,
        isTrusted: loginSessions.isTrusted,
        isActive: loginSessions.isActive,
        isSuspicious: loginSessions.isSuspicious,
        lastActiveAt: loginSessions.lastActiveAt,
        createdAt: loginSessions.createdAt,
        user: { username: profiles.username, email: profiles.email },
      })
      .from(loginSessions)
      .innerJoin(profiles, eq(loginSessions.userId, profiles.id))
      .orderBy(desc(loginSessions.createdAt))
      .limit(100);
    res.json({ sessions });
  } catch (err) {
    console.error('GET /admin/security error:', err);
    res.status(500).json({ error: 'Unable to load login activity.' });
  }
});

adminRouter.get('/audit-logs', requireAdmin, async (_req, res) => {
  try {
    const logs = await db
      .select({
        id: adminAuditLogs.id,
        action: adminAuditLogs.action,
        targetType: adminAuditLogs.targetType,
        targetId: adminAuditLogs.targetId,
        details: adminAuditLogs.details,
        ipAddress: adminAuditLogs.ipAddress,
        createdAt: adminAuditLogs.createdAt,
        admin: { username: profiles.username, email: profiles.email },
      })
      .from(adminAuditLogs)
      .leftJoin(profiles, eq(adminAuditLogs.adminId, profiles.id))
      .orderBy(desc(adminAuditLogs.createdAt))
      .limit(150);
    res.json({ logs });
  } catch (err) {
    console.error('GET /admin/audit-logs error:', err);
    res.status(500).json({ error: 'Unable to load audit logs.' });
  }
});

adminRouter.post('/posts/:id/trending', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const isTrending = Boolean(req.body?.isTrending);
    await db.update(posts).set({ isTrending }).where(eq(posts.id, id));
    await logAdminAction(req, 'TOGGLE_TRENDING', 'post', String(id), { isTrending });
    res.json({ ok: true, isTrending });
  } catch (err) {
    console.error('toggle trending error:', err);
    res.status(500).json({ error: 'Unable to update trending status.' });
  }
});
