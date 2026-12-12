import {
  Globe,
  Moon,
  RefreshCw,
  Sun,
  WifiOff,
} from 'lucide-react';
import type { FeedSyncStatus, LanguageFilter } from '../types/news';
import { formatMastheadDate, formatTimeClock } from '../utils/editorialAssets';

interface EditorialUtilityBarProps {
  languageFilter: LanguageFilter;
  onLanguageFilterChange: (lang: LanguageFilter) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  syncStatus: FeedSyncStatus;
  onManualRefresh: () => void;
  isOfflineEffective: boolean;
  simulatedOffline: boolean;
  onToggleSimulatedOffline: () => void;
  offlineCount: number;
}

const LANG_OPTIONS: { id: LanguageFilter; label: string }[] = [
  { id: 'all', label: '双语全览' },
  { id: 'zh', label: '中文' },
  { id: 'en', label: '国际精选' },
];

export function EditorialUtilityBar({
  languageFilter,
  onLanguageFilterChange,
  theme,
  onToggleTheme,
  syncStatus,
  onManualRefresh,
  isOfflineEffective,
  simulatedOffline,
  onToggleSimulatedOffline,
  offlineCount,
}: EditorialUtilityBarProps) {
  return (
    <div className="border-b border-[#E5E0D8] dark:border-[#2A2A30] bg-[#F5F2EB] dark:bg-[#16161A] transition-colors duration-200">
      <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-x-6 gap-y-2.5 px-5 py-2.5 sm:px-8 text-xs text-[#64605A] dark:text-[#9E9A93]">
        {/* Left: Editorial Masthead Date & Sync Metadata (Clean unboxed text) */}
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className="font-medium text-[#18181B] dark:text-[#ECEAE4] whitespace-nowrap">
            {formatMastheadDate()}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums whitespace-nowrap">
            {syncStatus.isSyncing
              ? '正在实时抓取新闻源…'
              : syncStatus.lastSyncedAt
                ? `${formatTimeClock(syncStatus.lastSyncedAt)} 更新（${syncStatus.succeededSources}/${syncStatus.totalSources} 源）`
                : '本地缓存就绪'}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums whitespace-nowrap">
            离线书房 {offlineCount} 篇
          </span>
          {isOfflineEffective && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-[#9A3412] dark:text-[#FDBA74] whitespace-nowrap">
                {simulatedOffline ? '当前处于离线模拟阅读' : '网络连接已断开，正在浏览本地离线内容'}
              </span>
            </>
          )}
        </div>

        {/* Right: Operational Controls */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          {/* Language Filter Segmented Control */}
          <div
            role="group"
            aria-label="语种筛选"
            className="inline-flex items-center rounded-sm border border-[#DFD9CE] dark:border-[#2E2E36] bg-[#FAF9F6] dark:bg-[#111113] p-0.5"
          >
            {LANG_OPTIONS.map((opt) => {
              const active = languageFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onLanguageFilterChange(opt.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-xs transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#1E3A8A] dark:bg-[#60A5FA] text-white dark:text-[#111113]'
                      : 'text-[#64605A] dark:text-[#9E9A93] hover:text-[#18181B] dark:hover:text-[#ECEAE4]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* Live RSS Refresh */}
          <button
            type="button"
            onClick={onManualRefresh}
            disabled={syncStatus.isSyncing || isOfflineEffective}
            className="inline-flex items-center gap-1.5 rounded-sm border border-[#DFD9CE] dark:border-[#2E2E36] bg-[#FAF9F6] dark:bg-[#111113] px-2.5 py-1.5 text-xs font-medium text-[#18181B] dark:text-[#ECEAE4] hover:border-[#18181B]/40 dark:hover:border-[#ECEAE4]/40 disabled:opacity-45 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${syncStatus.isSyncing ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>实时刷新</span>
          </button>

          {/* Offline Mode Toggle */}
          <button
            type="button"
            onClick={onToggleSimulatedOffline}
            title="切换离线阅读模式，仅展示本地已缓存和离线保存的新闻"
            className={`inline-flex items-center gap-1.5 rounded-sm border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              simulatedOffline
                ? 'border-[#9A3412] dark:border-[#FDBA74] bg-[#9A3412]/10 dark:bg-[#FDBA74]/15 text-[#9A3412] dark:text-[#FDBA74]'
                : 'border-[#DFD9CE] dark:border-[#2E2E36] bg-[#FAF9F6] dark:bg-[#111113] text-[#64605A] dark:text-[#9E9A93] hover:text-[#18181B] dark:hover:text-[#ECEAE4]'
            }`}
          >
            {simulatedOffline ? (
              <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Globe className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{simulatedOffline ? '退出离线' : '离线模式'}</span>
          </button>

          {/* Night Mode Toggle */}
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? '切换为日间纸感模式' : '切换为夜间墨纸模式'}
            className="inline-flex items-center gap-1.5 rounded-sm border border-[#DFD9CE] dark:border-[#2E2E36] bg-[#FAF9F6] dark:bg-[#111113] px-2.5 py-1.5 text-xs font-medium text-[#18181B] dark:text-[#ECEAE4] hover:border-[#18181B]/40 dark:hover:border-[#ECEAE4]/40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {theme === 'dark' ? (
              <>
                <Sun className="h-3.5 w-3.5 text-[#FBBF24]" aria-hidden="true" />
                <span>日间</span>
              </>
            ) : (
              <>
                <Moon className="h-3.5 w-3.5 text-[#1E3A8A]" aria-hidden="true" />
                <span>夜间</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
