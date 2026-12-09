import { URL } from 'url';

/**
 * SSRF Protection: Checks whether a given hostname or IP is a forbidden private address
 */
export function isForbiddenHost(hostname) {
  const lowered = hostname.toLowerCase();
  if (
    lowered === 'localhost' ||
    lowered === '127.0.0.1' ||
    lowered === '::1' ||
    lowered === '0.0.0.0' ||
    lowered.endsWith('.local') ||
    lowered.endsWith('.internal')
  ) {
    return true;
  }

  const ipMatch = lowered.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipMatch) {
    const [, o1, o2] = ipMatch.map(Number);
    if (o1 === 10) return true;
    if (o1 === 127) return true;
    if (o1 === 192 && o2 === 168) return true;
    if (o1 === 172 && o2 >= 16 && o2 <= 31) return true;
    if (o1 === 169 && o2 === 254) return true;
    if (o1 === 0) return true;
  }

  return false;
}

function decodeHtml(str = '') {
  return String(str)
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Fetches and parses an article URL securely with realistic User-Agent and timeout
 */
export async function scrapeArticle(inputUrl) {
  let parsedUrl;
  try {
    parsedUrl = new URL(inputUrl);
  } catch {
    throw new Error('Invalid URL format. Please enter a complete link starting with http:// or https://.');
  }

  if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
    throw new Error('Unsupported link type. Only HTTP and HTTPS webpage links can be checked.');
  }

  if (isForbiddenHost(parsedUrl.hostname)) {
    throw new Error('Security check: Private or local network addresses cannot be scanned.');
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 10000);

  try {
    const res = await fetch(parsedUrl.toString(), {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9,gu;q=0.8'
      },
      redirect: 'follow'
    });

    clearTimeout(timeoutId);

    if (res.status === 401 || res.status === 402) {
      throw new Error('This article appears to be behind a paid subscription or login wall. Try pasting the article text directly.');
    }
    if (res.status === 403 || res.status === 429) {
      throw new Error(`The website (${parsedUrl.hostname}) blocked automated reading (HTTP ${res.status}). You can copy and paste the article text instead.`);
    }
    if (!res.ok) {
      throw new Error(`Could not open webpage (HTTP ${res.status}: ${res.statusText}). Please verify the link or paste the text directly.`);
    }

    const html = await res.text();
    return parseHtmlArticle(html, parsedUrl.toString());
  } catch (err) {
    clearTimeout(timeoutId);
    if (err.name === 'AbortError') {
      throw new Error('The website took too long to respond (timed out after 10 seconds). Try again or paste the article text.');
    }
    if (/fetch failed|enotfound|econnrefused|etimedout/i.test(err.message || '')) {
      throw new Error(`Could not reach ${parsedUrl.hostname} (domain unavailable or connection failed). Check the URL or paste the article text directly.`);
    }
    throw err;
  }
}

function extractJsonLdMeta(html) {
  const result = { author: '', publishedDate: '', genre: '', publisherName: '', isAccessibleForFree: true };
  const scriptRegex = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match;
  const visitNode = (node, depth = 0) => {
    if (!node || typeof node !== 'object' || depth > 3) return;
    if (Array.isArray(node)) {
      for (const item of node) visitNode(item, depth + 1);
      return;
    }
    if (!result.publishedDate && (node.datePublished || node.dateCreated)) {
      result.publishedDate = String(node.datePublished || node.dateCreated);
    }
    if (!result.author && node.author) {
      if (typeof node.author === 'string') result.author = node.author;
      else if (Array.isArray(node.author) && node.author[0]?.name) result.author = node.author[0].name;
      else if (node.author.name) result.author = node.author.name;
    }
    if (!result.publisherName && node.publisher?.name) {
      result.publisherName = String(node.publisher.name);
    }
    if (!result.genre && node.articleSection) {
      result.genre = Array.isArray(node.articleSection)
        ? node.articleSection.join(' ')
        : String(node.articleSection);
    }
    if (node.isAccessibleForFree === false || node.isAccessibleForFree === 'False') {
      result.isAccessibleForFree = false;
    }
    if (Array.isArray(node['@graph'])) {
      visitNode(node['@graph'], depth + 1);
    }
  };
  while ((match = scriptRegex.exec(html)) !== null) {
    try {
      visitNode(JSON.parse(match[1].trim()), 0);
    } catch {
      // Ignore malformed JSON-LD blocks
    }
  }
  return result;
}

export function cleanTitleBranding(rawTitle = '', publisherName = '') {
  let title = String(rawTitle || '').trim();
  if (!title) return '';
  const escapedSite = publisherName ? publisherName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : '';
  if (escapedSite) {
    title = title.replace(new RegExp(`\\s*[|\\-–—]\\s*${escapedSite}(?:\\s+[A-Za-z]+)?$`, 'i'), '').trim();
  }
  return title
    .replace(/\s*[|\\-–—]\s*(?:CNN(?:\s+Business)?|BBC\s+News|BBC\s+Sport|BBC|NPR|The\s+Hindu|NDTV|The\s+Indian\s+Express|Hindustan\s+Times|Al\s+Jazeera|Reuters|AP\s+News|The\s+Guardian|The\s+New\s+York\s+Times|Sky\s+Sports|ESPN)\s*$/i, '')
    .replace(/\s*\((?:Sky\s+Sports|BBC\s+Sport|BBC\s+News|ESPN|Reuters|AP)\)\s*$/i, '')
    .replace(/^Live updates:\s*/i, '')
    .trim();
}

