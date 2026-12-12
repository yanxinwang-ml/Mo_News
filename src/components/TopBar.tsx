import { Search } from 'lucide-react';
import type { ActiveTab } from '../types/news';

interface TopBarProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  onOpenSearch: () => void;
}

const NAV_ITEMS: { id: ActiveTab; label: string }[] = [
  { id: 'frontpage', label: '头条精选' },
  { id: 'foryou', label: '为你推荐' },
  { id: 'offline', label: '离线书房' },
  { id: 'manage', label: '订阅与标签' },
];

export function TopBar({ activeTab, onSelectTab, onOpenSearch }: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-[#E5E0D8] dark:border-[#2A2A30] bg-[#FAF9F6]/95 dark:bg-[#111113]/95 backdrop-blur-sm transition-colors duration-200">
      <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-8 px-5 sm:px-8">
        {/* Zone 1: Single-element Brand Wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab('frontpage')}
          className="editorial-headline text-2xl font-bold tracking-tight text-[#18181B] dark:text-[#ECEAE4] hover:opacity-80 transition-opacity whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1E3A8A] dark:focus-visible:outline-[#60A5FA]"
        >
          墨闻
        </button>

        {/* Zone 2: 4 Clean Single-Line Nav Links */}
        <nav
          aria-label="主导航"
          className="flex items-center gap-5 sm:gap-7 overflow-x-auto no-scrollbar"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`relative py-2 text-sm font-medium transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1E3A8A] dark:focus-visible:outline-[#60A5FA] ${
                  isActive
                    ? 'text-[#18181B] dark:text-[#ECEAE4]'
                    : 'text-[#64605A] dark:text-[#9E9A93] hover:text-[#18181B] dark:hover:text-[#ECEAE4]'
                }`}
              >
                {item.label}
                {isActive && (
                  <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#1E3A8A] dark:bg-[#60A5FA]" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={onOpenSearch}
            className="inline-flex items-center gap-2 rounded-sm bg-[#18181B] dark:bg-[#ECEAE4] px-4 py-2 text-xs font-medium text-[#FAF9F6] dark:text-[#111113] hover:bg-[#2E2E33] dark:hover:bg-white transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] dark:focus-visible:outline-[#60A5FA]"
          >
            <Search className="h-3.5 w-3.5" aria-hidden="true" />
            <span>全文检索</span>
          </button>
        </div>
      </div>
    </header>
  );
}
