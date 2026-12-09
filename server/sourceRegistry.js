/**
 * VeriScope Source Registry
 * Curated registry of verified Indian television, digital news, national newspapers,
 * regional Gujarati outlets, international fact-checkers, wire syndicates, and official portals.
 */

export const SOURCE_REGISTRY = [
  // ── Indian Television & Digital News Sources ──────────────────
  { id: 'src_republic', name: 'Republic World', domain: 'republicworld.com', category: 'TV & Digital News', reliabilityTier: 'Mainstream', outletTier: 'major', sourceWeight: 1.0, searchMethod: 'News RSS / Live Index' },
  { id: 'src_indiatoday', name: 'India Today', domain: 'indiatoday.in', category: 'TV & Digital News', reliabilityTier: 'Mainstream', outletTier: 'major', sourceWeight: 1.15, searchMethod: 'News RSS / Live Index' },
  { id: 'src_aajtak', name: 'Aaj Tak', domain: 'aajtak.in', category: 'TV & Digital News (Hindi)', reliabilityTier: 'Mainstream', outletTier: 'major', sourceWeight: 1.05, searchMethod: 'News RSS / Live Index' },
  { id: 'src_ndtv', name: 'NDTV', domain: 'ndtv.com', category: 'TV & Digital News', reliabilityTier: 'High Accountability', outletTier: 'major', sourceWeight: 1.25, searchMethod: 'News RSS / Live Index' },
  { id: 'src_timesnow', name: 'Times Now', domain: 'timesnownews.com', category: 'TV & Digital News', reliabilityTier: 'Mainstream', outletTier: 'major', sourceWeight: 1.05, searchMethod: 'News RSS / Live Index' },
  { id: 'src_cnbctv18', name: 'CNBC-TV18', domain: 'cnbctv18.com', category: 'Business Television', reliabilityTier: 'High Accountability', outletTier: 'major', sourceWeight: 1.2, searchMethod: 'News RSS / Live Index' },
  { id: 'src_news18', name: 'CNN-News18 / News18', domain: 'news18.com', category: 'TV & Digital News', reliabilityTier: 'Mainstream', outletTier: 'major', sourceWeight: 1.1, searchMethod: 'News RSS / Live Index' },
  { id: 'src_abp', name: 'ABP News', domain: 'abplive.com', category: 'TV & Digital News', reliabilityTier: 'Mainstream', outletTier: 'major', sourceWeight: 1.05, searchMethod: 'News RSS / Live Index' },
  { id: 'src_zeenews', name: 'Zee News', domain: 'zeenews.india.com', category: 'TV & Digital News', reliabilityTier: 'Mainstream', outletTier: 'major', sourceWeight: 1.0, searchMethod: 'News RSS / Live Index' },
  { id: 'src_tv9', name: 'TV9 Bharatvarsh', domain: 'tv9hindi.com', category: 'TV & Digital News', reliabilityTier: 'Mainstream', outletTier: 'major', sourceWeight: 1.0, searchMethod: 'News RSS / Live Index' },
  { id: 'src_indiatv', name: 'India TV', domain: 'indiatvnews.com', category: 'TV & Digital News', reliabilityTier: 'Mainstream', outletTier: 'major', sourceWeight: 1.0, searchMethod: 'News RSS / Live Index' },
  { id: 'src_wion', name: 'WION', domain: 'wionews.com', category: 'International News', reliabilityTier: 'Mainstream', outletTier: 'major', sourceWeight: 1.1, searchMethod: 'News RSS / Live Index' },
  { id: 'src_ddnews', name: 'DD News', domain: 'ddnews.gov.in', category: 'Public Broadcaster', reliabilityTier: 'Official State', outletTier: 'official', sourceWeight: 1.4, searchMethod: 'Official Portal' },
  { id: 'src_theprint', name: 'ThePrint', domain: 'theprint.in', category: 'Digital Investigative', reliabilityTier: 'High Accountability', outletTier: 'major', sourceWeight: 1.25, searchMethod: 'News RSS / Live Index' },
  { id: 'src_thequint', name: 'The Quint', domain: 'thequint.com', category: 'Digital News & Fact-Check', reliabilityTier: 'IFCN Signatory', outletTier: 'official', sourceWeight: 1.4, searchMethod: 'News RSS / Live Index' },
  { id: 'src_scroll', name: 'Scroll.in', domain: 'scroll.in', category: 'Digital Journalism', reliabilityTier: 'High Accountability', outletTier: 'major', sourceWeight: 1.2, searchMethod: 'News RSS / Live Index' },
  { id: 'src_thewire', name: 'The Wire', domain: 'thewire.in', category: 'Digital Independent', reliabilityTier: 'Independent', outletTier: 'major', sourceWeight: 1.15, searchMethod: 'News RSS / Live Index' },
  { id: 'src_tnm', name: 'The News Minute', domain: 'thenewsminute.com', category: 'Regional Digital', reliabilityTier: 'High Accountability', outletTier: 'regional', sourceWeight: 1.1, searchMethod: 'News RSS / Live Index' },

  // ── Dedicated Indian & Global Fact-Checkers ───────────────────
  { id: 'src_altnews', name: 'Alt News', domain: 'altnews.in', category: 'IFCN Fact-Checker', reliabilityTier: 'IFCN Signatory', outletTier: 'official', sourceWeight: 1.5, searchMethod: 'Fact Check Archive' },
  { id: 'src_boom', name: 'BOOM FactCheck', domain: 'boomlive.in', category: 'IFCN Fact-Checker', reliabilityTier: 'IFCN Signatory', outletTier: 'official', sourceWeight: 1.5, searchMethod: 'Fact Check Archive' },
  { id: 'src_factly', name: 'Factly', domain: 'factly.in', category: 'IFCN Fact-Checker', reliabilityTier: 'IFCN Signatory', outletTier: 'official', sourceWeight: 1.5, searchMethod: 'Fact Check Archive' },
  { id: 'src_vishvas', name: 'Vishvas News', domain: 'vishvasnews.com', category: 'IFCN Fact-Checker', reliabilityTier: 'IFCN Signatory', outletTier: 'official', sourceWeight: 1.45, searchMethod: 'Fact Check Archive' },
  { id: 'src_snopes', name: 'Snopes', domain: 'snopes.com', category: 'IFCN Fact-Checker', reliabilityTier: 'IFCN Signatory', outletTier: 'official', sourceWeight: 1.5, searchMethod: 'Fact Check Archive' },
  { id: 'src_politifact', name: 'PolitiFact', domain: 'politifact.com', category: 'IFCN Fact-Checker', reliabilityTier: 'IFCN Signatory', outletTier: 'official', sourceWeight: 1.5, searchMethod: 'Fact Check Archive' },

  // ── Primary News Wire Services ──────────────────────────────
  { id: 'src_ani', name: 'ANI News', domain: 'aninews.in', category: 'Primary Wire Syndicate', reliabilityTier: 'Wire Agency', outletTier: 'major', sourceWeight: 1.25, searchMethod: 'News Wire Feed' },
  { id: 'src_pti', name: 'Press Trust of India (PTI)', domain: 'ptinews.com', category: 'Primary Wire Syndicate', reliabilityTier: 'National Wire Agency', outletTier: 'major', sourceWeight: 1.35, searchMethod: 'News Wire Feed' },
  { id: 'src_reuters', name: 'Reuters', domain: 'reuters.com', category: 'Global Wire Agency', reliabilityTier: 'Gold Standard Wire', outletTier: 'major', sourceWeight: 1.4, searchMethod: 'Wire Feed' },
  { id: 'src_ap', name: 'Associated Press', domain: 'apnews.com', category: 'Global Wire Agency', reliabilityTier: 'Gold Standard Wire', outletTier: 'major', sourceWeight: 1.4, searchMethod: 'Wire Feed' },

  // ── National & Global Major Publications ────────────────────
  { id: 'src_toi', name: 'The Times of India', domain: 'timesofindia.indiatimes.com', category: 'National Daily', reliabilityTier: 'Leading National Daily', outletTier: 'major', sourceWeight: 1.2, searchMethod: 'News RSS / Live Index' },
  { id: 'src_thehindu', name: 'The Hindu', domain: 'thehindu.com', category: 'National Daily', reliabilityTier: 'High Accountability', outletTier: 'major', sourceWeight: 1.35, searchMethod: 'News RSS / Live Index' },
  { id: 'src_indianexpress', name: 'The Indian Express', domain: 'indianexpress.com', category: 'National Daily', reliabilityTier: 'High Accountability', outletTier: 'major', sourceWeight: 1.35, searchMethod: 'News RSS / Live Index' },
  { id: 'src_ht', name: 'Hindustan Times', domain: 'hindustantimes.com', category: 'National Daily', reliabilityTier: 'Leading National Daily', outletTier: 'major', sourceWeight: 1.25, searchMethod: 'News RSS / Live Index' },
  { id: 'src_telegraph', name: 'The Telegraph India', domain: 'telegraphindia.com', category: 'National Daily', reliabilityTier: 'Mainstream Daily', outletTier: 'major', sourceWeight: 1.15, searchMethod: 'News RSS / Live Index' },
  { id: 'src_deccan', name: 'Deccan Herald', domain: 'deccanherald.com', category: 'Regional / National Daily', reliabilityTier: 'Mainstream Daily', outletTier: 'regional', sourceWeight: 1.1, searchMethod: 'News RSS / Live Index' },
  { id: 'src_tribune', name: 'The Tribune', domain: 'tribuneindia.com', category: 'Regional Daily', reliabilityTier: 'Mainstream Daily', outletTier: 'regional', sourceWeight: 1.1, searchMethod: 'News RSS / Live Index' },
  { id: 'src_mint', name: 'Livemint / Mint', domain: 'livemint.com', category: 'Financial Daily', reliabilityTier: 'High Accountability', outletTier: 'major', sourceWeight: 1.25, searchMethod: 'News RSS / Live Index' },
  { id: 'src_bs', name: 'Business Standard', domain: 'business-standard.com', category: 'Financial Daily', reliabilityTier: 'High Accountability', outletTier: 'major', sourceWeight: 1.25, searchMethod: 'News RSS / Live Index' },
  { id: 'src_et', name: 'The Economic Times', domain: 'economictimes.indiatimes.com', category: 'Financial Daily', reliabilityTier: 'Leading Financial Daily', outletTier: 'major', sourceWeight: 1.2, searchMethod: 'News RSS / Live Index' },
  { id: 'src_fe', name: 'Financial Express', domain: 'financialexpress.com', category: 'Financial Daily', reliabilityTier: 'Mainstream Financial', outletTier: 'major', sourceWeight: 1.15, searchMethod: 'News RSS / Live Index' },
  { id: 'src_arstechnica', name: 'Ars Technica', domain: 'arstechnica.com', category: 'Technology Journalism', reliabilityTier: 'High Accountability', outletTier: 'major', sourceWeight: 1.25, searchMethod: 'News RSS / Live Index' },
  { id: 'src_bbc', name: 'BBC News', domain: 'bbc.com', aliases: ['bbc.co.uk'], category: 'Public Broadcaster', reliabilityTier: 'High Accountability', outletTier: 'major', sourceWeight: 1.35, searchMethod: 'News RSS / Live Index' },
  { id: 'src_npr', name: 'NPR', domain: 'npr.org', category: 'Public Radio & Digital News', reliabilityTier: 'High Accountability', outletTier: 'major', sourceWeight: 1.35, searchMethod: 'News RSS / Live Index' },
  { id: 'src_pbs', name: 'PBS NewsHour', domain: 'pbs.org', category: 'Public Broadcaster', reliabilityTier: 'High Accountability', outletTier: 'major', sourceWeight: 1.3, searchMethod: 'News RSS / Live Index' },
  { id: 'src_cnn', name: 'CNN', domain: 'cnn.com', category: 'TV & Digital News', reliabilityTier: 'Mainstream Global', outletTier: 'major', sourceWeight: 1.2, searchMethod: 'News RSS / Live Index' },
  { id: 'src_nyt', name: 'The New York Times', domain: 'nytimes.com', category: 'Global Newspaper', reliabilityTier: 'High Accountability', outletTier: 'major', sourceWeight: 1.35, searchMethod: 'News RSS / Live Index' },
  { id: 'src_guardian', name: 'The Guardian', domain: 'theguardian.com', category: 'Global Newspaper', reliabilityTier: 'High Accountability', outletTier: 'major', sourceWeight: 1.3, searchMethod: 'News RSS / Live Index' },
  { id: 'src_wapo', name: 'The Washington Post', domain: 'washingtonpost.com', category: 'National Daily', reliabilityTier: 'High Accountability', outletTier: 'major', sourceWeight: 1.3, searchMethod: 'News RSS / Live Index' },
  { id: 'src_wsj', name: 'The Wall Street Journal', domain: 'wsj.com', category: 'Financial Daily', reliabilityTier: 'High Accountability', outletTier: 'major', sourceWeight: 1.3, searchMethod: 'News RSS / Live Index' },
  { id: 'src_ft', name: 'Financial Times', domain: 'ft.com', category: 'Financial Daily', reliabilityTier: 'High Accountability', outletTier: 'major', sourceWeight: 1.35, searchMethod: 'News RSS / Live Index' },
  { id: 'src_bloomberg', name: 'Bloomberg', domain: 'bloomberg.com', category: 'Financial News', reliabilityTier: 'High Accountability', outletTier: 'major', sourceWeight: 1.3, searchMethod: 'News RSS / Live Index' },
  { id: 'src_cnbc', name: 'CNBC', domain: 'cnbc.com', category: 'Business Television', reliabilityTier: 'Mainstream Financial', outletTier: 'major', sourceWeight: 1.2, searchMethod: 'News RSS / Live Index' },
  { id: 'src_aljazeera', name: 'Al Jazeera', domain: 'aljazeera.com', category: 'International Network', reliabilityTier: 'Mainstream Global', outletTier: 'major', sourceWeight: 1.2, searchMethod: 'News RSS / Live Index' },
  { id: 'src_dw', name: 'Deutsche Welle (DW)', domain: 'dw.com', category: 'International Public Broadcaster', reliabilityTier: 'High Accountability', outletTier: 'major', sourceWeight: 1.3, searchMethod: 'News RSS / Live Index' },
  { id: 'src_france24', name: 'France 24', domain: 'france24.com', category: 'International Public Broadcaster', reliabilityTier: 'Mainstream Global', outletTier: 'major', sourceWeight: 1.25, searchMethod: 'News RSS / Live Index' },
  { id: 'src_abcnews', name: 'ABC News', domain: 'abcnews.go.com', category: 'TV & Digital News', reliabilityTier: 'Mainstream', outletTier: 'major', sourceWeight: 1.2, searchMethod: 'News RSS / Live Index' },
  { id: 'src_cbsnews', name: 'CBS News', domain: 'cbsnews.com', category: 'TV & Digital News', reliabilityTier: 'Mainstream', outletTier: 'major', sourceWeight: 1.2, searchMethod: 'News RSS / Live Index' },
  { id: 'src_nbcnews', name: 'NBC News', domain: 'nbcnews.com', category: 'TV & Digital News', reliabilityTier: 'Mainstream', outletTier: 'major', sourceWeight: 1.2, searchMethod: 'News RSS / Live Index' },
  { id: 'src_usatoday', name: 'USA Today', domain: 'usatoday.com', category: 'National Daily', reliabilityTier: 'Mainstream', outletTier: 'major', sourceWeight: 1.15, searchMethod: 'News RSS / Live Index' },
  { id: 'src_skysports', name: 'Sky Sports', domain: 'skysports.com', category: 'Sports Broadcaster & Results', reliabilityTier: 'High Accountability', outletTier: 'major', sourceWeight: 1.25, searchMethod: 'News RSS / Live Index' },
  { id: 'src_espn', name: 'ESPN', domain: 'espn.com', aliases: ['espn.in', 'espncricinfo.com'], category: 'Sports Journalism & Scores', reliabilityTier: 'High Accountability', outletTier: 'major', sourceWeight: 1.25, searchMethod: 'News RSS / Live Index' },
  { id: 'src_autosport', name: 'Autosport', domain: 'autosport.com', category: 'Motorsport Journalism', reliabilityTier: 'Specialist Outlet', outletTier: 'major', sourceWeight: 1.15, searchMethod: 'News RSS / Live Index' },
  { id: 'src_motorsport', name: 'Motorsport.com', domain: 'motorsport.com', category: 'Motorsport Journalism', reliabilityTier: 'Specialist Outlet', outletTier: 'major', sourceWeight: 1.15, searchMethod: 'News RSS / Live Index' },
  { id: 'src_formula1', name: 'Formula 1 Official', domain: 'formula1.com', category: 'Official Governing Series', reliabilityTier: 'Official Governing Body', outletTier: 'official', sourceWeight: 1.5, searchMethod: 'Official Results Archive' },
  { id: 'src_moneycontrol', name: 'Moneycontrol', domain: 'moneycontrol.com', category: 'Financial & Business Portal', reliabilityTier: 'Mainstream Financial', outletTier: 'major', sourceWeight: 1.15, searchMethod: 'News RSS / Live Index' },
  { id: 'src_afp', name: 'Agence France-Presse (AFP)', domain: 'afp.com', category: 'Global Wire Agency', reliabilityTier: 'Gold Standard Wire', outletTier: 'major', sourceWeight: 1.4, searchMethod: 'Wire Feed' },
  { id: 'src_bhaskar', name: 'Dainik Bhaskar', domain: 'bhaskar.com', category: 'National Hindi Daily', reliabilityTier: 'Major Vernacular Daily', outletTier: 'regional', sourceWeight: 1.1, searchMethod: 'News RSS / Live Index' },
  { id: 'src_jagran', name: 'Dainik Jagran', domain: 'jagran.com', category: 'National Hindi Daily', reliabilityTier: 'Major Vernacular Daily', outletTier: 'regional', sourceWeight: 1.1, searchMethod: 'News RSS / Live Index' },
  { id: 'src_amarujala', name: 'Amar Ujala', domain: 'amarujala.com', category: 'National Hindi Daily', reliabilityTier: 'Major Vernacular Daily', outletTier: 'regional', sourceWeight: 1.05, searchMethod: 'News RSS / Live Index' },

  // ── Regional Gujarati Outlets ─────────────────────────────────
  { id: 'src_divyabhaskar', name: 'Divya Bhaskar', domain: 'divyabhaskar.co.in', category: 'Regional Gujarati Daily', reliabilityTier: 'Leading Gujarati Media', outletTier: 'regional', sourceWeight: 1.1, searchMethod: 'Vernacular RSS / Web' },
  { id: 'src_gujaratsamachar', name: 'Gujarat Samachar', domain: 'gujaratsamachar.com', category: 'Regional Gujarati Daily', reliabilityTier: 'Leading Gujarati Media', outletTier: 'regional', sourceWeight: 1.1, searchMethod: 'Vernacular RSS / Web' },
  { id: 'src_sandesh', name: 'Sandesh', domain: 'sandesh.com', category: 'Regional Gujarati Daily', reliabilityTier: 'Leading Gujarati Media', outletTier: 'regional', sourceWeight: 1.1, searchMethod: 'Vernacular RSS / Web' },

  // ── Official & Primary Government Portals ─────────────────────
  { id: 'src_pib', name: 'Press Information Bureau (PIB)', domain: 'pib.gov.in', category: 'Government Information Official', reliabilityTier: 'Primary Government Record', outletTier: 'official', sourceWeight: 1.5, searchMethod: 'PIB Releases / FactCheck' },
  { id: 'src_isro', name: 'Indian Space Research Organisation (ISRO)', domain: 'isro.gov.in', category: 'Government Scientific Agency', reliabilityTier: 'Primary Official Record', outletTier: 'official', sourceWeight: 1.5, searchMethod: 'Scientific Announcements' },
  { id: 'src_sci', name: 'Supreme Court of India', domain: 'sci.gov.in', category: 'Judicial Authority', reliabilityTier: 'Primary Legal Record', outletTier: 'official', sourceWeight: 1.5, searchMethod: 'Judgments / Orders' },
  { id: 'src_who', name: 'World Health Organization (WHO)', domain: 'who.int', category: 'International Public Health', reliabilityTier: 'Intergovernmental Official', outletTier: 'official', sourceWeight: 1.5, searchMethod: 'Health Bulletins' },
  { id: 'src_nature', name: 'Nature Publishing Group', domain: 'nature.com', category: 'Scientific Peer-Reviewed Journal', reliabilityTier: 'Gold Standard Academic', outletTier: 'official', sourceWeight: 1.5, searchMethod: 'Scholarly Archive' },
  { id: 'src_plos', name: 'Public Library of Science (PLOS)', domain: 'plos.org', category: 'Open-Access Scientific Journal', reliabilityTier: 'Gold Standard Academic', outletTier: 'official', sourceWeight: 1.5, searchMethod: 'Scholarly Archive' }
];

