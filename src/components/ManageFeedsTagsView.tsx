import { useState } from 'react';
import { Check, Plus, Rss, Tag, Trash2 } from 'lucide-react';
import type {
  Article,
  CustomTag,
  NewsCategory,
  NewsLanguage,
  NewsSourceConfig,
} from '../types/news';
import { computeMatchedTags } from '../utils/recommendation';

interface ManageFeedsTagsViewProps {
  customTags: CustomTag[];
  sources: NewsSourceConfig[];
  articles: Article[];
  manualTagsMap: Record<string, string[]>;
  refreshMinutes: number;
  isOfflineEffective: boolean;
  onAddTag: (tag: Omit<CustomTag, 'id' | 'createdAt'>) => void;
  onUpdateTagWeight: (tagId: string, weight: number) => void;
  onDeleteTag: (tagId: string) => void;
  onToggleSource: (sourceId: string) => void;
  onAddSource: (source: Omit<NewsSourceConfig, 'id' | 'enabled' | 'isCustom'>) => void;
  onDeleteSource: (sourceId: string) => void;
  onChangeRefreshMinutes: (minutes: number) => void;
  onFilterByTag: (tagId: string) => void;
}

const CATEGORIES: NewsCategory[] = ['头条', '科技', '财经', '国际', '科学', '文化'];
const REFRESH_OPTIONS = [
  { value: 0, label: '仅手动刷新' },
  { value: 3, label: '每 3 分钟' },
  { value: 5, label: '每 5 分钟' },
  { value: 10, label: '每 10 分钟' },
  { value: 15, label: '每 15 分钟' },
];
const TAG_COLORS = ['#1E3A8A', '#14532D', '#78350F', '#3730A3', '#7C2D12', '#155E75'];

