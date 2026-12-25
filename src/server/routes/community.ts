import { Router } from 'express';
import { z } from 'zod';
import { and, desc, eq, gte, ilike, inArray, lt, or, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  answers,
  bookmarks,
  closeVotes,
  commentLikes,
  comments,
  follows,
  hashtags,
  notifications,
  postHashtags,
  postLikes,
  posts,
  profiles,
  questions,
  reports,
  reputationTransactions,
  userAchievements,
  votes,
} from '../../db/schema.ts';
import {
  awardReputation,
  getDailyQuestionLimit,
  optionalAuth,
  requireAuth,
  type AuthRequest,
} from '../../middleware/auth.ts';
import { emitToUser } from '../realtime.ts';

export const communityRouter = Router();

const authorSelect = {
  id: profiles.id,
  username: profiles.username,
  fullName: profiles.fullName,
  avatarUrl: profiles.avatarUrl,
  role: profiles.role,
  membershipTier: profiles.membershipTier,
  reputation: profiles.reputation,
};

function safeUrl(url?: string | null): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('/src/assets/')) {
    return trimmed;
  }
  return null;
}

// Public landing stats
communityRouter.get('/stats', async (_req, res) => {
  try {
    const [usersCount] = await db.select({ count: sql<number>`count(*)::int` }).from(profiles);
    const [postsCount] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(posts)
      .where(eq(posts.isRemoved, false));
    const [questionsCount] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(questions)
      .where(eq(questions.isRemoved, false));
    const [answersCount] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(answers)
      .where(eq(answers.isRemoved, false));
    const featured = await db
      .select(authorSelect)
      .from(profiles)
      .where(eq(profiles.isSuspended, false))
      .orderBy(desc(profiles.reputation))
      .limit(4);

    res.json({
      stats: {
        developers: usersCount?.count ?? 0,
        posts: postsCount?.count ?? 0,
        questions: questionsCount?.count ?? 0,
        answers: answersCount?.count ?? 0,
      },
      featuredDevelopers: featured,
    });
  } catch (err) {
    console.error('GET /stats error:', err);
    res.status(500).json({ error: 'Unable to load community statistics.' });
  }
});

// Trending hashtags
communityRouter.get('/hashtags/trending', async (_req, res) => {
  try {
    const rows = await db
      .select()
      .from(hashtags)
      .orderBy(desc(hashtags.usageCount))
      .limit(12);
    res.json({ hashtags: rows });
  } catch (err) {
    console.error('GET /hashtags/trending error:', err);
    res.status(500).json({ error: 'Unable to load hashtags.' });
  }
});

// Feed & Posts (cursor-based pagination)
communityRouter.get('/posts', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const feed = String(req.query.feed || 'global');
    const typeFilter = String(req.query.type || '');
    const search = String(req.query.q || '').trim();
    const tech = String(req.query.tech || '').trim();
    const limit = Math.min(30, Math.max(1, Number(req.query.limit) || 10));
    const cursor = req.query.cursor ? Number(req.query.cursor) : null;

    const conditions = [eq(posts.isRemoved, false)];
    if (typeFilter && ['post', 'project', 'achievement', 'snippet'].includes(typeFilter)) {
      conditions.push(eq(posts.type, typeFilter));
    }
    if (cursor && Number.isFinite(cursor)) {
      conditions.push(lt(posts.id, cursor));
    }
    if (search) {
      conditions.push(or(ilike(posts.title, `%${search}%`), ilike(posts.content, `%${search}%`))!);
    }
    if (feed === 'following' && req.profile) {
      const fRows = await db
        .select({ followingId: follows.followingId })
        .from(follows)
        .where(eq(follows.followerId, req.profile.id));
      const ids = fRows.map((f) => f.followingId);
      if (ids.length === 0) {
        res.json({ posts: [], nextCursor: null });
        return;
      }
      conditions.push(inArray(posts.authorId, ids));
    }
    if (feed === 'trending') {
      conditions.push(or(eq(posts.isTrending, true), gte(posts.likesCount, 10))!);
    }

    const orderBy =
      feed === 'popular' || feed === 'trending'
        ? desc(sql`(${posts.likesCount} * 3 + ${posts.commentsCount} * 4 + ${posts.sharesCount} * 5)`)
        : desc(posts.id);

    const rows = await db
      .select({
        id: posts.id,
        type: posts.type,
        title: posts.title,
        content: posts.content,
        codeSnippet: posts.codeSnippet,
        codeLanguage: posts.codeLanguage,
        imageUrl: posts.imageUrl,
        githubUrl: posts.githubUrl,
        demoUrl: posts.demoUrl,
        techStack: posts.techStack,
        likesCount: posts.likesCount,
        commentsCount: posts.commentsCount,
        sharesCount: posts.sharesCount,
        viewsCount: posts.viewsCount,
        isTrending: posts.isTrending,
        createdAt: posts.createdAt,
        author: authorSelect,
      })
      .from(posts)
      .innerJoin(profiles, eq(posts.authorId, profiles.id))
      .where(and(...conditions))
      .orderBy(orderBy, desc(posts.id))
      .limit(limit + 1);

    let filtered = rows;
    if (tech) {
      const lower = tech.toLowerCase();
      filtered = rows.filter((r) => (r.techStack || []).some((t) => t.toLowerCase().includes(lower)));
    }

    const hasMore = filtered.length > limit;
    const items = filtered.slice(0, limit);
    const nextCursor = hasMore && items.length > 0 ? items[items.length - 1].id : null;

    // Attach liked / bookmarked state for signed-in user
    let likedSet = new Set<number>();
    let bookmarkedSet = new Set<number>();
    if (req.profile && items.length > 0) {
      const postIds = items.map((i) => i.id);
      const lRows = await db
        .select({ postId: postLikes.postId })
        .from(postLikes)
        .where(and(eq(postLikes.userId, req.profile.id), inArray(postLikes.postId, postIds)));
      likedSet = new Set(lRows.map((l) => l.postId));

      const bRows = await db
        .select({ postId: bookmarks.postId })
        .from(bookmarks)
        .where(and(eq(bookmarks.userId, req.profile.id), inArray(bookmarks.postId, postIds)));
      bookmarkedSet = new Set(bRows.map((b) => b.postId).filter((v): v is number => v !== null));
    }

    res.json({
      posts: items.map((item) => ({
        ...item,
        likedByMe: likedSet.has(item.id),
        bookmarkedByMe: bookmarkedSet.has(item.id),
      })),
      nextCursor,
    });
  } catch (err) {
    console.error('GET /posts error:', err);
    res.status(500).json({ error: 'Unable to load community feed.' });
  }
});

