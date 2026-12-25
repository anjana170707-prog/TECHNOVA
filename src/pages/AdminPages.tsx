import { useCallback, useEffect, useState } from 'react';
import { NavLink } from 'react-router-dom';
import { authFetch } from '../lib/firebase.ts';

function AdminTabs() {
  const tabs = [
    { to: '/admin', label: 'Overview', end: true },
    { to: '/admin/users', label: 'Users' },
    { to: '/admin/reports', label: 'Reports' },
    { to: '/admin/payments', label: 'Payments' },
    { to: '/admin/security', label: 'Security Logs' },
    { to: '/admin/audit-logs', label: 'Audit Trail' },
  ];
  return (
    <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-900 w-fit overflow-x-auto max-w-full">
      {tabs.map((t) => (
        <NavLink
          key={t.to}
          to={t.to}
          end={t.end}
          className={({ isActive }) =>
            `px-3.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 ${
              isActive ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'
            }`
          }
        >
          {t.label}
        </NavLink>
      ))}
    </div>
  );
}

export function AdminOverviewPage() {
  const [data, setData] = useState<{
    stats: Record<string, number>;
    recentRegistrations: { id: number; username: string; fullName: string; email: string; role: string; membershipTier: string; reputation: number; createdAt: string }[];
  } | null>(null);

  useEffect(() => {
    authFetch('/api/admin/overview')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setData(d));
  }, []);

  const kpis = data
    ? [
        { label: 'Total Users', value: data.stats.totalUsers },
        { label: 'Active Sessions', value: data.stats.activeUsers },
        { label: 'Premium Subscribers', value: data.stats.premiumSubscribers },
        { label: 'Posts & Projects', value: data.stats.totalPosts },
        { label: 'Questions', value: data.stats.totalQuestions },
        { label: 'Answers', value: data.stats.totalAnswers },
        { label: 'Pending Reports', value: data.stats.reportsReceived },
        { label: 'Suspended Users', value: data.stats.suspendedUsers },
        { label: 'Verified Revenue (INR)', value: `₹${data.stats.subscriptionRevenueInr}` },
      ]
    : [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Admin Dashboard</h1>
        <p className="text-sm text-slate-500 mt-1">Community operations, moderation queue, revenue metrics, and security oversight.</p>
      </div>
      <AdminTabs />

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
        {kpis.map((k) => (
          <div key={k.label} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101725] p-5">
            <p className="text-xs text-slate-500">{k.label}</p>
            <p className="text-2xl font-bold font-mono tabular-nums mt-2">{k.value}</p>
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101725] overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 font-semibold text-sm">Recent Registrations</div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
              <tr>
                <th className="py-2.5 px-4 text-left">Developer</th>
                <th className="py-2.5 px-4 text-left">Email</th>
                <th className="py-2.5 px-4 text-left">Role</th>
                <th className="py-2.5 px-4 text-right">Rep</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {data?.recentRegistrations.map((u) => (
                <tr key={u.id}>
                  <td className="py-2.5 px-4 font-medium">{u.fullName} (@{u.username})</td>
                  <td className="py-2.5 px-4 text-xs text-slate-500">{u.email}</td>
                  <td className="py-2.5 px-4 text-xs capitalize">{u.role.replace('_', ' ')}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums">{u.reputation}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function AdminUsersPage() {
  const [users, setUsers] = useState<{ id: number; username: string; fullName: string; email: string; role: string; membershipTier: string; reputation: number; isSuspended: boolean }[]>([]);
  const [query, setQuery] = useState('');

  const load = useCallback(async () => {
    const res = await authFetch(`/api/admin/users?q=${encodeURIComponent(query)}`);
    if (res.ok) {
      const data = await res.json();
      setUsers(data.users || []);
    }
  }, [query]);

  useEffect(() => {
    load();
  }, [load]);

  const setRole = async (id: number, role: string) => {
    await authFetch(`/api/admin/users/${id}/role`, { method: 'PATCH', body: JSON.stringify({ role }) });
    load();
  };

  const toggleSuspend = async (u: { id: number; isSuspended: boolean }) => {
    await authFetch(`/api/admin/users/${u.id}/${u.isSuspended ? 'unsuspend' : 'suspend'}`, {
      method: 'POST',
      body: JSON.stringify({ reason: 'Repeated policy violations' }),
    });
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h1 className="text-2xl font-bold tracking-tight">User Management</h1>
        <input
          type="search"
          placeholder="Search users..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="px-3 py-1.5 text-sm rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
        />
      </div>
      <AdminTabs />

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101725] overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
            <tr>
              <th className="py-3 px-4 text-left">User</th>
              <th className="py-3 px-4 text-left">Tier</th>
              <th className="py-3 px-4 text-left">Role</th>
              <th className="py-3 px-4 text-right">Rep</th>
              <th className="py-3 px-4 text-right">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {users.map((u) => (
              <tr key={u.id}>
                <td className="py-3 px-4">
                  <p className="font-medium">{u.fullName}</p>
                  <p className="text-xs text-slate-500">{u.email}</p>
                </td>
                <td className="py-3 px-4 capitalize text-xs">{u.membershipTier}</td>
                <td className="py-3 px-4">
                  <select
                    value={u.role}
                    onChange={(e) => setRole(u.id, e.target.value)}
                    className="px-2 py-1 text-xs rounded bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
                  >
                    <option value="free_user">Free User</option>
                    <option value="premium_user">Premium User</option>
                    <option value="moderator">Moderator</option>
                    <option value="admin">Admin</option>
                  </select>
                </td>
                <td className="py-3 px-4 text-right font-mono tabular-nums">{u.reputation}</td>
                <td className="py-3 px-4 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSuspend(u)}
                    className={`text-xs font-medium cursor-pointer hover:underline ${
                      u.isSuspended ? 'text-emerald-500' : 'text-rose-500'
                    }`}
                  >
                    {u.isSuspended ? 'Unsuspend' : 'Suspend'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function AdminReportsPage() {
  const [reports, setReports] = useState<{ id: number; targetType: string; targetId: number; reason: string; status: string; createdAt: string; reporter: { username: string } }[]>([]);

  const load = useCallback(async () => {
    const res = await authFetch('/api/admin/reports');
    if (res.ok) {
      const data = await res.json();
      setReports(data.reports || []);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const act = async (id: number, status: string, removeContent = false) => {
    await authFetch(`/api/admin/reports/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status, removeContent, resolutionNotes: `Marked ${status} by administrator.` }),
    });
    load();
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold tracking-tight">Reports & Moderation</h1>
      <AdminTabs />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101725] divide-y divide-slate-100 dark:divide-slate-800">
        {reports.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">No reports in the queue.</p>
        ) : (
          reports.map((r) => (
            <div key={r.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-xs text-slate-500 capitalize">
                  {r.targetType} #{r.targetId} · Reported by @{r.reporter.username} · Status: {r.status.replace('_', ' ')}
                </p>
                <p className="text-sm font-medium mt-1">{r.reason}</p>
              </div>
              <div className="flex flex-wrap gap-2 text-xs">
                <button type="button" onClick={() => act(r.id, 'under_review')} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 cursor-pointer">
                  Review
                </button>
                <button type="button" onClick={() => act(r.id, 'resolved', true)} className="px-3 py-1.5 rounded bg-rose-600 text-white cursor-pointer">
                  Remove & Penalize (-10 rep)
                </button>
                <button type="button" onClick={() => act(r.id, 'rejected')} className="px-3 py-1.5 rounded text-slate-500 hover:underline cursor-pointer">
                  Reject
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export function AdminPaymentsPage() {
  const [data, setData] = useState<{ payments: { id: number; providerOrderId: string; plan: string; amountInr: number; status: string; createdAt: string; user: { email: string } }[] }>({ payments: [] });

  useEffect(() => {
    authFetch('/api/admin/payments')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setData(d));
  }, []);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold tracking-tight">Payments & Subscriptions</h1>
      <AdminTabs />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101725] overflow-x-auto">
        {data.payments.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">No payment orders recorded yet.</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
              <tr>
                <th className="py-3 px-4 text-left">Order</th>
                <th className="py-3 px-4 text-left">Member</th>
                <th className="py-3 px-4 text-left">Plan</th>
                <th className="py-3 px-4 text-left">Status</th>
                <th className="py-3 px-4 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.payments.map((p) => (
                <tr key={p.id}>
                  <td className="py-3 px-4 font-mono text-xs">{p.providerOrderId}</td>
                  <td className="py-3 px-4 text-xs">{p.user.email}</td>
                  <td className="py-3 px-4 capitalize">{p.plan}</td>
                  <td className="py-3 px-4 capitalize text-xs">{p.status}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">₹{p.amountInr}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

export function AdminSecurityPage() {
  const [sessions, setSessions] = useState<{ id: number; browser: string; os: string; ipAddress: string; isSuspicious: boolean; isActive: boolean; createdAt: string; user: { email: string } }[]>([]);

  useEffect(() => {
    authFetch('/api/admin/security')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setSessions(d?.sessions || []));
  }, []);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold tracking-tight">Security & Login Activity</h1>
      <AdminTabs />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101725] overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
            <tr>
              <th className="py-3 px-4 text-left">Account</th>
              <th className="py-3 px-4 text-left">Device</th>
              <th className="py-3 px-4 text-left">IP</th>
              <th className="py-3 px-4 text-left">State</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {sessions.map((s) => (
              <tr key={s.id}>
                <td className="py-3 px-4 text-xs">{s.user.email}</td>
                <td className="py-3 px-4 text-xs">{s.browser} · {s.os}</td>
                <td className="py-3 px-4 font-mono text-xs">{s.ipAddress}</td>
                <td className="py-3 px-4 text-xs">
                  {s.isSuspicious ? 'Unrecognized device' : s.isActive ? 'Active' : 'Revoked'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function AdminAuditLogsPage() {
  const [logs, setLogs] = useState<{ id: number; action: string; targetType: string; targetId: string; ipAddress: string; createdAt: string; admin: { email: string } | null }[]>([]);

  useEffect(() => {
    authFetch('/api/admin/audit-logs')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setLogs(d?.logs || []));
  }, []);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold tracking-tight">Administrator Audit Trail</h1>
      <AdminTabs />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101725] overflow-x-auto">
        {logs.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">No administrative actions recorded yet.</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
              <tr>
                <th className="py-3 px-4 text-left">Action</th>
                <th className="py-3 px-4 text-left">Target</th>
                <th className="py-3 px-4 text-left">Administrator</th>
                <th className="py-3 px-4 text-right">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {logs.map((l) => (
                <tr key={l.id}>
                  <td className="py-3 px-4 font-mono text-xs">{l.action}</td>
                  <td className="py-3 px-4 text-xs">{l.targetType} #{l.targetId}</td>
                  <td className="py-3 px-4 text-xs">{l.admin?.email || 'System'}</td>
                  <td className="py-3 px-4 text-right text-xs text-slate-500">{new Date(l.createdAt).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
