/**
 * Claim Extractor, Classifier & Importance Ranker (English & Gujarati + non-English detection)
 * Tags claims as Fact | Quote | Prediction | Opinion and filters out low-importance background.
 */

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'that', 'with', 'this', 'from', 'have', 'has', 'had', 'were',
  'was', 'are', 'will', 'would', 'could', 'should', 'about', 'their', 'there', 'which',
  'when', 'what', 'while', 'where', 'they', 'them', 'been', 'into', 'more', 'than',
  'some', 'such', 'said', 'says', 'also', 'many', 'most', 'very', 'just', 'over',
  'such', 'only', 'after', 'before', 'between', 'under', 'during', 'through'
]);

// Detect English, Gujarati, or flag other non-English scripts cleanly
export function detectLanguage(text = '') {
  const sample = String(text || '');
  const gujaratiMatches = sample.match(/[\u0A80-\u0AFF]/g);
  if (gujaratiMatches && gujaratiMatches.length > 10) return 'gu';

  const nonLatinMatches = sample.match(/[\u0900-\u097F\u0600-\u06FF\u0400-\u04FF\u4E00-\u9FFF\u3040-\u30FF\uAC00-\uD7AF]/g);
  const latinMatches = sample.match(/[A-Za-z]/g);
  if (nonLatinMatches && nonLatinMatches.length > 25 && (!latinMatches || nonLatinMatches.length > latinMatches.length * 0.4)) {
    return 'other';
  }
  return 'en';
}

const GUJARATI_TRANSLATION_MAP = {
  'સરકાર': 'government',
  'ગુજરાત': 'Gujarat',
  'અમદાવાદ': 'Ahmedabad',
  'સુરત': 'Surat',
  'વડાપ્રધાન': 'Prime Minister',
  'મોદી': 'Modi',
  'પોલીસ': 'police',
  'કોર્ટ': 'court',
  'સુપ્રીમ કોર્ટ': 'Supreme Court',
  'ચૂંટણી': 'election',
  'બજેટ': 'budget',
  'કોરોના': 'coronavirus COVID-19',
  'રસી': 'vaccine',
  'સાયક્લોન': 'cyclone',
  'વાવાઝોડું': 'cyclone storm',
  'આરોગ્ય': 'health',
  'શિક્ષણ': 'education',
  'વિદ્યાર્થી': 'student',
  'ભારત': 'India',
  'ઇસરો': 'ISRO',
  'નિધન': 'death passed away',
  'લાખ': 'lakh',
  'કરોડ': 'crore'
};

export function buildSearchQueryForGujarati(claimText) {
  const englishQuery = [];
  for (const [gu, en] of Object.entries(GUJARATI_TRANSLATION_MAP)) {
    if (claimText.includes(gu)) {
      englishQuery.push(en);
    }
  }
  const alphanumeric = claimText.match(/[A-Za-z0-9]+/g);
  if (alphanumeric) {
    englishQuery.push(...alphanumeric);
  }
  return englishQuery.length > 0 ? englishQuery.join(' ') : claimText;
}

/**
 * Detects if a sentence attributes speech/claims/warnings to a speaker or source
 * without falsely flagging non-speech idioms ("claimed the lives of 37 people", "claimed responsibility").
 */