communityRouter.get('/posts/:id', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) {
      res.status(400).json({ error: 'Invalid post ID.' });
      return;
    }
    const rows = await db
      .select({
        id: posts.id,
        type: posts.type,
        title: posts.title,
        content: posts.content,
        codeSnippet: posts.codeSnippet,
        codeLanguage: posts.codeLanguage,
        imageUrl: posts.imageUrl,
        githubUrl: posts.githubUrl,
        demoUrl: posts.demoUrl,
        techStack: posts.techStack,
        likesCount: posts.likesCount,
        commentsCount: posts.commentsCount,
        sharesCount: posts.sharesCount,
        viewsCount: posts.viewsCount,
        isTrending: posts.isTrending,
        createdAt: posts.createdAt,
        author: authorSelect,
      })
      .from(posts)
      .innerJoin(profiles, eq(posts.authorId, profiles.id))
      .where(and(eq(posts.id, id), eq(posts.isRemoved, false)))
      .limit(1);

    if (!rows[0]) {
      res.status(404).json({ error: 'Post not found.' });
      return;
    }
    db.update(posts).set({ viewsCount: sql`${posts.viewsCount} + 1` }).where(eq(posts.id, id)).catch(() => {});
    res.json({ post: rows[0] });
  } catch (err) {
    console.error('GET /posts/:id error:', err);
    res.status(500).json({ error: 'Unable to load post.' });
  }
});

const createPostSchema = z.object({
  type: z.enum(['post', 'project', 'achievement', 'snippet']).default('post'),
  title: z.string().min(3).max(180),
  content: z.string().min(10).max(10000),
  codeSnippet: z.string().max(15000).optional().nullable(),
  codeLanguage: z.string().max(40).optional().nullable(),
  imageUrl: z.string().max(500).optional().nullable(),
  githubUrl: z.string().max(400).optional().nullable(),
  demoUrl: z.string().max(400).optional().nullable(),
  techStack: z.array(z.string().max(30)).max(10).default([]),
});

communityRouter.post('/posts', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = createPostSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid post fields.' });
      return;
    }
    const data = parsed.data;
    const [created] = await db
      .insert(posts)
      .values({
        authorId: req.profile!.id,
        type: data.type,
        title: data.title,
        content: data.content,
        codeSnippet: data.codeSnippet || null,
        codeLanguage: data.codeLanguage || null,
        imageUrl: safeUrl(data.imageUrl),
        githubUrl: safeUrl(data.githubUrl),
        demoUrl: safeUrl(data.demoUrl),
        techStack: data.techStack,
      })
      .returning();

    // Extract hashtags from content & techStack
    const foundTags = new Set<string>(
      [
        ...data.techStack.map((t) => t.toLowerCase().replace(/[^a-z0-9]/g, '')),
        ...(data.content.match(/#([a-zA-Z0-9_]+)/g) || []).map((t) => t.slice(1).toLowerCase()),
      ].filter((t) => t.length >= 2 && t.length <= 30),
    );
    for (const tag of foundTags) {
      const [h] = await db
        .insert(hashtags)
        .values({ tag, usageCount: 1 })
        .onConflictDoUpdate({
          target: hashtags.tag,
          set: { usageCount: sql`${hashtags.usageCount} + 1` },
        })
        .returning();
      if (h) {
        await db.insert(postHashtags).values({ postId: created.id, hashtagId: h.id }).onConflictDoNothing();
      }
    }

    // Achievement badges
    await db
      .insert(userAchievements)
      .values({
        userId: req.profile!.id,
        badgeKey: 'first_post',
        title: 'First Post',
        description: 'Published your first technical post on TECHNOVA.',
      })
      .onConflictDoNothing();

    if (data.type === 'project') {
      await db
        .insert(userAchievements)
        .values({
          userId: req.profile!.id,
          badgeKey: 'project_creator',
          title: 'Project Creator',
          description: 'Showcased a technical project to the community.',
        })
        .onConflictDoNothing();
    }

    res.status(201).json({
      post: {
        ...created,
        author: {
          id: req.profile!.id,
          username: req.profile!.username,
          fullName: req.profile!.fullName,
          avatarUrl: req.profile!.avatarUrl,
          role: req.profile!.role,
          membershipTier: req.profile!.membershipTier,
          reputation: req.profile!.reputation,
        },
        likedByMe: false,
        bookmarkedByMe: false,
      },
    });
  } catch (err) {
    console.error('POST /posts error:', err);
    res.status(500).json({ error: 'Unable to publish post.' });
  }
});

