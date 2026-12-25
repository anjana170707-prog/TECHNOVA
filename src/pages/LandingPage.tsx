import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, Check, Code2, Shield, Sparkles, Trophy, Users } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo.tsx';
import { Avatar } from '../components/Avatar.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import type { AuthorSummary, PostItem } from '../types/index.ts';

interface StatsData {
  developers: number;
  posts: number;
  questions: number;
  answers: number;
}

const PLANS = [
  {
    name: 'Free',
    price: '₹0',
    cadence: '/month',
    target: 'For students getting started',
    features: ['1 question per day', 'Basic search', 'Standard profile', 'Basic bookmarks'],
  },
  {
    name: 'Bronze',
    price: '₹99',
    cadence: '/month',
    target: 'For active contributors',
    features: ['5 questions per day', 'Bronze profile badge', 'Advanced search filters', '20 daily AI queries'],
  },
  {
    name: 'Silver',
    price: '₹299',
    cadence: '/month',
    target: 'For growing engineers',
    features: ['15 questions per day', 'Silver profile badge', 'Priority support', 'Unlimited bookmarks'],
    featured: true,
  },
  {
    name: 'Gold',
    price: '₹999',
    cadence: '/month',
    target: 'For mentors and teams',
    features: ['Unlimited questions', 'Gold profile badge', 'Featured profile visibility', '250 daily AI queries'],
  },
];

const TESTIMONIALS = [
  {
    quote:
      'TECHNOVA replaced three separate forums for our engineering study group. Within two months, our accepted answers cut onboarding time on PostgreSQL concurrency by half.',
    name: 'Rohan Kulkarni',
    role: 'Backend Lead',
    org: 'PayGrid Systems',
  },
  {
    quote:
      'The reputation ledger and atomic review privileges keep discussions unusually high-signal. It feels like a workspace designed by people who actually ship software.',
    name: 'Claire Dubois',
    role: 'Senior Frontend Architect',
    org: 'Atelier Cloud',
  },
  {
    quote:
      'Daily coding challenges paired with real architecture feedback helped me land my first distributed systems internship right after publishing my Rust router project.',
    name: 'Devansh Nair',
    role: 'Software Engineering Intern',
    org: 'Northstar Compute',
  },
];