export function detectAttribution(sentence = '') {
  const s = String(sentence || '').trim();
  const hasQuoteMarks = /[“"'][^“"']{8,}[”"']/.test(s);

  // Exclude non-speech idioms of "claim" (loss of life, victory, titles, compensation)
  const nonSpeechClaimIdiom = /\b(?:has\s+|have\s+|had\s+)?claim(?:ed|s|ing)?\s+(?:the\s+)?(?:lives?|victims?|responsibility|victory|credit|titles?|medals?|awards?|compensation|insurance|spot|berth)\b/i.test(s);

  const sanitizedForSpeech = nonSpeechClaimIdiom
    ? s.replace(/\b(?:has\s+|have\s+|had\s+)?claim(?:ed|s|ing)?\s+(?:the\s+)?(?:lives?|victims?|responsibility|victory|credit|titles?|medals?|awards?|compensation|insurance|spot|berth)\b/gi, ' ')
    : s;

  const speechVerbPattern = /\b(warned|warns|claimed\s+that|claims\s+that|said\s+(?:that|in\s+a\s+statement)|says|stated|told|explained|added|insisted|estimated|according to|alleged\s+that|predicted|predicts|argued|argues|wrote)\b/i;
  const namedSpeakerSaid = /(?:^|,)\s*(?:[A-Z][A-Za-z.\-']+(?:\s+[A-Z][A-Za-z.\-']+){0,3}|(?:the\s+)?(?:State|Central|Federal|Union)?\s*(?:government|police|ministry|commission|panel|court|spokesperson))\s+(?:said|says|stated|warned|warns|claimed|claims|announced|told)\b/;
  const hasAttrVerb = speechVerbPattern.test(sanitizedForSpeech) || namedSpeakerSaid.test(sanitizedForSpeech);

  let speaker = null;
  const speakerMatch = s.match(/^([A-Z][A-Za-z.\-']+(?:\s+[A-Z][A-Za-z.\-']+){0,3})\s+(?:warned|warns|said|says|claimed|claims|stated|told|explained|added|estimated)/);
  if (speakerMatch) {
    speaker = speakerMatch[1].trim();
  } else {
    const postVerbSpeaker = s.match(/\b(?:said|stated|told|explained)\s+([A-Z][A-Za-z.\-']+(?:\s+[A-Z][A-Za-z.\-']+){0,3})(?:,|\s|$)/);
    const govOrOrgSpeaker = s.match(/\b((?:the\s+)?(?:[A-Z][a-z]+\s+)?(?:State\s+government|Central\s+government|Federal\s+government|government|Police|Ministry|Commission|WHO|UN|ISRO|OpenAI|Anthropic|Meta|Google|Microsoft|White House|Excise Minister\s+[A-Z][A-Za-z.\s']+?))\s+(?:said|stated|announced|told|warned|explained)/i);
    if (govOrOrgSpeaker) {
      speaker = govOrOrgSpeaker[1].replace(/^the\s+/i, '').trim();
    } else if (postVerbSpeaker && !/^(?:that|in|on|at|to|by|for)$/i.test(postVerbSpeaker[1])) {
      speaker = postVerbSpeaker[1].trim();
    }
  }

  return {
    hasAttribution: hasQuoteMarks || hasAttrVerb,
    hasQuoteMarks,
    speaker
  };
}

/**
 * Classifies claim into one of: Fact | Quote | Prediction | Opinion
 * with optional claimSubType (Historical | Factual | Analysis / Commentary | Subjective Opinion)
 */
export function classifyClaimType(sentence = '', articleMeta = {}) {
  const s = sentence.trim();
  const attr = detectAttribution(s);
  const isOpinionContext = Boolean(articleMeta.isOpinionPiece);

  // 1. Quote: any sentence with quotation marks or attribution words (said, says, warned, claimed, etc.)
  if (attr.hasAttribution) {
    return { claimType: 'Quote', claimSubType: 'Quotation', ...attr };
  }

  // 2. Prediction vs. Verifiable Scheduled Announcements & Historical Outcomes
  const historicalAnnouncementOrPastEvent =
    /\b(?:in|during)\s+(?:19\d\d|20\d\d)\b/i.test(s) ||
    /\b(?:last\s+(?:year|month|week)|earlier\s+(?:this\s+year|this\s+month)|(?:months?|years?)\s+ago|previously\s+(?:announced|scheduled|slated|planned)|originally\s+(?:scheduled|slated|planned)|had\s+(?:announced|promised|scheduled|planned))\b/i.test(s) ||
    /\b(?:took\s+place|occurred|went\s+ahead|as\s+scheduled|was\s+postponed|was\s+cancelled|was\s+canceled|missed\s+(?:its|the)\s+deadline|failed\s+to\s+(?:materialize|meet))\b/i.test(s);

  const hasForecastUncertaintyCue =
    /\b(?:could|may|might|likely|unlikely|predicts?|forecast|projected\s+to|estimated\s+the\s+probability|coin\s+flip|high\s+risk|at\s+risk|looking\s+increasingly|could\s+take\s+over|may\s+become)\b/i.test(s);

  const verifiableScheduleOrAnnouncement =
    !hasForecastUncertaintyCue &&
    (/\b(?:(?:is|are|was|were)\s+scheduled\s+(?:to|for|on)|slated\s+(?:to|for|on)|earmarked\s+for|set\s+to\s+(?:begin|start|open|launch|host|convene|take\s+place|vote|meet|release|inaugurate|submit))\b/i.test(s) ||
      /\bwill\s+(?:be\s+(?:held|hosted|inaugurated|opened|launched|released|enacted|concluded|convened|submitted|implemented|introduced)|take\s+place|begin|start|open|convene|meet|vote|resume|launch|submit|host|take\s+effect|come\s+into\s+effect)\b/i.test(s));

  const hasRetrospectiveSpan =
    /\b(?:suffered|recorded|posted|reported|experienced|saw|hit|reached|highest|lowest|largest|biggest|smallest|worst|best|first\s+time)\b[^.!?]{0,40}\bin\s+\d+\s+(?:days?|weeks?|months?|years?|decades?)\b/i.test(s);

  const predictionPattern = /\b(could take over|may be months|months away|within the next \d+|high risk of|may become a (?:likely|common)|likely cause of deaths soon|estimated the probability|coin flip of|may put .* at risk|will be|will look to|will try to|will face|will take on|will cause|predicts?|forecast|projected to|soon become|looking increasingly (?:likely|unlikely)|head to a tie-?breaker|on the cusp of|needs (?:one|two|just [\d.]+|[a-z]+ more) (?:win|wins|century|centuries|point|points|goal|goals) to)\b/i;
  const futureHorizonMatch =
    !hasRetrospectiveSpan &&
    /\b(?:will|would|could|may|might|expected\s+to|projected\s+to|likely\s+to)\b[^.!?]{0,45}\b(?:in|within)\s+\d+\s+(?:months?|years?)\b/i.test(s);
  const modalSpeculation =
    /\b(could|may|might|would|will)\b/i.test(s) &&
    /\b(take over|kill|end humanity|extinction|die|catastrophic|high risk|at risk|fluctuate|soon become|help him|only help|future|predicts?|forecast(?:ed)?)\b/i.test(s);

  if (verifiableScheduleOrAnnouncement && !historicalAnnouncementOrPastEvent) {
    return { claimType: 'Fact', claimSubType: 'Scheduled Announcement / Plan', ...attr };
  }

  if ((predictionPattern.test(s) || futureHorizonMatch || modalSpeculation) && !historicalAnnouncementOrPastEvent) {
    return { claimType: 'Prediction', claimSubType: 'Prediction / Forecast', ...attr };
  }

  // 3. Verifiable factual, statistical, ranking, award & regulatory guards
  const hasHardEmpiricalFact =
    /\b(?:\d+-\d+|ended in a draw|in \d+ moves|best-of-\d+|signed|enacted|passed|approved|launched|elected|appointed|convicted|sentenced|acquired|merged)\b/i.test(s) ||
    (/\b(?:19\d\d|20\d\d|\d+(?:\.\d+)?%|\$\d+|₹\d+)\b/.test(s) &&
      /\b(?:won|lost|beat|defeated|broke|overtook|announced|published|reported|died|resigned|recorded|posted|ranked|rated|named|declared|awarded|honored|honoured|suffered|recalled|mandated|ordered|filed)\b/i.test(s));

  const hasVerifiableRankingOrAward =
    /\b(?:officially\s+(?:named|declared|ranked|designated|recognized|recognised|awarded|honored|honoured|voted|rated|certified|listed|crowned)|(?:ranked|rated|voted|named|declared|awarded|honored|honoured|designated|selected|crowned)\s+(?:the\s+)?(?:#\d+|number\s+one|no\.\s*1|first|top|best|worst|most)|(?:recorded|posted|suffered|experienced|reported|set|broke)\s+(?:its|their|the|a)?\s*(?:best|worst)\b|won\s+(?:the\s+)?(?:best\s+[a-z]+|award|prize|medal|title|championship)|best[\s-]selling\b|worst[\s-]performing\b)/i.test(s) ||
    /\b(?:best|worst)\b[^.!?]{0,45}\b(?:in|since)\s+(?:history|on\s+record|\d+\s+(?:years?|months?|decades?)|19\d\d|20\d\d)\b/i.test(s);

  const hasRegulatoryDuty =
    /\b(?:must|required\s+to)\s+(?:recall|disclose|report|file|comply|submit|notify|maintain|publish|verify)\b/i.test(s) &&
    /\b(?:under|pursuant|law|rules?|regulations?|agency|fda|sec|rbi|faa|ministry|federal|court|order)\b/i.test(s);

  // 4. Genuine Subjective Opinion / Normative Commentary
  const explicitPersonalOpinionPattern =
    /\b(i think|i believe|i feel|in my opinion|in my view|in our opinion|in our view|we believe|it seems to me|personally)\b/i;
  const normativeModalPattern = /\b(should|must|ought to|deserves)\b/i;
  const evaluativeAdjectivePattern = /\b(best|worst|overrated|underrated|unfair|disgrace|brilliant|terrible|horrible)\b/i;
  const analysisCommentaryPattern =
    /\b(to be fair|unwise|potentially|understandable|nice surprise|evident that|looking increasingly|turned the tables|right defence|finest chance|should encourage|could not convert)\b/i;

  const isExplicitPersonal = explicitPersonalOpinionPattern.test(s);
  const isBareNormativeOrEvaluative =
    (normativeModalPattern.test(s) && !hasRegulatoryDuty) ||
    (evaluativeAdjectivePattern.test(s) && !hasVerifiableRankingOrAward);
  const isCommentary = analysisCommentaryPattern.test(s) || isOpinionContext;

  if (isExplicitPersonal || ((isBareNormativeOrEvaluative || isCommentary) && !hasHardEmpiricalFact && !hasVerifiableRankingOrAward)) {
    const subType = analysisCommentaryPattern.test(s) ? 'Analysis / Commentary' : 'Subjective Opinion';
    return { claimType: 'Opinion', claimSubType: subType, ...attr };
  }

  // 5. Fact (distinguish Historical vs Current/Recent Factual assertion)
  const refDate = articleMeta.referenceNowIso ? new Date(articleMeta.referenceNowIso) : new Date();
  const currentYear = Number.isNaN(refDate.getTime()) ? new Date().getFullYear() : refDate.getFullYear();
  const years = (s.match(/\b(?:19\d\d|20\d\d)\b/g) || []).map(Number);
  const isHistorical = years.some(y => y < currentYear - 1);
  return {
    claimType: 'Fact',
    claimSubType: isHistorical ? 'Historical Claim' : 'Verifiable Factual Claim',
    ...attr
  };
}

function tokenizeContent(text = '') {
  return text
    .toLowerCase()
    .replace(/[^\w\s\u0A80-\u0AFF]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length > 3 && !STOP_WORDS.has(w));
}

function tokenOverlapRatio(aTokens, bSet) {
  if (!aTokens.length || !bSet.size) return 0;
  let hits = 0;
  for (const t of aTokens) {
    if (bSet.has(t)) hits++;
  }
  return hits / Math.min(aTokens.length, bSet.size);
}

const CASE_SENSITIVE_ACRONYMS = /\b(?:WHO|UN|ISRO|NATO|EU|IMF|RBI|SEBI|FDA|CDC|NASA|FIFA|ICC|IOC|BCCI|FIDE|ATP|WTA|NFL|NBA|UK|US|USA|UAE|GDP|IPO|AI)\b/;

const MULTI_DOMAIN_FACT_SIGNALS =
  /\b(won|lost|defeated|beat|drew|drawn|ended in a draw|finished\s+\d+(?:st|nd|rd|th)|tied|led|leads|trails|retained|clinched|qualified|eliminated|scored|championship|tournament|grand prix|world cup|semi-?final|final|quarter-?final|standings|best-of-\d+|tie-?breaker|equalise|elected|voted|passed|enacted|vetoed|resigned|appointed|appoints|constituted|constitutes|notified|notifies|mandated|tasked with|chairmanship|ordered|orders|sworn in|parliament|congress|senate|supreme court|high court|commission|committee|judicial|inquiry|probe|legislation|treaty|sanctions|minister|president|prime minister|election|ballot|launched|orbit|discovered|sequenced|approved|trial|clinical|study|researchers|scientists|published|detected|diagnosed|outbreak|vaccine|mission|satellite|spacecraft|patent|acquired|merged|invested|revenue|profit|loss|inflation|interest rate|repo rate|shares|valuation|quarterly|exports|imports|tariff|bankruptcy|layoffs|funding|arrested|arrests|detained|charged|convicted|sentenced|indicted|acquitted|seized|sealed|raided|raids|registered|notices|collected|forensic|laboratory|toxicology|autopsy|samples|deceased|hospitalised|hospitalized|died|deaths|death toll|bandh|protest|investigating|earthquake|flood|evacuated|ceasefire|airstrike|summit|grossed|box office|awarded|nominated|premiered|festival|confirmed|announced|banned|signed|reported|found|stated|declared|warned|warns|claimed|claims|said|says|estimated|government|court|police|ministry|maintained|crime branch)\b/i;

function cleanLeadingMetadata(sentence = '') {
  return String(sentence || '')
    .replace(/^(?:updated|published|posted|last\s+updated)\s*[-–:|]\s*(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2},?\s+\d{4}(?:\s+\d{1,2}:\d{2}\s*(?:am|pm)?\s*(?:ist|utc|gmt|est|pst)?)?(?:\s*[-–|:]\s*[A-Z]{2,20})?\s*/i, '')
    .replace(/^(?:[^.!?\n]{0,35}\s*[-–|]\s*)?(?:file\s*\|\s*)?(?:photo|image|picture)\s*(?:credit|courtesy|by)\s*:\s*[A-Za-z0-9.&/\s-]{1,40}(?:\s*[-–|])?\s*/i, '')
    .replace(/^(?:[^.!?\n]{0,35}\s*[-–|]\s*)?\bcredit\s*:\s*[A-Z0-9][A-Z0-9.&/-]{1,20}(?:\s+[A-Z0-9.&/-]{1,20}){0,3}(?:\s*[-–|])?\s*/, '')
    .replace(/\s*(?:file\s*\|\s*)?(?:(?:photo|image|picture)\s*)?(?:credit|courtesy)\s*:\s*[A-Za-z0-9.&/\s-]{1,40}$/i, '')
    .trim();
}

function isMetadataOrNotationNoise(sentence = '') {
  const s = sentence.trim();
  if (!s) return true;
  if (/^(?:updated|published|posted|modified)(?:\s+on)?\s*[-–:|]/i.test(s)) return true;
  if (/\b(?:terms of use|privacy policy|code of ethics|print ad rates|rss feeds|share via copy link)\b/i.test(s)) return true;
  if (/\b(?:stay up to date with our|sent every weekday morning|subscribe to our newsletter|sign up for the .*newsletter)\b/i.test(s)) return true;
  if (/^(?:file\s*\|\s*)?(?:photo|image|picture)\s*(?:credit|courtesy|by)\s*:/i.test(s)) return true;
  if (/(?:file\s*\|\s*)?(?:photo|image|picture)\s*(?:credit|courtesy)\s*:/i.test(s)) return true;
  if (/\bcredit\s*:\s*[A-Z0-9][A-Z0-9.&/-]{1,25}/.test(s)) return true;
  if (/^(?:the moves:|game\s+\d+:.*?\d+\.[a-z0-9])/i.test(s)) return true;
  if (/^(?:you don[’']?t have any active subscription|subscribed with another email|account subscription benefits|comments have to be in english|terms\s*(?:&|and)\s*conditions)/i.test(s)) return true;
  // Dense notation/scorecard line (e.g. >= 30% move/number tokens)
  const tokens = s.split(/\s+/);
  const notationCount = tokens.filter(t => /^\d+\.(?:[A-Za-z]|[.\d-])|^[KQRBN][a-h1-8x+#=]+$|^\d+(?:\.\d+)?-\d+(?:\.\d+)?$/.test(t)).length;
  if (tokens.length >= 6 && notationCount / tokens.length >= 0.3) return true;
  return false;
}

/**
 * Filter out boilerplate, short fragments, notation, and author bios
 */
function isCandidateSentence(sentence) {
  const clean = sentence.trim();
  if (clean.length < 28 || clean.length > 340) return false;
  if (clean.endsWith('?')) return false;
  if (/^(click|subscribe|share this|follow us|read more|sign up|leave a comment|summarize|summarise)/i.test(clean)) return false;
  if (/\bloves to keep an eye on\b|\bwhen not working around\b/i.test(clean)) return false;
  if (isMetadataOrNotationNoise(clean)) return false;

  const hasQuantSignal = /\b(19\d\d|20\d\d|\d+(?:\.\d+)?%|\$\d+|₹\d+|\d+-\d+|game\s+\d+|round\s+\d+|(?:two|three|four|five)-point|\d+\s*(?:crore|lakh|million|billion|percent|months?|years?|deaths|cases|points?|moves?|goals?|runs?|wickets?|wins?|games?))\b/i.test(clean);
  const hasDomainSignal = MULTI_DOMAIN_FACT_SIGNALS.test(clean);
  const hasAcronym = CASE_SENSITIVE_ACRONYMS.test(clean);
  const hasGujarati = /[\u0A80-\u0AFF]/.test(clean);
  const startsWithPronoun = /^(?:he|she|it|they|this|that|these|those)\b/i.test(clean);
  const namedEntities = (clean.match(/\b[A-Z][a-z]{2,}(?:\s+[A-Z][a-z]{2,})?/g) || []).length;
  const hasGeneralEntityFact = !startsWithPronoun && namedEntities >= 2 && /\b(in|at|on|against|between|from|to|with|for|by|under|over)\b/i.test(clean);

  return hasQuantSignal || hasDomainSignal || hasAcronym || hasGujarati || hasGeneralEntityFact;
}

/**
 * Splits mixed opinion + verifiable fact sentences into atomic factual clauses when separable cleanly
 */
function extractTestableClausesFromMixedSentences(rawSentences = []) {
  const out = [];
  for (const orig of rawSentences) {
    const s = cleanLeadingMetadata(orig);
    if (s.length < 25 || isMetadataOrNotationNoise(s)) continue;

    // Check if sentence combines commentary and an empirical clause across ", but " / ", though " / "; "
    const parts = s.split(/\s*(?:;\s+|,\s*(?:but|yet|while|although|though)\s+)\s*/i);
    if (parts.length >= 2) {
      let splitUsed = false;
      for (const p of parts) {
        const trimmed = p.trim();
        if (trimmed.length >= 26 && isCandidateSentence(trimmed)) {
          const m = classifyClaimType(trimmed, {});
          if (m.claimType === 'Fact' || m.claimType === 'Quote') {
            out.push({ sentence: trimmed, fromMixed: true });
            splitUsed = true;
          }
        }
      }
      if (splitUsed) continue;
    }

    out.push({ sentence: s, fromMixed: false });
  }
  return out;
}

/**
 * Scores importance of a sentence to the article's central thesis (drops tail background trivia)
 */
function scoreCentralImportance(sentence, idx, totalSentences, headlineTokensSet, claimType = 'Fact') {
  const lower = sentence.toLowerCase().trim();
  let score = 40;

  // 1. Headline topic overlap
  const tokens = tokenizeContent(sentence);
  let headlineHits = 0;
  for (const t of tokens) {
    if (headlineTokensSet.has(t)) headlineHits++;
  }
  score += Math.min(45, headlineHits * 15);

  // 2. Position weighting (lead paragraphs = central; tail paragraphs = background in long articles)
  const relPos = totalSentences > 0 ? idx / totalSentences : 0;
  if (relPos <= 0.35) score += 25;
  else if (relPos <= 0.65) score += 8;
  else score -= totalSentences <= 8 ? 5 : 22;

  // 3. Background / aside / dependent clause penalties (do not heavily penalize "Meanwhile" when concrete action appears)
  if (/^(though|although|previously|earlier|back in|his warning comes amid|this is not the first time|those leading|while many)\b/i.test(lower)) {
    score -= 40;
  } else if (/^meanwhile\b/i.test(lower)) {
    const hasConcreteAction = /\b(sealed|arrested|detained|collected|forensic|registered|appointed|constituted|signed|passed|launched|acquired)\b/i.test(lower);
    score -= hasConcreteAction ? 8 : 35;
  }
  if (/^(though|while|and|but|then|to be fair)\b/i.test(lower)) {
    score -= 18;
  }

  // 4. Prioritize concrete verifiable Fact/Quote claims ahead of Prediction/Opinion and minor interviewee quotes
  if (claimType === 'Opinion' || claimType === 'Prediction') {
    score -= 48;
  } else if (claimType === 'Fact' || claimType === 'Quote') {
    const isGenericStatementRecap = /\b(?:confirmed|stated|said)\s+the\s+(?:review|matter|development)\s+in\s+a\s+statement\b/i.test(lower);
    if (!isGenericStatementRecap && /\b(\d+-\d+|game\s+\d+|ended in a draw|(?:two|three|\d+)-point lead|percent|%|19\d\d|20\d\d|\$\d+|₹\d+|signed|passed|launched|elected|convicted|won|defeated|beat|retired|retirement|overtook|announced|constituted|appointed|sealed|arrests?|collected|samples|forensic|laboratory|ordered\s+closed|cases were registered|deceased|death toll|formed|merged|merger|valuation|filing|disarm)\b/i.test(lower)) {
      score += 24;
    }
    if (claimType === 'Quote') {
      // Keep central attributed declarations high when they overlap the headline, without letting minor interviewee quotes crowd out verifiable facts
      score += isGenericStatementRecap ? -15 : headlineHits >= 2 ? 12 : 2;
    }
  }
  if (/^(?:he|she|it|they|this|that)\b/i.test(lower)) {
    score -= 18;
  }

  // 5. Primary venue / event / concrete data bonus
  if (/\b(speaking at|lectures|hosted by|percent|%|in september|estimated|probability)\b/i.test(lower)) {
    score += 12;
  }

  return score;
}

/**
 * Extracts verification findings from a fact-check article (never treating the debunked viral rumor as asserted by the fact-checker)
 */
function extractFactCheckFindings(rawSentences = []) {
  const findings = [];
  const seen = new Set();

  const viralRumorIntro = /\b(?:being shared with a claim|shared with a similar claim|with the claim that|posted the same video with identical claims|is going viral across social media|garnered around)\b/i;
  const footerBoilerplate = /\b(?:runs on reader support|commitment to accuracy|all rights reserved|pravda media|licensed under cc|intern at alt news|a post shared by)\b/i;
  const findingSignals = /\b(reverse image search|came across|interview|clarified that|behind-the-scenes|thus,|therefore,|false and misleading|scripted|public awareness drama|official statement|confirmed|verified|fact-check|found that)\b/i;

  for (let i = 0; i < rawSentences.length; i++) {
    const s = rawSentences[i];
    if (s.length < 30 || s.length > 340) continue;
    if (footerBoilerplate.test(s)) continue;
    if (viralRumorIntro.test(s)) continue; // Never treat viral rumor recap as fact-checker's own claim
    if (!findingSignals.test(s)) continue;

    const norm = s.toLowerCase();
    if (seen.has(norm)) continue;
    seen.add(norm);

    const lang = detectLanguage(s);
    const meta = classifyClaimType(s, {});
    findings.push({
      id: `clm_${findings.length + 1}`,
      text: s,
      isHeadline: false,
      isFactCheckFinding: true,
      claimRole: 'Verification Finding',
      claimType: meta.claimType,
      hasAttribution: meta.hasAttribution,
      hasQuoteMarks: meta.hasQuoteMarks,
      speaker: meta.speaker,
      importanceScore: 90 - findings.length * 5,
      importanceRole: 'Verification Finding',
      originalLanguage: lang,
      searchQuery: s.replace(/^(thus|therefore|simultaneously|in the video),?\s*/i, '').slice(0, 140),
      englishTranslation: lang === 'gu' ? buildSearchQueryForGujarati(s) : null,
      offsetSentenceIndex: i
    });

    if (findings.length >= 4) break;
  }

  return findings;
}

/**
 * Extracts 3 to 5 ranked, typed central claims from article text
 */
export function extractClaims(bodyText = '', headline = '', language = 'en', articleMeta = {}) {
  const cleanBody = String(bodyText || '').trim();
  const cleanHeadline = String(headline || '').trim();

  // Preserve paragraph boundaries first (handles unpunctuated headlines/captions), then split sentences including digit-led sentences
  const rawParagraphs = cleanBody
    .split(/\n+/)
    .map(p => p.replace(/\s+/g, ' ').trim())
    .filter(p => p.length > 15 && !/^(?:file\s*\|\s*)?(?:photo|image|picture)\s*(?:credit|courtesy|by)\s*:/i.test(p));

  const rawSentences = [];
  for (const para of rawParagraphs) {
    // Drop whole-paragraph photo/caption lines ending with Photo/Image Credit
    if (/(?:file\s*\|\s*)?(?:photo|image|picture)\s*(?:credit|courtesy)\s*:/i.test(para)) {
      const cleaned = cleanLeadingMetadata(para);
      if (cleaned === para || /\b(?:stand|stands|standing|posing|seen in)\b/i.test(para)) continue;
    }
    const splitPara = para
      .replace(/([.!?।])\s+(?=[A-Z0-9“"'\u0A80-\u0AFF])/g, '$1|SPLIT|')
      .split('|SPLIT|')
      .map(s => s.trim())
      .filter(s => s.length > 20);
    rawSentences.push(...splitPara);
  }

  // For FACT_CHECK articles: extract only verification findings & conclusions (never the viral rumor being debunked)
  if (articleMeta.isFactCheckArticle || articleMeta.articleType === 'FACT_CHECK') {
    const fcFindings = extractFactCheckFindings(rawSentences);
    if (fcFindings.length > 0) return fcFindings;
  }

  const headlineTokens = tokenizeContent(cleanHeadline);
  const headlineSet = new Set(headlineTokens);

  const selected = [];
  const seenNormalized = [];

  // 1. Headline / direct short-claim extraction (allow concise 10+ char claims with >= 3 words)
  if (cleanHeadline.length >= 10 && (cleanHeadline.length > 15 || cleanHeadline.split(/\s+/).length >= 3)) {
    const lang = detectLanguage(cleanHeadline);
    const meta = classifyClaimType(cleanHeadline, articleMeta);
    selected.push({
      id: 'clm_0',
      text: cleanHeadline,
      isHeadline: true,
      claimType: meta.claimType,
      claimSubType: meta.claimSubType || meta.claimType,
      hasAttribution: meta.hasAttribution,
      hasQuoteMarks: meta.hasQuoteMarks,
      speaker: meta.speaker,
      importanceScore: 100,
      importanceRole: 'Headline Claim',
      originalLanguage: lang,
      searchQuery: lang === 'gu' ? buildSearchQueryForGujarati(cleanHeadline) : cleanHeadline.slice(0, 140),
      englishTranslation: lang === 'gu' ? buildSearchQueryForGujarati(cleanHeadline) : null
    });
    seenNormalized.push(tokenizeContent(cleanHeadline));
  }

  // 2. Clean metadata, split mixed fact+opinion clauses, and score candidate sentences
  const processedClauses = extractTestableClausesFromMixedSentences(rawSentences);
  const scoredCandidates = [];
  for (let i = 0; i < processedClauses.length; i++) {
    const { sentence: s, fromMixed } = processedClauses[i];
    if (!isCandidateSentence(s)) continue;
    if (cleanHeadline && s.toLowerCase() === cleanHeadline.toLowerCase()) continue;

    const meta = classifyClaimType(s, articleMeta);
    const imp = scoreCentralImportance(s, i, processedClauses.length, headlineSet, meta.claimType);
    const lang = detectLanguage(s);

    scoredCandidates.push({
      sentence: s,
      idx: i,
      fromMixed,
      importanceScore: imp,
      lang,
      meta,
      tokens: tokenizeContent(s)
    });
  }

  // Sort by highest importance to article's main point
  scoredCandidates.sort((a, b) => b.importanceScore - a.importanceScore);

  for (const cand of scoredCandidates) {
    // Skip clearly low-importance background context unless we have fewer than 3 claims total
    if (cand.importanceScore < 20 && selected.length >= 3) continue;

    // Deduplicate near-identical paraphrases (e.g. lead sentence repeating exact headline)
    const isDuplicate = seenNormalized.some(prevTokens => {
      const prevSet = new Set(prevTokens);
      return tokenOverlapRatio(cand.tokens, prevSet) >= 0.72;
    });
    if (isDuplicate && selected.length >= 2) continue;

    let searchQuery = cand.sentence;
    if (cand.lang === 'gu') {
      searchQuery = buildSearchQueryForGujarati(cand.sentence);
    } else {
      searchQuery = cand.sentence
        .replace(/^(according to reports|sources say|officials stated that|as per reports),?\s*/i, '')
        .slice(0, 150);
    }

    selected.push({
      id: `clm_${selected.length + 1}`,
      text: cand.sentence,
      isHeadline: false,
      extractedFromMixedSentence: Boolean(cand.fromMixed),
      claimType: cand.meta.claimType,
      claimSubType: cand.meta.claimSubType || cand.meta.claimType,
      hasAttribution: cand.meta.hasAttribution,
      hasQuoteMarks: cand.meta.hasQuoteMarks,
      speaker: cand.meta.speaker,
      importanceScore: cand.importanceScore,
      importanceRole: cand.importanceScore >= 60 ? 'Primary Claim' : 'Supporting Detail',
      originalLanguage: cand.lang,
      searchQuery: searchQuery.trim(),
      englishTranslation: cand.lang === 'gu' ? buildSearchQueryForGujarati(cand.sentence) : null,
      offsetSentenceIndex: cand.idx
    });
    seenNormalized.push(cand.tokens);

    if (selected.length >= 5) break;
  }

  // Fallback if fewer than 1 sentence matched heuristics
  if (selected.length === 0 && rawSentences.length > 0) {
    const first = rawSentences[0];
    const meta = classifyClaimType(first, articleMeta);
    selected.push({
      id: 'clm_1',
      text: first,
      isHeadline: false,
      claimType: meta.claimType,
      hasAttribution: meta.hasAttribution,
      hasQuoteMarks: meta.hasQuoteMarks,
      speaker: meta.speaker,
      importanceScore: 50,
      importanceRole: 'Primary Claim',
      originalLanguage: detectLanguage(first),
      searchQuery: first.slice(0, 120),
      englishTranslation: null
    });
  }

  return selected;
}
