import type {
  Article,
  CustomTag,
  LanguageFilter,
  NewsCategory,
  UserProfile,
} from '../types/news';

export function computeMatchedTags(
  article: Article,
  customTags: CustomTag[],
  manualTagIds: string[] = []
): CustomTag[] {
  const haystack = `${article.title} ${article.excerpt} ${article.paragraphs.slice(0, 4).join(' ')} ${article.sourceName}`.toLowerCase();
  const matched: CustomTag[] = [];
  const seen = new Set<string>();

  for (const tag of customTags) {
    if (manualTagIds.includes(tag.id)) {
      seen.add(tag.id);
      matched.push(tag);
      continue;
    }
    const hit = tag.keywords.some((kw) => {
      const clean = kw.trim().toLowerCase();
      return clean.length >= 2 && haystack.includes(clean);
    });
    if (hit && !seen.has(tag.id)) {
      seen.add(tag.id);
      matched.push(tag);
    }
  }

  return matched;
}

export interface RecommendedArticle {
  article: Article;
  score: number;
  reason: string;
  matchedTags: CustomTag[];
}

export function rankRecommendedArticles(
  articles: Article[],
  profile: UserProfile,
  customTags: CustomTag[],
  manualTagsMap: Record<string, string[]>,
  offlineIds: Set<string>
): RecommendedArticle[] {
  const dismissedSet = new Set(profile.dismissedArticleIds);
  const readSet = new Set(profile.readArticleIds);
  const now = Date.now();

  const scored: RecommendedArticle[] = [];

  for (const article of articles) {
    if (dismissedSet.has(article.id)) continue;

    const matchedTags = computeMatchedTags(
      article,
      customTags,
      manualTagsMap[article.id] || []
    );

    let score = 10;
    const reasons: string[] = [];

    // 1. Custom tags match (strongest explicit user signal)
    if (matchedTags.length > 0) {
      const tagPoints = matchedTags.reduce((acc, t) => acc + t.weight * 8, 0);
      score += tagPoints;
      reasons.push(`匹配你关注的「${matchedTags[0].name}」标签`);
    }

    // 2. Learned category affinity
    const catScore = profile.categoryScores[article.category] || 0;
    if (catScore > 0) {
      score += Math.min(28, catScore * 3.5);
      if (reasons.length === 0) {
        reasons.push(`延续你近期对「${article.category}」栏目的深度关注`);
      }
    }

    // 3. Learned source affinity
    const srcScore = profile.sourceScores[article.sourceName] || 0;
    if (srcScore > 0) {
      score += Math.min(18, srcScore * 3);
      if (reasons.length === 0) {
        reasons.push(`来自你常读的媒体「${article.sourceName}」`);
      }
    }

    // 4. Keyword overlap from reading history
    const titleLower = article.title.toLowerCase();
    let bestKeyword = '';
    let bestKwScore = 0;
    for (const [kw, kwVal] of Object.entries(profile.keywordScores)) {
      if (kw.length >= 2 && titleLower.includes(kw.toLowerCase()) && kwVal > bestKwScore) {
        bestKwScore = kwVal;
        bestKeyword = kw;
      }
    }
    if (bestKeyword) {
      score += Math.min(15, bestKwScore * 2.5);
      if (reasons.length < 2) {
        reasons.push(`与你关注的话题「${bestKeyword}」高度相关`);
      }
    }

    // 5. Recency freshness bonus (decays gently over 72h)
    const ageHours = Math.max(0, (now - new Date(article.publishedAt).getTime()) / 3600000);
    const freshness = Math.max(0, 18 - ageHours * 0.35);
    score += freshness;

    // 6. Bilingual & depth diversity boost
    if (article.paragraphs.length >= 3) {
      score += 4;
    }

    // Slight downrank if already read so fresh recommendations surface first
    if (readSet.has(article.id)) {
      score -= 14;
    }
    if (offlineIds.has(article.id)) {
      score += 2;
    }

    const reason =
      reasons.length > 0
        ? reasons.slice(0, 2).join(' · ')
        : ageHours < 6
          ? `最新编辑部推荐 · ${article.category}热点`
          : `${article.language === 'en' ? '国际双语精选' : '编辑部精选'} · ${article.category}`;

    scored.push({ article, score, reason, matchedTags });
  }

  return scored.sort((a, b) => b.score - a.score);
}

export function extractSignificantTerms(text: string): string[] {
  const terms: string[] = [];
  // English significant words (4+ chars)
  const enMatches = text.match(/[A-Za-z][A-Za-z0-9-]{3,}/g) || [];
  const stopEn = new Set([
    'that', 'this', 'with', 'from', 'have', 'will', 'about', 'after', 'into', 'over', 'more', 'what', 'when', 'your', 'they', 'their', 'been', 'were', 'also', 'than',
  ]);
  for (const w of enMatches) {
    const low = w.toLowerCase();
    if (!stopEn.has(low)) terms.push(w);
  }
  // Chinese 2-4 char segments around punctuation
  const zhChunks = text.match(/[\u4e00-\u9fff]{2,6}/g) || [];
  for (const chunk of zhChunks.slice(0, 6)) {
    terms.push(chunk.slice(0, 4));
  }
  return Array.from(new Set(terms)).slice(0, 8);
}

