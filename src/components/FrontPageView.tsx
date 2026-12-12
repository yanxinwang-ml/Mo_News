import { Bookmark, BookmarkCheck, Download } from 'lucide-react';
import type { Article, CustomTag, NewsCategory } from '../types/news';
import { computeMatchedTags } from '../utils/recommendation';
import { formatRelativeTimeZh } from '../utils/editorialAssets';
import { EditorialImage } from './EditorialImage';

interface FrontPageViewProps {
  articles: Article[];
  selectedCategory: NewsCategory | '全部';
  onSelectCategory: (cat: NewsCategory | '全部') => void;
  selectedTagId: string | 'all';
  onSelectTagId: (tagId: string | 'all') => void;
  customTags: CustomTag[];
  manualTagsMap: Record<string, string[]>;
  offlineIds: Set<string>;
  readIds: Set<string>;
  isLoading: boolean;
  onOpenArticle: (article: Article) => void;
  onToggleOffline: (article: Article) => void;
  onBatchCacheTop: (articles: Article[]) => void;
  isBatchCaching: boolean;
}

const CATEGORIES: (NewsCategory | '全部')[] = ['全部', '头条', '科技', '财经', '国际', '科学', '文化'];

export function FrontPageView({
  articles,
  selectedCategory,
  onSelectCategory,
  selectedTagId,
  onSelectTagId,
  customTags,
  manualTagsMap,
  offlineIds,
  readIds,
  isLoading,
  onOpenArticle,
  onToggleOffline,
  onBatchCacheTop,
  isBatchCaching,
}: FrontPageViewProps) {
  // Select real-photo stories with diverse sources for visual Lead & Secondary slots,
  // while keeping text-only breaking wire flashes cleanly in Tier 3.
  const leadStory =
    articles.find((a) => Boolean(a.imageUrl)) || articles[0];

  const usedIds = new Set<string>(leadStory ? [leadStory.id] : []);
  const secondaryStories: Article[] = [];

  // Pass 1: pick up to 3 articles with real images from distinct sources
  const seenSources = new Set<string>(leadStory ? [leadStory.sourceName] : []);
  for (const art of articles) {
    if (secondaryStories.length >= 3) break;
    if (usedIds.has(art.id) || !art.imageUrl) continue;
    if (seenSources.has(art.sourceName)) continue;
    secondaryStories.push(art);
    usedIds.add(art.id);
    seenSources.add(art.sourceName);
  }
  // Pass 2: fill remaining secondary photo slots with any remaining articles that have real images
  for (const art of articles) {
    if (secondaryStories.length >= 3) break;
    if (usedIds.has(art.id) || !art.imageUrl) continue;
    secondaryStories.push(art);
    usedIds.add(art.id);
  }
  // Pass 3: if very few articles exist in a narrow filter, fill from remaining articles
  for (const art of articles) {
    if (secondaryStories.length >= 3) break;
    if (usedIds.has(art.id)) continue;
    secondaryStories.push(art);
    usedIds.add(art.id);
  }

  const wireStories = articles.filter((a) => !usedIds.has(a.id));

  return (
    <div className="mx-auto max-w-[1280px] px-5 py-6 sm:px-8 sm:py-8">
      {/* Section Masthead & Interactive Category / Custom Tag Filters */}
      <div className="border-b-2 border-[#18181B] dark:border-[#ECEAE4] pb-4 mb-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs tracking-wider text-[#64605A] dark:text-[#9E9A93] mb-1">
              今日头版 · 实时编辑部
            </p>
            <h1 className="editorial-headline text-3xl sm:text-4xl font-bold tracking-tight text-[#18181B] dark:text-[#ECEAE4]">
              {selectedTagId !== 'all'
                ? `专题标签：${customTags.find((t) => t.id === selectedTagId)?.name || ''}`
                : selectedCategory === '全部'
                  ? '世界与科技晨报'
                  : `${selectedCategory}版面`}
            </h1>
          </div>

          <button
            type="button"
            onClick={() => onBatchCacheTop(articles.slice(0, 8))}
            disabled={isBatchCaching || articles.length === 0}
            className="inline-flex items-center gap-2 rounded-sm border border-[#D8D1C5] dark:border-[#32323B] bg-[#F5F2EB] dark:bg-[#1A1A1E] px-3.5 py-2 text-xs font-medium text-[#18181B] dark:text-[#ECEAE4] hover:border-[#1E3A8A] dark:hover:border-[#60A5FA] disabled:opacity-45 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isBatchCaching ? '正在缓存全文…' : '一键离线缓存本版前 8 篇'}</span>
          </button>
        </div>

        {/* Category Filter Tabs */}
        <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-[#E5E0D8] dark:border-[#2A2A30] pt-3">
          <div className="flex items-center gap-1 overflow-x-auto" role="tablist" aria-label="新闻栏目">
            {CATEGORIES.map((cat) => {
              const active = selectedCategory === cat && selectedTagId === 'all';
              return (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    onSelectCategory(cat);
                    onSelectTagId('all');
                  }}
                  className={`px-3 py-1.5 text-sm font-medium rounded-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#18181B] dark:bg-[#ECEAE4] text-[#FAF9F6] dark:text-[#111113]'
                      : 'text-[#64605A] dark:text-[#9E9A93] hover:text-[#18181B] dark:hover:text-[#ECEAE4]'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>

          {/* Custom Tags Filter Strip */}
          {customTags.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 sm:border-l sm:border-[#E5E0D8] sm:dark:border-[#2A2A30] sm:pl-5">
              <span className="text-xs text-[#64605A] dark:text-[#9E9A93] mr-1 whitespace-nowrap">
                自定义标签：
              </span>
              {customTags.map((tag) => {
                const active = selectedTagId === tag.id;
                return (
                  <button
                    key={tag.id}
                    type="button"
                    onClick={() => onSelectTagId(active ? 'all' : tag.id)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-xs border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'border-[#1E3A8A] dark:border-[#60A5FA] bg-[#1E3A8A] dark:bg-[#60A5FA] text-white dark:text-[#111113]'
                        : 'border-[#DFD9CE] dark:border-[#2E2E36] bg-transparent text-[#44403C] dark:text-[#D4D4D8] hover:border-[#1E3A8A]/60 dark:hover:border-[#60A5FA]/60'
                    }`}
                  >
                    {tag.name}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Loading Skeleton */}
      {isLoading && articles.length === 0 ? (
        <div className="space-y-10 animate-pulse">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 pb-10 border-b border-[#E5E0D8] dark:border-[#2A2A30]">
            <div className="lg:col-span-7 aspect-16/10 bg-[#EDE9E0] dark:bg-[#1E1E24]" />
            <div className="lg:col-span-5 flex flex-col justify-center space-y-4">
              <div className="h-4 w-32 bg-[#EDE9E0] dark:bg-[#1E1E24]" />
              <div className="h-10 w-full bg-[#EDE9E0] dark:bg-[#1E1E24]" />
              <div className="h-10 w-4/5 bg-[#EDE9E0] dark:bg-[#1E1E24]" />
              <div className="h-20 w-full bg-[#EDE9E0] dark:bg-[#1E1E24]" />
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {[1, 2, 3].map((i) => (
              <div key={i} className="space-y-3">
                <div className="aspect-4/3 bg-[#EDE9E0] dark:bg-[#1E1E24]" />
                <div className="h-6 w-11/12 bg-[#EDE9E0] dark:bg-[#1E1E24]" />
                <div className="h-12 w-full bg-[#EDE9E0] dark:bg-[#1E1E24]" />
              </div>
            ))}
          </div>
        </div>
      ) : articles.length === 0 ? (
        <div className="py-20 text-center border border-[#E5E0D8] dark:border-[#2A2A30] bg-[#F5F2EB]/60 dark:bg-[#16161A]">
          <p className="editorial-headline text-xl text-[#18181B] dark:text-[#ECEAE4]">
            当前筛选条件下暂无新闻条目
          </p>
          <p className="mt-2 text-sm text-[#64605A] dark:text-[#9E9A93]">
            可切换其他栏目、调整语种筛选，或点击上方「实时刷新」获取最新公开 RSS 资讯。
          </p>
          {(selectedCategory !== '全部' || selectedTagId !== 'all') && (
            <button
              type="button"
              onClick={() => {
                onSelectCategory('全部');
                onSelectTagId('all');
              }}
              className="mt-5 px-4 py-2 text-xs font-medium bg-[#18181B] dark:bg-[#ECEAE4] text-[#FAF9F6] dark:text-[#111113] rounded-sm cursor-pointer"
            >
              返回全部版面
            </button>
          )}
        </div>
      ) : (
        <>
          {/* TIER 1: Lead Story (Dominant Editorial Anchor) */}
          {leadStory && (
            <section
              aria-label="头条主稿"
              className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch pb-10 mb-10 border-b border-[#E5E0D8] dark:border-[#2A2A30]"
            >
              <div
                onClick={() => onOpenArticle(leadStory)}
                className="lg:col-span-7 overflow-hidden cursor-pointer group"
              >
                <EditorialImage
                  src={leadStory.imageUrl}
                  alt={leadStory.title}
                  category={leadStory.category}
                  sourceName={leadStory.sourceName}
                  priority
                  className="w-full aspect-16/10 lg:aspect-auto lg:h-full max-h-[460px] transition-transform duration-300 group-hover:scale-[1.015]"
                />
              </div>

              <div className="lg:col-span-5 flex flex-col justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#64605A] dark:text-[#9E9A93] mb-3">
                    <span className="font-semibold text-[#1E3A8A] dark:text-[#60A5FA]">
                      {leadStory.category}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{leadStory.sourceName}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {formatRelativeTimeZh(leadStory.publishedAt)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      约 {leadStory.readingMinutes} 分钟阅读
                    </span>
                  </div>

                  <h2
                    onClick={() => onOpenArticle(leadStory)}
                    className="editorial-headline text-2xl sm:text-3xl lg:text-[2.15rem] font-bold leading-[1.28] text-[#18181B] dark:text-[#ECEAE4] hover:text-[#1E3A8A] dark:hover:text-[#60A5FA] transition-colors cursor-pointer"
                  >
                    {leadStory.title}
                  </h2>

                  <p className="mt-4 text-[15px] leading-relaxed text-[#44403C] dark:text-[#C8C4BC] line-clamp-4">
                    {leadStory.excerpt}
                  </p>

                  {/* Matched custom tags as clean unboxed typographic metadata */}
                  {(() => {
                    const matched = computeMatchedTags(
                      leadStory,
                      customTags,
                      manualTagsMap[leadStory.id]
                    );
                    if (matched.length === 0) return null;
                    return (
                      <div className="mt-4 flex flex-wrap items-center gap-x-2 text-xs text-[#64605A] dark:text-[#9E9A93]">
                        <span>关联标签：</span>
                        {matched.map((t, i) => (
                          <span key={t.id} className="inline-flex items-center gap-1">
                            {i > 0 && <span aria-hidden="true">/</span>}
                            <button
                              type="button"
                              onClick={() => onSelectTagId(t.id)}
                              className="hover:underline text-[#1E3A8A] dark:text-[#93C5FD] cursor-pointer"
                            >
                              {t.name}
                            </button>
                          </span>
                        ))}
                      </div>
                    );
                  })()}
                </div>

                <div className="mt-6 pt-5 border-t border-[#E5E0D8] dark:border-[#2A2A30] flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onOpenArticle(leadStory)}
                    className="px-4 py-2 text-xs font-medium bg-[#18181B] dark:bg-[#ECEAE4] text-[#FAF9F6] dark:text-[#111113] rounded-sm hover:bg-[#2E2E33] dark:hover:bg-white transition-colors whitespace-nowrap cursor-pointer"
                  >
                    阅读全文
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleOffline(leadStory)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border rounded-sm transition-colors whitespace-nowrap cursor-pointer ${
                      offlineIds.has(leadStory.id)
                        ? 'border-[#14532D]/40 dark:border-[#4ADE80]/40 text-[#14532D] dark:text-[#86EFAC]'
                        : 'border-[#DFD9CE] dark:border-[#2E2E36] text-[#64605A] dark:text-[#9E9A93] hover:text-[#18181B] dark:hover:text-[#ECEAE4]'
                    }`}
                  >
                    {offlineIds.has(leadStory.id) ? (
                      <>
                        <BookmarkCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>已离线保存</span>
                      </>
                    ) : (
                      <>
                        <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>离线保存</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </section>
          )}

          {/* TIER 2: Secondary Editorial Features (3-Column Broadsheet Grid) */}
          {secondaryStories.length > 0 && (
            <section
              aria-label="要闻专栏"
              className="grid grid-cols-1 md:grid-cols-3 gap-8 pb-10 mb-10 border-b border-[#E5E0D8] dark:border-[#2A2A30]"
            >
              {secondaryStories.map((article, idx) => {
                const isOffline = offlineIds.has(article.id);
                const isRead = readIds.has(article.id);
                const matched = computeMatchedTags(article, customTags, manualTagsMap[article.id]);

                return (
                  <article
                    key={article.id}
                    className={`flex flex-col justify-between ${
                      idx > 0
                        ? 'md:border-l md:border-[#E5E0D8] md:dark:border-[#2A2A30] md:pl-8'
                        : ''
                    }`}
                  >
                    <div>
                      <div
                        onClick={() => onOpenArticle(article)}
                        className="overflow-hidden mb-4 cursor-pointer group"
                      >
                        <EditorialImage
                          src={article.imageUrl}
                          alt={article.title}
                          category={article.category}
                          sourceName={article.sourceName}
                          className="w-full aspect-4/3 transition-transform duration-300 group-hover:scale-[1.02]"
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2 text-xs text-[#64605A] dark:text-[#9E9A93] mb-2">
                        <span className="font-medium text-[#1E3A8A] dark:text-[#60A5FA]">
                          {article.category}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{article.sourceName}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {formatRelativeTimeZh(article.publishedAt)}
                        </span>
                      </div>

                      <h3
                        onClick={() => onOpenArticle(article)}
                        className={`editorial-headline text-xl font-semibold leading-snug cursor-pointer hover:text-[#1E3A8A] dark:hover:text-[#60A5FA] transition-colors ${
                          isRead
                            ? 'text-[#64605A] dark:text-[#9E9A93]'
                            : 'text-[#18181B] dark:text-[#ECEAE4]'
                        }`}
                      >
                        {article.title}
                      </h3>

                      <p className="mt-2.5 text-sm leading-relaxed text-[#52525B] dark:text-[#A1A1AA] line-clamp-3">
                        {article.excerpt}
                      </p>

                      {matched.length > 0 && (
                        <p className="mt-2.5 text-xs text-[#64605A] dark:text-[#9E9A93]">
                          {matched.map((t) => `#${t.name}`).join('  ')}
                        </p>
                      )}
                    </div>

                    <div className="mt-4 pt-3 border-t border-[#E5E0D8]/70 dark:border-[#2A2A30]/70 flex items-center justify-between text-xs">
                      <button
                        type="button"
                        onClick={() => onOpenArticle(article)}
                        className="text-[#1E3A8A] dark:text-[#93C5FD] hover:underline font-medium cursor-pointer"
                      >
                        阅读全文
                      </button>

                      <button
                        type="button"
                        onClick={() => onToggleOffline(article)}
                        className={`inline-flex items-center gap-1 cursor-pointer transition-colors ${
                          isOffline
                            ? 'text-[#14532D] dark:text-[#86EFAC] font-medium'
                            : 'text-[#64605A] dark:text-[#9E9A93] hover:text-[#18181B] dark:hover:text-[#ECEAE4]'
                        }`}
                      >
                        {isOffline ? (
                          <BookmarkCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>{isOffline ? '已离线' : '离线'}</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </section>
          )}

          {/* TIER 3: Department Wire List (Compact 2-Column Editorial List) */}
          {wireStories.length > 0 && (
            <section aria-label="滚动电讯与深度列表">
              <div className="flex items-baseline justify-between mb-6">
                <h2 className="editorial-headline text-xl font-bold text-[#18181B] dark:text-[#ECEAE4]">
                  最新电讯与深度报道
                </h2>
                <span className="text-xs font-mono tabular-nums text-[#64605A] dark:text-[#9E9A93]">
                  共 {wireStories.length} 篇
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10 divide-y divide-[#E5E0D8] dark:divide-[#2A2A30]">
                {wireStories.map((article) => {
                  const isOffline = offlineIds.has(article.id);
                  const isRead = readIds.has(article.id);
                  const matched = computeMatchedTags(
                    article,
                    customTags,
                    manualTagsMap[article.id]
                  );

                  return (
                    <article
                      key={article.id}
                      className="py-5 flex flex-col justify-between gap-2.5 border-b border-[#E5E0D8] dark:border-[#2A2A30] md:border-b"
                    >
                      <div className="flex items-start gap-4">
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-x-2 text-xs text-[#64605A] dark:text-[#9E9A93] mb-1.5">
                            <span className="font-medium text-[#1E3A8A] dark:text-[#60A5FA]">
                              {article.category}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{article.sourceName}</span>
                            {article.language === 'en' && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>国际英文</span>
                              </>
                            )}
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              {formatRelativeTimeZh(article.publishedAt)}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              {article.readingMinutes} 分钟
                            </span>
                          </div>

                          <h3
                            onClick={() => onOpenArticle(article)}
                            className={`editorial-headline text-lg font-semibold leading-snug cursor-pointer hover:text-[#1E3A8A] dark:hover:text-[#60A5FA] transition-colors ${
                              isRead
                                ? 'text-[#64605A] dark:text-[#9E9A93]'
                                : 'text-[#18181B] dark:text-[#ECEAE4]'
                            }`}
                          >
                            {article.title}
                          </h3>

                          <p className="mt-1.5 text-sm leading-relaxed text-[#52525B] dark:text-[#A1A1AA] line-clamp-2">
                            {article.excerpt}
                          </p>
                        </div>

                        {article.imageUrl && (
                          <div
                            onClick={() => onOpenArticle(article)}
                            className="w-24 sm:w-28 shrink-0 overflow-hidden cursor-pointer group mt-1"
                          >
                            <EditorialImage
                              src={article.imageUrl}
                              alt={article.title}
                              category={article.category}
                              sourceName={article.sourceName}
                              className="w-full aspect-4/3 transition-transform duration-300 group-hover:scale-[1.03]"
                            />
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                        <div className="flex items-center gap-3 text-[#64605A] dark:text-[#9E9A93]">
                          {matched.slice(0, 3).map((t) => (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() => onSelectTagId(t.id)}
                              className="hover:text-[#1E3A8A] dark:hover:text-[#93C5FD] cursor-pointer"
                            >
                              #{t.name}
                            </button>
                          ))}
                        </div>

                        <div className="flex items-center gap-4">
                          <button
                            type="button"
                            onClick={() => onOpenArticle(article)}
                            className="text-[#1E3A8A] dark:text-[#93C5FD] hover:underline font-medium cursor-pointer"
                          >
                            阅读全文
                          </button>
                          <button
                            type="button"
                            onClick={() => onToggleOffline(article)}
                            className={`inline-flex items-center gap-1 cursor-pointer ${
                              isOffline
                                ? 'text-[#14532D] dark:text-[#86EFAC] font-medium'
                                : 'text-[#64605A] dark:text-[#9E9A93] hover:text-[#18181B] dark:hover:text-[#ECEAE4]'
                            }`}
                          >
                            {isOffline ? (
                              <BookmarkCheck className="h-3.5 w-3.5" aria-hidden="true" />
                            ) : (
                              <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            <span>{isOffline ? '已离线' : '离线保存'}</span>
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
