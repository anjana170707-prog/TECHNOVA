import { Router } from 'express';
import { z } from 'zod';
import { and, desc, eq, gt, ne, or } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  loginSessions,
  notifications,
  otpVerifications,
  passwordResetRequests,
  profiles,
  trustedDevices,
  userLanguages,
} from '../../db/schema.ts';
import {
  getClientIp,
  getDailyAiLimit,
  getDailyQuestionLimit,
  parseUserAgent,
  requireAuth,
  sanitizeProfile,
  type AuthRequest,
} from '../../middleware/auth.ts';
import {
  generateNumericOtp,
  generateOpaqueToken,
  hashOtp,
  hashPassword,
  verifyPassword,
} from '../../lib/crypto-utils.ts';
import { emitToUser } from '../realtime.ts';

export const authRouter = Router();

const registerSchema = z.object({
  fullName: z.string().min(2).max(80),
  username: z.string().min(3).max(30).regex(/^[a-zA-Z0-9_]+$/),
  email: z.string().email(),
  phone: z.string().min(7).max(20).optional().or(z.literal('')),
  password: z.string().min(8).max(128),
});

const loginSchema = z.object({
  identifier: z.string().min(3),
  password: z.string().min(1),
});

function buildDeviceFingerprint(ua: string) {
  const { browser, os, deviceType } = parseUserAgent(ua);
  return `${browser}|${os}|${deviceType}`.toLowerCase();
}

async function createLoginSession(userId: number, req: AuthRequest) {
  const ua = req.headers['user-agent'] || '';
  const { browser, browserVersion, os, deviceType } = parseUserAgent(ua);
  const ipAddress = getClientIp(req);
  const fingerprint = buildDeviceFingerprint(ua);

  const trusted = await db
    .select()
    .from(trustedDevices)
    .where(and(eq(trustedDevices.userId, userId), eq(trustedDevices.deviceFingerprint, fingerprint)))
    .limit(1);

  const priorSessions = await db
    .select({ id: loginSessions.id })
    .from(loginSessions)
    .where(eq(loginSessions.userId, userId))
    .limit(1);

  const isTrusted = trusted.length > 0;
  const isSuspicious = priorSessions.length > 0 && !isTrusted;
  const sessionToken = generateOpaqueToken('tn_');
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  const [session] = await db
    .insert(loginSessions)
    .values({
      sessionToken,
      userId,
      browser,
      browserVersion,
      os,
      deviceType,
      ipAddress,
      location: 'Detected via request origin',
      isTrusted,
      isActive: true,
      isSuspicious,
      expiresAt,
    })
    .returning();

  if (isSuspicious) {
    const [notif] = await db
      .insert(notifications)
      .values({
        userId,
        type: 'security',
        title: 'New device sign-in detected',
        message: `Sign-in from ${browser} on ${os} (${ipAddress}). Review active sessions in Security Settings.`,
        link: '/settings/sessions',
      })
      .returning();
    if (notif) emitToUser(userId, 'notification:new', notif);
  }

  return session;
}

authRouter.get('/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.profile!;
    const unread = await db
      .select({ id: notifications.id })
      .from(notifications)
      .where(and(eq(notifications.userId, user.id), eq(notifications.isRead, false)));

    const langRow = await db
      .select()
      .from(userLanguages)
      .where(eq(userLanguages.userId, user.id))
      .limit(1);

    const rep = user.reputation;
    res.json({
      user: sanitizeProfile(user),
      language: langRow[0]?.language || user.preferredLanguage || 'en',
      unreadNotifications: unread.length,
      limits: {
        dailyQuestions: getDailyQuestionLimit(user.membershipTier) === Infinity ? 'Unlimited' : getDailyQuestionLimit(user.membershipTier),
        dailyAi: getDailyAiLimit(user.membershipTier),
      },
      privileges: {
        canCommentFreely: rep >= 50,
        canEditCommunity: rep >= 100,
        canVoteClose: rep >= 250,
        canReport: rep >= 500,
        canTransferRep: rep > 50,
      },
    });
  } catch (err) {
    console.error('GET /auth/me error:', err);
    res.status(500).json({ error: 'Unable to load account profile.' });
  }
});

