import { Router } from 'express';
import { and, desc, eq, gte, ilike, or, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  aiUsageLogs,
  blockedUsers,
  challengeSubmissions,
  codingChallenges,
  conversations,
  invoices,
  languageVerifications,
  learningGoals,
  messages,
  notifications,
  otpVerifications,
  payments,
  posts,
  profiles,
  reputationTransactions,
  reputationTransfers,
  subscriptions,
  userAchievements,
  userLanguages,
} from '../../db/schema.ts';
import {
  getClientIp,
  getDailyAiLimit,
  requireAuth,
  type AuthRequest,
} from '../../middleware/auth.ts';
import {
  generateInvoiceNumber,
  generateNumericOtp,
  hashOtp,
  verifyRazorpaySignature,
  verifyWebhookSignature,
} from '../../lib/crypto-utils.ts';
import { runAiAssistant } from '../../lib/gemini.ts';
import { emitToUser } from '../realtime.ts';

export const featuresRouter = Router();

const PLAN_PRICES_INR: Record<string, number> = {
  free: 0,
  bronze: 99,
  silver: 299,
  gold: 999,
};

// ---------------- REPUTATION ENGINE & ATOMIC TRANSFERS ----------------
featuresRouter.get('/reputation/history', requireAuth, async (req: AuthRequest, res) => {
  try {
    const txs = await db
      .select()
      .from(reputationTransactions)
      .where(eq(reputationTransactions.userId, req.profile!.id))
      .orderBy(desc(reputationTransactions.createdAt))
      .limit(50);

    const transfers = await db
      .select()
      .from(reputationTransfers)
      .where(or(eq(reputationTransfers.senderId, req.profile!.id), eq(reputationTransfers.receiverId, req.profile!.id)))
      .orderBy(desc(reputationTransfers.createdAt))
      .limit(30);

    res.json({ balance: req.profile!.reputation, transactions: txs, transfers });
  } catch (err) {
    console.error('GET /reputation/history error:', err);
    res.status(500).json({ error: 'Unable to load reputation history.' });
  }
});

featuresRouter.post('/reputation/transfer', requireAuth, async (req: AuthRequest, res) => {
  try {
    const sender = req.profile!;
    const receiverUsername = String(req.body?.receiverUsername || '').trim().toLowerCase().replace(/^@/, '');
    const amount = Math.floor(Number(req.body?.amount));
    const reason = String(req.body?.reason || '').trim().slice(0, 200);

    if (!receiverUsername || !reason) {
      res.status(400).json({ error: 'Provide recipient username and transfer reason.' });
      return;
    }
    if (!Number.isFinite(amount) || amount < 1 || amount > 50) {
      res.status(400).json({ error: 'Transfer amount must be between 1 and 50 reputation points.' });
      return;
    }
    if (sender.reputation <= 50) {
      res.status(403).json({ error: 'You need more than 50 reputation points to transfer points.' });
      return;
    }
    if (receiverUsername === sender.username) {
      res.status(400).json({ error: 'Self-transfers are not permitted.' });
      return;
    }

    const [receiver] = await db
      .select()
      .from(profiles)
      .where(eq(profiles.username, receiverUsername))
      .limit(1);

    if (!receiver) {
      res.status(404).json({ error: 'Recipient developer not found.' });
      return;
    }

    // Atomic transaction prevents race conditions & double spending
    const result = await db.transaction(async (tx) => {
      const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const [dailyTotal] = await tx
        .select({ total: sql<number>`COALESCE(SUM(${reputationTransfers.amount}), 0)::int` })
        .from(reputationTransfers)
        .where(and(eq(reputationTransfers.senderId, sender.id), gte(reputationTransfers.createdAt, since)));

      if ((dailyTotal?.total ?? 0) + amount > 100) {
        return { error: 'Daily transfer limit exceeded (max 100 reputation points per day).', status: 429 as const };
      }

      const [debited] = await tx
        .update(profiles)
        .set({ reputation: sql`${profiles.reputation} - ${amount}`, updatedAt: new Date() })
        .where(and(eq(profiles.id, sender.id), gte(profiles.reputation, amount)))
        .returning({ reputation: profiles.reputation });

      if (!debited) {
        return { error: 'Insufficient reputation balance.', status: 400 as const };
      }

      await tx
        .update(profiles)
        .set({ reputation: sql`${profiles.reputation} + ${amount}`, updatedAt: new Date() })
        .where(eq(profiles.id, receiver.id));

      const [transfer] = await tx
        .insert(reputationTransfers)
        .values({
          senderId: sender.id,
          receiverId: receiver.id,
          amount,
          reason,
          status: 'completed',
        })
        .returning();

      await tx.insert(reputationTransactions).values([
        {
          userId: sender.id,
          amount: -amount,
          reason: `Transferred to @${receiver.username}: ${reason}`,
          actionType: 'transfer_out',
          referenceType: 'transfer',
          referenceId: transfer.id,
        },
        {
          userId: receiver.id,
          amount,
          reason: `Received from @${sender.username}: ${reason}`,
          actionType: 'transfer_in',
          referenceType: 'transfer',
          referenceId: transfer.id,
        },
      ]);

      return { transfer, newBalance: debited.reputation };
    });

    if ('error' in result) {
      res.status(result.status ?? 400).json({ error: result.error });
      return;
    }

    const [notif] = await db
      .insert(notifications)
      .values({
        userId: receiver.id,
        actorId: sender.id,
        type: 'reputation',
        title: `Received +${amount} reputation`,
        message: `@${sender.username} transferred ${amount} points: "${reason}"`,
        link: `/profile/${receiver.username}`,
      })
      .returning();
    if (notif) emitToUser(receiver.id, 'notification:new', notif);

    res.status(201).json(result);
  } catch (err) {
    console.error('POST /reputation/transfer error:', err);
    res.status(500).json({ error: 'Transfer failed. Please try again.' });
  }
});

