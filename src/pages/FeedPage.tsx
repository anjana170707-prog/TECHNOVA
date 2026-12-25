import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  Bookmark,
  ExternalLink,
  Flag,
  Github,
  Heart,
  MessageCircle,
  Plus,
  Share2,
  Trash2,
} from 'lucide-react';
import { Avatar } from '../components/Avatar.tsx';
import { CodeBlock } from '../components/CodeBlock.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import type { CommentItem, PostItem } from '../types/index.ts';

function formatDate(d: string) {
  try {
    return new Date(d).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  } catch {
    return d;
  }
}

export function FeedPage({ mode = 'global' }: { mode?: 'global' | 'explore' | 'trending' | 'projects' | 'bookmarks' }) {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const initialQuery = searchParams.get('q') || '';

  const [posts, setPosts] = useState<PostItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [nextCursor, setNextCursor] = useState<number | null>(null);
  const [feedTab, setFeedTab] = useState<string>(mode === 'trending' ? 'trending' : 'global');
  const [techFilter, setTechFilter] = useState('');
  const [search, setSearch] = useState(initialQuery);
  const [trendingTags, setTrendingTags] = useState<{ tag: string; usageCount: number }[]>([]);

  const [composerOpen, setComposerOpen] = useState(false);
  const [composerError, setComposerError] = useState('');
  const [newPost, setNewPost] = useState({
    type: mode === 'projects' ? 'project' : 'post',
    title: '',
    content: '',
    codeSnippet: '',
    codeLanguage: 'typescript',
    githubUrl: '',
    demoUrl: '',
    imageUrl: '',
    techStack: '',
  });

  const [openCommentsId, setOpenCommentsId] = useState<number | null>(null);
  const [commentsByPost, setCommentsByPost] = useState<Record<number, CommentItem[]>>({});
  const [commentDraft, setCommentDraft] = useState('');
  const [reportTarget, setReportTarget] = useState<number | null>(null);
  const [reportReason, setReportReason] = useState('Spam or misleading content');
  const [feedback, setFeedback] = useState('');

  const loadPosts = useCallback(
    async (cursor?: number | null) => {
      if (mode === 'bookmarks') {
        setLoading(true);
        try {
          const res = await authFetch('/api/bookmarks');
          if (res.ok) {
            const data = await res.json();
            const mapped = (data.bookmarks || []).map((b: { post: PostItem; author: PostItem['author'] }) => ({
              ...b.post,
              author: b.author,
              bookmarkedByMe: true,
            }));
            setPosts(mapped);
            setNextCursor(null);
          }
        } finally {
          setLoading(false);
        }
        return;
      }

      if (!cursor) setLoading(true);
      try {
        const params = new URLSearchParams();
        params.set('feed', mode === 'trending' ? 'trending' : feedTab);
        if (mode === 'projects') params.set('type', 'project');
        if (search.trim()) params.set('q', search.trim());
        if (techFilter.trim()) params.set('tech', techFilter.trim());
        if (cursor) params.set('cursor', String(cursor));
        params.set('limit', '10');

        const res = user ? await authFetch(`/api/posts?${params}`) : await fetch(`/api/posts?${params}`);
        if (res.ok) {
          const data = await res.json();
          setPosts((prev) => (cursor ? [...prev, ...(data.posts || [])] : data.posts || []));
          setNextCursor(data.nextCursor ?? null);
        }
      } finally {
        setLoading(false);
      }
    },
    [mode, feedTab, search, techFilter, user],
  );

  useEffect(() => {
    loadPosts(null);
  }, [loadPosts]);

  useEffect(() => {
    fetch('/api/hashtags/trending')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.hashtags) setTrendingTags(d.hashtags);
      })
      .catch(() => {});
  }, []);

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setComposerError('');
    try {
      const res = await authFetch('/api/posts', {
        method: 'POST',
        body: JSON.stringify({
          ...newPost,
          techStack: newPost.techStack
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setComposerError(data.error || 'Could not publish.');
        return;
      }
      setPosts((prev) => [data.post, ...prev]);
      setComposerOpen(false);
      setNewPost({
        type: mode === 'projects' ? 'project' : 'post',
        title: '',
        content: '',
        codeSnippet: '',
        codeLanguage: 'typescript',
        githubUrl: '',
        demoUrl: '',
        imageUrl: '',
        techStack: '',
      });
      setFeedback('Published to the community feed.');
      setTimeout(() => setFeedback(''), 3000);
    } catch {
      setComposerError('Please sign in to publish.');
    }
  };

  const toggleLike = async (postId: number) => {
    if (!user) {
      setFeedback('Sign in to like posts.');
      return;
    }
    const res = await authFetch(`/api/posts/${postId}/like`, { method: 'POST' });
    if (res.ok) {
      const data = await res.json();
      setPosts((prev) =>
        prev.map((p) => (p.id === postId ? { ...p, likedByMe: data.liked, likesCount: data.likesCount } : p)),
      );
    }
  };

  const toggleBookmark = async (postId: number) => {
    if (!user) {
      setFeedback('Sign in to bookmark posts.');
      return;
    }
    const res = await authFetch(`/api/posts/${postId}/bookmark`, { method: 'POST' });
    if (res.ok) {
      const data = await res.json();
      setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, bookmarkedByMe: data.bookmarked } : p)));
    }
  };

  const sharePost = async (postId: number) => {
    const url = `${window.location.origin}/projects/${postId}`;
    try {
      await navigator.clipboard.writeText(url);
      setFeedback('Post link copied to clipboard.');
      setTimeout(() => setFeedback(''), 2500);
    } catch {
      // ignore
    }
    if (user) {
      const res = await authFetch(`/api/posts/${postId}/share`, { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, sharesCount: data.sharesCount } : p)));
      }
    }
  };

  const deletePost = async (postId: number) => {
    const res = await authFetch(`/api/posts/${postId}`, { method: 'DELETE' });
    if (res.ok) {
      setPosts((prev) => prev.filter((p) => p.id !== postId));
    }
  };

  const toggleComments = async (postId: number) => {
    if (openCommentsId === postId) {
      setOpenCommentsId(null);
      return;
    }
    setOpenCommentsId(postId);
    const res = await fetch(`/api/posts/${postId}/comments`);
    if (res.ok) {
      const data = await res.json();
      setCommentsByPost((prev) => ({ ...prev, [postId]: data.comments || [] }));
    }
  };

  const submitComment = async (postId: number) => {
    if (!user || !commentDraft.trim()) return;
    const res = await authFetch(`/api/posts/${postId}/comments`, {
      method: 'POST',
      body: JSON.stringify({ content: commentDraft.trim() }),
    });
    if (res.ok) {
      const data = await res.json();
      setCommentsByPost((prev) => ({
        ...prev,
        [postId]: [...(prev[postId] || []), data.comment],
      }));
      setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, commentsCount: p.commentsCount + 1 } : p)));
      setCommentDraft('');
    }
  };

  const submitReport = async () => {
    if (!reportTarget) return;
    const res = await authFetch('/api/reports', {
      method: 'POST',
      body: JSON.stringify({ targetType: 'post', targetId: reportTarget, reason: reportReason }),
    });
    if (res.ok) {
      setReportTarget(null);
      setFeedback('Report submitted to moderation team.');
      setTimeout(() => setFeedback(''), 3000);
    }
  };

  const pageHeading = {
    global: 'Community Feed',
    explore: 'Explore TECHNOVA',
    trending: 'Trending Discussions',
    projects: 'Project Showcase',
    bookmarks: 'Saved Bookmarks',
  }[mode];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
      <div className="lg:col-span-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">{pageHeading}</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              Share architecture write-ups, code snippets, GitHub repositories, and milestones.
            </p>
          </div>
          {user && mode !== 'bookmarks' && (
            <button
              type="button"
              onClick={() => setComposerOpen((v) => !v)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {mode === 'projects' ? 'Publish Project' : 'New Post'}
            </button>
          )}
        </div>

        {feedback && (
          <div className="px-4 py-2.5 rounded-lg bg-blue-500/10 border border-blue-500/30 text-xs text-blue-600 dark:text-cyan-300">
            {feedback}
          </div>
        )}

        {/* Composer */}
        {composerOpen && (
          <form
            onSubmit={handlePublish}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101725] p-6 space-y-4"
          >
            <div className="flex flex-wrap gap-2">
              {(['post', 'project', 'snippet', 'achievement'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setNewPost({ ...newPost, type: t })}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium capitalize cursor-pointer ${
                    newPost.type === t
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
            {composerError && <p className="text-xs text-rose-500">{composerError}</p>}
            <input
              type="text"
              required
              placeholder="Title of your post or project"
              value={newPost.title}
              onChange={(e) => setNewPost({ ...newPost, title: e.target.value })}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
            />
            <textarea
              required
              rows={4}
              placeholder="Share context, architecture trade-offs, learnings, and #hashtags..."
              value={newPost.content}
              onChange={(e) => setNewPost({ ...newPost, content: e.target.value })}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                placeholder="Tech stack (comma separated: React, Postgres)"
                value={newPost.techStack}
                onChange={(e) => setNewPost({ ...newPost, techStack: e.target.value })}
                className="px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
              />
              <input
                type="text"
                placeholder="Code language (e.g. typescript)"
                value={newPost.codeLanguage}
                onChange={(e) => setNewPost({ ...newPost, codeLanguage: e.target.value })}
                className="px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
              />
            </div>
            <textarea
              rows={3}
              placeholder="Optional code snippet..."
              value={newPost.codeSnippet}
              onChange={(e) => setNewPost({ ...newPost, codeSnippet: e.target.value })}
              className="w-full px-3.5 py-2 text-xs font-mono rounded-lg bg-slate-950 text-slate-200 border border-slate-800"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="url"
                placeholder="GitHub repository URL (optional)"
                value={newPost.githubUrl}
                onChange={(e) => setNewPost({ ...newPost, githubUrl: e.target.value })}
                className="px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
              />
              <input
                type="url"
                placeholder="Live demo URL (optional)"
                value={newPost.demoUrl}
                onChange={(e) => setNewPost({ ...newPost, demoUrl: e.target.value })}
                className="px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
              />
            </div>
            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setComposerOpen(false)}
                className="px-4 py-2 text-sm rounded-lg text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-500 text-white cursor-pointer"
              >
                Publish
              </button>
            </div>
          </form>
        )}

        {/* Filter Bar */}
        {mode !== 'bookmarks' && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-900 w-fit">
              {[
                { key: 'global', label: 'Global' },
                ...(user ? [{ key: 'following', label: 'Following' }] : []),
                { key: 'trending', label: 'Trending' },
                { key: 'popular', label: 'Popular' },
              ].map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setFeedTab(t.key)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    feedTab === t.key
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <input
              type="search"
              placeholder="Filter by tech (e.g. Rust)"
              value={techFilter}
              onChange={(e) => setTechFilter(e.target.value)}
              className="px-3 py-1.5 text-xs rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 w-full sm:w-48"
            />
          </div>
        )}

        {/* Posts List */}
        {loading ? (
          <div className="space-y-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-44 rounded-xl bg-slate-200/60 dark:bg-slate-900/80 animate-pulse" />
            ))}
          </div>
        ) : posts.length === 0 ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101725] p-10 text-center">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              No posts matched your view yet. Try clearing filters or publish the first update.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {posts.map((post) => (
              <article
                key={post.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101725] overflow-hidden"
              >
                <div className="p-5 lg:p-6 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <Link to={`/profile/${post.author.username}`} className="flex items-center gap-3 min-w-0">
                      <Avatar src={post.author.avatarUrl} name={post.author.fullName} size="md" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {post.author.fullName}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          @{post.author.username} · {formatDate(post.createdAt)} · <span className="capitalize">{post.type}</span>
                        </p>
                      </div>
                    </Link>
                    {user && (user.id === post.author.id || user.role === 'admin') && (
                      <button
                        type="button"
                        onClick={() => deletePost(post.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-500 cursor-pointer"
                        aria-label="Delete post"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <div>
                    <Link
                      to={`/projects/${post.id}`}
                      className="text-lg font-bold text-slate-900 dark:text-white hover:text-blue-500 transition-colors"
                    >
                      {post.title}
                    </Link>
                    <p className="mt-2 text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                      {post.content}
                    </p>
                  </div>

                  {post.imageUrl && (
                    <div className="rounded-lg overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950 max-h-96">
                      <img
                        src={post.imageUrl}
                        alt={post.title}
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}

                  {post.codeSnippet && (
                    <CodeBlock code={post.codeSnippet} language={post.codeLanguage || 'typescript'} />
                  )}

                  {(post.githubUrl || post.demoUrl || post.techStack?.length > 0) && (
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs text-slate-500 dark:text-slate-400">
                      <span>{(post.techStack || []).join(' · ')}</span>
                      <div className="flex items-center gap-4">
                        {post.githubUrl && (
                          <a
                            href={post.githubUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-200 hover:text-blue-500"
                          >
                            <Github className="w-3.5 h-3.5" /> Source
                          </a>
                        )}
                        {post.demoUrl && (
                          <a
                            href={post.demoUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-blue-600 dark:text-cyan-400 hover:underline"
                          >
                            <ExternalLink className="w-3.5 h-3.5" /> Live Demo
                          </a>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="pt-4 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-4">
                      <button
                        type="button"
                        onClick={() => toggleLike(post.id)}
                        className={`inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                          post.likedByMe ? 'text-rose-500 font-medium' : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <Heart className={`w-4 h-4 ${post.likedByMe ? 'fill-current' : ''}`} />
                        <span className="tabular-nums">{post.likesCount}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleComments(post.id)}
                        className="inline-flex items-center gap-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                      >
                        <MessageCircle className="w-4 h-4" />
                        <span className="tabular-nums">{post.commentsCount}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => sharePost(post.id)}
                        className="inline-flex items-center gap-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                      >
                        <Share2 className="w-4 h-4" />
                        <span className="tabular-nums">{post.sharesCount}</span>
                      </button>
                    </div>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => toggleBookmark(post.id)}
                        className={`cursor-pointer ${
                          post.bookmarkedByMe ? 'text-blue-500' : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                        }`}
                        aria-label="Bookmark"
                      >
                        <Bookmark className={`w-4 h-4 ${post.bookmarkedByMe ? 'fill-current' : ''}`} />
                      </button>
                      {user && user.id !== post.author.id && (
                        <button
                          type="button"
                          onClick={() => setReportTarget(post.id)}
                          className="text-slate-400 hover:text-amber-500 cursor-pointer"
                          aria-label="Report post"
                        >
                          <Flag className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Comments Drawer */}
                  {openCommentsId === post.id && (
                    <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
                      {(commentsByPost[post.id] || []).map((c) => (
                        <div key={c.id} className="flex items-start gap-2.5 text-sm">
                          <Avatar src={c.author.avatarUrl} name={c.author.fullName} size="xs" />
                          <div className="flex-1 min-w-0">
                            <p className="text-xs">
                              <span className="font-semibold text-slate-900 dark:text-white">{c.author.fullName}</span>
                              <span className="text-slate-500 ml-2">{formatDate(c.createdAt)}</span>
                            </p>
                            <p className="text-slate-700 dark:text-slate-300 mt-0.5">{c.content}</p>
                          </div>
                        </div>
                      ))}
                      {user ? (
                        <div className="flex gap-2 pt-2">
                          <input
                            type="text"
                            placeholder="Write a helpful reply..."
                            value={commentDraft}
                            onChange={(e) => setCommentDraft(e.target.value)}
                            className="flex-1 px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
                          />
                          <button
                            type="button"
                            onClick={() => submitComment(post.id)}
                            className="px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white cursor-pointer"
                          >
                            Reply
                          </button>
                        </div>
                      ) : (
                        <p className="text-xs text-slate-500">
                          <Link to="/login" className="text-blue-500 hover:underline">Sign in</Link> to join the discussion.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </article>
            ))}

            {nextCursor && (
              <div className="text-center pt-2">
                <button
                  type="button"
                  onClick={() => loadPosts(nextCursor)}
                  className="px-5 py-2.5 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Load more posts
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Right Discovery Sidebar */}
      <aside className="lg:col-span-4 space-y-6">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101725] p-5 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Search Community</h2>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Keywords, titles, patterns..."
            className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
          />
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101725] p-5 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Trending Hashtags</h2>
          <div className="flex flex-col divide-y divide-slate-100 dark:divide-slate-800/80">
            {trendingTags.length === 0 ? (
              <p className="text-xs text-slate-500">No hashtags yet.</p>
            ) : (
              trendingTags.map((t) => (
                <button
                  key={t.tag}
                  type="button"
                  onClick={() => setTechFilter(t.tag)}
                  className="py-2 flex items-center justify-between text-sm text-left hover:text-blue-500 cursor-pointer"
                >
                  <span className="font-mono text-xs text-blue-600 dark:text-cyan-400">#{t.tag}</span>
                  <span className="text-xs text-slate-500 tabular-nums">{t.usageCount} posts</span>
                </button>
              ))
            )}
          </div>
        </div>
      </aside>

      {/* Report Modal */}
      {reportTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <h3 className="text-lg font-semibold">Report Content</h3>
            <select
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
            >
              <option>Spam or misleading content</option>
              <option>Harassment or abusive language</option>
              <option>Plagiarism or security violation</option>
              <option>Off-topic discussion</option>
            </select>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportTarget(null)}
                className="px-4 py-2 text-sm text-slate-500 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={submitReport}
                className="px-4 py-2 text-sm rounded-lg bg-rose-600 text-white cursor-pointer"
              >
                Submit Report
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function ProjectDetailPage() {
  const { id } = useParams();
  const [post, setPost] = useState<PostItem | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`/api/posts/${id}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setPost(d?.post || null))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <div className="py-12 text-center text-sm text-slate-500">Loading project...</div>;
  if (!post) return <div className="py-12 text-center text-sm text-slate-500">Project not found.</div>;

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <Link to="/projects" className="text-xs text-blue-600 dark:text-blue-400 hover:underline">
        Back to Projects
      </Link>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101725] p-6 lg:p-8 space-y-5">
        <p className="text-xs text-slate-500 capitalize">
          {post.type} · {formatDate(post.createdAt)} · {post.viewsCount} views
        </p>
        <h1 className="text-2xl lg:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">{post.title}</h1>
        <Link to={`/profile/${post.author.username}`} className="flex items-center gap-3 w-fit">
          <Avatar src={post.author.avatarUrl} name={post.author.fullName} size="md" />
          <div>
            <p className="text-sm font-semibold">{post.author.fullName}</p>
            <p className="text-xs text-slate-500">@{post.author.username} · {post.author.reputation} rep</p>
          </div>
        </Link>
        {post.imageUrl && (
          <img
            src={post.imageUrl}
            alt={post.title}
            referrerPolicy="no-referrer"
            className="w-full rounded-lg border border-slate-200 dark:border-slate-800 object-cover max-h-[420px]"
          />
        )}
        <p className="text-sm lg:text-base text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
          {post.content}
        </p>
        {post.codeSnippet && <CodeBlock code={post.codeSnippet} language={post.codeLanguage || 'typescript'} />}
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4 text-sm">
          <span className="text-xs text-slate-500">{(post.techStack || []).join(' · ')}</span>
          <div className="flex items-center gap-4">
            {post.githubUrl && (
              <a href={post.githubUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-slate-900 dark:text-white hover:text-blue-500">
                <Github className="w-4 h-4" /> GitHub Repository
              </a>
            )}
            {post.demoUrl && (
              <a href={post.demoUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-blue-600 dark:text-cyan-400 hover:underline">
                <ExternalLink className="w-4 h-4" /> Live Demo
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
