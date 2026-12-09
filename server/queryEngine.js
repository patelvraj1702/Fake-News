/**
 * Intelligent Query Formulation Engine
 * Generates multiple distinct search queries for each factual claim:
 * 1. Entity & Topic Query (Named entities, places, institutions, dates, quantities)
 * 2. Core Assertion Query (Shortened key phrase)
 * 3. News & Official Corroboration Query (Disambiguated terms + official context)
 */

import { detectLanguage, buildSearchQueryForGujarati } from './claimExtractor.js';

// Common stop words and non-entity sentence starters to strip when creating search queries
const STOP_WORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'is', 'are', 'was', 'were', 'be', 'been',
  'to', 'of', 'in', 'that', 'have', 'had', 'has', 'for', 'on', 'with', 'at', 'by',
  'from', 'this', 'these', 'those', 'it', 'its', 'as', 'into', 'which', 'about',
  'after', 'before', 'against', 'between', 'under', 'over', 'within', 'through', 'across', 'toward', 'towards', 'without', 'among', 'amid', 'despite', 'following', 'regarding',
  'according', 'reported', 'said', 'says', 'states', 'stating', 'claim', 'claims', 'cited', 'noted', 'plans', 'hint', 'hints',
  'he', 'she', 'they', 'we', 'you', 'his', 'her', 'their', 'our', 'your', 'them',
  'will', 'would', 'could', 'might', 'should', 'may', 'can', 'must', 'shall',
  'just', 'also', 'even', 'still', 'only', 'more', 'most', 'some', 'such', 'than',
  'then', 'very', 'there', 'here', 'while', 'when', 'where', 'however', 'meanwhile',
  'although', 'though', 'already', 'recently', 'currently', 'least', 'almost', 'nearly',
  'days', 'hours', 'minutes', 'weeks', 'months', 'years', 'ahead', 'later', 'soon',
  'big', 'good', 'huge', 'things', 'thing', 'much', 'many', 'either', 'neither',
  'exclusive', 'breaking', 'updates', 'talking', 'speaking', 'telling', 'added', 'noted'
]);

const CALENDAR_STARTERS = new Set([
  'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday',
  'january', 'february', 'march', 'april', 'may', 'june',
  'july', 'august', 'september', 'october', 'november', 'december',
  'today', 'yesterday', 'tomorrow', 'live'
]);

/**
 * Extracts salient tokens: named entities (including acronyms & CamelCase brands), numbers, dates, locations
 */
