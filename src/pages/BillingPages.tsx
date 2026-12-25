import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Download, FileText } from 'lucide-react';
import { jsPDF } from 'jspdf';
import { useAuth } from '../context/AuthContext.tsx';
import { authFetch } from '../lib/firebase.ts';

interface BillingStatus {
  currentTier: string;
  subscription: { plan: string; status: string; amountInr: number; currentPeriodEnd: string; cancelAtPeriodEnd: boolean } | null;
  payments: { id: number; providerOrderId: string; plan: string; amountInr: number; status: string; createdAt: string }[];
  invoices: {
    id: number;
    invoiceNumber: string;
    plan: string;
    amountInr: number;
    taxInr: number;
    totalInr: number;
    billingName: string;
    billingEmail: string;
    status: string;
    issuedAt: string;
  }[];
  razorpayConfigured: boolean;
  stripeConfigured: boolean;
}

const PLANS = [
  {
    id: 'free',
    name: 'Free Plan',
    price: 0,
    target: 'For students and newcomers',
    features: ['1 question per day', 'Basic search', 'Standard profile', 'Basic bookmarks', '5 daily AI queries'],
  },
  {
    id: 'bronze',
    name: 'Bronze Plan',
    price: 99,
    target: 'For consistent learners',
    features: ['5 questions per day', 'Bronze profile badge', 'Advanced search filters', '20 daily AI queries'],
  },
  {
    id: 'silver',
    name: 'Silver Plan',
    price: 299,
    target: 'For active engineers',
    features: ['15 questions per day', 'Silver profile badge', 'Priority support', 'Enhanced profile visibility', 'Unlimited bookmarks', '60 daily AI queries'],
    featured: true,
  },
  {
    id: 'gold',
    name: 'Gold Plan',
    price: 999,
    target: 'For mentors and technical leads',
    features: ['Unlimited questions', 'Gold profile badge', 'Highest search priority', 'Featured profile visibility', 'Priority customer support', '250 daily AI queries'],
  },
];

export function downloadInvoicePdf(inv: BillingStatus['invoices'][number]) {
  const doc = new jsPDF();
  doc.setFontSize(22);
  doc.text('TECHNOVA', 20, 24);
  doc.setFontSize(10);
  doc.text('Developer Community & Social Learning Platform', 20, 31);
  doc.setFontSize(14);
  doc.text(`Invoice: ${inv.invoiceNumber}`, 20, 48);
  doc.setFontSize(10);
  doc.text(`Issued: ${new Date(inv.issuedAt).toLocaleDateString()}`, 20, 56);
  doc.text(`Billed To: ${inv.billingName} (${inv.billingEmail})`, 20, 64);
  doc.text(`Plan: ${inv.plan.toUpperCase()} Monthly Membership`, 20, 80);
  doc.text(`Subtotal: INR ${inv.amountInr}.00`, 20, 92);
  doc.text(`GST (18%): INR ${inv.taxInr}.00`, 20, 100);
  doc.setFontSize(12);
  doc.text(`Total Paid: INR ${inv.totalInr}.00`, 20, 114);
  doc.setFontSize(10);
  doc.text(`Status: ${inv.status.toUpperCase()}`, 20, 124);
  doc.save(`${inv.invoiceNumber}.pdf`);
}