export const SATIRE_DOMAINS = [
  'theonion.com',
  'babylonbee.com',
  'clickhole.com',
  'fakingnews.com',
  'duffelblog.com',
  'thehardtimes.net',
  'reductress.com',
  'waterfordwhispersnews.com',
  'newsthump.com',
  'thebeaverton.com'
];

const AGGREGATOR_PATTERNS = [
  'news.google.com', 'msn.com', 'yahoo.com', 'flipboard', 'dailyhunt',
  'smartnews', 'ground.news', 'biggo', 'medium.com', 'substack.com', 'wordpress.com', 'blogspot.com'
];

const MAJOR_NAMES = [
  'ndtv', 'india today', 'times of india', 'the hindu', 'indian express', 'hindustan times',
  'reuters', 'associated press', 'afp', 'bbc', 'npr', 'pbs', 'cnn', 'new york times',
  'washington post', 'the guardian', 'wall street journal', 'financial times', 'al jazeera',
  'aljazeera', 'deutsche welle', 'france 24', 'abc news', 'cbs news', 'nbc news', 'cnbc',
  'bloomberg', 'ars technica', 'the verge', 'techcrunch', 'wired', 'forbes', 'livemint',
  'economic times', 'business standard', 'theprint', 'moneycontrol', 'usa today', 'economist',
  'sky sports', 'espn', 'autosport', 'motorsport'
];