authRouter.post('/register', async (req: AuthRequest, res) => {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registration data.' });
      return;
    }
    const { fullName, username, email, phone, password } = parsed.data;
    const normalizedEmail = email.toLowerCase();
    const normalizedUsername = username.toLowerCase();

    const existing = await db
      .select({ id: profiles.id, email: profiles.email, username: profiles.username })
      .from(profiles)
      .where(or(eq(profiles.email, normalizedEmail), eq(profiles.username, normalizedUsername)))
      .limit(1);

    if (existing[0]) {
      res.status(409).json({
        error: existing[0].email === normalizedEmail ? 'Email is already registered.' : 'Username is already taken.',
      });
      return;
    }

    const existingAdmins = await db.select({ id: profiles.id }).from(profiles).where(eq(profiles.role, 'admin')).limit(1);
    const bootstrapEmail = (process.env['ADMIN_BOOTSTRAP_EMAIL'] || 'anjana170707@gmail.com').toLowerCase();
    const role = normalizedEmail === bootstrapEmail || existingAdmins.length === 0 ? 'admin' : 'free_user';

    const [created] = await db
      .insert(profiles)
      .values({
        uid: `local_${generateOpaqueToken('').slice(0, 24)}`,
        username: normalizedUsername,
        email: normalizedEmail,
        phone: phone || null,
        passwordHash: hashPassword(password),
        fullName,
        role,
        membershipTier: 'free',
        reputation: 10,
        preferredLanguage: 'en',
        theme: 'dark',
      })
      .returning();

    await db.insert(userLanguages).values({ userId: created.id, language: 'en' }).onConflictDoNothing();
    const session = await createLoginSession(created.id, req);

    res.status(201).json({
      token: session.sessionToken,
      user: sanitizeProfile(created),
      sessionId: session.id,
    });
  } catch (err) {
    console.error('POST /auth/register error:', err);
    res.status(500).json({ error: 'Registration failed. Please try again.' });
  }
});

authRouter.post('/login', async (req: AuthRequest, res) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide your email/mobile and password.' });
      return;
    }
    const idf = parsed.data.identifier.trim().toLowerCase();
    const rows = await db
      .select()
      .from(profiles)
      .where(or(eq(profiles.email, idf), eq(profiles.username, idf), eq(profiles.phone, parsed.data.identifier.trim())))
      .limit(1);

    const user = rows[0];
    if (!user || !user.passwordHash || !verifyPassword(parsed.data.password, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid credentials.' });
      return;
    }
    if (user.isSuspended) {
      res.status(403).json({ error: `Account suspended${user.suspendedReason ? `: ${user.suspendedReason}` : '.'}` });
      return;
    }

    const session = await createLoginSession(user.id, req);
    res.json({
      token: session.sessionToken,
      user: sanitizeProfile(user),
      sessionId: session.id,
      newDeviceWarning: session.isSuspicious,
    });
  } catch (err) {
    console.error('POST /auth/login error:', err);
    res.status(500).json({ error: 'Sign-in failed. Please try again.' });
  }
});

authRouter.post('/session-log', requireAuth, async (req: AuthRequest, res) => {
  try {
    const session = await createLoginSession(req.profile!.id, req);
    res.json({ recorded: true, sessionId: session.id, isSuspicious: session.isSuspicious });
  } catch (err) {
    console.error('POST /auth/session-log error:', err);
    res.status(500).json({ error: 'Could not log session.' });
  }
});

authRouter.post('/logout', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (req.sessionToken) {
      await db
        .update(loginSessions)
        .set({ isActive: false })
        .where(eq(loginSessions.sessionToken, req.sessionToken));
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('POST /auth/logout error:', err);
    res.status(500).json({ error: 'Logout failed.' });
  }
});

