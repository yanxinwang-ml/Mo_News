import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import type {
  Article,
  CustomTag,
  LanguageFilter,
  NewsCategory,
} from '../types/news';
import { searchArticlesFullText } from '../utils/recommendation';
import { formatRelativeTimeZh } from '../utils/editorialAssets';

interface FullTextSearchModalProps {
  isOpen: boolean;
  articles: Article[];
  customTags: CustomTag[];
  manualTagsMap: Record<string, string[]>;
  offlineIds: Set<string>;
  recentSearches: string[];
  isOfflineEffective: boolean;
  onClose: () => void;
  onRecordSearch: (term: string) => void;
  onOpenArticle: (article: Article) => void;
}

const CATEGORIES: (NewsCategory | '全部')[] = ['全部', '头条', '科技', '财经', '国际', '科学', '文化'];

function HighlightedText({ text, query }: { text: string; query: string }) {
  const tokens = query
    .trim()
    .split(/[\s,，、]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  if (tokens.length === 0) return <>{text}</>;

  const escaped = tokens.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const regex = new RegExp(`(${escaped.join('|')})`, 'gi');
  const parts = text.split(regex);

  return (
    <>
      {parts.map((part, idx) => {
        const isMatch = tokens.some((tk) => tk.toLowerCase() === part.toLowerCase());
        return isMatch ? (
          <mark
            key={idx}
            className="bg-[#1E3A8A]/18 dark:bg-[#60A5FA]/28 text-[#18181B] dark:text-[#ECEAE4] px-0.5 rounded-xs"
          >
            {part}
          </mark>
        ) : (
          <span key={idx}>{part}</span>
        );
      })}
    </>
  );
}

export function FullTextSearchModal({
  isOpen,
  articles,
  customTags,
  manualTagsMap,
  offlineIds,
  recentSearches,
  isOfflineEffective,
  onClose,
  onRecordSearch,
  onOpenArticle,
}: FullTextSearchModalProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<NewsCategory | '全部'>('全部');
  const [language, setLanguage] = useState<LanguageFilter>('all');
  const [tagId, setTagId] = useState<string | 'all'>('all');
  const [offlineOnly, setOfflineOnly] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const timer = setTimeout(() => inputRef.current?.focus(), 40);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose]);

  const hits = useMemo(
    () =>
      searchArticlesFullText(
        articles,
        { query, category, language, tagId, offlineOnly },
        customTags,
        manualTagsMap,
        offlineIds
      ),
    [articles, query, category, language, tagId, offlineOnly, customTags, manualTagsMap, offlineIds]
  );

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="全文检索"
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 backdrop-blur-[2px] p-4 sm:p-8 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-3xl bg-[#FAF9F6] dark:bg-[#141418] border border-[#D8D1C5] dark:border-[#2E2E36] shadow-xl overflow-hidden my-4">
        {/* Search Input Header */}
        <div className="flex items-center gap-3 px-5 py-4 border-b border-[#E5E0D8] dark:border-[#2A2A30]">
          <Search
            className="h-5 w-5 text-[#1E3A8A] dark:text-[#60A5FA] shrink-0"
            aria-hidden="true"
          />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && query.trim()) {
                onRecordSearch(query.trim());
              }
            }}
            placeholder="全文检索标题、正文段落、媒体来源或标签（多词用空格分隔）…"
            className="flex-1 bg-transparent text-base text-[#18181B] dark:text-[#ECEAE4] placeholder:text-[#8A847C] focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="text-xs text-[#64605A] dark:text-[#9E9A93] hover:text-[#18181B] dark:hover:text-[#ECEAE4] cursor-pointer"
            >
              清空
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭检索"
            className="p-1 text-[#64605A] dark:text-[#9E9A93] hover:text-[#18181B] dark:hover:text-[#ECEAE4] cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Multi-Dimension Filter Controls */}
        <div className="px-5 py-3 bg-[#F5F2EB] dark:bg-[#19191F] border-b border-[#E5E0D8] dark:border-[#2A2A30] flex flex-wrap items-center gap-3 text-xs">
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as NewsCategory | '全部')}
            aria-label="按栏目筛选"
            className="rounded-sm border border-[#DFD9CE] dark:border-[#2E2E36] bg-[#FAF9F6] dark:bg-[#111113] px-2.5 py-1 text-[#18181B] dark:text-[#ECEAE4]"
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                栏目：{c}
              </option>
            ))}
          </select>

          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value as LanguageFilter)}
            aria-label="按语种筛选"
            className="rounded-sm border border-[#DFD9CE] dark:border-[#2E2E36] bg-[#FAF9F6] dark:bg-[#111113] px-2.5 py-1 text-[#18181B] dark:text-[#ECEAE4]"
          >
            <option value="all">语种：双语全部</option>
            <option value="zh">语种：中文</option>
            <option value="en">语种：国际英文</option>
          </select>

          <select
            value={tagId}
            onChange={(e) => setTagId(e.target.value)}
            aria-label="按自定义标签筛选"
            className="rounded-sm border border-[#DFD9CE] dark:border-[#2E2E36] bg-[#FAF9F6] dark:bg-[#111113] px-2.5 py-1 text-[#18181B] dark:text-[#ECEAE4]"
          >
            <option value="all">标签：全部</option>
            {customTags.map((t) => (
              <option key={t.id} value={t.id}>
                标签：{t.name}
              </option>
            ))}
          </select>

          <label className="inline-flex items-center gap-1.5 text-[#18181B] dark:text-[#ECEAE4] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={offlineOnly}
              onChange={(e) => setOfflineOnly(e.target.checked)}
              className="accent-[#1E3A8A] dark:accent-[#60A5FA]"
            />
            <span>仅搜离线书房</span>
          </label>

          <span className="ml-auto font-mono tabular-nums text-[#64605A] dark:text-[#9E9A93]">
            命中 {hits.length} 篇
          </span>
        </div>

        {/* Recent Searches Bar */}
        {recentSearches.length > 0 && (
          <div className="px-5 py-2.5 border-b border-[#E5E0D8] dark:border-[#2A2A30] flex flex-wrap items-center gap-2 text-xs">
            <span className="text-[#64605A] dark:text-[#9E9A93]">近期检索：</span>
            {recentSearches.slice(0, 6).map((term) => (
              <button
                key={term}
                type="button"
                onClick={() => setQuery(term)}
                className="text-[#18181B] dark:text-[#ECEAE4] hover:text-[#1E3A8A] dark:hover:text-[#93C5FD] underline decoration-[#D8D1C5] dark:decoration-[#3A3A44] underline-offset-4 cursor-pointer"
              >
                {term}
              </button>
            ))}
          </div>
        )}

        {/* Results List */}
        <div className="max-h-[60vh] overflow-y-auto divide-y divide-[#E5E0D8] dark:divide-[#2A2A30]">
          {hits.length === 0 ? (
            <div className="py-14 px-6 text-center">
              <p className="editorial-headline text-lg text-[#18181B] dark:text-[#ECEAE4]">
                本地新闻库中未找到匹配「{query}」的内容
              </p>
              <p className="mt-2 text-xs text-[#64605A] dark:text-[#9E9A93]">
                {isOfflineEffective
                  ? '当前处于离线模式，仅可检索本地缓存与离线书房文章。'
                  : '可尝试缩短关键词、放宽筛选条件，或在「订阅与标签」中添加更多相关 RSS 新闻源。'}
              </p>
            </div>
          ) : (
            hits.slice(0, 35).map((hit) => {
              const { article, matchedField, snippet } = hit;
              return (
                <div
                  key={article.id}
                  onClick={() => {
                    if (query.trim()) onRecordSearch(query.trim());
                    onClose();
                    onOpenArticle(article);
                  }}
                  className="px-5 py-4 hover:bg-[#F5F2EB] dark:hover:bg-[#1B1B21] transition-colors cursor-pointer"
                >
                  <div className="flex flex-wrap items-center gap-x-2 text-xs text-[#64605A] dark:text-[#9E9A93] mb-1">
                    <span className="font-medium text-[#1E3A8A] dark:text-[#60A5FA]">
                      {article.category}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{article.sourceName}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {formatRelativeTimeZh(article.publishedAt)}
                    </span>
                    {query.trim() && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>命中位置：{matchedField}</span>
                      </>
                    )}
                    {offlineIds.has(article.id) && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#14532D] dark:text-[#86EFAC]">已离线</span>
                      </>
                    )}
                  </div>

                  <h3 className="editorial-headline text-base sm:text-lg font-semibold text-[#18181B] dark:text-[#ECEAE4]">
                    <HighlightedText text={article.title} query={query} />
                  </h3>

                  <p className="mt-1 text-xs sm:text-sm leading-relaxed text-[#52525B] dark:text-[#A1A1AA] line-clamp-2">
                    <HighlightedText text={snippet} query={query} />
                  </p>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
