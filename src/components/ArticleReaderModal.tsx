import { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  ExternalLink,
  RefreshCw,
  ThumbsUp,
  X,
} from 'lucide-react';
import type {
  Article,
  CustomTag,
  ReadingFontFamily,
  ReadingFontSize,
} from '../types/news';
import {
  formatRelativeTimeZh,
  safeExternalHref,
} from '../utils/editorialAssets';
import { EditorialImage } from './EditorialImage';

interface ArticleReaderModalProps {
  article: Article;
  isFetchingFullText: boolean;
  fullTextNotice: string | null;
  isOfflineSaved: boolean;
  isLiked: boolean;
  isOfflineEffective: boolean;
  customTags: CustomTag[];
  matchedTagIds: string[];
  manualTagIds: string[];
  fontSize: ReadingFontSize;
  fontFamily: ReadingFontFamily;
  onChangeFontSize: (s: ReadingFontSize) => void;
  onChangeFontFamily: (f: ReadingFontFamily) => void;
  onClose: () => void;
  onFetchFullText: (article: Article) => void;
  onToggleOffline: (article: Article) => void;
  onToggleLike: (article: Article) => void;
  onToggleManualTag: (articleId: string, tagId: string) => void;
}

const FONT_SIZE_CLASS: Record<ReadingFontSize, string> = {
  sm: 'text-[15px] leading-[1.82]',
  md: 'text-[17px] leading-[1.88]',
  lg: 'text-[19px] leading-[1.92]',
};

