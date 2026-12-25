import {
  pgTable,
  serial,
  text,
  integer,
  boolean,
  timestamp,
  jsonb,
  uniqueIndex,
  index,
} from 'drizzle-orm/pg-core';

// 1. User Profiles
export const profiles = pgTable(
  'profiles',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(),
    username: text('username').notNull().unique(),
    email: text('email').notNull().unique(),
    phone: text('phone'),
    passwordHash: text('password_hash'),
    fullName: text('full_name').notNull(),
    bio: text('bio').default(''),
    avatarUrl: text('avatar_url'),
    githubUrl: text('github_url'),
    linkedinUrl: text('linkedin_url'),
    websiteUrl: text('website_url'),
    location: text('location'),
    skills: jsonb('skills').$type<string[]>().default([]).notNull(),
    role: text('role').default('free_user').notNull(), // guest | free_user | premium_user | moderator | admin
    membershipTier: text('membership_tier').default('free').notNull(), // free | bronze | silver | gold
    reputation: integer('reputation').default(0).notNull(),
    streakDays: integer('streak_days').default(0).notNull(),
    lastActiveDate: text('last_active_date'),
    profileCompletedBonus: boolean('profile_completed_bonus').default(false).notNull(),
    emailVerified: boolean('email_verified').default(false).notNull(),
    phoneVerified: boolean('phone_verified').default(false).notNull(),
    isSuspended: boolean('is_suspended').default(false).notNull(),
    suspendedReason: text('suspended_reason'),
    preferredLanguage: text('preferred_language').default('en').notNull(), // en | es | hi | pt | zh | fr
    theme: text('theme').default('dark').notNull(), // dark | light
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('profiles_rep_idx').on(t.reputation), index('profiles_role_idx').on(t.role)],
);

