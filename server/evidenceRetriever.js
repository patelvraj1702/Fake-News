/**
 * Multi-Source Evidence Retrieval, Deduplication & Fact-Check Engine
 * Queries live news feeds, encyclopedia archives, Indian/global fact-checkers,
 * Google Fact Check Tools API (when configured), and detects primary sources.
 */

import { generateSearchQueries, extractSalientTokens } from './queryEngine.js';
import { identifyPublisher, classifyOutletTier } from './sourceRegistry.js';

const WIRE_SERVICES = [
  {
    name: 'Press Trust of India (PTI)',
    domains: ['ptinews.com'],
    patterns: [/\(pti\)/i, /(?:^|—|-|\||by|via|with)\s*(?:pti|press trust of india)\b/i, /\bpress trust of india\s*(?:—|-|:|\|)/i]
  },
  {
    name: 'Asian News International (ANI)',
    domains: ['aninews.in'],
    patterns: [/\(ani\)/i, /(?:^|—|-|\||by|via|with)\s*(?:ani|asian news international)\b/i, /\basian news international\s*(?:—|-|:|\|)/i]
  },
  {
    name: 'Reuters',
    domains: ['reuters.com'],
    patterns: [/\(reuters\)/i, /(?:^|—|-|\||by|via)\s*(?:thomson\s+)?reuters\b/i, /\breuters\s*(?:—|-|:|\|)/i]
  },
  {
    name: 'Associated Press (AP)',
    domains: ['apnews.com'],
    patterns: [/\(ap\)/i, /\(associated press\)/i, /(?:^|—|-|\||by|via)\s*associated press\b/i, /\bassociated press\s*(?:—|-|:|\|)/i]
  },
  {
    name: 'Agence France-Presse (AFP)',
    domains: ['afp.com'],
    patterns: [/\(afp\)/i, /(?:^|—|-|\||by|via)\s*(?:afp|agence france-presse)\b/i, /\bafp\s*(?:—|-|:|\|)/i]
  },
  {
    name: 'IANS',
    domains: ['ians.in'],
    patterns: [/\(ians\)/i, /(?:^|—|-|\||by|via)\s*ians\b/i, /\bians\s*(?:—|-|:|\|)/i]
  }
];

const FACT_CHECK_DOMAINS = [
  { name: 'PIB Fact Check', domain: 'pib.gov.in', hybridOutlet: true },
  { name: 'Alt News', domain: 'altnews.in', dedicatedFactChecker: true },
  { name: 'BOOM FactCheck', domain: 'boomlive.in', dedicatedFactChecker: true },
  { name: 'Factly', domain: 'factly.in', dedicatedFactChecker: true },
  { name: 'Vishvas News', domain: 'vishvasnews.com', dedicatedFactChecker: true },
  { name: 'Newschecker', domain: 'newschecker.in', dedicatedFactChecker: true },
  { name: 'FactCrescendo', domain: 'factcrescendo.com', dedicatedFactChecker: true },
  { name: 'THIP Media', domain: 'thip.media', dedicatedFactChecker: true },
  { name: 'The Quint WebQoof', domain: 'thequint.com', hybridOutlet: true },
  { name: 'India Today Fact Check', domain: 'indiatoday.in', hybridOutlet: true },
  { name: 'Snopes', domain: 'snopes.com', dedicatedFactChecker: true },
  { name: 'PolitiFact', domain: 'politifact.com', dedicatedFactChecker: true }
];

function decodeHtmlEntities(str = '') {
  return String(str)
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/&#0*39;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&nbsp;/g, ' ');
}

function sanitizeSnippetText(raw = '') {
  if (!raw) return '';
  const unwrapped = String(raw).replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, '$1');
  const decoded = decodeHtmlEntities(decodeHtmlEntities(unwrapped));
  return decoded
    .replace(/<[^>]*>?/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const MULTI_PART_SUFFIXES = new Set([
  'co.in', 'gov.in', 'org.in', 'net.in', 'ac.in', 'nic.in', 'res.in',
  'co.uk', 'org.uk', 'gov.uk', 'ac.uk', 'co.zw', 'co.id', 'com.au', 'org.au',
  'co.jp', 'co.za', 'com.pk', 'com.bd', 'co.nz', 'com.sg', 'indiatimes.com'
]);

export function getRegistrableRootDomain(domainOrUrl = '') {
  let host = String(domainOrUrl || '').trim().toLowerCase();
  if (!host) return '';
  if (host.includes('://')) {
    try {
      host = new URL(host).hostname.toLowerCase();
    } catch {
      return '';
    }
  }
  host = host.replace(/^(?:www\d?|m|mobile|amp)\./i, '');
  const parts = host.split('.').filter(Boolean);
  if (parts.length <= 2) return host;
  const lastTwo = `${parts[parts.length - 2]}.${parts[parts.length - 1]}`;
  if (MULTI_PART_SUFFIXES.has(lastTwo) && parts.length >= 3) {
    return `${parts[parts.length - 3]}.${lastTwo}`;
  }
  return lastTwo;
}

const SIMILARITY_STOPWORDS = new Set([
  'with', 'that', 'this', 'from', 'they', 'them', 'their', 'there', 'these', 'those',
  'what', 'when', 'where', 'which', 'while', 'were', 'been', 'have', 'having', 'into',
  'onto', 'upon', 'over', 'under', 'after', 'before', 'during', 'about', 'against',
  'between', 'through', 'because', 'since', 'until', 'still', 'also', 'only', 'more',
  'most', 'some', 'such', 'than', 'then', 'very', 'just', 'even', 'both', 'each',
  'another', 'other', 'being', 'would', 'could', 'should', 'might', 'must', 'shall',
  'will', 'said', 'says', 'told', 'however', 'recently', 'currently', 'yet'
]);

function tokenizeForSimilarity(text = '') {
  return new Set(
    String(text)
      .toLowerCase()
      .replace(/[^\w\s\u0A80-\u0AFF]/g, ' ')
      .split(/\s+/)
      .filter(w => w.length > 3 && !SIMILARITY_STOPWORDS.has(w))
  );
}

function jaccardSimilarity(setA, setB) {
  if (!setA.size || !setB.size) return 0;
  let inter = 0;
  for (const x of setA) {
    if (setB.has(x)) inter++;
  }
  const union = setA.size + setB.size - inter;
  return union > 0 ? inter / union : 0;
}

/**
 * Infers primary search edition (IN, GB, US) from article domain or text context, defaulting globally when appropriate
 */
function inferSearchEdition(articleMeta = {}, text = '') {
  const domain = String(articleMeta.domain || '').toLowerCase();
  const sample = `${domain} ${articleMeta.title || ''} ${text || ''}`.toLowerCase();
  if (domain.endsWith('.uk') || /\b(bbc\.co\.uk|theguardian\.com)\b/.test(domain)) {
    return { gl: 'GB', hl: 'en-GB', ceid: 'GB:en', mkt: 'en-GB' };
  }
  if (
    domain.endsWith('.in') ||
    /\b(thehindu|indianexpress|ndtv|hindustantimes|timesofindia|economictimes|livemint|altnews|boomlive|prameya|sambad)\b/.test(domain) ||
    /\b(india|indian|delhi|mumbai|odisha|bihar|gujarat|chennai|bengaluru|bcci|isro|modi|lok sabha)\b/.test(sample)
  ) {
    return { gl: 'IN', hl: 'en-IN', ceid: 'IN:en', mkt: 'en-IN' };
  }
  return { gl: 'US', hl: 'en-US', ceid: 'US:en', mkt: 'en-US' };
}

/**
 * Provider 1: Live News Search (Google News RSS Feed with retry + edition adaptation)
 */
export async function queryNewsProvider(queryText, language = 'en', edition = null) {
  const ed = edition || { gl: 'IN', hl: 'en-IN', ceid: 'IN:en' };
  const gl = language === 'gu' ? 'IN' : ed.gl;
  const hl = language === 'gu' ? 'gu-IN' : ed.hl;
  const ceid = language === 'gu' ? 'IN:gu' : ed.ceid;

  const cleanQuery = encodeURIComponent(queryText.trim().slice(0, 120));
  const url = `https://news.google.com/rss/search?q=${cleanQuery}&hl=${hl}&gl=${gl}&ceid=${ceid}`;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
          Accept: 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8'
        },
        signal: AbortSignal.timeout(5500)
      });

      if ((res.status === 429 || res.status === 503) && attempt === 0) {
        await new Promise(r => setTimeout(r, 320));
        continue;
      }
      if (!res.ok) return { provider: 'GoogleNewsRSS', status: 'error', error: `HTTP ${res.status}`, items: [] };

      const xml = await res.text();
      const items = [];
      const itemRegex = /<item>([\s\S]*?)<\/item>/gi;
      let match;

      while ((match = itemRegex.exec(xml)) !== null && items.length < 8) {
        const itemBlock = match[1];
        const titleMatch = itemBlock.match(/<title>([\s\S]*?)<\/title>/i);
        const rawTitle = titleMatch ? sanitizeSnippetText(titleMatch[1]) : '';

        let articleTitle = rawTitle;
        let publisherName = '';
        if (rawTitle.includes(' - ')) {
          const parts = rawTitle.split(' - ');
          publisherName = parts.pop().trim();
          articleTitle = parts.join(' - ').trim();
        }

        const linkMatch = itemBlock.match(/<link>([\s\S]*?)<\/link>/i);
        const articleUrl = linkMatch ? linkMatch[1].trim() : '';

        const dateMatch = itemBlock.match(/<pubDate>([\s\S]*?)<\/pubDate>/i);
        const pubDate = dateMatch ? new Date(dateMatch[1]).toISOString() : new Date().toISOString();

        const sourceMatch = itemBlock.match(/<source[^>]*url=["']([^"']+)["'][^>]*>([\s\S]*?)<\/source>/i);
        let sourceDomainUrl = articleUrl;
        if (sourceMatch) {
          if (sourceMatch[1]) sourceDomainUrl = sourceMatch[1].trim();
          if (!publisherName) publisherName = sanitizeSnippetText(sourceMatch[2]);
        }

        const descMatch = itemBlock.match(/<description>([\s\S]*?)<\/description>/i);
        let snippet = sanitizeSnippetText(descMatch ? descMatch[1] : articleTitle);
        if (!snippet || snippet.toLowerCase().startsWith(articleTitle.toLowerCase())) {
          snippet = articleTitle;
        }

        if (articleTitle && articleUrl) {
          const publisherInfo = identifyPublisher(sourceDomainUrl, publisherName);
          const tierMeta = publisherInfo.outletTier
            ? { outletTier: publisherInfo.outletTier, weight: publisherInfo.sourceWeight || 1.0 }
            : classifyOutletTier(publisherInfo.domain, publisherInfo.name);

          items.push({
            sourceName: publisherInfo.name,
            publisherDomain: publisherInfo.domain,
            reliabilityTier: publisherInfo.reliabilityTier,
            outletTier: tierMeta.outletTier,
            sourceWeight: tierMeta.weight,
            articleTitle,
            url: articleUrl,
            snippet,
            publishedAt: pubDate,
            provider: 'News Index'
          });
        }
      }

      return { provider: 'News Aggregation Feed', status: 'ok', items };
    } catch (err) {
      if (attempt === 0) {
        await new Promise(r => setTimeout(r, 200));
        continue;
      }
      return { provider: 'News Aggregation Feed', status: 'failed', error: err.message, items: [] };
    }
  }
  return { provider: 'News Aggregation Feed', status: 'error', error: 'Retry exhausted', items: [] };
}

/**
 * Provider 1B: Bing News RSS Feed (returns real article lead snippets alongside headlines)
 */
export async function queryBingNewsProvider(queryText, mkt = 'en-US') {
  const cleanQuery = encodeURIComponent(queryText.trim().slice(0, 120));
  const url = `https://www.bing.com/news/search?q=${cleanQuery}&format=rss&mkt=${encodeURIComponent(mkt)}`;

  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
        Accept: 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8'
      },
      signal: AbortSignal.timeout(5000)
    });
    if (!res.ok) return { provider: 'Bing News Feed', status: 'error', error: `HTTP ${res.status}`, items: [] };

    const xml = await res.text();
    const items = [];
    const itemRegex = /<item>([\s\S]*?)<\/item>/gi;
    let match;

    while ((match = itemRegex.exec(xml)) !== null && items.length < 7) {
      const itemBlock = match[1];
      const titleMatch = itemBlock.match(/<title>([\s\S]*?)<\/title>/i);
      const articleTitle = titleMatch ? sanitizeSnippetText(titleMatch[1]) : '';

      const linkMatch = itemBlock.match(/<link>([\s\S]*?)<\/link>/i);
      const rawBingLink = linkMatch ? sanitizeSnippetText(linkMatch[1]) : '';
      let articleUrl = rawBingLink;
      try {
        const u = new URL(rawBingLink);
        const target = u.searchParams.get('url');
        if (target && /^https?:\/\//i.test(target)) articleUrl = target;
      } catch {
        // Keep raw link if unparseable
      }

      const descMatch = itemBlock.match(/<description>([\s\S]*?)<\/description>/i);
      const snippet = sanitizeSnippetText(descMatch ? descMatch[1] : articleTitle) || articleTitle;

      const dateMatch = itemBlock.match(/<pubDate>([\s\S]*?)<\/pubDate>/i);
      const pubDate = dateMatch ? new Date(dateMatch[1]).toISOString() : new Date().toISOString();

      const srcMatch = itemBlock.match(/<News:Source>([\s\S]*?)<\/News:Source>/i);
      const rawSourceName = srcMatch ? sanitizeSnippetText(srcMatch[1]) : '';
      const cleanSourceName = rawSourceName.replace(/\s+on\s+(?:msn|yahoo.*)$/i, '').trim();

      if (articleTitle && articleUrl) {
        const publisherInfo = identifyPublisher(articleUrl, cleanSourceName);
        const tierMeta = publisherInfo.outletTier
          ? { outletTier: publisherInfo.outletTier, weight: publisherInfo.sourceWeight || 1.0 }
          : classifyOutletTier(publisherInfo.domain, publisherInfo.name);

        items.push({
          sourceName: publisherInfo.name,
          publisherDomain: publisherInfo.domain,
          reliabilityTier: publisherInfo.reliabilityTier,
          outletTier: tierMeta.outletTier,
          sourceWeight: tierMeta.weight,
          articleTitle,
          url: articleUrl,
          snippet,
          publishedAt: pubDate,
          provider: 'Bing News Index'
        });
      }
    }

    return { provider: 'Bing News Index', status: 'ok', items };
  } catch (err) {
    return { provider: 'Bing News Index', status: 'failed', error: err.message, items: [] };
  }
}

/**
 * Provider 2: Full-Text Encyclopedia Search (Wikipedia API)
 */
export async function queryWikipediaProvider(queryText, language = 'en') {
  const domain = language === 'gu' ? 'gu.wikipedia.org' : 'en.wikipedia.org';
  const clean = encodeURIComponent(queryText.trim().slice(0, 90));
  const url = `https://${domain}/w/api.php?action=query&list=search&srsearch=${clean}&utf8=1&format=json&srlimit=3`;

  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'VeriScope-ProofDesk/3.0 (Academic Fact Verification)' },
      signal: AbortSignal.timeout(4500)
    });

    if (!res.ok) return { provider: 'Wikipedia Knowledge API', status: 'error', items: [] };
    const data = await res.json();
    const searchResults = data?.query?.search || [];

    const items = searchResults.map(entry => ({
      sourceName: `Wikipedia (${entry.title})`,
      publisherDomain: domain,
      reliabilityTier: 'Background reference',
      outletTier: 'background',
      isBackgroundReference: true,
      sourceWeight: 0,
      articleTitle: sanitizeSnippetText(entry.title),
      url: `https://${domain}/wiki/${encodeURIComponent(entry.title.replace(/\s+/g, '_'))}`,
      snippet: sanitizeSnippetText(entry.snippet),
      publishedAt: entry.timestamp || new Date().toISOString(),
      provider: 'Encyclopedic Knowledge Graph'
    }));

    return { provider: 'Wikipedia Knowledge API', status: 'ok', items };
  } catch (err) {
    return { provider: 'Wikipedia Knowledge API', status: 'failed', error: err.message, items: [] };
  }
}

const FACT_CHECK_META_WORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'into', 'about', 'over', 'under',
  'after', 'before', 'were', 'was', 'are', 'has', 'have', 'had', 'not', 'but', 'only',
  'being', 'his', 'her', 'their', 'its', 'who', 'what', 'when', 'where', 'which', 'while',
  'fact', 'check', 'factcheck', 'facts', 'fake', 'false', 'falsely', 'viral', 'video',
  'videos', 'photo', 'photos', 'image', 'images', 'picture', 'pictures', 'clip', 'clips',
  'post', 'posts', 'shared', 'sharing', 'share', 'claim', 'claims', 'claimed', 'debunk',
  'debunked', 'debunking', 'misleading', 'hoax', 'truth', 'reality', 'real', 'incident',
  'shows', 'showing', 'seen', 'social', 'media', 'users', 'user', 'online', 'distressed',
  'old', 'recent', 'recently', 'actually', 'spread', 'spreading', 'story', 'news', 'report',
  'reports', 'reported', 'according', 'determine', 'authenticity', 'reverse', 'frames',
  'allegedly', 'occurred', 'pretext', 'scripted', 'script', 'article', 'boom', 'alt',
  'altnews', 'newschecker', 'factly', 'vishvas', 'factcrescendo', 'webqoof', 'pib'
]);