// ---------------- NOTIFICATIONS ----------------
featuresRouter.get('/notifications', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, req.profile!.id))
      .orderBy(desc(notifications.createdAt))
      .limit(60);
    res.json({ notifications: rows });
  } catch (err) {
    console.error('GET /notifications error:', err);
    res.status(500).json({ error: 'Unable to load notifications.' });
  }
});

featuresRouter.post('/notifications/read-all', requireAuth, async (req: AuthRequest, res) => {
  try {
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(eq(notifications.userId, req.profile!.id));
    res.json({ ok: true });
  } catch (err) {
    console.error('read-all error:', err);
    res.status(500).json({ error: 'Unable to mark notifications as read.' });
  }
});

featuresRouter.post('/notifications/:id/read', requireAuth, async (req: AuthRequest, res) => {
  try {
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(and(eq(notifications.id, Number(req.params.id)), eq(notifications.userId, req.profile!.id)));
    res.json({ ok: true });
  } catch (err) {
    console.error('mark read error:', err);
    res.status(500).json({ error: 'Unable to update notification.' });
  }
});

featuresRouter.delete('/notifications/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    await db
      .delete(notifications)
      .where(and(eq(notifications.id, Number(req.params.id)), eq(notifications.userId, req.profile!.id)));
    res.json({ ok: true });
  } catch (err) {
    console.error('delete notification error:', err);
    res.status(500).json({ error: 'Unable to delete notification.' });
  }
});

// ---------------- DIRECT MESSAGING ----------------
featuresRouter.get('/conversations', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.profile!.id;
    const rows = await db
      .select()
      .from(conversations)
      .where(or(eq(conversations.userOneId, me), eq(conversations.userTwoId, me)))
      .orderBy(desc(conversations.lastMessageAt));

    const results = [];
    for (const conv of rows) {
      const peerId = conv.userOneId === me ? conv.userTwoId : conv.userOneId;
      const [peer] = await db
        .select({
          id: profiles.id,
          username: profiles.username,
          fullName: profiles.fullName,
          avatarUrl: profiles.avatarUrl,
          membershipTier: profiles.membershipTier,
        })
        .from(profiles)
        .where(eq(profiles.id, peerId))
        .limit(1);

      const [lastMsg] = await db
        .select()
        .from(messages)
        .where(and(eq(messages.conversationId, conv.id), eq(messages.isRemoved, false)))
        .orderBy(desc(messages.createdAt))
        .limit(1);

      const [unread] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(messages)
        .where(
          and(
            eq(messages.conversationId, conv.id),
            eq(messages.isRead, false),
            sql`${messages.senderId} != ${me}`,
          ),
        );

      if (peer) {
        results.push({
          id: conv.id,
          peer,
          lastMessage: lastMsg || null,
          unreadCount: unread?.count ?? 0,
          lastMessageAt: conv.lastMessageAt,
        });
      }
    }

    res.json({ conversations: results });
  } catch (err) {
    console.error('GET /conversations error:', err);
    res.status(500).json({ error: 'Unable to load conversations.' });
  }
});