export function LandingPage() {
  const { user } = useAuth();
  const [stats, setStats] = useState<StatsData>({ developers: 4, posts: 4, questions: 3, answers: 3 });
  const [featured, setFeatured] = useState<AuthorSummary[]>([]);
  const [trending, setTrending] = useState<PostItem[]>([]);

  useEffect(() => {
    fetch('/api/stats')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.stats) setStats(data.stats);
        if (data?.featuredDevelopers) setFeatured(data.featuredDevelopers);
      })
      .catch(() => {});

    fetch('/api/posts?feed=trending&limit=3')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.posts) setTrending(data.posts);
      })
      .catch(() => {});
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 h-16 border-b border-slate-200 dark:border-slate-800/80 bg-white/85 dark:bg-[#0B0F17]/85 backdrop-blur">
        <div className="max-w-[1280px] mx-auto h-full px-6 flex items-center justify-between gap-8">
          <Link to="/" className="whitespace-nowrap shrink-0">
            <BrandLogo />
          </Link>
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
            <Link to="/feed" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Feed
            </Link>
            <Link to="/questions" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Questions
            </Link>
            <Link to="/projects" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Projects
            </Link>
            <Link to="/leaderboard" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Leaderboard
            </Link>
            <Link to="/premium" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Pricing
            </Link>
          </nav>
          <div className="flex items-center shrink-0">
            <Link
              to={user ? '/feed' : '/register'}
              className="px-4 py-2 rounded-lg text-sm font-medium bg-blue-600 hover:bg-blue-500 text-white transition-colors whitespace-nowrap shrink-0"
            >
              {user ? 'Open Workspace' : 'Join Community'}
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="hero-mesh-light dark:hero-mesh-dark border-b border-slate-200 dark:border-slate-800/80">
        <div className="max-w-[1280px] mx-auto px-6 py-16 lg:py-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-6 flex flex-col justify-center space-y-6"
            >
              <p className="text-sm font-medium text-blue-600 dark:text-cyan-400">
                Developer Community & Social Learning Platform
              </p>
              <h1 className="text-[clamp(2.5rem,4.5vw,3.9rem)] leading-[1.08] font-bold tracking-tight text-slate-900 dark:text-white text-balance">
                Build. Share. Learn. Grow Together.
              </h1>
              <p className="text-base lg:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
                Connect with students, systems engineers, and open-source builders. Publish real architecture, resolve technical questions, track daily coding streaks, and grow your reputation on one platform.
              </p>
              <div className="flex flex-wrap items-center gap-4 pt-2">
                <Link
                  to={user ? '/feed' : '/register'}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium text-sm transition-colors whitespace-nowrap shrink-0"
                >
                  Join Community
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  to="/explore"
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800/70 text-slate-800 dark:text-slate-100 font-medium text-sm transition-colors whitespace-nowrap shrink-0"
                >
                  Explore Community
                </Link>
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-6 relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-900 min-h-[320px] lg:min-h-[420px]"
            >
              <img
                src="/src/assets/images/hero_developer_workspace_1798204129338.jpg"
                alt="Software engineers collaborating inside a dark modern studio"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover lg:h-full"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0B0F17]/80 via-transparent to-transparent" />
              <div className="absolute bottom-5 left-5 right-5 flex items-center justify-between text-xs text-slate-200">
                <span>Live Q&A · Verified Reputation · Real-Time Messaging</span>
              </div>
            </motion.div>
          </div>

          {/* Full-width 4-column Stats Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-px mt-14 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-200 dark:bg-slate-800">
            {[
              { label: 'Active Developers', value: stats.developers, icon: Users },
              { label: 'Technical Posts & Projects', value: stats.posts, icon: Code2 },
              { label: 'Questions Asked', value: stats.questions, icon: Sparkles },
              { label: 'Peer Answers', value: stats.answers, icon: Trophy },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.label} className="bg-white dark:bg-[#0F1623] px-6 py-5">
                  <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs">
                    <span>{item.label}</span>
                    <Icon className="w-4 h-4" />
                  </div>
                  <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                    {item.value.toLocaleString()}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Trending Discussions */}
      <section className="max-w-[1280px] mx-auto px-6 py-20">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div>
            <h2 className="text-2xl lg:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              Trending Technical Discussions
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">
              High-signal architecture breakdowns, code patterns, and open-source launches from this week.
            </p>
          </div>
          <Link to="/trending" className="text-sm font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0">
            View all trending
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {trending.map((post) => (
            <Link
              key={post.id}
              to={`/feed`}
              className="group flex flex-col rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101725] overflow-hidden hover:border-blue-500/50 transition-colors"
            >
              {post.imageUrl && (
                <div className="aspect-[16/10] overflow-hidden bg-slate-900">
                  <img
                    src={post.imageUrl}
                    alt={post.title}
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                  />
                </div>
              )}
              <div className="p-5 flex-1 flex flex-col">
                <p className="text-xs text-slate-500 dark:text-slate-400 capitalize">
                  {post.type} · {post.likesCount} likes · {post.commentsCount} replies
                </p>
                <h3 className="mt-2 font-semibold text-slate-900 dark:text-white leading-snug group-hover:text-blue-500 transition-colors">
                  {post.title}
                </h3>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 line-clamp-2 flex-1">
                  {post.content}
                </p>
                <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800/80 flex items-center gap-2.5">
                  <Avatar src={post.author.avatarUrl} name={post.author.fullName} size="xs" />
                  <span className="text-xs text-slate-600 dark:text-slate-300 font-medium">{post.author.fullName}</span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Featured Developers */}
      <section className="border-y border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0E1420]">
        <div className="max-w-[1280px] mx-auto px-6 py-20">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
            <div>
              <h2 className="text-2xl lg:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                Featured Developers
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">
                Engineers leading reviews, answering tough technical questions, and shipping open tools.
              </p>
            </div>
            <Link to="/leaderboard" className="text-sm font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0">
              Open leaderboard
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {featured.map((dev) => (
              <Link
                key={dev.id}
                to={`/profile/${dev.username}`}
                className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#111827] hover:border-blue-500/40 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <Avatar src={dev.avatarUrl} name={dev.fullName} size="lg" />
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 dark:text-white truncate">{dev.fullName}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">@{dev.username}</p>
                  </div>
                </div>
                <div className="mt-4 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                  <span className="font-mono tabular-nums text-slate-900 dark:text-slate-200 font-semibold">
                    {dev.reputation} rep
                  </span>
                  <span className="capitalize">{dev.membershipTier} member</span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Membership Preview */}
      <section className="max-w-[1280px] mx-auto px-6 py-20">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <h2 className="text-2xl lg:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Transparent Membership Plans
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">
            Start free and upgrade when you need higher daily question allowances, expanded AI mentoring, and priority visibility.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {PLANS.map((plan) => (
            <div
              key={plan.name}
              className={`rounded-xl p-6 flex flex-col border ${
                plan.featured
                  ? 'border-blue-500 bg-white dark:bg-[#121A2B]'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101725]'
              }`}
            >
              <p className="text-sm font-semibold text-slate-900 dark:text-white">{plan.name}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{plan.target}</p>
              <div className="mt-4 flex items-baseline gap-1">
                <span className="text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">{plan.price}</span>
                <span className="text-xs text-slate-500">{plan.cadence}</span>
              </div>
              <ul className="mt-5 space-y-2.5 text-sm text-slate-600 dark:text-slate-300 flex-1">
                {plan.features.map((f) => (
                  <li key={f} className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
              <Link
                to="/premium"
                className={`mt-6 block text-center py-2.5 px-4 rounded-lg text-sm font-medium transition-colors ${
                  plan.featured
                    ? 'bg-blue-600 hover:bg-blue-500 text-white'
                    : 'border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-900 dark:text-slate-100'
                }`}
              >
                Choose {plan.name}
              </Link>
            </div>
          ))}
        </div>
      </section>

      {/* Testimonials */}
      <section className="border-t border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0E1420]">
        <div className="max-w-[1280px] mx-auto px-6 py-20">
          <h2 className="text-2xl lg:text-3xl font-bold tracking-tight text-slate-900 dark:text-white mb-10">
            Trusted by Practicing Engineers
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {TESTIMONIALS.map((t) => (
              <figure key={t.name} className="flex flex-col justify-between p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#111827]">
                <blockquote className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                  “{t.quote}”
                </blockquote>
                <figcaption className="mt-6 pt-4 border-t border-slate-200 dark:border-slate-800">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">{t.name}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t.role} · {t.org}
                  </p>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-[#0B0F17]">
        <div className="max-w-[1280px] mx-auto px-6 py-12 flex flex-col md:flex-row items-start md:items-center justify-between gap-8">
          <div className="space-y-2">
            <BrandLogo />
            <p className="text-xs text-slate-500 dark:text-slate-400">Build. Share. Learn. Grow Together.</p>
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-600 dark:text-slate-400">
            <Link to="/feed" className="hover:text-slate-900 dark:hover:text-white">Community</Link>
            <Link to="/questions" className="hover:text-slate-900 dark:hover:text-white">Q&A</Link>
            <Link to="/projects" className="hover:text-slate-900 dark:hover:text-white">Projects</Link>
            <Link to="/coding-challenges" className="hover:text-slate-900 dark:hover:text-white">Challenges</Link>
            <Link to="/ai-assistant" className="hover:text-slate-900 dark:hover:text-white">AI Assistant</Link>
            <Link to="/premium" className="hover:text-slate-900 dark:hover:text-white">Pricing</Link>
            <Link to="/settings/security" className="hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1">
              <Shield className="w-3.5 h-3.5" /> Security
            </Link>
          </div>
          <p className="text-xs text-slate-500">© {new Date().getFullYear()} TECHNOVA</p>
        </div>
      </footer>
    </div>
  );
}
