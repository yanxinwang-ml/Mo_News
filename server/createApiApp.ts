import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import express from 'express';
import Parser from 'rss-parser';
import { DEFAULT_NEWS_SOURCES } from '../src/data/defaultFeeds.ts';
import type {
  Article,
  NewsCategory,
  NewsLanguage,
  NewsSourceConfig,
} from '../src/types/news.ts';

// ---------- SSRF-Hardened Outbound Fetch ----------

function isPrivateOrReservedIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }

  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (lower === '::1' || lower === '::') return true;
    if (lower.startsWith('fc') || lower.startsWith('fd')) return true;
    if (
      lower.startsWith('fe8') ||
      lower.startsWith('fe9') ||
      lower.startsWith('fea') ||
      lower.startsWith('feb')
    ) {
      return true;
    }
    if (lower.startsWith('::ffff:')) {
      const mapped = lower.slice(7);
      if (net.isIPv4(mapped)) return isPrivateOrReservedIp(mapped);
    }
    return false;
  }

  return true;
}

async function assertSafePublicUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('无效的链接格式');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('仅支持 http 或 https 协议链接');
  }

  if (parsed.username || parsed.password) {
    throw new Error('链接不允许包含认证凭据');
  }

  const host = parsed.hostname.toLowerCase().replace(/\.$/, '');
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal' ||
    host === 'metadata'
  ) {
    throw new Error('不允许访问本地或内网地址');
  }

  if (net.isIP(host)) {
    if (isPrivateOrReservedIp(host)) {
      throw new Error('不允许访问私有或保留 IP 地址');
    }
    return parsed;
  }

  const records = await dns.lookup(host, { all: true });
  if (!records.length) {
    throw new Error('无法解析目标域名');
  }
  for (const record of records) {
    if (isPrivateOrReservedIp(record.address)) {
      throw new Error('目标域名解析至受限内网地址');
    }
  }

  return parsed;
}

async function fetchSafeText(
  rawUrl: string,
  options: { timeoutMs?: number; maxBytes?: number; accept?: string } = {}
): Promise<string> {
  const timeoutMs = options.timeoutMs ?? 7000;
  const maxBytes = options.maxBytes ?? 2 * 1024 * 1024;
  let currentUrl = rawUrl;

  for (let hops = 0; hops < 4; hops++) {
    const safeUrl = await assertSafePublicUrl(currentUrl);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(safeUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (compatible; InkPressNewsBot/1.0; +https://inkpress.local)',
          Accept:
            options.accept ??
            'application/rss+xml, application/atom+xml, application/xml, text/xml, text/html;q=0.9, */*;q=0.8',
          'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
        },
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location');
        if (!location) {
          throw new Error('重定向缺少目标地址');
        }
        currentUrl = new URL(location, safeUrl).toString();
        continue;
      }

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const reader = response.body?.getReader();
      if (!reader) {
        return await response.text();
      }

      const chunks: Uint8Array[] = [];
      let totalBytes = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          totalBytes += value.byteLength;
          if (totalBytes > maxBytes) {
            reader.cancel().catch(() => {});
            break;
          }
          chunks.push(value);
        }
      }

      return Buffer.concat(chunks).toString('utf-8');
    } finally {
      clearTimeout(timer);
    }
  }

  throw new Error('重定向次数过多');
}

// ---------- Text, HTML & Cover Image Extraction ----------

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&mdash;/gi, '—')
    .replace(/&ndash;/gi, '–')
    .replace(/&hellip;/gi, '…')
    .replace(/&ldquo;|&rdquo;/gi, '"')
    .replace(/&lsquo;|&rsquo;/gi, "'")
    .replace(/&#(\d+);/g, (_, num) => {
      const code = Number(num);
      return Number.isFinite(code) && code > 0 && code < 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code < 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    });
}

function stripTagsToLine(html: string): string {
  return decodeHtmlEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/\s+/g, ' ')
    .trim();
}