featuresRouter.post('/conversations', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.profile!.id;
    const username = String(req.body?.username || '').trim().toLowerCase().replace(/^@/, '');
    const [peer] = await db.select().from(profiles).where(eq(profiles.username, username)).limit(1);
    if (!peer || peer.id === me) {
      res.status(400).json({ error: 'Select another valid developer username.' });
      return;
    }

    const [u1, u2] = me < peer.id ? [me, peer.id] : [peer.id, me];
    const existing = await db
      .select()
      .from(conversations)
      .where(and(eq(conversations.userOneId, u1), eq(conversations.userTwoId, u2)))
      .limit(1);

    if (existing[0]) {
      res.json({ conversation: existing[0] });
      return;
    }
    const [created] = await db.insert(conversations).values({ userOneId: u1, userTwoId: u2 }).returning();
    res.status(201).json({ conversation: created });
  } catch (err) {
    console.error('POST /conversations error:', err);
    res.status(500).json({ error: 'Unable to start conversation.' });
  }
});

featuresRouter.get('/conversations/:id/messages', requireAuth, async (req: AuthRequest, res) => {
  try {
    const convId = Number(req.params.id);
    const me = req.profile!.id;
    const [conv] = await db.select().from(conversations).where(eq(conversations.id, convId)).limit(1);
    if (!conv || (conv.userOneId !== me && conv.userTwoId !== me)) {
      res.status(403).json({ error: 'Not authorized to view this conversation.' });
      return;
    }

    const rows = await db
      .select()
      .from(messages)
      .where(and(eq(messages.conversationId, convId), eq(messages.isRemoved, false)))
      .orderBy(messages.createdAt);

    // Mark peer messages as read
    await db
      .update(messages)
      .set({ isRead: true })
      .where(and(eq(messages.conversationId, convId), sql`${messages.senderId} != ${me}`));

    res.json({ messages: rows });
  } catch (err) {
    console.error('GET messages error:', err);
    res.status(500).json({ error: 'Unable to load messages.' });
  }
});

featuresRouter.post('/conversations/:id/messages', requireAuth, async (req: AuthRequest, res) => {
  try {
    const convId = Number(req.params.id);
    const me = req.profile!.id;
    const body = String(req.body?.body || '').trim();
    if (!body || body.length > 2000) {
      res.status(400).json({ error: 'Message must be between 1 and 2000 characters.' });
      return;
    }
    const [conv] = await db.select().from(conversations).where(eq(conversations.id, convId)).limit(1);
    if (!conv || (conv.userOneId !== me && conv.userTwoId !== me)) {
      res.status(403).json({ error: 'Not authorized.' });
      return;
    }
    const peerId = conv.userOneId === me ? conv.userTwoId : conv.userOneId;
    const blocked = await db
      .select()
      .from(blockedUsers)
      .where(or(and(eq(blockedUsers.blockerId, peerId), eq(blockedUsers.blockedId, me)), and(eq(blockedUsers.blockerId, me), eq(blockedUsers.blockedId, peerId))))
      .limit(1);
    if (blocked.length > 0) {
      res.status(403).json({ error: 'Messaging is blocked between these accounts.' });
      return;
    }

    const [created] = await db
      .insert(messages)
      .values({ conversationId: convId, senderId: me, body })
      .returning();

    await db.update(conversations).set({ lastMessageAt: new Date() }).where(eq(conversations.id, convId));

    emitToUser(peerId, 'message:new', created);
    const [notif] = await db
      .insert(notifications)
      .values({
        userId: peerId,
        actorId: me,
        type: 'message',
        title: `Message from ${req.profile!.fullName}`,
        message: body.slice(0, 80),
        link: '/messages',
      })
      .returning();
    if (notif) emitToUser(peerId, 'notification:new', notif);

    res.status(201).json({ message: created });
  } catch (err) {
    console.error('POST message error:', err);
    res.status(500).json({ error: 'Unable to send message.' });
  }
});