// Mobile OTP Auth
authRouter.post('/mobile/request-otp', async (req, res) => {
  try {
    const phone = String(req.body?.phone || '').trim();
    if (phone.length < 7 || phone.length > 20) {
      res.status(400).json({ error: 'Enter a valid mobile number.' });
      return;
    }
    const code = generateNumericOtp(6);
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
    await db.insert(otpVerifications).values({
      target: phone,
      purpose: 'login',
      channel: 'sms',
      codeHash: hashOtp(code),
      expiresAt,
    });

    const smsConfigured = Boolean(process.env['TWILIO_ACCOUNT_SID'] && process.env['TWILIO_AUTH_TOKEN']);
    res.json({
      sent: true,
      channel: 'sms',
      smsConfigured,
      message: smsConfigured
        ? 'A 6-digit OTP has been sent to your mobile number.'
        : 'SMS gateway is not configured in environment variables. Use the preview code below for local verification.',
      ...(smsConfigured ? {} : { devPreviewCode: code }),
    });
  } catch (err) {
    console.error('mobile/request-otp error:', err);
    res.status(500).json({ error: 'Failed to request OTP.' });
  }
});

authRouter.post('/mobile/verify-otp', async (req: AuthRequest, res) => {
  try {
    const phone = String(req.body?.phone || '').trim();
    const code = String(req.body?.code || '').trim();
    const fullName = String(req.body?.fullName || 'Developer').trim();

    const rows = await db
      .select()
      .from(otpVerifications)
      .where(
        and(
          eq(otpVerifications.target, phone),
          eq(otpVerifications.purpose, 'login'),
          eq(otpVerifications.consumed, false),
          gt(otpVerifications.expiresAt, new Date()),
        ),
      )
      .orderBy(desc(otpVerifications.createdAt))
      .limit(1);

    const otp = rows[0];
    if (!otp || otp.attempts >= 5) {
      res.status(400).json({ error: 'OTP expired or too many failed attempts. Request a new code.' });
      return;
    }
    if (otp.codeHash !== hashOtp(code)) {
      await db.update(otpVerifications).set({ attempts: otp.attempts + 1 }).where(eq(otpVerifications.id, otp.id));
      res.status(400).json({ error: 'Invalid OTP code.' });
      return;
    }

    await db.update(otpVerifications).set({ consumed: true }).where(eq(otpVerifications.id, otp.id));

    let [user] = await db.select().from(profiles).where(eq(profiles.phone, phone)).limit(1);
    if (!user) {
      const safeHandle = `dev_${phone.replace(/\D/g, '').slice(-6)}_${Math.floor(10 + Math.random() * 89)}`;
      [user] = await db
        .insert(profiles)
        .values({
          uid: `phone_${generateOpaqueToken('').slice(0, 24)}`,
          username: safeHandle,
          email: `${safeHandle}@mobile.technova.local`,
          phone,
          phoneVerified: true,
          fullName: fullName.slice(0, 80),
          role: 'free_user',
          membershipTier: 'free',
          reputation: 10,
        })
        .returning();
      await db.insert(userLanguages).values({ userId: user.id, language: 'en' }).onConflictDoNothing();
    } else if (!user.phoneVerified) {
      [user] = await db
        .update(profiles)
        .set({ phoneVerified: true, updatedAt: new Date() })
        .where(eq(profiles.id, user.id))
        .returning();
    }

    const session = await createLoginSession(user.id, req);
    res.json({ token: session.sessionToken, user: sanitizeProfile(user), sessionId: session.id });
  } catch (err) {
    console.error('mobile/verify-otp error:', err);
    res.status(500).json({ error: 'OTP verification failed.' });
  }
});

