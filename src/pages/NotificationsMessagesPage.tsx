import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Ban, CheckCheck, Send, Trash2 } from 'lucide-react';
import { Avatar } from '../components/Avatar.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import type { NotificationItem } from '../types/index.ts';

export function NotificationsPage() {
  const { setUnreadNotifications } = useAuth();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/notifications');
      if (res.ok) {
        const data = await res.json();
        setItems(data.notifications || []);
        setUnreadNotifications((data.notifications || []).filter((n: NotificationItem) => !n.isRead).length);
      }
    } finally {
      setLoading(false);
    }
  }, [setUnreadNotifications]);

  useEffect(() => {
    load();
  }, [load]);

  const markRead = async (id: number) => {
    await authFetch(`/api/notifications/${id}/read`, { method: 'POST' });
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
    setUnreadNotifications((c) => Math.max(0, c - 1));
  };

  const markAllRead = async () => {
    await authFetch('/api/notifications/read-all', { method: 'POST' });
    setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadNotifications(0);
  };

  const remove = async (id: number) => {
    await authFetch(`/api/notifications/${id}`, { method: 'DELETE' });
    setItems((prev) => prev.filter((n) => n.id !== id));
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Notifications</h1>
          <p className="text-sm text-slate-500 mt-1">Real-time updates for followers, replies, reputation, billing, and security.</p>
        </div>
        <button
          type="button"
          onClick={markAllRead}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
        >
          <CheckCheck className="w-4 h-4" /> Mark all read
        </button>
      </div>

      {loading ? (
        <div className="space-y-3">{[1, 2, 3].map((i) => <div key={i} className="h-20 rounded-xl bg-slate-200/60 dark:bg-slate-900 animate-pulse" />)}</div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101725] p-10 text-center text-sm text-slate-500">
          You are all caught up. No notifications yet.
        </div>
      ) : (
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101725] overflow-hidden">
          {items.map((n) => (
            <div key={n.id} className={`p-4 flex items-start justify-between gap-4 ${!n.isRead ? 'bg-blue-500/5' : ''}`}>
              <Link to={n.link || '/notifications'} onClick={() => !n.isRead && markRead(n.id)} className="flex-1 min-w-0">
                <p className="text-xs text-slate-500 capitalize">
                  {n.type.replace('_', ' ')} · {new Date(n.createdAt).toLocaleString()}
                </p>
                <p className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">{n.title}</p>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">{n.message}</p>
              </Link>
              <button
                type="button"
                onClick={() => remove(n.id)}
                className="p-2 text-slate-400 hover:text-rose-500 cursor-pointer"
                aria-label="Delete notification"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

interface ConversationSummary {
  id: number;
  peer: { id: number; username: string; fullName: string; avatarUrl?: string | null; membershipTier: string };
  lastMessage: { body: string; createdAt: string } | null;
  unreadCount: number;
}

interface ChatMessage {
  id: number;
  conversationId: number;
  senderId: number;
  body: string;
  isRead: boolean;
  createdAt: string;
}

export function MessagesPage() {
  const { user } = useAuth();
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [newPeer, setNewPeer] = useState('');
  const [error, setError] = useState('');

  const loadConversations = useCallback(async () => {
    const res = await authFetch('/api/conversations');
    if (res.ok) {
      const data = await res.json();
      setConversations(data.conversations || []);
      if (!activeId && data.conversations?.length > 0) {
        setActiveId(data.conversations[0].id);
      }
    }
  }, [activeId]);

  const loadMessages = useCallback(async (convId: number) => {
    const res = await authFetch(`/api/conversations/${convId}/messages`);
    if (res.ok) {
      const data = await res.json();
      setMessages(data.messages || []);
    }
  }, []);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    if (activeId) loadMessages(activeId);
  }, [activeId, loadMessages]);

  // Real-time incoming WebSocket messages
  useEffect(() => {
    const handler = (evt: Event) => {
      const detail = (evt as CustomEvent).detail;
      if (detail?.type === 'message:new' && detail.payload) {
        const msg = detail.payload as ChatMessage;
        if (msg.conversationId === activeId) {
          setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
        }
        loadConversations();
      }
    };
    window.addEventListener('technova:ws', handler);
    return () => window.removeEventListener('technova:ws', handler);
  }, [activeId, loadConversations]);

  const startConversation = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const res = await authFetch('/api/conversations', {
      method: 'POST',
      body: JSON.stringify({ username: newPeer }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || 'Could not start conversation.');
      return;
    }
    setNewPeer('');
    await loadConversations();
    setActiveId(data.conversation.id);
  };

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeId || !draft.trim()) return;
    setError('');
    const res = await authFetch(`/api/conversations/${activeId}/messages`, {
      method: 'POST',
      body: JSON.stringify({ body: draft.trim() }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || 'Failed to send message.');
      return;
    }
    setMessages((prev) => [...prev, data.message]);
    setDraft('');
    loadConversations();
  };

  const activeConv = conversations.find((c) => c.id === activeId);

  const toggleBlock = async () => {
    if (!activeConv) return;
    const res = await authFetch(`/api/users/${activeConv.peer.id}/block`, { method: 'POST' });
    if (res.ok) {
      const data = await res.json();
      setError(data.blocked ? `Blocked @${activeConv.peer.username}.` : `Unblocked @${activeConv.peer.username}.`);
    }
  };

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold tracking-tight">Direct Messages</h1>
      {error && <div className="px-4 py-2 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-500">{error}</div>}
      <div className="grid grid-cols-1 md:grid-cols-12 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101725] overflow-hidden min-h-[540px]">
        <div className="md:col-span-4 border-r border-slate-200 dark:border-slate-800 flex flex-col">
          <form onSubmit={startConversation} className="p-3 border-b border-slate-200 dark:border-slate-800 flex gap-2">
            <input
              type="text"
              placeholder="Username (e.g. priya_sharma)"
              value={newPeer}
              onChange={(e) => setNewPeer(e.target.value)}
              className="flex-1 min-w-0 px-3 py-1.5 text-xs rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
            />
            <button type="submit" className="px-3 py-1.5 text-xs rounded-lg bg-blue-600 text-white cursor-pointer">
              Chat
            </button>
          </form>
          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
            {conversations.length === 0 ? (
              <p className="p-5 text-xs text-slate-500 text-center">No conversations yet. Enter a developer username above.</p>
            ) : (
              conversations.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setActiveId(c.id)}
                  className={`w-full p-3.5 flex items-center gap-3 text-left transition-colors cursor-pointer ${
                    activeId === c.id ? 'bg-blue-500/10' : 'hover:bg-slate-50 dark:hover:bg-slate-900/60'
                  }`}
                >
                  <Avatar src={c.peer.avatarUrl} name={c.peer.fullName} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-medium truncate">{c.peer.fullName}</p>
                      {c.unreadCount > 0 && <span className="text-xs font-mono text-blue-500">{c.unreadCount}</span>}
                    </div>
                    <p className="text-xs text-slate-500 truncate">{c.lastMessage?.body || 'Start chatting'}</p>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>

        <div className="md:col-span-8 flex flex-col">
          {activeConv ? (
            <>
              <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <Link to={`/profile/${activeConv.peer.username}`} className="flex items-center gap-2.5">
                  <Avatar src={activeConv.peer.avatarUrl} name={activeConv.peer.fullName} size="sm" />
                  <div>
                    <p className="text-sm font-semibold">{activeConv.peer.fullName}</p>
                    <p className="text-xs text-slate-500">@{activeConv.peer.username}</p>
                  </div>
                </Link>
                <button
                  type="button"
                  onClick={toggleBlock}
                  className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-rose-500 cursor-pointer"
                >
                  <Ban className="w-3.5 h-3.5" /> Block
                </button>
              </div>
              <div className="flex-1 p-5 overflow-y-auto space-y-3">
                {messages.map((m) => {
                  const mine = m.senderId === user?.id;
                  return (
                    <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                      <div
                        className={`max-w-[75%] rounded-xl px-4 py-2.5 text-sm ${
                          mine
                            ? 'bg-blue-600 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        <p>{m.body}</p>
                        <p className={`text-[10px] mt-1 ${mine ? 'text-blue-100/80' : 'text-slate-500'}`}>
                          {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          {mine && (m.isRead ? ' · Read' : ' · Sent')}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
              <form onSubmit={sendMessage} className="p-3 border-t border-slate-200 dark:border-slate-800 flex gap-2">
                <input
                  type="text"
                  placeholder="Write a message..."
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  className="flex-1 px-3.5 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
                />
                <button type="submit" className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium cursor-pointer">
                  <Send className="w-4 h-4" /> Send
                </button>
              </form>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center text-sm text-slate-500">
              Select a conversation to start messaging.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