communityRouter.patch('/posts/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const [existing] = await db.select().from(posts).where(eq(posts.id, id)).limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Post not found.' });
      return;
    }
    const isOwner = existing.authorId === req.profile!.id;
    const isPrivileged = req.profile!.role === 'admin' || req.profile!.role === 'moderator' || req.profile!.reputation >= 100;
    if (!isOwner && !isPrivileged) {
      res.status(403).json({ error: 'You do not have permission to edit this post (100+ rep required for community edits).' });
      return;
    }

    const title = typeof req.body.title === 'string' && req.body.title.trim().length >= 3 ? req.body.title.trim() : existing.title;
    const content = typeof req.body.content === 'string' && req.body.content.trim().length >= 10 ? req.body.content.trim() : existing.content;
    const [updated] = await db
      .update(posts)
      .set({ title, content, updatedAt: new Date() })
      .where(eq(posts.id, id))
      .returning();
    res.json({ post: updated });
  } catch (err) {
    console.error('PATCH /posts/:id error:', err);
    res.status(500).json({ error: 'Unable to update post.' });
  }
});

communityRouter.delete('/posts/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const [existing] = await db.select().from(posts).where(eq(posts.id, id)).limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Post not found.' });
      return;
    }
    if (existing.authorId !== req.profile!.id && req.profile!.role !== 'admin') {
      res.status(403).json({ error: 'You can only delete your own posts.' });
      return;
    }
    await db.update(posts).set({ isRemoved: true, updatedAt: new Date() }).where(eq(posts.id, id));
    res.json({ ok: true });
  } catch (err) {
    console.error('DELETE /posts/:id error:', err);
    res.status(500).json({ error: 'Unable to delete post.' });
  }
});

communityRouter.post('/posts/:id/like', requireAuth, async (req: AuthRequest, res) => {
  try {
    const postId = Number(req.params.id);
    const [post] = await db.select().from(posts).where(eq(posts.id, postId)).limit(1);
    if (!post || post.isRemoved) {
      res.status(404).json({ error: 'Post not found.' });
      return;
    }
    const existing = await db
      .select()
      .from(postLikes)
      .where(and(eq(postLikes.postId, postId), eq(postLikes.userId, req.profile!.id)))
      .limit(1);

    if (existing[0]) {
      await db.delete(postLikes).where(eq(postLikes.id, existing[0].id));
      const [updated] = await db
        .update(posts)
        .set({ likesCount: sql`GREATEST(0, ${posts.likesCount} - 1)` })
        .where(eq(posts.id, postId))
        .returning({ likesCount: posts.likesCount });
      res.json({ liked: false, likesCount: updated.likesCount });
    } else {
      await db.insert(postLikes).values({ postId, userId: req.profile!.id }).onConflictDoNothing();
      const [updated] = await db
        .update(posts)
        .set({ likesCount: sql`${posts.likesCount} + 1` })
        .where(eq(posts.id, postId))
        .returning({ likesCount: posts.likesCount });

      if (post.authorId !== req.profile!.id) {
        const [notif] = await db
          .insert(notifications)
          .values({
            userId: post.authorId,
            actorId: req.profile!.id,
            type: 'like',
            title: 'New like on your post',
            message: `${req.profile!.fullName} liked "${post.title.slice(0, 60)}".`,
            link: `/feed`,
          })
          .returning();
        if (notif) emitToUser(post.authorId, 'notification:new', notif);
      }
      res.json({ liked: true, likesCount: updated.likesCount });
    }
  } catch (err) {
    console.error('POST /posts/:id/like error:', err);
    res.status(500).json({ error: 'Unable to update like.' });
  }
});

communityRouter.post('/posts/:id/share', requireAuth, async (req: AuthRequest, res) => {
  try {
    const postId = Number(req.params.id);
    const [updated] = await db
      .update(posts)
      .set({ sharesCount: sql`${posts.sharesCount} + 1` })
      .where(eq(posts.id, postId))
      .returning({ sharesCount: posts.sharesCount });
    res.json({ sharesCount: updated?.sharesCount ?? 0 });
  } catch (err) {
    console.error('POST /posts/:id/share error:', err);
    res.status(500).json({ error: 'Unable to record share.' });
  }
});

communityRouter.post('/posts/:id/bookmark', requireAuth, async (req: AuthRequest, res) => {
  try {
    const postId = Number(req.params.id);
    const existing = await db
      .select()
      .from(bookmarks)
      .where(and(eq(bookmarks.userId, req.profile!.id), eq(bookmarks.postId, postId)))
      .limit(1);
    if (existing[0]) {
      await db.delete(bookmarks).where(eq(bookmarks.id, existing[0].id));
      res.json({ bookmarked: false });
    } else {
      await db.insert(bookmarks).values({ userId: req.profile!.id, postId });
      res.json({ bookmarked: true });
    }
  } catch (err) {
    console.error('POST /posts/:id/bookmark error:', err);
    res.status(500).json({ error: 'Unable to update bookmark.' });
  }
});

