import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Code2, Flame, Plus, Sparkles, Target, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { authFetch } from '../lib/firebase.ts';

interface Challenge {
  id: number;
  challengeDate: string;
  title: string;
  difficulty: string;
  description: string;
  starterCode: string;
  language: string;
  sampleInput?: string;
  sampleOutput?: string;
  hints: string[];
  points: number;
  solvedByMe: boolean;
}

export function CodingChallengesPage() {
  const { refreshUser } = useAuth();
  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [code, setCode] = useState('');
  const [streak, setStreak] = useState(0);
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    const res = await authFetch('/api/challenges');
    if (res.ok) {
      const data = await res.json();
      setChallenges(data.challenges || []);
      setStreak(data.streakDays ?? 0);
      if (data.challenges?.length > 0 && !activeId) {
        setActiveId(data.challenges[0].id);
        setCode(data.challenges[0].starterCode);
      }
    }
  }, [activeId]);

  useEffect(() => {
    load();
  }, [load]);

  const active = challenges.find((c) => c.id === activeId);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!active) return;
    setMessage('');
    const res = await authFetch(`/api/challenges/${active.id}/submit`, {
      method: 'POST',
      body: JSON.stringify({ code, language: active.language }),
    });
    const data = await res.json();
    if (res.ok) {
      setMessage('Solution submitted and streak updated.');
      await load();
      await refreshUser();
    } else {
      setMessage(data.error || 'Could not submit solution.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Code2 className="w-6 h-6 text-blue-500" /> Daily Coding Challenges
          </h1>
          <p className="text-sm text-slate-500 mt-1">Practice algorithms daily to build your streak and unlock achievement badges.</p>
        </div>
        <div className="flex items-center gap-2 text-sm font-mono tabular-nums text-amber-500">
          <Flame className="w-5 h-5" />
          <span>{streak}-day streak</span>
        </div>
      </div>

      {message && <div className="p-3 rounded-lg bg-blue-500/10 border border-blue-500/30 text-xs text-blue-600 dark:text-cyan-300">{message}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 space-y-2">
          {challenges.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                setActiveId(c.id);
                setCode(c.starterCode);
                setMessage('');
              }}
              className={`w-full text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                activeId === c.id
                  ? 'border-blue-500 bg-blue-500/10'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101725] hover:border-slate-400 dark:hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="capitalize">{c.difficulty} · {c.points} pts</span>
                {c.solvedByMe && <CheckCircle2 className="w-4 h-4 text-emerald-500" />}
              </div>
              <p className="font-semibold text-sm mt-1">{c.title}</p>
              <p className="text-xs text-slate-500 font-mono mt-0.5">{c.challengeDate}</p>
            </button>
          ))}
        </div>

        <div className="lg:col-span-8">
          {active ? (
            <form onSubmit={submit} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101725] p-6 space-y-4">
              <div>
                <p className="text-xs text-slate-500 capitalize">
                  {active.challengeDate} · {active.difficulty} · {active.points} points
                </p>
                <h2 className="text-xl font-bold mt-1">{active.title}</h2>
                <p className="text-sm text-slate-600 dark:text-slate-300 mt-2 leading-relaxed">{active.description}</p>
              </div>
              {(active.sampleInput || active.sampleOutput) && (
                <div className="p-3 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono space-y-1">
                  {active.sampleInput && <p>Input: {active.sampleInput}</p>}
                  {active.sampleOutput && <p>Output: {active.sampleOutput}</p>}
                </div>
              )}
              <textarea
                rows={12}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className="w-full p-4 rounded-lg bg-slate-950 text-slate-100 font-mono text-[13px] leading-relaxed border border-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <div className="flex items-center justify-between gap-4">
                <p className="text-xs text-slate-500">Hint: {active.hints?.[0] || 'Focus on optimal time complexity.'}</p>
                <button type="submit" className="px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium cursor-pointer whitespace-nowrap">
                  Submit Solution
                </button>
              </div>
            </form>
          ) : (
            <div className="p-10 rounded-xl border border-slate-200 dark:border-slate-800 text-center text-sm text-slate-500">
              Select a challenge to start coding.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

interface Goal {
  id: number;
  title: string;
  technology: string;
  targetDate?: string | null;
  progress: number;
  completed: boolean;
  milestones: { title: string; done: boolean }[];
}

export function LearningTrackerPage() {
  const [goals, setGoals] = useState<Goal[]>([]);
  const [title, setTitle] = useState('');
  const [tech, setTech] = useState('');
  const [milestonesText, setMilestonesText] = useState('');
  const [showForm, setShowForm] = useState(false);

  const load = useCallback(async () => {
    const res = await authFetch('/api/learning-goals');
    if (res.ok) {
      const data = await res.json();
      setGoals(data.goals || []);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const addGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    const milestones = milestonesText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    const res = await authFetch('/api/learning-goals', {
      method: 'POST',
      body: JSON.stringify({ title, technology: tech, milestones }),
    });
    if (res.ok) {
      setTitle('');
      setTech('');
      setMilestonesText('');
      setShowForm(false);
      load();
    }
  };

  const toggleMilestone = async (goal: Goal, idx: number) => {
    const updated = goal.milestones.map((m, i) => (i === idx ? { ...m, done: !m.done } : m));
    await authFetch(`/api/learning-goals/${goal.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ milestones: updated }),
    });
    load();
  };

  const deleteGoal = async (id: number) => {
    await authFetch(`/api/learning-goals/${id}`, { method: 'DELETE' });
    load();
  };

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Target className="w-6 h-6 text-blue-500" /> Learning Tracker
          </h1>
          <p className="text-sm text-slate-500 mt-1">Track personal engineering goals, milestones, and daily progress.</p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium cursor-pointer"
        >
          <Plus className="w-4 h-4" /> New Goal
        </button>
      </div>

      {showForm && (
        <form onSubmit={addGoal} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101725] p-6 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              placeholder="Goal title (e.g. Build REST API in Go)"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
            />
            <input
              type="text"
              required
              placeholder="Technology (e.g. Go)"
              value={tech}
              onChange={(e) => setTech(e.target.value)}
              className="px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
            />
          </div>
          <textarea
            rows={3}
            placeholder="Milestones (one per line)"
            value={milestonesText}
            onChange={(e) => setMilestonesText(e.target.value)}
            className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
          />
          <button type="submit" className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium cursor-pointer">
            Save Goal
          </button>
        </form>
      )}

      {goals.length === 0 ? (
        <div className="p-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101725] text-center text-sm text-slate-500">
          No learning goals created yet. Click “New Goal” to map your next milestone.
        </div>
      ) : (
        <div className="space-y-4">
          {goals.map((g) => (
            <div key={g.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101725] p-6 space-y-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs text-blue-600 dark:text-cyan-400 font-mono">{g.technology}</p>
                  <h2 className="text-lg font-semibold mt-0.5">{g.title}</h2>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-sm font-mono tabular-nums font-bold">{g.progress}%</span>
                  <button type="button" onClick={() => deleteGoal(g.id)} className="text-slate-400 hover:text-rose-500 cursor-pointer">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div className="h-full bg-blue-600 transition-all" style={{ width: `${g.progress}%` }} />
              </div>
              <div className="space-y-2">
                {g.milestones.map((m, idx) => (
                  <label key={idx} className="flex items-center gap-2.5 text-sm cursor-pointer">
                    <input
                      type="checkbox"
                      checked={m.done}
                      onChange={() => toggleMilestone(g, idx)}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span className={m.done ? 'line-through text-slate-500' : ''}>{m.title}</span>
                  </label>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function AiAssistantPage() {
  const [mode, setMode] = useState<'chat' | 'explain' | 'debug' | 'summarize' | 'resources' | 'improve_question'>('explain');
  const [prompt, setPrompt] = useState('');
  const [code, setCode] = useState('');
  const [messages, setMessages] = useState<{ role: 'user' | 'assistant'; text: string }[]>([]);
  const [usage, setUsage] = useState<{ used: number; limit: number; remaining: number; tier: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    authFetch('/api/ai/usage')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setUsage(d))
      .catch(() => {});
  }, []);

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) return;
    setError('');
    setBusy(true);
    const userText = prompt.trim();
    setMessages((prev) => [...prev, { role: 'user', text: userText }]);
    try {
      const res = await authFetch('/api/ai/assist', {
        method: 'POST',
        body: JSON.stringify({ prompt: userText, mode, code, history: messages }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'AI request failed.');
        return;
      }
      setMessages((prev) => [...prev, { role: 'assistant', text: data.reply }]);
      setUsage((prev) => (prev ? { ...prev, used: data.used, limit: data.limit, remaining: data.remaining } : null));
      setPrompt('');
    } catch {
      setError('Unable to connect to AI service.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Sparkles className="w-6 h-6 text-blue-500" /> AI Engineering Mentor
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Explain concepts, debug code snippets, summarize threads, and refine questions server-side.
          </p>
        </div>
        {usage && (
          <div className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {usage.used}/{usage.limit} daily queries ({usage.tier})
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-900 w-fit">
        {[
          { key: 'explain', label: 'Explain Concept' },
          { key: 'debug', label: 'Debug Code' },
          { key: 'summarize', label: 'Summarize' },
          { key: 'resources', label: 'Learning Plan' },
          { key: 'improve_question', label: 'Improve Question' },
        ].map((m) => (
          <button
            key={m.key}
            type="button"
            onClick={() => setMode(m.key as typeof mode)}
            className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap ${
              mode === m.key ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      {error && <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-500">{error}</div>}

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101725] p-6 space-y-4 min-h-[260px]">
        {messages.length === 0 ? (
          <p className="text-sm text-slate-500 text-center py-10">
            Ask a programming question or paste a snippet below to get structured guidance.
          </p>
        ) : (
          <div className="space-y-4">
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`p-4 rounded-xl text-sm leading-relaxed whitespace-pre-wrap ${
                  m.role === 'user'
                    ? 'bg-blue-600/10 border border-blue-500/20 text-slate-900 dark:text-slate-100'
                    : 'bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 font-sans'
                }`}
              >
                <p className="text-xs font-semibold text-slate-500 mb-1">
                  {m.role === 'user' ? 'You' : 'Mentor'}
                </p>
                {m.text}
              </div>
            ))}
          </div>
        )}
      </div>

      <form onSubmit={handleAsk} className="space-y-3">
        {(mode === 'debug' || mode === 'improve_question') && (
          <textarea
            rows={4}
            placeholder="Paste optional code snippet..."
            value={code}
            onChange={(e) => setCode(e.target.value)}
            className="w-full p-3.5 text-xs font-mono rounded-lg bg-slate-950 text-slate-200 border border-slate-800"
          />
        )}
        <div className="flex gap-2">
          <input
            type="text"
            required
            placeholder="Ask about PostgreSQL indexing, React hooks, debugging, or system design..."
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            className="flex-1 px-4 py-2.5 text-sm rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
          />
          <button
            type="submit"
            disabled={busy}
            className="px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            {busy ? 'Thinking...' : 'Ask Mentor'}
          </button>
        </div>
      </form>
    </div>
  );
}