export function ArticleReaderModal({
  article,
  isFetchingFullText,
  fullTextNotice,
  isOfflineSaved,
  isLiked,
  isOfflineEffective,
  customTags,
  matchedTagIds,
  manualTagIds,
  fontSize,
  fontFamily,
  onChangeFontSize,
  onChangeFontFamily,
  onClose,
  onFetchFullText,
  onToggleOffline,
  onToggleLike,
  onToggleManualTag,
}: ArticleReaderModalProps) {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = '';
    };
  }, [onClose]);

  function handleScroll() {
    const el = scrollContainerRef.current;
    if (!el) return;
    const maxScroll = el.scrollHeight - el.clientHeight;
    if (maxScroll <= 0) {
      setProgress(100);
      return;
    }
    setProgress(Math.min(100, Math.round((el.scrollTop / maxScroll) * 100)));
  }

  const externalUrl = safeExternalHref(article.url);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={article.title}
      className="fixed inset-0 z-50 flex flex-col bg-[#FAF9F6] dark:bg-[#111113] text-[#18181B] dark:text-[#ECEAE4]"
    >
      {/* Reading Progress Hairline */}
      <div className="h-[2px] w-full bg-[#E5E0D8] dark:bg-[#2A2A30] shrink-0">
        <div
          className="h-full bg-[#1E3A8A] dark:bg-[#60A5FA] transition-[width] duration-150"
          style={{ width: `${progress}%` }}
        />
      </div>

      {/* Reader Top Action Bar */}
      <div className="shrink-0 border-b border-[#E5E0D8] dark:border-[#2A2A30] bg-[#FAF9F6]/95 dark:bg-[#111113]/95">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-4 px-5 py-3 sm:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#64605A] dark:text-[#9E9A93] hover:text-[#18181B] dark:hover:text-[#ECEAE4] cursor-pointer whitespace-nowrap shrink-0"
            >
              <X className="h-4 w-4" aria-hidden="true" />
              <span>返回版面</span>
            </button>
            <span className="text-[#D8D1C5] dark:text-[#32323B]" aria-hidden="true">
              |
            </span>
            <span className="text-xs text-[#64605A] dark:text-[#9E9A93] truncate">
              {article.sourceName} · {article.category}
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Font Size & Family Controls */}
            <div className="hidden sm:inline-flex items-center rounded-sm border border-[#DFD9CE] dark:border-[#2E2E36] p-0.5 text-xs">
              {(['sm', 'md', 'lg'] as ReadingFontSize[]).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => onChangeFontSize(sz)}
                  className={`px-2 py-1 rounded-xs cursor-pointer ${
                    fontSize === sz
                      ? 'bg-[#18181B] dark:bg-[#ECEAE4] text-[#FAF9F6] dark:text-[#111113] font-medium'
                      : 'text-[#64605A] dark:text-[#9E9A93]'
                  }`}
                >
                  {sz === 'sm' ? '小' : sz === 'md' ? '中' : '大'}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() =>
                onChangeFontFamily(fontFamily === 'serif' ? 'sans' : 'serif')
              }
              className="hidden sm:inline-flex px-2.5 py-1.5 text-xs border border-[#DFD9CE] dark:border-[#2E2E36] rounded-sm text-[#64605A] dark:text-[#9E9A93] hover:text-[#18181B] dark:hover:text-[#ECEAE4] cursor-pointer whitespace-nowrap"
            >
              {fontFamily === 'serif' ? '衬线纸感' : '清晰无衬线'}
            </button>

            <button
              type="button"
              onClick={() => onToggleLike(article)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs border rounded-sm cursor-pointer whitespace-nowrap ${
                isLiked
                  ? 'border-[#1E3A8A] dark:border-[#60A5FA] text-[#1E3A8A] dark:text-[#93C5FD]'
                  : 'border-[#DFD9CE] dark:border-[#2E2E36] text-[#64605A] dark:text-[#9E9A93]'
              }`}
            >
              <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden md:inline">{isLiked ? '已喜欢' : '喜欢'}</span>
            </button>

            <button
              type="button"
              onClick={() => onToggleOffline(article)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border rounded-sm cursor-pointer whitespace-nowrap ${
                isOfflineSaved
                  ? 'border-[#14532D]/50 dark:border-[#4ADE80]/50 bg-[#14532D]/8 dark:bg-[#4ADE80]/12 text-[#14532D] dark:text-[#86EFAC]'
                  : 'border-[#18181B] dark:border-[#ECEAE4] bg-[#18181B] dark:bg-[#ECEAE4] text-[#FAF9F6] dark:text-[#111113]'
              }`}
            >
              {isOfflineSaved ? (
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
      </div>

      {/* Main Asymmetric Reading Body */}
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto"
      >
        <div className="mx-auto max-w-[1200px] px-5 py-8 sm:px-8 sm:py-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
            {/* LEFT 8 COLS: Editorial Prose Column */}
            <article className="lg:col-span-8 max-w-[68ch]">
              <header className="pb-6 mb-8 border-b border-[#E5E0D8] dark:border-[#2A2A30]">
                <div className="flex flex-wrap items-center gap-x-2 text-xs text-[#64605A] dark:text-[#9E9A93] mb-3">
                  <span className="font-semibold text-[#1E3A8A] dark:text-[#60A5FA]">
                    {article.category}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{article.sourceName}</span>
                  {article.author && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>作者：{article.author}</span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {formatRelativeTimeZh(article.publishedAt)}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    约 {article.readingMinutes} 分钟阅读
                  </span>
                </div>

                <h1 className="editorial-headline text-3xl sm:text-[2.35rem] font-bold leading-[1.28] text-[#18181B] dark:text-[#ECEAE4]">
                  {article.title}
                </h1>

                <div className="mt-5 flex flex-wrap items-center gap-4 text-xs">
                  {externalUrl && (
                    <a
                      href={externalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[#1E3A8A] dark:text-[#93C5FD] hover:underline"
                    >
                      <span>访问原始出处</span>
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  )}

                  {externalUrl && !article.fullContentFetched && !isOfflineEffective && (
                    <button
                      type="button"
                      onClick={() => onFetchFullText(article)}
                      disabled={isFetchingFullText}
                      className="inline-flex items-center gap-1 text-[#64605A] dark:text-[#9E9A93] hover:text-[#18181B] dark:hover:text-[#ECEAE4] disabled:opacity-50 cursor-pointer"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${isFetchingFullText ? 'animate-spin' : ''}`}
                        aria-hidden="true"
                      />
                      <span>{isFetchingFullText ? '正在抓取完整正文…' : '抓取原文完整正文'}</span>
                    </button>
                  )}
                </div>

                {fullTextNotice && (
                  <p className="mt-2.5 text-xs text-[#64605A] dark:text-[#9E9A93]">
                    {fullTextNotice}
                  </p>
                )}
              </header>

              {/* Editorial Hero Photo + Figure Caption (only when article has a real cover image) */}
              {article.imageUrl && (
                <figure className="mb-8">
                  <EditorialImage
                    src={article.imageUrl}
                    alt={article.title}
                    category={article.category}
                    sourceName={article.sourceName}
                    className="w-full aspect-16/10"
                  />
                  <figcaption className="mt-2.5 text-xs font-serif italic text-[#64605A] dark:text-[#9E9A93]">
                    图 — {article.sourceName} 原文配图
                  </figcaption>
                </figure>
              )}

              {/* Clean Sanitized Editorial Paragraphs */}
              <div
                className={`space-y-5 text-[#27272A] dark:text-[#DEDAD2] ${FONT_SIZE_CLASS[fontSize]} ${
                  fontFamily === 'serif' ? 'editorial-prose-serif' : 'editorial-prose-sans'
                }`}
              >
                {article.paragraphs.map((para, index) => (
                  <p
                    key={index}
                    className={
                      index === 0 && article.language === 'en'
                        ? 'first-letter:float-left first-letter:mr-3 first-letter:mt-1 first-letter:font-serif first-letter:text-5xl first-letter:font-bold first-letter:leading-none first-letter:text-[#18181B] dark:first-letter:text-[#ECEAE4]'
                        : ''
                    }
                  >
                    {para}
                  </p>
                ))}
              </div>
            </article>

            {/* RIGHT 4 COLS: Margin Rail (Article Archive Info + Custom Tags) */}
            <aside className="lg:col-span-4 lg:sticky lg:top-8 space-y-6">
              {/* Article Metadata & Offline Archive Box */}
              <div className="border border-[#DFD9CE] dark:border-[#2E2E36] bg-[#F5F2EB] dark:bg-[#17171C] p-5">
                <h2 className="editorial-headline text-base font-bold text-[#18181B] dark:text-[#ECEAE4] pb-3 mb-4 border-b border-[#E5E0D8] dark:border-[#2A2A30]">
                  报道档案与离线阅读
                </h2>
                <dl className="space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[#64605A] dark:text-[#9E9A93]">来源媒体</dt>
                    <dd className="font-medium text-[#18181B] dark:text-[#ECEAE4]">{article.sourceName}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[#64605A] dark:text-[#9E9A93]">所属栏目</dt>
                    <dd className="font-medium text-[#18181B] dark:text-[#ECEAE4]">
                      {article.category} · {article.language === 'en' ? '国际英文' : '中文'}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[#64605A] dark:text-[#9E9A93]">正文规模</dt>
                    <dd className="font-mono tabular-nums text-[#18181B] dark:text-[#ECEAE4]">
                      {article.paragraphs.length} 段 · 约 {article.readingMinutes} 分钟
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[#64605A] dark:text-[#9E9A93]">离线状态</dt>
                    <dd
                      className={
                        isOfflineSaved
                          ? 'font-medium text-[#14532D] dark:text-[#86EFAC]'
                          : 'text-[#64605A] dark:text-[#9E9A93]'
                      }
                    >
                      {isOfflineSaved ? '已存入本地离线书房' : '尚未离线保存'}
                    </dd>
                  </div>
                </dl>

                <button
                  type="button"
                  onClick={() => onToggleOffline(article)}
                  className={`mt-4 w-full py-2 px-4 text-xs font-medium rounded-sm border transition-colors cursor-pointer ${
                    isOfflineSaved
                      ? 'border-[#14532D]/40 dark:border-[#4ADE80]/40 text-[#14532D] dark:text-[#86EFAC] hover:bg-[#14532D]/8'
                      : 'border-[#18181B] dark:border-[#ECEAE4] bg-[#18181B] dark:bg-[#ECEAE4] text-[#FAF9F6] dark:text-[#111113] hover:opacity-90'
                  }`}
                >
                  {isOfflineSaved ? '从离线书房移除' : '保存全文至离线书房'}
                </button>
              </div>

              {/* Manual Custom Tag Assignment */}
              <div className="border border-[#E5E0D8] dark:border-[#2A2A30] p-5">
                <h3 className="text-xs font-semibold text-[#18181B] dark:text-[#ECEAE4] mb-2">
                  本文自定义标签
                </h3>
                <p className="text-xs text-[#64605A] dark:text-[#9E9A93] mb-3">
                  点击标签可手动归类本文，并即时同步至全文搜索与个性化推荐。
                </p>
                {customTags.length === 0 ? (
                  <p className="text-xs text-[#64605A] dark:text-[#9E9A93]">
                    暂未创建自定义标签，可在「订阅与标签」页添加。
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {customTags.map((tag) => {
                      const isActive = matchedTagIds.includes(tag.id);
                      const isManual = manualTagIds.includes(tag.id);
                      return (
                        <button
                          key={tag.id}
                          type="button"
                          onClick={() => onToggleManualTag(article.id, tag.id)}
                          className={`px-2.5 py-1 text-xs rounded-xs border transition-colors cursor-pointer ${
                            isActive
                              ? 'border-[#1E3A8A] dark:border-[#60A5FA] bg-[#1E3A8A]/10 dark:bg-[#60A5FA]/15 text-[#1E3A8A] dark:text-[#93C5FD] font-medium'
                              : 'border-[#DFD9CE] dark:border-[#2E2E36] text-[#64605A] dark:text-[#9E9A93] hover:text-[#18181B] dark:hover:text-[#ECEAE4]'
                          }`}
                        >
                          {tag.name}
                          {isManual ? ' ✓' : ''}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </aside>
          </div>
        </div>
      </div>
    </div>
  );
}