// 2. User Roles Audit/Assignment
export const userRoles = pgTable(
  'user_roles',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    role: text('role').notNull(),
    grantedBy: integer('granted_by').references(() => profiles.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [uniqueIndex('user_roles_user_role_idx').on(t.userId, t.role)],
);

// 3. Posts (Community Feed & Project Showcase)
export const posts = pgTable(
  'posts',
  {
    id: serial('id').primaryKey(),
    authorId: integer('author_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    type: text('type').default('post').notNull(), // post | project | achievement | snippet
    title: text('title').notNull(),
    content: text('content').notNull(),
    codeSnippet: text('code_snippet'),
    codeLanguage: text('code_language'),
    imageUrl: text('image_url'),
    githubUrl: text('github_url'),
    demoUrl: text('demo_url'),
    techStack: jsonb('tech_stack').$type<string[]>().default([]).notNull(),
    likesCount: integer('likes_count').default(0).notNull(),
    commentsCount: integer('comments_count').default(0).notNull(),
    sharesCount: integer('shares_count').default(0).notNull(),
    viewsCount: integer('views_count').default(0).notNull(),
    isTrending: boolean('is_trending').default(false).notNull(),
    isRemoved: boolean('is_removed').default(false).notNull(),
    removedReason: text('removed_reason'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [
    index('posts_created_idx').on(t.createdAt),
    index('posts_type_idx').on(t.type),
    index('posts_author_idx').on(t.authorId),
  ],
);

// 4. Post Media
export const postMedia = pgTable('post_media', {
  id: serial('id').primaryKey(),
  postId: integer('post_id')
    .references(() => posts.id, { onDelete: 'cascade' })
    .notNull(),
  url: text('url').notNull(),
  mediaType: text('media_type').default('image').notNull(),
  altText: text('alt_text'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 5. Post Likes
export const postLikes = pgTable(
  'post_likes',
  {
    id: serial('id').primaryKey(),
    postId: integer('post_id')
      .references(() => posts.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [uniqueIndex('post_likes_unique_idx').on(t.postId, t.userId)],
);

// 6. Comments (with threaded replies)
export const comments = pgTable(
  'comments',
  {
    id: serial('id').primaryKey(),
    postId: integer('post_id')
      .references(() => posts.id, { onDelete: 'cascade' })
      .notNull(),
    authorId: integer('author_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    parentId: integer('parent_id'),
    content: text('content').notNull(),
    likesCount: integer('likes_count').default(0).notNull(),
    isRemoved: boolean('is_removed').default(false).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('comments_post_idx').on(t.postId)],
);

// 7. Comment Likes
export const commentLikes = pgTable(
  'comment_likes',
  {
    id: serial('id').primaryKey(),
    commentId: integer('comment_id')
      .references(() => comments.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [uniqueIndex('comment_likes_unique_idx').on(t.commentId, t.userId)],
);

// 8. Follows
export const follows = pgTable(
  'follows',
  {
    id: serial('id').primaryKey(),
    followerId: integer('follower_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    followingId: integer('following_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [uniqueIndex('follows_unique_idx').on(t.followerId, t.followingId)],
);

// 9. Questions
export const questions = pgTable(
  'questions',
  {
    id: serial('id').primaryKey(),
    authorId: integer('author_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    body: text('body').notNull(),
    codeSnippet: text('code_snippet'),
    codeLanguage: text('code_language'),
    tags: jsonb('tags').$type<string[]>().default([]).notNull(),
    votesCount: integer('votes_count').default(0).notNull(),
    answersCount: integer('answers_count').default(0).notNull(),
    viewsCount: integer('views_count').default(0).notNull(),
    isClosed: boolean('is_closed').default(false).notNull(),
    closedReason: text('closed_reason'),
    acceptedAnswerId: integer('accepted_answer_id'),
    upvoteBonusAwarded: boolean('upvote_bonus_awarded').default(false).notNull(),
    isRemoved: boolean('is_removed').default(false).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('questions_created_idx').on(t.createdAt), index('questions_author_idx').on(t.authorId)],
);

// 10. Answers
export const answers = pgTable(
  'answers',
  {
    id: serial('id').primaryKey(),
    questionId: integer('question_id')
      .references(() => questions.id, { onDelete: 'cascade' })
      .notNull(),
    authorId: integer('author_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    body: text('body').notNull(),
    codeSnippet: text('code_snippet'),
    codeLanguage: text('code_language'),
    votesCount: integer('votes_count').default(0).notNull(),
    isAccepted: boolean('is_accepted').default(false).notNull(),
    upvoteBonusAwarded: boolean('upvote_bonus_awarded').default(false).notNull(),
    isRemoved: boolean('is_removed').default(false).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('answers_question_idx').on(t.questionId)],
);

// 11. Votes (for questions & answers)
export const votes = pgTable(
  'votes',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    targetType: text('target_type').notNull(), // question | answer
    targetId: integer('target_id').notNull(),
    value: integer('value').notNull(), // 1 or -1
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [uniqueIndex('votes_unique_idx').on(t.userId, t.targetType, t.targetId)],
);

// 12. Close Votes (250+ rep privilege)
export const closeVotes = pgTable(
  'close_votes',
  {
    id: serial('id').primaryKey(),
    questionId: integer('question_id')
      .references(() => questions.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    reason: text('reason').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [uniqueIndex('close_votes_unique_idx').on(t.questionId, t.userId)],
);

// 13. Bookmarks
export const bookmarks = pgTable(
  'bookmarks',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    postId: integer('post_id').references(() => posts.id, { onDelete: 'cascade' }),
    questionId: integer('question_id').references(() => questions.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('bookmarks_user_idx').on(t.userId)],
);

// 14. Hashtags
export const hashtags = pgTable('hashtags', {
  id: serial('id').primaryKey(),
  tag: text('tag').notNull().unique(),
  usageCount: integer('usage_count').default(0).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 15. Post Hashtags
export const postHashtags = pgTable(
  'post_hashtags',
  {
    id: serial('id').primaryKey(),
    postId: integer('post_id')
      .references(() => posts.id, { onDelete: 'cascade' })
      .notNull(),
    hashtagId: integer('hashtag_id')
      .references(() => hashtags.id, { onDelete: 'cascade' })
      .notNull(),
  },
  (t) => [uniqueIndex('post_hashtags_unique_idx').on(t.postId, t.hashtagId)],
);

// 16. Notifications
export const notifications = pgTable(
  'notifications',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    actorId: integer('actor_id').references(() => profiles.id, { onDelete: 'set null' }),
    type: text('type').notNull(), // follow | like | comment | reply | mention | message | accepted_answer | reputation | payment | security
    title: text('title').notNull(),
    message: text('message').notNull(),
    link: text('link'),
    isRead: boolean('is_read').default(false).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('notifications_user_idx').on(t.userId, t.isRead)],
);

// 17. Reports
export const reports = pgTable(
  'reports',
  {
    id: serial('id').primaryKey(),
    reporterId: integer('reporter_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    targetType: text('target_type').notNull(), // post | comment | question | answer | message | user
    targetId: integer('target_id').notNull(),
    reason: text('reason').notNull(),
    details: text('details'),
    status: text('status').default('pending').notNull(), // pending | under_review | resolved | rejected
    resolvedBy: integer('resolved_by').references(() => profiles.id, { onDelete: 'set null' }),
    resolutionNotes: text('resolution_notes'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('reports_status_idx').on(t.status)],
);

// 18. Subscriptions
export const subscriptions = pgTable(
  'subscriptions',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    plan: text('plan').notNull(), // free | bronze | silver | gold
    provider: text('provider').default('razorpay').notNull(), // razorpay | stripe | none
    providerSubscriptionId: text('provider_subscription_id'),
    status: text('status').default('active').notNull(), // active | cancelled | expired | past_due
    amountInr: integer('amount_inr').default(0).notNull(),
    currentPeriodStart: timestamp('current_period_start').defaultNow().notNull(),
    currentPeriodEnd: timestamp('current_period_end').notNull(),
    cancelAtPeriodEnd: boolean('cancel_at_period_end').default(false).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('subscriptions_user_idx').on(t.userId)],
);

// 19. Payments
export const payments = pgTable(
  'payments',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    subscriptionId: integer('subscription_id').references(() => subscriptions.id, { onDelete: 'set null' }),
    provider: text('provider').default('razorpay').notNull(),
    providerOrderId: text('provider_order_id').notNull().unique(),
    providerPaymentId: text('provider_payment_id'),
    amountInr: integer('amount_inr').notNull(),
    currency: text('currency').default('INR').notNull(),
    status: text('status').default('created').notNull(), // created | verified | failed | refunded
    plan: text('plan').notNull(),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().default({}),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('payments_user_idx').on(t.userId)],
);

// 20. Invoices
export const invoices = pgTable('invoices', {
  id: serial('id').primaryKey(),
  invoiceNumber: text('invoice_number').notNull().unique(),
  userId: integer('user_id')
    .references(() => profiles.id, { onDelete: 'cascade' })
    .notNull(),
  paymentId: integer('payment_id').references(() => payments.id, { onDelete: 'set null' }),
  plan: text('plan').notNull(),
  amountInr: integer('amount_inr').notNull(),
  taxInr: integer('tax_inr').default(0).notNull(),
  totalInr: integer('total_inr').notNull(),
  billingName: text('billing_name').notNull(),
  billingEmail: text('billing_email').notNull(),
  status: text('status').default('paid').notNull(),
  issuedAt: timestamp('issued_at').defaultNow().notNull(),
});

// 21. Reputation Transactions
export const reputationTransactions = pgTable(
  'reputation_transactions',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    amount: integer('amount').notNull(),
    reason: text('reason').notNull(),
    actionType: text('action_type').notNull(),
    referenceType: text('reference_type'),
    referenceId: integer('reference_id'),
    dedupKey: text('dedup_key').unique(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('rep_tx_user_idx').on(t.userId)],
);

// 22. Reputation Transfers
export const reputationTransfers = pgTable(
  'reputation_transfers',
  {
    id: serial('id').primaryKey(),
    senderId: integer('sender_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    receiverId: integer('receiver_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    amount: integer('amount').notNull(),
    reason: text('reason').notNull(),
    status: text('status').default('completed').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('rep_transfer_sender_idx').on(t.senderId, t.createdAt)],
);

// 23. User Achievements
export const userAchievements = pgTable(
  'user_achievements',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    badgeKey: text('badge_key').notNull(),
    title: text('title').notNull(),
    description: text('description').notNull(),
    awardedAt: timestamp('awarded_at').defaultNow().notNull(),
  },
  (t) => [uniqueIndex('user_achievements_unique_idx').on(t.userId, t.badgeKey)],
);

// 24. User Languages
export const userLanguages = pgTable('user_languages', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => profiles.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  language: text('language').default('en').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 25. Language Verifications (Audit Logs)
export const languageVerifications = pgTable('language_verifications', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => profiles.id, { onDelete: 'cascade' })
    .notNull(),
  requestedLanguage: text('requested_language').notNull(),
  channel: text('channel').notNull(), // email | sms
  status: text('status').default('pending').notNull(), // pending | verified | failed
  ipAddress: text('ip_address'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  verifiedAt: timestamp('verified_at'),
});

// 26. Login Sessions
export const loginSessions = pgTable(
  'login_sessions',
  {
    id: serial('id').primaryKey(),
    sessionToken: text('session_token').notNull().unique(),
    userId: integer('user_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    browser: text('browser').notNull(),
    browserVersion: text('browser_version').default('').notNull(),
    os: text('os').notNull(),
    deviceType: text('device_type').default('desktop').notNull(),
    ipAddress: text('ip_address').notNull(),
    location: text('location').default('Unknown').notNull(),
    isTrusted: boolean('is_trusted').default(false).notNull(),
    isActive: boolean('is_active').default(true).notNull(),
    isSuspicious: boolean('is_suspicious').default(false).notNull(),
    lastActiveAt: timestamp('last_active_at').defaultNow().notNull(),
    expiresAt: timestamp('expires_at').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('sessions_user_idx').on(t.userId, t.isActive)],
);

// 27. Trusted Devices
export const trustedDevices = pgTable(
  'trusted_devices',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    deviceFingerprint: text('device_fingerprint').notNull(),
    label: text('label').notNull(),
    browser: text('browser').notNull(),
    os: text('os').notNull(),
    lastIp: text('last_ip').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [uniqueIndex('trusted_devices_unique_idx').on(t.userId, t.deviceFingerprint)],
);

// 28. Password Reset Requests (enforces 1x per rolling 24h)
export const passwordResetRequests = pgTable(
  'password_reset_requests',
  {
    id: serial('id').primaryKey(),
    identifier: text('identifier').notNull(),
    userId: integer('user_id').references(() => profiles.id, { onDelete: 'cascade' }),
    resetToken: text('reset_token').notNull().unique(),
    channel: text('channel').notNull(), // email | sms
    used: boolean('used').default(false).notNull(),
    expiresAt: timestamp('expires_at').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('pwd_reset_identifier_idx').on(t.identifier, t.createdAt)],
);

// 29. OTP Verifications
export const otpVerifications = pgTable(
  'otp_verifications',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id').references(() => profiles.id, { onDelete: 'cascade' }),
    target: text('target').notNull(),
    purpose: text('purpose').notNull(), // login | language | reset | device | verify_email | verify_phone
    channel: text('channel').notNull(), // email | sms
    codeHash: text('code_hash').notNull(),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().default({}),
    attempts: integer('attempts').default(0).notNull(),
    consumed: boolean('consumed').default(false).notNull(),
    expiresAt: timestamp('expires_at').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('otp_target_purpose_idx').on(t.target, t.purpose)],
);

// 30. Conversations
export const conversations = pgTable(
  'conversations',
  {
    id: serial('id').primaryKey(),
    userOneId: integer('user_one_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    userTwoId: integer('user_two_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    lastMessageAt: timestamp('last_message_at').defaultNow().notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [uniqueIndex('conversations_pair_idx').on(t.userOneId, t.userTwoId)],
);

// 31. Messages
export const messages = pgTable(
  'messages',
  {
    id: serial('id').primaryKey(),
    conversationId: integer('conversation_id')
      .references(() => conversations.id, { onDelete: 'cascade' })
      .notNull(),
    senderId: integer('sender_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    body: text('body').notNull(),
    isRead: boolean('is_read').default(false).notNull(),
    isRemoved: boolean('is_removed').default(false).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('messages_conv_idx').on(t.conversationId, t.createdAt)],
);

// 32. Blocked Users
export const blockedUsers = pgTable(
  'blocked_users',
  {
    id: serial('id').primaryKey(),
    blockerId: integer('blocker_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    blockedId: integer('blocked_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [uniqueIndex('blocked_users_unique_idx').on(t.blockerId, t.blockedId)],
);

// 33. Learning Goals
export const learningGoals = pgTable(
  'learning_goals',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    technology: text('technology').notNull(),
    targetDate: text('target_date'),
    progress: integer('progress').default(0).notNull(),
    completed: boolean('completed').default(false).notNull(),
    milestones: jsonb('milestones').$type<{ title: string; done: boolean }[]>().default([]).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('learning_goals_user_idx').on(t.userId)],
);

// 34. Daily Coding Challenges
export const codingChallenges = pgTable('coding_challenges', {
  id: serial('id').primaryKey(),
  challengeDate: text('challenge_date').notNull().unique(),
  title: text('title').notNull(),
  difficulty: text('difficulty').notNull(), // easy | medium | hard
  description: text('description').notNull(),
  starterCode: text('starter_code').notNull(),
  language: text('language').default('typescript').notNull(),
  sampleInput: text('sample_input'),
  sampleOutput: text('sample_output'),
  hints: jsonb('hints').$type<string[]>().default([]).notNull(),
  points: integer('points').default(15).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 35. Challenge Submissions
export const challengeSubmissions = pgTable(
  'challenge_submissions',
  {
    id: serial('id').primaryKey(),
    challengeId: integer('challenge_id')
      .references(() => codingChallenges.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    code: text('code').notNull(),
    language: text('language').default('typescript').notNull(),
    status: text('status').default('submitted').notNull(),
    notes: text('notes'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('submissions_challenge_user_idx').on(t.challengeId, t.userId)],
);

// 36. AI Usage Logs (Daily limits per membership tier)
export const aiUsageLogs = pgTable(
  'ai_usage_logs',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    usageDate: text('usage_date').notNull(),
    promptSummary: text('prompt_summary'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('ai_usage_user_date_idx').on(t.userId, t.usageDate)],
);

// 37. Admin Audit Logs
export const adminAuditLogs = pgTable(
  'admin_audit_logs',
  {
    id: serial('id').primaryKey(),
    adminId: integer('admin_id')
      .references(() => profiles.id, { onDelete: 'set null' }),
    action: text('action').notNull(),
    targetType: text('target_type').notNull(),
    targetId: text('target_id'),
    details: jsonb('details').$type<Record<string, unknown>>().default({}),
    ipAddress: text('ip_address'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('audit_logs_created_idx').on(t.createdAt)],
);