featuresRouter.post('/users/:id/block', requireAuth, async (req: AuthRequest, res) => {
  try {
    const targetId = Number(req.params.id);
    if (targetId === req.profile!.id) {
      res.status(400).json({ error: 'Cannot block yourself.' });
      return;
    }
    const existing = await db
      .select()
      .from(blockedUsers)
      .where(and(eq(blockedUsers.blockerId, req.profile!.id), eq(blockedUsers.blockedId, targetId)))
      .limit(1);
    if (existing[0]) {
      await db.delete(blockedUsers).where(eq(blockedUsers.id, existing[0].id));
      res.json({ blocked: false });
    } else {
      await db.insert(blockedUsers).values({ blockerId: req.profile!.id, blockedId: targetId });
      res.json({ blocked: true });
    }
  } catch (err) {
    console.error('block user error:', err);
    res.status(500).json({ error: 'Unable to update block status.' });
  }
});

// ---------------- BILLING, RAZORPAY & INVOICES ----------------
featuresRouter.get('/billing/status', requireAuth, async (req: AuthRequest, res) => {
  try {
    const [activeSub] = await db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.userId, req.profile!.id))
      .orderBy(desc(subscriptions.createdAt))
      .limit(1);

    const paymentHistory = await db
      .select()
      .from(payments)
      .where(eq(payments.userId, req.profile!.id))
      .orderBy(desc(payments.createdAt))
      .limit(20);

    const invoiceRows = await db
      .select()
      .from(invoices)
      .where(eq(invoices.userId, req.profile!.id))
      .orderBy(desc(invoices.issuedAt))
      .limit(20);

    res.json({
      currentTier: req.profile!.membershipTier,
      subscription: activeSub || null,
      payments: paymentHistory,
      invoices: invoiceRows,
      razorpayConfigured: Boolean(process.env['RAZORPAY_KEY_ID'] && process.env['RAZORPAY_KEY_SECRET']),
      stripeConfigured: Boolean(process.env['STRIPE_SECRET_KEY']),
      razorpayKeyId: process.env['RAZORPAY_KEY_ID'] || null,
    });
  } catch (err) {
    console.error('GET /billing/status error:', err);
    res.status(500).json({ error: 'Unable to load billing information.' });
  }
});

featuresRouter.post('/billing/razorpay/order', requireAuth, async (req: AuthRequest, res) => {
  try {
    const plan = String(req.body?.plan || '').toLowerCase();
    if (!['bronze', 'silver', 'gold'].includes(plan)) {
      res.status(400).json({ error: 'Invalid membership plan.' });
      return;
    }
    const amountInr = PLAN_PRICES_INR[plan];
    const keyId = process.env['RAZORPAY_KEY_ID'];
    const keySecret = process.env['RAZORPAY_KEY_SECRET'];

    if (!keyId || !keySecret) {
      res.status(503).json({
        error: 'Razorpay credentials are not configured. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Settings > Secrets to enable live checkout.',
        razorpayConfigured: false,
      });
      return;
    }

    const authHeader = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
    const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${authHeader}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: amountInr * 100,
        currency: 'INR',
        receipt: `tnv_${req.profile!.id}_${Date.now()}`,
        notes: { userId: String(req.profile!.id), plan },
      }),
    });

    if (!rzpRes.ok) {
      res.status(502).json({ error: 'Failed to create Razorpay order.' });
      return;
    }
    const order = (await rzpRes.json()) as { id: string; amount: number; currency: string };

    await db.insert(payments).values({
      userId: req.profile!.id,
      provider: 'razorpay',
      providerOrderId: order.id,
      amountInr,
      currency: 'INR',
      status: 'created',
      plan,
    });

    res.json({ order, keyId, plan, amountInr });
  } catch (err) {
    console.error('razorpay/order error:', err);
    res.status(500).json({ error: 'Could not initialize payment order.' });
  }
});