export const FACT_CHECKER_DOMAINS = [
  'altnews.in',
  'boomlive.in',
  'factly.in',
  'vishvasnews.com',
  'pib.gov.in',
  'snopes.com',
  'politifact.com',
  'newschecker.in',
  'factcrescendo.com',
  'thip.media',
  'fullfact.org',
  'factcheck.org'
];

export function isSatireDomain(domain = '') {
  const clean = domain.toLowerCase().replace(/^www\./, '');
  return SATIRE_DOMAINS.some(sd => clean === sd || clean.endsWith(`.${sd}`));
}

export function isFactCheckerDomain(domain = '', url = '') {
  const clean = domain.toLowerCase().replace(/^www\./, '');
  if (FACT_CHECKER_DOMAINS.some(fd => clean === fd || clean.endsWith(`.${fd}`))) {
    return true;
  }
  // Handle fact-check subsections of mainstream outlets (e.g. thequint.com/news/webqoof, indiatoday.in/fact-check)
  const lowUrl = String(url || '').toLowerCase();
  return /\/(?:fact-check|webqoof|factcheck)\b/i.test(lowUrl);
}

export function classifyOutletTier(domain = '', publisherName = '') {
  const d = String(domain || '').toLowerCase();
  const n = String(publisherName || '').toLowerCase();

  if (d.endsWith('.gov') || d.endsWith('.gov.in') || d.endsWith('.edu') || d.includes('wikipedia.org') || d.includes('altnews') || d.includes('boomlive') || d.includes('factly') || d.includes('snopes') || d.includes('politifact')) {
    return { outletTier: 'official', label: 'Official / Fact-Check / Archive', weight: 1.45 };
  }
  if (AGGREGATOR_PATTERNS.some(p => d.includes(p) || n.includes(p))) {
    return { outletTier: 'aggregator', label: 'Aggregator / Blog', weight: 0.55 };
  }
  if (MAJOR_NAMES.some(m => n.includes(m) || d.includes(m.replace(/\s+/g, '')))) {
    return { outletTier: 'major', label: 'Major Outlet', weight: 1.2 };
  }
  return { outletTier: 'regional', label: 'Regional / Specialist Outlet', weight: 0.9 };
}

