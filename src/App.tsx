import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArticleReaderModal } from './components/ArticleReaderModal';
import { EditorialUtilityBar } from './components/EditorialUtilityBar';
import { ForYouView } from './components/ForYouView';
import { FrontPageView } from './components/FrontPageView';
import { FullTextSearchModal } from './components/FullTextSearchModal';
import { ManageFeedsTagsView } from './components/ManageFeedsTagsView';
import { OfflineLibraryView } from './components/OfflineLibraryView';
import { TopBar } from './components/TopBar';
import type {
  ActiveTab,
  Article,
  CustomTag,
  FeedSyncStatus,
  LanguageFilter,
  NewsCategory,
  NewsSourceConfig,
  OfflineRecord,
  ReadingFontFamily,
  ReadingFontSize,
  UserProfile,
} from './types/news';
import {
  computeMatchedTags,
  rankRecommendedArticles,
  recordArticleInteraction,
} from './utils/recommendation';
import {
  EMPTY_PROFILE,
  clearAllOfflineArticles,
  loadCachedArticles,
  loadCustomTags,
  loadManualArticleTags,
  loadOfflineRecords,
  loadReadingPreferences,
  loadRecentSearches,
  loadSources,
  loadTheme,
  loadUserProfile,
  removeOfflineArticle,
  saveCachedArticles,
  saveCustomTags,
  saveManualArticleTags,
  saveOfflineArticle,
  saveReadingPreferences,
  saveRecentSearches,
  saveSources,
  saveTheme,
  saveUserProfile,
} from './utils/storage';

