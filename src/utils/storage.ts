import { DEFAULT_CUSTOM_TAGS, DEFAULT_NEWS_SOURCES } from '../data/defaultFeeds';
import type {
  Article,
  CustomTag,
  NewsSourceConfig,
  OfflineRecord,
  ReadingFontFamily,
  ReadingFontSize,
  UserProfile,
} from '../types/news';

const DB_NAME = 'mowen_news_db';
const DB_VERSION = 1;
const STORE_FEED_CACHE = 'feed_cache';
const STORE_OFFLINE = 'offline_articles';

const LS_KEYS = {
  theme: 'mowen_theme',
  sources: 'mowen_sources_v1',
  tags: 'mowen_custom_tags_v1',
  manualTags: 'mowen_manual_article_tags_v1',
  profile: 'mowen_user_profile_v1',
  fontSize: 'mowen_font_size',
  fontFamily: 'mowen_font_family',
  refreshMinutes: 'mowen_refresh_minutes',
  recentSearches: 'mowen_recent_searches',
};

let dbPromise: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_FEED_CACHE)) {
        db.createObjectStore(STORE_FEED_CACHE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_OFFLINE)) {
        db.createObjectStore(STORE_OFFLINE, { keyPath: 'articleId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'));
  });
  return dbPromise;
}

async function idbGetAll<T>(storeName: string): Promise<T[]> {
  try {
    const db = await openDatabase();
    return await new Promise<T[]>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const store = tx.objectStore(storeName);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as T[]) || []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

async function idbPut<T>(storeName: string, value: T): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).put(value);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Graceful no-op in restricted browsing contexts
  }
}

async function idbDelete(storeName: string, key: string): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Graceful no-op
  }
}

async function idbClearAndPutAll<T>(storeName: string, items: T[]): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      store.clear();
      for (const item of items) {
        store.put(item);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Graceful no-op
  }
}

// ---------- IndexedDB Public API ----------

export async function loadCachedArticles(): Promise<Article[]> {
  const items = await idbGetAll<Article>(STORE_FEED_CACHE);
  return items.sort(
    (a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()
  );
}

export async function saveCachedArticles(articles: Article[]): Promise<void> {
  await idbClearAndPutAll(STORE_FEED_CACHE, articles.slice(0, 140));
}

export async function loadOfflineRecords(): Promise<OfflineRecord[]> {
  const records = await idbGetAll<OfflineRecord>(STORE_OFFLINE);
  return records.sort(
    (a, b) => new Date(b.savedAt).getTime() - new Date(a.savedAt).getTime()
  );
}

export async function saveOfflineArticle(article: Article): Promise<OfflineRecord> {
  const serialized = JSON.stringify(article);
  const record: OfflineRecord = {
    articleId: article.id,
    article,
    savedAt: new Date().toISOString(),
    byteSize: new Blob([serialized]).size,
  };
  await idbPut(STORE_OFFLINE, record);
  return record;
}

export async function removeOfflineArticle(articleId: string): Promise<void> {
  await idbDelete(STORE_OFFLINE, articleId);
}

export async function clearAllOfflineArticles(): Promise<void> {
  await idbClearAndPutAll(STORE_OFFLINE, []);
}

// ---------- localStorage Preferences API ----------

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadTheme(): 'light' | 'dark' {
  try {
    return localStorage.getItem(LS_KEYS.theme) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function saveTheme(theme: 'light' | 'dark'): void {
  try {
    localStorage.setItem(LS_KEYS.theme, theme);
  } catch {
    // Ignore
  }
}

export function loadSources(): NewsSourceConfig[] {
  const saved = readJson<NewsSourceConfig[] | null>(LS_KEYS.sources, null);
  if (!saved || !Array.isArray(saved) || saved.length === 0) {
    return DEFAULT_NEWS_SOURCES;
  }
  return saved;
}

export function saveSources(sources: NewsSourceConfig[]): void {
  writeJson(LS_KEYS.sources, sources);
}

export function loadCustomTags(): CustomTag[] {
  const saved = readJson<CustomTag[] | null>(LS_KEYS.tags, null);
  if (!saved || !Array.isArray(saved)) {
    return DEFAULT_CUSTOM_TAGS;
  }
  return saved;
}

export function saveCustomTags(tags: CustomTag[]): void {
  writeJson(LS_KEYS.tags, tags);
}

export function loadManualArticleTags(): Record<string, string[]> {
  return readJson<Record<string, string[]>>(LS_KEYS.manualTags, {});
}

export function saveManualArticleTags(map: Record<string, string[]>): void {
  writeJson(LS_KEYS.manualTags, map);
}

export const EMPTY_PROFILE: UserProfile = {
  categoryScores: {},
  sourceScores: {},
  keywordScores: {},
  likedArticleIds: [],
  dismissedArticleIds: [],
  readArticleIds: [],
  history: [],
};

export function loadUserProfile(): UserProfile {
  const saved = readJson<Partial<UserProfile>>(LS_KEYS.profile, {});
  return {
    categoryScores: saved.categoryScores || {},
    sourceScores: saved.sourceScores || {},
    keywordScores: saved.keywordScores || {},
    likedArticleIds: Array.isArray(saved.likedArticleIds) ? saved.likedArticleIds : [],
    dismissedArticleIds: Array.isArray(saved.dismissedArticleIds) ? saved.dismissedArticleIds : [],
    readArticleIds: Array.isArray(saved.readArticleIds) ? saved.readArticleIds : [],
    history: Array.isArray(saved.history) ? saved.history : [],
  };
}

export function saveUserProfile(profile: UserProfile): void {
  writeJson(LS_KEYS.profile, profile);
}

export function loadReadingPreferences(): {
  fontSize: ReadingFontSize;
  fontFamily: ReadingFontFamily;
  refreshMinutes: number;
} {
  const size = (localStorage.getItem(LS_KEYS.fontSize) as ReadingFontSize) || 'md';
  const family = (localStorage.getItem(LS_KEYS.fontFamily) as ReadingFontFamily) || 'serif';
  const refresh = Number(localStorage.getItem(LS_KEYS.refreshMinutes) || 5);
  return {
    fontSize: ['sm', 'md', 'lg'].includes(size) ? size : 'md',
    fontFamily: ['serif', 'sans'].includes(family) ? family : 'serif',
    refreshMinutes: [0, 3, 5, 10, 15].includes(refresh) ? refresh : 5,
  };
}

export function saveReadingPreferences(prefs: {
  fontSize?: ReadingFontSize;
  fontFamily?: ReadingFontFamily;
  refreshMinutes?: number;
}): void {
  try {
    if (prefs.fontSize) localStorage.setItem(LS_KEYS.fontSize, prefs.fontSize);
    if (prefs.fontFamily) localStorage.setItem(LS_KEYS.fontFamily, prefs.fontFamily);
    if (typeof prefs.refreshMinutes === 'number') {
      localStorage.setItem(LS_KEYS.refreshMinutes, String(prefs.refreshMinutes));
    }
  } catch {
    // Ignore
  }
}

export function loadRecentSearches(): string[] {
  return readJson<string[]>(LS_KEYS.recentSearches, []);
}

export function saveRecentSearches(terms: string[]): void {
  writeJson(LS_KEYS.recentSearches, terms.slice(0, 8));
}
