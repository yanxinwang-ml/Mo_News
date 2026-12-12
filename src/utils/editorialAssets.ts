import type { NewsCategory } from '../types/news';

export const EDITORIAL_COVER_BY_CATEGORY: Record<NewsCategory, string> = {
  头条: '/src/assets/images/editorial_finance_city_1797065248102.jpg',
  科技: '/src/assets/images/editorial_tech_hub_1797065247611.jpg',
  财经: '/src/assets/images/editorial_finance_city_1797065248102.jpg',
  国际: '/src/assets/images/editorial_world_forum_1797065250117.jpg',
  科学: '/src/assets/images/editorial_science_lab_1797065249376.jpg',
  文化: '/src/assets/images/editorial_culture_space_1797065249232.jpg',
};

export function getEditorialFallbackImage(category: NewsCategory): string {
  return EDITORIAL_COVER_BY_CATEGORY[category] || EDITORIAL_COVER_BY_CATEGORY.头条;
}

export function safeExternalHref(rawUrl?: string): string | null {
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function formatRelativeTimeZh(isoString: string): string {
  const ts = new Date(isoString).getTime();
  if (Number.isNaN(ts)) return '刚刚';
  const diffSec = Math.floor((Date.now() - ts) / 1000);
  if (diffSec < 60) return '刚刚';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}分钟前`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour}小时前`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 7) return `${diffDay}天前`;
  const d = new Date(ts);
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}

export function formatMastheadDate(date = new Date()): string {
  const weekdays = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
  const y = date.getFullYear();
  const m = date.getMonth() + 1;
  const d = date.getDate();
  const w = weekdays[date.getDay()];
  return `${y}年${m}月${d}日 · ${w}`;
}

export function formatTimeClock(isoString: string | null): string {
  if (!isoString) return '--:--';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '--:--';
  return d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
