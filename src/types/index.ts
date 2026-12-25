export interface UserProfile {
  id: number;
  uid: string;
  username: string;
  email: string;
  phone?: string | null;
  fullName: string;
  bio?: string | null;
  avatarUrl?: string | null;
  githubUrl?: string | null;
  linkedinUrl?: string | null;
  websiteUrl?: string | null;
  location?: string | null;
  skills: string[];
  role: 'guest' | 'free_user' | 'premium_user' | 'moderator' | 'admin';
  membershipTier: 'free' | 'bronze' | 'silver' | 'gold';
  reputation: number;
  streakDays: number;
  profileCompletedBonus: boolean;
  emailVerified: boolean;
  phoneVerified: boolean;
  isSuspended: boolean;
  preferredLanguage: string;
  theme: 'dark' | 'light';
  createdAt: string;
}

export interface AuthorSummary {
  id: number;
  username: string;
  fullName: string;
  avatarUrl?: string | null;
  role: string;
  membershipTier: string;
  reputation: number;
}

export interface PostItem {
  id: number;
  type: 'post' | 'project' | 'achievement' | 'snippet';
  title: string;
  content: string;
  codeSnippet?: string | null;
  codeLanguage?: string | null;
  imageUrl?: string | null;
  githubUrl?: string | null;
  demoUrl?: string | null;
  techStack: string[];
  likesCount: number;
  commentsCount: number;
  sharesCount: number;
  viewsCount: number;
  isTrending: boolean;
  createdAt: string;
  author: AuthorSummary;
  likedByMe?: boolean;
  bookmarkedByMe?: boolean;
}

export interface CommentItem {
  id: number;
  postId: number;
  parentId?: number | null;
  content: string;
  likesCount: number;
  createdAt: string;
  author: AuthorSummary;
}

export interface QuestionItem {
  id: number;
  title: string;
  body: string;
  codeSnippet?: string | null;
  codeLanguage?: string | null;
  tags: string[];
  votesCount: number;
  answersCount: number;
  viewsCount: number;
  isClosed: boolean;
  closedReason?: string | null;
  acceptedAnswerId?: number | null;
  createdAt: string;
  author: AuthorSummary;
  myVote?: number;
}

export interface AnswerItem {
  id: number;
  questionId: number;
  body: string;
  codeSnippet?: string | null;
  codeLanguage?: string | null;
  votesCount: number;
  isAccepted: boolean;
  createdAt: string;
  author: AuthorSummary;
  myVote?: number;
}

export interface NotificationItem {
  id: number;
  type: string;
  title: string;
  message: string;
  link?: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface Privileges {
  canCommentFreely: boolean;
  canEditCommunity: boolean;
  canVoteClose: boolean;
  canReport: boolean;
  canTransferRep: boolean;
}