export function recordArticleInteraction(
  profile: UserProfile,
  article: Article,
  matchedTagNames: string[],
  kind: 'read' | 'like' | 'offline' | 'dismiss'
): UserProfile {
  const next: UserProfile = {
    categoryScores: { ...profile.categoryScores },
    sourceScores: { ...profile.sourceScores },
    keywordScores: { ...profile.keywordScores },
    likedArticleIds: [...profile.likedArticleIds],
    dismissedArticleIds: [...profile.dismissedArticleIds],
    readArticleIds: [...profile.readArticleIds],
    history: [...profile.history],
  };

  if (kind === 'dismiss') {
    if (!next.dismissedArticleIds.includes(article.id)) {
      next.dismissedArticleIds.push(article.id);
    }
    next.categoryScores[article.category] = Math.max(
      0,
      (next.categoryScores[article.category] || 0) - 1
    );
    return next;
  }

  const boost = kind === 'like' ? 3 : kind === 'offline' ? 2.5 : 1.2;
  next.categoryScores[article.category] = (next.categoryScores[article.category] || 0) + boost;
  next.sourceScores[article.sourceName] = (next.sourceScores[article.sourceName] || 0) + boost * 0.8;

  for (const tagName of matchedTagNames) {
    next.keywordScores[tagName] = (next.keywordScores[tagName] || 0) + boost;
  }
  for (const term of extractSignificantTerms(article.title)) {
    next.keywordScores[term] = (next.keywordScores[term] || 0) + boost * 0.4;
  }

  if (kind === 'like') {
    if (next.likedArticleIds.includes(article.id)) {
      next.likedArticleIds = next.likedArticleIds.filter((id) => id !== article.id);
    } else {
      next.likedArticleIds.push(article.id);
    }
  }

  if (kind === 'read') {
    if (!next.readArticleIds.includes(article.id)) {
      next.readArticleIds.push(article.id);
    }
    const existingIdx = next.history.findIndex((h) => h.articleId === article.id);
    const entry = {
      articleId: article.id,
      title: article.title,
      category: article.category,
      sourceName: article.sourceName,
      language: article.language,
      tags: matchedTagNames,
      readAt: new Date().toISOString(),
      dwellSeconds: 30,
    };
    if (existingIdx >= 0) {
      next.history.splice(existingIdx, 1);
    }
    next.history.unshift(entry);
    next.history = next.history.slice(0, 60);
  }

  return next;
}

// ---------- Full-Text Search Engine ----------

export interface FullTextSearchOptions {
  query: string;
  category: NewsCategory | '全部';
  language: LanguageFilter;
  tagId: string | 'all';
  offlineOnly: boolean;
}

export interface SearchHit {
  article: Article;
  score: number;
  matchedField: '标题' | '正文' | '来源与标签';
  snippet: string;
  matchedTags: CustomTag[];
}

export function searchArticlesFullText(
  articles: Article[],
  options: FullTextSearchOptions,
  customTags: CustomTag[],
  manualTagsMap: Record<string, string[]>,
  offlineIds: Set<string>
): SearchHit[] {
  const rawQuery = options.query.trim();
  const tokens = rawQuery
    .toLowerCase()
    .split(/[\s,，、]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  const hits: SearchHit[] = [];

  for (const article of articles) {
    if (options.category !== '全部' && article.category !== options.category) continue;
    if (options.language !== 'all' && article.language !== options.language) continue;
    if (options.offlineOnly && !offlineIds.has(article.id)) continue;

    const matchedTags = computeMatchedTags(
      article,
      customTags,
      manualTagsMap[article.id] || []
    );
    if (options.tagId !== 'all' && !matchedTags.some((t) => t.id === options.tagId)) {
      continue;
    }

    if (tokens.length === 0) {
      hits.push({
        article,
        score: new Date(article.publishedAt).getTime() / 1e12,
        matchedField: '标题',
        snippet: article.excerpt,
        matchedTags,
      });
      continue;
    }

    const titleText = article.title;
    const bodyText = article.paragraphs.join(' ');
    const metaText = `${article.sourceName} ${article.category} ${matchedTags.map((t) => t.name).join(' ')}`;

    const combinedLower = `${titleText} ${article.excerpt} ${bodyText} ${metaText}`.toLowerCase();

    // Every token must match somewhere in full-text corpus
    const allMatch = tokens.every((tk) => combinedLower.includes(tk));
    if (!allMatch) continue;

    let score = 0;
    let matchedField: SearchHit['matchedField'] = '正文';
    let snippet = article.excerpt;

    const titleLower = titleText.toLowerCase();
    const metaLower = metaText.toLowerCase();

    let titleHits = 0;
    for (const tk of tokens) {
      if (titleLower.includes(tk)) {
        score += 30;
        titleHits += 1;
      }
      if (metaLower.includes(tk)) score += 12;
      if (bodyText.toLowerCase().includes(tk)) score += 10;
    }

    if (titleHits > 0) {
      matchedField = '标题';
      snippet = extractContextualSnippet(article.excerpt || bodyText, tokens[0]);
    } else if (bodyText.toLowerCase().includes(tokens[0])) {
      matchedField = '正文';
      snippet = extractContextualSnippet(bodyText, tokens[0]);
    } else {
      matchedField = '来源与标签';
      snippet = article.excerpt;
    }

    hits.push({ article, score, matchedField, snippet, matchedTags });
  }

  return hits.sort((a, b) => b.score - a.score);
}

function extractContextualSnippet(text: string, firstToken: string): string {
  const clean = text.trim();
  if (!clean) return '';
  const idx = clean.toLowerCase().indexOf(firstToken.toLowerCase());
  if (idx === -1) return clean.slice(0, 150);
  const start = Math.max(0, idx - 42);
  const end = Math.min(clean.length, idx + firstToken.length + 95);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < clean.length ? '…' : '';
  return `${prefix}${clean.slice(start, end)}${suffix}`;
}