/**
 * Parses raw HTML and extracts key metadata, outbound links, site transparency cues & readable body
 */
export function parseHtmlArticle(html, sourceUrl = '') {
  const urlObj = sourceUrl ? new URL(sourceUrl) : null;
  const domain = urlObj ? urlObj.hostname.replace(/^www\./, '').toLowerCase() : 'direct-input';
  const isHttps = urlObj ? urlObj.protocol === 'https:' : true;
  const jsonLd = extractJsonLdMeta(html);

  // Extract Publisher Name (og:site_name or JSON-LD publisher, never author)
  const ogSiteMatch =
    html.match(/<meta[^>]*property=["']og:site_name["'][^>]*content=["']([^"']+)["']/i) ||
    html.match(/<meta[^>]*content=["']([^"']+)["'][^>]*property=["']og:site_name["']/i);
  const publisherName = (ogSiteMatch?.[1] ? decodeHtml(ogSiteMatch[1]) : '') || jsonLd.publisherName || '';

  // Extract Title & strip trailing site branding ("| CNN Business", "- BBC News", "— NPR")
  let title = '';
  const ogTitleMatch =
    html.match(/<meta[^>]*property=["']og:title["'][^>]*content=["']([^"']+)["']/i) ||
    html.match(/<meta[^>]*content=["']([^"']+)["'][^>]*property=["']og:title["']/i);
  if (ogTitleMatch && ogTitleMatch[1]) {
    title = decodeHtml(ogTitleMatch[1]);
  } else {
    const titleTagMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
    if (titleTagMatch && titleTagMatch[1]) {
      title = decodeHtml(titleTagMatch[1]);
    }
  }
  if (title) {
    title = cleanTitleBranding(title, publisherName);
  }

  // Extract Author (Meta tags + JSON-LD + common byline selectors; do NOT guess if absent)
  let author = '';
  const metaAuthorMatch =
    html.match(/<meta[^>]*name=["']author["'][^>]*content=["']([^"']+)["']/i) ||
    html.match(/<meta[^>]*content=["']([^"']+)["'][^>]*name=["']author["']/i) ||
    html.match(/<meta[^>]*property=["']article:author["'][^>]*content=["']([^"']+)["']/i);

  if (metaAuthorMatch && metaAuthorMatch[1] && !/^https?:\/\//i.test(metaAuthorMatch[1])) {
    author = decodeHtml(metaAuthorMatch[1]).replace(/^by\s+/i, '').trim();
  }
  if (!author && jsonLd.author) {
    author = decodeHtml(jsonLd.author).replace(/^by\s+/i, '').trim();
  }
  if (!author) {
    const domBylineMatch = html.match(/(?:class|itemprop)=["'][^"']*(?:byline|author-name|story-byline|auth-name|posted-by)[^"']*["'][^>]*>([^<]{3,60})</i);
    if (domBylineMatch && domBylineMatch[1]) {
      const candidate = decodeHtml(domBylineMatch[1]).replace(/^by\s+/i, '').trim();
      if (candidate && !/edited by|updated|published/i.test(candidate)) {
        author = candidate;
      }
    }
  }
  if (author && /^(staff|staff reporter|undisclosed|unknown|admin|desk|news desk|editorial)$/i.test(author)) {
    author = '';
  }

  // Extract Publication Date (null if missing — never fabricate today's date)
  let publishedDate = null;
  const dateMatch =
    html.match(/<meta[^>]*property=["'](?:article:published_time|og:article:published_time)["'][^>]*content=["']([^"']+)["']/i) ||
    html.match(/<meta[^>]*content=["']([^"']+)["'][^>]*property=["'](?:article:published_time|og:article:published_time)["']/i) ||
    html.match(/<meta[^>]*name=["'](?:pubdate|publishedDate|publish-date|parsely-pub-date|DC\.date\.issued|date)["'][^>]*content=["']([^"']+)["']/i) ||
    html.match(/<meta[^>]*content=["']([^"']+)["'][^>]*name=["'](?:pubdate|publishedDate|publish-date|parsely-pub-date|DC\.date\.issued)["']/i) ||
    html.match(/<time[^>]*datetime=["']([^"']+)["']/i);
  if (dateMatch && dateMatch[1]) {
    publishedDate = decodeHtml(dateMatch[1]).trim();
  } else if (jsonLd.publishedDate) {
    publishedDate = decodeHtml(jsonLd.publishedDate).trim();
  } else {
    // General visible fixture/event header date fallback (e.g., "Wed 9 Dec 2026")
    const strippedHeaderText = decodeHtml(
      html
        .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<[^>]+>/g, ' ')
    ).slice(0, 6000);
    const headerEventDateMatch = strippedHeaderText.match(
      /\b(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)\s+(\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+20\d\d)\b/i
    );
    if (headerEventDateMatch && headerEventDateMatch[1]) {
      const parsedMs = Date.parse(headerEventDateMatch[1]);
      if (!Number.isNaN(parsedMs)) {
        publishedDate = new Date(parsedMs).toISOString();
      }
    }
  }

  // Check Transparency Signals present in the site HTML (check URLs + visible link text before chrome stripping)
  const lowerHtml = html.toLowerCase();
  const hasAboutOrContact =
    /href=["'][^"']*(?:\/about(?:-[a-z0-9-]+)?\b|aboutthebbc|about-us|contact-us|\/contact\b|contactus|who-we-are|our-team|corporatepage)[^"']*["']/i.test(lowerHtml) ||
    /<a\b[^>]*>\s*(?:about(?:\s+(?:us|the\s+[a-z0-9]+))?|contact(?:\s+us)?)\s*<\/a>/i.test(lowerHtml);
  const hasCorrectionsPolicy =
    /href=["'][^"']*(?:correction|editorial-policy|editorial-guidelines|editorialguidelines|ethics|fact-check-policy|grievance|code-of-conduct|editorial-values|editorial-standards|news-standards|complaints|ombudsman|principles)[^"']*["']/i.test(lowerHtml) ||
    /<a\b[^>]*>\s*(?:corrections?|editorial\s+(?:guidelines|policy|standards|values)|bbc\s+complaints|complaints|ethics(?:\s+policy)?|accuracy|standards\s+and\s+practices)\s*<\/a>/i.test(lowerHtml) ||
    /corrections policy|editorial guidelines|editorial standards/i.test(lowerHtml);

  // Remove scripts, styles, noscript, svg, comments before body/link extraction
  const strippedHtml = html
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, ' ')
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, ' ')
    .replace(/<noscript\b[^<]*(?:(?!<\/noscript>)<[^<]*)*<\/noscript>/gi, ' ')
    .replace(/<svg\b[^<]*(?:(?!<\/svg>)<[^<]*)*<\/svg>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ');

  // Remove site-wide chrome/sidebars/footers for fallback paragraph extraction
  const cleanHtml = stripExcludedBlocks(strippedHtml);

  // Extract outbound hyperlinks & article prose preferentially from the identified article body container
  const articleBodyHtml = extractArticleBodyHtml(strippedHtml);
  const outboundLinks = extractBodyOutboundLinks(articleBodyHtml, domain);

  // Extract readable paragraphs from the article container first; fall back to clean page HTML only if sparse
  const extractParagraphsFromFragment = (fragmentHtml) => {
    const out = [];
    const seen = new Set();
    const pRegex = /<p[^>]*>([\s\S]*?)<\/p>/gi;
    let m;
    while ((m = pRegex.exec(fragmentHtml)) !== null) {
      let rawP = decodeHtml(m[1].replace(/<[^>]+>/g, ' '));
      if (!rawP) continue;

      // Strip leading standalone timestamp / dateline metadata if glued at start of paragraph
      rawP = rawP
        .replace(/^(?:updated|published|posted|last\s+updated)\s*[-–:|]\s*(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2},?\s+\d{4}(?:\s+\d{1,2}:\d{2}\s*(?:am|pm)?\s*(?:ist|utc|gmt|est|pst)?)?(?:\s*[-–|:]\s*[A-Z]{2,20})?\s*/i, '')
        .trim();

      // Detect photo-credit/caption suffix cleanly, preserving narrative prose if not a pure caption
      const hadTrailingCreditTag = /(?:file\s*\|\s*)?(?:photo|image|picture)\s*(?:credit|courtesy|by)\s*:\s*[a-z0-9.\s&/-]{2,60}$/i.test(rawP);
      if (isPhotoCaptionParagraph(rawP, hadTrailingCreditTag)) continue;
      if (hadTrailingCreditTag) {
        rawP = rawP
          .replace(/\s*(?:file\s*\|\s*)?(?:photo|image|picture)\s*(?:credit|courtesy|by)\s*:\s*[a-z0-9.\s&/-]{2,60}$/i, '')
          .trim();
      }

      if (rawP.length <= 30) continue;
      if (isNonEditorialBoilerplateParagraph(rawP)) continue;
      const key = rawP.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(rawP);
    }
    return out;
  };

  let paragraphs = extractParagraphsFromFragment(articleBodyHtml);
  if (paragraphs.length < 3) {
    paragraphs = extractParagraphsFromFragment(cleanHtml);
  }

  // If this page is a structured scoreboard / results / standings table (e.g. race results, tournament tables, election tables),
  // convert structured <table> rows into clean factual statements instead of dumping navbar links
  let extractionType = 'PROSE';
  if (paragraphs.length < 3) {
    const summaryStatements = extractScorecardSummaryStatements(articleBodyHtml || cleanHtml, title);
    const tableParagraphs = extractTableResultStatements(articleBodyHtml || cleanHtml, title);
    const combinedData = [...summaryStatements, ...tableParagraphs];
    if (combinedData.length > 0) {
      extractionType = 'DATA_TABLE';
      const seenCombined = new Set();
      paragraphs = [...combinedData, ...paragraphs].filter(p => {
        const k = p.toLowerCase();
        if (seenCombined.has(k)) return false;
        seenCombined.add(k);
        return true;
      });
    }
  }

  let bodyText = paragraphs.join('\n\n');
  if (!bodyText || bodyText.length < 100) {
    bodyText = decodeHtml(cleanHtml.replace(/<[^>]+>/g, ' ')).slice(0, 15000);
  }

  // Separate paywall signals from actual extracted completeness
  const hasPaywallMarkup =
    !jsonLd.isAccessibleForFree ||
    /subscribe to read|already a subscriber|members-only|unlock this article|sign in to continue reading/i.test(lowerHtml);

  const substantialExtraction = paragraphs.length >= 5 && bodyText.trim().length >= 1200;
  const hardPaywallTruncated = hasPaywallMarkup && !substantialExtraction;
  const paywallDetected = hardPaywallTruncated || (!jsonLd.isAccessibleForFree && bodyText.trim().length < 800);

  const extractionCompleteness =
    bodyText.trim().length < 60
      ? 'EMPTY'
      : substantialExtraction
        ? 'COMPLETE'
        : 'PARTIAL';

  const botBlocked =
    bodyText.length < 250 && /just a moment|attention required|enable javascript|cloudflare|verify you are human/i.test(lowerHtml);

  if (botBlocked) {
    throw new Error('This webpage is protected by bot verification and could not be read automatically. Please paste the article text directly.');
  }

  return {
    url: sourceUrl,
    domain,
    publisherName: publisherName || null,
    isHttps,
    title: title || 'Untitled Article',
    author: author || null,
    publishedDate,
    publishedDateMissing: !publishedDate,
    bodyText,
    paragraphCount: paragraphs.length,
    characterCount: bodyText.length,
    hasAboutOrContact,
    hasCorrectionsPolicy,
    outboundLinks,
    articleSection: jsonLd.genre || '',
    paywallDetected,
    hasPaywallMarkup,
    extractionCompleteness,
    extractionType,
    emptyTextDetected: bodyText.trim().length < 60
  };
}

/**
 * Extracts concise match-result, lead, or innings score summary lines from non-<p> scoreboard headers
 */
function extractScorecardSummaryStatements(fragmentHtml = '', pageTitle = '') {
  const blockText = decodeHtml(
    String(fragmentHtml || '')
      .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<\/(?:div|section|header|p|li|tr|h[1-6])>/gi, '\n')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
  ).replace(/\b(?:Close|Yet to bat)\b/gi, '\n');

  const lines = blockText
    .split(/\n+/)
    .map(l => l.replace(/\s+/g, ' ').trim())
    .filter(l => l.length >= 16 && l.length <= 900);

  const out = [];
  const seen = new Set();
  const pushClean = (stmt) => {
    const normalized = stmt.replace(/^(?:Close|Live|Result|Summary)\s+/i, '').replace(/\s+/g, ' ').trim();
    if (!normalized || normalized.length < 16 || /\b(?:close|yet to bat)\b/i.test(normalized)) return;
    const withPeriod = /[.!?]$/.test(normalized) ? normalized : `${normalized}.`;
    const key = withPeriod.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push(withPeriod);
  };

  for (const line of lines) {
    if (
      /\b(?:innings:\s*\d+\s+all\s+out|\b\d+\s+all\s+out\s+from\s+[\d.]+\s+overs|\blead\s+[A-Z][^.\n]{2,40}\s+by\s+\d+\s+(?:runs?|points?|goals?)|\btrail\s+[A-Z][^.\n]{2,40}\s+by\s+\d+\s+(?:runs?|points?|goals?)|\bwon\s+by\s+\d+\s+(?:runs?|wickets?|goals?|points?|sets?|laps?)|\bbeat\s+[A-Z][^.\n]{2,40}\s+by\s+\d+|\bmatch\s+(?:drawn|tied)\b)/i.test(line)
    ) {
      // Extract clean standalone summary sentences with bounded team-name tokens
      const teamPhrase = '(?:[A-Z][A-Za-z.\'&-]+(?:\\s+[A-Z][A-Za-z.\'&-]+){0,3})';
      const inningsMatches = line.match(new RegExp(`\\b${teamPhrase}\\s+innings\\s*:\\s*\\d{1,3}(?:/\\d{1,2})?\\s+all\\s+out\\s+from\\s+[\\d.]+\\s+overs`, 'g')) || [];
      const leadMatches = line.match(new RegExp(`\\b${teamPhrase}\\s+(?:lead|trail)\\s+${teamPhrase}\\s+by\\s+\\d+\\s+(?:runs?|points?|goals?)`, 'g')) || [];
      const winMatches = line.match(new RegExp(`\\b${teamPhrase}\\s+(?:won\\s+by|beat\\s+${teamPhrase}\\s+by)\\s+\\d+\\s+(?:runs?|wickets?|goals?|points?|sets?|laps?)`, 'g')) || [];
      const extracted = [...inningsMatches, ...leadMatches, ...winMatches];
      if (extracted.length > 0) {
        extracted.forEach(seg => pushClean(seg));
      } else if (line.length <= 160) {
        pushClean(line);
      }
      if (out.length >= 4) break;
    }
  }

  // Fallback compact scoreboard summary if title context is available
  if (out.length === 0 && pageTitle) {
    const scoreRegex = /\b([A-Z][A-Za-z\s.'&-]{2,35})\s+(\d{1,3}\/\d{1,2}|\d{1,3}\s+all\s+out)\b/gi;
    let m;
    while ((m = scoreRegex.exec(blockText)) !== null && out.length < 3) {
      pushClean(`${m[1].trim()} scored ${m[2].trim()}`);
    }
  }

  return out.slice(0, 4);
}

/**
 * Extracts structured factual statements from HTML data/results/standings tables when narrative <p> prose is sparse
 */
export function extractTableResultStatements(fragmentHtml = '', pageTitle = '') {
  const topic = String(pageTitle || 'the event')
    .replace(/\s*(?:past\s+)?results?\s*$/i, '')
    .trim() || 'the event';
  const out = [];
  const tableRegex = /<table\b[^>]*>([\s\S]*?)<\/table>/gi;
  let tMatch;
  let tableIdx = 0;

  while ((tMatch = tableRegex.exec(fragmentHtml)) !== null && out.length < 6) {
    tableIdx++;
    const tableHtml = tMatch[1];
    // Look closely just before the table for an optional heading ("Results", "Driver Standings", "Team Standings")
    const beforeSnippet = fragmentHtml.slice(Math.max(0, tMatch.index - 250), tMatch.index);
    const headingMatch = [...beforeSnippet.matchAll(/<(?:h[1-4]|caption)[^>]*>([\s\S]*?)<\/(?:h[1-4]|caption)>/gi)].pop();
    const sectionLabel = headingMatch ? decodeHtml(headingMatch[1].replace(/<[^>]+>/g, ' ')).trim() : '';

    const rowRegex = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
    const rows = [];
    let rMatch;
    while ((rMatch = rowRegex.exec(tableHtml)) !== null && rows.length < 15) {
      const cellMatches = [...rMatch[1].matchAll(/<(?:th|td)\b[^>]*>([\s\S]*?)<\/(?:th|td)>/gi)];
      const cells = cellMatches.map(cm => decodeHtml(cm[1].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim());
      if (cells.length >= 2 && cells.some(Boolean)) {
        rows.push({
          isHeader: /<th\b/i.test(rMatch[1]) && !/<td\b/i.test(rMatch[1]),
          cells
        });
      }
    }
    if (rows.length < 2) continue;

    let headers = [];
    let dataRows = rows.map(r => r.cells);
    if (rows[0].isHeader || /^(?:pos|position|rank|#|team|driver|player|candidate|club|country|name|year|metric)\b/i.test(rows[0].cells[0] || '')) {
      headers = rows[0].cells.map(h => h.toLowerCase());
      dataRows = rows.slice(1).map(r => r.cells);
    }
    if (dataRows.length < 2) continue;

    const findCol = (regex) => headers.findIndex(h => regex.test(h));
    const posIdx = findCol(/^(?:pos|position|rank|#)$/i);
    const nameIdx = findCol(/^(?:driver|player|athlete|candidate|name|winner|team|club|country|nation)$/i);
    const teamIdx = findCol(/^(?:team|constructor|party|club|squad|manufacturer)$/i);
    const ptsIdx = findCol(/^(?:pts|points|score|votes|total)$/i);
    const lapsIdx = findCol(/^(?:laps|matches|played|pld|games)$/i);
    const timeIdx = findCol(/^(?:time|margin|result)$/i);

    const effectiveNameIdx = nameIdx >= 0 ? nameIdx : posIdx === 0 ? 1 : 0;
    const r0 = dataRows[0] || [];
    const r1 = dataRows[1] || [];
    const r2 = dataRows[2] || [];

    const name0 = r0[effectiveNameIdx];
    const name1 = r1[effectiveNameIdx];
    const name2 = r2[effectiveNameIdx];
    if (!name0 || !name1) continue;

    const isStandingsTable = /standing|table|leaderboard/i.test(sectionLabel) || (posIdx >= 0 && ptsIdx >= 0 && lapsIdx < 0);
    const isRaceOrEventWinner = !isStandingsTable && (posIdx >= 0 && /^(?:1|1st)$/i.test(String(r0[posIdx] || '').trim()));

    if (isRaceOrEventWinner) {
      const t0 = teamIdx >= 0 && teamIdx !== effectiveNameIdx ? r0[teamIdx] : '';
      const t1 = teamIdx >= 0 && teamIdx !== effectiveNameIdx ? r1[teamIdx] : '';
      const t2 = teamIdx >= 0 && teamIdx !== effectiveNameIdx ? r2[teamIdx] : '';
      const laps0 = lapsIdx >= 0 ? r0[lapsIdx] : '';
      const time0 = timeIdx >= 0 ? r0[timeIdx] : '';
      const time1 = timeIdx >= 0 ? r1[timeIdx] : '';
      const time2 = timeIdx >= 0 ? r2[timeIdx] : '';

      // Primary clean winner sentence matching mainstream news reports + exact podium/timing sentence
      out.push(
        `${name0} won the ${topic}${name1 ? ` ahead of ${name1}${name2 ? ` and ${name2}` : ''}` : ''}.`
      );
      out.push(
        `${name0}${t0 ? ` (${t0})` : ''} finished 1st in the ${topic}${laps0 ? ` over ${laps0} laps` : ''}${time0 ? ` in ${time0}` : ''}, followed by ${name1}${t1 ? ` (${t1})` : ''}${time1 ? ` (${time1})` : ''}${name2 ? ` and ${name2}${t2 ? ` (${t2})` : ''}${time2 ? ` (${time2})` : ''}` : ''}.`
      );
    } else if (isStandingsTable || ptsIdx >= 0) {
      const t0 = teamIdx >= 0 && teamIdx !== effectiveNameIdx ? r0[teamIdx] : '';
      const p0 = ptsIdx >= 0 ? r0[ptsIdx] : '';
      const p1 = ptsIdx >= 0 ? r1[ptsIdx] : '';
      const ctxLabel = sectionLabel || `${topic} standings`;
      out.push(
        `In ${topic} ${ctxLabel}, ${name0}${t0 ? ` (${t0})` : ''} leads${p0 ? ` with ${p0} points` : ''}${name1 ? ` ahead of ${name1}${p1 ? ` (${p1} points)` : ''}` : ''}.`
      );
    } else if (out.length === 0 && tableIdx <= 2 && headers.length >= 2) {
      const h1 = headers[1] || 'value';
      const isGranularStatCol = /^(?:o|overs|m|maidens|r|runs|w|wickets|econ|sr|strike\s*rate|4s|6s|bf|minutes|shots)$/i.test(h1.trim());
      if (!isGranularStatCol && r0[0].length <= 45 && (!r1[0] || r1[0].length <= 45)) {
        out.push(`In ${topic}, ${r0[0]} recorded ${h1} ${r0[1]}${r1[0] ? ` while ${r1[0]} recorded ${r1[1]}` : ''}.`);
      }
    }
  }
  return out;
}

/**
 * Detects image/photo captions structurally and linguistically without relying on length cutoffs,
 * while preserving genuine reporting paragraphs that mention photographs.
 */
function isPhotoCaptionParagraph(text = '', hadTrailingCreditTag = false) {
  const s = String(text || '').trim();
  const low = s.toLowerCase();
  if (!s) return true;

  // Standalone photo credit label (e.g. "File | Photo Credit: PTI" or "Photo courtesy: AP")
  if (/^(?:file\s*\|\s*)?(?:photo|image|picture)\s*(?:credit|courtesy|by)\s*:/i.test(s)) {
    return true;
  }

  // Paragraph explicitly carries a trailing Photo/Image/Picture Credit metadata tag (wire caption pattern)
  if (hadTrailingCreditTag) {
    const bodyWithoutCredit = s
      .replace(/\s*(?:file\s*\|\s*)?(?:photo|image|picture)\s*(?:credit|courtesy|by)\s*:\s*[a-z0-9.\s&/-]{2,60}$/i, '')
      .trim();
    const sentenceCount = bodyWithoutCredit.split(/[.!?]\s+[A-Z0-9“"]/).length;
    // Wire captions with credit tags are 1 descriptive scene sentence (not multi-sentence news reporting)
    if (sentenceCount <= 1) return true;
  }

  // Explicit visual/file-photo descriptors without attribution to reporting facts
  if (/^(?:in this )?(?:undated )?(?:file )?(?:photo|photograph|picture|image)\b[^.]{0,160}\b(?:taken|shows|depicts|courtesy|credit)\b/i.test(low)) {
    return true;
  }

  return false;
}

/**
 * Identifies non-editorial chrome, subscription prompts, comment rules, photo credits, and ad/widget text across templates
 */
function isNonEditorialBoilerplateParagraph(text = '') {
  const low = String(text || '').toLowerCase().trim();
  if (!low) return true;

  // Subscription / login / account prompts
  if (
    /^(?:click\s+["']?summari[sz]e|subscribe\s+(?:now|today|to\s+read)|already\s+a\s+subscriber|you\s+don[’']?t\s+have\s+any\s+active\s+subscription|subscribed\s+with\s+another\s+email|account\s+subscription\s+benefits|additional\s+subscription\s+benefits|need\s+help\s+with\s+your\s+subscription|unlock\s+(?:this|these|unlimited)\s+(?:with|article|stories)|sign\s+in\s+to\s+continue)/i.test(low)
  ) {
    return true;
  }

  // Commenting-platform / moderation / community guidelines boilerplate
  if (
    /\b(?:comments?\s+have\s+to\s+be\s+in\s+english|abide\s+by\s+our\s+community\s+guidelines|migrated\s+to\s+a\s+new\s+commenting\s+platform|register\s+and\s+login\s+to\s+post\s+comments|please\s+log\s*in\s+to\s+comment|vuukle|disqus)\b/i.test(low)
  ) {
    return true;
  }

  // Newsletter / podcast CTA prompts & site footer sitemap/copyright dumps
  if (
    /\b(?:stay\s+up\s+to\s+date\s+with\s+our|sent\s+every\s+weekday\s+morning|sign\s+up\s+for\s+(?:our|the)\s+newsletter|subscribe\s+to\s+our\s+newsletter|share\s+via\s+copy\s+link|print\s+ad\s+rates|rss\s+feeds|code\s+of\s+ethics)\b/i.test(low) ||
    (/©\s*\d{4}/.test(low) && /\b(?:privacy\s+policy|terms\s+of\s+use|about\s+us|all\s+rights\s+reserved|sitemap)\b/i.test(low))
  ) {
    return true;
  }

  // Legal / copyright / read-more / promo bars
  if (
    /^(?:read\s+more|advertisement|sponsored\s+content|all\s+rights\s+reserved|copyright\s+©|terms\s*(?:&|and)\s*conditions|privacy\s+policy|also\s+read\s*:|related\s+stories?\s*:)/i.test(low)
  ) {
    return true;
  }
  if (/^\s*(?:terms\s*(?:&|and)\s*conditions\s*\|\s*|institutional\s+subscriber)/i.test(low)) {
    return true;
  }

  // Author promo / follow boilerplate
  if (/\bloves to keep an eye on\b|\bwhen not working around\b|\bfollow (?:him|her|us) on\b/i.test(low)) {
    return true;
  }

  // Pure dateline, timestamp, or photo-credit caption with no multi-clause prose
  if (
    /^(?:updated|published|posted|modified)(?:\s+on)?\s*[-–:|]\s*(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|\d)/i.test(low) &&
    (low.length < 120 || /\b(?:terms\s+of\s+use|privacy\s+policy|copy\s+link)\b/i.test(low))
  ) {
    return true;
  }
  if (/\b(?:credit|photo|image|courtesy)\s*:\s*[a-z]/i.test(low) && !/[.!?]\s+[a-z]{3,}/.test(low) && low.length < 140) {
    return true;
  }

  return false;
}

/**
 * Extracts a balanced HTML element block starting from the first match of openTagRegex
 */
function extractBalancedElement(html, openTagRegex, startFrom = 0) {
  const flags = openTagRegex.flags.includes('g') ? openTagRegex.flags : `${openTagRegex.flags}g`;
  const scanOpen = new RegExp(openTagRegex.source, flags);
  scanOpen.lastIndex = startFrom;
  const m = scanOpen.exec(html);
  if (!m) return null;

  const tagMatch = m[0].match(/^<([a-z0-9]+)/i);
  if (!tagMatch) return null;
  const tagName = tagMatch[1].toLowerCase();

  let depth = 1;
  const tagScan = new RegExp(`<(/?)${tagName}\\b[^>]*>`, 'gi');
  tagScan.lastIndex = m.index + m[0].length;

  let tm;
  while ((tm = tagScan.exec(html)) !== null) {
    if (tm[1] === '/') depth--;
    else if (!tm[0].endsWith('/>')) depth++;
    if (depth === 0) {
      return {
        html: html.slice(m.index, tm.index + tm[0].length),
        start: m.index,
        end: tm.index + tm[0].length
      };
    }
  }
  return { html: html.slice(m.index), start: m.index, end: html.length };
}

/**
 * Removes balanced blocks matching excluded wrapper patterns (navigation, sidebars, share, donate, related)
 */
function stripExcludedBlocks(fragmentHtml) {
  let out = fragmentHtml
    .replace(/<header\b[\s\S]*?<\/header>/gi, ' ')
    .replace(/<nav\b[\s\S]*?<\/nav>/gi, ' ')
    .replace(/<aside\b[\s\S]*?<\/aside>/gi, ' ')
    .replace(/<footer\b[\s\S]*?<\/footer>/gi, ' ')
    .replace(/<figure\b[\s\S]*?<\/figure>/gi, ' ')
    .replace(/<figcaption\b[\s\S]*?<\/figcaption>/gi, ' ');

  const excludeAttrRegex =
    /<(div|section|aside)\b[^>]*(?:id|class|aria-label|data-component|itemprop)=["'][^"']*(?:jp-relatedposts|related-articles|related-posts|related_posts|related-story|inline-story|recirc|podcast|bucketwrap|internallink|insettwocolumn|sidebar|donate|support-cta|mission-bar|social-share|share-buttons|sharing|newsletter|subscribe|paywall|subscription|comment-box|comments|commenting|author-box|author-bio|widget|recommended|promo|advertisement|ad-slot|ad-container|taboola|outbrain|photo-credit|img-credit|image-caption|photo-caption|story-pic|article-picture|lead-img|lead-image|img-caption|caption|callout)[^"']*["'][^>]*>/i;

  let safety = 0;
  while (safety++ < 60) {
    const found = extractBalancedElement(out, excludeAttrRegex, 0);
    if (!found) break;
    out = out.slice(0, found.start) + ' ' + out.slice(found.end);
  }
  return out.replace(/<figcaption\b[\s\S]*?<\/figcaption>/gi, ' ');
}

/**
 * Locates the primary article body container across news, CMS, and fact-check templates
 */
function extractArticleBodyHtml(strippedHtml) {
  const containerPatterns = [
    /<(?:div|section)\b[^>]*itemprop=["']articleBody["'][^>]*>/i,
    /<(?:div|section)\b[^>]*class=["'][^"']*\b(?:article-body|story-body|story__content|storyDetails|artContent|articleDetail|ins_storybody|entry-content|post-content|article__content|content-body|single-content)\b[^"']*["'][^>]*>/i,
    /<(?:div|section)\b[^>]*class=["'][^"']*\bsp-cn\b[^"']*["'][^>]*>/i
  ];

  for (const pat of containerPatterns) {
    const block = extractBalancedElement(strippedHtml, pat, 0);
    if (block && block.html.length > 200) {
      return stripExcludedBlocks(block.html);
    }
  }

  // Fallback 1: <main> container
  const mainBlock = extractBalancedElement(strippedHtml, /<main\b[^>]*>/i, 0);
  if (mainBlock && mainBlock.html.length > 300) {
    return stripExcludedBlocks(mainBlock.html);
  }

  // Fallback 2: largest <article> container (avoids small related-post cards)
  let bestArticle = null;
  let searchPos = 0;
  while (searchPos < strippedHtml.length) {
    const block = extractBalancedElement(strippedHtml, /<article\b[^>]*>/i, searchPos);
    if (!block) break;
    if (!bestArticle || block.html.length > bestArticle.html.length) {
      bestArticle = block;
    }
    if (block.end <= searchPos) break;
    searchPos = block.end;
  }
  if (bestArticle && bestArticle.html.length > 300) {
    return stripExcludedBlocks(bestArticle.html);
  }

  // Final fallback: full HTML after stripping non-content blocks
  return stripExcludedBlocks(strippedHtml);
}

function normalizeUrlForDedupe(rawUrl) {
  try {
    const u = new URL(rawUrl);
    u.hash = '';
    for (const k of Array.from(u.searchParams.keys())) {
      if (/^(?:utm_|fbclid|gclid|ref_src|ig_rid)/i.test(k)) {
        u.searchParams.delete(k);
      }
    }
    u.hostname = u.hostname.toLowerCase();
    return u.toString().replace(/\/$/, '');
  } catch {
    return rawUrl.trim();
  }
}

function isNonEvidenceUtilityLink(href, linkDomain, anchorText, originDomain) {
  // Exclude same-domain / subdomain internal links
  if (
    linkDomain === originDomain ||
    linkDomain.endsWith(`.${originDomain}`) ||
    originDomain.endsWith(`.${linkDomain}`)
  ) {
    return true;
  }

  // Exclude social sharing intents, donation portals, and app store promos
  if (/^(?:wa\.me|api\.whatsapp\.com)$/i.test(linkDomain)) return true;
  if (/(?:twitter\.com|x\.com)\/intent\/|facebook\.com\/sharer|linkedin\.com\/share|t\.me\/share|reddit\.com\/submit|pinterest\.com\/pin/i.test(href)) {
    return true;
  }
  if (/^(?:contribute|donate)\./i.test(linkDomain) || /\/(?:donate|support-us|membership)\b/i.test(href)) {
    return true;
  }
  if (/^(?:play\.google\.com|apps\.apple\.com|itunes\.apple\.com)$/i.test(linkDomain)) {
    return true;
  }

  // Exclude generic publisher CTA anchor text
  const cleanText = anchorText.toLowerCase().trim();
  if (/^(?:donate|support (?:us|our work)|follow us|subscribe|share on )/i.test(cleanText)) {
    return true;
  }

  // Exclude bare root social channel/profile links (e.g. youtube.com/@AltNews, instagram.com/altnews.in/)
  // while preserving actual posts/reels/tweets/videos (/watch, /reel/, /p/, /status/)
  try {
    const path = new URL(href).pathname;
    if (/youtube\.com$/i.test(linkDomain) && /^\/(?:@|c\/|channel\/|user\/)/i.test(path)) {
      return true;
    }
    if (/instagram\.com$/i.test(linkDomain) && !/^\/(?:p|reel|tv|stories)\//i.test(path)) {
      return true;
    }
  } catch {
    return true;
  }

  return false;
}

/**
 * Extracts deduplicated outbound evidence/source links inside the article body
 */
function extractBodyOutboundLinks(bodyHtml, originDomain) {
  const outboundLinks = [];
  const seenKeys = new Set();
  const linkRegex = /<a\b[^>]*href=["'](https?:\/\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;

  let lMatch;
  while ((lMatch = linkRegex.exec(bodyHtml)) !== null && outboundLinks.length < 60) {
    const cleanHref = decodeHtml(lMatch[1]).replace(/\s+/g, '');
    const anchorText = decodeHtml(lMatch[2].replace(/<[^>]+>/g, ' '));
    try {
      const linkDomain = new URL(cleanHref).hostname.replace(/^www\./, '').toLowerCase();
      if (!linkDomain) continue;
      if (isNonEvidenceUtilityLink(cleanHref, linkDomain, anchorText, originDomain)) continue;

      const dedupeKey = normalizeUrlForDedupe(cleanHref);
      if (seenKeys.has(dedupeKey)) continue;
      seenKeys.add(dedupeKey);

      outboundLinks.push({
        url: cleanHref,
        domain: linkDomain,
        text: (anchorText || linkDomain).slice(0, 140)
      });
    } catch {
      // ignore invalid URL
    }
  }

  return outboundLinks;
}
