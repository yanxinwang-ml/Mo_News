import { useMemo, useState } from 'react';
import { BookOpen, Search, Trash2, WifiOff } from 'lucide-react';
import type { Article, OfflineRecord } from '../types/news';
import { formatBytes, formatRelativeTimeZh } from '../utils/editorialAssets';

interface OfflineLibraryViewProps {
  records: OfflineRecord[];
  isOfflineEffective: boolean;
  onOpenArticle: (article: Article) => void;
  onRemoveOffline: (articleId: string) => void;
  onClearAllOffline: () => void;
  onNavigateFrontpage: () => void;
}

export function OfflineLibraryView({
  records,
  isOfflineEffective,
  onOpenArticle,
  onRemoveOffline,
  onClearAllOffline,
  onNavigateFrontpage,
}: OfflineLibraryViewProps) {
  const [filterQuery, setFilterQuery] = useState('');

  const totalBytes = useMemo(
    () => records.reduce((sum, r) => sum + (r.byteSize || 0), 0),
    [records]
  );

  const filteredRecords = useMemo(() => {
    const q = filterQuery.trim().toLowerCase();
    if (!q) return records;
    return records.filter(({ article }) => {
      const text = `${article.title} ${article.excerpt} ${article.paragraphs.join(' ')} ${article.sourceName}`.toLowerCase();
      return text.includes(q);
    });
  }, [records, filterQuery]);

  return (
    <div className="mx-auto max-w-[1280px] px-5 py-6 sm:px-8 sm:py-8">
      <div className="border-b-2 border-[#18181B] dark:border-[#ECEAE4] pb-5 mb-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs tracking-wider text-[#64605A] dark:text-[#9E9A93] mb-1">
              IndexedDB 本地全文快照 · 断网可用
            </p>
            <h1 className="editorial-headline text-3xl sm:text-4xl font-bold text-[#18181B] dark:text-[#ECEAE4]">
              离线书房
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-[#64605A] dark:text-[#9E9A93]">
            <span className="font-mono tabular-nums">
              已存 {records.length} 篇 · 占用 {formatBytes(totalBytes)}
            </span>
            {records.length > 0 && (
              <button
                type="button"
                onClick={onClearAllOffline}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#DFD9CE] dark:border-[#2E2E36] rounded-sm text-[#9A3412] dark:text-[#FDBA74] hover:border-[#9A3412] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>清空书房</span>
              </button>
            )}
          </div>
        </div>

        {records.length > 0 && (
          <div className="mt-5 pt-4 border-t border-[#E5E0D8] dark:border-[#2A2A30] flex flex-wrap items-center justify-between gap-4">
            <div className="relative flex-1 min-w-[240px] max-w-md">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#64605A] dark:text-[#9E9A93]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={filterQuery}
                onChange={(e) => setFilterQuery(e.target.value)}
                placeholder="在已离线保存的全文中检索…"
                className="w-full rounded-sm border border-[#DFD9CE] dark:border-[#2E2E36] bg-[#FAF9F6] dark:bg-[#111113] pl-9 pr-3 py-2 text-sm text-[#18181B] dark:text-[#ECEAE4] placeholder:text-[#8A847C] focus:outline-none focus:border-[#1E3A8A] dark:focus:border-[#60A5FA]"
              />
            </div>

            {isOfflineEffective && (
              <div className="inline-flex items-center gap-1.5 text-xs text-[#9A3412] dark:text-[#FDBA74]">
                <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
                <span>离线模式运行中，以下所有文章均可随时无网阅读</span>
              </div>
            )}
          </div>
        )}
      </div>

      {records.length === 0 ? (
        <div className="py-20 text-center border border-[#E5E0D8] dark:border-[#2A2A30] bg-[#F5F2EB]/60 dark:bg-[#16161A] px-6">
          <BookOpen
            className="mx-auto h-8 w-8 text-[#64605A] dark:text-[#9E9A93] mb-3"
            aria-hidden="true"
          />
          <p className="editorial-headline text-xl text-[#18181B] dark:text-[#ECEAE4]">
            离线书房尚无藏文
          </p>
          <p className="mt-2 text-sm text-[#64605A] dark:text-[#9E9A93] max-w-md mx-auto">
            在任意新闻条目或阅读页点击「离线保存」，或在头条页点击「一键离线缓存」，即可将完整清洗后的正文保存到本地设备。
          </p>
          <button
            type="button"
            onClick={onNavigateFrontpage}
            className="mt-6 px-4 py-2 text-xs font-medium bg-[#18181B] dark:bg-[#ECEAE4] text-[#FAF9F6] dark:text-[#111113] rounded-sm cursor-pointer"
          >
            前往头条精选
          </button>
        </div>
      ) : filteredRecords.length === 0 ? (
        <div className="py-16 text-center text-sm text-[#64605A] dark:text-[#9E9A93]">
          未在离线书房中找到包含「{filterQuery}」的文章。
        </div>
      ) : (
        <div className="divide-y divide-[#E5E0D8] dark:divide-[#2A2A30]">
          {filteredRecords.map((record) => {
            const { article } = record;
            return (
              <article
                key={record.articleId}
                className="py-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
              >
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 text-xs text-[#64605A] dark:text-[#9E9A93] mb-1.5">
                    <span className="font-medium text-[#1E3A8A] dark:text-[#60A5FA]">
                      {article.category}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{article.sourceName}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      保存于 {formatRelativeTimeZh(record.savedAt)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {article.paragraphs.length} 段正文 / {formatBytes(record.byteSize)}
                    </span>
                  </div>

                  <h2
                    onClick={() => onOpenArticle(article)}
                    className="editorial-headline text-xl font-semibold text-[#18181B] dark:text-[#ECEAE4] hover:text-[#1E3A8A] dark:hover:text-[#60A5FA] transition-colors cursor-pointer"
                  >
                    {article.title}
                  </h2>

                  <p className="mt-1.5 text-sm leading-relaxed text-[#52525B] dark:text-[#A1A1AA] line-clamp-2">
                    {article.excerpt}
                  </p>
                </div>

                <div className="flex items-center gap-3 shrink-0 pt-1">
                  <button
                    type="button"
                    onClick={() => onOpenArticle(article)}
                    className="px-3.5 py-1.5 text-xs font-medium bg-[#18181B] dark:bg-[#ECEAE4] text-[#FAF9F6] dark:text-[#111113] rounded-sm cursor-pointer whitespace-nowrap"
                  >
                    离线阅读
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveOffline(record.articleId)}
                    aria-label={`移除 ${article.title}`}
                    className="p-2 text-[#64605A] dark:text-[#9E9A93] hover:text-[#9A3412] dark:hover:text-[#FDBA74] transition-colors cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
