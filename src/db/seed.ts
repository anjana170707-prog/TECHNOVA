import 'dotenv/config';
import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  profiles,
  posts,
  comments,
  questions,
  answers,
  hashtags,
  postHashtags,
  reputationTransactions,
  userAchievements,
  codingChallenges,
  learningGoals,
  userLanguages,
} from './schema.ts';

export async function runSeed() {
  console.log('Seeding TECHNOVA community data...');

  const seedUsers = [
    {
      uid: 'seed_priya_sharma',
      username: 'priya_sharma',
      email: 'priya.sharma@technova.community',
      fullName: 'Priya Sharma',
      bio: 'Staff Distributed Systems Engineer building multi-region PostgreSQL and Go platforms. Writing about reliability, query plans, and clean API design.',
      avatarUrl: '/src/assets/images/avatar_dev_priya_1798204128410.jpg',
      githubUrl: 'https://github.com/priyasharma-dev',
      linkedinUrl: 'https://linkedin.com/in/priyasharma-dev',
      location: 'Bengaluru, India',
      skills: ['TypeScript', 'PostgreSQL', 'Go', 'Kubernetes', 'System Design'],
      role: 'moderator',
      membershipTier: 'gold',
      reputation: 1240,
      streakDays: 19,
      emailVerified: true,
      profileCompletedBonus: true,
    },
    {
      uid: 'seed_marcus_chen',
      username: 'marcus_chen',
      email: 'marcus.chen@technova.community',
      fullName: 'Marcus Chen',
      bio: 'Principal Systems Architect focused on Rust runtimes, WebAssembly edge workers, and zero-downtime database migrations.',
      avatarUrl: '/src/assets/images/avatar_dev_marcus_1798204130382.jpg',
      githubUrl: 'https://github.com/marcuschen-sys',
      linkedinUrl: 'https://linkedin.com/in/marcuschen-sys',
      location: 'London, UK',
      skills: ['Rust', 'WebAssembly', 'React', 'Node.js', 'Redis'],
      role: 'premium_user',
      membershipTier: 'silver',
      reputation: 890,
      streakDays: 12,
      emailVerified: true,
      profileCompletedBonus: true,
    },
    {
      uid: 'seed_elena_rostova',
      username: 'elena_rostova',
      email: 'elena.rostova@technova.community',
      fullName: 'Elena Rostova',
      bio: 'Full-Stack Engineer & Developer Educator. Teaching accessible React architecture, TypeScript generics, and practical testing workflows.',
      avatarUrl: '/src/assets/images/avatar_dev_elena_1798204129302.jpg',
      githubUrl: 'https://github.com/elenarostova',
      linkedinUrl: 'https://linkedin.com/in/elenarostova',
      location: 'Berlin, Germany',
      skills: ['React', 'TypeScript', 'Next.js', 'Tailwind CSS', 'GraphQL'],
      role: 'premium_user',
      membershipTier: 'bronze',
      reputation: 640,
      streakDays: 8,
      emailVerified: true,
      profileCompletedBonus: true,
    },
    {
      uid: 'seed_arjun_patel',
      username: 'arjun_patel',
      email: 'arjun.patel@technova.community',
      fullName: 'Arjun Patel',
      bio: 'CS undergrad & open-source contributor exploring compilers, LLM inference pipelines, and frontend performance.',
      avatarUrl: null,
      githubUrl: 'https://github.com/arjunpatel-oss',
      location: 'Pune, India',
      skills: ['Python', 'PyTorch', 'React', 'Docker'],
      role: 'free_user',
      membershipTier: 'free',
      reputation: 285,
      streakDays: 7,
      emailVerified: true,
      profileCompletedBonus: true,
    },
  ];

  const userIds: Record<string, number> = {};
  for (const u of seedUsers) {
    const existing = await db.select().from(profiles).where(eq(profiles.uid, u.uid)).limit(1);
    if (existing[0]) {
      userIds[u.username] = existing[0].id;
    } else {
      const [inserted] = await db.insert(profiles).values(u).returning();
      userIds[u.username] = inserted.id;
      await db.insert(userLanguages).values({ userId: inserted.id, language: 'en' }).onConflictDoNothing();
    }
  }

  // Seed posts only if empty
  const existingPosts = await db.select({ id: posts.id }).from(posts).limit(1);
  if (existingPosts.length === 0) {
    const createdPosts = await db
      .insert(posts)
      .values([
        {
          authorId: userIds.priya_sharma,
          type: 'project',
          title: 'MeshTrace: Zero-Overhead Distributed Tracing for Postgres + Node.js',
          content:
            'After debugging tail latency spikes across 14 regional services, we built MeshTrace to correlate HTTP spans directly with PostgreSQL query execution plans without sampling overhead.\n\nWe used AsyncLocalStorage in Node 22 paired with lightweight SQL comment injection so slow query logs immediately link back to the originating API route.',
          imageUrl: '/src/assets/images/project_showcase_cloud_1798204128612.jpg',
          githubUrl: 'https://github.com/technova-community/meshtrace',
          demoUrl: 'https://meshtrace.example.dev',
          techStack: ['TypeScript', 'PostgreSQL', 'Node.js', 'OpenTelemetry'],
          codeLanguage: 'typescript',
          codeSnippet: `import { AsyncLocalStorage } from 'node:async_hooks';\n\nconst spanStore = new AsyncLocalStorage<{ traceId: string }>();\n\nexport function tagQuery(sqlText: string): string {\n  const traceId = spanStore.getStore()?.traceId;\n  return traceId ? \`/* trace=\${traceId} */ \${sqlText}\` : sqlText;\n}`,
          likesCount: 48,
          commentsCount: 2,
          sharesCount: 14,
          viewsCount: 620,
          isTrending: true,
        },
        {
          authorId: userIds.marcus_chen,
          type: 'project',
          title: 'Anodize: Deterministic Local Inference Router for Edge Compute',
          content:
            'Anodize benchmarks small quantized hardware nodes in real time and dynamically routes coding requests based on thermal headroom and token latency. Built with a thin Rust control plane and zero external broker dependencies.',
          imageUrl: '/src/assets/images/project_showcase_ai_1798204129367.jpg',
          githubUrl: 'https://github.com/technova-community/anodize-router',
          demoUrl: 'https://anodize.example.dev',
          techStack: ['Rust', 'WebAssembly', 'React', 'SQLite'],
          codeLanguage: 'rust',
          codeSnippet: `pub fn score_node(latency_ms: f32, temp_c: f32) -> f32 {\n    let thermal_penalty = (temp_c - 65.0).max(0.0) * 1.4;\n    1000.0 / (latency_ms + thermal_penalty + 1.0)\n}`,
          likesCount: 39,
          commentsCount: 1,
          sharesCount: 9,
          viewsCount: 480,
          isTrending: true,
        },
        {
          authorId: userIds.elena_rostova,
          type: 'snippet',
          title: 'A Type-Safe Result Pattern That Replaced 90% of Nested Try/Catch Blocks',
          content:
            'When building React + Express apps, swallowing errors in nested try/catch blocks hides real failure paths. Here is a tiny discriminated union utility that forces callers to handle both data and errors explicitly at compile time.',
          techStack: ['TypeScript', 'React', 'Clean Code'],
          codeLanguage: 'typescript',
          codeSnippet: `export type Result<T, E = Error> =\n  | { ok: true; value: T }\n  | { ok: false; error: E };\n\nexport async function safeCall<T>(fn: () => Promise<T>): Promise<Result<T>> {\n  try {\n    return { ok: true, value: await fn() };\n  } catch (err) {\n    return { ok: false, error: err instanceof Error ? err : new Error(String(err)) };\n  }\n}`,
          likesCount: 62,
          commentsCount: 1,
          sharesCount: 23,
          viewsCount: 840,
          isTrending: true,
        },
        {
          authorId: userIds.arjun_patel,
          type: 'achievement',
          title: 'Shipped My First 100% Strict TypeScript Monorepo Migration',
          content:
            'Finished converting our university open-source club platform from loose JavaScript to strict TypeScript + Drizzle ORM with zero runtime regressions. Huge thanks to the Q&A mentors on TECHNOVA who helped me untangle circular imports and discriminated union inference.',
          techStack: ['TypeScript', 'Drizzle ORM', 'PostgreSQL'],
          likesCount: 29,
          commentsCount: 0,
          sharesCount: 5,
          viewsCount: 270,
          isTrending: false,
        },
      ])
      .returning();

    // Hashtags
    const tagList = ['typescript', 'postgresql', 'rust', 'systemdesign', 'react', 'opensource'];
    const tagMap: Record<string, number> = {};
    for (const tag of tagList) {
      const [h] = await db.insert(hashtags).values({ tag, usageCount: 1 }).onConflictDoNothing().returning();
      if (h) tagMap[tag] = h.id;
    }
    if (createdPosts[0] && tagMap.postgresql) {
      await db.insert(postHashtags).values({ postId: createdPosts[0].id, hashtagId: tagMap.postgresql }).onConflictDoNothing();
    }
    if (createdPosts[0] && tagMap.typescript) {
      await db.insert(postHashtags).values({ postId: createdPosts[0].id, hashtagId: tagMap.typescript }).onConflictDoNothing();
    }
    if (createdPosts[1] && tagMap.rust) {
      await db.insert(postHashtags).values({ postId: createdPosts[1].id, hashtagId: tagMap.rust }).onConflictDoNothing();
    }
    if (createdPosts[2] && tagMap.react) {
      await db.insert(postHashtags).values({ postId: createdPosts[2].id, hashtagId: tagMap.react }).onConflictDoNothing();
    }

    // Comments
    if (createdPosts[0]) {
      await db.insert(comments).values([
        {
          postId: createdPosts[0].id,
          authorId: userIds.marcus_chen,
          content: 'Pairing AsyncLocalStorage with SQL comments is such a practical trick. Have you checked whether pgBouncer transaction pooling interferes with comment tagging?',
        },
        {
          postId: createdPosts[0].id,
          authorId: userIds.elena_rostova,
          content: 'Bookmarked this immediately. Explaining tail latency with concrete query plans saved our checkout team last quarter.',
        },
      ]);
    }
    if (createdPosts[1]) {
      await db.insert(comments).values({
        postId: createdPosts[1].id,
        authorId: userIds.priya_sharma,
        content: 'Clean heuristic for thermal headroom. Curious how you handle cold-start latency spikes after idle scale-down.',
      });
    }
    if (createdPosts[2]) {
      await db.insert(comments).values({
        postId: createdPosts[2].id,
        authorId: userIds.arjun_patel,
        content: 'Used this exact pattern in our Express route handlers today — TypeScript narrowing makes the error path impossible to forget.',
      });
    }
  }

  // Seed questions & answers
  const existingQuestions = await db.select({ id: questions.id }).from(questions).limit(1);
  if (existingQuestions.length === 0) {
    const createdQuestions = await db
      .insert(questions)
      .values([
        {
          authorId: userIds.arjun_patel,
          title: 'How to prevent double-spending race conditions in PostgreSQL reputation transfers?',
          body: 'I am building a community points transfer endpoint in Express + Drizzle ORM. If two concurrent POST requests hit `/api/reputation/transfer` at the same millisecond, both read the sender balance as 100 and deduct 50, allowing overdraft. What is the cleanest atomic pattern in PostgreSQL?',
          codeLanguage: 'sql',
          codeSnippet: `SELECT reputation FROM profiles WHERE id = $1;\n-- Race window before UPDATE\nUPDATE profiles SET reputation = reputation - $2 WHERE id = $1;`,
          tags: ['postgresql', 'concurrency', 'drizzle', 'security'],
          votesCount: 14,
          answersCount: 1,
          viewsCount: 312,
        },
        {
          authorId: userIds.elena_rostova,
          title: 'Best practice for invalidating cursor-based infinite scroll feeds after mutations?',
          body: 'When a user likes or deletes a post in page 2 of a cursor-paginated feed, refetching all pages causes layout jump. Should we update the item in local state by ID and only revalidate the head cursor?',
          tags: ['react', 'pagination', 'architecture'],
          votesCount: 11,
          answersCount: 1,
          viewsCount: 245,
        },
        {
          authorId: userIds.marcus_chen,
          title: 'Why does Tailwind CSS v4 ignore document.documentElement.classList.toggle("dark")?',
          body: 'After upgrading to Tailwind CSS v4 with `@import "tailwindcss";`, toggling `.dark` on `<html>` stopped switching dark variants. What directive restores class-based dark mode?',
          tags: ['tailwindcss', 'css', 'frontend'],
          votesCount: 18,
          answersCount: 1,
          viewsCount: 410,
        },
      ])
      .returning();

    if (createdQuestions[0]) {
      const [ans] = await db
        .insert(answers)
        .values({
          questionId: createdQuestions[0].id,
          authorId: userIds.priya_sharma,
          body: 'Use a single conditional UPDATE inside a database transaction (`BEGIN ... COMMIT`) so PostgreSQL acquires the row-level lock and validates the balance atomically. Checking `reputation >= amount` in the `WHERE` clause guarantees zero overdraft even under 100 concurrent requests.',
          codeLanguage: 'sql',
          codeSnippet: `UPDATE profiles\nSET reputation = reputation - $2\nWHERE id = $1 AND reputation >= $2\nRETURNING id, reputation;`,
          votesCount: 9,
          isAccepted: true,
          upvoteBonusAwarded: true,
        })
        .returning();
      await db.update(questions).set({ acceptedAnswerId: ans.id }).where(eq(questions.id, createdQuestions[0].id));
    }

    if (createdQuestions[1]) {
      await db.insert(answers).values({
        questionId: createdQuestions[1].id,
        authorId: userIds.marcus_chen,
        body: 'Yes — normalize updates by post ID in state. For likes, patch the single record optimistically and reconcile with the server response. For deletions, filter out the ID locally without collapsing scroll position.',
        votesCount: 7,
        isAccepted: true,
        upvoteBonusAwarded: true,
      });
    }

    if (createdQuestions[2]) {
      await db.insert(answers).values({
        questionId: createdQuestions[2].id,
        authorId: userIds.elena_rostova,
        body: 'In Tailwind v4, `dark:*` defaults to `prefers-color-scheme: dark`. Add `@custom-variant dark (&:where(.dark, .dark *));` right beneath `@import "tailwindcss";` in your global stylesheet to bind dark mode to the `.dark` class.',
        codeLanguage: 'css',
        codeSnippet: `@import "tailwindcss";\n@custom-variant dark (&:where(.dark, .dark *));`,
        votesCount: 12,
        isAccepted: true,
        upvoteBonusAwarded: true,
      });
    }
  }

  // Seed achievements & reputation history
  for (const [username, uid] of Object.entries(userIds)) {
    await db
      .insert(userAchievements)
      .values([
        { userId: uid, badgeKey: 'first_post', title: 'First Post', description: 'Published your first technical post on TECHNOVA.' },
        { userId: uid, badgeKey: 'rep_100', title: '100 Reputation', description: 'Earned 100 community reputation points.' },
      ])
      .onConflictDoNothing();

    if (username === 'priya_sharma' || username === 'marcus_chen') {
      await db
        .insert(userAchievements)
        .values([
          { userId: uid, badgeKey: 'rep_500', title: '500 Reputation', description: 'Reached 500 reputation points.' },
          { userId: uid, badgeKey: 'project_creator', title: 'Project Creator', description: 'Showcased an open-source project.' },
        ])
        .onConflictDoNothing();
    }

    await db
      .insert(reputationTransactions)
      .values([
        {
          userId: uid,
          amount: 10,
          reason: 'Completed mandatory developer profile details',
          actionType: 'profile_bonus',
          dedupKey: `seed_profile_bonus_${uid}`,
        },
        {
          userId: uid,
          amount: 10,
          reason: 'Accepted technical answer on PostgreSQL Q&A',
          actionType: 'accepted_answer',
          dedupKey: `seed_accepted_${uid}`,
        },
      ])
      .onConflictDoNothing();
  }

  // Seed Daily Coding Challenges
  const today = new Date().toISOString().slice(0, 10);
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  const twoDaysAgo = new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 10);

  await db
    .insert(codingChallenges)
    .values([
      {
        challengeDate: today,
        title: 'LRU Cache with O(1) Get & Put',
        difficulty: 'medium',
        description:
          'Design a Least Recently Used (LRU) cache supporting `get(key)` and `put(key, value)` in O(1) average time complexity. When capacity is exceeded, evict the least recently used entry before inserting.',
        starterCode: `export class LRUCache {\n  private capacity: number;\n  private map = new Map<number, number>();\n\n  constructor(capacity: number) {\n    this.capacity = capacity;\n  }\n\n  get(key: number): number {\n    // TODO: return value and mark as most recently used, or -1\n    return -1;\n  }\n\n  put(key: number, value: number): void {\n    // TODO: insert/update key and evict oldest if over capacity\n  }\n}`,
        language: 'typescript',
        sampleInput: 'capacity=2, put(1,1), put(2,2), get(1), put(3,3), get(2)',
        sampleOutput: 'get(1) -> 1, get(2) -> -1',
        hints: ['JavaScript Map preserves insertion order.', 'Deleting and re-inserting a key moves it to the most-recent position.'],
        points: 25,
      },
      {
        challengeDate: yesterday,
        title: 'Valid Balanced Brackets',
        difficulty: 'easy',
        description: 'Given a string containing `(`, `)`, `{`, `}`, `[`, and `]`, determine if every opening bracket is closed by the same type in proper order.',
        starterCode: `export function isBalanced(s: string): boolean {\n  // TODO: implement using a stack\n  return false;\n}`,
        language: 'typescript',
        sampleInput: '"{[()]}"',
        sampleOutput: 'true',
        hints: ['Push expected closing brackets onto a stack.'],
        points: 15,
      },
      {
        challengeDate: twoDaysAgo,
        title: 'Merge Overlapping Rate-Limit Windows',
        difficulty: 'hard',
        description: 'Given an unsorted list of timestamp intervals `[start, end]`, merge all overlapping windows and return the minimal sorted list of non-overlapping intervals.',
        starterCode: `export function mergeWindows(intervals: [number, number][]): [number, number][] {\n  // TODO: sort by start time and merge overlaps\n  return [];\n}`,
        language: 'typescript',
        sampleInput: '[[1,4],[2,6],[8,10],[9,12]]',
        sampleOutput: '[[1,6],[8,12]]',
        hints: ['Sort intervals by start time ascending first.'],
        points: 35,
      },
    ])
    .onConflictDoNothing();

  // Seed sample learning goal for priya
  const existingGoals = await db.select({ id: learningGoals.id }).from(learningGoals).limit(1);
  if (existingGoals.length === 0 && userIds.priya_sharma) {
    await db.insert(learningGoals).values({
      userId: userIds.priya_sharma,
      title: 'Master PostgreSQL Query Tuning & Partitioning',
      technology: 'PostgreSQL',
      targetDate: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
      progress: 67,
      completed: false,
      milestones: [
        { title: 'Analyze EXPLAIN BUFFERS plans', done: true },
        { title: 'Implement range partitioning by month', done: true },
        { title: 'Benchmark partial GIN indexes', done: false },
      ],
    });
  }

  console.log('TECHNOVA seed completed.');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runSeed()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Seed error:', err);
      process.exit(1);
    });
}
