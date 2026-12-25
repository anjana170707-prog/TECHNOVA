import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Award, Github, Globe, Linkedin, MapPin, MessageSquare, Send } from 'lucide-react';
import { Avatar } from '../components/Avatar.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import type { PostItem, UserProfile } from '../types/index.ts';

interface RepTx {
  id: number;
  amount: number;
  reason: string;
  actionType: string;
  createdAt: string;
}

interface Achievement {
  id: number;
  badgeKey: string;
  title: string;
  description: string;
  awardedAt: string;
}

export function ProfilePage() {
  const { username } = useParams();
  const navigate = useNavigate();
  const { user, refreshUser } = useAuth();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [achievements, setAchievements] = useState<Achievement[]>([]);
  const [repHistory, setRepHistory] = useState<RepTx[]>([]);
  const [followersCount, setFollowersCount] = useState(0);
  const [followingCount, setFollowingCount] = useState(0);
  const [isFollowing, setIsFollowing] = useState(false);
  const [loading, setLoading] = useState(true);

  // Reputation Transfer
  const [transferAmount, setTransferAmount] = useState('10');
  const [transferReason, setTransferReason] = useState('');
  const [transferMsg, setTransferMsg] = useState('');
  const [transferErr, setTransferErr] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = user ? await authFetch(`/api/profiles/${username}`) : await fetch(`/api/profiles/${username}`);
      if (res.ok) {
        const data = await res.json();
        setProfile(data.profile);
        setPosts(data.posts || []);
        setAchievements(data.achievements || []);
        setRepHistory(data.reputationHistory || []);
        setFollowersCount(data.followersCount ?? 0);
        setFollowingCount(data.followingCount ?? 0);
        setIsFollowing(Boolean(data.isFollowing));
      } else {
        setProfile(null);
      }
    } finally {
      setLoading(false);
    }
  }, [username, user]);

  useEffect(() => {
    load();
  }, [load]);

  const toggleFollow = async () => {
    if (!user || !profile) {
      navigate('/login');
      return;
    }
    const res = await authFetch(`/api/profiles/${profile.id}/follow`, { method: 'POST' });
    if (res.ok) {
      const data = await res.json();
      setIsFollowing(data.following);
      setFollowersCount((c) => c + (data.following ? 1 : -1));
    }
  };

  const startChat = async () => {
    if (!user || !profile) {
      navigate('/login');
      return;
    }
    const res = await authFetch('/api/conversations', {
      method: 'POST',
      body: JSON.stringify({ username: profile.username }),
    });
    if (res.ok) {
      navigate('/messages');
    }
  };

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setTransferMsg('');
    setTransferErr('');
    const res = await authFetch('/api/reputation/transfer', {
      method: 'POST',
      body: JSON.stringify({
        receiverUsername: profile.username,
        amount: Number(transferAmount),
        reason: transferReason,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setTransferErr(data.error || 'Transfer failed.');
      return;
    }
    setTransferMsg(`Transferred ${transferAmount} reputation points to @${profile.username}.`);
    setTransferReason('');
    await load();
    await refreshUser();
  };

  if (loading) return <div className="py-12 text-center text-sm text-slate-500">Loading developer profile...</div>;
  if (!profile) return <div className="py-12 text-center text-sm text-slate-500">Developer profile not found.</div>;

  const isMe = user?.id === profile.id;

  return (
    <div className="space-y-8">
      {/* Header Card */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101725] p-6 lg:p-8 flex flex-col md:flex-row gap-6 md:items-start justify-between">
        <div className="flex flex-col sm:flex-row gap-5">
          <Avatar src={profile.avatarUrl} name={profile.fullName} size="xl" />
          <div className="space-y-2">
            <div>
              <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{profile.fullName}</h1>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                @{profile.username} · <span className="capitalize">{profile.membershipTier} member</span> · <span className="capitalize">{profile.role.replace('_', ' ')}</span>
              </p>
            </div>
            {profile.bio && (
              <p className="text-sm text-slate-700 dark:text-slate-300 max-w-2xl leading-relaxed">{profile.bio}</p>
            )}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400 pt-1">
              {profile.location && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" /> {profile.location}
                </span>
              )}
              {profile.githubUrl && (
                <a href={profile.githubUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-blue-500">
                  <Github className="w-3.5 h-3.5" /> GitHub
                </a>
              )}
              {profile.linkedinUrl && (
                <a href={profile.linkedinUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-blue-500">
                  <Linkedin className="w-3.5 h-3.5" /> LinkedIn
                </a>
              )}
              {profile.websiteUrl && (
                <a href={profile.websiteUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-blue-500">
                  <Globe className="w-3.5 h-3.5" /> Website
                </a>
              )}
            </div>
            {profile.skills?.length > 0 && (
              <p className="text-xs font-mono text-blue-600 dark:text-cyan-400 pt-1">
                {profile.skills.join(' · ')}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-col items-start md:items-end gap-4 shrink-0">
          <div className="flex gap-5 text-sm tabular-nums">
            <div>
              <p className="font-mono font-bold text-slate-900 dark:text-white">{profile.reputation.toLocaleString()}</p>
              <p className="text-xs text-slate-500">Reputation</p>
            </div>
            <div>
              <p className="font-mono font-bold text-slate-900 dark:text-white">{followersCount}</p>
              <p className="text-xs text-slate-500">Followers</p>
            </div>
            <div>
              <p className="font-mono font-bold text-slate-900 dark:text-white">{followingCount}</p>
              <p className="text-xs text-slate-500">Following</p>
            </div>
          </div>
          {isMe ? (
            <Link
              to="/settings"
              className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-medium whitespace-nowrap"
            >
              Edit Profile
            </Link>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleFollow}
                className={`px-4 py-2 rounded-lg text-sm font-medium cursor-pointer whitespace-nowrap ${
                  isFollowing
                    ? 'border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white'
                    : 'bg-blue-600 hover:bg-blue-500 text-white'
                }`}
              >
                {isFollowing ? 'Following' : 'Follow'}
              </button>
              <button
                type="button"
                onClick={startChat}
                className="p-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Send message"
              >
                <MessageSquare className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 space-y-6">
          {/* Published Posts & Projects */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101725] p-6 space-y-4">
            <h2 className="text-base font-semibold">Recent Contributions</h2>
            {posts.length === 0 ? (
              <p className="text-sm text-slate-500">No published posts yet.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {posts.map((p) => (
                  <Link key={p.id} to={`/projects/${p.id}`} className="block py-3.5 hover:text-blue-500">
                    <p className="text-xs text-slate-500 capitalize">
                      {p.type} · {new Date(p.createdAt).toLocaleDateString()} · {p.likesCount} likes
                    </p>
                    <p className="font-medium mt-1">{p.title}</p>
                  </Link>
                ))}
              </div>
            )}
          </div>

          {/* Public Reputation Activity Ledger */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101725] p-6 space-y-4">
            <h2 className="text-base font-semibold">Reputation Activity Ledger</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                  <tr>
                    <th className="py-2 text-left font-medium">Reason</th>
                    <th className="py-2 text-left font-medium">Date</th>
                    <th className="py-2 text-right font-medium">Points</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {repHistory.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="py-4 text-xs text-slate-500">No reputation transactions yet.</td>
                    </tr>
                  ) : (
                    repHistory.map((tx) => (
                      <tr key={tx.id}>
                        <td className="py-2.5 pr-4 text-slate-700 dark:text-slate-300">{tx.reason}</td>
                        <td className="py-2.5 pr-4 text-xs text-slate-500 whitespace-nowrap">
                          {new Date(tx.createdAt).toLocaleDateString()}
                        </td>
                        <td
                          className={`py-2.5 text-right font-mono tabular-nums font-semibold ${
                            tx.amount >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'
                          }`}
                        >
                          {tx.amount >= 0 ? `+${tx.amount}` : tx.amount}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 space-y-6">
          {/* Achievement Badges */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101725] p-6 space-y-4">
            <h2 className="text-base font-semibold flex items-center gap-2">
              <Award className="w-4 h-4 text-amber-500" /> Achievements
            </h2>
            {achievements.length === 0 ? (
              <p className="text-xs text-slate-500">No achievements unlocked yet.</p>
            ) : (
              <div className="space-y-3">
                {achievements.map((a) => (
                  <div key={a.id} className="pb-3 border-b border-slate-100 dark:border-slate-800/80 last:border-0 last:pb-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-white">{a.title}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{a.description}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Atomic Reputation Transfer Form */}
          {user && !isMe && (
            <form
              onSubmit={handleTransfer}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101725] p-6 space-y-4"
            >
              <div>
                <h2 className="text-base font-semibold">Transfer Reputation Points</h2>
                <p className="text-xs text-slate-500 mt-1">
                  Requires &gt;50 rep balance · Max 50 per transfer · Max 100/day.
                </p>
              </div>
              {transferErr && <p className="text-xs text-rose-500">{transferErr}</p>}
              {transferMsg && <p className="text-xs text-emerald-500">{transferMsg}</p>}
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs text-slate-500 mb-1">Points</label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    required
                    value={transferAmount}
                    onChange={(e) => setTransferAmount(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-xs text-slate-500 mb-1">Reason</label>
                  <input
                    type="text"
                    required
                    placeholder="Helpful debugging review"
                    value={transferReason}
                    onChange={(e) => setTransferReason(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                Send Points
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
