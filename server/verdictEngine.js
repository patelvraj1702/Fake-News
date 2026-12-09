/**
 * Verdict Engine v3.0 — Attribution vs Substance Split, Claim-Type Scoring,
 * Visible Publisher Deductions, and Transparent 40/30/20/10 Score Breakdown.
 */

import { identifyPublisher, isSatireDomain, isFactCheckerDomain } from './sourceRegistry.js';

export const REPORT_VERSION = 17;

const SENSATIONAL_PATTERNS = [
  { pattern: /\b(shocking|bombshell|unbelievable|mind-blowing)\b/i, category: 'Sensationalism', weight: 15, tip: 'Emotionally charged superlative intended to trigger clicks.' },
  { pattern: /\b(you won't believe|what happens next will|will blow your mind)\b/i, category: 'Curiosity Gap', weight: 20, tip: 'Formulaic clickbait headline withholding context.' },
  { pattern: /\b(miracle cure|doctors hate (?:him|her|this)|secret government)\b/i, category: 'Conspiracy / Unsubstantiated', weight: 25, tip: 'Common pseudoscience or conspiratorial trope.' },
  { pattern: /\b(destroys?|slams?|blasts?|eviscerates?)\b/i, category: 'Dramatic Framing', weight: 10, tip: 'Heightened alarm or conflict framing.' },
  { pattern: /\b(doomsday)\b/i, category: 'Alarmist Tone', weight: 6, tip: 'Dramatic disaster framing in narrative.' },
  { pattern: /(!{2,}|\?{2,})/g, category: 'Excessive Punctuation', weight: 10, tip: 'Multiple exclamation or question marks.' },
  { pattern: /\b[A-Z]{5,}\b/g, category: 'All-Caps Emphasis', weight: 8, tip: 'Capitalized emphasis creating false urgency.' }
];

const FACT_CHECK_CONTENT_SIGNALS = [
  { key: 'fact check headline/body', regex: /\bfact[\s-]?check\b/i },
  { key: 'falsely viral / shared', regex: /\bfalsely\s+(?:viral|shared|claimed|circulating)\b/i },
  { key: 'debunked', regex: /\bdebunk(?:ed|ing)?\b/i },
  { key: 'false and misleading', regex: /\b(?:false and misleading|factually incorrect|false claim|(?:claim|rumor|rumour|post|video|statement)\s+(?:is\s+)?(?:false|fake|misleading|untrue))\b/i },
  { key: 'reverse image search', regex: /\breverse image search\b/i },
  { key: 'scripted / altered media', regex: /\b(?:viral video is scripted|scripted video|digitally altered|morphed)\b/i },
  { key: 'viral claim check', regex: /\b(?:viral claim|to determine the authenticity|fact-checking initiative)\b/i }
];

export function detectArticleNature(articleMeta = {}) {
  const domain = (articleMeta.domain || '').toLowerCase();
  const url = (articleMeta.url || '').toLowerCase();
  const title = (articleMeta.title || '').toLowerCase();
  const fullBody = (articleMeta.bodyText || '');
  const body = fullBody.slice(0, 9000).toLowerCase();
  const section = (articleMeta.articleSection || '').toLowerCase();

  const satireDetected =
    isSatireDomain(domain) ||
    /\b(satire|parody|satirical news)\b/i.test(`${url} ${section} ${title}`) ||
    /this is a satirical|satire publication/i.test(body.slice(0, 1500));

  const isOpinionPiece =
    !satireDetected &&
    (/\/(?:opinion|op-ed|editorial|columns|commentary|perspectives?)\b/i.test(url) ||
      /\b(?:opinion|editorial|commentary|op-ed)\b/i.test(section) ||
      /^(?:opinion|editorial|commentary|column)\s*:/i.test(title));

  // Verify BOTH domain AND actual fact-check content signals (do not rely on domain alone)
  const knownFactCheckerDomain = isFactCheckerDomain(domain, url);
  const urlSlugText = url.replace(/[^a-z0-9]+/g, ' ');
  const combinedCheckText = `${title}\n${urlSlugText}\n${body}`;
  const factCheckSignalsFound = FACT_CHECK_CONTENT_SIGNALS
    .filter(sig => sig.regex.test(combinedCheckText))
    .map(sig => sig.key);

  const hasStrongDebunkCue = /\b(?:fact[\s-]?check|falsely\s+(?:viral|shared)|debunk(?:ed|ing)?|reverse image search|false and misleading)\b/i.test(combinedCheckText);
  const isFactCheckArticle =
    !satireDetected &&
    !isOpinionPiece &&
    ((knownFactCheckerDomain && factCheckSignalsFound.length >= 1) ||
      (factCheckSignalsFound.length >= 2 && hasStrongDebunkCue));

  let articleType = 'NEWS';
  if (satireDetected) articleType = 'SATIRE';
  else if (isOpinionPiece) articleType = 'OPINION';
  else if (isFactCheckArticle) articleType = 'FACT_CHECK';

  return {
    satireDetected,
    isOpinionPiece,
    isFactCheckArticle,
    knownFactCheckerDomain,
    factCheckSignalsFound,
    articleType
  };
}

/**
 * Extracts the original viral claim being debunked, the fact-checker's conclusion,
 * supporting verification evidence, and an evidence-based quality score (not auto-100).
 */
export function extractFactCheckDetails(articleMeta = {}, publisherInfo = {}) {
  const title = String(articleMeta.title || '').trim();
  const body = String(articleMeta.bodyText || '').trim();
  const sentences = body
    .replace(/([.!?।])\s+(?=[A-Z“"'\u0A80-\u0AFF])/g, '$1|SPLIT|')
    .split('|SPLIT|')
    .map(s => s.replace(/\s+/g, ' ').trim())
    .filter(s => s.length > 20);

  const boilerplate = /\b(?:runs on reader support|commitment to accuracy|all rights reserved|pravda media|licensed under cc|intern at|a post shared by)\b/i;

  // 1. Identify Original Viral Claim Being Debunked
  let originalClaim = null;
  for (const s of sentences) {
    if (boilerplate.test(s)) continue;
    const m1 = s.match(/(?:shared|circulating|viral)\s+(?:with\s+)?(?:a|the)\s+claim\s+that\s+(.+)/i);
    if (m1 && m1[1]) {
      originalClaim = m1[1].trim();
      break;
    }
    const m2 = s.match(/^(?:the\s+)?claim\s+that\s+(.+?)\s+(?:is\s+false|is\s+misleading|is\s+fake|is\s+untrue)/i);
    if (m2 && m2[1]) {
      originalClaim = m2[1].trim();
      break;
    }
  }
  if (!originalClaim) {
    const hMatch = title.match(/falsely\s+(?:viral|shared|claimed|circulating)\s+(?:as|that)\s+(.+)/i);
    if (hMatch && hMatch[1]) {
      originalClaim = `Viral claim presenting video/story as: ${hMatch[1].trim()}`;
    } else {
      const claimSent = sentences.find(s => !boilerplate.test(s) && /\b(viral|claim|allegedly)\b/i.test(s));
      originalClaim = claimSent || title;
    }
  }

  // 2. Extract Fact-Checker's Actual Conclusion & Rating
  const conclusionSentences = [];
  for (const s of sentences) {
    if (boilerplate.test(s)) continue;
    if (/^(?:the content is factually incorrect or fabricated\.?)$/i.test(s)) continue;
    if (
      /\b(?:thus,|therefore,|in conclusion,|is false|is misleading|is scripted|false and misleading|factually incorrect|awareness drama)\b/i.test(s)
    ) {
      conclusionSentences.push(s);
    }
  }
  const conclusion =
    conclusionSentences.length > 0
      ? conclusionSentences.slice(-2).join(' ')
      : `Fact-check investigation concludes that the viral claim (${title}) is misleading or unsubstantiated.`;

  let debunkVerdict = 'False / Misleading';
  if (/\bscripted\b|\bstaged\b|\bdrama\b/i.test(`${title} ${conclusion}`)) {
    debunkVerdict = 'False / Scripted';
  } else if (/\bmorphed\b|\bmanipulated\b|\bfabricated\b/i.test(`${title} ${conclusion}`)) {
    debunkVerdict = 'Fabricated / Altered';
  } else if (/\bout of context\b|\bold video\b|\bmisleading\b/i.test(`${title} ${conclusion}`) && !/\bfalse\b/i.test(conclusion)) {
    debunkVerdict = 'Misleading';
  } else if (/\btrue\b|\baccurate\b|\bconfirmed\b/i.test(conclusion) && !/\bnot true\b|\bfalse\b/i.test(conclusion)) {
    debunkVerdict = 'Verified True';
  }

  // Normalized 5-value verdict on the original claim being investigated
  const verdictText = `${title} ${conclusion}`.toLowerCase();
  let originalClaimVerdict = 'Unverified';
  if (/\b(?:partially\s+true|partly\s+true|partly\s+false|half\s+true)\b/i.test(verdictText)) {
    originalClaimVerdict = 'Partially True';
  } else if (
    /\b(?:scripted|staged|fabricated|morphed|digitally altered|hoax|fake|false|factually incorrect|not true|untrue)\b/i.test(
      verdictText
    )
  ) {
    originalClaimVerdict = 'False';
  } else if (/\b(?:misleading|out of context|old video|old photo)\b/i.test(verdictText)) {
    originalClaimVerdict = 'Misleading';
  } else if (/\b(?:true|accurate|confirmed|genuine)\b/i.test(verdictText)) {
    originalClaimVerdict = 'True';
  }

  // 3. Extract Concrete Supporting Evidence & Methodology
  const supportingEvidence = [];
  const methodRegex = /\b(reverse image search|came across|video interview|behind-the-scenes|clarified that|stated that|posted several|archived|metadata|official statement|confirmed to|police confirmed)\b/i;
  for (const s of sentences) {
    if (boilerplate.test(s)) continue;
    if (methodRegex.test(s) && !conclusionSentences.includes(s)) {
      supportingEvidence.push(s);
    }
    if (supportingEvidence.length >= 4) break;
  }

  const distinctMethods = new Set();
  if (/reverse image search/i.test(body)) distinctMethods.add('Reverse image search');
  if (/\b(?:instagram|x user|archive|t\.co|tweet|social media)\b/i.test(body)) {
    distinctMethods.add('Social / archive tracing');
  }
  if (/interview|clarified|stated|behind-the-scenes|official statement|police confirmed/i.test(body)) {
    distinctMethods.add('Primary participant / behind-the-scenes check');
  }

  // Investigation process rigor score (0-90; excludes raw outbound-link count and external corroboration)
  let processRigorScore = 0;
  if (originalClaim && originalClaim !== title) processRigorScore += 20;
  else if (originalClaim) processRigorScore += 12;
  if (conclusionSentences.length > 0) processRigorScore += 20;
  if (supportingEvidence.length >= 3) processRigorScore += 25;
  else if (supportingEvidence.length >= 1) processRigorScore += 15;
  if (distinctMethods.size >= 2) processRigorScore += 25;
  else if (distinctMethods.size === 1) processRigorScore += 15;
  processRigorScore = Math.min(90, Math.max(0, processRigorScore));

  return {
    isFactCheck: true,
    publisherName: publisherInfo.name || articleMeta.domain || 'Fact-Checker',
    publisherCategory: publisherInfo.category || 'Fact-Check Publication',
    originalClaim,
    originalClaimVerdict,
    debunkVerdict,
    conclusion,
    supportingEvidence,
    verificationMethods: Array.from(distinctMethods),
    processRigorScore,
    investigationScore: processRigorScore,
    verificationQualityScore: processRigorScore
  };
}

function stripQuotedText(text = '') {
  return String(text)
    .replace(/"[^"\n]*"/g, ' ')
    .replace(/“[^”\n]*”/g, ' ')
    .replace(/‘[^’\n]{4,}’/g, ' ')
    .replace(/(^|\s)'[^'\n]{4,}'(?=\s|$|[.,;!?])/g, '$1 ');
}

function stripDatelines(text = '') {
  return String(text)
    // Remove standard journalistic wire datelines at line/paragraph start (e.g. "EAST RUTHERFORD, NJ—", "NEW YORK (AP) -", "WASHINGTON:")
    .replace(/(^|\n)\s*[A-Z][A-Z\s.'-]{2,35}(?:,\s*[A-Z.]{2,15})?(?:\s*\([A-Za-z.\s]{2,20}\))?\s*(?:—|\u2014|--|-|:)/g, '$1 ')
    // Also strip standalone uppercase dateline place names directly followed by dash/comma/state
    .replace(/\b(?:EAST RUTHERFORD|NEW YORK|WASHINGTON|LOS ANGELES|SAN FRANCISCO|NEW DELHI|MUMBAI|BENGALURU|LONDON|GENEVA|CHICAGO|BOSTON)\b(?=\s*(?:,\s*[A-Z]{2,}|—|\u2014|--|\([A-Za-z]+\)))/g, ' ');
}

export function analyzeSensationalism(headline = '', bodyText = '') {
  // Ignore words inside quotation marks and standard uppercase journalistic datelines before scanning
  const cleanHeadline = stripDatelines(stripQuotedText(headline));
  const cleanBody = stripDatelines(stripQuotedText((bodyText || '').slice(0, 2000)));
  const unquoted = `${cleanHeadline} ${cleanBody}`.trim();
  const matches = [];
  const seenPhrases = new Set();
  let scorePenalty = 0;

  for (const rule of SENSATIONAL_PATTERNS) {
    const flags = rule.pattern.flags.includes('g') ? rule.pattern.flags : `${rule.pattern.flags}g`;
    const reg = new RegExp(rule.pattern.source, flags);
    let match;
    while ((match = reg.exec(unquoted)) !== null) {
      const phrase = match[0].trim();
      const key = phrase.toLowerCase();
      if (!seenPhrases.has(key)) {
        seenPhrases.add(key);
        matches.push({
          phrase,
          category: rule.category,
          explanation: rule.tip,
          index: match.index
        });
        scorePenalty += rule.weight;
      }
      if (matches.length >= 12) break;
    }
  }

  const clickbaitScore = Math.min(100, Math.max(0, scorePenalty));
  const clickbaitRisk = clickbaitScore <= 30 ? 'Low' : clickbaitScore <= 60 ? 'Medium' : 'High';
  return {
    clickbaitScore,
    clickbaitRisk,
    isSensational: clickbaitScore > 60,
    flaggedPhrases: matches,
    headlineBodyAlignment: headline.length > 0 && bodyText.toLowerCase().includes(headline.split(' ')[0].toLowerCase())
  };
}

/**
 * Publisher Transparency Breakdown (6 on-page + domain integrity sub-points totaling 100)
 */
export function evaluateDomainTransparency(meta = {}) {
  const domain = (meta.domain || '').toLowerCase();
  const isDirectInput = domain === 'direct-input' || !domain;
  const isHttps = meta.isHttps ?? true;
  const rawAuthor = (meta.author || '').trim();
  const isGenericPlaceholder = /^(staff|staff reporter|staff reporter \/ undisclosed|undisclosed|unknown|admin|desk|news desk|editorial)$/i.test(rawAuthor);
  const registryEntry = identifyPublisher(meta.url || `https://${domain}`);
  const inRegistry = Boolean(registryEntry && !String(registryEntry.id || '').startsWith('src_ext_'));
  const isEduOrGov = domain.endsWith('.gov') || domain.endsWith('.gov.in') || domain.endsWith('.edu') || domain.endsWith('.ac.in');
  const isSuspiciousTLD = /\.(xyz|top|buzz|click|fun|gq|cf|ml|tk)$/i.test(domain);

  const hasValidAuthor = Boolean(rawAuthor && !isGenericPlaceholder && rawAuthor.length > 2);
  const publisherNameLow = String(registryEntry?.name || '').toLowerCase();
  const isOrgByline =
    hasValidAuthor &&
    (/\b(?:staff|desk|team|bureau|rediff|editorial)\b/i.test(rawAuthor) ||
      (publisherNameLow && rawAuthor.toLowerCase() === publisherNameLow) ||
      domain.replace(/^www\./, '').split('.')[0] === rawAuthor.toLowerCase().replace(/\s+/g, ''));

  const authorEarned = !hasValidAuthor ? 0 : isOrgByline ? 15 : 25;

  const parsedDateMs =
    meta.publishedDate && !meta.publishedDateMissing ? Date.parse(meta.publishedDate) : Number.NaN;
  const hasValidDate = Boolean(!Number.isNaN(parsedDateMs) && parsedDateMs > Date.parse('1995-01-01'));

  // Do NOT auto-pass About or Corrections merely because of registry membership
  const hasAboutOrContact = isDirectInput ? false : Boolean(meta.hasAboutOrContact);
  const hasCorrectionsPolicy = isDirectInput ? false : Boolean(meta.hasCorrectionsPolicy);

  const domainScore = isDirectInput || isSuspiciousTLD ? 0 : inRegistry || isEduOrGov ? 15 : 8;

  const subPoints = [
    {
      key: 'https',
      label: 'HTTPS Secure Connection',
      verified: isHttps,
      earned: isHttps ? 15 : 0,
      maxPoints: 15,
      deduction: isHttps ? 0 : 15,
      details: isHttps ? 'Encrypted HTTPS active' : 'Unencrypted HTTP (-15 pts)'
    },
    {
      key: 'author',
      label: 'Author Byline Listed',
      verified: hasValidAuthor && !isOrgByline,
      earned: authorEarned,
      maxPoints: 25,
      deduction: 25 - authorEarned,
      details: !hasValidAuthor
        ? 'Author missing or generic placeholder (-25 pts)'
        : isOrgByline
          ? `Organizational byline (${rawAuthor}; -10 pts vs named journalist)`
          : `Named byline: ${rawAuthor}`
    },
    {
      key: 'date',
      label: 'Valid Publication Date',
      verified: hasValidDate,
      earned: hasValidDate ? 15 : 0,
      maxPoints: 15,
      deduction: hasValidDate ? 0 : 15,
      details: hasValidDate
        ? `Published: ${new Date(parsedDateMs).toLocaleDateString()}`
        : 'Publication date missing or invalid (-15 pts)'
    },
    {
      key: 'about',
      label: 'On-Page About / Contact Link',
      verified: hasAboutOrContact,
      earned: hasAboutOrContact ? 15 : 0,
      maxPoints: 15,
      deduction: hasAboutOrContact ? 0 : 15,
      details: hasAboutOrContact
        ? 'About / Contact link detected on page'
        : 'No About / Contact link detected on page (-15 pts)'
    },
    {
      key: 'corrections',
      label: 'On-Page Corrections / Editorial Policy',
      verified: hasCorrectionsPolicy,
      earned: hasCorrectionsPolicy ? 15 : 0,
      maxPoints: 15,
      deduction: hasCorrectionsPolicy ? 0 : 15,
      details: hasCorrectionsPolicy
        ? 'Corrections / editorial policy detected on page'
        : 'No corrections policy link detected on page (-15 pts)'
    },
    {
      key: 'domainRegistry',
      label: 'Domain Integrity & Publisher Registry',
      verified: !isDirectInput && !isSuspiciousTLD && (inRegistry || isEduOrGov),
      earned: domainScore,
      maxPoints: 15,
      deduction: 15 - domainScore,
      details: isSuspiciousTLD
        ? 'High-risk / disposable TLD (-15 pts)'
        : isDirectInput
          ? 'Direct pasted text without domain (-15 pts)'
          : inRegistry || isEduOrGov
            ? `Verified domain in Proof Desk Registry (${registryEntry.reliabilityTier})`
            : 'Clean standard domain not in publisher registry (-7 pts)'
    }
  ];

  const rawScore = subPoints.reduce((sum, p) => sum + p.earned, 0);
  const score = Math.min(100, Math.max(0, rawScore));
  const totalDeducted = subPoints.reduce((sum, p) => sum + p.deduction, 0);

  return {
    score,
    totalDeducted,
    missingAuthor: !hasValidAuthor,
    subPoints,
    indicators: subPoints.map(p => ({
      label: p.label,
      verified: p.verified,
      details: p.details,
      earned: p.earned,
      maxPoints: p.maxPoints,
      deduction: p.deduction
    }))
  };
}

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, Math.round(val)));
}

/**
 * Computes Claim Verdict splitting Attribution vs Substance and handling Fact/Quote/Prediction/Opinion
 */
export function computeClaimVerdict(claim, evidenceData, primarySourceCheck = { status: 'NOT_FOUND' }, factChecks = { matches: [] }, options = {}) {
  const { coverage = {}, supportingSources = [], contradictingSources = [], discussingSources = [], temporalComponents = null, providerErrors = [] } = evidenceData;
  const totalFound = coverage.totalSourcesFound || 0;
  const independentCount = coverage.independentSourcesCount || 0;
  const supportingIndependentCount = coverage.supportingIndependentSourcesCount ?? 0;
  const discussingIndependentCount = coverage.discussingIndependentSourcesCount ?? 0;
  const contradictingIndependentCount = coverage.contradictingIndependentSourcesCount ?? 0;
  const avgDetailMatch = coverage.avgDetailMatch || 0;
  const avgWeight = coverage.avgSourceWeight || 1.0;
  const claimType = claim.claimType || 'Fact';
  const hasAttribution = Boolean(claim.hasAttribution || claimType === 'Quote');

  const citations = (coverage.sources || []).slice(0, 6).map(s => ({
    name: s.sourceName,
    domain: s.publisherDomain,
    outletTier: s.outletTier || 'regional',
    title: s.articleTitle,
    url: s.url,
    snippet: s.snippet,
    publishedAt: s.publishedAt,
    stance: s.stance,
    detailMatchScore: s.detailMatchScore,
    relevance: s.relevanceExplanation
  }));

  // Network / Retrieval failure
  if (totalFound === 0 && providerErrors.length > 1) {
    return {
      status: 'SEARCH FAILED',
      label: 'Search Failed',
      claimType,
      isScoredTrueFalse: false,
      confidence: null,
      confidenceState: 'TECHNICAL_ERROR',
      attribution: null,
      substance: null,
      verdictReason: `Search timed out (${providerErrors[0]}). Could not inspect outside sources.`,
      advisory: 'Technical interruption — this does not indicate whether the claim is true or false.',
      coverageSummary: coverage,
      scoringBreakdown: { directness: 0, independenceSources: 0, detailMatch: 0, formula: 'Search timed out' },
      citations: []
    };
  }

  const supCount = supportingSources.length;
  const conCount = contradictingSources.length;
  const disCount = discussingSources.length;
  const supportingAvgDetailMatch =
    supCount > 0
      ? Math.round(supportingSources.reduce((sum, s) => sum + (s.detailMatchScore || 0), 0) / supCount)
      : avgDetailMatch;
  const supportingTopOutlets = supportingSources
    .slice(0, 3)
    .map(s => s.sourceName)
    .filter(Boolean)
    .join(', ');
  const topOutlets = (coverage.sources || [])
    .slice(0, 3)
    .map(s => s.sourceName)
    .filter(Boolean)
    .join(', ');

  // Fact-check article verification findings: never falsely mark CONTRADICTED due to debunk keywords
  if (claim.isFactCheckFinding) {
    if (supCount >= 1) {
      return {
        status: 'SUPPORTED',
        label: 'Verified Finding',
        claimType,
        isScoredTrueFalse: true,
        confidence: clamp(60 + supCount * 8 + avgDetailMatch * 0.2, 60, 92),
        confidenceState: 'CALCULATED',
        attribution: null,
        substance: null,
        verdictReason: `Fact-check verification finding supported by external coverage (${topOutlets || `${supCount} source`}).`,
        advisory: coverage.independenceWarning || null,
        coverageSummary: { ...coverage, totalSourcesFound: totalFound, independentSourcesCount: independentCount },
        scoringBreakdown: {
          directness: avgDetailMatch,
          independenceSources: independentCount,
          avgSourceWeight: avgWeight,
          formula: `Verification finding corroborated (${avgDetailMatch}% detail overlap).`
        },
        citations
      };
    }
    return {
      status: 'UNVERIFIED',
      label: 'Verification Step',
      claimType,
      isScoredTrueFalse: false,
      confidence: null,
      confidenceState: 'FACT_CHECK_FINDING',
      attribution: null,
      substance: null,
      verdictReason: `Part of the fact-checker's primary investigation (reverse image search / social interview / behind-the-scenes check)${totalFound > 0 ? `; ${totalFound} related article(s) found` : ''}.`,
      advisory: null,
      coverageSummary: { ...coverage, totalSourcesFound: totalFound, independentSourcesCount: independentCount },
      scoringBreakdown: {
        directness: avgDetailMatch,
        independenceSources: independentCount,
        avgSourceWeight: avgWeight,
        formula: 'Primary investigation step cited by fact-checker.'
      },
      citations
    };
  }

  // 1. Attribution Check (for Quotes, Warnings, Reported Predictions)
  let attribution = null;
  let attributionConfidence = null;
  if (hasAttribution) {
    const relevantSupCount = supportingSources.filter(s => (s.detailMatchScore || 0) >= 25).length;
    if (conCount > 0 && relevantSupCount === 0) {
      attribution = {
        status: 'DISPUTED',
        label: 'Disputed',
        reason: `Sources conflict on whether ${claim.speaker || 'the speaker'} made this statement.`
      };
      attributionConfidence = clamp(25 + avgDetailMatch * 0.2, 20, 40);
    } else if (supportingIndependentCount >= 2 && relevantSupCount >= 2 && avgDetailMatch >= 25) {
      attributionConfidence = clamp(52 + supportingIndependentCount * 5 + (avgWeight - 1) * 10 + avgDetailMatch * 0.22 + (primarySourceCheck.status === 'FOUND' ? 7 : 0), 56, 96);
      attribution = {
        status: 'CONFIRMED',
        label: 'Confirmed',
        confidence: attributionConfidence,
        reason: `${supportingIndependentCount} supporting independent publisher${supportingIndependentCount > 1 ? 's' : ''} (${supportingTopOutlets || topOutlets || 'multiple outlets'}) report that ${claim.speaker || 'the source'} made this statement. This confirms attribution only, not the objective truth of the claim.`
      };
    } else if (relevantSupCount === 1 || (disCount >= 1 && avgDetailMatch >= 25)) {
      attributionConfidence = clamp(38 + avgDetailMatch * 0.35 + independentCount * 3, 38, 68);
      attribution = {
        status: 'PARTIALLY_CONFIRMED',
        label: 'Partially Confirmed',
        confidence: attributionConfidence,
        reason: `Limited news coverage (${totalFound} source${totalFound === 1 ? '' : 's'}, ${avgDetailMatch}% overlap) discusses this quote; original primary source ${primarySourceCheck.status === 'FOUND' ? 'found' : 'not linked'}.`
      };
    } else {
      attributionConfidence = clamp(15 + avgDetailMatch * 0.4, 15, 32);
      attribution = {
        status: 'UNCONFIRMED',
        label: 'Unconfirmed',
        confidence: attributionConfidence,
        reason: 'Could not find independent news sources confirming this quote or warning.'
      };
    }
  }

  // 2. Substance Check (Is the underlying assertion actually supported by non-echo evidence?)
  let substance = null;
  const officialSupporting = supportingSources.filter(s => s.outletTier === 'official');
  const factCheckRefuted = (factChecks.matches || []).some(fc => /\b(false|fake|hoax|misleading)\b/i.test(fc.rating));

  const isSpeculativeQuote =
    claimType === 'Quote' &&
    (/\b(could|may|might|would|will)\b/i.test(claim.text || '') &&
      /\b(take over|kill|end humanity|extinction|die|catastrophic|years?|months?|risk|future|soon)\b/i.test(claim.text || ''));

  if (claimType === 'Prediction') {
    substance = {
      status: 'UNSUPPORTED_SPECULATIVE',
      label: 'Unsupported / Speculative',
      reason: 'Forward-looking prediction or risk forecast. Outlets repeating the warning proves it was said, not that it will occur.'
    };
  } else if (claimType === 'Opinion') {
    substance = {
      status: 'OPINION_UNSCORED',
      label: 'Subjective Opinion (Not Scored)',
      reason: 'Expresses a viewpoint or value judgment rather than a testable factual claim.'
    };
  } else if (hasAttribution) {
    if (factCheckRefuted || (conCount >= 1 && supCount === 0)) {
      substance = {
        status: 'DISPUTED',
        label: 'Disputed by Evidence',
        reason: `Independent reporting or fact-checkers contradict the underlying assertion (${contradictingSources[0]?.sourceName || 'fact-check'}).`
      };
    } else if (isSpeculativeQuote) {
      substance = {
        status: 'UNSUPPORTED_SPECULATIVE',
        label: 'Unsupported / Speculative',
        reason: 'The quoted warning makes a speculative future claim; reporting that it was said does not prove it will happen.'
      };
    } else if (officialSupporting.length >= 1) {
      substance = {
        status: 'SUPPORTED',
        label: 'Supported by Records',
        reason: `Underlying facts also appear in encyclopedic/official records (${officialSupporting[0].sourceName}).`
      };
    } else {
      const isSubjectiveOrSpeculativeQuote =
        /\b(?:should\s+not\s+have|shouldn't\s+have|plenty\s+of|mistake|disappointment|disappointed|best|worst|unfair|deserve[sd]?|dramatically|would\s+(?:reduce|increase|cause|destroy|save)|will\s+(?:not|never|be|become))\b/i.test(claim.text || '');
      const hasIndependentFactualConsensus =
        !isSubjectiveOrSpeculativeQuote &&
        supportingIndependentCount >= 2 &&
        supCount >= 2 &&
        supportingAvgDetailMatch >= 32;
      if (hasIndependentFactualConsensus) {
        substance = {
          status: 'SUPPORTED',
          label: 'Corroborated by Independent Reporting',
          reason: `The underlying reported fact is independently corroborated by ${supportingIndependentCount} supporting outlets (${supportingTopOutlets}).`
        };
      } else {
        substance = {
          status: 'UNVERIFIED_SUBSTANCE',
          label: isSubjectiveOrSpeculativeQuote ? 'Subjective / Speculative (Unscored Substance)' : 'Unverified Beyond Quote',
          reason: isSubjectiveOrSpeculativeQuote
            ? 'News outlets confirm the speaker expressed this viewpoint or projection, which does not establish objective truth.'
            : 'News outlets repeat the speaker’s claim, but independent empirical verification of the underlying claim was not found.'
        };
      }
    }
  }

  // 3. Determine Clear Overall Status, Label & Unique Evidence-Driven Explanation
  let status = 'UNVERIFIED';
  let label = 'Needs proof';
  let confidence = null;
  let isScoredTrueFalse = claimType !== 'Prediction' && claimType !== 'Opinion';
  let verdictReason = '';

  const claimTextRaw = String(claim.text || '');
  const claimYears = (claimTextRaw.match(/\b(?:19|20)\d{2}\b/g) || []).map(Number);
  const parsedRefNowMs = options.referenceNowIso ? Date.parse(options.referenceNowIso) : NaN;
  const referenceNowMs = !Number.isNaN(parsedRefNowMs) ? parsedRefNowMs : Date.now();
  const currentYear = new Date(referenceNowMs).getFullYear();
  const isHistoricalDeathClaim = claimYears.some(y => y < currentYear - 1);
  const isDirectDeathClaim =
    !isHistoricalDeathClaim &&
    /\b(?:is|was|are|were|found|declared|confirmed|pronounced)\s+dead\b|\b(?:died|passed\s+away|killed|assassinated)\b/i.test(claimTextRaw);
  const isSupernaturalAbsurdClaim =
    claimType !== 'Opinion' &&
    /\b(?:ghost|ghosts|zombies?|vampires?|werewol(?:f|ves)|resurrected\s+from\s+the\s+dead|came\s+back\s+to\s+life)\b/i.test(claimTextRaw) &&
    !/\b(?:movie|film|series|novel|book|game|episode|festival|costume|legend|myth|story|poem)\b/i.test(claimTextRaw);

  // Detect recent mainstream coverage showing the claimed subject actively alive while 0 outlets report their death
  const activeAliveSources = isDirectDeathClaim
    ? (coverage.sources || []).filter(s => {
        if (s.outletTier === 'aggregator') return false;
        const pubMs = Date.parse(s.publishedAt || '');
        if (!Number.isNaN(pubMs) && (referenceNowMs - pubMs) > 35 * 86400000) return false;
        const txt = `${s.articleTitle || ''} ${s.snippet || ''}`;
        const cleanedLivingTxt = txt
          .replace(/\b(?:nobody\s+died|no\s+one\s+died|did\s+not\s+die|didn['’]?t\s+die|not\s+dead|quote\s+of\s+the\s+day|i['’]?d\s+have\s+to\s+be\s+dead|dead\s+zones?|merger\s+(?:talks?\s+)?(?:is|are)?\s*dead|cybertruck[^.;]{0,30}dead|mercifully\s+dead|deaths?\s+of\s+[^.;]{0,30})\b/gi, ' ');
        const hasDeathReport = /\b(?:died|dies|passed\s+away|obituary|kills|killed|murdered|assassinated|is\s+dead|found\s+dead)\b/i.test(cleanedLivingTxt) && !/\b(?:condoles?|mourns?|condolences|mother['’]?s\s+death|father['’]?s\s+death|deaths?\s+of\s+\d+|\d+\s+dead)\b/i.test(cleanedLivingTxt);
        const hasLivingActivity = /\b(?:promises|unveils|unveiling|says|said|spent|crashing|obsessed|announces|announced|launches|speaks|warns|urges|tells|meets|met|visits|visited|seeks|plans|leads|calls|responds|reveals|touts|addresses|addressed|chairs|hosts|attends|welcomes|praises|signals|signs|signed|inspects|inaugurates|condoles|offers|mourns)\b/i.test(txt);
        return !hasDeathReport && hasLivingActivity;
      })
    : [];

  if (claimType === 'Prediction') {
    status = 'PREDICTION';
    label = 'Prediction (Not True/False)';
    confidence = null;
    isScoredTrueFalse = false;
    if (hasAttribution && attribution) {
      if (attribution.status === 'CONFIRMED') {
        verdictReason = `${independentCount} source${independentCount === 1 ? '' : 's'} report that this was said${topOutlets ? ` (e.g. ${topOutlets})` : ''}. As a prediction, the underlying claim is speculative and not scored true/false.`;
      } else if (attribution.status === 'PARTIALLY_CONFIRMED') {
        verdictReason = `Some sources report this${topOutlets ? ` (e.g. ${topOutlets})` : ''}, but not all details match. As a prediction, it is not scored true/false.`;
      } else if (attribution.status === 'DISPUTED') {
        verdictReason = `Sources conflict on whether this was said. As a prediction, it is not scored true/false.`;
      } else {
        verdictReason = `We could not find reliable sources reporting this${totalFound > 0 ? ` (${totalFound} loosely related results, ${avgDetailMatch}% match)` : ''}. As a prediction, it is not scored true/false.`;
      }
    } else {
      verdictReason = 'This is a prediction about a future event or risk — forecasts are speculative and not scored true/false.';
    }
  } else if (claimType === 'Opinion') {
    status = 'OPINION';
    label = 'Opinion (Not Scored)';
    confidence = null;
    isScoredTrueFalse = false;
    verdictReason = `Tagged as an Opinion. Subjective commentary is labeled as a viewpoint rather than scored true or false${totalFound > 0 ? ` (${totalFound} related articles found)` : ''}.`;
  } else if (supCount === 0 && (isSupernaturalAbsurdClaim || activeAliveSources.length >= 2)) {
    status = 'CONTRADICTED';
    label = 'False / Contradicted';
    confidence = 94;
    const aliveNames = activeAliveSources.slice(0, 3).map(s => s.sourceName).filter(Boolean).join(', ');
    verdictReason = activeAliveSources.length >= 2 && isSupernaturalAbsurdClaim
      ? `False / Contradicted: Zero credible news or official sources confirm a death or supernatural event, while recent mainstream reporting (${aliveNames}) reflects ongoing living activity.`
      : activeAliveSources.length >= 2
        ? `False / Contradicted: Zero credible sources confirm this death, while recent mainstream reporting (${aliveNames}) shows the subject actively alive.`
        : 'False / Contradicted: Asserts an unsubstantiated supernatural or physically impossible claim with zero credible corroborating sources.';
  } else if ((conCount >= 1 && supCount === 0) || (factCheckRefuted && supCount <= 1)) {
    status = 'CONTRADICTED';
    label = 'Disputed';
    confidence = clamp(55 + (conCount || 1) * 12 + avgDetailMatch * 0.2, 52, 95);
    const refSource = contradictingSources[0]?.sourceName || factChecks.matches?.[0]?.publisher || 'fact-checkers';
    verdictReason = `Disputed: ${conCount > 0 ? `${conCount} source${conCount > 1 ? 's' : ''}` : 'Fact-check registry'} (${refSource}) directly contradict or debunk this claim (${avgDetailMatch}% topic overlap).`;
  } else if (conCount >= 1 && supCount >= 1) {
    status = 'MIXED EVIDENCE';
    label = 'Conflicting reports';
    confidence = clamp(35 + (supCount / (supCount + conCount)) * 30 + avgDetailMatch * 0.15, 32, 68);
    verdictReason = `Conflicting reports: ${supCount} source${supCount > 1 ? 's' : ''} support parts of this claim while ${conCount} source${conCount > 1 ? 's' : ''} (${contradictingSources[0].sourceName}) dispute it.`;
  } else if (hasAttribution && (substance?.status === 'UNVERIFIED_SUBSTANCE' || substance?.status === 'UNSUPPORTED_SPECULATIVE')) {
    if (attribution?.status === 'CONFIRMED') {
      status = 'WIDELY REPORTED UNVERIFIED';
      label = 'Attribution Confirmed';
      confidence = attribution.confidence || clamp(45 + supportingIndependentCount * 5 + avgDetailMatch * 0.2, 48, 92);
      verdictReason = `${supportingIndependentCount} supporting independent publisher${supportingIndependentCount === 1 ? '' : 's'} report that ${claim.speaker || 'the speaker'} made this statement (${independentCount} total relevant independent publisher${independentCount === 1 ? '' : 's'}; e.g. ${supportingTopOutlets || topOutlets}). Confirming quote attribution does not verify that the speaker's underlying opinion or claim is objectively true.`;
    } else if (attribution?.status === 'PARTIALLY_CONFIRMED') {
      status = 'WIDELY REPORTED UNVERIFIED';
      label = 'Partially Confirmed';
      confidence = attribution.confidence || clamp(35 + avgDetailMatch * 0.3, 35, 68);
      verdictReason = `Some sources report this${topOutlets ? ` (e.g. ${topOutlets})` : ''}, but not all details match.`;
    } else {
      status = 'UNVERIFIED';
      label = 'Unconfirmed';
      confidence = null;
      verdictReason = `We could not find reliable sources reporting this${totalFound > 0 ? ` (${totalFound} loosely related results, ${avgDetailMatch}% match)` : ''}.`;
    }
  } else if (temporalComponents?.isCompoundTemporalClaim && temporalComponents.historical?.status === 'SUPPORTED' && temporalComponents.currentStatus?.status === 'UNVERIFIED') {
    status = 'PARTIALLY SUPPORTED';
    label = 'Historical Confirmed · Current Unverified';
    confidence = clamp(42 + (temporalComponents.historical.supportingIndependentSourcesCount || 1) * 8 + avgDetailMatch * 0.15, 48, 72);
    verdictReason = `Historical component CONFIRMED by ${temporalComponents.historical.supportingIndependentSourcesCount} supporting independent source(s) from ${temporalComponents.historicalYears.join(', ')} (${supportingTopOutlets || topOutlets}). However, the current-status component ("currently holds...") is UNVERIFIED: ${temporalComponents.currentStatus.reason}`;
  } else if (supCount >= 2 && supportingIndependentCount >= 2 && supportingAvgDetailMatch >= 30) {
    // True empirical corroboration from >= 2 independent supporting clusters
    const rawFactConf =
      32 +
      Math.min(28, supportingIndependentCount * 7) +
      Math.min(18, supportingAvgDetailMatch * 0.25) +
      Math.min(12, Math.max(0, avgWeight - 0.8) * 20) +
      (officialSupporting.length > 0 ? 6 : 0);
    confidence = clamp(rawFactConf, 52, 95);
    status = 'SUPPORTED';
    label = 'Confirmed';
    verdictReason = `Confirmed by ${supportingIndependentCount} supporting independent publisher${supportingIndependentCount > 1 ? 's' : ''} (${independentCount} total relevant independent publisher${independentCount === 1 ? '' : 's'}, ${totalFound} articles; e.g. ${supportingTopOutlets || topOutlets}). Matched ${supportingAvgDetailMatch}% of key entities/numbers.`;
  } else if (totalFound >= 3 && disCount >= 2 && supCount <= 1 && avgDetailMatch >= 22) {
    status = 'WIDELY REPORTED UNVERIFIED';
    label = 'Widely reported, details unverified';
    confidence = clamp(25 + avgDetailMatch * 0.35 + independentCount * 4, 28, 58);
    verdictReason = `${totalFound} relevant articles (${independentCount} total relevant independent publisher${independentCount === 1 ? '' : 's'}, ${supportingIndependentCount} supporting / ${discussingIndependentCount} discussing; ${topOutlets}) cover this topic (${avgDetailMatch}% detail overlap), with specific empirical details unconfirmed.`;
  } else if (supCount >= 1) {
    status = 'PARTIALLY SUPPORTED';
    label = 'Needs wider confirmation';
    confidence = clamp(34 + avgDetailMatch * 0.3 + supportingIndependentCount * 5 + (avgWeight - 1) * 8, 35, 68);
    verdictReason = `Matched ${supCount} supporting source${supCount > 1 ? 's' : ''} (${supportingIndependentCount} supporting independent publisher${supportingIndependentCount === 1 ? '' : 's'}, ${avgDetailMatch}% detail overlap). Wider independent confirmation is needed.`;
  } else {
    status = 'UNVERIFIED';
    label = 'Needs proof';
    confidence = null;
    verdictReason =
      totalFound > 0
        ? `Found ${totalFound} loosely related article${totalFound > 1 ? 's' : ''} (${avgDetailMatch}% overlap), but none directly verified the specific claim.`
        : 'No matching reports or encyclopedic records were found in searched public sources.';
  }

  return {
    status,
    label,
    claimType,
    isScoredTrueFalse,
    confidence,
    attributionConfidence,
    confidenceState: confidence !== null ? 'CALCULATED' : isScoredTrueFalse ? 'INSUFFICIENT_EVIDENCE' : 'NOT_SCORED_TYPE',
    attribution,
    substance,
    temporalComponents,
    verdictReason,
    advisory: coverage.independenceWarning || null,
    coverageSummary: {
      ...coverage,
      totalSourcesFound: totalFound,
      independentSourcesCount: independentCount,
      supportingIndependentSourcesCount: supportingIndependentCount,
      discussingIndependentSourcesCount: discussingIndependentCount,
      contradictingIndependentSourcesCount: contradictingIndependentCount
    },
    scoringBreakdown: {
      directness: avgDetailMatch,
      independenceSources: supportingIndependentCount,
      supportingIndependentSources: supportingIndependentCount,
      totalIndependentSources: independentCount,
      avgSourceWeight: avgWeight,
      formula: isScoredTrueFalse
        ? `Score reflects ${independentCount} independent sources, avg quality weight ${avgWeight}x, and ${avgDetailMatch}% detail overlap.`
        : `Tagged as ${claimType}; not scored true/false.`
    },
    citations
  };
}

function cleanSnippetForOverview(raw = '') {
  return String(raw || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function pickUniqueCitations(candidates = [], maxCount = 3) {
  const out = [];
  const seen = new Set();
  for (const s of candidates) {
    if (!s || !s.url) continue;
    const key = String(s.url).split('?')[0].toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      sourceName: s.sourceName || s.publisher || s.publisherDomain || 'Source',
      title: cleanSnippetForOverview(s.articleTitle || s.title || s.sourceName || 'Verified reference').slice(0, 120),
      url: s.url
    });
    if (out.length >= maxCount) break;
  }
  return out;
}

/**
 * Generates an evidence-grounded AI Overview summary placed above search & verdict views.
 * Every statement and citation icon maps directly to retrieved fact-checks, news, official records, or Wikipedia context.
 */
export function buildAiOverview({
  articleMeta = {},
  claimsWithVerdicts = [],
  factChecks = {},
  primarySourceCheck = {},
  factCheckDetails = null,
  nature = {},
  publisherInfo = {},
  domainTransparency = {},
  sensationalism = {},
  credibilityScore = null,
  assessment = 'UNVERIFIED'
}) {
  const headline = String(articleMeta.title || claimsWithVerdicts[0]?.text || 'Submitted statement').trim();
  const isSatire = Boolean(nature.satireDetected || assessment === 'SATIRE');
  const isFactCheck = Boolean(nature.isFactCheckArticle || assessment === 'FACT_CHECK');
  const claimsCount = claimsWithVerdicts.length;
  const supportedClaims = claimsWithVerdicts.filter(c => c.verdict?.status === 'SUPPORTED');
  const contradictedClaims = claimsWithVerdicts.filter(c => c.verdict?.status === 'CONTRADICTED');
  const partialClaims = claimsWithVerdicts.filter(c => c.verdict?.status === 'PARTIALLY SUPPORTED');
  const widelyClaims = claimsWithVerdicts.filter(c => c.verdict?.status === 'WIDELY REPORTED UNVERIFIED');

  const allNews = [];
  const allSup = [];
  const allCon = [];
  const allWiki = [];
  for (const c of claimsWithVerdicts) {
    const cov = c.verdict?.coverageSummary || {};
    const srcs = cov.sources || [];
    for (const s of srcs) allNews.push(s);
    for (const s of c.evidenceData?.supportingSources || []) allSup.push(s);
    for (const s of c.evidenceData?.contradictingSources || []) allCon.push(s);
    for (const w of cov.backgroundReferences || c.evidenceData?.backgroundReferences || []) allWiki.push(w);
  }
  const fcMatches = (factChecks.matches || []).map(m => ({
    sourceName: m.publisher || 'Fact-Checker',
    articleTitle: `${m.title || 'Fact-Check'} (${m.rating || 'Reviewed'})`,
    url: m.url
  }));
  const primaryCitations = primarySourceCheck?.url
    ? [{ sourceName: primarySourceCheck.referenceName || 'Official Record', articleTitle: primarySourceCheck.details || primarySourceCheck.label, url: primarySourceCheck.url }]
    : [];

  let tone = 'neutral';
  let leadPrefix = 'Summary —';
  let leadText = '';
  let leadCitations = [];
  const bullets = [];
  const moreBullets = [];

  if (isSatire) {
    tone = 'neutral';
    leadPrefix = 'Satire / Parody —';
    leadText = `This piece comes from a recognized satire publication (${publisherInfo.name || articleMeta.domain}) and is fictional humor, not factual news reporting.`;
    leadCitations = articleMeta.url ? pickUniqueCitations([{ sourceName: publisherInfo.name || articleMeta.domain, articleTitle: headline, url: articleMeta.url }], 1) : [];
    bullets.push({
      label: 'Content Nature',
      text: 'Satirical articles are exempt from factual credibility scoring (Score: N/A) because their claims are comedic fiction.',
      citations: []
    });
    bullets.push({
      label: 'Publisher Check',
      text: `${publisherInfo.name || articleMeta.domain} is identified in the satire domain registry with a ${domainTransparency.score ?? 0}/100 transparency profile.`,
      citations: []
    });
  } else if (isFactCheck && factCheckDetails) {
    tone = 'good';
    leadPrefix = `Fact-Check Verdict (${factCheckDetails.originalClaimVerdict || 'Reviewed'}) —`;
    leadText = factCheckDetails.conclusion || `Independent investigation by ${factCheckDetails.publisherName} reviewed: "${factCheckDetails.originalClaim}".`;
    leadCitations = pickUniqueCitations([...fcMatches, ...allSup, ...allNews], 2);
    bullets.push({
      label: 'Claim Investigated',
      text: `"${factCheckDetails.originalClaim}" — rated ${factCheckDetails.debunkVerdict || factCheckDetails.originalClaimVerdict}.`,
      citations: fcMatches.slice(0, 2)
    });
    if (factCheckDetails.verificationMethods?.length) {
      bullets.push({
        label: 'Verification Methods',
        text: `${factCheckDetails.verificationMethods.join(', ')} (${factCheckDetails.supportingEvidence?.length || 0} verification findings recorded).`,
        citations: pickUniqueCitations(allWiki, 1)
      });
    }
    if (factChecks.foundCount > 0) {
      bullets.push({
        label: 'Corroborating Fact-Checks',
        text: `${factChecks.foundCount} independent fact-checker${factChecks.foundCount > 1 ? 's' : ''} reached matching conclusions (${factChecks.matches.map(m => m.publisher).slice(0, 3).join(', ')}).`,
        citations: fcMatches.slice(0, 2)
      });
    }
  } else if (contradictedClaims.length > 0) {
    tone = 'danger';
    const c0 = contradictedClaims[0];
    const deathSubject = headline.match(/^(?:the\s+)?(?:(?:pm|cm|president|king|queen|dr)\s+)?([A-Za-z][A-Za-z.\s-]{2,30}?)\s+(?:is\s+dead|died|was\s+killed|passed\s+away)\b/i);
    if (deathSubject && deathSubject[0]) {
      const cleanWho = headline.replace(/\s+(?:is\s+dead|died|was\s+killed|passed\s+away).*$/i, '').trim();
      leadPrefix = 'No,';
      leadText = `${cleanWho} is not verified dead — credible news reporting reflects active public appearances and zero corroborating death reports.`;
    } else {
      leadPrefix = 'No,';
      leadText = `searched public news, fact-check registries, and archives contradict "${headline}".`;
    }

    const activeRefs = allNews.filter(s => s.outletTier !== 'aggregator');
    leadCitations = pickUniqueCitations([...fcMatches, ...allCon, ...activeRefs], 2);

    bullets.push({
      label: 'False Rumors / Refutation',
      text: c0.verdict?.verdictReason || 'Zero credible news outlets or official sources corroborate this assertion.',
      citations: pickUniqueCitations([...fcMatches, ...allCon], 2)
    });

    if (activeRefs.length > 0 || allWiki.length > 0) {
      const topLive = activeRefs.slice(0, 2).map(s => `${s.sourceName} ("${cleanSnippetForOverview(s.articleTitle)}")`).join(' · ');
      const wikiLead = allWiki[0] ? `${cleanSnippetForOverview(allWiki[0].articleTitle)}: ${cleanSnippetForOverview(allWiki[0].snippet)}` : '';
      bullets.push({
        label: 'Current Status',
        text: activeRefs.length > 0
          ? `Recent mainstream reporting reflects ongoing activity rather than the claimed event (${topLive}).`
          : wikiLead.slice(0, 180),
        citations: pickUniqueCitations([...activeRefs, ...allWiki], 2)
      });
    }

    bullets.push({
      label: 'Source Verification',
      text: allWiki.length > 0 && activeRefs.length > 0
        ? `Encyclopedic background (${allWiki[0].articleTitle}) and ${activeRefs.length} news references returned 0 confirming reports.`
        : `Credibility score is ${credibilityScore ?? 0}/100 with 0 independent confirmations.`,
      citations: pickUniqueCitations([...allWiki, ...primaryCitations], 2)
    });
  } else if (supportedClaims.length >= 2 || (supportedClaims.length >= 1 && credibilityScore >= 60)) {
    tone = 'good';
    leadPrefix = 'Verified Summary —';
    const maxSupInd = Math.max(0, ...supportedClaims.map(c => c.verdict?.coverageSummary?.supportingIndependentSourcesCount || 0));
    leadText = `${supportedClaims.length} of ${claimsCount} checked claim${claimsCount === 1 ? '' : 's'} ${supportedClaims.length === 1 ? 'is' : 'are'} corroborated by independent reporting (up to ${maxSupInd} independent publisher${maxSupInd === 1 ? '' : 's'}).`;
    leadCitations = pickUniqueCitations([...allSup, ...primaryCitations], 2);

    const sup0Text = String(supportedClaims[0].text || '');
    bullets.push({
      label: 'Confirmed Core Facts',
      text: `"${sup0Text}" — ${supportedClaims[0].verdict?.verdictReason || ''}`,
      citations: pickUniqueCitations(supportedClaims[0].evidenceData?.supportingSources || allSup, 2)
    });

    const temporal = claimsWithVerdicts.find(c => c.verdict?.temporalComponents?.isCompoundTemporalClaim)?.verdict?.temporalComponents;
    if (temporal) {
      bullets.push({
        label: 'Historical vs. Current Status',
        text: `Historical component (${temporal.historicalYears.join(', ')}): ${temporal.historical?.status}. Current status: ${temporal.currentStatus?.status}.`,
        citations: pickUniqueCitations(temporal.historical?.sources || [], 2)
      });
    } else if (partialClaims.length > 0 || widelyClaims.length > 0) {
      const nextC = partialClaims[0] || widelyClaims[0];
      const nextText = String(nextC.text || '');
      bullets.push({
        label: nextC.claimType === 'Quote' ? 'Quote Attribution' : 'Additional Context',
        text: `"${nextText.slice(0, 120)}${nextText.length > 120 ? '...' : ''}" — ${nextC.verdict?.verdictReason || ''}`,
        citations: pickUniqueCitations(nextC.evidenceData?.coverage?.sources || [], 2)
      });
    }

    bullets.push({
      label: 'Primary Source & Publisher',
      text: primarySourceCheck?.status === 'FOUND'
        ? `Authoritative record confirmed (${primarySourceCheck.referenceName}). Publisher transparency: ${domainTransparency.score ?? 0}/100.`
        : `Corroborated via news reporting (no direct official record link verified). Publisher transparency: ${domainTransparency.score ?? 0}/100.`,
      citations: pickUniqueCitations([...primaryCitations, ...allWiki], 2)
    });
  } else {
    tone = 'caution';
    leadPrefix = widelyClaims.length > 0 || partialClaims.length > 0 ? 'Unconfirmed Details —' : 'Unverified —';
    leadText = `Searched news feeds and archives could not independently confirm "${headline.slice(0, 110)}${headline.length > 110 ? '...' : ''}".`;
    leadCitations = pickUniqueCitations([...fcMatches, ...allSup, ...allNews], 2);

    bullets.push({
      label: 'Evidence Status',
      text: `${supportedClaims.length} confirmed, ${partialClaims.length} partial, and ${widelyClaims.length} discussed-only claim(s) across ${claimsCount} checked item(s).`,
      citations: pickUniqueCitations([...allSup, ...allNews], 2)
    });

    if (allNews.length > 0) {
      bullets.push({
        label: 'Related Coverage',
        text: `${allNews.length} related article${allNews.length > 1 ? 's' : ''} matched overlapping entities (${allNews.slice(0, 3).map(s => s.sourceName).join(', ')}), without confirming the full factual claim.`,
        citations: pickUniqueCitations(allNews, 2)
      });
    }

    if (allWiki.length > 0) {
      bullets.push({
        label: 'Encyclopedic Context',
        text: `${allWiki[0].articleTitle}: ${cleanSnippetForOverview(allWiki[0].snippet).slice(0, 170)}`,
        citations: pickUniqueCitations(allWiki, 1)
      });
    }
  }

  for (const c of claimsWithVerdicts.slice(1, 5)) {
    const cText = String(c.text || '');
    moreBullets.push({
      label: `${c.claimType || 'Claim'} (${c.verdict?.label || c.verdict?.status})`,
      text: `"${cText.slice(0, 125)}${cText.length > 125 ? '...' : ''}" — ${c.verdict?.verdictReason || ''}`,
      citations: pickUniqueCitations(c.evidenceData?.coverage?.sources || [], 2)
    });
  }
  moreBullets.push({
    label: 'Writing Tone & Transparency',
    text: `Headline clickbait risk: ${sensationalism.clickbaitRisk || 'Low'} (${sensationalism.clickbaitScore ?? 0}/100). Publisher disclosures: ${domainTransparency.score ?? 0}/100.`,
    citations: []
  });

  const totalUniqueSources = new Set(
    [...fcMatches, ...allSup, ...allCon, ...allNews, ...allWiki, ...primaryCitations]
      .map(s => String(s.url || '').split('?')[0].toLowerCase())
      .filter(Boolean)
  ).size;

  return {
    title: 'AI Overview',
    tone,
    leadPrefix,
    leadText,
    leadCitations,
    bullets: bullets.slice(0, 3),
    moreBullets,
    sourceCount: totalUniqueSources
  };
}

/**
 * Compiles article-level report with explicit 40/30/20/10 score breakdown,
 * staleness check, fact-check integration, and primary source status.
 */
export function compileProofDeskReport(
  articleMeta,
  claimsWithVerdicts,
  sensationalism,
  domainTransparency,
  searchMeta = {},
  extras = {}
) {
  const actualClaimsCount = claimsWithVerdicts.length;
  const hasNoClaims = actualClaimsCount === 0;
  const totalClaims = actualClaimsCount || 1;
  const nature = extras.articleNature || detectArticleNature(articleMeta);
  const publisherInfo = extras.publisherInfo || identifyPublisher(articleMeta.url, articleMeta.publisherName || '');
  const isFactCheck = Boolean(nature.isFactCheckArticle || nature.articleType === 'FACT_CHECK');
  const factCheckDetails = extras.factCheckDetails || (isFactCheck ? extractFactCheckDetails(articleMeta, publisherInfo) : null);

  const factChecks = extras.factChecks || {
    checked: true,
    checkedSources: ['Google Fact Check Index', 'PIB Fact Check', 'Alt News', 'BOOM FactCheck', 'Factly'],
    matches: [],
    foundCount: 0,
    summary: 'No existing fact-checks found'
  };
  const primarySourceCheck = extras.primarySourceCheck || {
    status: 'NOT_FOUND',
    label: 'Primary source: not found',
    url: null,
    details: 'No primary source link detected.'
  };

  const supported = claimsWithVerdicts.filter(c => c.verdict.status === 'SUPPORTED').length;
  const partiallySupported = claimsWithVerdicts.filter(c => c.verdict.status === 'PARTIALLY SUPPORTED').length;
  const contradicted = isFactCheck ? 0 : claimsWithVerdicts.filter(c => c.verdict.status === 'CONTRADICTED').length;
  const mixed = claimsWithVerdicts.filter(c => c.verdict.status === 'MIXED EVIDENCE').length;
  const widelyReportedUnverified = claimsWithVerdicts.filter(c => c.verdict.status === 'WIDELY REPORTED UNVERIFIED').length;
  const predictionsCount = claimsWithVerdicts.filter(c => c.claimType === 'Prediction' || c.verdict.status === 'PREDICTION').length;
  const opinionsCount = claimsWithVerdicts.filter(c => c.claimType === 'Opinion' || c.verdict.status === 'OPINION').length;
  const quotesCount = claimsWithVerdicts.filter(c => c.claimType === 'Quote').length;
  const quotesConfirmed = claimsWithVerdicts.filter(
    c => c.claimType === 'Quote' && c.verdict?.attribution?.status === 'CONFIRMED'
  ).length;
  const quotesPartial = claimsWithVerdicts.filter(
    c => c.claimType === 'Quote' && c.verdict?.attribution?.status === 'PARTIALLY_CONFIRMED'
  ).length;
  const unverified = claimsWithVerdicts.filter(c => c.verdict.status === 'UNVERIFIED').length;
  const searchFailed = claimsWithVerdicts.filter(c => c.verdict.status === 'SEARCH FAILED').length;

  // Five-Pillar Weighted Model:
  // 35% Claims/Process + 20% Independent Corroboration + 20% Publisher Transparency + 15% Primary Source + 10% Tone
  const isSatire = Boolean(nature.satireDetected);
  const factCheckDebunk =
    !isFactCheck &&
    !isSatire &&
    (factChecks.matches || []).some(m => /\b(false|fake|hoax|misleading|satire)\b/i.test(m.rating));

  // 1. Claim Verification / Fact-Check Process Rigor (35%)
  let claimsRaw = 0;
  let claimsExplanation = '';
  const hasVerifiedFactualAnchor = !isSatire && !isFactCheck && supported >= 1 && contradicted === 0 && !factCheckDebunk;
  const leadSupInd = claimsWithVerdicts[0]?.verdict?.coverageSummary?.supportingIndependentSourcesCount ?? 0;

  const isExcludedUnconfirmedQuote = (c) => {
    if (!hasVerifiedFactualAnchor || c.claimType !== 'Quote') return false;
    const st = c.verdict?.status;
    const attrSt = c.verdict?.attribution?.status;
    return (
      st !== 'CONTRADICTED' &&
      st !== 'MIXED EVIDENCE' &&
      attrSt !== 'CONFIRMED' &&
      attrSt !== 'PARTIALLY_CONFIRMED'
    );
  };

  if (isSatire) {
    claimsRaw = null;
    claimsExplanation = 'Satire/parody detected — claims are fictional and not scored true or false.';
  } else if (isFactCheck && factCheckDetails) {
    claimsRaw = clamp(factCheckDetails.processRigorScore ?? 0, 0, 100);
    claimsExplanation = `Investigation rigor ${claimsRaw}/100 (${factCheckDetails.supportingEvidence.length} finding(s), ${factCheckDetails.verificationMethods.length} verification method(s); raw outbound-link count excluded).`;
  } else {
    const scorableClaims = claimsWithVerdicts.filter(
      c => c.verdict?.status !== 'OPINION' && c.verdict?.status !== 'PREDICTION' && !isExcludedUnconfirmedQuote(c)
    );
    const activeClaims = scorableClaims.length > 0 ? scorableClaims : claimsWithVerdicts;
    let weightedSum = 0;
    let weightTotal = 0;
    activeClaims.forEach((c, idx) => {
      const st = c.verdict?.status;
      const attrSt = c.verdict?.attribution?.status;
      const isLeadOrConfirmed = idx === 0 || st === 'SUPPORTED' || attrSt === 'CONFIRMED';

      let pts = 0;
      let w = 1.0;
      if (st === 'SUPPORTED') {
        pts = 100;
        w = hasVerifiedFactualAnchor ? 1.6 : 1.0;
      } else if (st === 'PARTIALLY SUPPORTED') {
        pts = hasVerifiedFactualAnchor ? 75 : 55;
        w = 1.0;
      } else if (st === 'MIXED EVIDENCE') {
        pts = 35;
        w = 1.0;
      } else if (st === 'CONTRADICTED') {
        pts = -100;
        w = 1.0;
      } else if (attrSt === 'CONFIRMED') {
        pts = hasVerifiedFactualAnchor ? 95 : 85;
        w = hasVerifiedFactualAnchor ? 1.4 : 1.0;
      } else if (attrSt === 'PARTIALLY_CONFIRMED') {
        pts = hasVerifiedFactualAnchor ? 75 : 60;
        w = 0.9;
      } else if (st === 'WIDELY REPORTED UNVERIFIED') {
        pts = hasVerifiedFactualAnchor ? 65 : 35;
        w = hasVerifiedFactualAnchor ? 0.75 : 1.0;
      } else if (hasVerifiedFactualAnchor && !isLeadOrConfirmed) {
        // Minor secondary body details absent from brief RSS headlines are not contradicted falsehoods when core reporting is confirmed
        pts = supported >= 2 || leadSupInd >= 3 ? 25 : 0;
        w = 0.45;
      }
      weightedSum += pts * w;
      weightTotal += w;
    });
    const rawAvg = weightTotal > 0 ? weightedSum / weightTotal : 0;
    claimsRaw = clamp(Math.round(rawAvg) - (factCheckDebunk ? 35 : 0), 0, 100);
    const opinionNote = opinionsCount > 0 ? `, ${opinionsCount} opinion/commentary (not penalized)` : '';
    claimsExplanation = `${supported} confirmed fact(s), ${partiallySupported} partial, ${quotesConfirmed}/${quotesCount} quote(s) confirmed, ${unverified} unverified, ${contradicted} contradicted${opinionNote}.`;
  }
  const claimsContribution = claimsRaw === null ? null : +((claimsRaw / 100) * 35).toFixed(1);

  // 2. Independent Corroboration (20%)
  const maxIndSources = Math.max(
    0,
    ...claimsWithVerdicts.map(c => c.verdict?.coverageSummary?.independentSourcesCount || 0)
  );
  let corrobRaw = 0;
  let corrobExplanation = '';
  if (isSatire) {
    corrobRaw = null;
    corrobExplanation = 'Satire/parody is fictional and not evaluated for factual corroboration.';
  } else if (isFactCheck) {
    const fcMatches = factChecks.matches || [];
    const distinctFcPublishers = new Set(
      fcMatches.map(m => String(m.publisher || '').trim().toLowerCase()).filter(Boolean)
    ).size;
    if (distinctFcPublishers >= 3) corrobRaw = 100;
    else if (distinctFcPublishers === 2) corrobRaw = 85;
    else if (distinctFcPublishers === 1) corrobRaw = 60;
    else corrobRaw = supported >= 1 ? 20 : 0;
    if (distinctFcPublishers > 0 && supported >= 1) corrobRaw = Math.min(100, corrobRaw + 10);
    corrobExplanation =
      distinctFcPublishers > 0
        ? `${distinctFcPublishers} independent fact-checker${distinctFcPublishers > 1 ? 's' : ''} matched (${fcMatches.map(m => m.publisher).join(', ')}).`
        : 'No independent corroborating fact-checks found yet.';
  } else if (contradicted > 0 || factCheckDebunk) {
    corrobRaw = 0;
    corrobExplanation = factCheckDebunk
      ? 'Independent fact-checkers refuted the central claim.'
      : 'Disputed/contradicted claims present — corroboration credit withheld.';
  } else {
    const scoreClaimCorrob = (c) => {
      const cov = c.verdict?.coverageSummary || {};
      const supInd = cov.supportingIndependentSourcesCount ?? 0;
      const totInd = cov.independentSourcesCount ?? 0;
      if (hasVerifiedFactualAnchor) {
        if (supInd >= 4) return 100;
        if (supInd === 3) return 90;
        if (supInd === 2) return 80;
        if (supInd === 1) return 50;
        if (c.verdict?.status === 'WIDELY REPORTED UNVERIFIED' && totInd >= 3) return 45;
        return 0;
      }
      if (supInd >= 5) return 100;
      if (supInd === 4) return 90;
      if (supInd === 3) return 80;
      if (supInd === 2) return 65;
      if (supInd === 1) return 35;
      return 0;
    };
    const scorableForCorrob = claimsWithVerdicts.filter(
      c => c.verdict?.status !== 'OPINION' && c.verdict?.status !== 'PREDICTION' && !isExcludedUnconfirmedQuote(c)
    );
    const targetForCorrob = scorableForCorrob.length > 0 ? scorableForCorrob : claimsWithVerdicts;
    const perClaimCorrob = targetForCorrob.map(scoreClaimCorrob);
    const avgCorrob = perClaimCorrob.reduce((sum, v) => sum + v, 0) / targetForCorrob.length;
    const peakCorrob = Math.max(0, ...perClaimCorrob);
    corrobRaw = hasVerifiedFactualAnchor
      ? clamp(Math.round(peakCorrob * 0.65 + avgCorrob * 0.35), 0, 100)
      : clamp(Math.round(avgCorrob), 0, 100);
    const corroboratedClaims = perClaimCorrob.filter(v => v > 0).length;
    corrobExplanation = `${corroboratedClaims} of ${targetForCorrob.length} factual claim(s) backed by supporting independent sources (DISCUSS-only and unscored commentary excluded).`;
  }
  const corrobContribution = corrobRaw === null ? null : +((corrobRaw / 100) * 20).toFixed(1);

  // 3. Publisher Transparency (20%)
  const pubRaw = clamp(domainTransparency.score ?? 0, 0, 100);
  const pubContribution = +((pubRaw / 100) * 20).toFixed(1);

  // 4. Primary-Source Verification (15%) — 0 pts unless content/authority record is verified
  let primaryRaw = 0;
  let primaryExplanation = primarySourceCheck.details || primarySourceCheck.label;
  if (isSatire) {
    primaryRaw = null;
    primaryExplanation = 'Satire/parody is fictional and not evaluated for primary factual documentation.';
  } else if (primarySourceCheck.status === 'FOUND' && primarySourceCheck.contentVerified === true) {
    primaryRaw = clamp(primarySourceCheck.authorityScore ?? 100, 0, 100);
    primaryExplanation = `Authoritative primary source matched: ${primarySourceCheck.referenceName || primarySourceCheck.url}.`;
  } else if (primarySourceCheck.linkPresent) {
    primaryRaw = 0;
    primaryExplanation = `Primary-source link present (${primarySourceCheck.relevanceStatus === 'CONTEXT_MATCHED' ? 'context matched' : 'relevance unverified'}), external content not verified — 0 points awarded.`;
  } else {
    primaryRaw = 0;
    primaryExplanation = 'No verified primary source link found (0 points).';
  }
  const primaryContribution = primaryRaw === null ? null : +((primaryRaw / 100) * 15).toFixed(1);

  // 5. Headline & Writing Tone (10%)
  const clickbait = clamp(sensationalism.clickbaitScore ?? 0, 0, 100);
  const toneRaw = clamp(100 - clickbait, 0, 100);
  const toneContribution = +((toneRaw / 100) * 10).toFixed(1);

  const isFactualScoreApplicable = !isSatire && !hasNoClaims;
  let credibilityScore = null;
  if (isFactualScoreApplicable) {
    credibilityScore = Math.round(
      (claimsContribution || 0) +
      (corrobContribution || 0) +
      (pubContribution || 0) +
      (primaryContribution || 0) +
      (toneContribution || 0)
    );
    if (contradicted > 0 || factCheckDebunk) {
      credibilityScore = Math.min(48, credibilityScore);
    }
    credibilityScore = clamp(credibilityScore, 0, 100);
  }
  if (isFactCheck && factCheckDetails) {
    factCheckDetails.investigationScore = credibilityScore;
    factCheckDetails.verificationQualityScore = credibilityScore;
  }

  const scoreDisplay = isSatire
    ? 'N/A – Satire / Parody'
    : hasNoClaims
      ? 'N/A – Insufficient Claims'
      : `${credibilityScore}/100`;

  // Staleness check (older than 90 days)
  const scannedAtIso = new Date().toISOString();
  let publishedAgeDays = null;
  let isStale = false;
  if (articleMeta.publishedDate && !articleMeta.publishedDateMissing) {
    const pubMs = Date.parse(articleMeta.publishedDate);
    if (!Number.isNaN(pubMs)) {
      publishedAgeDays = Math.floor((Date.now() - pubMs) / (1000 * 60 * 60 * 24));
      isStale = publishedAgeDays > 90;
    }
  }

  // Overall assessment category (FACT_CHECK uses its own article type, never false CONTRADICTED)
  let assessment = 'UNVERIFIED';
  if (isSatire) assessment = 'SATIRE';
  else if (nature.isOpinionPiece) assessment = 'OPINION';
  else if (isFactCheck) assessment = 'FACT_CHECK';
  else if (contradicted > 0 || factCheckDebunk) assessment = 'CONTRADICTED';
  else if (contradicted === 0 && mixed === 0 && predictionsCount === 0 && (supported >= 2 || (supported === 1 && ((credibilityScore ?? 0) >= 72 || (actualClaimsCount === 1 && leadSupInd >= 3))))) assessment = 'SUPPORTED';
  else if (supported > 0 || partiallySupported > 0 || widelyReportedUnverified > 0 || predictionsCount > 0 || mixed > 0) assessment = 'MIXED';

  const resolvedFacts = supported + partiallySupported + contradicted;
  const factualCoveragePct = Math.round((resolvedFacts / totalClaims) * 100);

  const reportId = `prf_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

  const scoreFormulaExplanation = isSatire
    ? `Satire / Parody — N/A (not scored as factual reporting). Publisher transparency: ${pubRaw}/100 · Tone: ${toneRaw}/100.`
    : hasNoClaims
      ? `No verifiable factual claims could be extracted. Publisher transparency: ${pubRaw}/100 · Tone: ${toneRaw}/100.`
      : `${isFactCheck ? 'Investigation Score' : 'Score'} = ${isFactCheck ? 'Process' : 'Claims'} (${claimsContribution}/35) + Corroboration (${corrobContribution}/20) + Publisher (${pubContribution}/20) + Primary Source (${primaryContribution}/15) + Tone (${toneContribution}/10) = ${credibilityScore}/100`;

  const aiOverview = buildAiOverview({
    articleMeta,
    claimsWithVerdicts,
    factChecks,
    primarySourceCheck,
    factCheckDetails,
    nature,
    publisherInfo,
    domainTransparency,
    sensationalism,
    credibilityScore,
    assessment
  });

  const normalizedClaims = isSatire
    ? claimsWithVerdicts.map(c => ({
        ...c,
        verdict: {
          ...c.verdict,
          status: 'SATIRE',
          label: 'Fictional / Satire (N/A)',
          isScoredTrueFalse: false,
          confidence: null,
          confidenceState: 'NOT_SCORED_TYPE',
          attribution: null,
          substance: null,
          verdictReason:
            'This statement comes from a satire/parody publication and is fictional humor, not a factual assertion.'
        }
      }))
    : claimsWithVerdicts;

  return {
    id: reportId,
    reportVersion: REPORT_VERSION,
    articleType: nature.articleType || (isFactCheck ? 'FACT_CHECK' : 'NEWS'),
    publisher: publisherInfo.name || articleMeta.domain,
    isFactCheckArticle: isFactCheck,
    factCheckAnalysis: factCheckDetails,
    url: articleMeta.url,
    domain: articleMeta.domain,
    headline: articleMeta.title,
    author: articleMeta.author || null,
    publishedDate: articleMeta.publishedDate || null,
    publishedDateMissing: Boolean(articleMeta.publishedDateMissing),
    publishedAgeDays,
    isStale,
    language: extras.detectedLanguage || 'en',
    unsupportedLanguage: extras.detectedLanguage === 'other',
    extractionWarning: extras.extractionWarning || null,
    paywallDetected: Boolean(articleMeta.paywallDetected),
    satireDetected: isSatire,
    isOpinionPiece: nature.isOpinionPiece,
    isFactualScoreApplicable,
    scoreDisplay,
    scannedAt: scannedAtIso,
    credibilityScore,
    assessment,
    scoreBreakdown: {
      total: credibilityScore,
      scoreDisplay,
      isFactualScoreApplicable,
      components: [
        {
          key: 'claims',
          label: isFactCheck ? 'Fact-Check Process Rigor' : 'Claim Verification',
          weightPct: 35,
          rawScore: claimsRaw,
          contribution: claimsContribution,
          explanation: claimsExplanation
        },
        {
          key: 'corroboration',
          label: 'Independent Corroboration',
          weightPct: 20,
          rawScore: corrobRaw,
          contribution: corrobContribution,
          explanation: corrobExplanation
        },
        {
          key: 'publisher',
          label: 'Publisher Transparency',
          weightPct: 20,
          rawScore: pubRaw,
          contribution: pubContribution,
          explanation: `${pubRaw}/100 across 6 on-page & domain checks (${domainTransparency.missingAuthor ? 'author missing' : 'author listed'}).`
        },
        {
          key: 'primarySource',
          label: 'Primary-Source Verification',
          weightPct: 15,
          rawScore: primaryRaw,
          contribution: primaryContribution,
          explanation: primaryExplanation
        },
        {
          key: 'tone',
          label: 'Headline & Writing Tone',
          weightPct: 10,
          rawScore: toneRaw,
          contribution: toneContribution,
          explanation: `Calmness score ${toneRaw}/100 (clickbait risk ${clickbait}/100).`
        }
      ]
    },
    factChecks,
    primarySourceCheck,
    searchTelemetry: {
      queriesAttempted: searchMeta.queriesAttempted || totalClaims * 3,
      providersQueried: searchMeta.providersQueried || ['News Aggregation Feed', 'Wikipedia Knowledge API'],
      uniqueArticlesRetrieved: searchMeta.uniqueArticlesRetrieved || 0,
      independentSourcesRetrieved: maxIndSources,
      analysisDurationMs: searchMeta.durationMs || 1850
    },
    counts: {
      total: actualClaimsCount,
      supported: isSatire ? 0 : supported,
      partiallySupported: isSatire ? 0 : partiallySupported,
      contradicted: isSatire ? 0 : contradicted,
      mixed: isSatire ? 0 : mixed,
      widelyReportedUnverified: isSatire ? 0 : widelyReportedUnverified,
      quotes: quotesCount,
      quotesConfirmed: isSatire ? 0 : quotesConfirmed,
      quotesPartial: isSatire ? 0 : quotesPartial,
      predictions: predictionsCount,
      opinions: opinionsCount,
      unverified: isSatire ? 0 : unverified,
      searchFailed,
      verified: isSatire ? 0 : supported
    },
    indicators: {
      factualCoverage: isSatire || hasNoClaims ? 'N/A' : `${factualCoveragePct}%`,
      claimSupportRatio: isSatire || hasNoClaims ? 'N/A' : `${Math.round(((supported + partiallySupported * 0.5) / totalClaims) * 100)}%`,
      contradictionFlag: isSatire ? false : contradicted > 0,
      unresolvedClaims: isSatire ? 0 : unverified + mixed + widelyReportedUnverified + predictionsCount,
      domainTransparencyScore: domainTransparency.score,
      clickbaitScore: sensationalism.clickbaitScore
    },
    scoreFormulaExplanation,
    aiOverview,
    claims: normalizedClaims,
    sensationalism,
    domainTransparency,
    bodyText: articleMeta.bodyText,
    isSaved: false
  };
}
