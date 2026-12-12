import { Bookmark, BookmarkCheck, RotateCcw, ThumbsUp, X } from 'lucide-react';
import type { Article, CustomTag, UserProfile } from '../types/news';
import type { RecommendedArticle } from '../utils/recommendation';
import { formatRelativeTimeZh } from '../utils/editorialAssets';
import { EditorialImage } from './EditorialImage';

interface ForYouViewProps {
  recommendations: RecommendedArticle[];
  profile: UserProfile;
  customTags: CustomTag[];
  offlineIds: Set<string>;
  onOpenArticle: (article: Article) => void;
  onToggleOffline: (article: Article) => void;
  onToggleLike: (article: Article) => void;
  onDismissArticle: (article: Article) => void;
  onResetProfile: () => void;
  onNavigateManage: () => void;
}

export function ForYouView({
  recommendations,
  profile,
  customTags,
  offlineIds,
  onOpenArticle,
  onToggleOffline,
  onToggleLike,
  onDismissArticle,
  onResetProfile,
  onNavigateManage,
}: ForYouViewProps) {
  const topCategories = Object.entries(profile.categoryScores)
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4);

  return (
    <div className="mx-auto max-w-[1280px] px-5 py-6 sm:px-8 sm:py-8">
      {/* Editorial Header */}
      <div className="border-b-2 border-[#18181B] dark:border-[#ECEAE4] pb-5 mb-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs tracking-wider text-[#64605A] dark:text-[#9E9A93] mb-1">
              本地隐私推荐引擎 · 实时动态重排
            </p>
            <h1 className="editorial-headline text-3xl sm:text-4xl font-bold text-[#18181B] dark:text-[#ECEAE4]">
              为你推荐
            </h1>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onNavigateManage}
              className="px-3.5 py-2 text-xs font-medium border border-[#DFD9CE] dark:border-[#2E2E36] text-[#18181B] dark:text-[#ECEAE4] rounded-sm hover:border-[#1E3A8A] dark:hover:border-[#60A5FA] transition-colors whitespace-nowrap cursor-pointer"
            >
              管理自定义标签权重
            </button>
            <button
              type="button"
              onClick={onResetProfile}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#64605A] dark:text-[#9E9A93] hover:text-[#18181B] dark:hover:text-[#ECEAE4] transition-colors whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>重置阅读画像</span>
            </button>
          </div>
        </div>

        {/* Local Interest Profile Strip */}
        <div className="mt-5 pt-4 border-t border-[#E5E0D8] dark:border-[#2A2A30] grid grid-cols-1 md:grid-cols-3 gap-6 text-xs">
          <div>
            <p className="text-[#64605A] dark:text-[#9E9A93] mb-1">当前关注标签</p>
            <p className="text-[#18181B] dark:text-[#ECEAE4] font-medium">
              {customTags.length > 0
                ? customTags.map((t) => `${t.name}（权重 ${t.weight}）`).join(' · ')
                : '尚未创建自定义标签'}
            </p>
          </div>
          <div>
            <p className="text-[#64605A] dark:text-[#9E9A93] mb-1">学习到的偏好栏目</p>
            <p className="text-[#18181B] dark:text-[#ECEAE4] font-medium">
              {topCategories.length > 0
                ? topCategories.map(([cat]) => cat).join(' · ')
                : '多阅读或点赞文章后将自动建立兴趣权重'}
            </p>
          </div>
          <div>
            <p className="text-[#64605A] dark:text-[#9E9A93] mb-1">本地阅读足迹</p>
            <p className="text-[#18181B] dark:text-[#ECEAE4] font-mono tabular-nums">
              已读 {profile.readArticleIds.length} 篇 · 喜欢 {profile.likedArticleIds.length} 篇 · 离线 {offlineIds.size} 篇
            </p>
          </div>
        </div>
      </div>

      {/* Recommendations List */}
      {recommendations.length === 0 ? (
        <div className="py-16 text-center border border-[#E5E0D8] dark:border-[#2A2A30] bg-[#F5F2EB]/60 dark:bg-[#16161A]">
          <p className="editorial-headline text-xl text-[#18181B] dark:text-[#ECEAE4]">
            暂无可推荐文章
          </p>
          <p className="mt-2 text-sm text-[#64605A] dark:text-[#9E9A93]">
            请先在顶部工具栏点击「实时刷新」获取最新公开 RSS 新闻流。
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[#E5E0D8] dark:divide-[#2A2A30]">
          {recommendations.slice(0, 30).map((item, idx) => {
            const { article, reason, matchedTags } = item;
            const isLiked = profile.likedArticleIds.includes(article.id);
            const isOffline = offlineIds.has(article.id);

            return (
              <article
                key={article.id}
                className="py-6 grid grid-cols-1 md:grid-cols-12 gap-6 items-start"
              >
                <div
                  className={`${
                    article.imageUrl ? 'md:col-span-8 lg:col-span-9' : 'md:col-span-12'
                  } flex flex-col justify-between`}
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-x-2 text-xs text-[#64605A] dark:text-[#9E9A93] mb-2">
                      <span className="font-mono tabular-nums text-[#1E3A8A] dark:text-[#60A5FA] font-semibold">
                        {String(idx + 1).padStart(2, '0')}.
                      </span>
                      <span className="font-medium text-[#1E3A8A] dark:text-[#93C5FD]">
                        {reason}
                      </span>
                    </div>

                    <h2
                      onClick={() => onOpenArticle(article)}
                      className="editorial-headline text-xl sm:text-2xl font-semibold leading-snug text-[#18181B] dark:text-[#ECEAE4] hover:text-[#1E3A8A] dark:hover:text-[#60A5FA] transition-colors cursor-pointer"
                    >
                      {article.title}
                    </h2>

                    <p className="mt-2 text-sm leading-relaxed text-[#52525B] dark:text-[#A1A1AA] line-clamp-3">
                      {article.excerpt}
                    </p>

                    <div className="mt-3 flex flex-wrap items-center gap-x-2 text-xs text-[#64605A] dark:text-[#9E9A93]">
                      <span>{article.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>{article.sourceName}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {formatRelativeTimeZh(article.publishedAt)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        约 {article.readingMinutes} 分钟阅读
                      </span>
                      {matchedTags.length > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{matchedTags.map((t) => `#${t.name}`).join(' ')}</span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-4 text-xs">
                    <button
                      type="button"
                      onClick={() => onOpenArticle(article)}
                      className="font-medium text-[#18181B] dark:text-[#ECEAE4] hover:text-[#1E3A8A] dark:hover:text-[#60A5FA] cursor-pointer"
                    >
                      阅读全文
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleLike(article)}
                      className={`inline-flex items-center gap-1 cursor-pointer transition-colors ${
                        isLiked
                          ? 'text-[#1E3A8A] dark:text-[#60A5FA] font-medium'
                          : 'text-[#64605A] dark:text-[#9E9A93] hover:text-[#18181B] dark:hover:text-[#ECEAE4]'
                      }`}
                    >
                      <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{isLiked ? '已喜欢' : '多推此类'}</span>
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
                      <span>{isOffline ? '已离线' : '离线保存'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDismissArticle(article)}
                      className="inline-flex items-center gap-1 text-[#64605A] dark:text-[#9E9A93] hover:text-[#9A3412] dark:hover:text-[#FDBA74] cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>不感兴趣</span>
                    </button>
                  </div>
                </div>

                {article.imageUrl && (
                  <div
                    onClick={() => onOpenArticle(article)}
                    className="md:col-span-4 lg:col-span-3 overflow-hidden cursor-pointer group"
                  >
                    <EditorialImage
                      src={article.imageUrl}
                      alt={article.title}
                      category={article.category}
                      sourceName={article.sourceName}
                      className="w-full aspect-4/3 transition-transform duration-300 group-hover:scale-[1.02]"
                    />
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