function htmlToCleanParagraphs(html: string): string[] {
  if (!html) return [];

  let cleaned = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, '')
    .replace(/<svg[\s\S]*?<\/svg>/gi, '')
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, '')
    .replace(/<nav[\s\S]*?<\/nav>/gi, '')
    .replace(/<footer[\s\S]*?<\/footer>/gi, '')
    .replace(/<header[\s\S]*?<\/header>/gi, '')
    .replace(/<aside[\s\S]*?<\/aside>/gi, '')
    .replace(/<form[\s\S]*?<\/form>/gi, '');

  const articleMatch = cleaned.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i);
  if (articleMatch && articleMatch[1].length > 350) {
    cleaned = articleMatch[1];
  } else {
    const mainMatch = cleaned.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
    if (mainMatch && mainMatch[1].length > 350) {
      cleaned = mainMatch[1];
    }
  }

  const blockMatches = cleaned.match(/<(p|h2|h3|blockquote|li)\b[^>]*>[\s\S]*?<\/\1>/gi);
  let rawParagraphs: string[] = [];

  if (blockMatches && blockMatches.length >= 2) {
    rawParagraphs = blockMatches.map((block) => stripTagsToLine(block));
  } else {
    rawParagraphs = cleaned
      .replace(/<\/(p|div|br|h1|h2|h3|h4|li|blockquote)>/gi, '\n')
      .replace(/<br\s*\/?>/gi, '\n')
      .split('\n')
      .map((line) => stripTagsToLine(line));
  }

  const seen = new Set<string>();
  const filtered: string[] = [];
  for (const para of rawParagraphs) {
    if (para.length < 18) continue;
    if (/^(copyright|all rights reserved|share|subscribe|sign in|cookie|advertisement)/i.test(para)) {
      continue;
    }
    if (seen.has(para)) continue;
    seen.add(para);
    filtered.push(para);
    if (filtered.length >= 36) break;
  }

  return filtered;
}

