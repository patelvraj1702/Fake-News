import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  HelpCircle,
  Sparkles,
  MessageSquareQuote,
  Scale
} from 'lucide-react';

export const CLAIM_STATUS_META = {
  SUPPORTED: {
    label: 'Confirmed',
    description: 'Backed by multiple independent news or official sources.',
    tone: 'supported',
    filterGroup: 'confirmed',
    Icon: CheckCircle2
  },
  'PARTIALLY SUPPORTED': {
    label: 'Needs proof',
    description: 'Only 1 supporting source found so far; needs wider confirmation.',
    tone: 'mixed-evidence',
    filterGroup: 'needs-proof',
    Icon: HelpCircle
  },
  'WIDELY REPORTED UNVERIFIED': {
    label: 'Widely reported, details unverified',
    description: 'Multiple outlets repeated or discussed this, but independent evidence did not verify the substance.',
    tone: 'mixed-evidence',
    filterGroup: 'needs-proof',
    Icon: AlertTriangle
  },
  PREDICTION: {
    label: 'Prediction (Not True/False)',
    description: 'Forward-looking forecast or warning — not scored as true or false.',
    tone: 'unverified',
    filterGroup: 'needs-proof',
    Icon: Sparkles
  },
  OPINION: {
    label: 'Opinion (Not Scored)',
    description: 'Subjective viewpoint or commentary — not scored true or false.',
    tone: 'unverified',
    filterGroup: 'needs-proof',
    Icon: Scale
  },
  CONTRADICTED: {
    label: 'Disputed',
    description: 'Independent sources or fact-checkers contradict this claim.',
    tone: 'contradicted',
    filterGroup: 'disputed',
    Icon: XCircle
  },
  'MIXED EVIDENCE': {
    label: 'Conflicting reports',
    description: 'Reliable outlets genuinely disagree on what happened.',
    tone: 'contradicted',
    filterGroup: 'disputed',
    Icon: AlertTriangle
  },
  'SEARCH FAILED': {
    label: 'Could Not Check',
    description: 'Search timed out — technical interruption, not marked false.',
    tone: 'unverified',
    filterGroup: 'needs-proof',
    Icon: HelpCircle
  },
  SATIRE: {
    label: 'Fictional / Satire',
    description: 'Satire or parody statement — not evaluated for factual truth.',
    tone: 'unverified',
    filterGroup: 'needs-proof',
    Icon: Sparkles
  },
  UNVERIFIED: {
    label: 'Needs proof',
    description: 'No independent match found in searched public news or archives.',
    tone: 'unverified',
    filterGroup: 'needs-proof',
    Icon: HelpCircle
  }
};

export const CLAIM_TYPE_META = {
  Fact: { label: 'Fact', className: 'type-fact', Icon: CheckCircle2 },
  Quote: { label: 'Quote', className: 'type-quote', Icon: MessageSquareQuote },
  Prediction: { label: 'Prediction', className: 'type-prediction', Icon: Sparkles },
  Opinion: { label: 'Opinion', className: 'type-opinion', Icon: Scale }
};

export const OUTLET_TIER_LABELS = {
  official: 'Official / Archive',
  major: 'Major Outlet',
  regional: 'Regional / Specialist',
  aggregator: 'Aggregator / Blog'
};

export const STANCE_META = {
  SUPPORT: { label: 'Agrees / Reports', className: 'support' },
  CONTRADICT: { label: 'Disagrees', className: 'contradict' },
  DISCUSS: { label: 'Mentions', className: 'discuss' },
  INCONCLUSIVE: { label: 'Peripheral', className: 'discuss' }
};

export function getClaimMeta(status) {
  const key = (status || 'UNVERIFIED').toUpperCase();
  return CLAIM_STATUS_META[key] || CLAIM_STATUS_META.UNVERIFIED;
}

export function getClaimTypeMeta(type) {
  return CLAIM_TYPE_META[type] || CLAIM_TYPE_META.Fact;
}