communityRouter.get('/bookmarks', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select({
        bookmarkId: bookmarks.id,
        createdAt: bookmarks.createdAt,
        post: {
          id: posts.id,
          type: posts.type,
          title: posts.title,
          content: posts.content,
          techStack: posts.techStack,
          likesCount: posts.likesCount,
          commentsCount: posts.commentsCount,
          imageUrl: posts.imageUrl,
          authorId: posts.authorId,
        },
        author: authorSelect,
      })
      .from(bookmarks)
      .innerJoin(posts, eq(bookmarks.postId, posts.id))
      .innerJoin(profiles, eq(posts.authorId, profiles.id))
      .where(and(eq(bookmarks.userId, req.profile!.id), eq(posts.isRemoved, false)))
      .orderBy(desc(bookmarks.createdAt));

    res.json({ bookmarks: rows });
  } catch (err) {
    console.error('GET /bookmarks error:', err);
    res.status(500).json({ error: 'Unable to load bookmarks.' });
  }
});

// Comments
communityRouter.get('/posts/:id/comments', async (req, res) => {
  try {
    const postId = Number(req.params.id);
    const rows = await db
      .select({
        id: comments.id,
        postId: comments.postId,
        parentId: comments.parentId,
        content: comments.content,
        likesCount: comments.likesCount,
        createdAt: comments.createdAt,
        author: authorSelect,
      })
      .from(comments)
      .innerJoin(profiles, eq(comments.authorId, profiles.id))
      .where(and(eq(comments.postId, postId), eq(comments.isRemoved, false)))
      .orderBy(comments.createdAt);

    res.json({ comments: rows });
  } catch (err) {
    console.error('GET /comments error:', err);
    res.status(500).json({ error: 'Unable to load comments.' });
  }
});

communityRouter.post('/posts/:id/comments', requireAuth, async (req: AuthRequest, res) => {
  try {
    const postId = Number(req.params.id);
    const content = String(req.body?.content || '').trim();
    const parentId = req.body?.parentId ? Number(req.body.parentId) : null;
    if (content.length < 2 || content.length > 2000) {
      res.status(400).json({ error: 'Comment must be between 2 and 2000 characters.' });
      return;
    }

    const [post] = await db.select().from(posts).where(eq(posts.id, postId)).limit(1);
    if (!post || post.isRemoved) {
      res.status(404).json({ error: 'Post not found.' });
      return;
    }

    const [created] = await db
      .insert(comments)
      .values({ postId, authorId: req.profile!.id, parentId, content })
      .returning();

    await db
      .update(posts)
      .set({ commentsCount: sql`${posts.commentsCount} + 1` })
      .where(eq(posts.id, postId));

    if (post.authorId !== req.profile!.id) {
      const [notif] = await db
        .insert(notifications)
        .values({
          userId: post.authorId,
          actorId: req.profile!.id,
          type: parentId ? 'reply' : 'comment',
          title: parentId ? 'New reply on your post' : 'New comment on your post',
          message: `${req.profile!.fullName} commented: "${content.slice(0, 70)}"`,
          link: `/feed`,
        })
        .returning();
      if (notif) emitToUser(post.authorId, 'notification:new', notif);
    }

    res.status(201).json({
      comment: {
        ...created,
        author: {
          id: req.profile!.id,
          username: req.profile!.username,
          fullName: req.profile!.fullName,
          avatarUrl: req.profile!.avatarUrl,
          role: req.profile!.role,
          membershipTier: req.profile!.membershipTier,
          reputation: req.profile!.reputation,
        },
      },
    });
  } catch (err) {
    console.error('POST /comments error:', err);
    res.status(500).json({ error: 'Unable to post comment.' });
  }
});

communityRouter.post('/comments/:id/like', requireAuth, async (req: AuthRequest, res) => {
  try {
    const commentId = Number(req.params.id);
    const existing = await db
      .select()
      .from(commentLikes)
      .where(and(eq(commentLikes.commentId, commentId), eq(commentLikes.userId, req.profile!.id)))
      .limit(1);
    if (existing[0]) {
      await db.delete(commentLikes).where(eq(commentLikes.id, existing[0].id));
      const [updated] = await db
        .update(comments)
        .set({ likesCount: sql`GREATEST(0, ${comments.likesCount} - 1)` })
        .where(eq(comments.id, commentId))
        .returning({ likesCount: comments.likesCount });
      res.json({ liked: false, likesCount: updated?.likesCount ?? 0 });
    } else {
      await db.insert(commentLikes).values({ commentId, userId: req.profile!.id }).onConflictDoNothing();
      const [updated] = await db
        .update(comments)
        .set({ likesCount: sql`${comments.likesCount} + 1` })
        .where(eq(comments.id, commentId))
        .returning({ likesCount: comments.likesCount });
      res.json({ liked: true, likesCount: updated?.likesCount ?? 0 });
    }
  } catch (err) {
    console.error('POST /comments/:id/like error:', err);
    res.status(500).json({ error: 'Unable to like comment.' });
  }
});

// Questions & Answers
communityRouter.get('/questions', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const q = String(req.query.q || '').trim();
    const tag = String(req.query.tag || '').trim().toLowerCase();
    const sort = String(req.query.sort || 'recent');

    const conditions = [eq(questions.isRemoved, false)];
    if (q) {
      conditions.push(or(ilike(questions.title, `%${q}%`), ilike(questions.body, `%${q}%`))!);
    }

    const orderBy =
      sort === 'votes'
        ? desc(questions.votesCount)
        : sort === 'unanswered'
          ? desc(sql`CASE WHEN ${questions.answersCount} = 0 THEN 1 ELSE 0 END`)
          : desc(questions.createdAt);

    const rows = await db
      .select({
        id: questions.id,
        title: questions.title,
        body: questions.body,
        codeSnippet: questions.codeSnippet,
        codeLanguage: questions.codeLanguage,
        tags: questions.tags,
        votesCount: questions.votesCount,
        answersCount: questions.answersCount,
        viewsCount: questions.viewsCount,
        isClosed: questions.isClosed,
        acceptedAnswerId: questions.acceptedAnswerId,
        createdAt: questions.createdAt,
        author: authorSelect,
      })
      .from(questions)
      .innerJoin(profiles, eq(questions.authorId, profiles.id))
      .where(and(...conditions))
      .orderBy(orderBy, desc(questions.id))
      .limit(50);

    const filtered = tag ? rows.filter((r) => (r.tags || []).some((t) => t.toLowerCase().includes(tag))) : rows;
    res.json({ questions: filtered });
  } catch (err) {
    console.error('GET /questions error:', err);
    res.status(500).json({ error: 'Unable to load questions.' });
  }
});