const IRREGULAR_STEMS = {
  caught: 'catch',
  fled: 'flee',
  sold: 'sell',
  shot: 'shoot',
  died: 'die',
  women: 'woman',
  men: 'man',
  children: 'child'
};

function stemSubstantiveWord(word) {
  const w = word.toLowerCase().replace(/^'+|'+$/g, '');
  if (IRREGULAR_STEMS[w]) return IRREGULAR_STEMS[w];
  if (w.length > 5 && w.endsWith('ing')) return w.slice(0, -3);
  if (w.length > 5 && w.endsWith('ied')) return w.slice(0, -3) + 'y';
  if (w.length > 5 && w.endsWith('ed')) return w.slice(0, -2);
  if (w.length > 4 && w.endsWith('es') && !w.endsWith('ses')) return w.slice(0, -2);
  if (w.length > 4 && w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
  return w;
}

function extractSubstantiveTokens(text = '') {
  const words = String(text)
    .replace(/['’]s\b/gi, '')
    .replace(/[^\w\s\u0A80-\u0AFF-]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  const tokens = new Set();
  for (const raw of words) {
    const clean = raw.replace(/^-+|-+$/g, '').toLowerCase();
    if (clean.length < 3) continue;
    if (FACT_CHECK_META_WORDS.has(clean)) continue;
    const stemmed = stemSubstantiveWord(clean);
    if (stemmed.length < 3 || FACT_CHECK_META_WORDS.has(stemmed)) continue;
    tokens.add(stemmed);
  }
  return tokens;
}

function extractProperEntityTokens(texts = [], bodyText = '') {
  const entityTokens = new Set();
  const bodyLowerWords = new Set();

  if (bodyText) {
    // Words appearing strictly lowercase in prose sentences are common nouns/verbs, not proper names
    const matches = String(bodyText).slice(0, 5000).match(/\b[a-z]{3,}\b/g) || [];
    for (const w of matches) {
      bodyLowerWords.add(w);
      bodyLowerWords.add(stemSubstantiveWord(w));
    }
  }

  for (const text of texts) {
    if (!text) continue;
    const words = String(text).replace(/['’]s\b/gi, '').split(/\s+/).filter(Boolean);
    const alphaWords = words.filter(w => /^[A-Za-z]/.test(w.replace(/^[^A-Za-z]+/, '')));
    const capCount = alphaWords.filter(w => /^[A-Z]/.test(w.replace(/^[^A-Za-z]+/, ''))).length;
    const isTitleCase = alphaWords.length >= 4 && capCount / alphaWords.length >= 0.65;

    // If headline/text is Title Case and we have no bodyText casing signal, skip guessing entities from it
    if (isTitleCase && bodyLowerWords.size === 0) continue;

    for (let i = 0; i < words.length; i++) {
      const cleaned = words[i].replace(/^[^\w]+|[^\w]+$/g, '');
      if (cleaned.length < 3) continue;
      if (!/^[A-Z][a-zA-Z0-9-]+$/.test(cleaned)) continue;
      const low = cleaned.toLowerCase();
      const stemmed = stemSubstantiveWord(low);
      if (FACT_CHECK_META_WORDS.has(low) || FACT_CHECK_META_WORDS.has(stemmed)) continue;

      if (bodyLowerWords.size > 0) {
        if (!bodyLowerWords.has(low) && !bodyLowerWords.has(stemmed)) {
          entityTokens.add(stemmed);
        }
      } else if (i > 0 || /^(?:India|Bihar|Delhi|Mumbai|Gujarat|Bengal|Assam)/.test(cleaned)) {
        entityTokens.add(stemmed);
      }
    }
  }
  return entityTokens;
}

function normalizeArticleUrl(rawUrl = '') {
  try {
    const u = new URL(rawUrl.trim());
    u.hash = '';
    for (const k of Array.from(u.searchParams.keys())) {
      if (/^(?:utm_|fbclid|gclid|oc|ref_src|ig_rid)/i.test(k)) {
        u.searchParams.delete(k);
      }
    }
    u.hostname = u.hostname.replace(/^www\./, '').toLowerCase();
    return u.toString().replace(/\/$/, '').toLowerCase();
  } catch {
    return String(rawUrl || '').trim().toLowerCase().replace(/\/$/, '');
  }
}

function normalizeDomain(domain = '') {
  return String(domain || '').trim().replace(/^www\./i, '').toLowerCase();
}

function domainsRelated(domA = '', domB = '') {
  const a = normalizeDomain(domA);
  const b = normalizeDomain(domB);
  if (!a || !b) return false;
  return a === b || a.endsWith(`.${b}`) || b.endsWith(`.${a}`);
}

function tryDecodeGoogleNewsEmbeddedUrl(rawUrl = '') {
  try {
    const u = new URL(rawUrl);
    if (!u.hostname.includes('news.google.com')) return null;
    const m = u.pathname.match(/\/articles\/([A-Za-z0-9_-]+)/);
    if (!m) return null;
    const b64 = m[1].replace(/-/g, '+').replace(/_/g, '/');
    const decoded = Buffer.from(b64, 'base64').toString('utf8');
    const urlMatch = decoded.match(/https?:\/\/[A-Za-z0-9\-._~:/?#[\]@!$&'()*+,;=%]+/i);
    return urlMatch ? urlMatch[0] : null;
  } catch {
    return null;
  }
}

async function resolvesToSubmittedUrl(candidateUrl, submittedUrlNorm) {
  if (!candidateUrl || !submittedUrlNorm) return false;
  if (normalizeArticleUrl(candidateUrl) === submittedUrlNorm) return true;
  const embedded = tryDecodeGoogleNewsEmbeddedUrl(candidateUrl);
  if (embedded && normalizeArticleUrl(embedded) === submittedUrlNorm) return true;

  // Fallback HTTP redirect check for non-encrypted / opaque redirect URLs when needed
  try {
    const res = await fetch(candidateUrl, {
      method: 'GET',
      redirect: 'follow',
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
      signal: AbortSignal.timeout(2500)
    });
    if (res.url && normalizeArticleUrl(res.url) === submittedUrlNorm) {
      return true;
    }
  } catch {
    // Ignore transient network errors
  }
  return false;
}

function extractProperNameBigrams(text = '') {
  const bigrams = [];
  const words = String(text)
    .replace(/['’]s\b/gi, '')
    .split(/\s+/)
    .map(w => w.replace(/^[^\w]+|[^\w]+$/g, ''))
    .filter(Boolean);

  for (let i = 0; i < words.length - 1; i++) {
    const w1 = words[i];
    const w2 = words[i + 1];
    if (
      w1.length >= 3 &&
      w2.length >= 3 &&
      /^[A-Z][a-z]+$/.test(w1) &&
      /^[A-Z][a-z]+$/.test(w2) &&
      !FACT_CHECK_META_WORDS.has(w1.toLowerCase()) &&
      !FACT_CHECK_META_WORDS.has(w2.toLowerCase())
    ) {
      bigrams.push([stemSubstantiveWord(w1), stemSubstantiveWord(w2)]);
    }
  }
  return bigrams;
}

function buildFactCheckReferenceProfile(claimText = '', headline = '', context = {}) {
  const headlineStr = String(headline || '').trim();
  const claimStr = String(context.originalClaim || claimText || '').trim();
  const fallbackClaimStr = String(claimText || '').trim();

  const headlineTokens = extractSubstantiveTokens(headlineStr);
  const claimTokens = extractSubstantiveTokens(claimStr);
  const fallbackTokens = extractSubstantiveTokens(fallbackClaimStr);

  const refTokens = new Set([...headlineTokens, ...claimTokens, ...fallbackTokens]);

  // Entities from sentence-case claim & headline (using bodyText casing to separate proper names from Title Case common words)
  const properEntities = extractProperEntityTokens([claimStr, fallbackClaimStr, headlineStr], context.bodyText || '');

  // Treat properEntities (when derived accurately via sentence/bodyText casing) AND 2-word proper names
  // from non-Title-Case sentences as entity tokens, leaving remaining tokens as event/subject context.
  const nameTokens = new Set(properEntities);
  for (const [t1, t2] of extractProperNameBigrams(claimStr !== headlineStr ? claimStr : '')) {
    nameTokens.add(t1);
    nameTokens.add(t2);
  }
  const eventSubjectTokens = new Set(
    Array.from(refTokens).filter(t => !nameTokens.has(t))
  );

  // Rank substantive search terms:
  // Prefer specific entities (locations/names appearing in sentence case) and terms reinforced
  // across BOTH headline and claim text (e.g., Muzaffarpur, father, daughter) over one-off adjectives.
  const tokenScores = new Map();
  const displayForm = new Map();

  const addSourceWords = (str, weight, isEntitySource = false) => {
    const rawWords = String(str)
      .replace(/['’]s\b/gi, '')
      .replace(/[^\w\s\u0A80-\u0AFF-]/g, ' ')
      .split(/\s+/)
      .filter(Boolean);
    const seenInSource = new Set();
    for (const raw of rawWords) {
      const clean = raw.replace(/^-+|-+$/g, '');
      if (clean.length < 3) continue;
      const low = clean.toLowerCase();
      const stem = stemSubstantiveWord(low);
      if (FACT_CHECK_META_WORDS.has(low) || FACT_CHECK_META_WORDS.has(stem)) continue;
      if (!seenInSource.has(stem)) {
        seenInSource.add(stem);
        let boost = weight;
        if (properEntities.has(stem)) boost += 3;
        if (isEntitySource && properEntities.has(stem)) boost += 1;
        tokenScores.set(stem, (tokenScores.get(stem) || 0) + boost);
      }
      if (!displayForm.has(stem)) {
        displayForm.set(stem, clean);
      }
    }
  };

  addSourceWords(claimStr, 3, true);
  addSourceWords(headlineStr, 2, false);
  if (fallbackClaimStr && fallbackClaimStr !== claimStr) {
    addSourceWords(fallbackClaimStr, 1, true);
  }

  const rankedTerms = Array.from(tokenScores.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([stem]) => displayForm.get(stem));

  return {
    headline: headlineStr,
    headlineNormTokens: tokenizeForSimilarity(headlineStr),
    refTokens,
    properEntities,
    eventSubjectTokens,
    searchTerms: rankedTerms.slice(0, 5),
    focusedTerms: rankedTerms.slice(0, 3)
  };
}

function isNonArticleIndexTitle(title = '') {
  const t = String(title || '').trim();
  if (!t || t.length < 15) return true;
  if (/^(?:fact\s*checks?|politics|home|archives?|news|videos?)$/i.test(t)) return true;
  if (/^screenshot\s+\d{4}-\d{2}-\d{2}/i.test(t)) return true;
  if (/\barchives?\s*-\s*page\s+\d+\b/i.test(t)) return true;
  if (/alternative news and views in the post-truth world/i.test(t)) return true;
  return false;
}

function isFactCheckCandidate(item) {
  const dom = normalizeDomain(item.publisherDomain || '');
  const titleLow = (item.articleTitle || '').toLowerCase();
  const urlLow = (item.url || '').toLowerCase();
  const pubLow = (item.sourceName || '').toLowerCase();

  const matchedOutlet = FACT_CHECK_DOMAINS.find(
    f => domainsRelated(dom, f.domain) || pubLow.includes(f.name.toLowerCase())
  );

  const hasExplicitFactCheckCue =
    /fact[\s-]?check|webqoof|fake|false|falsely|debunk|misleading|hoax|scripted|morphed|doctored|edited/i.test(
      `${titleLow} ${urlLow}`
    );

  if (matchedOutlet?.dedicatedFactChecker) return true;
  if (matchedOutlet?.hybridOutlet) return hasExplicitFactCheckCue;
  return hasExplicitFactCheckCue;
}

function evaluateFactCheckTopicRelevance(candidateTitle, refProfile) {
  const candTokens = extractSubstantiveTokens(candidateTitle);
  if (candTokens.size < 2) {
    return { relevant: false, reason: 'Insufficient substantive topic terms in candidate title' };
  }

  let matchedCount = 0;
  let eventMatches = 0;
  const matchedTerms = [];
  for (const t of candTokens) {
    if (refProfile.refTokens.has(t)) {
      matchedCount++;
      matchedTerms.push(t);
      if (refProfile.eventSubjectTokens.has(t)) {
        eventMatches++;
      }
    }
  }

  let entityMatches = 0;
  for (const ent of refProfile.properEntities) {
    if (candTokens.has(ent)) entityMatches++;
  }

  const candidateCoverage = matchedCount / candTokens.size;

  if (refProfile.properEntities.size > 0 && entityMatches === 0) {
    return {
      relevant: false,
      reason: `Missing key story entities (${Array.from(refProfile.properEntities).join(', ')}); matched only isolated terms (${matchedTerms.join(', ') || 'none'})`
    };
  }

  if (refProfile.eventSubjectTokens.size >= 2 && eventMatches === 0) {
    return {
      relevant: false,
      reason: `Matched names only (${matchedTerms.join(', ') || 'none'}) with zero shared event/subject context`
    };
  }

  if (matchedCount < 3 && !(matchedCount >= 2 && entityMatches >= 1 && candidateCoverage >= 0.5)) {
    return {
      relevant: false,
      reason: `Low substantive topic overlap (${matchedCount} terms matched: ${matchedTerms.join(', ') || 'none'})`
    };
  }

  if (candidateCoverage < 0.35) {
    return {
      relevant: false,
      reason: `Different event/subject (${Math.round(candidateCoverage * 100)}% of candidate terms match submitted story)`
    };
  }

  return {
    relevant: true,
    matchedCount,
    entityMatches,
    eventMatches,
    candidateCoverage: +candidateCoverage.toFixed(2)
  };
}

/**
 * Provider 3: Google Fact Check Tools API + Indian & IFCN Fact-Checkers
 */
export async function queryFactCheckers(claimText, headline = '', context = {}, options = {}) {
  const refProfile = buildFactCheckReferenceProfile(claimText, headline, context);
  const queryBase = (headline || claimText || '').replace(/[^\w\s\u0A80-\u0AFF]/g, ' ').trim().slice(0, 90);
  const matches = [];
  const rejectedMatches = [];
  const checkedSources = [
    'PIB Fact Check',
    'Alt News',
    'BOOM FactCheck',
    'Factly',
    'Vishvas News',
    'Newschecker',
    'FactCrescendo'
  ];
  let googleApiUsed = false;

  const submittedUrlNorm = context.submittedUrl ? normalizeArticleUrl(context.submittedUrl) : '';
  let submittedDomain = normalizeDomain(context.submittedDomain || '');
  if (!submittedDomain && context.submittedUrl) {
    try {
      submittedDomain = normalizeDomain(new URL(context.submittedUrl).hostname);
    } catch {
      submittedDomain = '';
    }
  }
  const submittedPublisherNorm = String(context.submittedPublisher || '').trim().toLowerCase();

  const frozenMode = Array.isArray(options.frozenFactCheckCandidates);
  const rawCandidates = frozenMode ? [...options.frozenFactCheckCandidates] : [];

  if (frozenMode) {
    checkedSources.unshift(options.googleApiConfigured ? 'Google Fact Check Tools API' : 'Google Fact Check Index (via IFCN RSS)');
    googleApiUsed = Boolean(options.googleApiConfigured);
  } else {
    // A. Google Fact Check Tools API (Server-side API key only)
    const apiKey = process.env.GOOGLE_FACT_CHECK_API_KEY;
    if (apiKey && (refProfile.searchTerms.length > 0 || queryBase)) {
      googleApiUsed = true;
      checkedSources.unshift('Google Fact Check Tools API');
      const apiQuery = (refProfile.searchTerms.join(' ') || queryBase).slice(0, 90);
      try {
        const apiUrl = `https://factchecktools.googleapis.com/v1alpha1/claims:search?query=${encodeURIComponent(apiQuery)}&key=${encodeURIComponent(apiKey)}`;
        const res = await fetch(apiUrl, { signal: AbortSignal.timeout(4500) });
        if (res.ok) {
          const data = await res.json();
          (data.claims || []).slice(0, 6).forEach(fc => {
            const rev = fc.claimReview?.[0];
            if (rev) {
              let revDomain = '';
              try {
                revDomain = normalizeDomain(new URL(rev.url).hostname);
              } catch {
                revDomain = '';
              }
              rawCandidates.push({
                sourceName: rev.publisher?.name || rev.publisher?.site || 'Fact Check Registry',
                publisherDomain: revDomain || normalizeDomain(rev.publisher?.site || ''),
                rating: rev.textualRating || 'Reviewed',
                articleTitle: fc.text || rev.title || apiQuery,
                url: rev.url,
                source: 'Google Fact Check API',
                isFactCheckExplicit: true
              });
            }
          });
        }
      } catch {
        // Fail gracefully without crashing scan
      }
    } else {
      checkedSources.unshift('Google Fact Check Index (via IFCN RSS)');
    }

    // B. Indian Fact-Checkers & IFCN scoped RSS queries (each kept <= 120 chars so no site: filters get truncated)
    const focusedPhrase = (refProfile.focusedTerms?.join(' ') || refProfile.searchTerms.slice(0, 3).join(' ')).trim();
    const broaderPhrase = refProfile.searchTerms.join(' ').trim();
    if (focusedPhrase) {
      const group1Sites = ['altnews.in', 'boomlive.in', 'factly.in', 'newschecker.in']
        .filter(d => !domainsRelated(d, submittedDomain))
        .map(d => `site:${d}`)
        .join(' OR ');

      const group2Sites = ['vishvasnews.com', 'factcrescendo.com', 'pib.gov.in', 'snopes.com', 'politifact.com']
        .filter(d => !domainsRelated(d, submittedDomain))
        .map(d => `site:${d}`)
        .join(' OR ');

      const rssQueries = [];
      if (group1Sites) rssQueries.push(`${focusedPhrase} (${group1Sites})`.slice(0, 120));
      if (group2Sites) rssQueries.push(`${focusedPhrase} (${group2Sites})`.slice(0, 120));
      rssQueries.push(`${focusedPhrase} "fact check"`.slice(0, 120));
      if (broaderPhrase && broaderPhrase !== focusedPhrase) {
        rssQueries.push(`${broaderPhrase} "fact check"`.slice(0, 120));
      }

      const rssResults = await Promise.allSettled(rssQueries.map(q => queryNewsProvider(q, 'en')));
      for (const res of rssResults) {
        if (res.status === 'fulfilled' && res.value?.status === 'ok') {
          for (const item of res.value.items) {
            rawCandidates.push({
              ...item,
              source: 'Indian / IFCN Fact-Checker'
            });
          }
        }
      }
    }
  }

  // C. Filter, deduplicate, prevent self-corroboration, and enforce substantive topic relevance
  const seenCandidateKeys = new Set();

  for (const item of rawCandidates) {
    const title = String(item.articleTitle || '').trim();
    const url = String(item.url || '').trim();
    const urlNorm = normalizeArticleUrl(url);
    const titleNormKey = `${normalizeDomain(item.publisherDomain || item.sourceName)}::${title.toLowerCase().slice(0, 75)}`;

    if (!title || !url || seenCandidateKeys.has(urlNorm) || seenCandidateKeys.has(titleNormKey)) {
      continue;
    }
    seenCandidateKeys.add(urlNorm);
    seenCandidateKeys.add(titleNormKey);

    if (isNonArticleIndexTitle(title)) {
      rejectedMatches.push({
        publisher: item.sourceName,
        title,
        url,
        reason: 'Index/category/media page, not a fact-check article'
      });
      continue;
    }

    // Check 1: Direct URL / Google News decoded URL / redirect resolution match
    let candDomain = normalizeDomain(item.publisherDomain || '');
    const embeddedUrl = tryDecodeGoogleNewsEmbeddedUrl(url);
    if (!candDomain || candDomain === 'news.google.com') {
      const targetForDomain = embeddedUrl || url;
      try {
        candDomain = normalizeDomain(new URL(targetForDomain).hostname);
      } catch {
        candDomain = '';
      }
    }

    const isSameUrl =
      (submittedUrlNorm && urlNorm === submittedUrlNorm) ||
      (submittedUrlNorm && embeddedUrl && normalizeArticleUrl(embeddedUrl) === submittedUrlNorm) ||
      (!frozenMode && submittedUrlNorm && candDomain === 'news.google.com' && (await resolvesToSubmittedUrl(url, submittedUrlNorm)));

    if (isSameUrl) {
      rejectedMatches.push({
        publisher: item.sourceName,
        title,
        url,
        reason: 'Excluded submitted article own URL / resolved Google News link (self-corroboration)'
      });
      continue;
    }

    // Check 2: Submitted publisher exclusion
    const pubLow = String(item.sourceName || '').trim().toLowerCase();
    const samePublisher =
      (submittedDomain && candDomain && domainsRelated(candDomain, submittedDomain)) ||
      (submittedPublisherNorm && pubLow && (pubLow === submittedPublisherNorm || pubLow.includes(submittedPublisherNorm) || submittedPublisherNorm.includes(pubLow)));

    if (samePublisher) {
      rejectedMatches.push({
        publisher: item.sourceName,
        title,
        url,
        reason: `Excluded submitted publisher (${item.sourceName}) — cannot independently corroborate itself`
      });
      continue;
    }

    // Check 3: Duplicate or near-identical headline to submitted article or already-accepted match
    const candTitleTokens = tokenizeForSimilarity(title);
    const simWithSubmitted = jaccardSimilarity(refProfile.headlineNormTokens, candTitleTokens);
    if (simWithSubmitted >= 0.7) {
      rejectedMatches.push({
        publisher: item.sourceName,
        title,
        url,
        reason: 'Excluded duplicate or near-identical copy of submitted article'
      });
      continue;
    }

    const isDuplicateAccepted = matches.some(
      m =>
        normalizeArticleUrl(m.url) === urlNorm ||
        jaccardSimilarity(tokenizeForSimilarity(m.title), candTitleTokens) >= 0.7
    );
    if (isDuplicateAccepted) {
      rejectedMatches.push({
        publisher: item.sourceName,
        title,
        url,
        reason: 'Excluded duplicate fact-check article'
      });
      continue;
    }

    // Check 4: Verify candidate is actually a fact-check article
    if (!item.isFactCheckExplicit && !isFactCheckCandidate(item)) {
      rejectedMatches.push({
        publisher: item.sourceName,
        title,
        url,
        reason: 'General news article without fact-check/debunk indicators'
      });
      continue;
    }

    // Check 5: Enforce substantive entity, location & subject similarity
    const relevance = evaluateFactCheckTopicRelevance(title, refProfile);
    if (!relevance.relevant) {
      rejectedMatches.push({
        publisher: item.sourceName,
        title,
        url,
        reason: relevance.reason
      });
      continue;
    }

    const ratingMatch = title.match(/\b(false|fake|misleading|true|unverified|hoax|satire|scripted)\b/i);
    matches.push({
      publisher: item.sourceName,
      rating: item.rating || (ratingMatch ? ratingMatch[1].toUpperCase() : 'Fact-Check Article'),
      title,
      url,
      source: item.source
    });
  }

  return {
    checked: true,
    googleApiConfigured: googleApiUsed,
    checkedSources,
    matches,
    rejectedMatches: rejectedMatches.slice(0, 15),
    foundCount: matches.length,
    summary:
      matches.length > 0
        ? `${matches.length} existing fact-check${matches.length > 1 ? 's' : ''} found`
        : 'No existing fact-checks found',
    ...(options.captureRawSnapshot ? { _rawCandidates: rawCandidates } : {})
  };
}

const PRIMARY_ARCHIVE_DOMAINS = [
  'archive.is',
  'archive.ph',
  'archive.today',
  'archive.md',
  'web.archive.org',
  'perma.cc'
];

const GENERIC_PROMO_ANCHOR_REGEX =
  /^(?:follow(?:\s+us)?|subscribe|facebook|twitter|x|instagram|youtube|whatsapp|telegram|share|donate|support(?:\s+us)?|click\s+here|read\s+more|archive)$/i;

function classifyPrimarySourceCandidate(link, originDomain = '') {
  const rawUrl = String(link?.url || '').trim();
  const anchor = String(link?.text || '').trim();
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { accepted: false, reason: 'Malformed outbound URL' };
  }

  const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();
  const path = parsed.pathname || '/';
  const lowerUrl = rawUrl.toLowerCase();

  if (originDomain && domainsRelated(host, originDomain)) {
    return { accepted: false, reason: 'Same-domain internal link' };
  }

  if (PRIMARY_ARCHIVE_DOMAINS.some(d => domainsRelated(host, d))) {
    return {
      accepted: false,
      reason: 'Secondary web archive snapshot, not an original primary source'
    };
  }

  // Generic YouTube / Vimeo channels, profiles, or non-video pages
  if (/^(?:m\.)?(?:youtube\.com|youtu\.be|vimeo\.com)$/i.test(host)) {
    if (host.includes('youtube.com')) {
      const hasVideoId = parsed.searchParams.has('v') && parsed.searchParams.get('v').length >= 6;
      const isSpecificVideoPath = /^\/(?:shorts|live|embed)\/[A-Za-z0-9_-]{5,}/i.test(path);
      if (hasVideoId || isSpecificVideoPath) {
        return {
          accepted: true,
          sourceType: 'Video / Lecture Recording',
          parsed,
          platform: 'youtube'
        };
      }
      return {
        accepted: false,
        reason: 'Generic YouTube channel/profile/feed link, not a specific video'
      };
    }
    if (host === 'youtu.be' && /^\/[A-Za-z0-9_-]{6,}/.test(path)) {
      return { accepted: true, sourceType: 'Video / Lecture Recording', parsed, platform: 'youtube' };
    }
    if (host.includes('vimeo.com') && /^\/\d{5,}/.test(path)) {
      return { accepted: true, sourceType: 'Video / Lecture Recording', parsed, platform: 'vimeo' };
    }
    return { accepted: false, reason: 'Generic video platform link without a specific video ID' };
  }

  // Instagram: allow only specific posts / Reels / IGTV, reject profiles
  if (domainsRelated(host, 'instagram.com')) {
    if (/^\/(?:reel|p|tv)\/[A-Za-z0-9_-]+/i.test(path)) {
      return {
        accepted: true,
        sourceType: 'Instagram Post / Reel',
        parsed,
        platform: 'instagram'
      };
    }
    return {
      accepted: false,
      reason: 'Generic Instagram profile link, not a specific post or Reel'
    };
  }

  // X / Twitter: allow only specific status posts, reject profiles & intents
  if (domainsRelated(host, 'x.com') || domainsRelated(host, 'twitter.com')) {
    if (/\/intent\//i.test(path)) {
      return { accepted: false, reason: 'Social sharing intent link' };
    }
    if (/^\/[A-Za-z0-9_]+\/status\/\d+/i.test(path)) {
      return {
        accepted: true,
        sourceType: 'X / Twitter Post',
        parsed,
        platform: 'x'
      };
    }
    return {
      accepted: false,
      reason: 'Generic X/Twitter profile or publisher promotional link, not a specific post'
    };
  }

  // Facebook / other social platforms: reject generic profiles & pages, allow only specific post/video URLs
  if (/^(?:m\.|l\.)?(?:facebook\.com|fb\.com|threads\.net|linkedin\.com|t\.me|wa\.me|whatsapp\.com)$/i.test(host)) {
    const isSpecificSocialPost =
      /\/(?:posts|permalink|reel|videos|watch|status|story\.php|photo\.php)\b/i.test(lowerUrl) ||
      /threads\.net\/@[^/]+\/post\//i.test(lowerUrl);
    if (isSpecificSocialPost && !/\/sharer/i.test(lowerUrl)) {
      return { accepted: true, sourceType: 'Social Media Post', parsed, platform: host };
    }
    return {
      accepted: false,
      reason: 'Generic social-media profile or publisher promotional link'
    };
  }

  // Academic papers / DOIs / preprints (require non-root path)
  if (/arxiv\.org|nature\.com|science\.org|plos\.org|pubmed|doi\.org|thelancet/i.test(host)) {
    if (path.length > 1 && path !== '/') {
      return { accepted: true, sourceType: 'Academic Paper / Journal', parsed, platform: 'academic' };
    }
    return { accepted: false, reason: 'Academic domain homepage without a specific paper link' };
  }

  // Official government / multilateral records (require non-root path or document)
  if (/\.gov(?:\.[a-z]{2})?$|^(?:who\.int|un\.org|whitehouse\.gov|pib\.gov\.in|isro\.gov\.in)$/i.test(host)) {
    if ((path.length > 1 && path !== '/') || parsed.search.length > 1) {
      return {
        accepted: true,
        sourceType: 'Official Government / Agency Document',
        parsed,
        platform: 'official'
      };
    }
    return { accepted: false, reason: 'Official portal homepage without a specific record link' };
  }

  // Official org statements / direct PDF documents
  if (
    (/^(?:openai\.com|anthropic\.com|blog\.google|ai\.meta\.com|microsoft\.com)$/i.test(host) && path.length > 1) ||
    /\.pdf(?:$|\?)/i.test(lowerUrl)
  ) {
    if (GENERIC_PROMO_ANCHOR_REGEX.test(anchor)) {
      return { accepted: false, reason: 'Generic promotional anchor link' };
    }
    return {
      accepted: true,
      sourceType: /\.pdf(?:$|\?)/i.test(lowerUrl) ? 'Original PDF Document' : 'Official Organization Statement',
      parsed,
      platform: 'document'
    };
  }

  return {
    accepted: false,
    reason: 'Not a recognized original content post, video, official record, or primary document URL'
  };
}

function findNearbyContextWindow(bodyText = '', cues = []) {
  const text = String(bodyText || '');
  if (!text) return '';
  const lower = text.toLowerCase();

  for (const cue of cues) {
    const cleanCue = String(cue || '').trim().toLowerCase();
    if (cleanCue.length < 4) continue;
    const idx = lower.indexOf(cleanCue);
    if (idx !== -1) {
      const start = Math.max(0, idx - 140);
      const end = Math.min(text.length, idx + cleanCue.length + 180);
      return text.slice(start, end).replace(/\s+/g, ' ').trim();
    }
  }
  return '';
}

function evaluatePrimaryLinkContext(link, classification, articleMeta = {}, claimsWithEvidence = []) {
  const body = String(articleMeta.bodyText || '');
  const anchor = String(link.text || '').trim();
  const pathParts = classification.parsed.pathname.split('/').filter(Boolean);

  // Extract lookup cues (handles from X/anchor, author names from Instagram embeds, meaningful anchor phrases)
  const cues = [];
  if (classification.platform === 'x' && pathParts[0]) {
    cues.push(`@${pathParts[0]}`, pathParts[0]);
  }
  const handleMatch = anchor.match(/@([A-Za-z0-9_.]+)/);
  if (handleMatch) {
    cues.push(`@${handleMatch[1]}`, handleMatch[1].replace(/\d+$/, ''));
  }
  const igSharedBy = anchor.match(/shared by\s+([^(]+?)(?:\s*\(|$)/i);
  if (igSharedBy && igSharedBy[1].trim().length >= 4) {
    cues.push(igSharedBy[1].trim());
  }
  if (anchor.length >= 6 && !/^(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2},?\s+\d{4}$/i.test(anchor)) {
    cues.push(anchor);
  }

  const nearbySnippet = findNearbyContextWindow(body, cues);
  const combinedAnchorAndContext = `${anchor} ${nearbySnippet}`.trim();

  // Compare against story topic tokens (title + extracted claims)
  const claimTexts = claimsWithEvidence.map(c => c.claim?.text || c.text || '').join(' ');
  const storyTokens = extractSubstantiveTokens(`${articleMeta.title || ''} ${claimTexts}`);
  const contextTokens = extractSubstantiveTokens(combinedAnchorAndContext);

  let storyOverlap = 0;
  const matchedStoryTerms = [];
  for (const ct of contextTokens) {
    if (storyTokens.has(ct)) {
      storyOverlap++;
      matchedStoryTerms.push(ct);
    }
  }

  // Check whether nearby text describes this as an originating/evidence source vs viral claim under investigation
  const hasOriginalSourceCues =
    /\b(?:interview|behind-the-scenes|clarif(?:y|ied)|creator|original|posted several|footage|drama|film|shot|shoot|statement|press release|transcript|study|paper|report|published in|document)\b/i.test(
      combinedAnchorAndContext
    );
  const isViralRumorCitation =
    /\b(?:shared by x user|same clip was also shared|with (?:a similar|the) claim)\b/i.test(nearbySnippet) &&
    !hasOriginalSourceCues;

  const anchorHasSpecificIdentity = cues.some(c => nearbySnippet.toLowerCase().includes(c.toLowerCase())) || anchor.split(/\s+/).length >= 3;
  const contextRelevant =
    Boolean(nearbySnippet && (storyOverlap >= 1 || hasOriginalSourceCues)) ||
    (!nearbySnippet && storyOverlap >= 2);

  let contextRole = 'UNESTABLISHED';
  if (contextRelevant && isViralRumorCitation) {
    contextRole = 'CLAIMED_VIRAL_POST';
  } else if (contextRelevant && (hasOriginalSourceCues || anchorHasSpecificIdentity)) {
    contextRole = 'ORIGINAL_SOURCE_CANDIDATE';
  } else if (contextRelevant) {
    contextRole = 'RELATED_REFERENCE';
  }

  let relevanceScore = 0;
  if (nearbySnippet) relevanceScore += 25;
  relevanceScore += Math.min(40, storyOverlap * 12);
  if (hasOriginalSourceCues) relevanceScore += 25;
  if (isViralRumorCitation) relevanceScore -= 15;
  if (classification.platform === 'academic' || classification.platform === 'official') relevanceScore += 10;

  let contextReason = '';
  if (!nearbySnippet && storyOverlap < 2) {
    contextReason = 'Anchor text and article context do not clearly link this URL to the claim subject';
  } else if (isViralRumorCitation) {
    contextReason = `Referenced in article text (${matchedStoryTerms.slice(0, 4).join(', ') || 'context matched'}) as a viral claim post rather than an originating record`;
  } else if (hasOriginalSourceCues) {
    contextReason = `Anchor text and nearby article context cite this link as originating/supporting footage or documentation (${matchedStoryTerms.slice(0, 4).join(', ') || 'context matched'})`;
  } else {
    contextReason = `Contextually connected to the article (${matchedStoryTerms.slice(0, 4).join(', ') || 'anchor matched'})`;
  }

  return {
    contextRelevant,
    contextRole,
    relevanceScore,
    contextReason,
    matchedSnippet: nearbySnippet ? nearbySnippet.slice(0, 220) : null
  };
}

const AUTHORITATIVE_PRIMARY_HOSTS = new Set([
  'fide.com', 'fifa.com', 'icc-cricket.com', 'formula1.com', 'fia.com', 'uefa.com', 'premierleague.com', 'olympics.com', 'bcci.tv', 'atptour.com', 'wtatennis.com', 'nba.com', 'dbu.dk', 'thefa.com',
  'who.int', 'un.org', 'unesco.org', 'imf.org', 'worldbank.org', 'wto.org', 'ec.europa.eu', 'europarl.europa.eu',
  'nasa.gov', 'isro.gov.in', 'esa.int', 'cern.ch', 'nih.gov', 'cdc.gov', 'fda.gov', 'nhs.uk',
  'congress.gov', 'senate.gov', 'house.gov', 'supremecourt.gov', 'defense.gov', 'state.gov', 'parliament.uk',
  'ico.org.uk', 'fca.org.uk', 'ncsc.gov.uk', 'cbfcindia.gov.in', 'mib.gov.in', 'mea.gov.in', 'mha.gov.in',
  'rbi.org.in', 'sebi.gov.in', 'federalreserve.gov', 'sec.gov', 'ecb.europa.eu',
  'arxiv.org', 'nature.com', 'science.org', 'thelancet.com', 'nejm.org'
]);

const BROADCAST_MEDIA_GOV_HOSTS = new Set([
  'newsonair.gov.in', 'ddnews.gov.in', 'sansadtv.nic.in', 'pib.gov.in'
]);

function isAuthoritativePrimaryDomain(domainOrUrl = '') {
  const root = getRegistrableRootDomain(domainOrUrl);
  if (!root || root.includes('wikipedia.org') || BROADCAST_MEDIA_GOV_HOSTS.has(root)) return false;
  if (AUTHORITATIVE_PRIMARY_HOSTS.has(root)) return true;
  return /\.(?:gov|gov\.in|edu|ac\.in|ac\.uk|int|nic\.in)$/i.test(root);
}

/**
 * Evaluates cleaned article-body outbound links, retrieved evidence records, and optional
 * independently discovered official records, keeping unverified social links at 0 pts.
 */
export function checkPrimarySource(articleMeta = {}, claimsWithEvidence = [], discoveredOfficialRecords = []) {
  const links = articleMeta.outboundLinks || [];
  const body = articleMeta.bodyText || '';
  const originDomain = normalizeDomain(articleMeta.domain || '');

  const candidateLinks = [];
  const rejectedLinks = [];

  for (const link of links) {
    const classification = classifyPrimarySourceCandidate(link, originDomain);
    if (!classification.accepted) {
      rejectedLinks.push({
        url: link.url,
        domain: link.domain,
        text: link.text || '',
        reason: classification.reason
      });
      continue;
    }

    const ctx = evaluatePrimaryLinkContext(link, classification, articleMeta, claimsWithEvidence);
    candidateLinks.push({
      url: link.url,
      domain: link.domain,
      text: link.text || classification.sourceType,
      sourceType: classification.sourceType,
      linkPresent: true,
      contentVerified: false,
      contextRelevant: ctx.contextRelevant,
      contextRole: ctx.contextRole,
      relevanceScore: ctx.relevanceScore,
      contextReason: ctx.contextReason,
      matchedSnippet: ctx.matchedSnippet ? ctx.matchedSnippet.slice(0, 260) : null
    });
  }

  // Prioritize context-relevant originating candidates over viral-claim quotes or unestablished links
  candidateLinks.sort((a, b) => b.relevanceScore - a.relevanceScore);

  // Check retrieved claim evidence AND independently discovered official sources for authoritative records
  const authoritativeMatches = [];
  const seenAuthUrls = new Set();
  const collectAuthoritative = (sources, origin) => {
    for (const src of sources) {
      const dom = src.rootDomain || getRegistrableRootDomain(src.publisherDomain || src.url || '');
      if (!isAuthoritativePrimaryDomain(dom)) continue;
      if ((src.detailMatchScore || 0) < 30 && src.stance !== 'SUPPORT') continue;
      const key = (src.url || '').split('?')[0].toLowerCase();
      if (seenAuthUrls.has(key)) continue;
      seenAuthUrls.add(key);
      authoritativeMatches.push({
        sourceName: src.sourceName || dom,
        domain: dom,
        url: src.url,
        articleTitle: src.articleTitle,
        stance: src.stance,
        detailMatchScore: src.detailMatchScore || 0,
        origin
      });
    }
  };

  for (const item of claimsWithEvidence) {
    collectAuthoritative(item?.evidenceData?.coverage?.sources || [], 'CLAIM_EVIDENCE');
  }
  collectAuthoritative(discoveredOfficialRecords || [], 'INDEPENDENT_DISCOVERY');

  authoritativeMatches.sort((a, b) => {
    const stanceRank = s => (s === 'SUPPORT' ? 2 : s === 'DISCUSS' ? 1 : 0);
    return (stanceRank(b.stance) - stanceRank(a.stance)) || (b.detailMatchScore - a.detailMatchScore);
  });

  const topAuth = authoritativeMatches[0] || null;
  if (topAuth && (topAuth.stance === 'SUPPORT' || topAuth.detailMatchScore >= 33)) {
    const authorityScore = topAuth.stance === 'SUPPORT' ? 100 : 60;
    const isLinkedInBody = candidateLinks.some(c => getRegistrableRootDomain(c.domain) === topAuth.domain);
    return {
      status: 'FOUND',
      label: topAuth.stance === 'SUPPORT'
        ? 'Primary source: official record confirmed'
        : 'Primary source: official record matched',
      linkPresent: isLinkedInBody,
      linkedInArticle: isLinkedInBody,
      sourceOrigin: isLinkedInBody ? 'ARTICLE_OUTBOUND_LINK' : topAuth.origin,
      officialSearchAttempted: Boolean(discoveredOfficialRecords),
      authoritativeRecordFound: true,
      contentSupportsClaim: topAuth.stance === 'SUPPORT',
      contentVerified: true,
      authorityScore,
      relevanceStatus: topAuth.stance === 'SUPPORT' ? 'AUTHORITATIVE_CONFIRMED' : 'AUTHORITATIVE_CONTEXT_MATCHED',
      referenceName: `${topAuth.sourceName} (${topAuth.domain})`,
      url: topAuth.url,
      details: `Authoritative official/primary source identified: "${topAuth.articleTitle}" on ${topAuth.domain} (${topAuth.stance}, ${topAuth.detailMatchScore}% overlap)${isLinkedInBody ? ' — linked in article body' : ' — independently discovered outside article links'}.`,
      candidateLinks,
      authoritativeMatches,
      rejectedLinks
    };
  }

  const topLinkedAuth = candidateLinks.find(
    c =>
      c.contextRelevant &&
      (c.sourceType === 'Government / Official' || c.sourceType === 'Academic / Research') &&
      isAuthoritativePrimaryDomain(getRegistrableRootDomain(c.domain))
  );
  if (topLinkedAuth) {
    return {
      status: 'FOUND',
      label: 'Primary source: official record linked',
      linkPresent: true,
      linkedInArticle: true,
      sourceOrigin: 'ARTICLE_OUTBOUND_LINK',
      officialSearchAttempted: Boolean(discoveredOfficialRecords),
      authoritativeRecordFound: true,
      contentSupportsClaim: true,
      contentVerified: true,
      authorityScore: 85,
      relevanceStatus: 'AUTHORITATIVE_CONTEXT_MATCHED',
      referenceName: `${topLinkedAuth.text || topLinkedAuth.domain} (${topLinkedAuth.domain})`,
      url: topLinkedAuth.url,
      details: `Article links directly to an authoritative institutional/research domain (${topLinkedAuth.domain}) in matching claim context.`,
      candidateLinks,
      authoritativeMatches,
      rejectedLinks
    };
  }

  const topCandidate = candidateLinks[0] || null;
  if (topCandidate) {
    const anyContextMatched = candidateLinks.some(c => c.contextRelevant);
    const relevanceStatus = anyContextMatched ? 'CONTEXT_MATCHED' : 'UNESTABLISHED';

    return {
      status: 'UNVERIFIED',
      label: anyContextMatched
        ? 'Primary source: link present (not verified)'
        : 'Primary source: link present (relevance unverified)',
      linkPresent: true,
      linkedInArticle: true,
      sourceOrigin: 'ARTICLE_OUTBOUND_LINK',
      officialSearchAttempted: Boolean(discoveredOfficialRecords),
      authoritativeRecordFound: false,
      contentVerified: false,
      relevanceStatus,
      referenceName: topCandidate.text || topCandidate.sourceType,
      url: topCandidate.url,
      details: anyContextMatched
        ? `Found ${candidateLinks.length} potential source link${candidateLinks.length > 1 ? 's' : ''} (top match: "${topCandidate.text}" on ${topCandidate.domain}) with supporting article context. External linked content was not inspected, so verification remains unconfirmed.`
        : `Found ${candidateLinks.length} candidate external link${candidateLinks.length > 1 ? 's' : ''} (${topCandidate.domain}), but anchor text and surrounding article context could not confirm relevance or verify the linked content.`,
      candidateLinks,
      rejectedLinks
    };
  }

  // Extract genuine institutional or named document reference (never capture weekday/month phrases like "on Monday")
  const namedInstStmtMatch =
    body.match(/\b(?:the\s+)?([A-Z][A-Za-z.\s,'&-]{3,40}\b(?:government|ministry|commission|department|police|court|committee|institute|university|bureau|regulator))\s+(?:said\s+in\s+a\s+statement|issued\s+(?:a\s+)?(?:statement|notification|order|report)|notified|released\s+(?:a\s+)?report)\b/i) ||
    body.match(/\b(?:according to|cited in|from)\s+(?:the\s+)?([A-Z][A-Za-z0-9.\s,'&-]{3,45}\b(?:statement|report|study|commission|ministry|department|laboratory|bureau|press release))\b/i);
  const rawRefName = namedInstStmtMatch?.[1]?.trim() || null;
  const isTimePhrase = rawRefName && /^(?:on\s+|in\s+|last\s+|next\s+)?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|january|february|march|april|may|june|july|august|september|october|november|december|yesterday|today)\b/i.test(rawRefName);

  if (rawRefName && !isTimePhrase) {
    return {
      status: 'NOT_FOUND',
      label: 'Primary source: not found (named reference unlinked)',
      linkPresent: false,
      linkedInArticle: false,
      sourceOrigin: 'NONE',
      officialSearchAttempted: Boolean(discoveredOfficialRecords),
      authoritativeRecordFound: false,
      contentVerified: false,
      relevanceStatus: 'NOT_APPLICABLE',
      referenceName: rawRefName,
      url: null,
      details: `The article references "${rawRefName}", but no official online record was linked or independently located.`,
      candidateLinks: [],
      rejectedLinks
    };
  }

  return {
    status: 'NOT_FOUND',
    label: 'Primary source: not found',
    linkPresent: false,
    linkedInArticle: false,
    sourceOrigin: 'NONE',
    officialSearchAttempted: Boolean(discoveredOfficialRecords),
    authoritativeRecordFound: false,
    contentVerified: false,
    relevanceStatus: 'NOT_APPLICABLE',
    referenceName: null,
    url: null,
    details: 'No direct primary-source link or independently confirmed official record was found.',
    candidateLinks: [],
    rejectedLinks
  };
}

/**
 * Independently searches authoritative official/institutional records for the story's primary claim
 * without relying solely on outbound links inside the article.
 */
export async function discoverOfficialPrimarySources(articleMeta = {}, claimsWithEvidence = [], options = {}) {
  const headline = String(articleMeta.title || '').trim();
  const leadClaim = claimsWithEvidence.find(c => c.claim && (c.claim.claimType === 'Fact' || c.claim.claimType === 'Quote'))?.claim || { text: headline };
  if (!headline && !leadClaim?.text) return [];

  const tokens = tokenizeClaimText(`${headline} ${leadClaim.text || ''}`).slice(0, 3);
  if (tokens.length === 0) return [];

  const edition = inferSearchEdition(articleMeta, leadClaim.text || '');
  const combinedHeaderClaim = `${headline} ${leadClaim.text || ''}`;
  const motorsportContext = /\b(?:grand\s+prix|formula\s*1|\bf1\b|verstappen|piastri|norris|leclerc|hamilton|russell)\b/i.test(combinedHeaderClaim);
  const cricketContext = /\b(?:cricket|innings|all\s+out|wickets?|runs|overs|test\s+match|odi|t20|bcci|icc|chandigarh|mohali|wankhede|centurion|bloemfontein)\b/i.test(combinedHeaderClaim);
  const footballContext = /\b(?:premier\s+league|champions\s+league|world\s+cup|fifa|uefa|la\s+liga|bundesliga|serie\s+a|striker|goalkeeper|penalty\s+shootout)\b/i.test(combinedHeaderClaim);
  const legislativeOrDefenseContext = /\b(?:pentagon|congress|senate|lawmakers|ndaa|defense|defence|funding\s+bill|parliament)\b/i.test(combinedHeaderClaim);
  const cyberOrRegulatoryContext = /\b(?:cyber\s*attack|data\s+breach|ico|fca|ncsc|cbfc|regulator|censor\s+board)\b/i.test(combinedHeaderClaim);
  const domainSites = motorsportContext
    ? 'site:formula1.com OR site:fia.com'
    : cricketContext
      ? 'site:icc-cricket.com OR site:bcci.tv'
      : footballContext
        ? 'site:fifa.com OR site:uefa.com OR site:premierleague.com'
        : legislativeOrDefenseContext
          ? 'site:congress.gov OR site:defense.gov OR site:gov OR site:parliament.uk'
          : cyberOrRegulatoryContext
            ? 'site:gov.uk OR site:ico.org.uk OR site:gov.in OR site:sec.gov OR site:gov'
            : 'site:gov OR site:gov.in OR site:gov.uk OR site:un.org OR site:who.int OR site:sec.gov OR site:nasa.gov OR site:fide.com';
  const query = `${domainSites} ${tokens.join(' ')}`;
  try {
    let combined;
    if (Array.isArray(options.frozenOfficialCandidates)) {
      combined = [...options.frozenOfficialCandidates];
    } else {
      const [gRes, bRes] = await Promise.all([
        queryNewsProvider(query, 'en', edition),
        queryBingNewsProvider(query, edition.mkt)
      ]);
      combined = [
        ...(gRes.status === 'ok' ? gRes.items : []),
        ...(bRes.status === 'ok' ? bRes.items : [])
      ];
      if (options.rawCapture) {
        options.rawCapture.officialCandidates = combined;
      }
    }
    if (!combined.length) return [];

    const matched = [];
    for (const art of combined) {
      const dom = getRegistrableRootDomain(art.publisherDomain || art.url || '');
      if (!isAuthoritativePrimaryDomain(dom)) continue;
      if (!passesRelevanceFilter(leadClaim, art, articleMeta)) continue;

      const evalRes = evaluateEvidenceStance(leadClaim, art.snippet, art.articleTitle, {
        sourcePublishedAt: art.publishedAt,
        articlePublishedDate: articleMeta.publishedDate,
        headline: articleMeta.title,
        sourceTier: art.outletTier
      });
      if (evalRes.stance === 'INCONCLUSIVE') continue;

      matched.push({
        ...art,
        rootDomain: dom,
        stance: evalRes.stance,
        detailMatchScore: evalRes.detailMatchScore,
        relevanceExplanation: evalRes.rationale
      });
    }
    return matched;
  } catch {
    return [];
  }
}

function extractWireService(art) {
  const srcName = String(art.sourceName || '').trim();
  const srcDom = getRegistrableRootDomain(art.publisherDomain || art.url || '');
  const titleAndSnippet = `${art.articleTitle || ''} ${art.snippet || ''}`.trim();

  for (const wire of WIRE_SERVICES) {
    if (wire.domains?.includes(srcDom)) return wire.name;
    if (wire.patterns.some(p => p.test(srcName))) return wire.name;
    if (wire.patterns.some(p => p.test(titleAndSnippet))) return wire.name;
  }
  return null;
}

/**
 * Deduplicates wire syndication, same root-domain outlets, and near-duplicate copied articles
 * into independent source clusters (at most 1 independent publisher per root domain per claim).
 */
export function analyzeSourceIndependence(articles = []) {
  const detectedWires = new Set();
  const clusters = []; // Each cluster represents 1 independent underlying report
  const tierBreakdown = { official: 0, major: 0, regional: 0, aggregator: 0 };
  const distinctPublishers = new Set();

  for (const art of articles) {
    const rootDomain = getRegistrableRootDomain(art.publisherDomain || art.url || '') || (art.sourceName || '').toLowerCase();
    if (rootDomain) distinctPublishers.add(rootDomain);

    const tier = art.outletTier || 'regional';
    if (tierBreakdown[tier] !== undefined) tierBreakdown[tier]++;

    const matchedWire = extractWireService(art);
    if (matchedWire) detectedWires.add(matchedWire);

    const titleTokens = tokenizeForSimilarity(`${art.articleTitle} ${art.snippet}`);

    // Merge into existing cluster if:
    // 1. Same registrable root domain (max 1 independent publisher contribution per root domain)
    // 2. Same explicit wire syndicate
    // 3. Verbatim / near-identical syndicated copy (stricter for short headlines so unrelated publishers aren't falsely merged)
    const copySimThreshold = titleTokens.size <= 7 ? 0.85 : 0.72;
    let placed = false;
    for (const cluster of clusters) {
      if (rootDomain && cluster.rootDomains.has(rootDomain)) {
        cluster.items.push(art);
        placed = true;
        break;
      }
      if (matchedWire && cluster.wire === matchedWire) {
        cluster.items.push(art);
        cluster.rootDomains.add(rootDomain);
        placed = true;
        break;
      }
      const sim = jaccardSimilarity(titleTokens, cluster.repTokens);
      if (sim >= copySimThreshold) {
        cluster.items.push(art);
        if (rootDomain) cluster.rootDomains.add(rootDomain);
        placed = true;
        break;
      }
    }

    if (!placed) {
      clusters.push({
        wire: matchedWire,
        rootDomains: new Set(rootDomain ? [rootDomain] : []),
        repTokens: titleTokens,
        items: [art]
      });
    }
  }

  // Count distinct publishers across unique non-aggregator clusters
  const independentClusters = clusters.filter(cl =>
    cl.items.some(i => i.outletTier !== 'aggregator')
  );
  const independentSourcesCount =
    articles.length === 0
      ? 0
      : Math.max(1, independentClusters.length || clusters.length);

  const wireList = Array.from(detectedWires);
  const isSyndicated = wireList.length > 0 || clusters.length < articles.length;

  const totalWeight = articles.reduce((sum, a) => sum + (a.sourceWeight || 1.0), 0);
  const avgSourceWeight = articles.length > 0 ? +(totalWeight / articles.length).toFixed(2) : 0;

  return {
    totalSourcesFound: articles.length,
    distinctPublishersCount: distinctPublishers.size || articles.length,
    independentSourcesCount,
    deduplicatedClustersCount: clusters.length,
    tierBreakdown,
    avgSourceWeight,
    isSyndicated,
    syndicatedVia: wireList,
    independenceWarning:
      articles.length > independentSourcesCount
        ? `${articles.length} relevant articles across ${distinctPublishers.size} distinct root publishers, representing ${independentSourcesCount} independent source group${independentSourcesCount === 1 ? '' : 's'} after root-domain and syndication deduplication${wireList.length ? ` (${wireList.join(', ')})` : ''}.`
        : null
  };
}

const EVIDENCE_STOPWORDS = new Set([
  ...SIMILARITY_STOPWORDS,
  'warned', 'warns', 'stated', 'added', 'explained', 'insisted', 'people', 'room',
  'likely', 'reason', 'makes', 'worse', 'possible', 'become', 'common', 'soon',
  'quick', 'part', 'team', 'going', 'things', 'thing', 'years', 'months', 'days', 'drawing',
  'curtain', 'spanning', 'including', 'illustrious', 'express', 'expressing', 'amid',
  'during', 'step', 'away', 'longest', 'format', 'great', 'batter', 'former', 'star',
  'stands', 'shoulder', 'eyes', 'made', 'took', 'kept', 'sets', 'held', 'gets',
  'hour', 'hours', 'minute', 'deadline', 'expire', 'expired', 'ahead', 'later', 'almost',
  'nearly', 'least', 'good', 'huge', 'big', 'exclusive', 'breaking', 'talking', 'speaking',
  'sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday',
  'today', 'yesterday', 'tomorrow', 'earlier', 'recently'
]);

const EVIDENCE_TOKEN_NORMALIZATION = {
  centuries: 'century',
  hundreds: 'hundred',
  retire: 'retire',
  retired: 'retire',
  retires: 'retire',
  retiring: 'retire',
  retirement: 'retire',
  announces: 'announce',
  announced: 'announce',
  announcement: 'announce',
  breaking: 'break',
  breaks: 'break',
  broke: 'break',
  broken: 'break',
  overtaken: 'overtake',
  overtook: 'overtake',
  overtakes: 'overtake',
  overtaking: 'overtake',
  equals: 'equal',
  equalled: 'equal',
  tied: 'tie',
  ties: 'tie',
  records: 'record',
  matches: 'match',
  runs: 'run',
  odis: 'odi',
  tests: 'test',
  semis: 'semi',
  semi: 'semi',
  'semi-final': 'semi',
  semifinal: 'semi',
  worldcup: 'world',
  nz: 'newzealand',
  draws: 'draw',
  drawn: 'draw',
  drew: 'draw',
  wins: 'win',
  won: 'win',
  winning: 'win',
  lost: 'loss',
  losses: 'loss',
  defeated: 'defeat',
  defeats: 'defeat',
  leads: 'lead',
  leading: 'lead',
  trails: 'trail',
  trailing: 'trail',
  points: 'point',
  moves: 'move',
  games: 'game',
  goals: 'goal',
  wickets: 'wicket',
  votes: 'vote',
  voted: 'vote',
  elected: 'elect',
  signed: 'sign',
  passed: 'pass',
  launched: 'launch',
  acquired: 'acquire',
  merged: 'merge',
  shares: 'share',
  rates: 'rate',
  equalise: 'equalize',
  maintains: 'maintain',
  maintained: 'maintain',
  constituted: 'appoint',
  constitutes: 'appoint',
  constitute: 'appoint',
  appointed: 'appoint',
  appoints: 'appoint',
  notifies: 'appoint',
  notified: 'appoint',
  forms: 'appoint',
  formed: 'appoint',
  orders: 'order',
  ordered: 'order',
  panel: 'commission',
  commissions: 'commission',
  committee: 'commission',
  inquiry: 'probe',
  enquires: 'probe',
  deaths: 'death',
  died: 'death',
  dies: 'death',
  dying: 'death',
  dead: 'death',
  deceased: 'death',
  obituary: 'death',
  killed: 'death',
  murdered: 'death',
  assassinated: 'death',
  lives: 'death',
  hospitalised: 'hospitalize',
  hospitalized: 'hospitalize',
  sealed: 'seal',
  seals: 'seal',
  arrests: 'arrest',
  arrested: 'arrest',
  detained: 'detain',
  collected: 'collect',
  collects: 'collect',
  samples: 'sample',
  registered: 'register',
  notices: 'notice',
  tragedies: 'tragedy',
  orissa: 'odisha',
  envoy: 'ambassador',
  ambassadors: 'ambassador',
  envoys: 'ambassador',
  lawmakers: 'lawmaker',
  senators: 'lawmaker',
  congress: 'lawmaker',
  parliament: 'lawmaker',
  strip: 'remove',
  strips: 'remove',
  stripped: 'remove',
  drop: 'remove',
  drops: 'remove',
  dropped: 'remove',
  remove: 'remove',
  removes: 'remove',
  removed: 'remove',
  scrap: 'remove',
  scraps: 'remove',
  scrapped: 'remove',
  cut: 'remove',
  cuts: 'remove',
  bill: 'bill',
  package: 'bill',
  legislation: 'bill',
  measure: 'bill',
  pentagon: 'defense',
  defense: 'defense',
  defence: 'defense',
  cyberattack: 'breach',
  'cyber-attack': 'breach',
  hack: 'breach',
  hacked: 'breach',
  hacks: 'breach',
  breach: 'breach',
  breached: 'breach',
  stolen: 'breach',
  steal: 'breach',
  leaked: 'breach',
  compromised: 'breach',
  talks: 'talks',
  discussions: 'talks',
  meeting: 'talks',
  meetings: 'talks',
  cleared: 'approve',
  approves: 'approve',
  approved: 'approve',
  approve: 'approve',
  reinstated: 'approve',
  reinstates: 'approve'
};

function normalizeEvidenceToken(word = '') {
  const w = String(word || '').toLowerCase().replace(/^'+|'+$/g, '').replace(/^-+|-+$/g, '');
  if (!w) return '';
  if (EVIDENCE_TOKEN_NORMALIZATION[w]) return EVIDENCE_TOKEN_NORMALIZATION[w];
  if (w.length > 5 && w.endsWith('ing')) return w.slice(0, -3);
  if (w.length > 5 && w.endsWith('ied')) return w.slice(0, -3) + 'y';
  if (w.length > 5 && w.endsWith('ed')) return w.slice(0, -2);
  if (w.length > 4 && w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
  return w;
}

function tokenizeClaimText(text = '') {
  const prepared = String(text || '')
    .replace(/\bnew\s+zealand\b/gi, 'newzealand')
    .replace(/\bsemi[-\s]?finals?\b/gi, 'semi')
    .replace(/['’]s\b/gi, '')
    .replace(/[^\w\s\u0A80-\u0AFF-]/g, ' ');

  const rawWords = prepared.split(/\s+/).filter(Boolean);
  const tokens = new Set();
  const pushCleanWord = (clean) => {
    if (!clean) return;
    const low = clean.toLowerCase();
    const isShortEntity = /\d/.test(clean) || /^[A-Z]{2,4}$/.test(clean);
    if (clean.length <= 3 && !isShortEntity) return;
    if (EVIDENCE_STOPWORDS.has(low)) return;
    const norm = normalizeEvidenceToken(low);
    if (!norm || EVIDENCE_STOPWORDS.has(norm)) return;
    tokens.add(norm);
  };
  for (const raw of rawWords) {
    const clean = raw.replace(/^-+|-+$/g, '');
    if (!clean) continue;
    pushCleanWord(clean);
    if (clean.includes('-')) {
      for (const part of clean.split('-')) {
        if (part.length >= 3) pushCleanWord(part);
      }
    }
  }
  return Array.from(tokens);
}

const COMPETING_ENTITY_ALIASES = [
  { canonical: 'new zealand', regex: /\b(?:new\s+zealand|nz)\b/i },
  { canonical: 'sri lanka', regex: /\bsri\s+lanka\b/i },
  { canonical: 'bangladesh', regex: /\bbangladesh(?:i)?\b/i },
  { canonical: 'west indies', regex: /\bwest\s+indies\b/i },
  { canonical: 'afghanistan', regex: /\bafghanistan\b/i },
  { canonical: 'pakistan', regex: /\bpakistan(?:i)?\b/i },
  { canonical: 'england', regex: /\b(?:england|english)\b/i },
  { canonical: 'india', regex: /\bindia(?:n)?\b/i },
  { canonical: 'south africa', regex: /\bsouth\s+africa(?:n)?\b/i },
  { canonical: 'australia', regex: /\baustralia(?:n)?\b/i },
  { canonical: 'ipl_rcb_srh', regex: /\b(?:ipl|rcb|srh|csk|mumbai indians)\b/i },
  { canonical: 't20', regex: /\bt20\b/i },
  { canonical: 'rajkot_2009', regex: /\brajkot\b/i },
  { canonical: 'wimbledon', regex: /\bwimbledon\b/i }
];

function extractCompetingEntities(text = '') {
  const found = new Set();
  for (const ent of COMPETING_ENTITY_ALIASES) {
    if (ent.regex.test(text)) found.add(ent.canonical);
  }
  return found;
}

function extractYearsFromText(text = '') {
  return (String(text || '').match(/\b(?:19\d{2}|20\d{2})\b/g) || []).map(Number);
}

function buildSalientClaimProfile(claim, articleHeadline = '') {
  const rawClaimText = typeof claim === 'string' ? claim : claim.text || '';
  const isQuote = Boolean(claim?.claimType === 'Quote' || claim?.hasAttribution);

  // Extract primary assertion clause before trailing statistical/elaboration or purpose clauses
  const withoutTrailingPurpose = rawClaimText
    .replace(/\s*\([^)]*(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[^)]*\)/gi, '')
    .split(/\s*(?:,\s*(?:drawing|spanning|including|expressing|in which|where|which is)\b|\s+to\s+(?:find|provide|prevent|determine)\b)/i)[0] || rawClaimText;

  const fullTokens = tokenizeClaimText(rawClaimText);
  let coreTokens = tokenizeClaimText(withoutTrailingPurpose);
  if (coreTokens.length > 11) {
    // Condense overly long institutional appointment clauses while preserving the core event/subject clause ("to probe ...")
    const shortClause = withoutTrailingPurpose
      .replace(/\s+under\s+the\s+(?:chairmanship|supervision|leadership)\s+of\b.+?(?=\s+\b(?:to\s+(?:probe|investigate|inquire|review|examine)|into|that\s+has)\b|$)/i, '')
      .split(/\s+that\s+has\s+claimed\b/i)[0];
    const condensed = new Set(tokenizeClaimText(shortClause));
    // Also preserve surname & key outcome numbers from the full claim (excluding generic institutional nouns)
    for (const num of extractSalientTokens(rawClaimText).numbersAndQuantities) {
      if (num.length >= 1 && !/^(?:19|20)\d{2}$/.test(num)) condensed.add(num.toLowerCase());
    }
    const lastEntParts = extractSalientTokens(rawClaimText).capitalizedEntities;
    for (const ent of lastEntParts) {
      const words = ent.split(/\s+/).filter(Boolean);
      if (words.length >= 2) {
        const surname = words[words.length - 1].toLowerCase();
        if (!NON_ANCHOR_ENTITIES.has(surname)) {
          condensed.add(normalizeEvidenceToken(surname));
        }
      }
    }
    if (condensed.size >= 5) coreTokens = Array.from(condensed);
  }

  // Collect adjacent multi-word first-name concatenations & initials for flexible name matching (e.g. "Durga Prasanna" <-> "Durgaprasanna" / "D.P.")
  const salientObj = extractSalientTokens(rawClaimText);
  const compressedNameAliases = [];
  for (const ent of salientObj.capitalizedEntities) {
    const words = ent.split(/\s+/).filter(Boolean);
    for (let i = 0; i + 1 < words.length; i++) {
      const a = words[i].toLowerCase();
      const b = words[i + 1].toLowerCase();
      if (a.length >= 3 && b.length >= 3 && !/^(?:high|supreme|medical|world|new|sri)$/i.test(a)) {
        compressedNameAliases.push({
          first: normalizeEvidenceToken(a),
          second: normalizeEvidenceToken(b),
          joined: `${a}${b}`
        });
      }
    }
  }
  const personTokens = new Set();
  for (const ent of salientObj.capitalizedEntities) {
    const parts = ent.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      for (const p of parts) {
        const low = p.toLowerCase();
        if (
          !NON_ANCHOR_ENTITIES.has(low) &&
          !EVIDENCE_STOPWORDS.has(low) &&
          !['world', 'cup', 'new', 'zealand', 'sri', 'lanka', 'test', 'india', 'odisha', 'orissa', 'high', 'court', 'crime', 'branch', 'state', 'government', 'medical', 'college', 'hospital', 'record', 'milestone', 'series', 'tied', 'cusp', 'yet', 'another', 'odi', 'grand', 'prix', 'abu', 'dhabi', 'results', 'championship', 'red', 'bull', 'driver', 'standings', 'team'].includes(low)
        ) {
          personTokens.add(normalizeEvidenceToken(low));
        }
      }
    }
  }
  // Handle lowercase / short titled direct claims (e.g. "elon musk is dead...", "PM modi is dead")
  if (personTokens.size === 0) {
    const lowerSubjectMatch = rawClaimText
      .trim()
      .match(/^(?:the\s+)?(?:(?:pm|cm|president|king|queen|dr)\s+)?([a-z]{3,}(?:\s+[a-z]{3,}){0,2})\s+(?:is|was|are|were|has|had|died|dead|killed|announced|joined|signed|resigned|won|lost)\b/i);
    if (lowerSubjectMatch && lowerSubjectMatch[0]) {
      const subjectChunk = lowerSubjectMatch[0].replace(/\s+(?:is|was|are|were|has|had|died|dead|killed|announced|joined|signed|resigned|won|lost)\b.*$/i, '');
      for (const part of subjectChunk.split(/\s+/)) {
        const norm = normalizeEvidenceToken(part);
        if (norm && norm.length >= 2 && !EVIDENCE_STOPWORDS.has(norm) && !NON_ANCHOR_ENTITIES.has(norm)) {
          personTokens.add(norm);
        }
      }
    }
  }
  const speakerTokens = [];
  if (claim?.speaker) {
    for (const part of String(claim.speaker).split(/\s+/)) {
      const norm = normalizeEvidenceToken(part);
      if (norm.length >= 3) {
        speakerTokens.push(norm);
        personTokens.add(norm);
      }
    }
  }

  const eventTokens = coreTokens.filter(t => !personTokens.has(t));
  const years = extractYearsFromText(rawClaimText);
  const isCurrentEventClaim =
    years.length === 0 &&
    (/\b(?:on\s+(?:the\s+)?cusp|on\s+(?:the\s+)?verge|set\s+to|ahead\s+of|recently|will\s+be)\b/i.test(rawClaimText) ||
      (articleHeadline && rawClaimText.trim().toLowerCase() === articleHeadline.trim().toLowerCase()));

  const claimCompetingEntities = extractCompetingEntities(`${rawClaimText} ${isCurrentEventClaim ? articleHeadline : ''}`);
  const claimOwnCompetingEntities = extractCompetingEntities(rawClaimText);
  const articleCompetingEntities = extractCompetingEntities(`${rawClaimText} ${articleHeadline || ''}`);
  const isDirectPersonDeathClaim =
    /\b(?:is|was|are|were|found|declared|confirmed|pronounced)\s+dead\b|\b(?:died|passed\s+away|killed|assassinated)\b/i.test(rawClaimText) &&
    personTokens.size > 0;
  const isSupernaturalClaim =
    /\b(?:ghost|ghosts|zombies?|vampires?|werewol(?:f|ves)|resurrected\s+from\s+the\s+dead|came\s+back\s+to\s+life)\b/i.test(rawClaimText) &&
    !/\b(?:movie|film|series|novel|book|game|episode|festival|costume|legend|myth|story|poem)\b/i.test(rawClaimText);

  return {
    rawClaimText,
    primaryClause: withoutTrailingPurpose,
    fullTokens,
    coreTokens: coreTokens.length > 0 ? coreTokens : fullTokens,
    personTokens,
    speakerTokens,
    compressedNameAliases,
    eventTokens,
    years,
    numbers: salientObj.numbersAndQuantities,
    isQuote,
    isCurrentEventClaim,
    isDirectPersonDeathClaim,
    isSupernaturalClaim,
    claimCompetingEntities,
    claimOwnCompetingEntities,
    articleCompetingEntities,
    hasPositiveAchievementCue: /\b(?:century|centuries|hundreds|world\s+record|most\s+centuries|history|milestone)\b/i.test(rawClaimText)
  };
}

function checkEventAndDateConsistency(profile, titleAndSnippet, context = {}) {
  const sourceTitle = context.articleTitle || titleAndSnippet;
  const combinedSourceText = String(titleAndSnippet || sourceTitle || '');
  const sourceYears = extractYearsFromText(combinedSourceText);
  const sourcePubMs = context.sourcePublishedAt ? Date.parse(context.sourcePublishedAt) : Number.NaN;
  const articlePubMs = context.articlePublishedDate ? Date.parse(context.articlePublishedDate) : Number.NaN;
  const articleYear = !Number.isNaN(articlePubMs) ? new Date(articlePubMs).getUTCFullYear() : null;
  const sourcePubYear = !Number.isNaN(sourcePubMs) ? new Date(sourcePubMs).getUTCFullYear() : null;

  // 1. Date conflict checks
  if (profile.years.length > 0) {
    const minClaimYear = Math.min(...profile.years);
    // An article published BEFORE a historical event year cannot corroborate that event
    if (sourcePubYear && sourcePubYear < minClaimYear) {
      return { conflict: true, severe: true, reason: `Source predates historical event year (${sourcePubYear} < ${minClaimYear})` };
    }
    // If source explicitly cites a different year than all claim years
    if (sourceYears.length > 0 && !sourceYears.some(y => profile.years.includes(y))) {
      return { conflict: true, severe: false, reason: `Source references a different year (${sourceYears.join(', ')} vs ${profile.years.join(', ')})` };
    }
  } else {
    // Claim mentions no historical year
    if (articleYear && sourceYears.length > 0 && Math.max(...sourceYears) < articleYear) {
      return { conflict: true, severe: true, reason: `Source explicitly describes older year (${sourceYears.join(', ')}) vs current article (${articleYear})` };
    }
    if (profile.isCurrentEventClaim && !Number.isNaN(articlePubMs) && !Number.isNaN(sourcePubMs)) {
      const ageDiffDays = (articlePubMs - sourcePubMs) / (1000 * 60 * 60 * 24);
      if (ageDiffDays > 21) {
        return { conflict: true, severe: false, reason: `Source was published ${Math.round(ageDiffDays)} days earlier and covers an earlier milestone` };
      }
    }
  }

  // 2. Opposing opponent / tournament / bilateral matchup conflict (scoped to sports/match claims & sports titles)
  const isSportsMatchClaim = /\b(?:vs?\.?|cricket|test\s+match|odi|t20|world\s+cup|tournament|series|match|innings|football|premier\s+league|championship|grand\s+prix|tennis|wimbledon|chess)\b/i.test(profile.rawClaimText);
  const entityTextToInspect = isSportsMatchClaim ? combinedSourceText : sourceTitle;
  const sourceEntities = extractCompetingEntities(entityTextToInspect);
  for (const ent of sourceEntities) {
    const allowedInContext = profile.claimCompetingEntities.has(ent) || profile.articleCompetingEntities?.has(ent);
    if (!allowedInContext) {
      if (['india', 'australia', 'england', 'south africa', 'pakistan', 'new zealand', 'sri lanka', 'west indies', 'bangladesh', 'afghanistan'].includes(ent) && !isSportsMatchClaim) {
        continue;
      }
      return { conflict: true, severe: isSportsMatchClaim, reason: `Source covers a different match/tournament context (${ent})` };
    }
  }
  if (isSportsMatchClaim && profile.claimOwnCompetingEntities?.size >= 2) {
    for (const requiredEnt of profile.claimOwnCompetingEntities) {
      if (!sourceEntities.has(requiredEnt)) {
        return { conflict: true, severe: false, reason: `Source omits one side of the bilateral matchup (${requiredEnt})` };
      }
    }
  }

  // 3. Polarity / achievement conflict (e.g. "4-ball duck" / "unwanted record" vs centuries milestone)
  if (profile.hasPositiveAchievementCue && /\b(?:unwanted\s+record|\bduck\b|chat\s+with|zero)\b/i.test(sourceTitle)) {
    return { conflict: true, severe: true, reason: 'Source describes an unrelated failure or non-record moment rather than a century/milestone' };
  }

  // 4. Question/speculation headlines & living-subject/digest disambiguation for death claims
  const trimmedSourceTitle = sourceTitle.trim();
  if (
    !profile.isQuote &&
    (/\?["”'’)]?$/.test(trimmedSourceTitle) ||
      /(?:^|\s)(?:why|how|what|will|should|could|would|can|is|are|was|were)\b[^.!?\n]{2,100}\?/i.test(trimmedSourceTitle) ||
      /^(?:why\s+(?:is|are|was|were|did|do|does)|how\s+(?:did|do|does|is|are)|what\s+(?:is|are|happened))\b/i.test(trimmedSourceTitle))
  ) {
    return { conflict: true, severe: false, reason: 'Source headline is a question/opinion piece rather than factual confirmation' };
  }
  if (profile.isDirectPersonDeathClaim) {
    if (
      /^(?:[a-z]{1,4}\s+)?(?:evening|morning|daily|news)\s+brief\b/i.test(trimmedSourceTitle) ||
      /\b(?:condoles?|offers\s+condolences?|mourns?|mourning|speaks\s+to|visits?|visited|inaugurates?|addresses|hosts|welcomes|praises|announces|promises)\b/i.test(sourceTitle)
    ) {
      return {
        conflict: true,
        severe: false,
        isLivingCounterEvidence: !/^(?:[a-z]{1,4}\s+)?(?:evening|morning|daily|news)\s+brief\b/i.test(trimmedSourceTitle),
        reason: 'Source depicts subject performing a living action or covers an unrelated news brief'
      };
    }
  }
  if (/\bholds\b/i.test(profile.rawClaimText) && /^who\s+has\s+broken\b/i.test(trimmedSourceTitle)) {
    return { conflict: true, severe: false, reason: 'Source asks who broke the subject’s record in another context' };
  }
  if (/\b(?:announced|retired|died|passed\s+away|won|signed)\b/i.test(profile.rawClaimText) &&
    (/\?\s*(?:.*?\b(?:speculation|rumour|rumor|deja\s+vu)\b|$)/i.test(trimmedSourceTitle) && /\bto\s+announce\b|\bfresh\s+speculation\b/i.test(sourceTitle))) {
    return { conflict: true, severe: false, reason: 'Source headline is speculative/interrogative rather than confirming the event' };
  }

  return { conflict: false, severe: false, reason: null };
}

function snippetMatchesNormalizedTerm(normSnippet, normSet, term) {
  if (normSet.has(term)) return true;
  if (term.length <= 4) {
    const esc = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`\\b${esc}\\b`, 'i').test(normSnippet);
  }
  return normSnippet.includes(term);
}

const NON_ANCHOR_ENTITIES = new Set([
  'january', 'february', 'march', 'april', 'may', 'june',
  'july', 'august', 'september', 'october', 'november', 'december',
  'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday',
  'instagram', 'facebook', 'youtube', 'twitter', 'whatsapp', 'tiktok',
  'reddit', 'telegram', 'snapchat', 'linkedin', 'internet', 'online',
  'video', 'post', 'posts', 'content', 'creator', 'account', 'article',
  'image', 'photo', 'viral', 'clip', 'interview', 'drama', 'ideas', 'new', 'from',
  // Generic institutional/role titles (not standalone geographic or named-person anchors)
  'court', 'high', 'supreme', 'government', 'state', 'central', 'police', 'crime',
  'branch', 'chief', 'minister', 'judge', 'justice', 'retired', 'board', 'panel',
  'commission', 'committee', 'department', 'ministry', 'official', 'authority',
  'university', 'college', 'hospital', 'medical', 'area', 'border', 'almost',
  'district', 'national', 'international', 'world', 'cup', 'test'
]);

const GENERIC_MEDIA_NOISE_TERMS = new Set([
  'instagram', 'facebook', 'youtube', 'twitter', 'whatsapp', 'tiktok',
  'post', 'posts', 'content', 'creator', 'account', 'idea', 'ideas',
  'video', 'reel', 'january', 'february', 'march', 'april', 'may', 'june',
  'july', 'august', 'september', 'october', 'november', 'december'
]);

/**
 * Ensures an article/reference actually mentions key people, organizations, or core topic keywords
 * from the claim (plus headline subject context when a claim uses pronouns like "he said").
 */
function passesRelevanceFilter(claim, art, articleMeta = {}) {
  const claimText = typeof claim === 'string' ? claim : claim.text || '';
  const rawArticleText = `${art.articleTitle || ''} ${art.snippet || ''}`.trim();
  const hay = rawArticleText.toLowerCase();
  const normHayTokens = new Set(tokenizeClaimText(hay));

  const claimSalient = extractSalientTokens(claimText);
  const headlineSalient = extractSalientTokens(articleMeta.title || '');

  // Track multi-word person names (e.g. "Rahul Kumar") to avoid colliding on first name with another person (e.g. "Rahul Gandhi")
  const nonPersonMultiWords = new Set(['world', 'cup', 'new', 'zealand', 'sri', 'lanka', 'test', 'india', 'united', 'states', 'south', 'africa', 'west', 'indies', 'public', 'awareness']);
  const multiWordPersonPairs = [];
  for (const ent of claimSalient.capitalizedEntities) {
    const parts = ent.split(/\s+/).filter(Boolean).map(p => p.toLowerCase());
    if (parts.length === 2 && !parts.some(p => nonPersonMultiWords.has(p) || NON_ANCHOR_ENTITIES.has(p) || EVIDENCE_STOPWORDS.has(p))) {
      multiWordPersonPairs.push(parts);
    }
  }
  const collidedFirstNames = new Set();
  for (const [first, last] of multiWordPersonPairs) {
    if (first.length < 3 || last.length < 3) continue;
    const lastNorm = normalizeEvidenceToken(last);
    const hasLast = snippetMatchesNormalizedTerm(hay, normHayTokens, lastNorm);
    if (!hasLast) {
      const escFirst = first.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const firstCapPattern = escFirst.replace(/^[a-z]/, ch => `[${ch}${ch.toUpperCase()}]`);
      const diffSurnameRegex = new RegExp(`\\b${firstCapPattern}\\s+([A-Z][a-z]{2,})`, 'g');
      let m;
      while ((m = diffSurnameRegex.exec(rawArticleText)) !== null) {
        if (m[1].toLowerCase() !== last) {
          collidedFirstNames.add(normalizeEvidenceToken(first));
          break;
        }
      }
    }
  }

  const keyEntities = new Set();
  for (const ent of claimSalient.capitalizedEntities) {
    for (const part of ent.split(/\s+/)) {
      const low = part.toLowerCase();
      const norm = normalizeEvidenceToken(low);
      if (part.length >= 2 && !EVIDENCE_STOPWORDS.has(low) && !NON_ANCHOR_ENTITIES.has(low) && !collidedFirstNames.has(norm)) {
        keyEntities.add(norm);
      }
    }
  }
  if (claim.speaker) {
    for (const part of claim.speaker.split(/\s+/)) {
      const low = part.toLowerCase();
      const norm = normalizeEvidenceToken(low);
      if (part.length >= 3 && !NON_ANCHOR_ENTITIES.has(low) && !collidedFirstNames.has(norm)) {
        keyEntities.add(norm);
      }
    }
  }

  const coreKeywords = tokenizeClaimText(claimText).filter(
    kw => !collidedFirstNames.has(kw) && !GENERIC_MEDIA_NOISE_TERMS.has(kw)
  );
  const headlineAnchors = new Set();
  for (const ent of headlineSalient.capitalizedEntities) {
    for (const part of ent.split(/\s+/)) {
      const low = part.toLowerCase();
      const norm = normalizeEvidenceToken(low);
      if (part.length >= 2 && !EVIDENCE_STOPWORDS.has(low) && !NON_ANCHOR_ENTITIES.has(low) && !collidedFirstNames.has(norm)) {
        headlineAnchors.add(norm);
      }
    }
  }

  let entityHits = 0;
  for (const e of keyEntities) {
    if (snippetMatchesNormalizedTerm(hay, normHayTokens, e)) entityHits++;
  }

  let keywordHits = 0;
  for (const kw of coreKeywords) {
    if (snippetMatchesNormalizedTerm(hay, normHayTokens, kw)) keywordHits++;
  }

  let anchorHits = 0;
  for (const a of headlineAnchors) {
    if (snippetMatchesNormalizedTerm(hay, normHayTokens, a)) anchorHits++;
  }

  const hasNamedAnchor = keyEntities.size > 0 || headlineAnchors.size > 0;
  if (hasNamedAnchor && entityHits === 0 && anchorHits === 0) {
    return false;
  }

  return keywordHits >= 2 || (entityHits >= 1 && keywordHits >= 1);
}

function expandSportsTeamAbbreviations(text = '', referenceText = '') {
  let expanded = String(text || '');
  const ref = String(referenceText || '').toLowerCase();
  const pairs = [
    ['south africa', /\bSA\b/g],
    ['new zealand', /\bNZ\b/g],
    ['sri lanka', /\bSL\b/g],
    ['west indies', /\bWI\b/g],
    ['pakistan', /\bPAK\b/g],
    ['australia', /\bAUS\b/g],
    ['england', /\bENG\b/g],
    ['india', /\bIND\b/g]
  ];
  for (const [fullName, abbrRegex] of pairs) {
    if (ref.includes(fullName) && abbrRegex.test(expanded)) {
      expanded = expanded.replace(abbrRegex, fullName);
    }
  }
  return expanded;
}

/**
 * Analyzes stance, salient-element overlap, quote corroboration, and event/date consistency against a claim
 */
export function evaluateEvidenceStance(claim, evidenceSnippet, articleTitle = '', context = {}) {
  const rawClaimStr = typeof claim === 'string' ? claim : claim.text || '';
  const cleanSnippetRaw = expandSportsTeamAbbreviations(`${articleTitle} ${evidenceSnippet}`.trim(), rawClaimStr);
  const cleanSnippetLower = cleanSnippetRaw.toLowerCase();
  const snippetNormTokens = new Set(tokenizeClaimText(cleanSnippetRaw));
  const profile = buildSalientClaimProfile(claim, context.headline || '');

  // Evaluate against salient core elements + compressed multi-word name variants (e.g. "Durgaprasanna" <-> "Durga Prasanna")
  const noSpaceSnippet = cleanSnippetLower.replace(/\s+/g, '');
  let coreMatchCount = 0;
  let distinctiveCoreCount = 0;
  let distinctiveCoreHits = 0;
  const genericProcessTokens = new Set(['appoint', 'order', 'review', 'inquiry', 'probe', 'act', 'law', 'bill', 'rule', 'report', 'statement']);
  for (const w of profile.coreTokens) {
    const isDistinctive =
      w.length >= 3 &&
      !/^(?:19|20)\d{2}$/.test(w) &&
      !NON_ANCHOR_ENTITIES.has(w) &&
      !genericProcessTokens.has(w);
    if (isDistinctive) distinctiveCoreCount++;

    const matched =
      snippetMatchesNormalizedTerm(cleanSnippetLower, snippetNormTokens, w) ||
      (profile.compressedNameAliases || []).some(al => (al.first === w || al.second === w) && noSpaceSnippet.includes(al.joined));
    if (matched) {
      coreMatchCount++;
      if (isDistinctive) distinctiveCoreHits++;
    }
  }
  const coreMatchRatio = profile.coreTokens.length > 0 ? coreMatchCount / profile.coreTokens.length : 0;

  let fullMatchCount = 0;
  for (const w of profile.fullTokens) {
    if (snippetMatchesNormalizedTerm(cleanSnippetLower, snippetNormTokens, w)) {
      fullMatchCount++;
    }
  }

  // Scrub unrelated idiomatic/metaphorical/inanimate-subject distractors before checking death or extraordinary predicate matches
  let scrubbedPredicateLower = cleanSnippetLower;
  if (profile.isDirectPersonDeathClaim) {
    scrubbedPredicateLower = scrubbedPredicateLower
      .replace(
        /\b(?:quote\s+of\s+the\s+day|i['’]?d\s+have\s+to\s+be\s+dead|have\s+to\s+be\s+dead|nobody\s+died|no\s+one\s+died|did\s+not\s+die|didn['’]?t\s+die|not\s+dead|death\s+hoax|alive\s+and\s+well)\b/g,
        ' '
      )
      .replace(
        /\b(?:honors?|pays?\s+tribute(?:\s+to)?|remembers?|tributes?\s+to|known\s+for\s+(?:guiding|mentoring|producing|writing|working\s+with))\s+[^.;:]{0,65}?\b(?:death|died|dies|dead(?:\s+at\s+\d+)?|passing|legacy)\b/g,
        ' '
      )
      .replace(
        /\b(?:(?:mother|father|parent|parents|brother|sister|wife|husband|son|daughter|friend|soldier|troops|victims?|people|civilians?|workers?|pilgrims?|passengers?|children|black\s+children|his\s+father|her\s+father|his\s+mother|her\s+mother|the\s+ball)(?:['’]s)?\s+(?:dead|deaths?|died|dies|passed\s+away)|(?:his|her|their|my)\s+(?:father|mother|parent|parents|brother|sister|wife|husband|son|daughter|friend|coach|teammate|uncle|aunt|grandmother|grandfather|mentor)\s+(?:died|dies|is\s+dead|was\s+killed|passed\s+away)|dead\s+(?:mother|father|parent|parents|brother|sister|wife|husband|son|daughter|friend|battery|batteries|zones?|in\s+the\s+water|ends?|heat|link|lock|weight|silence|calm|last|wrong|set|space|time|air|pixels?)|(?:condoles?|mourns?|mourning|condolences?\s+(?:over|on)|death\s+toll|(?:preventable\s+)?deaths?\s+of)\s+[^.;]{0,45}|\b\d+\s+(?:dead|killed|deaths?)\b|\bdeaths?\s+of\s+\d+\b|brain\s+dead|drop\s+dead|playing\s+dead|mercifully\s+dead|after\s+death)\b/g,
        ' '
      )
      .replace(
        /\b(?:merger|deal|talks?|negotiations?|plan|plans|proposal|bill|legislation|project|startup|company|product|vehicle|car|truck|cybertruck|model|phone|app|game|show|series|movie|franchise|career|campaign|dream|hope|hopes|alliance|partnership|tie-up|accord|treaty|thesis)\b[^.;:!?]{0,45}?\b(?:is|are|was|were)?\s*dead(?:\s+at\s+\d+|\s+in\s+the\s+water)?\b/g,
        ' '
      );
  }
  if (profile.isSupernaturalClaim || profile.eventTokens.includes('ghost') || profile.eventTokens.includes('fly')) {
    scrubbedPredicateLower = scrubbedPredicateLower.replace(
      /\b(?:ghost\s+(?:employees?|workers?|kitchens?|towns?|writers?|of\s+[a-z0-9-]+)|ghosting|holy\s+ghost|flying\s+(?:cars?|taxis?|acrobats?|start|colors?|colours?|squad|fox|visit|blind|high))\b/g,
      ' '
    );
  }
  const scrubbedNormTokens = scrubbedPredicateLower === cleanSnippetLower
    ? snippetNormTokens
    : new Set(tokenizeClaimText(scrubbedPredicateLower));

  let eventActionHits = 0;
  for (const ev of profile.eventTokens) {
    if (NON_ANCHOR_ENTITIES.has(ev)) continue;
    if (snippetMatchesNormalizedTerm(scrubbedPredicateLower, scrubbedNormTokens, ev)) {
      eventActionHits++;
    }
  }

  // Year/date alignment bonus vs secondary numerical stats
  let dateOrCoreNumberHits = 0;
  for (const y of profile.years) {
    if (cleanSnippetLower.includes(String(y))) dateOrCoreNumberHits++;
  }
  let rawNumberHits = 0;
  for (const num of profile.numbers) {
    if (cleanSnippetLower.includes(num.toLowerCase())) rawNumberHits++;
  }
  const numberRatio = profile.years.length > 0
    ? (dateOrCoreNumberHits > 0 ? 1 : coreMatchRatio)
    : profile.numbers.length > 0
      ? rawNumberHits / profile.numbers.length
      : coreMatchRatio;

  const detailMatchScore = Math.min(100, Math.round(((coreMatchRatio * 0.75) + (numberRatio * 0.25)) * 100));

  // Event and date consistency check
  const consistency = checkEventAndDateConsistency(profile, cleanSnippetRaw, {
    articleTitle,
    sourcePublishedAt: context.sourcePublishedAt,
    articlePublishedDate: context.articlePublishedDate
  });

  if (consistency.conflict && consistency.severe) {
    return {
      stance: 'INCONCLUSIVE',
      detailMatchScore,
      rationale: `Event/date mismatch: ${consistency.reason}.`
    };
  }

  // Check contradictions (avoid social/aggregator noise and ordinary diplomatic denial reports triggering false debunk)
  const isUnverifiedAggregator = context.sourceTier === 'aggregator';
  const claimIsReportedDispute = /\b(?:denies|denied|accused|accuses|alleged|alleges|rejects|rejected)\b/i.test(profile.rawClaimText);
  const contradictionWords = claimIsReportedDispute
    ? [
      'fact check', 'fake', 'hoax', 'debunk', 'fabricated', 'no evidence',
      'not true', 'baseless', 'did not say', 'never said', 'misinformation', 'disinformation'
    ]
    : [
      'false', 'fake', 'hoax', 'debunk', 'debunked', 'untrue', 'misleading', 'fact check',
      'fact from fiction', 'fact vs fiction', 'fact vs. fiction',
      'denied by', 'refuted', 'fabricated', 'no evidence', 'not true', 'clarifies',
      'baseless', 'did not say', 'never said', 'conspiracy theory', 'conspiracy',
      'misinformation', 'disinformation', 'myth', 'dangerous to drink', 'do not drink',
      'cannot cure', 'does not cause', 'does not spread', 'no link between'
    ];
  const scrubbedContradictionText = cleanSnippetLower.replace(/\b(?:fake\s+accounts?|fake\s+profiles?|fake\s+ids?|fake\s+news|fake\s+currency|fake\s+passports?|false\s+alarm|false\s+flag)\b/g, ' ');
  const claimHasNegation = /\b(?:not|never|no|neither|nor|n't|unable|without)\b/i.test(profile.rawClaimText);
  const directNegationRefutation =
    !claimHasNegation &&
    !claimIsReportedDispute &&
    !/\bnot\s+yet\b/i.test(scrubbedContradictionText) &&
    (
      /^(?:no|false|fake|hoax)\s*[:,]\s+/i.exec(scrubbedContradictionText) ||
      /\b(?:(?:(?:was|were|is|are|did|does|do|has|have|had)\s+not|(?:isn|aren|wasn|weren|didn|doesn|don|hasn|haven|hadn|can|won)['’]t|cannot)\s+(?:declared?|named|ranked|awarded|selected|chosen|recognized|recognised|announced|approved|issued|passed|enacted|launched|mandated|ordered|banned|caused|cause|transmitted|implanted|cured|cure|killed|kill|spread|admitted|admit|confirmed|confirm|contained|contain|resigned|resign|died|die|joined|join|arrested|arrest|jailed|jail|existed|exist|occurred|occur|happened|happen)|never\s+(?:declared?|named|ranked|awarded|announced|approved|issued|banned|existed|admitted|resigned|joined|killed|cured))\b/i.exec(scrubbedContradictionText)
    );

  const minCoreForContradict = 3;
  if (!isUnverifiedAggregator && !consistency.conflict && coreMatchCount >= minCoreForContradict && detailMatchScore >= 28) {
    if (directNegationRefutation) {
      return {
        stance: 'CONTRADICT',
        detailMatchScore,
        rationale: `Source discusses this topic (${detailMatchScore}% salient overlap) and explicitly negates the assertion ("${directNegationRefutation[0]}").`
      };
    }
    for (const cw of contradictionWords) {
      if (scrubbedContradictionText.includes(cw)) {
        return {
          stance: 'CONTRADICT',
          detailMatchScore,
          rationale: `Source discusses this topic (${detailMatchScore}% salient overlap) and contains debunking/refutation signal "${cw}".`
        };
      }
    }
  }

  // If event/date conflict detected (e.g. different match/opponent or older unrelated milestone), never allow SUPPORT; keep living counter-evidence in DISCUSS
  if (consistency.conflict) {
    if (
      consistency.isLivingCounterEvidence ||
      (coreMatchCount >= 3 && eventActionHits >= 2 && detailMatchScore >= 35)
    ) {
      return {
        stance: 'DISCUSS',
        detailMatchScore,
        rationale: `Covers related topic background (${consistency.reason}); not independent confirmation of this claim.`
      };
    }
    return {
      stance: 'INCONCLUSIVE',
      detailMatchScore,
      rationale: `Event/date mismatch: ${consistency.reason}.`
    };
  }

  // Quote attribution support check (speaker + distinctive quote subject/content)
  if (profile.isQuote && profile.speakerTokens.length > 0) {
    const speakerMatched = profile.speakerTokens.every(sp =>
      snippetMatchesNormalizedTerm(cleanSnippetLower, snippetNormTokens, sp)
    );
    if (speakerMatched && eventActionHits >= 2 && coreMatchCount >= 4) {
      return {
        stance: 'SUPPORT',
        detailMatchScore: Math.max(detailMatchScore, 45),
        rationale: `Matches speaker (${profile.speakerTokens.join(' ')}) and ${eventActionHits} core quote elements (${fullMatchCount}/${profile.fullTokens.length} claim tokens).`
      };
    }
  }

  const confirmationWords = [
    'confirmed', 'announced', 'approved', 'inaugurated', 'published', 'reported',
    'agreed', 'launched', 'warned', 'warns', 'said', 'stated', 'estimated',
    'breaks', 'broke', 'overtaken', 'tied', 'equals', 'eyeing', 'eyes', 'shoulder',
    'drawn', 'draw', 'drew', 'leads', 'trails', 'wins', 'won', 'defeated', 'beat',
    'signed', 'passed', 'elected', 'vetoed', 'acquired', 'merged', 'convicted',
    'appointed', 'appoints', 'notifies', 'notified', 'ordered', 'orders',
    'constituted', 'constitutes', 'names', 'named', 'probe', 'dead', 'died', 'dies', 'confirms',
    'passed away', 'killed', 'murdered', 'assassinated', 'obituary',
    'death toll', 'toll rises', 'sealed', 'arrested', 'detained', 'raided', 'seized', 'collected',
    'all out', 'bowled out', 'bundled out', 'bundle', 'innings', 'lead', 'trails', 'trailed', 'highlights', 'stumps',
    'stripped', 'removed', 'dropped', 'scrapped', 'blocked', 'rejected', 'backed', 'stolen',
    'breached', 'hacked', 'compromised', 'retired', 'retires', 'holds', 'cleared',
    'revoked', 'suspended', 'banned', 'reinstated', 'released', 'issued', 'unveiled', 'met', 'talks'
  ];
  const hasConfirmationCue = confirmationWords.some(cw => cleanSnippetLower.includes(cw));

  // Require substantive non-person-name predicate alignment AND subject entity match (prevents "Elon Musk" + 1 stray word false SUPPORT)
  const minEventRequired = profile.coreTokens.length <= 5 ? 1 : 2;
  const predicateMatchRatio = profile.eventTokens.length > 0 ? eventActionHits / profile.eventTokens.length : 1;
  const hasSufficientEventAnchor =
    (eventActionHits >= minEventRequired && predicateMatchRatio >= 0.35) ||
    (eventActionHits >= 1 && profile.coreTokens.length <= 5 && dateOrCoreNumberHits >= 1) ||
    (profile.coreTokens.length <= 4 && coreMatchRatio >= 0.75 && hasConfirmationCue);
  const hasSubjectSpecificAnchor = distinctiveCoreCount < 2 || distinctiveCoreHits >= 2;
  const nonTitlePersonTokens = Array.from(profile.personTokens).filter(
    t => !['pm', 'cm', 'dr', 'president', 'king', 'queen', 'minister', 'prime', 'chief', 'justice', 'judge'].includes(t)
  );
  const hasDirectPersonDeathMatch = () => {
    if (!profile.isDirectPersonDeathClaim) return true;
    const rawDeathMatch = scrubbedNormTokens.has('death') || /\b(?:dead|died|dies|killed|murdered|assassinated|passed\s+away|obituary)\b/i.test(scrubbedPredicateLower);
    if (!rawDeathMatch) return false;
    if (nonTitlePersonTokens.length === 0) return false;
    const primaryPersonTokens = nonTitlePersonTokens.length >= 2 ? [nonTitlePersonTokens[nonTitlePersonTokens.length - 1]] : nonTitlePersonTokens;
    return primaryPersonTokens.some(p => {
      const esc = p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const forwardRegex = new RegExp(`\\b${esc}\\b([^.;:!?]{0,42}?)\\b(?:(?:is|was|found|declared|confirmed|pronounced)\\s+dead|died|dies|passed\\s+away|passes\\s+away|was\\s+killed|shot\\s+dead|murdered|assassinated|dead\\s+(?:at|aged)\\s+\\d+)\\b`, 'i');
      const fMatch = forwardRegex.exec(scrubbedPredicateLower);
      if (fMatch) {
        const between = fMatch[1] || '';
        const hasNonPersonPossessiveOrSubject = /(?:'s|’s)\s+(?:merger|deal|talks?|cybertruck|vehicle|car|company|plan|project|mother|father|parent|wife|husband|son|daughter|actions?)|[‘'"“”]|\b(?:merger|deal|talks?|cybertruck|vehicle|zone|children|nobody|no\s+one|said|says|his\s+father|her\s+father|his\s+mother|her\s+mother|their\s+(?:father|mother|friend|coach|teammate)|the\s+ball|ball|known\s+for|honors?|legacy|after\s+death|guiding|singer|lyrics)\b/i.test(between);
        if (!hasNonPersonPossessiveOrSubject) return true;
      }
      const backwardRegex = new RegExp(`\\b(?:death|passing|demise|assassination|murder|killing|obituary)\\s+(?:of\\s+)?(?:[a-z.]{2,15}\\s+){0,3}\\b${esc}\\b|\\bobituary\\s*:[^.;:]{0,30}\\b${esc}\\b`, 'i');
      return backwardRegex.test(scrubbedPredicateLower);
    });
  };
  const hasDeathPredicateIfRequired = hasDirectPersonDeathMatch();

  // Require secondary distinct uppercase acronyms introduced in conjunctive actions (e.g. "retired and joined WWE") to appear in evidence
  const joinedEntityAcronyms = Array.from(
    new Set(
      Array.from(profile.rawClaimText.matchAll(/\band\s+(?:joined|signed\s+with|moved\s+to|acquired|bought|merged\s+with|entered)\s+([A-Z]{2,8})\b/g))
        .map(m => m[1].toLowerCase())
    )
  );
  const hasMissingCriticalAcronym =
    joinedEntityAcronyms.length > 0 &&
    joinedEntityAcronyms.some(acr => !snippetMatchesNormalizedTerm(cleanSnippetLower, snippetNormTokens, acr));

  // Guard personal political/legal actions ("X resigned", "Y arrested and jailed") against third-party subjects ("Minister Bittu resigns from Modi cabinet", "man jailed for Trump meme")
  const isPersonalPoliticalOrLegalClaim =
    nonTitlePersonTokens.length >= 1 &&
    /\b(?:resigned|stepped\s+down|arrested|jailed|imprisoned|convicted|indicted|impeached)\b/i.test(profile.rawClaimText);
  const hasThirdPartyActionMismatch = (() => {
    if (!isPersonalPoliticalOrLegalClaim) return false;
    return nonTitlePersonTokens.some(tok => {
      const esc = tok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const thirdPartyPatterns = [
        new RegExp(`\\bfrom\\s+(?:[a-z.'’]+\\s+){0,3}${esc}(?:['’]s)?\\s+(?:cabinet|government|ministry|party|administration|team)\\b`, 'i'),
        new RegExp(`\\b${esc}\\b[^.;:]{0,35}\\bafter\\s+[^.;:]{0,45}\\b(?:resigns|resigned|stepped\\s+down|arrested|jailed)\\b`, 'i'),
        new RegExp(`\\b(?:man|woman|minister|leader|senator|lawmaker|aide|critic|supporter|protester)\\b[^.;:]{0,40}\\b(?:jailed|arrested|resigns|resigned)\\b[^.;:]{0,30}\\b(?:for|over|from)\\b[^.;:]{0,25}\\b${esc}\\b`, 'i'),
        new RegExp(`\\b${esc}\\b[^.;:]{0,40}\\bwanting\\s+(?:him|her|them)\\s+['’"]?jailed\\b`, 'i')
      ];
      return thirdPartyPatterns.some(rx => rx.test(cleanSnippetLower));
    });
  })();

  const hasPersonSubjectIfRequired =
    nonTitlePersonTokens.length === 0 ||
    nonTitlePersonTokens.some(p =>
      snippetMatchesNormalizedTerm(cleanSnippetLower, snippetNormTokens, p) ||
      (profile.compressedNameAliases || []).some(al => (al.first === p || al.second === p) && noSpaceSnippet.includes(al.joined))
    );

  if (
    hasPersonSubjectIfRequired &&
    hasSufficientEventAnchor &&
    hasSubjectSpecificAnchor &&
    hasDeathPredicateIfRequired &&
    !hasMissingCriticalAcronym &&
    !hasThirdPartyActionMismatch &&
    (coreMatchRatio >= 0.42 || (coreMatchRatio >= 0.30 && hasConfirmationCue))
  ) {
    return {
      stance: 'SUPPORT',
      detailMatchScore,
      rationale: `Matched ${coreMatchCount}/${profile.coreTokens.length} salient elements (${eventActionHits} predicate terms, ${detailMatchScore}% salient match).`
    };
  }

  if (distinctiveCoreCount >= 2 && distinctiveCoreHits === 0) {
    return {
      stance: 'INCONCLUSIVE',
      detailMatchScore,
      rationale: `Shares only generic institutional/calendar terms without matching core subject anchors.`
    };
  }

  if (coreMatchRatio >= 0.18 || (fullMatchCount >= 3 && eventActionHits >= 1)) {
    return {
      stance: 'DISCUSS',
      detailMatchScore,
      rationale: `Covers related background (${coreMatchCount}/${profile.coreTokens.length} salient elements matched) without full event confirmation.`
    };
  }

  return {
    stance: 'INCONCLUSIVE',
    detailMatchScore,
    rationale: `Peripheral mention (${detailMatchScore}% overlap); insufficient overlap with claim specifics.`
  };
}

/**
 * Evaluates compound claims that assert both a present-day ongoing status ("currently holds")
 * and a historical achievement ("during the 2023 World Cup semi-final") separately so that
 * older-era sources cannot alone verify present-day status as of the report's publication date.
 */
function evaluateTemporalClaimComponents(claim, newsArticles = [], articleMeta = {}) {
  if (!claim || (claim.claimType && claim.claimType !== 'Fact')) return null;
  const text = String(claim.text || '');
  const hasCurrentCue = /\b(?:currently|still|remains|presently|to\s+date|as\s+of\s+now)\b/i.test(text);
  if (!hasCurrentCue) return null;

  const articleParsedMs = articleMeta.publishedDate ? Date.parse(articleMeta.publishedDate) : NaN;
  const refParsedMs = articleMeta.referenceNowIso ? Date.parse(articleMeta.referenceNowIso) : NaN;
  const articleDateMs = !Number.isNaN(articleParsedMs)
    ? articleParsedMs
    : (!Number.isNaN(refParsedMs) ? refParsedMs : Date.now());
  const articleYear = new Date(articleDateMs).getFullYear();

  const claimYears = extractYearsFromText(text);
  const historicalYears = claimYears.filter(y => y < articleYear);
  if (historicalYears.length === 0) return null;

  // Split leading current-status assertion from trailing historical participial/subordinate clause
  const currentClause = (
    text.split(/\s*,\s*(?:having|after|since|during|which|who|when)\b/i)[0] || text
  ).trim();
  const historicalMatch = text.match(/,\s*((?:having|after|since|during|which|who|when)\b.+)$/i);
  const historicalClause = historicalMatch ? historicalMatch[1].trim() : text;

  const historicalSupporting = newsArticles.filter(a => a.stance === 'SUPPORT');
  const historicalContradicting = newsArticles.filter(a => a.stance === 'CONTRADICT');
  const historicalInd = analyzeSourceIndependence(historicalSupporting);

  let historicalStatus = 'UNVERIFIED';
  if (historicalContradicting.length >= 1 && historicalSupporting.length === 0) {
    historicalStatus = 'CONTRADICTED';
  } else if (historicalSupporting.length >= 2 && historicalInd.independentSourcesCount >= 2) {
    historicalStatus = 'SUPPORTED';
  } else if (historicalSupporting.length === 1) {
    historicalStatus = 'PARTIALLY SUPPORTED';
  }

  // Evaluate current status ONLY using contemporaneous sources (<= 180 days from article date, and >= articleYear)
  const contemporaneous = newsArticles.filter(a => {
    if (!a.publishedAt) return false;
    const srcMs = Date.parse(a.publishedAt);
    if (Number.isNaN(srcMs)) return false;
    const srcYear = new Date(srcMs).getFullYear();
    if (srcYear < articleYear) return false;
    const ageDays = Math.abs(articleDateMs - srcMs) / 86400000;
    return ageDays <= 180;
  });

  const currentClauseTokens = new Set(tokenizeClaimText(currentClause));
  const needsOdiContext = currentClauseTokens.has('odi');
  const needsCenturyContext = currentClauseTokens.has('century');
  const currentConfirming = [];
  const currentContradicting = [];

  for (const src of contemporaneous) {
    const srcTitle = String(src.articleTitle || '').trim();
    const srcText = `${srcTitle} ${src.snippet || ''}`;
    const srcNormTokens = new Set(tokenizeClaimText(srcText));

    // Do not let question listicles ("What Are 3 World Records... Against West Indies?"), "window to break 100", or different formats confirm current ODI record holding
    if (/\?$/.test(srcTitle) || /^(?:what|who|why|how)\b/i.test(srcTitle)) continue;
    if (needsOdiContext && !srcNormTokens.has('odi')) continue;
    if (needsCenturyContext && !srcNormTokens.has('century')) continue;
    if (/\b(?:against\s+west\s+indies|chases?\s+history|window\s+to\s+break|records?\s+at\s+stake|could\s+reach)\b/i.test(srcText)) continue;

    const evalRes = evaluateEvidenceStance(
      { text: currentClause, claimType: 'Fact' },
      src.snippet,
      src.articleTitle,
      {
        sourcePublishedAt: src.publishedAt,
        articlePublishedDate: articleMeta.publishedDate,
        headline: articleMeta.title
      }
    );
    if (evalRes.stance === 'SUPPORT') currentConfirming.push(src);
    else if (evalRes.stance === 'CONTRADICT') currentContradicting.push(src);
  }

  const currentSupInd = analyzeSourceIndependence(currentConfirming);
  let currentStatusValue = 'UNVERIFIED';
  if (currentContradicting.length >= 1 && currentConfirming.length === 0) {
    currentStatusValue = 'CONTRADICTED';
  } else if (currentConfirming.length >= 2 && currentSupInd.independentSourcesCount >= 2) {
    currentStatusValue = 'SUPPORTED';
  }

  const excludedHistoricalCount = newsArticles.filter(a => {
    const ms = Date.parse(a.publishedAt || '');
    return !Number.isNaN(ms) && new Date(ms).getFullYear() < articleYear;
  }).length;

  const reportDateLabel = new Date(articleDateMs).toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
  const histYearsLabel = historicalYears.join(', ');

  return {
    isCompoundTemporalClaim: true,
    articleYear,
    historicalYears,
    historical: {
      label: 'Historical Achievement',
      clause: historicalClause,
      status: historicalStatus,
      supportingCount: historicalSupporting.length,
      supportingIndependentSourcesCount: historicalInd.independentSourcesCount,
      sources: historicalSupporting.slice(0, 5).map(s => ({
        sourceName: s.sourceName,
        publishedAt: s.publishedAt,
        articleTitle: s.articleTitle
      })),
      reason:
        historicalStatus === 'SUPPORTED'
          ? `Confirmed by ${historicalInd.independentSourcesCount} supporting independent source(s) from ${histYearsLabel} (${historicalSupporting.slice(0, 3).map(s => s.sourceName).join(', ')}).`
          : `Historical achievement from ${histYearsLabel} is not corroborated by >= 2 independent supporting sources.`
    },
    currentStatus: {
      label: `Current Status (as of ${reportDateLabel})`,
      clause: currentClause,
      status: currentStatusValue,
      supportingCount: currentConfirming.length,
      supportingIndependentSourcesCount: currentSupInd.independentSourcesCount,
      excludedHistoricalSourcesCount: excludedHistoricalCount,
      reason:
        currentStatusValue === 'SUPPORTED'
          ? `Confirmed by ${currentSupInd.independentSourcesCount} contemporaneous (${articleYear}) supporting independent source(s).`
          : `Older ${histYearsLabel} articles cannot alone confirm that the record is still held as of ${reportDateLabel}; no contemporaneous (${articleYear}) source confirmed current status.`
    }
  };
}

/**
 * Master multi-source evidence retriever for a single claim
 */
export async function retrieveMultiSourceEvidence(claim, articleMeta = {}, options = {}) {
  const lang = claim.originalLanguage || 'en';
  const queries = generateSearchQueries(claim.text, lang, articleMeta);
  const edition = inferSearchEdition(articleMeta, claim.text);

  const attemptedQueries = [];
  const providersUsed = new Set();
  const collectedArticles = [];
  const providerErrors = [];

  const frozen = options.frozenEvidence;
  if (frozen && Array.isArray(frozen.collectedArticles)) {
    (frozen.attemptedQueries || queries.map(q => q.query)).forEach(q => attemptedQueries.push(q));
    (frozen.providersUsed || []).forEach(p => providersUsed.add(p));
    (frozen.providerErrors || []).forEach(e => providerErrors.push(e));
    collectedArticles.push(...frozen.collectedArticles);
  } else {
    const searchTasks = [];
    queries.forEach((qObj, idx) => {
      attemptedQueries.push(qObj.query);

      searchTasks.push(
        queryNewsProvider(qObj.query, qObj.language, edition)
          .then(res => {
            providersUsed.add(res.provider);
            if (res.status === 'ok') collectedArticles.push(...res.items);
            else if (res.error) providerErrors.push(`${res.provider}: ${res.error}`);
          })
          .catch(err => providerErrors.push(err.message))
      );

      // Query Bing News RSS on the top 2 queries to get real lead-paragraph snippets alongside headlines
      if (idx < 2 && qObj.language === 'en') {
        searchTasks.push(
          queryBingNewsProvider(qObj.query, edition.mkt)
            .then(res => {
              providersUsed.add(res.provider);
              if (res.status === 'ok') collectedArticles.push(...res.items);
              else if (res.error) providerErrors.push(`${res.provider}: ${res.error}`);
            })
            .catch(err => providerErrors.push(err.message))
        );
      }

      searchTasks.push(
        queryWikipediaProvider(qObj.query, qObj.language)
          .then(res => {
            providersUsed.add(res.provider);
            if (res.status === 'ok') collectedArticles.push(...res.items);
            else if (res.error) providerErrors.push(`${res.provider}: ${res.error}`);
          })
          .catch(err => providerErrors.push(err.message))
      );
    });

    await Promise.allSettled(searchTasks);

    // Edition fallback: if initial regional Google News index returned sparse news (< 4 items), also query US global edition on query 1
    const nonWikiCount = collectedArticles.filter(a => !a.isBackgroundReference).length;
    if (nonWikiCount < 4 && lang === 'en' && edition.gl !== 'US' && queries[0]?.query) {
      const fallbackRes = await queryNewsProvider(queries[0].query, 'en', { gl: 'US', hl: 'en-US', ceid: 'US:en' });
      if (fallbackRes.status === 'ok') collectedArticles.push(...fallbackRes.items);
    }
  }

  // Deduplicate by URL & exclude self-origin publisher (including subdomains) + irrelevant off-topic hits
  const newsArticles = [];
  const backgroundReferences = [];
  const seenKeys = new Set();
  let sameOriginExcludedCount = 0;
  let irrelevantExcludedCount = 0;
  const originRootDomain = getRegistrableRootDomain(articleMeta.domain || articleMeta.url || '');
  const originPublisher = identifyPublisher(articleMeta.url || '', articleMeta.publisherName || '');
  const originPublisherName = String(originPublisher?.name || '').toLowerCase();

  for (const art of collectedArticles) {
    const cleanUrl = (art.url || '').split('?')[0].toLowerCase();
    const artRootDomain = getRegistrableRootDomain(art.publisherDomain || art.url || '');
    const titleKey = `${artRootDomain || (art.publisherDomain || '').toLowerCase()}::${(art.articleTitle || '').toLowerCase().slice(0, 60)}`;
    if (seenKeys.has(cleanUrl) || seenKeys.has(titleKey)) continue;

    // Exclude ALL articles from the submitted publisher or its subdomains (e.g. sports.ndtv.com == ndtv.com)
    const artPubName = String(art.sourceName || '').toLowerCase();
    const samePublisherRoot = Boolean(originRootDomain && artRootDomain && originRootDomain === artRootDomain);
    const samePublisherName = Boolean(
      originPublisherName &&
      !originPublisherName.includes('.') &&
      artPubName &&
      (artPubName === originPublisherName || artPubName.includes(originPublisherName))
    );
    if (samePublisherRoot || samePublisherName) {
      sameOriginExcludedCount++;
      seenKeys.add(cleanUrl);
      seenKeys.add(titleKey);
      continue;
    }

    seenKeys.add(cleanUrl);
    seenKeys.add(titleKey);

    if (!passesRelevanceFilter(claim, art, articleMeta)) {
      irrelevantExcludedCount++;
      continue;
    }

    const stanceAnalysis = evaluateEvidenceStance(claim, art.snippet, art.articleTitle, {
      sourcePublishedAt: art.publishedAt,
      articlePublishedDate: articleMeta.publishedDate,
      headline: articleMeta.title,
      sourceTier: art.outletTier
    });
    if (stanceAnalysis.stance === 'INCONCLUSIVE') {
      irrelevantExcludedCount++;
      continue;
    }

    const isWiki = Boolean(art.isBackgroundReference || String(art.publisherDomain || '').toLowerCase().includes('wikipedia.org'));
    const enriched = {
      ...art,
      rootDomain: artRootDomain || art.publisherDomain,
      stance: stanceAnalysis.stance,
      detailMatchScore: stanceAnalysis.detailMatchScore,
      relevanceExplanation: stanceAnalysis.rationale
    };

    if (isWiki) {
      backgroundReferences.push({
        ...enriched,
        reliabilityTier: 'Background reference',
        outletTier: 'background',
        isBackgroundReference: true
      });
    } else {
      newsArticles.push(enriched);
    }
  }

  newsArticles.sort((a, b) => (b.detailMatchScore * (b.sourceWeight || 1)) - (a.detailMatchScore * (a.sourceWeight || 1)));
  backgroundReferences.sort((a, b) => b.detailMatchScore - a.detailMatchScore);

  const independence = analyzeSourceIndependence(newsArticles);
  const supporting = newsArticles.filter(a => a.stance === 'SUPPORT');
  const contradicting = newsArticles.filter(a => a.stance === 'CONTRADICT');
  const discussing = newsArticles.filter(a => a.stance === 'DISCUSS');
  const supportingIndependence = analyzeSourceIndependence(supporting);
  const discussingIndependence = analyzeSourceIndependence(discussing);
  const contradictingIndependence = analyzeSourceIndependence(contradicting);
  const temporalComponents = evaluateTemporalClaimComponents(claim, newsArticles, articleMeta);

  const avgDetailMatch =
    newsArticles.length > 0
      ? Math.round(newsArticles.reduce((sum, a) => sum + (a.detailMatchScore || 0), 0) / newsArticles.length)
      : 0;

  return {
    claimId: claim.id,
    attemptedQueries,
    providersUsed: Array.from(providersUsed),
    providerErrors,
    temporalComponents,
    coverage: {
      totalSourcesFound: newsArticles.length,
      sameOriginExcludedCount,
      irrelevantExcludedCount,
      supportingCount: supporting.length,
      supportingIndependentSourcesCount: supportingIndependence.independentSourcesCount,
      supportingDistinctPublishersCount: supportingIndependence.distinctPublishersCount,
      discussingCount: discussing.length,
      discussingIndependentSourcesCount: discussingIndependence.independentSourcesCount,
      discussingDistinctPublishersCount: discussingIndependence.distinctPublishersCount,
      contradictingCount: contradicting.length,
      contradictingIndependentSourcesCount: contradictingIndependence.independentSourcesCount,
      contradictingDistinctPublishersCount: contradictingIndependence.distinctPublishersCount,
      independentPublisherCounts: {
        totalRelevant: independence.independentSourcesCount,
        supporting: supportingIndependence.independentSourcesCount,
        discussing: discussingIndependence.independentSourcesCount,
        contradicting: contradictingIndependence.independentSourcesCount
      },
      avgDetailMatch,
      ...independence,
      sources: newsArticles.slice(0, 14),
      backgroundReferencesCount: backgroundReferences.length,
      backgroundReferences: backgroundReferences.slice(0, 5)
    },
    supportingSources: supporting,
    contradictingSources: contradicting,
    discussingSources: discussing,
    backgroundReferences: backgroundReferences.slice(0, 5),
    ...(options.captureRawSnapshot
      ? {
        _rawSnapshot: {
          attemptedQueries,
          providersUsed: Array.from(providersUsed),
          providerErrors,
          collectedArticles
        }
      }
      : {})
  };
}