function normalizeImageUrl(raw?: string, baseUrl?: string): string | undefined {
  if (!raw) return undefined;
  let candidate = decodeHtmlEntities(raw.trim());
  if (!candidate || candidate.startsWith('data:')) return undefined;
  if (candidate.startsWith('//')) {
    candidate = `https:${candidate}`;
  } else if (baseUrl && !/^https?:\/\//i.test(candidate)) {
    try {
      candidate = new URL(candidate, baseUrl).toString();
    } catch {
      return undefined;
    }
  }
  if (!/^https?:\/\//i.test(candidate)) return undefined;
  if (
    /pixel|tracker|1x1|gravatar|feedburner|doubleclick|ads\.|\/logo\.|favicon|blank\.gif|spacer\.gif/i.test(
      candidate
    )
  ) {
    return undefined;
  }
  if (/^https?:\/\/ichef\.bbci\.co\.uk\//i.test(candidate)) {
    candidate = candidate
      .replace(/\/ace\/standard\/240\//i, '/ace/standard/976/')
      .replace(/\/news\/240\//i, '/news/976/');
  }
  return candidate;
}

function extractFirstImageUrl(html?: string, baseUrl?: string): string | undefined {
  if (!html) return undefined;
  const imgTagRegex = /<img\b[^>]*>/gi;
  let match: RegExpExecArray | null;
  while ((match = imgTagRegex.exec(html)) !== null) {
    const tag = match[0];
    const attrMatch = tag.match(
      /\b(?:data-original|data-src|data-actualsrc|src)\s*=\s*["']([^"']+)["']/i
    );
    if (!attrMatch) continue;
    const normalized = normalizeImageUrl(attrMatch[1], baseUrl);
    if (normalized) return normalized;
  }
  return undefined;
}

function extractMetaCoverImage(html: string, baseUrl: string): string | undefined {
  if (!html) return undefined;
  const head = html.slice(0, 60000);
  const metaPatterns = [
    /<meta[^>]+(?:property|name)=["'](?:og:image|og:image:secure_url|twitter:image|twitter:image:src)["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["'](?:og:image|og:image:secure_url|twitter:image|twitter:image:src)["']/i,
  ];
  for (const re of metaPatterns) {
    const m = head.match(re);
    if (m?.[1]) {
      const normalized = normalizeImageUrl(m[1], baseUrl);
      if (normalized) return normalized;
    }
  }
  return extractFirstImageUrl(html, baseUrl);
}

const ogImageCache = new Map<string, { url: string | null; ts: number }>();
const OG_IMAGE_TTL_MS = 30 * 60 * 1000;

async function fetchArticleCoverImage(articleUrl: string): Promise<string | undefined> {
  if (!articleUrl || /newsflashes/i.test(articleUrl)) return undefined;
  const cached = ogImageCache.get(articleUrl);
  if (cached && Date.now() - cached.ts < OG_IMAGE_TTL_MS) {
    return cached.url || undefined;
  }
  try {
    const html = await fetchSafeText(articleUrl, {
      timeoutMs: 2800,
      maxBytes: 220 * 1024,
      accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
    });
    const cover = extractMetaCoverImage(html, articleUrl) || null;
    ogImageCache.set(articleUrl, { url: cover, ts: Date.now() });
    return cover || undefined;
  } catch {
    ogImageCache.set(articleUrl, { url: null, ts: Date.now() });
    return undefined;
  }
}

function estimateReadingMinutes(text: string, lang: NewsLanguage): number {
  const clean = text.trim();
  if (!clean) return 1;
  if (lang === 'zh') {
    return Math.max(1, Math.min(18, Math.round(clean.length / 420)));
  }
  const words = clean.split(/\s+/).length;
  return Math.max(1, Math.min(18, Math.round(words / 220)));
}

function stableArticleId(sourceId: string, url: string, title: string): string {
  return crypto
    .createHash('sha256')
    .update(`${sourceId}|${url || title}`)
    .digest('hex')
    .slice(0, 16);
}

function sanitizeCategory(cat?: string): NewsCategory {
  const allowed: NewsCategory[] = ['头条', '科技', '财经', '国际', '科学', '文化'];
  if (cat && allowed.includes(cat as NewsCategory)) {
    return cat as NewsCategory;
  }
  return '头条';
}

function sanitizeLanguage(lang?: string): NewsLanguage {
  return lang === 'en' ? 'en' : 'zh';
}

function detectLanguage(text: string, fallback: NewsLanguage): NewsLanguage {
  const cjkCount = (text.match(/[\u4e00-\u9fff]/g) || []).length;
  if (cjkCount >= 6) return 'zh';
  return fallback;
}

// ---------- RSS Parser & Short-Term Memory Cache ----------

type CustomRssItem = {
  title?: string;
  link?: string;
  pubDate?: string;
  isoDate?: string;
  creator?: string;
  author?: string;
  content?: string;
  contentSnippet?: string;
  summary?: string;
  'content:encoded'?: string;
  enclosure?: { url?: string; type?: string };
  'media:content'?: { $?: { url?: string } } | Array<{ $?: { url?: string } }>;
  'media:thumbnail'?: { $?: { url?: string } } | Array<{ $?: { url?: string } }>;
  'media:group'?: {
    'media:content'?: { $?: { url?: string } } | Array<{ $?: { url?: string } }>;
    'media:thumbnail'?: { $?: { url?: string } } | Array<{ $?: { url?: string } }>;
  };
};

const rssParser = new Parser<Record<string, unknown>, CustomRssItem>({
  customFields: {
    item: ['content:encoded', 'media:content', 'media:thumbnail', 'media:group'],
  },
});

interface FeedCacheEntry {
  articles: Article[];
  fetchedAt: number;
}

const feedCache = new Map<string, FeedCacheEntry>();
const FEED_CACHE_TTL_MS = 3 * 60 * 1000;

async function fetchSingleFeed(
  source: NewsSourceConfig,
  forceRefresh = false
): Promise<Article[]> {
  const cached = feedCache.get(source.url);
  if (!forceRefresh && cached && Date.now() - cached.fetchedAt < FEED_CACHE_TTL_MS) {
    return cached.articles;
  }

  const xml = await fetchSafeText(source.url, { timeoutMs: 6500, maxBytes: 1.8 * 1024 * 1024 });
  const parsed = await rssParser.parseString(xml);
  const items = (parsed.items || []).slice(0, 14);

  const articles: Article[] = [];
  for (const item of items) {
    const title = stripTagsToLine(item.title || '');
    const rawLink = (item.link || '').trim();
    if (!title || title.length < 4) continue;

    let validLink = '';
    if (rawLink) {
      try {
        const u = new URL(rawLink);
        if (u.protocol === 'http:' || u.protocol === 'https:') {
          validLink = u.toString();
        }
      } catch {
        validLink = '';
      }
    }

    const richHtml = item['content:encoded'] || item.content || item.summary || '';
    const paragraphs = htmlToCleanParagraphs(richHtml);
    const snippetClean = stripTagsToLine(item.contentSnippet || item.summary || richHtml);
    const excerpt =
      snippetClean.length > 220 ? `${snippetClean.slice(0, 217)}…` : snippetClean || title;

    const finalParagraphs =
      paragraphs.length > 0 ? paragraphs : excerpt ? [excerpt] : [title];

    const pickMediaUrl = (
      field?: { $?: { url?: string } } | Array<{ $?: { url?: string } }>
    ): string | undefined => {
      if (!field) return undefined;
      const list = Array.isArray(field) ? field : [field];
      for (const entry of list) {
        const normalized = normalizeImageUrl(entry?.$?.url, validLink || source.url);
        if (normalized) return normalized;
      }
      return undefined;
    };

    const imageUrl =
      normalizeImageUrl(item.enclosure?.url, validLink || source.url) ||
      pickMediaUrl(item['media:content']) ||
      pickMediaUrl(item['media:thumbnail']) ||
      pickMediaUrl(item['media:group']?.['media:content']) ||
      pickMediaUrl(item['media:group']?.['media:thumbnail']) ||
      extractFirstImageUrl(richHtml, validLink || source.url);

    const lang = detectLanguage(`${title} ${excerpt}`, source.language);
    const pubDateStr = item.isoDate || item.pubDate;
    const parsedDate = pubDateStr ? new Date(pubDateStr) : new Date();
    const publishedAt = Number.isNaN(parsedDate.getTime())
      ? new Date().toISOString()
      : parsedDate.toISOString();

    const bodyText = finalParagraphs.join(' ');
    articles.push({
      id: stableArticleId(source.id, validLink, title),
      title,
      excerpt,
      paragraphs: finalParagraphs,
      sourceId: source.id,
      sourceName: source.name,
      author:
        item.creator || item.author ? stripTagsToLine(item.creator || item.author || '') : undefined,
      url: validLink,
      imageUrl,
      category: source.category,
      language: lang,
      publishedAt,
      readingMinutes: estimateReadingMinutes(bodyText, lang),
      origin: 'rss',
      fullContentFetched: bodyText.length > 900,
    });
  }

  feedCache.set(source.url, { articles, fetchedAt: Date.now() });
  return articles;
}

// ---------- Reusable Express API Factory ----------

export function createApiApp(): express.Express {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, timestamp: new Date().toISOString() });
  });

  // 1. Real-time RSS Feed Aggregation
  app.post('/api/feeds', async (req, res) => {
    try {
      const body = req.body || {};
      const forceRefresh = Boolean(body.forceRefresh);
      const incomingSources: NewsSourceConfig[] = Array.isArray(body.sources)
        ? body.sources
            .filter(
              (s: unknown): s is NewsSourceConfig =>
                Boolean(s && typeof s === 'object' && 'url' in s && 'name' in s)
            )
            .slice(0, 24)
            .map((s: NewsSourceConfig) => ({
              id: String(s.id || '').slice(0, 64) || crypto.randomUUID(),
              name: String(s.name || '自定义订阅').slice(0, 60),
              url: String(s.url || '').trim(),
              category: sanitizeCategory(s.category),
              language: sanitizeLanguage(s.language),
              description: String(s.description || '').slice(0, 120),
              isCustom: Boolean(s.isCustom),
              enabled: s.enabled !== false,
            }))
        : DEFAULT_NEWS_SOURCES;

      const enabledSources = incomingSources.filter((s) => s.enabled && s.url);

      const results = await Promise.allSettled(
        enabledSources.map((source) => fetchSingleFeed(source, forceRefresh))
      );

      const merged: Article[] = [];
      let succeededSources = 0;
      const failedSources: { id: string; name: string; reason: string }[] = [];

      results.forEach((result, idx) => {
        const src = enabledSources[idx];
        if (result.status === 'fulfilled') {
          if (result.value.length > 0) {
            succeededSources += 1;
            merged.push(...result.value);
          } else {
            failedSources.push({ id: src.id, name: src.name, reason: '暂无可解析条目' });
          }
        } else {
          failedSources.push({
            id: src.id,
            name: src.name,
            reason: result.reason instanceof Error ? result.reason.message : '抓取超时',
          });
        }
      });

      const seenKey = new Set<string>();
      const uniqueArticles: Article[] = [];
      for (const art of merged) {
        const key = `${art.title.toLowerCase().slice(0, 48)}`;
        if (seenKey.has(key)) continue;
        seenKey.add(key);
        uniqueArticles.push(art);
      }

      uniqueArticles.sort(
        (a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()
      );

      const topSlice = uniqueArticles.slice(0, 120);
      const candidatesForCover = topSlice
        .filter((a) => !a.imageUrl && a.url && !/newsflashes/i.test(a.url))
        .slice(0, 10);

      if (candidatesForCover.length > 0) {
        await Promise.allSettled(
          candidatesForCover.map(async (art) => {
            const cover = await fetchArticleCoverImage(art.url);
            if (cover) {
              art.imageUrl = cover;
            }
          })
        );
      }

      res.json({
        articles: topSlice,
        succeededSources,
        totalSources: enabledSources.length,
        failedSources,
        syncedAt: new Date().toISOString(),
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : '实时抓取新闻源失败，请稍后重试。',
      });
    }
  });

  // 2. Validate & Preview Custom RSS Feed
  app.post('/api/validate-feed', async (req, res) => {
    try {
      const url = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
      if (!url) {
        res.status(400).json({ error: '请输入有效的 RSS / Atom 订阅链接。' });
        return;
      }

      const xml = await fetchSafeText(url, { timeoutMs: 7000, maxBytes: 1.5 * 1024 * 1024 });
      const parsed = await rssParser.parseString(xml);
      const itemCount = parsed.items?.length ?? 0;
      if (itemCount === 0) {
        res.status(422).json({ error: '该链接可访问，但未检测到有效的 RSS/Atom 文章条目。' });
        return;
      }

      res.json({
        valid: true,
        title: stripTagsToLine(parsed.title || '自定义订阅源').slice(0, 60),
        description: stripTagsToLine(parsed.description || '').slice(0, 120),
        itemCount,
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? `无法验证该订阅源：${err.message}` : '无法解析该 RSS 链接。',
      });
    }
  });

  // 3. Full Article Content Extraction (for Offline Reading & Full-Text Search)
  app.post('/api/article-content', async (req, res) => {
    try {
      const url = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
      const language = sanitizeLanguage(req.body?.language);
      if (!url) {
        res.status(400).json({ error: '缺少文章原文链接。' });
        return;
      }

      const html = await fetchSafeText(url, {
        timeoutMs: 8000,
        maxBytes: 2 * 1024 * 1024,
        accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
      });

      const paragraphs = htmlToCleanParagraphs(html);
      const coverImage = extractMetaCoverImage(html, url);
      if (paragraphs.length === 0) {
        res.status(422).json({
          error: '原文页面受限或需要动态渲染，已保留摘要正文供离线阅读。',
          imageUrl: coverImage,
        });
        return;
      }

      const fullText = paragraphs.join(' ');
      res.json({
        paragraphs,
        imageUrl: coverImage,
        readingMinutes: estimateReadingMinutes(fullText, language),
        fetchedAt: new Date().toISOString(),
      });
    } catch (err) {
      res.status(422).json({
        error:
          err instanceof Error
            ? `原文抓取受限（${err.message}），已保留现有正文内容。`
            : '原文抓取失败。',
      });
    }
  });

  // 4. SSRF-Hardened Raster Image Proxy (for news covers with CDN hotlink protection)
  app.get('/api/image-proxy', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (!rawUrl) {
      res.status(400).end();
      return;
    }

    try {
      let currentUrl = rawUrl;
      const maxBytes = 5 * 1024 * 1024;
      const allowedMime = new Set([
        'image/jpeg',
        'image/jpg',
        'image/png',
        'image/webp',
        'image/gif',
        'image/avif',
      ]);

      for (let hops = 0; hops < 4; hops++) {
        const safeUrl = await assertSafePublicUrl(currentUrl);
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 6500);

        try {
          const upstream = await fetch(safeUrl.toString(), {
            method: 'GET',
            redirect: 'manual',
            signal: controller.signal,
            headers: {
              'User-Agent':
                'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
              Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
              Referer: `${safeUrl.origin}/`,
            },
          });

          if (upstream.status >= 300 && upstream.status < 400) {
            const loc = upstream.headers.get('location');
            if (!loc) {
              res.status(502).end();
              return;
            }
            currentUrl = new URL(loc, safeUrl).toString();
            continue;
          }

          if (!upstream.ok) {
            res.status(upstream.status).end();
            return;
          }

          const contentType = (upstream.headers.get('content-type') || '')
            .split(';')[0]
            .trim()
            .toLowerCase();
          if (!allowedMime.has(contentType)) {
            res.status(415).end();
            return;
          }

          const reader = upstream.body?.getReader();
          if (!reader) {
            res.status(502).end();
            return;
          }

          const chunks: Uint8Array[] = [];
          let total = 0;
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (value) {
              total += value.byteLength;
              if (total > maxBytes) {
                reader.cancel().catch(() => {});
                res.status(413).end();
                return;
              }
              chunks.push(value);
            }
          }

          const buffer = Buffer.concat(chunks);
          res.setHeader('Content-Type', contentType);
          res.setHeader('X-Content-Type-Options', 'nosniff');
          res.setHeader('Cache-Control', 'public, max-age=3600');
          res.send(buffer);
          return;
        } finally {
          clearTimeout(timer);
        }
      }

      res.status(508).end();
    } catch {
      res.status(400).end();
    }
  });

  return app;
}

/**
 * Starts an embedded localhost-only HTTP server serving both the built SPA (`distDir`)
 * and all `/api/*` RSS routes. Used by the Electron desktop app on an ephemeral port (`0`).
 */
export async function startEmbeddedServer(
  distDir: string,
  port = 0
): Promise<{ server: http.Server; port: number; url: string }> {
  const app = createApiApp();
  app.use(express.static(distDir));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });

  return await new Promise((resolve, reject) => {
    const server = app.listen(port, '127.0.0.1', () => {
      const address = server.address();
      if (!address || typeof address === 'string') {
        reject(new Error('Failed to bind local desktop server port'));
        return;
      }
      resolve({
        server,
        port: address.port,
        url: `http://127.0.0.1:${address.port}`,
      });
    });
    server.on('error', reject);
  });
}