communityRouter.get('/questions/:id', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const [qRow] = await db
      .select({
        id: questions.id,
        title: questions.title,
        body: questions.body,
        codeSnippet: questions.codeSnippet,
        codeLanguage: questions.codeLanguage,
        tags: questions.tags,
        votesCount: questions.votesCount,
        answersCount: questions.answersCount,
        viewsCount: questions.viewsCount,
        isClosed: questions.isClosed,
        closedReason: questions.closedReason,
        acceptedAnswerId: questions.acceptedAnswerId,
        createdAt: questions.createdAt,
        author: authorSelect,
      })
      .from(questions)
      .innerJoin(profiles, eq(questions.authorId, profiles.id))
      .where(and(eq(questions.id, id), eq(questions.isRemoved, false)))
      .limit(1);

    if (!qRow) {
      res.status(404).json({ error: 'Question not found.' });
      return;
    }

    db.update(questions).set({ viewsCount: sql`${questions.viewsCount} + 1` }).where(eq(questions.id, id)).catch(() => {});

    const answerRows = await db
      .select({
        id: answers.id,
        questionId: answers.questionId,
        body: answers.body,
        codeSnippet: answers.codeSnippet,
        codeLanguage: answers.codeLanguage,
        votesCount: answers.votesCount,
        isAccepted: answers.isAccepted,
        createdAt: answers.createdAt,
        author: authorSelect,
      })
      .from(answers)
      .innerJoin(profiles, eq(answers.authorId, profiles.id))
      .where(and(eq(answers.questionId, id), eq(answers.isRemoved, false)))
      .orderBy(desc(answers.isAccepted), desc(answers.votesCount), answers.createdAt);

    let myQuestionVote = 0;
    const myAnswerVotes: Record<number, number> = {};
    if (req.profile) {
      const vRows = await db
        .select()
        .from(votes)
        .where(eq(votes.userId, req.profile.id));
      for (const v of vRows) {
        if (v.targetType === 'question' && v.targetId === id) myQuestionVote = v.value;
        if (v.targetType === 'answer') myAnswerVotes[v.targetId] = v.value;
      }
    }

    res.json({
      question: { ...qRow, myVote: myQuestionVote },
      answers: answerRows.map((a) => ({ ...a, myVote: myAnswerVotes[a.id] ?? 0 })),
    });
  } catch (err) {
    console.error('GET /questions/:id error:', err);
    res.status(500).json({ error: 'Unable to load question.' });
  }
});

communityRouter.post('/questions', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.profile!;
    const dailyLimit = getDailyQuestionLimit(user.membershipTier);
    if (dailyLimit !== Infinity) {
      const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const [todayCount] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(questions)
        .where(and(eq(questions.authorId, user.id), gte(questions.createdAt, since)));

      if ((todayCount?.count ?? 0) >= dailyLimit) {
        res.status(429).json({
          error: `Your ${user.membershipTier.toUpperCase()} plan allows ${dailyLimit} question${dailyLimit === 1 ? '' : 's'} per day. Upgrade for more daily questions.`,
        });
        return;
      }
    }

    const title = String(req.body?.title || '').trim();
    const body = String(req.body?.body || '').trim();
    const tags = Array.isArray(req.body?.tags) ? req.body.tags.slice(0, 6).map((t: unknown) => String(t).toLowerCase().trim()).filter(Boolean) : [];
    const codeSnippet = req.body?.codeSnippet ? String(req.body.codeSnippet) : null;
    const codeLanguage = req.body?.codeLanguage ? String(req.body.codeLanguage) : null;

    if (title.length < 8 || body.length < 15) {
      res.status(400).json({ error: 'Provide a clear title (min 8 chars) and description (min 15 chars).' });
      return;
    }

    const [created] = await db
      .insert(questions)
      .values({ authorId: user.id, title, body, tags, codeSnippet, codeLanguage })
      .returning();

    res.status(201).json({ question: created });
  } catch (err) {
    console.error('POST /questions error:', err);
    res.status(500).json({ error: 'Unable to publish question.' });
  }
});

