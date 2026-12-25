import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowDown, ArrowUp, CheckCircle2, Lock, Plus, Trash2 } from 'lucide-react';
import { Avatar } from '../components/Avatar.tsx';
import { CodeBlock } from '../components/CodeBlock.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import type { AnswerItem, QuestionItem } from '../types/index.ts';

export function QuestionsPage() {
  const { user, limits } = useAuth();
  const [questions, setQuestions] = useState<QuestionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [sort, setSort] = useState('recent');
  const [query, setQuery] = useState('');
  const [askOpen, setAskOpen] = useState(false);
  const [form, setForm] = useState({ title: '', body: '', codeSnippet: '', codeLanguage: 'typescript', tags: '' });
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/questions?sort=${sort}&q=${encodeURIComponent(query)}`);
      if (res.ok) {
        const data = await res.json();
        setQuestions(data.questions || []);
      }
    } finally {
      setLoading(false);
    }
  }, [sort, query]);

  useEffect(() => {
    load();
  }, [load]);

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const res = await authFetch('/api/questions', {
      method: 'POST',
      body: JSON.stringify({
        ...form,
        tags: form.tags.split(',').map((t) => t.trim()).filter(Boolean),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || 'Could not post question.');
      return;
    }
    setAskOpen(false);
    setForm({ title: '', body: '', codeSnippet: '', codeLanguage: 'typescript', tags: '' });
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Questions & Answers</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Post an answer for +5 rep · Accepted answer earns +10 rep
            {user && ` · Plan quota: ${limits.dailyQuestions} questions/day`}
          </p>
        </div>
        {user ? (
          <button
            type="button"
            onClick={() => setAskOpen((v) => !v)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Ask Question
          </button>
        ) : (
          <Link to="/login" className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium">
            Sign in to ask
          </Link>
        )}
      </div>

      {askOpen && (
        <form onSubmit={handleAsk} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101725] p-6 space-y-4">
          {error && <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-500">{error}</div>}
          <input
            type="text"
            required
            placeholder="Specific technical question title"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
          />
          <textarea
            required
            rows={4}
            placeholder="Describe what you tried, expected behavior, and error output..."
            value={form.body}
            onChange={(e) => setForm({ ...form, body: e.target.value })}
            className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
          />
          <textarea
            rows={3}
            placeholder="Minimal reproducible code snippet (optional)"
            value={form.codeSnippet}
            onChange={(e) => setForm({ ...form, codeSnippet: e.target.value })}
            className="w-full px-3.5 py-2 text-xs font-mono rounded-lg bg-slate-950 text-slate-200 border border-slate-800"
          />
          <input
            type="text"
            placeholder="Tags (comma separated: postgresql, react, security)"
            value={form.tags}
            onChange={(e) => setForm({ ...form, tags: e.target.value })}
            className="w-full px-3.5 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
          />
          <div className="flex justify-end gap-3">
            <button type="button" onClick={() => setAskOpen(false)} className="px-4 py-2 text-sm text-slate-500 cursor-pointer">
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 text-sm rounded-lg bg-blue-600 text-white font-medium cursor-pointer">
              Publish Question
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-900 w-fit">
          {[
            { key: 'recent', label: 'Recent' },
            { key: 'votes', label: 'Most Voted' },
            { key: 'unanswered', label: 'Unanswered' },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setSort(tab.key)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                sort === tab.key ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search questions..."
          className="px-3 py-1.5 text-sm rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 sm:w-64"
        />
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => <div key={i} className="h-28 rounded-xl bg-slate-200/60 dark:bg-slate-900 animate-pulse" />)}
        </div>
      ) : (
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101725] overflow-hidden">
          {questions.map((q) => (
            <Link
              key={q.id}
              to={`/questions/${q.id}`}
              className="flex flex-col sm:flex-row gap-4 p-5 hover:bg-slate-50 dark:hover:bg-slate-900/50 transition-colors"
            >
              <div className="flex sm:flex-col items-center sm:items-end justify-start gap-4 sm:gap-1 sm:w-20 shrink-0 text-xs tabular-nums">
                <span className="font-mono font-semibold text-slate-900 dark:text-white">{q.votesCount} votes</span>
                <span className={q.acceptedAnswerId ? 'text-emerald-600 dark:text-emerald-400 font-medium' : 'text-slate-500'}>
                  {q.answersCount} answers
                </span>
                <span className="text-slate-400">{q.viewsCount} views</span>
              </div>
              <div className="flex-1 min-w-0">
                <h2 className="font-semibold text-slate-900 dark:text-white leading-snug flex items-center gap-2">
                  {q.isClosed && <Lock className="w-3.5 h-3.5 text-amber-500 shrink-0" />}
                  <span>{q.title}</span>
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 line-clamp-2">{q.body}</p>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <span className="font-mono text-blue-600 dark:text-cyan-400">
                    {(q.tags || []).map((t) => `#${t}`).join('  ')}
                  </span>
                  <span>
                    {q.author.fullName} · {q.author.reputation} rep
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export function QuestionDetailPage() {
  const { id } = useParams();
  const { user, refreshUser, privileges } = useAuth();
  const [question, setQuestion] = useState<QuestionItem | null>(null);
  const [answers, setAnswers] = useState<AnswerItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [answerBody, setAnswerBody] = useState('');
  const [answerCode, setAnswerCode] = useState('');
  const [feedback, setFeedback] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = user ? await authFetch(`/api/questions/${id}`) : await fetch(`/api/questions/${id}`);
      if (res.ok) {
        const data = await res.json();
        setQuestion(data.question);
        setAnswers(data.answers || []);
      }
    } finally {
      setLoading(false);
    }
  }, [id, user]);

  useEffect(() => {
    load();
  }, [load]);

  const vote = async (targetType: 'question' | 'answer', targetId: number, value: 1 | -1) => {
    if (!user) {
      setFeedback('Sign in to vote.');
      return;
    }
    const res = await authFetch('/api/votes', {
      method: 'POST',
      body: JSON.stringify({ targetType, targetId, value }),
    });
    if (res.ok) {
      await load();
      await refreshUser();
    }
  };

  const submitAnswer = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch(`/api/questions/${id}/answers`, {
      method: 'POST',
      body: JSON.stringify({ body: answerBody, codeSnippet: answerCode || null, codeLanguage: 'typescript' }),
    });
    const data = await res.json();
    if (res.ok) {
      setAnswerBody('');
      setAnswerCode('');
      setFeedback('Answer posted (+5 reputation awarded).');
      await load();
      await refreshUser();
    } else {
      setFeedback(data.error || 'Could not post answer.');
    }
  };

  const acceptAnswer = async (answerId: number) => {
    const res = await authFetch(`/api/answers/${answerId}/accept`, { method: 'POST' });
    if (res.ok) {
      setFeedback('Answer accepted (+10 reputation awarded to author).');
      await load();
    }
  };

  const deleteAnswer = async (answerId: number) => {
    const res = await authFetch(`/api/answers/${answerId}`, { method: 'DELETE' });
    if (res.ok) {
      setFeedback('Answer deleted (-5 reputation applied).');
      await load();
      await refreshUser();
    }
  };

  const voteClose = async () => {
    const res = await authFetch(`/api/questions/${id}/close-vote`, {
      method: 'POST',
      body: JSON.stringify({ reason: 'Resolved or duplicate discussion' }),
    });
    const data = await res.json();
    if (res.ok) {
      setFeedback(data.closed ? 'Question closed.' : `Close vote recorded (${data.closeVotesCount}/3).`);
      load();
    } else {
      setFeedback(data.error || 'Unable to vote to close.');
    }
  };

  if (loading) return <div className="py-12 text-center text-sm text-slate-500">Loading question...</div>;
  if (!question) return <div className="py-12 text-center text-sm text-slate-500">Question not found.</div>;

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <Link to="/questions" className="text-xs text-blue-600 dark:text-blue-400 hover:underline">
        Back to Questions
      </Link>

      {feedback && (
        <div className="px-4 py-2.5 rounded-lg bg-blue-500/10 border border-blue-500/30 text-xs text-blue-600 dark:text-cyan-300">
          {feedback}
        </div>
      )}

      {/* Question Card */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101725] p-6 flex gap-5">
        <div className="flex flex-col items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => vote('question', question.id, 1)}
            className={`p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer ${
              question.myVote === 1 ? 'text-blue-500' : 'text-slate-400'
            }`}
            aria-label="Upvote question"
          >
            <ArrowUp className="w-5 h-5" />
          </button>
          <span className="font-mono font-bold text-lg tabular-nums">{question.votesCount}</span>
          <button
            type="button"
            onClick={() => vote('question', question.id, -1)}
            className={`p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer ${
              question.myVote === -1 ? 'text-rose-500' : 'text-slate-400'
            }`}
            aria-label="Downvote question"
          >
            <ArrowDown className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 min-w-0 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <h1 className="text-xl lg:text-2xl font-bold text-slate-900 dark:text-white">{question.title}</h1>
            {user && !question.isClosed && (privileges.canVoteClose || user.role === 'admin') && (
              <button
                type="button"
                onClick={voteClose}
                className="text-xs text-amber-500 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Vote to close
              </button>
            )}
          </div>
          <p className="text-sm lg:text-base text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
            {question.body}
          </p>
          {question.codeSnippet && <CodeBlock code={question.codeSnippet} language={question.codeLanguage || 'sql'} />}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
            <span className="font-mono text-blue-600 dark:text-cyan-400">
              {(question.tags || []).map((t) => `#${t}`).join('  ')}
            </span>
            <Link to={`/profile/${question.author.username}`} className="flex items-center gap-2 hover:text-slate-900 dark:hover:text-white">
              <Avatar src={question.author.avatarUrl} name={question.author.fullName} size="xs" />
              <span>{question.author.fullName} · {question.author.reputation} rep</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Answers */}
      <div className="space-y-4">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white tabular-nums">
          {answers.length} {answers.length === 1 ? 'Answer' : 'Answers'}
        </h2>
        {answers.map((ans) => (
          <div
            key={ans.id}
            className={`rounded-xl border p-6 flex gap-5 ${
              ans.isAccepted
                ? 'border-emerald-500/50 bg-emerald-500/5'
                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101725]'
            }`}
          >
            <div className="flex flex-col items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => vote('answer', ans.id, 1)}
                className={`p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer ${
                  ans.myVote === 1 ? 'text-blue-500' : 'text-slate-400'
                }`}
              >
                <ArrowUp className="w-5 h-5" />
              </button>
              <span className="font-mono font-bold tabular-nums">{ans.votesCount}</span>
              <button
                type="button"
                onClick={() => vote('answer', ans.id, -1)}
                className={`p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer ${
                  ans.myVote === -1 ? 'text-rose-500' : 'text-slate-400'
                }`}
              >
                <ArrowDown className="w-5 h-5" />
              </button>
              {ans.isAccepted && <CheckCircle2 className="w-5 h-5 text-emerald-500 mt-1" />}
            </div>

            <div className="flex-1 min-w-0 space-y-3">
              {ans.isAccepted && (
                <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">Accepted Solution</p>
              )}
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">{ans.body}</p>
              {ans.codeSnippet && <CodeBlock code={ans.codeSnippet} language={ans.codeLanguage || 'typescript'} />}
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                <Link to={`/profile/${ans.author.username}`} className="flex items-center gap-2">
                  <Avatar src={ans.author.avatarUrl} name={ans.author.fullName} size="xs" />
                  <span>{ans.author.fullName} · {ans.author.reputation} rep</span>
                </Link>
                <div className="flex items-center gap-3">
                  {user && (user.id === question.author.id || user.role === 'admin') && !ans.isAccepted && (
                    <button
                      type="button"
                      onClick={() => acceptAnswer(ans.id)}
                      className="text-emerald-600 dark:text-emerald-400 hover:underline font-medium cursor-pointer"
                    >
                      Accept Answer
                    </button>
                  )}
                  {user && (user.id === ans.author.id || user.role === 'admin') && (
                    <button
                      type="button"
                      onClick={() => deleteAnswer(ans.id)}
                      className="inline-flex items-center gap-1 text-slate-400 hover:text-rose-500 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Submit Answer */}
      {user && !question.isClosed && (
        <form onSubmit={submitAnswer} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101725] p-6 space-y-4">
          <h3 className="text-base font-semibold">Write Your Answer (+5 reputation)</h3>
          <textarea
            required
            rows={4}
            placeholder="Share a clear explanation and solution..."
            value={answerBody}
            onChange={(e) => setAnswerBody(e.target.value)}
            className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
          />
          <textarea
            rows={3}
            placeholder="Optional code snippet..."
            value={answerCode}
            onChange={(e) => setAnswerCode(e.target.value)}
            className="w-full px-3.5 py-2 text-xs font-mono rounded-lg bg-slate-950 text-slate-200 border border-slate-800"
          />
          <button
            type="submit"
            className="px-5 py-2.5 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-500 text-white cursor-pointer"
          >
            Post Answer
          </button>
        </form>
      )}
    </div>
  );
}
