import React, { useCallback, useEffect, useState } from 'react';
import { NavLink } from 'react-router-dom';
import { Globe, Monitor, Shield, Smartphone, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { authFetch } from '../lib/firebase.ts';

function SettingsTabs() {
  const tabs = [
    { to: '/settings', label: 'Profile', end: true },
    { to: '/settings/language', label: 'Language (OTP)' },
    { to: '/settings/security', label: 'Security' },
    { to: '/settings/sessions', label: 'Sessions & Devices' },
  ];
  return (
    <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-900 w-fit overflow-x-auto max-w-full">
      {tabs.map((t) => (
        <NavLink
          key={t.to}
          to={t.to}
          end={t.end}
          className={({ isActive }) =>
            `px-3.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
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

export function SettingsPage() {
  const { user, refreshUser } = useAuth();
  const [form, setForm] = useState({
    fullName: user?.fullName || '',
    bio: user?.bio || '',
    location: user?.location || '',
    phone: user?.phone || '',
    githubUrl: user?.githubUrl || '',
    linkedinUrl: user?.linkedinUrl || '',
    websiteUrl: user?.websiteUrl || '',
    skills: (user?.skills || []).join(', '),
  });
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (user) {
      setForm({
        fullName: user.fullName || '',
        bio: user.bio || '',
        location: user.location || '',
        phone: user.phone || '',
        githubUrl: user.githubUrl || '',
        linkedinUrl: user.linkedinUrl || '',
        websiteUrl: user.websiteUrl || '',
        skills: (user.skills || []).join(', '),
      });
    }
  }, [user]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage('');
    const res = await authFetch('/api/profiles/me', {
      method: 'PATCH',
      body: JSON.stringify({
        ...form,
        skills: form.skills.split(',').map((s) => s.trim()).filter(Boolean),
      }),
    });
    const data = await res.json();
    if (res.ok) {
      await refreshUser();
      setMessage(
        data.bonusAwarded
          ? 'Profile saved. You earned the +10 reputation profile completion bonus.'
          : 'Profile settings saved.',
      );
    } else {
      setMessage(data.error || 'Could not save profile.');
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
        <p className="text-sm text-slate-500 mt-1">Manage your developer identity, preferences, and account security.</p>
      </div>
      <SettingsTabs />

      <form onSubmit={handleSave} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101725] p-6 space-y-4">
        {message && <div className="p-3 rounded-lg bg-blue-500/10 border border-blue-500/30 text-xs text-blue-600 dark:text-cyan-300">{message}</div>}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Full Name</label>
            <input
              type="text"
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Location</label>
            <input
              type="text"
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
              placeholder="Bengaluru, India"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-500 mb-1">Bio</label>
          <textarea
            rows={3}
            value={form.bio}
            onChange={(e) => setForm({ ...form, bio: e.target.value })}
            className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Mobile Number (SMS OTP)</label>
            <input
              type="tel"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="+91 98765 43210"
              className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Skills (comma separated)</label>
            <input
              type="text"
              value={form.skills}
              onChange={(e) => setForm({ ...form, skills: e.target.value })}
              placeholder="TypeScript, React, PostgreSQL"
              className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
            />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">GitHub URL</label>
            <input
              type="url"
              value={form.githubUrl}
              onChange={(e) => setForm({ ...form, githubUrl: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">LinkedIn URL</label>
            <input
              type="url"
              value={form.linkedinUrl}
              onChange={(e) => setForm({ ...form, linkedinUrl: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
            />
          </div>
        </div>
        <button type="submit" className="px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium cursor-pointer">
          Save Profile
        </button>
      </form>
    </div>
  );
}

const LANGUAGES = [
  { code: 'en', label: 'English', channel: 'SMS OTP' },
  { code: 'es', label: 'Español', channel: 'SMS OTP' },
  { code: 'hi', label: 'हिन्दी (Hindi)', channel: 'SMS OTP' },
  { code: 'pt', label: 'Português', channel: 'SMS OTP' },
  { code: 'zh', label: '中文 (Chinese)', channel: 'SMS OTP' },
  { code: 'fr', label: 'Français (French)', channel: 'Email OTP' },
];

export function LanguageSettingsPage() {
  const { language, applyLanguage } = useAuth();
  const [selected, setSelected] = useState(language);
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [devPreviewCode, setDevPreviewCode] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const requestOtp = async () => {
    setError('');
    setMessage('');
    setDevPreviewCode(null);
    const res = await authFetch('/api/language/request-otp', {
      method: 'POST',
      body: JSON.stringify({ language: selected }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || 'Could not send OTP.');
      return;
    }
    setOtpSent(true);
    setMessage(data.message);
    if (data.devPreviewCode) setDevPreviewCode(data.devPreviewCode);
  };

  const verifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const res = await authFetch('/api/language/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ language: selected, code: otpCode }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || 'Verification failed.');
      return;
    }
    applyLanguage(data.language);
    setOtpSent(false);
    setOtpCode('');
    setDevPreviewCode(null);
    setMessage(`Language verified and updated to ${data.language.toUpperCase()}.`);
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <Globe className="w-6 h-6 text-blue-500" /> Language Verification
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          French switches verify via registered email. English, Spanish, Hindi, Portuguese, and Chinese verify via registered mobile number.
        </p>
      </div>
      <SettingsTabs />

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101725] p-6 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {LANGUAGES.map((l) => (
            <button
              key={l.code}
              type="button"
              onClick={() => {
                setSelected(l.code);
                setOtpSent(false);
                setDevPreviewCode(null);
              }}
              className={`p-4 rounded-xl border text-left transition-colors cursor-pointer ${
                selected === l.code
                  ? 'border-blue-500 bg-blue-500/10'
                  : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900'
              }`}
            >
              <p className="text-sm font-semibold">{l.label}</p>
              <p className="text-xs text-slate-500 mt-0.5">{l.channel}</p>
            </button>
          ))}
        </div>

        {error && <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-500">{error}</div>}
        {message && <div className="p-3 rounded-lg bg-blue-500/10 border border-blue-500/30 text-xs text-blue-600 dark:text-cyan-300">{message}</div>}
        {devPreviewCode && (
          <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-600 dark:text-amber-300 flex items-center gap-2">
            <Smartphone className="w-4 h-4 shrink-0" />
            <span>Preview OTP (provider unset): <strong className="font-mono">{devPreviewCode}</strong></span>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={requestOtp}
            className="px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium cursor-pointer"
          >
            Send Verification Code ({selected === 'fr' ? 'Email' : 'SMS'})
          </button>
        </div>

        {otpSent && (
          <form onSubmit={verifyOtp} className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap gap-3">
            <input
              type="text"
              required
              maxLength={6}
              placeholder="Enter 6-digit OTP"
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value)}
              className="px-3.5 py-2 text-sm font-mono tracking-widest rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
            />
            <button type="submit" className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium cursor-pointer">
              Verify & Apply Language
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

interface SessionRow {
  id: number;
  browser: string;
  browserVersion: string;
  os: string;
  deviceType: string;
  ipAddress: string;
  isTrusted: boolean;
  isActive: boolean;
  isSuspicious: boolean;
  isCurrent: boolean;
  lastActiveAt: string;
}

interface TrustedRow {
  id: number;
  label: string;
  browser: string;
  os: string;
  lastIp: string;
  createdAt: string;
}

export function SessionsSecurityPage() {
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [trusted, setTrusted] = useState<TrustedRow[]>([]);
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    const res = await authFetch('/api/auth/sessions');
    if (res.ok) {
      const data = await res.json();
      setSessions(data.sessions || []);
      setTrusted(data.trustedDevices || []);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const revoke = async (id: number) => {
    await authFetch(`/api/auth/sessions/${id}`, { method: 'DELETE' });
    load();
  };

  const revokeOthers = async () => {
    await authFetch('/api/auth/sessions/revoke-others', { method: 'POST' });
    setNotice('Signed out all other active devices.');
    load();
  };

  const trustCurrent = async () => {
    await authFetch('/api/auth/sessions/trust', { method: 'POST', body: JSON.stringify({}) });
    setNotice('Current device marked as trusted.');
    load();
  };

  const removeTrusted = async (id: number) => {
    await authFetch(`/api/auth/sessions/trusted/${id}`, { method: 'DELETE' });
    load();
  };

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <Shield className="w-6 h-6 text-blue-500" /> Security & Device Sessions
        </h1>
        <p className="text-sm text-slate-500 mt-1">Monitor active sessions, IP addresses, browser metadata, and trusted devices.</p>
      </div>
      <SettingsTabs />

      {notice && <div className="p-3 rounded-lg bg-blue-500/10 border border-blue-500/30 text-xs">{notice}</div>}

      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={trustCurrent} className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-medium cursor-pointer">
          Mark Current Device Trusted
        </button>
        <button type="button" onClick={revokeOthers} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
          Log Out All Other Devices
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101725] overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 font-semibold text-sm">Login Activity & Sessions</div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {sessions.length === 0 ? (
            <p className="p-5 text-xs text-slate-500">No session records available yet.</p>
          ) : (
            sessions.map((s) => (
              <div key={s.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm">
                <div className="flex items-start gap-3">
                  <Monitor className="w-5 h-5 text-slate-400 mt-0.5 shrink-0" />
                  <div>
                    <p className="font-medium">
                      {s.browser} {s.browserVersion} on {s.os}
                      {s.isCurrent && <span className="ml-2 text-xs text-blue-500">Current</span>}
                      {s.isSuspicious && <span className="ml-2 text-xs text-amber-500">Unrecognized</span>}
                    </p>
                    <p className="text-xs text-slate-500 font-mono">
                      {s.ipAddress} · {s.deviceType} · {s.isActive ? 'Active' : 'Revoked'} · {new Date(s.lastActiveAt).toLocaleString()}
                    </p>
                  </div>
                </div>
                {s.isActive && !s.isCurrent && (
                  <button type="button" onClick={() => revoke(s.id)} className="text-xs text-rose-500 hover:underline cursor-pointer">
                    Revoke
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101725] overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 font-semibold text-sm">Trusted Devices</div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {trusted.length === 0 ? (
            <p className="p-5 text-xs text-slate-500">No trusted devices saved yet.</p>
          ) : (
            trusted.map((d) => (
              <div key={d.id} className="p-4 flex items-center justify-between text-sm">
                <div>
                  <p className="font-medium">{d.label}</p>
                  <p className="text-xs text-slate-500 font-mono">{d.lastIp} · Added {new Date(d.createdAt).toLocaleDateString()}</p>
                </div>
                <button type="button" onClick={() => removeTrusted(d.id)} className="p-2 text-slate-400 hover:text-rose-500 cursor-pointer">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