// Forgot Password — Strict 1 request per rolling 24h enforced on backend
authRouter.post('/forgot-password', async (req, res) => {
  try {
    const identifier = String(req.body?.identifier || '').trim().toLowerCase();
    const channel: 'email' | 'sms' = req.body?.channel === 'sms' ? 'sms' : 'email';
    if (identifier.length < 3) {
      res.status(400).json({ error: 'Enter your registered email or mobile number.' });
      return;
    }

    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const recent = await db
      .select()
      .from(passwordResetRequests)
      .where(and(eq(passwordResetRequests.identifier, identifier), gt(passwordResetRequests.createdAt, since)))
      .limit(1);

    if (recent.length > 0) {
      res.status(429).json({
        error: 'You can use this option only one time per day.',
        retryAfter: new Date(recent[0].createdAt.getTime() + 24 * 60 * 60 * 1000).toISOString(),
      });
      return;
    }

    const matched = await db
      .select()
      .from(profiles)
      .where(or(eq(profiles.email, identifier), eq(profiles.phone, String(req.body?.identifier || '').trim())))
      .limit(1);

    const resetToken = generateOpaqueToken('rst_');
    const otpCode = generateNumericOtp(6);
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000);

    await db.insert(passwordResetRequests).values({
      identifier,
      userId: matched[0]?.id ?? null,
      resetToken,
      channel,
      expiresAt,
    });

    await db.insert(otpVerifications).values({
      userId: matched[0]?.id ?? null,
      target: identifier,
      purpose: 'reset',
      channel,
      codeHash: hashOtp(otpCode),
      expiresAt,
    });

    const providerConfigured = channel === 'email' ? Boolean(process.env['SMTP_HOST']) : Boolean(process.env['TWILIO_ACCOUNT_SID']);

    // Generic message prevents account enumeration
    res.json({
      accepted: true,
      channel,
      message: 'If an account matches that identifier, a reset link and verification code have been issued.',
      providerConfigured,
      ...(providerConfigured ? {} : { devResetToken: resetToken, devOtpCode: otpCode }),
    });
  } catch (err) {
    console.error('forgot-password error:', err);
    res.status(500).json({ error: 'Unable to process password reset request.' });
  }
});

authRouter.post('/reset-password', async (req, res) => {
  try {
    const token = String(req.body?.token || '').trim();
    const otpCode = String(req.body?.otpCode || '').trim();
    const newPassword = String(req.body?.newPassword || '');

    if (newPassword.length < 8) {
      res.status(400).json({ error: 'Password must be at least 8 characters.' });
      return;
    }

    const rows = await db
      .select()
      .from(passwordResetRequests)
      .where(
        and(
          eq(passwordResetRequests.resetToken, token),
          eq(passwordResetRequests.used, false),
          gt(passwordResetRequests.expiresAt, new Date()),
        ),
      )
      .limit(1);

    const requestRow = rows[0];
    if (!requestRow) {
      res.status(400).json({ error: 'Reset token is invalid or expired.' });
      return;
    }

    if (otpCode) {
      const otpRows = await db
        .select()
        .from(otpVerifications)
        .where(
          and(
            eq(otpVerifications.target, requestRow.identifier),
            eq(otpVerifications.purpose, 'reset'),
            eq(otpVerifications.consumed, false),
            gt(otpVerifications.expiresAt, new Date()),
          ),
        )
        .orderBy(desc(otpVerifications.createdAt))
        .limit(1);
      if (!otpRows[0] || otpRows[0].codeHash !== hashOtp(otpCode)) {
        res.status(400).json({ error: 'Invalid verification code.' });
        return;
      }
      await db.update(otpVerifications).set({ consumed: true }).where(eq(otpVerifications.id, otpRows[0].id));
    }

    await db.update(passwordResetRequests).set({ used: true }).where(eq(passwordResetRequests.id, requestRow.id));

    if (requestRow.userId) {
      await db
        .update(profiles)
        .set({ passwordHash: hashPassword(newPassword), updatedAt: new Date() })
        .where(eq(profiles.id, requestRow.userId));
      // Revoke all active sessions on password reset
      await db.update(loginSessions).set({ isActive: false }).where(eq(loginSessions.userId, requestRow.userId));
      await db.insert(notifications).values({
        userId: requestRow.userId,
        type: 'security',
        title: 'Password changed successfully',
        message: 'Your password was reset and previous active sessions were signed out.',
        link: '/settings/security',
      });
    }

    res.json({ ok: true, message: 'Password updated successfully. You can now sign in.' });
  } catch (err) {
    console.error('reset-password error:', err);
    res.status(500).json({ error: 'Password reset failed.' });
  }
});

