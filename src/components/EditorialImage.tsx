import { useEffect, useState } from 'react';
import type { NewsCategory } from '../types/news';

interface EditorialImageProps {
  src?: string;
  alt: string;
  category: NewsCategory;
  sourceName?: string;
  className?: string;
  priority?: boolean;
}

export function EditorialImage({
  src,
  alt,
  category,
  sourceName,
  className = '',
  priority = false,
}: EditorialImageProps) {
  const [stage, setStage] = useState<'direct' | 'proxy' | 'plate'>(
    src ? 'direct' : 'plate'
  );

  useEffect(() => {
    setStage(src ? 'direct' : 'plate');
  }, [src]);

  if (!src || stage === 'plate') {
    return (
      <div
        className={`flex flex-col items-start justify-between border border-[#E5E0D8] dark:border-[#2A2A30] bg-[#F2EFE9] dark:bg-[#19191F] text-[#64605A] dark:text-[#9E9A93] p-5 select-none ${className}`}
        role="img"
        aria-label={alt}
      >
        <span className="text-xs font-medium tracking-wider text-[#1E3A8A] dark:text-[#60A5FA]">
          {sourceName ? `${sourceName} · ${category}` : `墨闻 · ${category}`}
        </span>
        <span className="editorial-headline text-base sm:text-lg font-semibold leading-snug text-[#18181B]/85 dark:text-[#ECEAE4]/85 line-clamp-3">
          {alt}
        </span>
      </div>
    );
  }

  const activeSrc =
    stage === 'proxy'
      ? `/api/image-proxy?url=${encodeURIComponent(src)}`
      : src;

  return (
    <img
      src={activeSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      loading={priority ? 'eager' : 'lazy'}
      onError={() => {
        if (stage === 'direct') {
          setStage('proxy');
        } else {
          setStage('plate');
        }
      }}
      className={`object-cover bg-[#EFECE4] dark:bg-[#1A1A1E] ${className}`}
    />
  );
}