communityRouter.post('/questions/:id/answers', requireAuth, async (req: AuthRequest, res) => {
  try {
    const questionId = Number(req.params.id);
    const body = String(req.body?.body || '').trim();
    const codeSnippet = req.body?.codeSnippet ? String(req.body.codeSnippet) : null;
    const codeLanguage = req.body?.codeLanguage ? String(req.body.codeLanguage) : null;

    if (body.length < 10) {
      res.status(400).json({ error: 'Answer must be at least 10 characters.' });
      return;
    }

    const [q] = await db.select().from(questions).where(eq(questions.id, questionId)).limit(1);
    if (!q || q.isRemoved) {
      res.status(404).json({ error: 'Question not found.' });
      return;
    }
    if (q.isClosed) {
      res.status(400).json({ error: 'This question is closed to new answers.' });
      return;
    }

    const [created] = await db
      .insert(answers)
      .values({ questionId, authorId: req.profile!.id, body, codeSnippet, codeLanguage })
      .returning();

    await db
      .update(questions)
      .set({ answersCount: sql`${questions.answersCount} + 1` })
      .where(eq(questions.id, questionId));

    // +5 reputation for posting an answer
    await awardReputation({
      userId: req.profile!.id,
      amount: 5,
      reason: `Posted an answer to "${q.title.slice(0, 50)}"`,
      actionType: 'post_answer',
      referenceType: 'answer',
      referenceId: created.id,
      dedupKey: `post_answer_${created.id}`,
    });

    if (q.authorId !== req.profile!.id) {
      const [notif] = await db
        .insert(notifications)
        .values({
          userId: q.authorId,
          actorId: req.profile!.id,
          type: 'comment',
          title: 'New answer to your question',
          message: `${req.profile!.fullName} answered "${q.title.slice(0, 60)}".`,
          link: `/questions/${q.id}`,
        })
        .returning();
      if (notif) emitToUser(q.authorId, 'notification:new', notif);
    }

    res.status(201).json({ answer: created, reputationAwarded: 5 });
  } catch (err) {
    console.error('POST /answers error:', err);
    res.status(500).json({ error: 'Unable to submit answer.' });
  }
});

communityRouter.delete('/answers/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const [ans] = await db.select().from(answers).where(eq(answers.id, id)).limit(1);
    if (!ans || ans.isRemoved) {
      res.status(404).json({ error: 'Answer not found.' });
      return;
    }
    if (ans.authorId !== req.profile!.id && req.profile!.role !== 'admin') {
      res.status(403).json({ error: 'You can only delete your own answers.' });
      return;
    }

    await db.update(answers).set({ isRemoved: true, updatedAt: new Date() }).where(eq(answers.id, id));
    await db
      .update(questions)
      .set({ answersCount: sql`GREATEST(0, ${questions.answersCount} - 1)` })
      .where(eq(questions.id, ans.questionId));

    // -5 reputation when user deletes their answer
    await awardReputation({
      userId: ans.authorId,
      amount: -5,
      reason: 'Deleted own technical answer',
      actionType: 'delete_answer',
      referenceType: 'answer',
      referenceId: ans.id,
      dedupKey: `delete_answer_${ans.id}`,
    });

    res.json({ ok: true, reputationDelta: -5 });
  } catch (err) {
    console.error('DELETE /answers/:id error:', err);
    res.status(500).json({ error: 'Unable to delete answer.' });
  }
});

communityRouter.post('/answers/:id/accept', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const [ans] = await db.select().from(answers).where(eq(answers.id, id)).limit(1);
    if (!ans || ans.isRemoved) {
      res.status(404).json({ error: 'Answer not found.' });
      return;
    }
    const [q] = await db.select().from(questions).where(eq(questions.id, ans.questionId)).limit(1);
    if (!q || (q.authorId !== req.profile!.id && req.profile!.role !== 'admin')) {
      res.status(403).json({ error: 'Only the question author can accept an answer.' });
      return;
    }

    await db.update(answers).set({ isAccepted: false }).where(eq(answers.questionId, q.id));
    await db.update(answers).set({ isAccepted: true }).where(eq(answers.id, id));
    await db.update(questions).set({ acceptedAnswerId: id }).where(eq(questions.id, q.id));

    const awarded = await awardReputation({
      userId: ans.authorId,
      amount: 10,
      reason: `Answer accepted for "${q.title.slice(0, 50)}"`,
      actionType: 'accepted_answer',
      referenceType: 'answer',
      referenceId: ans.id,
      dedupKey: `accepted_answer_${ans.id}`,
    });

    if (awarded) {
      await db
        .insert(userAchievements)
        .values({
          userId: ans.authorId,
          badgeKey: 'first_accepted',
          title: 'First Accepted Answer',
          description: 'Helped a developer with an accepted solution.',
        })
        .onConflictDoNothing();

      const [notif] = await db
        .insert(notifications)
        .values({
          userId: ans.authorId,
          actorId: req.profile!.id,
          type: 'accepted_answer',
          title: 'Your answer was accepted (+10 rep)',
          message: `${req.profile!.fullName} accepted your answer on "${q.title.slice(0, 60)}".`,
          link: `/questions/${q.id}`,
        })
        .returning();
      if (notif) emitToUser(ans.authorId, 'notification:new', notif);
    }

    res.json({ ok: true, acceptedAnswerId: id, awarded });
  } catch (err) {
    console.error('POST /answers/:id/accept error:', err);
    res.status(500).json({ error: 'Unable to accept answer.' });
  }
});