export default function App() {
  // Navigation & Filters
  const [activeTab, setActiveTab] = useState<ActiveTab>('frontpage');
  const [selectedCategory, setSelectedCategory] = useState<NewsCategory | '全部'>('全部');
  const [selectedTagId, setSelectedTagId] = useState<string | 'all'>('all');
  const [languageFilter, setLanguageFilter] = useState<LanguageFilter>('all');

  // Theme & Reading Preferences
  const [theme, setTheme] = useState<'light' | 'dark'>(() => loadTheme());
  const initialPrefs = useMemo(() => loadReadingPreferences(), []);
  const [fontSize, setFontSize] = useState<ReadingFontSize>(initialPrefs.fontSize);
  const [fontFamily, setFontFamily] = useState<ReadingFontFamily>(initialPrefs.fontFamily);
  const [refreshMinutes, setRefreshMinutes] = useState<number>(initialPrefs.refreshMinutes);

  // Network & Offline State
  const [browserOnline, setBrowserOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [simulatedOffline, setSimulatedOffline] = useState(false);
  const isOfflineEffective = !browserOnline || simulatedOffline;

  // Core Data Stores
  const [articles, setArticles] = useState<Article[]>([]);
  const [offlineRecords, setOfflineRecords] = useState<OfflineRecord[]>([]);
  const [sources, setSources] = useState<NewsSourceConfig[]>(() => loadSources());
  const [customTags, setCustomTags] = useState<CustomTag[]>(() => loadCustomTags());
  const [manualTagsMap, setManualTagsMap] = useState<Record<string, string[]>>(() =>
    loadManualArticleTags()
  );
  const [userProfile, setUserProfile] = useState<UserProfile>(() => loadUserProfile());
  const [recentSearches, setRecentSearches] = useState<string[]>(() => loadRecentSearches());

  // Sync & Async Operation States
  const [syncStatus, setSyncStatus] = useState<FeedSyncStatus>({
    lastSyncedAt: null,
    succeededSources: 0,
    totalSources: sources.filter((s) => s.enabled).length,
    newArticlesCount: 0,
    isSyncing: false,
    error: null,
  });
  const [isBatchCaching, setIsBatchCaching] = useState(false);

  // Overlays: Reader & Full-Text Search
  const [readingArticleId, setReadingArticleId] = useState<string | null>(null);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [fetchingFullTextId, setFetchingFullTextId] = useState<string | null>(null);
  const [fullTextNotice, setFullTextNotice] = useState<string | null>(null);

  // Toast Feedback
  const [toast, setToast] = useState<{ text: string; tone: 'neutral' | 'error' } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((text: string, tone: 'neutral' | 'error' = 'neutral') => {
    setToast({ text, tone });
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3600);
  }, []);

  // Sync `.dark` class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    saveTheme(theme);
  }, [theme]);

  // Listen to browser online/offline status
  useEffect(() => {
    const onOnline = () => {
      setBrowserOnline(true);
      showToast('网络已恢复，可随时实时同步最新新闻。');
    };
    const onOffline = () => {
      setBrowserOnline(false);
      showToast('检测到网络断开，已切换至本地离线阅读模式。');
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [showToast]);

  // Global keyboard shortcuts (`/` or `⌘K` / `Ctrl+K`)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsSearchOpen(true);
      } else if (!isInput && e.key === '/' && !readingArticleId) {
        e.preventDefault();
        setIsSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [readingArticleId]);

  // Merge helper preserving previously fetched full-text content
  const mergeArticles = useCallback((incoming: Article[], existing: Article[]): Article[] => {
    const existingMap = new Map(existing.map((a) => [a.id, a]));
    const mergedMap = new Map<string, Article>();

    for (const art of incoming) {
      const prev = existingMap.get(art.id);
      if (prev && prev.fullContentFetched && prev.paragraphs.length > art.paragraphs.length) {
        mergedMap.set(art.id, {
          ...art,
          paragraphs: prev.paragraphs,
          readingMinutes: prev.readingMinutes,
          fullContentFetched: true,
        });
      } else {
        mergedMap.set(art.id, art);
      }
    }

    return Array.from(mergedMap.values())
      .sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime())
      .slice(0, 140);
  }, []);

  // Fetch RSS feeds from backend
  const syncFeeds = useCallback(
    async (
      targetSources: NewsSourceConfig[],
      options: { forceRefresh?: boolean; silent?: boolean } = {}
    ) => {
      if (!navigator.onLine || simulatedOffline) return;
      const enabledCount = targetSources.filter((s) => s.enabled).length;
      if (enabledCount === 0) {
        showToast('请至少启用一个新闻订阅源。', 'error');
        return;
      }

      setSyncStatus((prev) => ({
        ...prev,
        isSyncing: true,
        totalSources: enabledCount,
        error: null,
      }));

      try {
        const resp = await fetch('/api/feeds', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sources: targetSources,
            forceRefresh: Boolean(options.forceRefresh),
          }),
        });
        const data = await resp.json();
        if (!resp.ok) {
          throw new Error(data.error || '拉取新闻失败');
        }

        const fetched: Article[] = Array.isArray(data.articles) ? data.articles : [];
        let newCount = 0;
        setArticles((prev) => {
          const prevIds = new Set(prev.map((p) => p.id));
          newCount = fetched.filter((f) => !prevIds.has(f.id)).length;
          const merged = mergeArticles(fetched, prev);
          void saveCachedArticles(merged);
          return merged;
        });

        setSyncStatus({
          lastSyncedAt: data.syncedAt || new Date().toISOString(),
          succeededSources: Number(data.succeededSources || 0),
          totalSources: Number(data.totalSources || enabledCount),
          newArticlesCount: newCount,
          isSyncing: false,
          error: null,
        });

        if (!options.silent) {
          showToast(
            newCount > 0
              ? `已同步 ${data.succeededSources} 个新闻源，新增 ${newCount} 篇资讯。`
              : `已同步 ${data.succeededSources} 个新闻源，当前均为最新内容。`
          );
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : '实时同步失败，已保留本地缓存。';
        setSyncStatus((prev) => ({ ...prev, isSyncing: false, error: message }));
        if (!options.silent) {
          showToast(message, 'error');
        }
      }
    },
    [mergeArticles, showToast, simulatedOffline]
  );

  // Initial local-first hydration + background live sync
  const didInitRef = useRef(false);
  useEffect(() => {
    if (didInitRef.current) return;
    didInitRef.current = true;

    async function bootstrap() {
      const [cached, offline] = await Promise.all([
        loadCachedArticles(),
        loadOfflineRecords(),
      ]);
      if (cached.length > 0) setArticles(cached);
      if (offline.length > 0) setOfflineRecords(offline);

      if (navigator.onLine) {
        void syncFeeds(sources, { silent: true });
      }
    }
    void bootstrap();
  }, [sources, syncFeeds]);

  // Auto-refresh interval timer
  useEffect(() => {
    if (refreshMinutes <= 0 || isOfflineEffective) return;
    const ms = refreshMinutes * 60 * 1000;
    const id = window.setInterval(() => {
      void syncFeeds(sources, { forceRefresh: true, silent: true });
    }, ms);
    return () => window.clearInterval(id);
  }, [refreshMinutes, isOfflineEffective, sources, syncFeeds]);

  // Derived Sets & Maps
  const offlineIds = useMemo(
    () => new Set(offlineRecords.map((r) => r.articleId)),
    [offlineRecords]
  );

  const readIds = useMemo(() => new Set(userProfile.readArticleIds), [userProfile.readArticleIds]);

  // Unified article pool (ensures offline-saved articles are always available even if rotated out of RSS cache)
  const allKnownArticles = useMemo(() => {
    const map = new Map<string, Article>();
    for (const rec of offlineRecords) {
      map.set(rec.articleId, rec.article);
    }
    for (const art of articles) {
      const existing = map.get(art.id);
      if (!existing) {
        map.set(art.id, art);
      } else if (art.paragraphs.length > existing.paragraphs.length) {
        map.set(art.id, art);
      }
    }
    return Array.from(map.values()).sort(
      (a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()
    );
  }, [articles, offlineRecords]);

  // Language-filtered articles
  const languageScopedArticles = useMemo(() => {
    const base = isOfflineEffective
      ? offlineRecords.length > 0
        ? offlineRecords.map((r) => r.article)
        : allKnownArticles
      : allKnownArticles;

    if (languageFilter === 'all') return base;
    return base.filter((a) => a.language === languageFilter);
  }, [allKnownArticles, isOfflineEffective, languageFilter, offlineRecords]);

  // Frontpage filtered articles
  const frontpageArticles = useMemo(() => {
    return languageScopedArticles.filter((article) => {
      if (selectedTagId !== 'all') {
        const matched = computeMatchedTags(article, customTags, manualTagsMap[article.id]);
        return matched.some((t) => t.id === selectedTagId);
      }
      if (selectedCategory !== '全部') {
        return article.category === selectedCategory;
      }
      return true;
    });
  }, [languageScopedArticles, selectedCategory, selectedTagId, customTags, manualTagsMap]);

  // Personalized recommendations
  const recommendations = useMemo(
    () =>
      rankRecommendedArticles(
        languageScopedArticles,
        userProfile,
        customTags,
        manualTagsMap,
        offlineIds
      ),
    [languageScopedArticles, userProfile, customTags, manualTagsMap, offlineIds]
  );

  // Active article being read
  const activeReadingArticle = useMemo(
    () => (readingArticleId ? allKnownArticles.find((a) => a.id === readingArticleId) || null : null),
    [readingArticleId, allKnownArticles]
  );

  // ---------- Action Handlers ----------

  const handleFetchFullText = useCallback(
    async (article: Article): Promise<Article> => {
      if (!article.url || isOfflineEffective) return article;
      setFetchingFullTextId(article.id);
      setFullTextNotice(null);
      try {
        const resp = await fetch('/api/article-content', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: article.url, language: article.language }),
        });
        const data = await resp.json();
        if (!resp.ok || !Array.isArray(data.paragraphs) || data.paragraphs.length === 0) {
          setFullTextNotice(data.error || '原文受访问限制，已保留当前摘要正文。');
          return article;
        }
        const enriched: Article = {
          ...article,
          paragraphs: data.paragraphs,
          imageUrl: article.imageUrl || data.imageUrl || undefined,
          readingMinutes: Number(data.readingMinutes || article.readingMinutes),
          fullContentFetched: true,
        };
        setArticles((prev) => {
          const next = prev.map((a) => (a.id === enriched.id ? enriched : a));
          void saveCachedArticles(next);
          return next;
        });
        if (offlineIds.has(enriched.id)) {
          const updatedRec = await saveOfflineArticle(enriched);
          setOfflineRecords((prev) =>
            prev.map((r) => (r.articleId === enriched.id ? updatedRec : r))
          );
        }
        setFullTextNotice(`已抓取完整正文（共 ${data.paragraphs.length} 段）。`);
        return enriched;
      } catch {
        setFullTextNotice('无法连接到原文站点，已保留现有正文。');
        return article;
      } finally {
        setFetchingFullTextId(null);
      }
    },
    [isOfflineEffective, offlineIds]
  );

  const handleOpenArticle = useCallback(
    (article: Article) => {
      setReadingArticleId(article.id);
      setFullTextNotice(null);

      // Record read interaction for local personalized recommendations
      const matched = computeMatchedTags(article, customTags, manualTagsMap[article.id]);
      setUserProfile((prev) => {
        const next = recordArticleInteraction(
          prev,
          article,
          matched.map((t) => t.name),
          'read'
        );
        saveUserProfile(next);
        return next;
      });
    },
    [customTags, manualTagsMap]
  );

  const handleToggleOffline = useCallback(
    async (article: Article) => {
      if (offlineIds.has(article.id)) {
        await removeOfflineArticle(article.id);
        setOfflineRecords((prev) => prev.filter((r) => r.articleId !== article.id));
        showToast('已从离线书房移除。');
        return;
      }

      let targetArticle = article;
      if (!article.fullContentFetched && article.url && !isOfflineEffective) {
        targetArticle = await handleFetchFullText(article);
      }
      const record = await saveOfflineArticle(targetArticle);
      setOfflineRecords((prev) => [record, ...prev.filter((r) => r.articleId !== article.id)]);

      const matched = computeMatchedTags(targetArticle, customTags, manualTagsMap[article.id]);
      setUserProfile((prev) => {
        const next = recordArticleInteraction(
          prev,
          targetArticle,
          matched.map((t) => t.name),
          'offline'
        );
        saveUserProfile(next);
        return next;
      });

      showToast('已保存至离线书房，断网状态下可随时全文阅读。');
    },
    [
      offlineIds,
      isOfflineEffective,
      handleFetchFullText,
      customTags,
      manualTagsMap,
      showToast,
    ]
  );

  const handleBatchCacheTop = useCallback(
    async (topArticles: Article[]) => {
      if (topArticles.length === 0) return;
      setIsBatchCaching(true);
      try {
        let added = 0;
        const newRecords: OfflineRecord[] = [];
        for (const art of topArticles) {
          if (offlineIds.has(art.id)) continue;
          const rec = await saveOfflineArticle(art);
          newRecords.push(rec);
          added += 1;
        }
        if (newRecords.length > 0) {
          setOfflineRecords((prev) => {
            const ids = new Set(newRecords.map((r) => r.articleId));
            return [...newRecords, ...prev.filter((p) => !ids.has(p.articleId))];
          });
        }
        showToast(
          added > 0
            ? `已批量离线缓存 ${added} 篇头条新闻至离线书房。`
            : '当前本版前 8 篇文章均已保存在离线书房中。'
        );
      } finally {
        setIsBatchCaching(false);
      }
    },
    [offlineIds, showToast]
  );

  const handleToggleLike = useCallback(
    (article: Article) => {
      const matched = computeMatchedTags(article, customTags, manualTagsMap[article.id]);
      const alreadyLiked = userProfile.likedArticleIds.includes(article.id);
      setUserProfile((prev) => {
        const next = recordArticleInteraction(
          prev,
          article,
          matched.map((t) => t.name),
          'like'
        );
        saveUserProfile(next);
        return next;
      });
      showToast(alreadyLiked ? '已取消喜欢标记。' : '已记录偏好，将为你推荐更多同类深度内容。');
    },
    [customTags, manualTagsMap, userProfile.likedArticleIds, showToast]
  );

  const handleDismissArticle = useCallback(
    (article: Article) => {
      setUserProfile((prev) => {
        const next = recordArticleInteraction(prev, article, [], 'dismiss');
        saveUserProfile(next);
        return next;
      });
      showToast('已折叠该条内容，后续将减少此类推荐。');
    },
    [showToast]
  );

  const handleResetProfile = useCallback(() => {
    setUserProfile(EMPTY_PROFILE);
    saveUserProfile(EMPTY_PROFILE);
    showToast('已清空本地阅读画像与推荐权重。');
  }, [showToast]);

  // Custom Tags CRUD
  const handleAddTag = useCallback(
    (input: Omit<CustomTag, 'id' | 'createdAt'>) => {
      const nextTag: CustomTag = {
        ...input,
        id: `tag-${Date.now()}`,
        createdAt: new Date().toISOString(),
      };
      setCustomTags((prev) => {
        const next = [nextTag, ...prev];
        saveCustomTags(next);
        return next;
      });
      showToast(`已创建自定义标签「${nextTag.name}」，已自动匹配相关新闻。`);
    },
    [showToast]
  );

  const handleUpdateTagWeight = useCallback((tagId: string, weight: number) => {
    setCustomTags((prev) => {
      const next = prev.map((t) => (t.id === tagId ? { ...t, weight } : t));
      saveCustomTags(next);
      return next;
    });
  }, []);

  const handleDeleteTag = useCallback(
    (tagId: string) => {
      setCustomTags((prev) => {
        const next = prev.filter((t) => t.id !== tagId);
        saveCustomTags(next);
        return next;
      });
      if (selectedTagId === tagId) setSelectedTagId('all');
      showToast('已删除自定义标签。');
    },
    [selectedTagId, showToast]
  );

  const handleToggleManualTag = useCallback((articleId: string, tagId: string) => {
    setManualTagsMap((prev) => {
      const current = prev[articleId] || [];
      const updated = current.includes(tagId)
        ? current.filter((id) => id !== tagId)
        : [...current, tagId];
      const next = { ...prev, [articleId]: updated };
      saveManualArticleTags(next);
      return next;
    });
  }, []);

  // Sources CRUD
  const handleToggleSource = useCallback(
    (sourceId: string) => {
      setSources((prev) => {
        const next = prev.map((s) => (s.id === sourceId ? { ...s, enabled: !s.enabled } : s));
        saveSources(next);
        void syncFeeds(next, { silent: true });
        return next;
      });
    },
    [syncFeeds]
  );

  const handleAddSource = useCallback(
    (input: Omit<NewsSourceConfig, 'id' | 'enabled' | 'isCustom'>) => {
      const newSrc: NewsSourceConfig = {
        ...input,
        id: `custom-${Date.now()}`,
        enabled: true,
        isCustom: true,
      };
      setSources((prev) => {
        const next = [newSrc, ...prev];
        saveSources(next);
        void syncFeeds(next, { forceRefresh: true });
        return next;
      });
    },
    [syncFeeds]
  );

  const handleDeleteSource = useCallback(
    (sourceId: string) => {
      setSources((prev) => {
        const next = prev.filter((s) => s.id !== sourceId);
        saveSources(next);
        return next;
      });
      showToast('已移除自定义新闻源。');
    },
    [showToast]
  );

  const handleRecordSearch = useCallback((term: string) => {
    const clean = term.trim();
    if (!clean) return;
    setRecentSearches((prev) => {
      const next = [clean, ...prev.filter((t) => t !== clean)].slice(0, 8);
      saveRecentSearches(next);
      return next;
    });
  }, []);

  const handleClearAllOffline = useCallback(async () => {
    await clearAllOfflineArticles();
    setOfflineRecords([]);
    showToast('已清空离线书房中的全部藏文。');
  }, [showToast]);

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F6] text-[#18181B] dark:bg-[#111113] dark:text-[#ECEAE4] transition-colors duration-200">
      {/* Strict 3-Zone Editorial Top Bar */}
      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenSearch={() => setIsSearchOpen(true)}
      />

      {/* Operational Editorial Utility Strip */}
      <EditorialUtilityBar
        languageFilter={languageFilter}
        onLanguageFilterChange={setLanguageFilter}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        syncStatus={syncStatus}
        onManualRefresh={() => void syncFeeds(sources, { forceRefresh: true })}
        isOfflineEffective={isOfflineEffective}
        simulatedOffline={simulatedOffline}
        onToggleSimulatedOffline={() => {
          setSimulatedOffline((v) => {
            const next = !v;
            showToast(
              next
                ? '已进入离线阅读模式，仅使用本地缓存与离线书房数据。'
                : '已退出离线模式，恢复实时联网更新。'
            );
            return next;
          });
        }}
        offlineCount={offlineRecords.length}
      />

      {/* Main Content Views */}
      <main className="flex-1">
        {activeTab === 'frontpage' && (
          <FrontPageView
            articles={frontpageArticles}
            selectedCategory={selectedCategory}
            onSelectCategory={setSelectedCategory}
            selectedTagId={selectedTagId}
            onSelectTagId={setSelectedTagId}
            customTags={customTags}
            manualTagsMap={manualTagsMap}
            offlineIds={offlineIds}
            readIds={readIds}
            isLoading={syncStatus.isSyncing}
            onOpenArticle={handleOpenArticle}
            onToggleOffline={(art) => void handleToggleOffline(art)}
            onBatchCacheTop={(list) => void handleBatchCacheTop(list)}
            isBatchCaching={isBatchCaching}
          />
        )}

        {activeTab === 'foryou' && (
          <ForYouView
            recommendations={recommendations}
            profile={userProfile}
            customTags={customTags}
            offlineIds={offlineIds}
            onOpenArticle={handleOpenArticle}
            onToggleOffline={(art) => void handleToggleOffline(art)}
            onToggleLike={handleToggleLike}
            onDismissArticle={handleDismissArticle}
            onResetProfile={handleResetProfile}
            onNavigateManage={() => setActiveTab('manage')}
          />
        )}

        {activeTab === 'offline' && (
          <OfflineLibraryView
            records={offlineRecords}
            isOfflineEffective={isOfflineEffective}
            onOpenArticle={handleOpenArticle}
            onRemoveOffline={async (id) => {
              await removeOfflineArticle(id);
              setOfflineRecords((prev) => prev.filter((r) => r.articleId !== id));
              showToast('已从离线书房移除。');
            }}
            onClearAllOffline={() => void handleClearAllOffline()}
            onNavigateFrontpage={() => setActiveTab('frontpage')}
          />
        )}

        {activeTab === 'manage' && (
          <ManageFeedsTagsView
            customTags={customTags}
            sources={sources}
            articles={allKnownArticles}
            manualTagsMap={manualTagsMap}
            refreshMinutes={refreshMinutes}
            isOfflineEffective={isOfflineEffective}
            onAddTag={handleAddTag}
            onUpdateTagWeight={handleUpdateTagWeight}
            onDeleteTag={handleDeleteTag}
            onToggleSource={handleToggleSource}
            onAddSource={handleAddSource}
            onDeleteSource={handleDeleteSource}
            onChangeRefreshMinutes={(m) => {
              setRefreshMinutes(m);
              saveReadingPreferences({ refreshMinutes: m });
              showToast(m === 0 ? '已切换为仅手动刷新。' : `已设为每 ${m} 分钟自动同步最新新闻。`);
            }}
            onFilterByTag={(tagId) => {
              setSelectedTagId(tagId);
              setActiveTab('frontpage');
            }}
          />
        )}
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="mt-12 border-t border-[#E5E0D8] dark:border-[#2A2A30] py-8">
        <div className="mx-auto max-w-[1280px] px-5 sm:px-8 flex flex-wrap items-center justify-between gap-4 text-xs text-[#64605A] dark:text-[#9E9A93]">
          <div className="flex items-center gap-3">
            <span className="editorial-headline text-sm font-bold text-[#18181B] dark:text-[#ECEAE4]">
              墨闻
            </span>
            <span aria-hidden="true">·</span>
            <span>现代报刊风纯 RSS 实时双语新闻聚合与离线阅读</span>
          </div>
          <p>按 / 或 ⌘K 随时全文检索 · 离线藏文、自定义标签与推荐画像均安全存于本机</p>
        </div>
      </footer>

      {/* Asymmetric Editorial Article Reader Modal */}
      {activeReadingArticle && (
        <ArticleReaderModal
          article={activeReadingArticle}
          isFetchingFullText={fetchingFullTextId === activeReadingArticle.id}
          fullTextNotice={fullTextNotice}
          isOfflineSaved={offlineIds.has(activeReadingArticle.id)}
          isLiked={userProfile.likedArticleIds.includes(activeReadingArticle.id)}
          isOfflineEffective={isOfflineEffective}
          customTags={customTags}
          matchedTagIds={computeMatchedTags(
            activeReadingArticle,
            customTags,
            manualTagsMap[activeReadingArticle.id]
          ).map((t) => t.id)}
          manualTagIds={manualTagsMap[activeReadingArticle.id] || []}
          fontSize={fontSize}
          fontFamily={fontFamily}
          onChangeFontSize={(s) => {
            setFontSize(s);
            saveReadingPreferences({ fontSize: s });
          }}
          onChangeFontFamily={(f) => {
            setFontFamily(f);
            saveReadingPreferences({ fontFamily: f });
          }}
          onClose={() => setReadingArticleId(null)}
          onFetchFullText={(art) => void handleFetchFullText(art)}
          onToggleOffline={(art) => void handleToggleOffline(art)}
          onToggleLike={handleToggleLike}
          onToggleManualTag={handleToggleManualTag}
        />
      )}

      {/* Global Full-Text Search Modal */}
      <FullTextSearchModal
        isOpen={isSearchOpen}
        articles={allKnownArticles}
        customTags={customTags}
        manualTagsMap={manualTagsMap}
        offlineIds={offlineIds}
        recentSearches={recentSearches}
        isOfflineEffective={isOfflineEffective}
        onClose={() => setIsSearchOpen(false)}
        onRecordSearch={handleRecordSearch}
        onOpenArticle={handleOpenArticle}
      />

      {/* Editorial Toast Feedback */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 right-5 z-50 max-w-sm border px-4 py-3 text-xs font-medium shadow-lg transition-all ${
            toast.tone === 'error'
              ? 'border-[#9A3412]/40 bg-[#FFF7ED] text-[#9A3412] dark:border-[#FDBA74]/40 dark:bg-[#231814] dark:text-[#FDBA74]'
              : 'border-[#D8D1C5] bg-[#18181B] text-[#FAF9F6] dark:border-[#32323B] dark:bg-[#ECEAE4] dark:text-[#111113]'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}
