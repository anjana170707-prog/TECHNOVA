import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.tsx';
import { AppShell } from './components/AppShell.tsx';
import { ProtectedRoute } from './components/ProtectedRoute.tsx';
import { LandingPage } from './pages/LandingPage.tsx';
import { ForgotPasswordPage, LoginPage, RegisterPage, ResetPasswordPage } from './pages/AuthPages.tsx';
import { FeedPage, ProjectDetailPage } from './pages/FeedPage.tsx';
import { QuestionDetailPage, QuestionsPage } from './pages/QuestionsPage.tsx';
import { LeaderboardPage } from './pages/LeaderboardPage.tsx';
import { ProfilePage } from './pages/ProfilePage.tsx';
import { MessagesPage, NotificationsPage } from './pages/NotificationsMessagesPage.tsx';
import { InvoicesPage, PaymentResultPage, PremiumPage, SubscriptionPage } from './pages/BillingPages.tsx';
import { LanguageSettingsPage, SessionsSecurityPage, SettingsPage } from './pages/SettingsPages.tsx';
import { AiAssistantPage, CodingChallengesPage, LearningTrackerPage } from './pages/LearningAiPages.tsx';
import {
  AdminAuditLogsPage,
  AdminOverviewPage,
  AdminPaymentsPage,
  AdminReportsPage,
  AdminSecurityPage,
  AdminUsersPage,
} from './pages/AdminPages.tsx';

function Workspace({ children }: { children: React.ReactNode }) {
  return <AppShell>{children}</AppShell>;
}

function PrivateWorkspace({ children, admin = false }: { children: React.ReactNode; admin?: boolean }) {
  return (
    <ProtectedRoute requireAdmin={admin}>
      <AppShell>{children}</AppShell>
    </ProtectedRoute>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Public Landing & Auth */}
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />

          {/* Publicly Browsable Community Workspace */}
          <Route path="/feed" element={<Workspace><FeedPage mode="global" /></Workspace>} />
          <Route path="/explore" element={<Workspace><FeedPage mode="explore" /></Workspace>} />
          <Route path="/trending" element={<Workspace><FeedPage mode="trending" /></Workspace>} />
          <Route path="/questions" element={<Workspace><QuestionsPage /></Workspace>} />
          <Route path="/questions/:id" element={<Workspace><QuestionDetailPage /></Workspace>} />
          <Route path="/projects" element={<Workspace><FeedPage mode="projects" /></Workspace>} />
          <Route path="/projects/:id" element={<Workspace><ProjectDetailPage /></Workspace>} />
          <Route path="/leaderboard" element={<Workspace><LeaderboardPage /></Workspace>} />
          <Route path="/profile/:username" element={<Workspace><ProfilePage /></Workspace>} />
          <Route path="/premium" element={<Workspace><PremiumPage /></Workspace>} />

          {/* Protected User Routes */}
          <Route path="/bookmarks" element={<PrivateWorkspace><FeedPage mode="bookmarks" /></PrivateWorkspace>} />
          <Route path="/notifications" element={<PrivateWorkspace><NotificationsPage /></PrivateWorkspace>} />
          <Route path="/messages" element={<PrivateWorkspace><MessagesPage /></PrivateWorkspace>} />
          <Route path="/settings" element={<PrivateWorkspace><SettingsPage /></PrivateWorkspace>} />
          <Route path="/settings/security" element={<PrivateWorkspace><SessionsSecurityPage /></PrivateWorkspace>} />
          <Route path="/settings/language" element={<PrivateWorkspace><LanguageSettingsPage /></PrivateWorkspace>} />
          <Route path="/settings/sessions" element={<PrivateWorkspace><SessionsSecurityPage /></PrivateWorkspace>} />
          <Route path="/subscription" element={<PrivateWorkspace><SubscriptionPage /></PrivateWorkspace>} />
          <Route path="/invoices" element={<PrivateWorkspace><InvoicesPage /></PrivateWorkspace>} />
          <Route path="/payment/success" element={<PrivateWorkspace><PaymentResultPage success={true} /></PrivateWorkspace>} />
          <Route path="/payment/failure" element={<PrivateWorkspace><PaymentResultPage success={false} /></PrivateWorkspace>} />
          <Route path="/coding-challenges" element={<PrivateWorkspace><CodingChallengesPage /></PrivateWorkspace>} />
          <Route path="/learning-tracker" element={<PrivateWorkspace><LearningTrackerPage /></PrivateWorkspace>} />
          <Route path="/ai-assistant" element={<PrivateWorkspace><AiAssistantPage /></PrivateWorkspace>} />

          {/* Admin Routes */}
          <Route path="/admin" element={<PrivateWorkspace admin><AdminOverviewPage /></PrivateWorkspace>} />
          <Route path="/admin/users" element={<PrivateWorkspace admin><AdminUsersPage /></PrivateWorkspace>} />
          <Route path="/admin/reports" element={<PrivateWorkspace admin><AdminReportsPage /></PrivateWorkspace>} />
          <Route path="/admin/payments" element={<PrivateWorkspace admin><AdminPaymentsPage /></PrivateWorkspace>} />
          <Route path="/admin/security" element={<PrivateWorkspace admin><AdminSecurityPage /></PrivateWorkspace>} />
          <Route path="/admin/audit-logs" element={<PrivateWorkspace admin><AdminAuditLogsPage /></PrivateWorkspace>} />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