// Voting with automatic reputation rewards/deductions
communityRouter.post('/votes', requireAuth, async (req: AuthRequest, res) => {
  try {
    const targetType = req.body?.targetType === 'answer' ? 'answer' : 'question';
    const targetId = Number(req.body?.targetId);
    const value = req.body?.value === -1 ? -1 : 1;

    const existing = await db
      .select()
      .from(votes)
      .where(
        and(
          eq(votes.userId, req.profile!.id),
          eq(votes.targetType, targetType),
          eq(votes.targetId, targetId),
        ),
      )
      .limit(1);

    if (existing[0]?.value === value) {
      res.json({ ok: true, unchanged: true });
      return;
    }

    const delta = existing[0] ? value - existing[0].value : value;

    if (existing[0]) {
      await db.update(votes).set({ value }).where(eq(votes.id, existing[0].id));
    } else {
      await db.insert(votes).values({ userId: req.profile!.id, targetType, targetId, value });
    }

    if (targetType === 'question') {
      const [updated] = await db
        .update(questions)
        .set({ votesCount: sql`${questions.votesCount} + ${delta}` })
        .where(eq(questions.id, targetId))
        .returning();

      if (updated) {
        if (value === -1 && updated.authorId !== req.profile!.id) {
          await awardReputation({
            userId: updated.authorId,
            amount: -2,
            reason: 'Question received a downvote',
            actionType: 'downvote',
            referenceType: 'question',
            referenceId: targetId,
            dedupKey: `q_down_${targetId}_${req.profile!.id}`,
          });
        }
        if (updated.votesCount >= 10 && !updated.upvoteBonusAwarded) {
          await db.update(questions).set({ upvoteBonusAwarded: true }).where(eq(questions.id, targetId));
          await awardReputation({
            userId: updated.authorId,
            amount: 2,
            reason: 'Question reached 10 upvotes (+2 bonus)',
            actionType: 'question_10_upvotes',
            referenceType: 'question',
            referenceId: targetId,
            dedupKey: `q_10up_${targetId}`,
          });
        }
      }
      res.json({ ok: true, votesCount: updated?.votesCount ?? 0, myVote: value });
    } else {
      const [updated] = await db
        .update(answers)
        .set({ votesCount: sql`${answers.votesCount} + ${delta}` })
        .where(eq(answers.id, targetId))
        .returning();

      if (updated) {
        if (value === -1 && updated.authorId !== req.profile!.id) {
          await awardReputation({
            userId: updated.authorId,
            amount: -2,
            reason: 'Answer received a downvote',
            actionType: 'downvote',
            referenceType: 'answer',
            referenceId: targetId,
            dedupKey: `a_down_${targetId}_${req.profile!.id}`,
          });
        }
        if (updated.votesCount >= 5 && !updated.upvoteBonusAwarded) {
          await db.update(answers).set({ upvoteBonusAwarded: true }).where(eq(answers.id, targetId));
          await awardReputation({
            userId: updated.authorId,
            amount: 5,
            reason: 'Answer reached 5 upvotes (+5 bonus)',
            actionType: 'answer_5_upvotes',
            referenceType: 'answer',
            referenceId: targetId,
            dedupKey: `a_5up_${targetId}`,
          });
        }
      }
      res.json({ ok: true, votesCount: updated?.votesCount ?? 0, myVote: value });
    }
  } catch (err) {
    console.error('POST /votes error:', err);
    res.status(500).json({ error: 'Unable to record vote.' });
  }
});

communityRouter.post('/questions/:id/close-vote', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (req.profile!.reputation < 250 && req.profile!.role !== 'admin' && req.profile!.role !== 'moderator') {
      res.status(403).json({ error: '250 reputation is required to vote to close questions.' });
      return;
    }
    const questionId = Number(req.params.id);
    const reason = String(req.body?.reason || 'Duplicate or off-topic').slice(0, 200);
    await db
      .insert(closeVotes)
      .values({ questionId, userId: req.profile!.id, reason })
      .onConflictDoNothing();

    const [{ count }] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(closeVotes)
      .where(eq(closeVotes.questionId, questionId));

    if (count >= 3 || req.profile!.role === 'admin') {
      await db
        .update(questions)
        .set({ isClosed: true, closedReason: reason })
        .where(eq(questions.id, questionId));
    }
    res.json({ ok: true, closeVotesCount: count, closed: count >= 3 || req.profile!.role === 'admin' });
  } catch (err) {
    console.error('close-vote error:', err);
    res.status(500).json({ error: 'Unable to record close vote.' });
  }
});

// Profiles & Follow
communityRouter.get('/profiles/:username', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const username = String(req.params.username).toLowerCase();
    const [p] = await db.select().from(profiles).where(eq(profiles.username, username)).limit(1);
    if (!p) {
      res.status(404).json({ error: 'Developer profile not found.' });
      return;
    }

    const userPosts = await db
      .select()
      .from(posts)
      .where(and(eq(posts.authorId, p.id), eq(posts.isRemoved, false)))
      .orderBy(desc(posts.createdAt))
      .limit(20);

    const achievements = await db
      .select()
      .from(userAchievements)
      .where(eq(userAchievements.userId, p.id))
      .orderBy(desc(userAchievements.awardedAt));

    const repHistory = await db
      .select()
      .from(reputationTransactions)
      .where(eq(reputationTransactions.userId, p.id))
      .orderBy(desc(reputationTransactions.createdAt))
      .limit(25);

    const [followersCount] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(follows)
      .where(eq(follows.followingId, p.id));

    const [followingCount] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(follows)
      .where(eq(follows.followerId, p.id));

    let isFollowing = false;
    if (req.profile) {
      const f = await db
        .select()
        .from(follows)
        .where(and(eq(follows.followerId, req.profile.id), eq(follows.followingId, p.id)))
        .limit(1);
      isFollowing = f.length > 0;
    }

    const { passwordHash: _, ...safe } = p;
    res.json({
      profile: safe,
      posts: userPosts,
      achievements,
      reputationHistory: repHistory,
      followersCount: followersCount?.count ?? 0,
      followingCount: followingCount?.count ?? 0,
      isFollowing,
    });
  } catch (err) {
    console.error('GET /profiles/:username error:', err);
    res.status(500).json({ error: 'Unable to load profile.' });
  }
});