export function ManageFeedsTagsView({
  customTags,
  sources,
  articles,
  manualTagsMap,
  refreshMinutes,
  isOfflineEffective,
  onAddTag,
  onUpdateTagWeight,
  onDeleteTag,
  onToggleSource,
  onAddSource,
  onDeleteSource,
  onChangeRefreshMinutes,
  onFilterByTag,
}: ManageFeedsTagsViewProps) {
  // New Custom Tag form state
  const [tagName, setTagName] = useState('');
  const [tagKeywords, setTagKeywords] = useState('');
  const [tagWeight, setTagWeight] = useState(4);
  const [tagColor, setTagColor] = useState(TAG_COLORS[0]);
  const [tagError, setTagError] = useState<string | null>(null);

  // New Custom RSS form state
  const [rssUrl, setRssUrl] = useState('');
  const [rssName, setRssName] = useState('');
  const [rssCategory, setRssCategory] = useState<NewsCategory>('科技');
  const [rssLanguage, setRssLanguage] = useState<NewsLanguage>('zh');
  const [rssValidating, setRssValidating] = useState(false);
  const [rssStatus, setRssStatus] = useState<{ type: 'error' | 'ok'; text: string } | null>(null);

  function handleCreateTag(e: React.FormEvent) {
    e.preventDefault();
    const cleanName = tagName.trim();
    const keywords = tagKeywords
      .split(/[,，、\s]+/)
      .map((k) => k.trim())
      .filter((k) => k.length >= 2);

    if (!cleanName) {
      setTagError('请输入标签名称。');
      return;
    }
    if (customTags.some((t) => t.name === cleanName)) {
      setTagError('已存在同名标签。');
      return;
    }

    onAddTag({
      name: cleanName,
      keywords: keywords.length > 0 ? keywords : [cleanName],
      accentColor: tagColor,
      weight: tagWeight,
    });
    setTagName('');
    setTagKeywords('');
    setTagWeight(4);
    setTagError(null);
  }

  async function handleValidateAndAddFeed(e: React.FormEvent) {
    e.preventDefault();
    const trimmedUrl = rssUrl.trim();
    if (!trimmedUrl) {
      setRssStatus({ type: 'error', text: '请输入公开的 RSS 或 Atom 订阅链接（https://...）。' });
      return;
    }
    if (sources.some((s) => s.url === trimmedUrl)) {
      setRssStatus({ type: 'error', text: '该 RSS 链接已在订阅列表中。' });
      return;
    }
    if (isOfflineEffective) {
      setRssStatus({ type: 'error', text: '当前处于离线状态，请联网后再验证并添加新订阅源。' });
      return;
    }

    setRssValidating(true);
    setRssStatus(null);
    try {
      const resp = await fetch('/api/validate-feed', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: trimmedUrl }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || '无法解析该订阅源');
      }
      onAddSource({
        name: rssName.trim() || data.title || '自定义订阅源',
        url: trimmedUrl,
        category: rssCategory,
        language: rssLanguage,
        description: data.description || `自定义 RSS 订阅（检测 ${data.itemCount} 篇条目）`,
      });
      setRssUrl('');
      setRssName('');
      setRssStatus({
        type: 'ok',
        text: `已成功添加「${rssName.trim() || data.title}」（检测到 ${data.itemCount} 篇条目），正在同步最新内容。`,
      });
    } catch (err) {
      setRssStatus({
        type: 'error',
        text: err instanceof Error ? err.message : '验证订阅源失败。',
      });
    } finally {
      setRssValidating(false);
    }
  }

  return (
    <div className="mx-auto max-w-[1280px] px-5 py-6 sm:px-8 sm:py-8">
      <div className="border-b-2 border-[#18181B] dark:border-[#ECEAE4] pb-5 mb-10">
        <p className="text-xs tracking-wider text-[#64605A] dark:text-[#9E9A93] mb-1">
          个性编排中心 · 本地持久化存储
        </p>
        <h1 className="editorial-headline text-3xl sm:text-4xl font-bold text-[#18181B] dark:text-[#ECEAE4]">
          订阅与自定义标签
        </h1>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
        {/* LEFT COLUMN: Custom News Tags */}
        <section className="lg:col-span-5 space-y-6">
          <div className="flex items-center gap-2 border-b border-[#E5E0D8] dark:border-[#2A2A30] pb-3">
            <Tag className="h-4 w-4 text-[#1E3A8A] dark:text-[#60A5FA]" aria-hidden="true" />
            <h2 className="editorial-headline text-xl font-bold text-[#18181B] dark:text-[#ECEAE4]">
              自定义新闻标签
            </h2>
          </div>

          <p className="text-sm leading-relaxed text-[#52525B] dark:text-[#A1A1AA]">
            创建专属主题标签与自动匹配关键词，系统将实时为符合条件的新闻自动打标，并按权重提升其在「为你推荐」中的排序。
          </p>

          {/* Create Tag Form */}
          <form
            onSubmit={handleCreateTag}
            className="p-5 border border-[#E5E0D8] dark:border-[#2A2A30] bg-[#F5F2EB]/70 dark:bg-[#16161A] space-y-4"
          >
            <div>
              <label
                htmlFor="tag-name-input"
                className="block text-xs font-medium text-[#18181B] dark:text-[#ECEAE4] mb-1.5"
              >
                标签名称
              </label>
              <input
                id="tag-name-input"
                type="text"
                value={tagName}
                onChange={(e) => setTagName(e.target.value)}
                placeholder="例如：半导体、出海商业、设计趋势"
                className="w-full rounded-sm border border-[#DFD9CE] dark:border-[#2E2E36] bg-[#FAF9F6] dark:bg-[#111113] px-3 py-2 text-sm text-[#18181B] dark:text-[#ECEAE4] focus:outline-none focus:border-[#1E3A8A] dark:focus:border-[#60A5FA]"
              />
            </div>

            <div>
              <label
                htmlFor="tag-kw-input"
                className="block text-xs font-medium text-[#18181B] dark:text-[#ECEAE4] mb-1.5"
              >
                自动匹配关键词（逗号或空格分隔）
              </label>
              <input
                id="tag-kw-input"
                type="text"
                value={tagKeywords}
                onChange={(e) => setTagKeywords(e.target.value)}
                placeholder="例如：芯片, 光刻机, NVIDIA, TSMC, GPU"
                className="w-full rounded-sm border border-[#DFD9CE] dark:border-[#2E2E36] bg-[#FAF9F6] dark:bg-[#111113] px-3 py-2 text-sm text-[#18181B] dark:text-[#ECEAE4] focus:outline-none focus:border-[#1E3A8A] dark:focus:border-[#60A5FA]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <span className="block text-xs font-medium text-[#18181B] dark:text-[#ECEAE4] mb-1.5">
                  推荐权重（{tagWeight} / 5）
                </span>
                <input
                  type="range"
                  min={1}
                  max={5}
                  value={tagWeight}
                  onChange={(e) => setTagWeight(Number(e.target.value))}
                  aria-label="推荐权重"
                  className="w-32 accent-[#1E3A8A] dark:accent-[#60A5FA]"
                />
              </div>

              <div>
                <span className="block text-xs font-medium text-[#18181B] dark:text-[#ECEAE4] mb-1.5">
                  标识色
                </span>
                <div className="flex items-center gap-2">
                  {TAG_COLORS.map((color) => (
                    <button
                      key={color}
                      type="button"
                      onClick={() => setTagColor(color)}
                      aria-label={`选择颜色 ${color}`}
                      className={`h-5 w-5 rounded-xs flex items-center justify-center cursor-pointer ${
                        tagColor === color ? 'ring-2 ring-offset-2 ring-[#18181B] dark:ring-[#ECEAE4] dark:ring-offset-[#16161A]' : ''
                      }`}
                      style={{ backgroundColor: color }}
                    >
                      {tagColor === color && <Check className="h-3 w-3 text-white" />}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {tagError && (
              <p className="text-xs text-[#9A3412] dark:text-[#FDBA74]">{tagError}</p>
            )}

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-medium bg-[#18181B] dark:bg-[#ECEAE4] text-[#FAF9F6] dark:text-[#111113] rounded-sm hover:bg-[#2E2E33] dark:hover:bg-white transition-colors cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>创建自定义标签</span>
            </button>
          </form>

          {/* Existing Tags List */}
          <div className="divide-y divide-[#E5E0D8] dark:divide-[#2A2A30] border-t border-[#E5E0D8] dark:border-[#2A2A30]">
            {customTags.map((tag) => {
              const matchCount = articles.filter((a) =>
                computeMatchedTags(a, [tag], manualTagsMap[a.id]).length > 0
              ).length;

              return (
                <div key={tag.id} className="py-4 flex items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span
                        className="inline-block h-2.5 w-2.5 rounded-xs shrink-0"
                        style={{ backgroundColor: tag.accentColor }}
                        aria-hidden="true"
                      />
                      <button
                        type="button"
                        onClick={() => onFilterByTag(tag.id)}
                        className="font-semibold text-sm text-[#18181B] dark:text-[#ECEAE4] hover:text-[#1E3A8A] dark:hover:text-[#60A5FA] cursor-pointer"
                      >
                        {tag.name}
                      </button>
                      <span className="text-xs font-mono tabular-nums text-[#64605A] dark:text-[#9E9A93]">
                        · 当前命中 {matchCount} 篇
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#64605A] dark:text-[#9E9A93] break-words">
                      关键词：{tag.keywords.join(' / ')}
                    </p>
                    <div className="mt-2 flex items-center gap-2 text-xs text-[#64605A] dark:text-[#9E9A93]">
                      <span>推荐权重：</span>
                      {[1, 2, 3, 4, 5].map((w) => (
                        <button
                          key={w}
                          type="button"
                          onClick={() => onUpdateTagWeight(tag.id, w)}
                          className={`px-1.5 py-0.5 font-mono tabular-nums rounded-xs cursor-pointer ${
                            tag.weight === w
                              ? 'bg-[#1E3A8A] dark:bg-[#60A5FA] text-white dark:text-[#111113] font-medium'
                              : 'hover:bg-[#E5E0D8] dark:hover:bg-[#2A2A30]'
                          }`}
                        >
                          {w}
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onDeleteTag(tag.id)}
                    aria-label={`删除标签 ${tag.name}`}
                    className="p-1.5 text-[#64605A] dark:text-[#9E9A93] hover:text-[#9A3412] dark:hover:text-[#FDBA74] cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* RIGHT COLUMN: RSS Subscriptions & Auto-Refresh Cadence */}
        <section className="lg:col-span-7 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E0D8] dark:border-[#2A2A30] pb-3">
            <div className="flex items-center gap-2">
              <Rss className="h-4 w-4 text-[#1E3A8A] dark:text-[#60A5FA]" aria-hidden="true" />
              <h2 className="editorial-headline text-xl font-bold text-[#18181B] dark:text-[#ECEAE4]">
                实时新闻源与同步频率
              </h2>
            </div>

            <div className="flex items-center gap-2 text-xs">
              <label htmlFor="refresh-cadence" className="text-[#64605A] dark:text-[#9E9A93]">
                后台自动抓取：
              </label>
              <select
                id="refresh-cadence"
                value={refreshMinutes}
                onChange={(e) => onChangeRefreshMinutes(Number(e.target.value))}
                className="rounded-sm border border-[#DFD9CE] dark:border-[#2E2E36] bg-[#FAF9F6] dark:bg-[#111113] px-2.5 py-1 text-xs text-[#18181B] dark:text-[#ECEAE4]"
              >
                {REFRESH_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Add Custom RSS Form */}
          <form
            onSubmit={handleValidateAndAddFeed}
            className="p-5 border border-[#E5E0D8] dark:border-[#2A2A30] bg-[#F5F2EB]/70 dark:bg-[#16161A] space-y-4"
          >
            <p className="text-xs font-medium text-[#18181B] dark:text-[#ECEAE4]">
              添加自定义 RSS / Atom 新闻源
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <input
                type="url"
                value={rssUrl}
                onChange={(e) => setRssUrl(e.target.value)}
                placeholder="https://example.com/feed.xml"
                aria-label="RSS 订阅链接"
                className="sm:col-span-7 rounded-sm border border-[#DFD9CE] dark:border-[#2E2E36] bg-[#FAF9F6] dark:bg-[#111113] px-3 py-2 text-sm text-[#18181B] dark:text-[#ECEAE4] focus:outline-none focus:border-[#1E3A8A] dark:focus:border-[#60A5FA]"
              />
              <input
                type="text"
                value={rssName}
                onChange={(e) => setRssName(e.target.value)}
                placeholder="媒体名称（可选，自动识别）"
                aria-label="媒体名称"
                className="sm:col-span-5 rounded-sm border border-[#DFD9CE] dark:border-[#2E2E36] bg-[#FAF9F6] dark:bg-[#111113] px-3 py-2 text-sm text-[#18181B] dark:text-[#ECEAE4] focus:outline-none focus:border-[#1E3A8A] dark:focus:border-[#60A5FA]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <select
                  value={rssCategory}
                  onChange={(e) => setRssCategory(e.target.value as NewsCategory)}
                  aria-label="订阅栏目分类"
                  className="rounded-sm border border-[#DFD9CE] dark:border-[#2E2E36] bg-[#FAF9F6] dark:bg-[#111113] px-2.5 py-1.5 text-xs text-[#18181B] dark:text-[#ECEAE4]"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      分类：{c}
                    </option>
                  ))}
                </select>
                <select
                  value={rssLanguage}
                  onChange={(e) => setRssLanguage(e.target.value as NewsLanguage)}
                  aria-label="订阅语种"
                  className="rounded-sm border border-[#DFD9CE] dark:border-[#2E2E36] bg-[#FAF9F6] dark:bg-[#111113] px-2.5 py-1.5 text-xs text-[#18181B] dark:text-[#ECEAE4]"
                >
                  <option value="zh">语种：中文</option>
                  <option value="en">语种：国际英文</option>
                </select>
              </div>

              <button
                type="submit"
                disabled={rssValidating || isOfflineEffective}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#1E3A8A] dark:bg-[#60A5FA] text-white dark:text-[#111113] rounded-sm hover:opacity-90 disabled:opacity-45 transition-opacity cursor-pointer whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{rssValidating ? '正在验证并解析…' : '验证并订阅'}</span>
              </button>
            </div>

            {rssStatus && (
              <p
                className={`text-xs ${
                  rssStatus.type === 'error'
                    ? 'text-[#9A3412] dark:text-[#FDBA74]'
                    : 'text-[#14532D] dark:text-[#86EFAC]'
                }`}
              >
                {rssStatus.text}
              </p>
            )}
          </form>

          {/* Active Feeds Table / List */}
          <div className="divide-y divide-[#E5E0D8] dark:divide-[#2A2A30] border-t border-[#E5E0D8] dark:border-[#2A2A30]">
            {sources.map((src) => (
              <div
                key={src.id}
                className="py-4 flex items-start justify-between gap-4"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 text-sm">
                    <span className="font-semibold text-[#18181B] dark:text-[#ECEAE4]">
                      {src.name}
                    </span>
                    <span className="text-xs text-[#64605A] dark:text-[#9E9A93]">
                      · {src.category} · {src.language === 'en' ? '国际英文' : '中文'}
                      {src.isCustom ? ' · 自定义源' : ''}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#64605A] dark:text-[#9E9A93]">
                    {src.description}
                  </p>
                  <p className="mt-0.5 text-[11px] font-mono text-[#8A847C] dark:text-[#71717A] truncate">
                    {src.url}
                  </p>
                </div>

                <div className="flex items-center gap-3 shrink-0 pt-0.5">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={src.enabled}
                    onClick={() => onToggleSource(src.id)}
                    className={`px-3 py-1 text-xs font-medium rounded-sm border transition-colors cursor-pointer whitespace-nowrap ${
                      src.enabled
                        ? 'border-[#1E3A8A] dark:border-[#60A5FA] bg-[#1E3A8A]/10 dark:bg-[#60A5FA]/15 text-[#1E3A8A] dark:text-[#93C5FD]'
                        : 'border-[#DFD9CE] dark:border-[#2E2E36] text-[#64605A] dark:text-[#9E9A93]'
                    }`}
                  >
                    {src.enabled ? '已启用' : '已暂停'}
                  </button>
                  {src.isCustom && (
                    <button
                      type="button"
                      onClick={() => onDeleteSource(src.id)}
                      aria-label={`删除订阅源 ${src.name}`}
                      className="p-1.5 text-[#64605A] dark:text-[#9E9A93] hover:text-[#9A3412] dark:hover:text-[#FDBA74] cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
