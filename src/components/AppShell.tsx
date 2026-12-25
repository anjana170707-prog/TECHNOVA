import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Home,
  LayoutGrid,
  Compass,
  HelpCircle,
  FolderGit2,
  TrendingUp,
  Bookmark,
  Bell,
  MessageSquare,
  Trophy,
  Crown,
  User,
  Settings,
  ShieldCheck,
  Code2,
  Target,
  Sparkles,
  Sun,
  Moon,
  Globe,
  Menu,
  X,
  LogOut,
  Search,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo.tsx';
import { Avatar } from './Avatar.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import type { NotificationItem } from '../types/index.ts';

export function AppShell({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation();
  const {
    user,
    theme,
    language,
    toggleTheme,
    signOutAll,
    unreadNotifications,
    setUnreadNotifications,
    liveNotification,
    dismissLiveNotification,
  } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [recentNotifs, setRecentNotifs] = useState<NotificationItem[]>([]);
  const [searchTerm, setSearchTerm] = useState('');

  const primaryNav = [
    { to: '/', label: t('nav.home'), icon: Home },
    { to: '/feed', label: t('nav.feed'), icon: LayoutGrid },
    { to: '/explore', label: t('nav.explore'), icon: Compass },
    { to: '/questions', label: t('nav.questions'), icon: HelpCircle },
    { to: '/projects', label: t('nav.projects'), icon: FolderGit2 },
    { to: '/trending', label: t('nav.trending'), icon: TrendingUp },
    { to: '/bookmarks', label: t('nav.bookmarks'), icon: Bookmark },
  ];

  const workspaceNav = [
    { to: '/notifications', label: t('nav.notifications'), icon: Bell, badge: unreadNotifications },
    { to: '/messages', label: t('nav.messages'), icon: MessageSquare },
    { to: '/leaderboard', label: t('nav.leaderboard'), icon: Trophy },
    { to: '/coding-challenges', label: t('nav.challenges'), icon: Code2 },
    { to: '/learning-tracker', label: t('nav.tracker'), icon: Target },
    { to: '/ai-assistant', label: t('nav.assistant'), icon: Sparkles },
  ];

  const accountNav = [
    { to: '/premium', label: t('nav.premium'), icon: Crown },
    { to: user ? `/profile/${user.username}` : '/login', label: t('nav.profile'), icon: User },
    { to: '/settings', label: t('nav.settings'), icon: Settings },
    ...(user?.role === 'admin' ? [{ to: '/admin', label: t('nav.admin'), icon: ShieldCheck }] : []),
  ];

  const openNotifMenu = async () => {
    const next = !notifOpen;
    setNotifOpen(next);
    if (next && user) {
      try {
        const res = await authFetch('/api/notifications');
        if (res.ok) {
          const data = await res.json();
          setRecentNotifs((data.notifications || []).slice(0, 6));
        }
      } catch {
        // ignore
      }
    }
  };

  const markAllRead = async () => {
    try {
      await authFetch('/api/notifications/read-all', { method: 'POST' });
      setUnreadNotifications(0);
      setRecentNotifs((prev) => prev.map((n) => ({ ...n, isRead: true })));
    } catch {
      // ignore
    }
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchTerm.trim()) {
      navigate(`/explore?q=${encodeURIComponent(searchTerm.trim())}`);
    }
  };

  const renderNavItem = (item: { to: string; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }) => {
    const Icon = item.icon;
    return (
      <NavLink
        key={item.to}
        to={item.to}
        end={item.to === '/'}
        onClick={() => setSidebarOpen(false)}
        className={({ isActive }) =>
          `flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
            isActive
              ? 'bg-blue-600/12 text-blue-600 dark:text-blue-400'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
          }`
        }
      >
        <span className="flex items-center gap-2.5 truncate">
          <Icon className="w-4 h-4 shrink-0" />
          <span className="truncate">{item.label}</span>
        </span>
        {Boolean(item.badge && item.badge > 0) && (
          <span className="text-xs font-mono tabular-nums text-blue-600 dark:text-cyan-400 font-semibold">
            {item.badge}
          </span>
        )}
      </NavLink>
    );
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100 flex">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-white dark:bg-[#0E1420] border-r border-slate-200 dark:border-slate-800/80 flex flex-col transition-transform duration-200 lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800/80 shrink-0">
          <Link to="/" className="whitespace-nowrap shrink-0">
            <BrandLogo />
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white"
            aria-label="Close navigation"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          <div className="space-y-0.5">{primaryNav.map(renderNavItem)}</div>
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800/80 space-y-0.5">
            {workspaceNav.map(renderNavItem)}
          </div>
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800/80 space-y-0.5">
            {accountNav.map(renderNavItem)}
          </div>
        </nav>

        <div className="p-3 border-t border-slate-200 dark:border-slate-800/80 shrink-0">
          {user ? (
            <div className="flex items-center justify-between gap-2 px-2 py-1.5">
              <Link to={`/profile/${user.username}`} className="flex items-center gap-2.5 min-w-0">
                <Avatar src={user.avatarUrl} name={user.fullName} size="sm" />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">{user.fullName}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums truncate">
                    {user.reputation} rep · {user.membershipTier}
                  </p>
                </div>
              </Link>
              <button
                type="button"
                onClick={async () => {
                  await signOutAll();
                  navigate('/');
                }}
                className="p-2 rounded-lg text-slate-500 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                title={t('nav.signOut')}
                aria-label={t('nav.signOut')}
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <Link
              to="/login"
              className="block w-full text-center py-2 px-4 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition-colors"
            >
              {t('nav.signIn')}
            </Link>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 bg-white/90 dark:bg-[#0B0F17]/90 backdrop-blur border-b border-slate-200 dark:border-slate-800/80 px-4 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 flex-1 min-w-0 max-w-md">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <form onSubmit={handleSearch} className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={t('common.search')}
                className="w-full pl-9 pr-3 py-1.5 text-sm rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
              />
            </form>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              to="/settings/language"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors uppercase whitespace-nowrap shrink-0"
              title="Change language (OTP verified)"
            >
              <Globe className="w-4 h-4" />
              <span>{language}</span>
            </Link>

            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {user && (
              <div className="relative">
                <button
                  type="button"
                  onClick={openNotifMenu}
                  className="relative p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  aria-label="Notifications"
                >
                  <Bell className="w-4 h-4" />
                  {unreadNotifications > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-blue-600 text-white text-[10px] font-mono flex items-center justify-center tabular-nums">
                      {unreadNotifications > 9 ? '9+' : unreadNotifications}
                    </span>
                  )}
                </button>
                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden z-50">
                    <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                      <span className="text-sm font-semibold">{t('nav.notifications')}</span>
                      <button
                        type="button"
                        onClick={markAllRead}
                        className="text-xs text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                      >
                        Mark all read
                      </button>
                    </div>
                    <div className="max-h-72 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800">
                      {recentNotifs.length === 0 ? (
                        <p className="p-4 text-xs text-slate-500 text-center">No notifications yet.</p>
                      ) : (
                        recentNotifs.map((n) => (
                          <Link
                            key={n.id}
                            to={n.link || '/notifications'}
                            onClick={() => setNotifOpen(false)}
                            className={`block px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors ${
                              !n.isRead ? 'bg-blue-500/5' : ''
                            }`}
                          >
                            <p className="text-xs font-medium text-slate-900 dark:text-slate-100">{n.title}</p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">{n.message}</p>
                          </Link>
                        ))
                      )}
                    </div>
                    <Link
                      to="/notifications"
                      onClick={() => setNotifOpen(false)}
                      className="block text-center py-2.5 text-xs font-medium text-blue-600 dark:text-blue-400 border-t border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50"
                    >
                      View all notifications
                    </Link>
                  </div>
                )}
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 lg:px-8 py-6 lg:py-8">
          {children}
        </main>
      </div>

      {/* Real-time WebSocket toast */}
      {liveNotification && (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm rounded-xl bg-white dark:bg-[#111827] border border-blue-500/40 shadow-2xl p-4 flex items-start gap-3">
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-slate-900 dark:text-white">{liveNotification.title}</p>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">{liveNotification.message}</p>
          </div>
          <button
            type="button"
            onClick={dismissLiveNotification}
            className="text-slate-400 hover:text-slate-200"
            aria-label="Dismiss"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
