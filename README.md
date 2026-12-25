# TECHNOVA — Developer Community & Social Learning Platform

> **Build. Share. Learn. Grow Together.**

Full-stack developer community platform built with React, TypeScript, Vite, Tailwind CSS, Express.js, WebSockets, PostgreSQL (Cloud SQL / Drizzle ORM), Firebase Authentication, Gemini AI, and Razorpay billing integration.

## Key Features

- **Landing & Workspace Shell**: Responsive dark/light theme (default dark), animated logo, live DB stats, trending discussions, featured developers, and 14-item sidebar navigation.
- **Authentication & Security**: Google sign-in via Firebase Auth, email/password (`scrypt`) & mobile OTP authentication, active session tracking (browser, OS, IP), trusted devices, revocation, and unrecognized-device alerts.
- **Forgot Password & Password Generator**: Strict backend-enforced 1 request per rolling 24-hour window (`"You can use this option only one time per day."`) + cryptographically secure letters-only password generator (20 chars, no digits/symbols).
- **Community Feed, Projects & Q&A**: Cursor-based pagination, likes, threaded comments, bookmarks, sharing, reporting, code blocks, daily question limits by plan, voting, answer acceptance, and community close-votes (250+ rep).
- **Reputation Engine & Atomic Transfers**: Automatic rewards/deductions with deduplication, privilege tiers (50/100/250/500 rep), and atomic PostgreSQL transactions for point transfers (>50 rep balance, max 50/tx, max 100/day).
- **Real-Time Notifications & Direct Messages**: WebSocket server attached to Express delivering live notifications and 1-to-1 chat with read receipts and user blocking.
- **Subscriptions & PDF Invoices**: Free (₹0), Bronze (₹99), Silver (₹299), and Gold (₹999) plans with Razorpay order creation, HMAC-SHA256 verification, webhook handler, and downloadable PDF invoices (`jspdf`).
- **OTP-Verified Multi-Language (6 Languages)**: English, Spanish, Hindi, Portuguese, Chinese (SMS OTP), and French (Email OTP) powered by `i18next`.
- **Daily Coding Challenges, Learning Tracker & AI Mentor**: Daily streak-tracked algorithm challenges, milestone goals, and server-side Gemini Engineering Mentor with membership-tiered daily quotas.
- **Admin Dashboard**: KPI overview, user/role management, moderation report queue (-10 rep content removal), payments, login activity logs, and audit trail.

## Environment Variables

Copy `.env.example` and configure your secrets server-side:

- `GEMINI_API_KEY`: Server-side Gemini API key for the AI Engineering Mentor.
- `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME`, `SQL_ADMIN_USER`, `SQL_ADMIN_PASSWORD`: PostgreSQL connection settings.
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`: Optional for live Razorpay checkout & webhooks.
- `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`: Optional Stripe alternative.
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`: Optional email OTP & invoice delivery.
- `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER`: Optional SMS OTP delivery.

> **Note**: When SMS, email, or Razorpay credentials are unset, OTP endpoints clearly label a development preview code and payment checkout instructs you to configure live credentials rather than faking payment success.

## Local Development

```bash
npm install
npx drizzle-kit push --config=src/db/drizzle.config.ts
npm run dev
```

## Production Deployment

1. Build frontend: `npm run build`
2. Start full-stack server: `npm start`
3. Reference Supabase RLS policies live in `src/db/migrations/0001_technova_rls_and_indexes.sql`.
4. Vercel SPA & security header configuration is provided in `vercel.json`.

## Production Security Checklist

- [ ] Configure `RAZORPAY_*`, `SMTP_*`, and `TWILIO_*` secrets strictly on the server.
- [ ] Ensure `GEMINI_API_KEY` is never exposed to client bundles.
- [ ] Verify HTTPS and reverse-proxy `trust proxy` configuration.
- [ ] Restrict `ADMIN_BOOTSTRAP_EMAIL` to your operator account.
- [ ] Apply Row Level Security policies if migrating directly to Supabase PostgreSQL.