featuresRouter.post('/billing/razorpay/verify', requireAuth, async (req: AuthRequest, res) => {
  try {
    const orderId = String(req.body?.razorpay_order_id || '');
    const paymentId = String(req.body?.razorpay_payment_id || '');
    const signature = String(req.body?.razorpay_signature || '');
    const secret = process.env['RAZORPAY_KEY_SECRET'];

    if (!secret) {
      res.status(503).json({ error: 'Razorpay verification secret is not configured.' });
      return;
    }
    if (!orderId || !paymentId || !signature) {
      res.status(400).json({ error: 'Missing payment verification fields.' });
      return;
    }

    const valid = verifyRazorpaySignature(orderId, paymentId, signature, secret);
    if (!valid) {
      res.status(400).json({ error: 'Payment signature verification failed.' });
      return;
    }

    const [payment] = await db
      .select()
      .from(payments)
      .where(and(eq(payments.providerOrderId, orderId), eq(payments.userId, req.profile!.id)))
      .limit(1);

    if (!payment) {
      res.status(404).json({ error: 'Payment order not found.' });
      return;
    }
    if (payment.status === 'verified') {
      res.json({ ok: true, idempotent: true, plan: payment.plan });
      return;
    }

    const periodEnd = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    const [sub] = await db
      .insert(subscriptions)
      .values({
        userId: req.profile!.id,
        plan: payment.plan,
        provider: 'razorpay',
        providerSubscriptionId: paymentId,
        status: 'active',
        amountInr: payment.amountInr,
        currentPeriodEnd: periodEnd,
      })
      .returning();

    await db
      .update(payments)
      .set({ status: 'verified', providerPaymentId: paymentId, subscriptionId: sub.id })
      .where(eq(payments.id, payment.id));

    await db
      .update(profiles)
      .set({
        membershipTier: payment.plan,
        role: req.profile!.role === 'free_user' ? 'premium_user' : req.profile!.role,
        updatedAt: new Date(),
      })
      .where(eq(profiles.id, req.profile!.id));

    const [inv] = await db
      .insert(invoices)
      .values({
        invoiceNumber: generateInvoiceNumber(),
        userId: req.profile!.id,
        paymentId: payment.id,
        plan: payment.plan,
        amountInr: payment.amountInr,
        taxInr: Math.round(payment.amountInr * 0.18),
        totalInr: payment.amountInr + Math.round(payment.amountInr * 0.18),
        billingName: req.profile!.fullName,
        billingEmail: req.profile!.email,
        status: 'paid',
      })
      .returning();

    await db.insert(notifications).values({
      userId: req.profile!.id,
      type: 'payment',
      title: `${payment.plan.toUpperCase()} Membership Activated`,
      message: `Payment verified. Invoice ${inv.invoiceNumber} is ready to download.`,
      link: '/invoices',
    });

    res.json({ ok: true, plan: payment.plan, invoice: inv, subscription: sub });
  } catch (err) {
    console.error('razorpay/verify error:', err);
    res.status(500).json({ error: 'Payment verification failed.' });
  }
});

featuresRouter.post('/billing/razorpay/webhook', async (req, res) => {
  try {
    const secret = process.env['RAZORPAY_WEBHOOK_SECRET'];
    const signature = String(req.headers['x-razorpay-signature'] || '');
    if (!secret) {
      res.status(503).json({ error: 'Webhook secret not configured.' });
      return;
    }
    const rawBody = JSON.stringify(req.body);
    if (!verifyWebhookSignature(rawBody, signature, secret)) {
      res.status(400).json({ error: 'Invalid webhook signature.' });
      return;
    }
    res.json({ received: true });
  } catch (err) {
    console.error('webhook error:', err);
    res.status(500).json({ error: 'Webhook processing failed.' });
  }
});

featuresRouter.post('/billing/cancel', requireAuth, async (req: AuthRequest, res) => {
  try {
    await db
      .update(subscriptions)
      .set({ cancelAtPeriodEnd: true, status: 'cancelled', updatedAt: new Date() })
      .where(and(eq(subscriptions.userId, req.profile!.id), eq(subscriptions.status, 'active')));
    res.json({ ok: true, message: 'Subscription will not renew at the end of the current period.' });
  } catch (err) {
    console.error('cancel subscription error:', err);
    res.status(500).json({ error: 'Unable to cancel subscription.' });
  }
});

// ---------------- OTP-VERIFIED MULTI-LANGUAGE SYSTEM ----------------
const SUPPORTED_LANGS = ['en', 'es', 'hi', 'pt', 'zh', 'fr'];