export function extractSalientTokens(text) {
  const cleanSource = String(text || '')
    .replace(/['’]s\b/gi, '')
    .replace(/['’]/g, ' ');

  // Capture years, percentages, large quantities, and currency/metrics
  const numbersAndQuantities =
    cleanSource.match(/\b(?:\d{4}|\d+(?:\.\d+)?%?|\d+\s*(?:crore|lakh|million|billion|deaths|cases|seats|points|moves|runs))\b/gi) || [];

  // Capture Capitalized entity phrases, acronyms (UAE, RSF, RJD, US), and CamelCase brands (SpaceX, YouTube, OpenAI)
  const capitalizedEntities = [];
  const words = cleanSource.split(/\s+/);
  let currentEntity = [];

  for (let i = 0; i < words.length; i++) {
    const rawWord = words[i].replace(/^[^\w-]+|[^\w-]+$/g, '');
    const low = rawWord.toLowerCase();
    const isProperOrBrand =
      Boolean(rawWord) &&
      !STOP_WORDS.has(low) &&
      !CALENDAR_STARTERS.has(low) &&
      (
        /^[A-Z][a-zA-Z0-9-]{1,}$/.test(rawWord) ||
        /^[a-z]{1,2}[A-Z][A-Za-z0-9-]+$/.test(rawWord) ||
        /^(?:al|el|bin|abu|ibn)-[A-Z][a-z]+$/i.test(rawWord)
      );

    if (isProperOrBrand) {
      currentEntity.push(rawWord);
    } else {
      if (currentEntity.length > 0) {
        capitalizedEntities.push(currentEntity.join(' '));
        currentEntity = [];
      }
    }
  }
  if (currentEntity.length > 0) {
    capitalizedEntities.push(currentEntity.join(' '));
  }

  // Filter significant nouns/verbs (length > 3) plus uppercase acronyms (>= 2 chars)
  const contentWords = words
    .map(w => w.replace(/[^\w\u0A80-\u0AFF-]/g, ''))
    .filter(w => {
      const low = w.toLowerCase();
      if (!w || STOP_WORDS.has(low) || CALENDAR_STARTERS.has(low)) return false;
      if (/^[A-Z]{2,8}$/.test(w)) return true;
      return w.length > 3;
    });

  return {
    numbersAndQuantities,
    capitalizedEntities,
    contentWords
  };
}

function dedupeOrderedTerms(terms = []) {
  const out = [];
  const seen = new Set();
  for (const raw of terms) {
    for (const part of String(raw || '').split(/\s+/)) {
      const clean = part.trim();
      const key = clean.toLowerCase();
      if (!clean || clean.length < 2 || seen.has(key) || STOP_WORDS.has(key)) continue;
      seen.add(key);
      out.push(clean);
    }
  }
  return out;
}

/**
 * Generates three meaningfully distinct search queries for a claim, using headline anchors when a body claim starts with a pronoun or has sparse entities
 */
export function generateSearchQueries(claimText, language = 'en', articleMeta = {}) {
  const isGujarati = language === 'gu' || detectLanguage(claimText) === 'gu';
  const queries = [];

  if (isGujarati) {
    // 1. Native Gujarati keyword search
    const cleanGu = claimText
      .replace(/[^\u0A80-\u0AFF\s0-9]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const guWords = cleanGu.split(' ').filter(w => w.length > 2).slice(0, 7);
    queries.push({
      type: 'vernacular_core',
      query: guWords.join(' '),
      language: 'gu',
      purpose: 'Vernacular regional news search across Gujarati media (Divya Bhaskar, Gujarat Samachar, Sandesh)'
    });

    // 2. Cross-lingual translated search (English expansion)
    const englishTranslated = buildSearchQueryForGujarati(claimText);
    queries.push({
      type: 'cross_lingual_entity',
      query: englishTranslated,
      language: 'en',
      purpose: 'Cross-language query matching national English news & central government portals'
    });

    // 3. Official & Fact-check verification query
    queries.push({
      type: 'official_verification',
      query: `${englishTranslated} PIB fact check India`,
      language: 'en',
      purpose: 'Government archive and official agency verification'
    });

    return queries;
  }

  // English processing: extract clean salient tokens from claim AND optional article headline anchor
  const { numbersAndQuantities, capitalizedEntities, contentWords } = extractSalientTokens(claimText);
  const headlineSalient = articleMeta?.title ? extractSalientTokens(articleMeta.title) : { capitalizedEntities: [], contentWords: [] };

  const startsWithPronoun = /^(?:he|she|it|they|we|this|that|these|those|the\s+(?:move|filing|statement|company|official))\b/i.test(claimText.trim());
  const headlineAnchors = dedupeOrderedTerms([
    ...(headlineSalient.capitalizedEntities || []).slice(0, 3),
    ...(headlineSalient.contentWords || []).slice(0, 3)
  ]).slice(0, 3);

  // Query 1: Crisp Entity & Core Action Query (max 5 high-signal terms to avoid over-constraining RSS index)
  const q1Seeds = [
    ...(startsWithPronoun || capitalizedEntities.length < 2 ? headlineAnchors.slice(0, 2) : []),
    ...capitalizedEntities.slice(0, 3),
    ...numbersAndQuantities.slice(0, 2),
    ...contentWords
  ];
  const q1 = dedupeOrderedTerms(q1Seeds).slice(0, 5).join(' ');
  queries.push({
    type: 'entity_and_metrics',
    query: q1.slice(0, 90).trim(),
    language: 'en',
    purpose: 'Entity & metric cross-match targeting specific events, locations, and numbers'
  });

  // Query 2: Core Proposition / Headline-anchored Query
  const cleanSentence = claimText
    .replace(/^(according to reports|sources say|officials stated that|as per reports|it is reported that),?\s*/i, '')
    .replace(/['’]s\b/gi, '')
    .replace(/[^\w\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const q2Seeds = [
    ...(startsWithPronoun ? headlineAnchors.slice(0, 2) : []),
    ...cleanSentence.split(' ').filter(w => {
      const low = w.toLowerCase();
      return !STOP_WORDS.has(low) && !CALENDAR_STARTERS.has(low) && (w.length > 2 || /^[A-Z0-9]{2,}$/.test(w));
    })
  ];
  const q2 = dedupeOrderedTerms(q2Seeds).slice(0, 5).join(' ');
  queries.push({
    type: 'core_proposition',
    query: q2.slice(0, 85).trim(),
    language: 'en',
    purpose: 'Core factual proposition query against mainstream news headlines and lead snippets'
  });

  // Query 3: Broad Context & Lead-Snippet Query (non-duplicate distinctive nouns + headline anchor)
  const q3Seeds = [
    ...capitalizedEntities.slice(0, 2),
    ...headlineAnchors.slice(0, 2),
    ...contentWords.slice(0, 4)
  ];
  const q3Terms = dedupeOrderedTerms(q3Seeds);
  // Ensure Query 3 explores slightly different terms from Query 1 when possible
  const q3 = (q3Terms.length > 4 ? [...q3Terms.slice(0, 2), ...q3Terms.slice(3, 5)] : q3Terms).slice(0, 4).join(' ');
  queries.push({
    type: 'corroboration_archive',
    query: q3.slice(0, 85).trim(),
    language: 'en',
    purpose: 'Broad contextual retrieval targeting mainstream reports and official records'
  });

  return queries;
}