communityRouter.patch('/profiles/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.profile!;
    const fullName = typeof req.body.fullName === 'string' && req.body.fullName.trim().length >= 2 ? req.body.fullName.trim().slice(0, 80) : user.fullName;
    const bio = typeof req.body.bio === 'string' ? req.body.bio.trim().slice(0, 500) : user.bio;
    const location = typeof req.body.location === 'string' ? req.body.location.trim().slice(0, 80) : user.location;
    const githubUrl = safeUrl(req.body.githubUrl) ?? user.githubUrl;
    const linkedinUrl = safeUrl(req.body.linkedinUrl) ?? user.linkedinUrl;
    const websiteUrl = safeUrl(req.body.websiteUrl) ?? user.websiteUrl;
    const phone = typeof req.body.phone === 'string' ? req.body.phone.trim().slice(0, 20) : user.phone;
    const skills = Array.isArray(req.body.skills) ? req.body.skills.slice(0, 15).map((s: unknown) => String(s).trim()).filter(Boolean) : user.skills;
    const theme = req.body.theme === 'light' || req.body.theme === 'dark' ? req.body.theme : user.theme;

    const [updated] = await db
      .update(profiles)
      .set({ fullName, bio, location, githubUrl, linkedinUrl, websiteUrl, phone, skills, theme, updatedAt: new Date() })
      .where(eq(profiles.id, user.id))
      .returning();

    // One-time +10 bonus for completing mandatory profile details
    let bonusAwarded = false;
    if (!updated.profileCompletedBonus && bio && location && skills.length > 0 && (githubUrl || linkedinUrl)) {
      const ok = await awardReputation({
        userId: user.id,
        amount: 10,
        reason: 'Completed mandatory developer profile details',
        actionType: 'profile_bonus',
        dedupKey: `profile_bonus_${user.id}`,
      });
      if (ok) {
        bonusAwarded = true;
        await db.update(profiles).set({ profileCompletedBonus: true }).where(eq(profiles.id, user.id));
      }
    }

    const { passwordHash: _, ...safe } = updated;
    res.json({ profile: safe, bonusAwarded });
  } catch (err) {
    console.error('PATCH /profiles/me error:', err);
    res.status(500).json({ error: 'Unable to update profile.' });
  }
});

communityRouter.post('/profiles/:id/follow', requireAuth, async (req: AuthRequest, res) => {
  try {
    const targetId = Number(req.params.id);
    if (targetId === req.profile!.id) {
      res.status(400).json({ error: 'You cannot follow yourself.' });
      return;
    }
    const existing = await db
      .select()
      .from(follows)
      .where(and(eq(follows.followerId, req.profile!.id), eq(follows.followingId, targetId)))
      .limit(1);

    if (existing[0]) {
      await db.delete(follows).where(eq(follows.id, existing[0].id));
      res.json({ following: false });
    } else {
      await db.insert(follows).values({ followerId: req.profile!.id, followingId: targetId }).onConflictDoNothing();
      const [notif] = await db
        .insert(notifications)
        .values({
          userId: targetId,
          actorId: req.profile!.id,
          type: 'follow',
          title: 'New follower',
          message: `${req.profile!.fullName} started following you.`,
          link: `/profile/${req.profile!.username}`,
        })
        .returning();
      if (notif) emitToUser(targetId, 'notification:new', notif);
      res.json({ following: true });
    }
  } catch (err) {
    console.error('POST /follow error:', err);
    res.status(500).json({ error: 'Unable to update follow status.' });
  }
});

// Leaderboard
communityRouter.get('/leaderboard', async (req, res) => {
  try {
    const period = String(req.query.period || 'all');
    const leaders = await db
      .select({
        id: profiles.id,
        username: profiles.username,
        fullName: profiles.fullName,
        avatarUrl: profiles.avatarUrl,
        membershipTier: profiles.membershipTier,
        reputation: profiles.reputation,
        streakDays: profiles.streakDays,
        location: profiles.location,
        skills: profiles.skills,
        role: profiles.role,
      })
      .from(profiles)
      .where(eq(profiles.isSuspended, false))
      .orderBy(desc(profiles.reputation), desc(profiles.streakDays))
      .limit(25);

    const topProjects = await db
      .select({
        id: posts.id,
        title: posts.title,
        likesCount: posts.likesCount,
        techStack: posts.techStack,
        author: authorSelect,
      })
      .from(posts)
      .innerJoin(profiles, eq(posts.authorId, profiles.id))
      .where(and(eq(posts.type, 'project'), eq(posts.isRemoved, false)))
      .orderBy(desc(posts.likesCount))
      .limit(5);

    res.json({ period, leaders, topProjects });
  } catch (err) {
    console.error('GET /leaderboard error:', err);
    res.status(500).json({ error: 'Unable to load leaderboard.' });
  }
});

// Reports
communityRouter.post('/reports', requireAuth, async (req: AuthRequest, res) => {
  try {
    const targetType = String(req.body?.targetType || 'post');
    const targetId = Number(req.body?.targetId);
    const reason = String(req.body?.reason || '').trim();
    const details = String(req.body?.details || '').trim();

    if (!reason || !Number.isFinite(targetId)) {
      res.status(400).json({ error: 'Provide a valid target and reason.' });
      return;
    }

    const [report] = await db
      .insert(reports)
      .values({
        reporterId: req.profile!.id,
        targetType,
        targetId,
        reason: reason.slice(0, 120),
        details: details.slice(0, 1000),
      })
      .returning();

    res.status(201).json({ report });
  } catch (err) {
    console.error('POST /reports error:', err);
    res.status(500).json({ error: 'Unable to submit report.' });
  }
});