function matchesPublisherName(cleanName, registryEntry) {
  if (!cleanName || cleanName.length < 3) return false;
  const rawNames = registryEntry.name.split('/').map(p => p.trim());
  const candidates = new Set();
  for (const part of rawNames) {
    const noParen = part.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
    if (noParen) candidates.add(noParen);
    const parenMatches = part.match(/\(([^)]+)\)/g) || [];
    for (const pm of parenMatches) {
      const inner = pm.slice(1, -1).trim().toLowerCase();
      if (inner.length >= 2) candidates.add(inner);
    }
  }
  for (const cand of candidates) {
    if (cleanName === cand) return true;
    if (cand.length >= 4) {
      const escaped = cand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (new RegExp(`\\b${escaped}\\b`, 'i').test(cleanName)) return true;
    }
  }
  return false;
}

/**
 * Matches a detected article URL or publisher title against our source registry
 */
export function identifyPublisher(sourceUrl = '', rawPublisherName = '') {
  let domain = '';
  try {
    if (sourceUrl) {
      domain = new URL(sourceUrl).hostname.replace(/^www\./, '').toLowerCase();
    }
  } catch {
    domain = '';
  }

  // Note: Google News RSS links stay on news.google.com, so match publisherName carefully too!
  const isGoogleWrapper = domain === 'news.google.com';

  if (domain && !isGoogleWrapper) {
    const matchedByDomain = SOURCE_REGISTRY.find(s => {
      const domains = [s.domain, ...(s.aliases || [])];
      return domains.some(d => domain === d || domain.endsWith(`.${d}`));
    });
    if (matchedByDomain) return matchedByDomain;
  }

  if (rawPublisherName) {
    const cleanName = rawPublisherName.replace(/\s+on\s+(?:msn|yahoo.*)$/i, '').trim().toLowerCase();
    const matchedByName = SOURCE_REGISTRY.find(s => matchesPublisherName(cleanName, s));
    if (matchedByName) return matchedByName;
  }

  const tierInfo = classifyOutletTier(domain, rawPublisherName);
  return {
    id: `src_ext_${domain.replace(/[^a-z0-9]/g, '_') || 'unknown'}`,
    name: rawPublisherName || (domain && !isGoogleWrapper ? domain.charAt(0).toUpperCase() + domain.slice(1) : 'Web Publisher'),
    domain: isGoogleWrapper && rawPublisherName ? rawPublisherName.toLowerCase().replace(/[^a-z0-9]/g, '') + '.news' : (domain || 'external-source.org'),
    category: tierInfo.label,
    reliabilityTier: tierInfo.label,
    outletTier: tierInfo.outletTier,
    sourceWeight: tierInfo.weight,
    searchMethod: 'Web Retrieval'
  };
}