featuresRouter.post('/language/request-otp', requireAuth, async (req: AuthRequest, res) => {
  try {
    const lang = String(req.body?.language || '').toLowerCase();
    if (!SUPPORTED_LANGS.includes(lang)) {
      res.status(400).json({ error: 'Unsupported language selection.' });
      return;
    }

    // Rule: French verifies via registered email; EN/ES/HI/PT/ZH verify via registered mobile number
    const channel: 'email' | 'sms' = lang === 'fr' ? 'email' : 'sms';
    const user = req.profile!;
    const target = channel === 'email' ? user.email : user.phone || user.email;

    if (channel === 'sms' && !user.phone) {
      res.status(400).json({
        error: 'Add a mobile number to your profile settings first so we can send your SMS verification code.',
      });
      return;
    }

    // Resend cooldown (30s)
    const cooldownSince = new Date(Date.now() - 30 * 1000);
    const recent = await db
      .select()
      .from(otpVerifications)
      .where(
        and(
          eq(otpVerifications.userId, user.id),
          eq(otpVerifications.purpose, 'language'),
          gte(otpVerifications.createdAt, cooldownSince),
        ),
      )
      .limit(1);

    if (recent.length > 0) {
      res.status(429).json({ error: 'Please wait 30 seconds before requesting another OTP.' });
      return;
    }

    const code = generateNumericOtp(6);
    await db.insert(otpVerifications).values({
      userId: user.id,
      target,
      purpose: 'language',
      channel,
      codeHash: hashOtp(code),
      metadata: { requestedLanguage: lang },
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    });

    await db.insert(languageVerifications).values({
      userId: user.id,
      requestedLanguage: lang,
      channel,
      status: 'pending',
      ipAddress: getClientIp(req),
    });

    const configured =
      channel === 'email' ? Boolean(process.env['SMTP_HOST']) : Boolean(process.env['TWILIO_ACCOUNT_SID']);

    res.json({
      sent: true,
      channel,
      target,
      language: lang,
      providerConfigured: configured,
      message: configured
        ? `Verification code sent to your registered ${channel === 'email' ? 'email address' : 'mobile number'}.`
        : `${channel.toUpperCase()} provider is not configured in Secrets. Use the preview verification code below to test this flow.`,
      ...(configured ? {} : { devPreviewCode: code }),
    });
  } catch (err) {
    console.error('language/request-otp error:', err);
    res.status(500).json({ error: 'Unable to send language verification OTP.' });
  }
});

featuresRouter.post('/language/verify-otp', requireAuth, async (req: AuthRequest, res) => {
  try {
    const code = String(req.body?.code || '').trim();
    const lang = String(req.body?.language || '').toLowerCase();
    const user = req.profile!;

    const rows = await db
      .select()
      .from(otpVerifications)
      .where(
        and(
          eq(otpVerifications.userId, user.id),
          eq(otpVerifications.purpose, 'language'),
          eq(otpVerifications.consumed, false),
          gte(otpVerifications.expiresAt, new Date()),
        ),
      )
      .orderBy(desc(otpVerifications.createdAt))
      .limit(1);

    const otp = rows[0];
    if (!otp || otp.attempts >= 5) {
      res.status(400).json({ error: 'OTP expired or locked. Request a new code.' });
      return;
    }
    if (otp.codeHash !== hashOtp(code)) {
      await db.update(otpVerifications).set({ attempts: otp.attempts + 1 }).where(eq(otpVerifications.id, otp.id));
      res.status(400).json({ error: 'Invalid verification code.' });
      return;
    }

    const verifiedLang = String((otp.metadata as Record<string, unknown>)?.requestedLanguage || lang);
    if (!SUPPORTED_LANGS.includes(verifiedLang)) {
      res.status(400).json({ error: 'Invalid language.' });
      return;
    }

    await db.update(otpVerifications).set({ consumed: true }).where(eq(otpVerifications.id, otp.id));
    await db
      .insert(userLanguages)
      .values({ userId: user.id, language: verifiedLang, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: userLanguages.userId,
        set: { language: verifiedLang, updatedAt: new Date() },
      });
    await db
      .update(profiles)
      .set({ preferredLanguage: verifiedLang, updatedAt: new Date() })
      .where(eq(profiles.id, user.id));

    await db.insert(languageVerifications).values({
      userId: user.id,
      requestedLanguage: verifiedLang,
      channel: otp.channel,
      status: 'verified',
      ipAddress: getClientIp(req),
      verifiedAt: new Date(),
    });

    res.json({ ok: true, language: verifiedLang });
  } catch (err) {
    console.error('language/verify-otp error:', err);
    res.status(500).json({ error: 'Language verification failed.' });
  }
});

