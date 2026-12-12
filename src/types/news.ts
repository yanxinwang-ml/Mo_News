export type NewsCategory =
  | '头条'
  | '科技'
  | '财经'
  | '国际'
  | '科学'
  | '文化';

export type NewsLanguage = 'zh' | 'en';

export type LanguageFilter = 'all' | 'zh' | 'en';

export type ActiveTab = 'frontpage' | 'foryou' | 'offline' | 'manage';

export type ReadingFontSize = 'sm' | 'md' | 'lg';
export type ReadingFontFamily = 'serif' | 'sans';

export interface NewsSourceConfig {
  id: string;
  name: string;
  url: string;
  category: NewsCategory;
  language: NewsLanguage;
  description: string;
  isCustom?: boolean;
  enabled: boolean;
}

export interface Article {
  id: string;
  title: string;
  excerpt: string;
  paragraphs: string[];
  sourceId: string;
  sourceName: string;
  author?: string;
  url: string;
  imageUrl?: string;
  category: NewsCategory;
  language: NewsLanguage;
  publishedAt: string;
  readingMinutes: number;
  origin: 'rss';
  autoTags?: string[];
  manualTags?: string[];
  fullContentFetched?: boolean;
}

export interface OfflineRecord {
  articleId: string;
  article: Article;
  savedAt: string;
  byteSize: number;
}

export interface CustomTag {
  id: string;
  name: string;
  keywords: string[];
  accentColor: string;
  weight: number; // 1 to 5 preference weight for recommendation engine
  createdAt: string;
}

export interface ReadingHistoryItem {
  articleId: string;
  title: string;
  category: NewsCategory;
  sourceName: string;
  language: NewsLanguage;
  tags: string[];
  readAt: string;
  dwellSeconds: number;
}

export interface UserProfile {
  categoryScores: Record<string, number>;
  sourceScores: Record<string, number>;
  keywordScores: Record<string, number>;
  likedArticleIds: string[];
  dismissedArticleIds: string[];
  readArticleIds: string[];
  history: ReadingHistoryItem[];
}

export interface FeedSyncStatus {
  lastSyncedAt: string | null;
  succeededSources: number;
  totalSources: number;
  newArticlesCount: number;
  isSyncing: boolean;
  error: string | null;
}
