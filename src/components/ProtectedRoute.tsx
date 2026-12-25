import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.tsx';

export function ProtectedRoute({
  children,
  requireAdmin = false,
}: {
  children: React.ReactNode;
  requireAdmin?: boolean;
}) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#0B0F17] text-slate-600 dark:text-slate-400">
        <div className="space-y-3 text-center">
          <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm">Loading workspace...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (requireAdmin && user.role !== 'admin') {
    return (
      <div className="min-h-[60vh] flex items-center justify-center p-6">
        <div className="max-w-md text-center space-y-2 border border-slate-200 dark:border-slate-800 rounded-xl p-8 bg-white dark:bg-[#111827]">
          <h2 className="text-xl font-semibold text-slate-900 dark:text-white">Administrator Access Required</h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            This console is restricted to TECHNOVA administrators.
          </p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