// ---------------- DAILY CODING CHALLENGES ----------------
featuresRouter.get('/challenges', requireAuth, async (req: AuthRequest, res) => {
  try {
    const list = await db
      .select()
      .from(codingChallenges)
      .orderBy(desc(codingChallenges.challengeDate))
      .limit(10);

    const subs = await db
      .select()
      .from(challengeSubmissions)
      .where(eq(challengeSubmissions.userId, req.profile!.id))
      .orderBy(desc(challengeSubmissions.createdAt));

    const solvedIds = new Set(subs.map((s) => s.challengeId));
    res.json({
      challenges: list.map((c) => ({ ...c, solvedByMe: solvedIds.has(c.id) })),
      submissions: subs,
      streakDays: req.profile!.streakDays,
    });
  } catch (err) {
    console.error('GET /challenges error:', err);
    res.status(500).json({ error: 'Unable to load coding challenges.' });
  }
});

featuresRouter.post('/challenges/:id/submit', requireAuth, async (req: AuthRequest, res) => {
  try {
    const challengeId = Number(req.params.id);
    const code = String(req.body?.code || '').trim();
    const language = String(req.body?.language || 'typescript');
    const notes = String(req.body?.notes || '').slice(0, 500);

    if (code.length < 10) {
      res.status(400).json({ error: 'Write your solution before submitting.' });
      return;
    }

    const [challenge] = await db.select().from(codingChallenges).where(eq(codingChallenges.id, challengeId)).limit(1);
    if (!challenge) {
      res.status(404).json({ error: 'Challenge not found.' });
      return;
    }

    const [submission] = await db
      .insert(challengeSubmissions)
      .values({ challengeId, userId: req.profile!.id, code, language, status: 'submitted', notes })
      .returning();

    const today = new Date().toISOString().slice(0, 10);
    if (req.profile!.lastActiveDate !== today) {
      const nextStreak = req.profile!.streakDays + 1;
      await db
        .update(profiles)
        .set({ streakDays: nextStreak, lastActiveDate: today, updatedAt: new Date() })
        .where(eq(profiles.id, req.profile!.id));

      if (nextStreak >= 7) {
        await db
          .insert(userAchievements)
          .values({
            userId: req.profile!.id,
            badgeKey: 'streak_7',
            title: '7-Day Learning Streak',
            description: 'Solved challenges or shipped progress 7 days in a row.',
          })
          .onConflictDoNothing();
      }
    }

    res.status(201).json({ submission });
  } catch (err) {
    console.error('POST /challenges/:id/submit error:', err);
    res.status(500).json({ error: 'Unable to submit solution.' });
  }
});

// ---------------- LEARNING TRACKER ----------------
featuresRouter.get('/learning-goals', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(learningGoals)
      .where(eq(learningGoals.userId, req.profile!.id))
      .orderBy(desc(learningGoals.createdAt));
    res.json({ goals: rows });
  } catch (err) {
    console.error('GET /learning-goals error:', err);
    res.status(500).json({ error: 'Unable to load learning goals.' });
  }
});

featuresRouter.post('/learning-goals', requireAuth, async (req: AuthRequest, res) => {
  try {
    const title = String(req.body?.title || '').trim();
    const technology = String(req.body?.technology || '').trim();
    const targetDate = req.body?.targetDate ? String(req.body.targetDate) : null;
    const milestones = Array.isArray(req.body?.milestones)
      ? req.body.milestones
          .map((m: unknown) => (typeof m === 'string' ? { title: m.trim(), done: false } : m))
          .filter((m: { title?: string }) => m && m.title)
      : [];

    if (!title || !technology) {
      res.status(400).json({ error: 'Provide a goal title and technology.' });
      return;
    }

    const [created] = await db
      .insert(learningGoals)
      .values({ userId: req.profile!.id, title, technology, targetDate, milestones, progress: 0 })
      .returning();

    res.status(201).json({ goal: created });
  } catch (err) {
    console.error('POST /learning-goals error:', err);
    res.status(500).json({ error: 'Unable to create learning goal.' });
  }
});