export function getOverallAssessment(report, verifiedCount, totalCount) {
  const isSatire = Boolean(report.satireDetected || report.articleType === 'SATIRE' || report.assessment === 'SATIRE');
  const score = report.credibilityScore == null ? null : Number(report.credibilityScore);
  const contradicted = report.counts?.contradicted || 0;
  const mixed = report.counts?.mixed || 0;
  const widelyReported = report.counts?.widelyReportedUnverified || 0;
  const predictions = report.counts?.predictions || 0;
  const quotes = report.counts?.quotes || 0;
  const quotesConfirmed = report.counts?.quotesConfirmed || 0;

  if (isSatire) {
    return {
      tone: 'neutral',
      badge: 'Satire / Parody Detected',
      headline: 'Satire or Parody — Not Factual News',
      summary:
        'This article is classified as Satire / Parody. Its claims are fictional humor and receive N/A instead of a factual credibility score (publisher transparency and writing tone are shown separately).',
      scoreLabel: 'N/A – Satire / Parody'
    };
  }

  if (report.isOpinionPiece) {
    return {
      tone: 'caution',
      badge: 'Opinion / Commentary',
      headline: 'Opinion Piece — Not Straight News',
      summary:
        'This article is commentary or an editorial reflecting a personal perspective rather than an objective factual news report.',
      scoreLabel: 'Opinion / Moderate Trust'
    };
  }

  if (report.articleType === 'FACT_CHECK' || report.assessment === 'FACT_CHECK' || report.isFactCheckArticle) {
    const pubName = report.factCheckAnalysis?.publisherName || report.publisher || report.domain || 'Fact-Checker';
    const origVerdict = report.factCheckAnalysis?.originalClaimVerdict || 'Unverified';
    const debunkRating = report.factCheckAnalysis?.debunkVerdict || origVerdict;
    const invScore = report.factCheckAnalysis?.investigationScore ?? score ?? 0;
    return {
      tone: invScore >= 65 ? 'good' : 'caution',
      badge: 'Fact-Check',
      headline: `Fact-Check by ${pubName} — Original Claim: ${origVerdict}${debunkRating && debunkRating !== origVerdict ? ` (${debunkRating})` : ''}`,
      summary:
        report.factCheckAnalysis?.conclusion ||
        'This article is a fact-check investigation examining a claim. The Investigation Score evaluates verification rigor independently of whether the viral claim itself is true or false.',
      scoreLabel:
        invScore >= 75
          ? 'High Investigation Score'
          : invScore >= 50
            ? 'Moderate Investigation Score'
            : 'Low Investigation Score'
    };
  }

  if ((report.counts?.total ?? totalCount) === 0 && !isSatire && report.articleType !== 'FACT_CHECK') {
    return {
      tone: 'neutral',
      badge: 'No Claims Extracted',
      headline: 'No Checkable Factual Claims Found',
      summary:
        'This submission did not contain extractable factual statements to check against outside sources. Publisher transparency and writing tone are still shown.',
      scoreLabel: 'N/A – Insufficient Claims'
    };
  }

  if (contradicted > 0 || (score !== null && score < 45)) {
    return {
      tone: 'danger',
      badge: 'Be Careful',
      headline: contradicted > 0 ? 'Conflicting or Disputed Claims Found' : 'Low Verification & Transparency Coverage',
      summary:
        contradicted > 0
          ? `${contradicted} factual claim${contradicted > 1 ? 's' : ''} conflicted with independent reporting or fact-checks. Verify before trusting or sharing.`
          : 'This article scored low on independent verification and transparency. Double-check before sharing.',
      scoreLabel: 'Low Trust'
    };
  }

  if ((score >= 70 || (report.domain === 'direct-input' && score >= 65 && totalCount === verifiedCount)) && verifiedCount >= 1 && mixed === 0) {
    return {
      tone: 'good',
      badge: 'Likely Trustworthy',
      headline: 'Backed by Independent Reporting',
      summary: `${verifiedCount} of ${totalCount} checked claim${totalCount === 1 ? '' : 's'} ${verifiedCount === 1 ? 'was' : 'were'} confirmed by independent news or official records with transparent publishing info.`,
      scoreLabel: 'High Trust'
    };
  }

  if (verifiedCount > 0 || quotes > 0 || predictions > 0 || widelyReported > 0 || mixed > 0) {
    const quotesOnly = quotes > 0 && verifiedCount === 0;
    return {
      tone: 'caution',
      badge: 'Partially Verified',
      headline:
        quotesOnly
          ? 'Reported Quotes / Warnings — Substance Unverified'
          : predictions > 0 && verifiedCount === 0
            ? 'Reported Warning / Speculative Claims'
            : 'Some Claims Confirmed, Others Need Proof',
      summary:
        quotesOnly
          ? `Quotes confirmed: ${quotesConfirmed} of ${quotes} in independent outlets, while the underlying claims remain speculative or unverified.`
          : predictions > 0 && verifiedCount === 0
            ? 'News outlets confirm the warning was reported, but future predictions cannot be scored as factual truth.'
            : `${verifiedCount} of ${totalCount} claims confirmed; remaining statements are quotes, predictions, or need more proof.`,
      scoreLabel: 'Moderate Trust'
    };
  }

  return {
    tone: 'neutral',
    badge: 'Not Enough Proof',
    headline: 'Could Not Confirm Claims Yet',
    summary:
      'Searched news and knowledge archives did not find enough independent evidence to confirm or dispute this story yet.',
    scoreLabel: 'Unconfirmed'
  };
}

export function getPublisherInfo(score = 70, domainTransparency = {}) {
  const missingAuthor = Boolean(domainTransparency?.missingAuthor);
  if (score >= 85 && !missingAuthor) {
    return {
      label: 'Clear & Transparent',
      description: 'HTTPS active, author listed, publish date present, and recognized publisher.'
    };
  }
  if (score >= 60) {
    return {
      label: missingAuthor ? 'Author Missing' : 'Mostly Transparent',
      description: missingAuthor
        ? 'Recognized site with HTTPS/date, but points were deducted because no author is listed.'
        : 'Most publisher details are visible, with minor transparency items missing.'
    };
  }
  return {
    label: 'Low Transparency',
    description: 'Significant transparency details are missing (author, date, policies, or reputation).'
  };
}

export function getToneInfo(clickbaitScore = 0) {
  if (clickbaitScore <= 30) {
    return {
      label: 'Calm & Factual',
      risk: 'Low Clickbait',
      description: 'Measured reporting language with low sensationalism.'
    };
  }
  if (clickbaitScore <= 60) {
    return {
      label: 'Slightly Dramatic',
      risk: 'Medium Clickbait',
      description: 'Uses some emotional, alarming, or dramatic phrasing.'
    };
  }
  return {
    label: 'Clickbait Warning',
    risk: 'High Clickbait',
    description: 'Heavy exaggerated or sensational wording detected.'
  };
}

/**
 * Clean HTML tags (<a href=...>, <font>, etc.) and HTML entities (&#039;, &quot;)
 */
export function sanitizeDisplayText(raw = '') {
  if (!raw) return '';
  let text = String(raw).replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, '$1');
  for (let i = 0; i < 2; i++) {
    text = text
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
  return text
    .replace(/<[^>]*>?/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
