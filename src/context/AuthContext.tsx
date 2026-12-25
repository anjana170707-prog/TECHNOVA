import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import i18n from '../i18n/index.ts';
import { auth, authFetch, getAuthHeader, logOut, setSessionToken } from '../lib/firebase.ts';
import type { NotificationItem, Privileges, UserProfile } from '../types/index.ts';

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  theme: 'dark' | 'light';
  language: string;
  unreadNotifications: number;
  privileges: Privileges;
  limits: { dailyQuestions: number | string; dailyAi: number };
  liveNotification: NotificationItem | null;
  dismissLiveNotification: () => void;
  refreshUser: () => Promise<void>;
  setSessionAndLoad: (token: string, profile: UserProfile) => Promise<void>;
  signOutAll: () => Promise<void>;
  toggleTheme: () => void;
  applyLanguage: (lang: string) => void;
  setUnreadNotifications: React.Dispatch<React.SetStateAction<number>>;
}

const defaultPrivileges: Privileges = {
  canCommentFreely: false,
  canEditCommunity: false,
  canVoteClose: false,
  canReport: false,
  canTransferRep: false,
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      const saved = localStorage.getItem('technova_theme');
      return saved === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });
  const [language, setLanguage] = useState('en');
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [privileges, setPrivileges] = useState<Privileges>(defaultPrivileges);
  const [limits, setLimits] = useState<{ dailyQuestions: number | string; dailyAi: number }>({
    dailyQuestions: 1,
    dailyAi: 5,
  });
  const [liveNotification, setLiveNotification] = useState<NotificationItem | null>(null);
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('technova_theme', theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  const applyLanguage = useCallback((lang: string) => {
    setLanguage(lang);
    i18n.changeLanguage(lang).catch(() => {});
  }, []);

  const refreshUser = useCallback(async () => {
    const header = await getAuthHeader();
    if (!header) {
      setUser(null);
      setUnreadNotifications(0);
      setPrivileges(defaultPrivileges);
      setLoading(false);
      return;
    }
    try {
      const res = await authFetch('/api/auth/me');
      if (res.ok) {
        const data = await res.json();
        setUser(data.user);
        setUnreadNotifications(data.unreadNotifications ?? 0);
        setPrivileges(data.privileges ?? defaultPrivileges);
        setLimits(data.limits ?? { dailyQuestions: 1, dailyAi: 5 });
        if (data.language) {
          applyLanguage(data.language);
        }
      } else {
        setUser(null);
        setSessionToken(null);
      }
    } catch {
      // keep existing state on transient errors
    } finally {
      setLoading(false);
    }
  }, [applyLanguage]);

  const setSessionAndLoad = useCallback(
    async (token: string, profile: UserProfile) => {
      setSessionToken(token);
      setUser(profile);
      await refreshUser();
    },
    [refreshUser],
  );

  const signOutAll = useCallback(async () => {
    try {
      await authFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    await logOut();
    setUser(null);
    setUnreadNotifications(0);
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      if (user) {
        authFetch('/api/profiles/me', {
          method: 'PATCH',
          body: JSON.stringify({ theme: next }),
        }).catch(() => {});
      }
      return next;
    });
  }, [user]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser) {
        await refreshUser();
      } else {
        const hdr = await getAuthHeader();
        if (!hdr) {
          setUser(null);
          setLoading(false);
        }
      }
    });
    return () => unsub();
  }, [refreshUser]);

  // Connect real-time WebSocket for live notifications and direct messages
  useEffect(() => {
    if (!user) return;
    let active = true;

    async function connect() {
      const header = await getAuthHeader();
      if (!header || !active) return;
      const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
      const ws = new WebSocket(`${protocol}://${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        ws.send(JSON.stringify({ type: 'auth', token: header }));
      };

      ws.onmessage = (evt) => {
        try {
          const data = JSON.parse(evt.data);
          if (data.type === 'notification:new' && data.payload) {
            setUnreadNotifications((c) => c + 1);
            setLiveNotification(data.payload as NotificationItem);
            setTimeout(() => {
              setLiveNotification((curr) => (curr?.id === data.payload.id ? null : curr));
            }, 5000);
          }
          window.dispatchEvent(new CustomEvent('technova:ws', { detail: data }));
        } catch {
          // ignore
        }
      };

      ws.onclose = () => {
        if (wsRef.current === ws) wsRef.current = null;
      };
    }

    connect();
    return () => {
      active = false;
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [user]);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        theme,
        language,
        unreadNotifications,
        privileges,
        limits,
        liveNotification,
        dismissLiveNotification: () => setLiveNotification(null),
        refreshUser,
        setSessionAndLoad,
        signOutAll,
        toggleTheme,
        applyLanguage,
        setUnreadNotifications,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