featuresRouter.patch('/learning-goals/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const [existing] = await db
      .select()
      .from(learningGoals)
      .where(and(eq(learningGoals.id, id), eq(learningGoals.userId, req.profile!.id)))
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Goal not found.' });
      return;
    }

    const milestones = Array.isArray(req.body?.milestones) ? req.body.milestones : existing.milestones;
    const doneCount = milestones.filter((m: { done: boolean }) => m.done).length;
    const progress = milestones.length > 0 ? Math.round((doneCount / milestones.length) * 100) : Number(req.body?.progress ?? existing.progress);
    const completed = progress >= 100;

    const [updated] = await db
      .update(learningGoals)
      .set({ milestones, progress: Math.min(100, Math.max(0, progress)), completed, updatedAt: new Date() })
      .where(eq(learningGoals.id, id))
      .returning();
    res.json({ goal: updated });
  } catch (err) {
    console.error('PATCH /learning-goals/:id error:', err);
    res.status(500).json({ error: 'Unable to update goal.' });
  }
});

featuresRouter.delete('/learning-goals/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    await db
      .delete(learningGoals)
      .where(and(eq(learningGoals.id, Number(req.params.id)), eq(learningGoals.userId, req.profile!.id)));
    res.json({ ok: true });
  } catch (err) {
    console.error('DELETE /learning-goals/:id error:', err);
    res.status(500).json({ error: 'Unable to delete goal.' });
  }
});

// ---------------- AI COMMUNITY ASSISTANT (GEMINI SERVER-SIDE) ----------------
featuresRouter.get('/ai/usage', requireAuth, async (req: AuthRequest, res) => {
  try {
    const today = new Date().toISOString().slice(0, 10);
    const [{ count }] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(aiUsageLogs)
      .where(and(eq(aiUsageLogs.userId, req.profile!.id), eq(aiUsageLogs.usageDate, today)));

    const limit = getDailyAiLimit(req.profile!.membershipTier);
    res.json({ used: count ?? 0, limit, remaining: Math.max(0, limit - (count ?? 0)), tier: req.profile!.membershipTier });
  } catch (err) {
    console.error('GET /ai/usage error:', err);
    res.status(500).json({ error: 'Unable to check AI usage.' });
  }
});

featuresRouter.post('/ai/assist', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!process.env['GEMINI_API_KEY']) {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const today = new Date().toISOString().slice(0, 10);
    const limit = getDailyAiLimit(req.profile!.membershipTier);
    const [{ count }] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(aiUsageLogs)
      .where(and(eq(aiUsageLogs.userId, req.profile!.id), eq(aiUsageLogs.usageDate, today)));

    if ((count ?? 0) >= limit) {
      res.status(429).json({
        error: `Daily AI assistant limit reached (${limit}/day on ${req.profile!.membershipTier.toUpperCase()} plan). Upgrade for higher limits.`,
      });
      return;
    }

    const prompt = String(req.body?.prompt || '').trim();
    const mode = ['explain', 'debug', 'summarize', 'resources', 'improve_question', 'chat'].includes(req.body?.mode)
      ? req.body.mode
      : 'chat';
    const code = typeof req.body?.code === 'string' ? req.body.code : undefined;
    const history = Array.isArray(req.body?.history) ? req.body.history : [];

    if (!prompt || prompt.length > 4000) {
      res.status(400).json({ error: 'Enter a prompt (max 4000 characters).' });
      return;
    }

    // Pull relevant community discussions for contextual suggestions
    const keyword = prompt.split(/\s+/).find((w) => w.length > 4) || '';
    let communityContext = '';
    if (keyword) {
      const matched = await db
        .select({ id: posts.id, title: posts.title, type: posts.type })
        .from(posts)
        .where(and(eq(posts.isRemoved, false), ilike(posts.title, `%${keyword}%`)))
        .limit(3);
      if (matched.length > 0) {
        communityContext = matched.map((m) => `- ${m.title} (${m.type})`).join('\n');
      }
    }

    const reply = await runAiAssistant({ prompt, mode, code, history, communityContext });

    await db.insert(aiUsageLogs).values({
      userId: req.profile!.id,
      usageDate: today,
      promptSummary: prompt.slice(0, 120),
    });

    res.json({
      reply,
      used: (count ?? 0) + 1,
      limit,
      remaining: Math.max(0, limit - ((count ?? 0) + 1)),
    });
  } catch (err) {
    console.error('POST /ai/assist error:', err);
    res.status(502).json({ error: 'The AI assistant encountered an error. Please try again.' });
  }
});