export function PremiumPage() {
  const { user } = useAuth();
  const [status, setStatus] = useState<BillingStatus | null>(null);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!user) return;
    authFetch('/api/billing/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setStatus(d))
      .catch(() => {});
  }, [user]);

  const startCheckout = async (planId: string) => {
    setNotice('');
    if (!user) {
      setNotice('Please sign in to select a membership plan.');
      return;
    }
    if (planId === 'free') {
      setNotice('You are on the Free plan baseline.');
      return;
    }
    const res = await authFetch('/api/billing/razorpay/order', {
      method: 'POST',
      body: JSON.stringify({ plan: planId }),
    });
    const data = await res.json();
    if (!res.ok) {
      setNotice(data.error || 'Payment checkout could not be initialized.');
      return;
    }
    setNotice(`Razorpay order ${data.order.id} created (₹${data.amountInr}/mo). Complete checkout with verified signature callback.`);
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Premium Membership</h1>
        <p className="text-sm text-slate-500 mt-1">
          Recurring monthly billing verified server-side via Razorpay HMAC signatures and idempotent webhooks.
        </p>
      </div>

      {status && !status.razorpayConfigured && (
        <div className="p-4 rounded-xl border border-amber-500/30 bg-amber-500/10 text-xs text-amber-700 dark:text-amber-300">
          Live checkout requires <code className="font-mono">RAZORPAY_KEY_ID</code>, <code className="font-mono">RAZORPAY_KEY_SECRET</code>, and <code className="font-mono">RAZORPAY_WEBHOOK_SECRET</code> in environment secrets.
          No simulated payment activation is allowed.
        </div>
      )}

      {notice && (
        <div className="p-4 rounded-xl border border-blue-500/30 bg-blue-500/10 text-xs text-blue-700 dark:text-cyan-300">
          {notice}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
        {PLANS.map((plan) => {
          const isCurrent = user?.membershipTier === plan.id;
          return (
            <div
              key={plan.id}
              className={`rounded-xl p-6 flex flex-col border ${
                plan.featured
                  ? 'border-blue-500 bg-white dark:bg-[#121A2B]'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101725]'
              }`}
            >
              <p className="text-base font-semibold">{plan.name}</p>
              <p className="text-xs text-slate-500 mt-1">{plan.target}</p>
              <div className="mt-4 flex items-baseline gap-1">
                <span className="text-3xl font-bold font-mono tabular-nums">₹{plan.price}</span>
                <span className="text-xs text-slate-500">/month</span>
              </div>
              <ul className="mt-5 space-y-2.5 text-sm text-slate-600 dark:text-slate-300 flex-1">
                {plan.features.map((f) => (
                  <li key={f} className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                disabled={isCurrent}
                onClick={() => startCheckout(plan.id)}
                className={`mt-6 py-2.5 px-4 rounded-lg text-sm font-medium transition-colors cursor-pointer disabled:opacity-60 ${
                  plan.featured
                    ? 'bg-blue-600 hover:bg-blue-500 text-white'
                    : 'border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {isCurrent ? 'Current Plan' : `Select ${plan.name}`}
              </button>
            </div>
          );
        })}
      </div>

      {user && (
        <div className="flex gap-4 text-sm">
          <Link to="/subscription" className="text-blue-600 dark:text-blue-400 hover:underline">Manage Subscription</Link>
          <Link to="/invoices" className="text-blue-600 dark:text-blue-400 hover:underline">View Invoices</Link>
        </div>
      )}
    </div>
  );
}

export function SubscriptionPage() {
  const [status, setStatus] = useState<BillingStatus | null>(null);
  const [message, setMessage] = useState('');

  useEffect(() => {
    authFetch('/api/billing/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setStatus(d));
  }, []);

  const cancelSub = async () => {
    const res = await authFetch('/api/billing/cancel', { method: 'POST' });
    const data = await res.json();
    setMessage(data.message || data.error || '');
    const refreshed = await authFetch('/api/billing/status');
    if (refreshed.ok) setStatus(await refreshed.json());
  };

  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="text-2xl font-bold tracking-tight">Subscription Management</h1>
      {message && <div className="p-3 rounded-lg bg-blue-500/10 border border-blue-500/30 text-xs">{message}</div>}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101725] p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500">Active Tier</p>
            <p className="text-xl font-bold capitalize">{status?.currentTier || 'free'}</p>
          </div>
          <Link to="/premium" className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium">
            Change Plan
          </Link>
        </div>
        {status?.subscription ? (
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 text-sm space-y-1">
            <p>Status: <strong className="capitalize">{status.subscription.status}</strong></p>
            <p>Renewal Date: <span className="font-mono">{new Date(status.subscription.currentPeriodEnd).toLocaleDateString()}</span></p>
            {status.subscription.status === 'active' && (
              <button type="button" onClick={cancelSub} className="mt-3 text-xs text-rose-500 hover:underline cursor-pointer">
                Cancel Renewal
              </button>
            )}
          </div>
        ) : (
          <p className="text-xs text-slate-500">No active paid subscription on file.</p>
        )}
      </div>
    </div>
  );
}

export function InvoicesPage() {
  const [status, setStatus] = useState<BillingStatus | null>(null);

  useEffect(() => {
    authFetch('/api/billing/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setStatus(d));
  }, []);

  return (
    <div className="max-w-4xl space-y-6">
      <h1 className="text-2xl font-bold tracking-tight">Invoices & Payment History</h1>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101725] overflow-hidden">
        {!status?.invoices?.length ? (
          <div className="p-10 text-center space-y-2 text-sm text-slate-500">
            <FileText className="w-8 h-8 mx-auto opacity-50" />
            <p>No invoices issued yet. Completed membership payments generate downloadable PDF invoices here.</p>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
              <tr>
                <th className="py-3 px-4 text-left">Invoice</th>
                <th className="py-3 px-4 text-left">Plan</th>
                <th className="py-3 px-4 text-right">Total</th>
                <th className="py-3 px-4 text-right">PDF</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {status.invoices.map((inv) => (
                <tr key={inv.id}>
                  <td className="py-3 px-4 font-mono text-xs">{inv.invoiceNumber}</td>
                  <td className="py-3 px-4 capitalize">{inv.plan}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">₹{inv.totalInr}</td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => downloadInvoicePdf(inv)}
                      className="inline-flex items-center gap-1 text-xs text-blue-600 dark:text-cyan-400 hover:underline cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" /> PDF
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

export function PaymentResultPage({ success }: { success: boolean }) {
  return (
    <div className="max-w-lg mx-auto py-16 text-center space-y-4">
      <h1 className="text-2xl font-bold">{success ? 'Payment Verified' : 'Payment Incomplete'}</h1>
      <p className="text-sm text-slate-500">
        {success
          ? 'Your membership upgrade has been verified and activated. Your invoice PDF is available under Invoices.'
          : 'The payment could not be verified. No membership charge was activated.'}
      </p>
      <div className="flex justify-center gap-3 pt-2">
        <Link to="/invoices" className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm">
          View Invoices
        </Link>
        <Link to="/feed" className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm">
          Return to Feed
        </Link>
      </div>
    </div>
  );
}
