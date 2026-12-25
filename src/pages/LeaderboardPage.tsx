import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Trophy } from 'lucide-react';
import { Avatar } from '../components/Avatar.tsx';

interface Leader {
  id: number;
  username: string;
  fullName: string;
  avatarUrl?: string | null;
  membershipTier: string;
  reputation: number;
  streakDays: number;
  location?: string | null;
  skills: string[];
}

interface TopProject {
  id: number;
  title: string;
  likesCount: number;
  techStack: string[];
  author: { fullName: string; username: string };
}

export function LeaderboardPage() {
  const [period, setPeriod] = useState<'weekly' | 'monthly' | 'all'>('all');
  const [leaders, setLeaders] = useState<Leader[]>([]);
  const [topProjects, setTopProjects] = useState<TopProject[]>([]);

  useEffect(() => {
    fetch(`/api/leaderboard?period=${period}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.leaders) setLeaders(data.leaders);
        if (data?.topProjects) setTopProjects(data.topProjects);
      })
      .catch(() => {});
  }, [period]);

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Developer Leaderboard</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Rankings powered by verified reputation, accepted solutions, and daily coding streaks.
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-900 w-fit">
          {(['weekly', 'monthly', 'all'] as const).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPeriod(p)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium capitalize cursor-pointer ${
                period === p ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {p === 'all' ? 'All Time' : p}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101725] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                <tr>
                  <th className="py-3 px-4 text-left font-medium">Rank</th>
                  <th className="py-3 px-4 text-left font-medium">Developer</th>
                  <th className="py-3 px-4 text-left font-medium">Tier</th>
                  <th className="py-3 px-4 text-right font-medium">Streak</th>
                  <th className="py-3 px-4 text-right font-medium">Reputation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {leaders.map((dev, idx) => (
                  <tr key={dev.id} className="hover:bg-slate-50 dark:hover:bg-slate-900/50 transition-colors">
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-500">#{idx + 1}</td>
                    <td className="py-3 px-4">
                      <Link to={`/profile/${dev.username}`} className="flex items-center gap-3">
                        <Avatar src={dev.avatarUrl} name={dev.fullName} size="sm" />
                        <div>
                          <p className="font-medium text-slate-900 dark:text-white">{dev.fullName}</p>
                          <p className="text-xs text-slate-500">@{dev.username}</p>
                        </div>
                      </Link>
                    </td>
                    <td className="py-3 px-4 capitalize text-xs text-slate-600 dark:text-slate-300">{dev.membershipTier}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-500">
                      {dev.streakDays}d
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-blue-600 dark:text-cyan-400">
                      {dev.reputation.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <aside className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101725] p-5 space-y-4 h-fit">
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-500" />
            <h2 className="text-sm font-semibold">Top Project Creators</h2>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {topProjects.map((proj) => (
              <Link key={proj.id} to={`/projects/${proj.id}`} className="block py-3 hover:text-blue-500">
                <p className="text-sm font-medium line-clamp-2">{proj.title}</p>
                <p className="text-xs text-slate-500 mt-1 tabular-nums">
                  {proj.author.fullName} · {proj.likesCount} likes
                </p>
              </Link>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
}