// Active Sessions & Trusted Devices
authRouter.get('/sessions', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.profile!;
    const sessions = await db
      .select({
        id: loginSessions.id,
        browser: loginSessions.browser,
        browserVersion: loginSessions.browserVersion,
        os: loginSessions.os,
        deviceType: loginSessions.deviceType,
        ipAddress: loginSessions.ipAddress,
        location: loginSessions.location,
        isTrusted: loginSessions.isTrusted,
        isActive: loginSessions.isActive,
        isSuspicious: loginSessions.isSuspicious,
        lastActiveAt: loginSessions.lastActiveAt,
        expiresAt: loginSessions.expiresAt,
        createdAt: loginSessions.createdAt,
        sessionToken: loginSessions.sessionToken,
      })
      .from(loginSessions)
      .where(eq(loginSessions.userId, user.id))
      .orderBy(desc(loginSessions.lastActiveAt))
      .limit(30);

    const trusted = await db
      .select()
      .from(trustedDevices)
      .where(eq(trustedDevices.userId, user.id))
      .orderBy(desc(trustedDevices.createdAt));

    res.json({
      sessions: sessions.map((s) => ({
        id: s.id,
        browser: s.browser,
        browserVersion: s.browserVersion,
        os: s.os,
        deviceType: s.deviceType,
        ipAddress: s.ipAddress,
        location: s.location,
        isTrusted: s.isTrusted,
        isActive: s.isActive,
        isSuspicious: s.isSuspicious,
        lastActiveAt: s.lastActiveAt,
        expiresAt: s.expiresAt,
        createdAt: s.createdAt,
        isCurrent: Boolean(req.sessionToken && s.sessionToken === req.sessionToken),
      })),
      trustedDevices: trusted,
    });
  } catch (err) {
    console.error('GET /auth/sessions error:', err);
    res.status(500).json({ error: 'Unable to fetch sessions.' });
  }
});

authRouter.delete('/sessions/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    await db
      .update(loginSessions)
      .set({ isActive: false })
      .where(and(eq(loginSessions.id, id), eq(loginSessions.userId, req.profile!.id)));
    res.json({ ok: true });
  } catch (err) {
    console.error('DELETE /auth/sessions/:id error:', err);
    res.status(500).json({ error: 'Unable to revoke session.' });
  }
});

authRouter.post('/sessions/revoke-others', requireAuth, async (req: AuthRequest, res) => {
  try {
    const cond = req.sessionToken
      ? and(eq(loginSessions.userId, req.profile!.id), ne(loginSessions.sessionToken, req.sessionToken))
      : eq(loginSessions.userId, req.profile!.id);
    await db.update(loginSessions).set({ isActive: false }).where(cond);
    res.json({ ok: true });
  } catch (err) {
    console.error('revoke-others error:', err);
    res.status(500).json({ error: 'Unable to sign out other devices.' });
  }
});

authRouter.post('/sessions/trust', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ua = req.headers['user-agent'] || '';
    const { browser, os } = parseUserAgent(ua);
    const fingerprint = buildDeviceFingerprint(ua);
    const label = String(req.body?.label || `${browser} on ${os}`).slice(0, 60);
    const ipAddress = getClientIp(req);

    const [device] = await db
      .insert(trustedDevices)
      .values({
        userId: req.profile!.id,
        deviceFingerprint: fingerprint,
        label,
        browser,
        os,
        lastIp: ipAddress,
      })
      .onConflictDoNothing()
      .returning();

    if (req.sessionToken) {
      await db
        .update(loginSessions)
        .set({ isTrusted: true, isSuspicious: false })
        .where(eq(loginSessions.sessionToken, req.sessionToken));
    }
    res.json({ ok: true, device: device ?? null });
  } catch (err) {
    console.error('trust device error:', err);
    res.status(500).json({ error: 'Unable to trust device.' });
  }
});

authRouter.delete('/sessions/trusted/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    await db
      .delete(trustedDevices)
      .where(and(eq(trustedDevices.id, id), eq(trustedDevices.userId, req.profile!.id)));
    res.json({ ok: true });
  } catch (err) {
    console.error('delete trusted device error:', err);
    res.status(500).json({ error: 'Unable to remove trusted device.' });
  }
});
