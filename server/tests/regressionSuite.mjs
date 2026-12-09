import assert from 'node:assert/strict';
import { parseHtmlArticle } from '../scraper.js';
import { extractClaims, classifyClaimType } from '../claimExtractor.js';
import { checkPrimarySource, evaluateEvidenceStance, analyzeSourceIndependence } from '../evidenceRetriever.js';
import { compileProofDeskReport, evaluateDomainTransparency, analyzeSensationalism, computeClaimVerdict } from '../verdictEngine.js';
import { runEvaluatorTests } from './evaluatorTests.mjs';

const RUN_LIVE = process.argv.includes('--live');
const API_BASE = process.env.API_BASE || 'http://localhost:5000/api';

const results = [];
async function runCase(topic, name, fn) {
  console.error(`RUNNING: [${topic}] ${name}`);
  try {
    const details = await fn();
    results.push({ topic, name, status: 'PASS', details: details || 'OK' });
  } catch (err) {
    results.push({ topic, name, status: 'FAIL', error: err.message });
  }
}

// ---------------------------------------------------------------------------
// 1. SCRAPER CLEANING: Chrome, Paywalls, Datelines, Photo Credits, Ads
// ---------------------------------------------------------------------------
await runCase('Scraper Cleaning', 'Subscription wall, Vuukle/Disqus comments, ads, photo credits stripped while preserving body', () => {
  const html = `
    <html>
      <head>
        <title>City Council Approves Transit Budget</title>
        <meta name="author" content="R. Nair" />
        <meta property="article:published_time" content="2026-11-18T09:00:00Z" />
        <script type="application/ld+json">{"isAccessibleForFree": false}</script>
      </head>
      <body>
        <header><nav><a href="/about-the-paper">About Us</a><a href="/editorial-policy">Corrections</a></nav></header>
        <main>
          <div class="story-body">
            <div class="subscription-box"><p>You don't have any Active Subscription. Unlock these with Subscription.</p></div>
            <p>Updated - November 18, 2026 09:05 am IST - MUMBAI Official Event Hall Credit: Agency Photo He spoke clearly.</p>
            <p>The municipal council voted 34-12 on Wednesday to approve the $420 million metro rail extension across three eastern corridors.</p>
            <p>Construction will cover 18.5 kilometres of elevated track connecting two suburban stations to the central business district.</p>
            <p>Officials signed the funding agreement with the state infrastructure bank during the morning session in November 2026.</p>
            <p>External ridership audits cited data from the <a href="https://transit.gov.in/reports/2026-corridor.pdf">2026 Corridor Study</a>.</p>
            <p>Commuters welcomed the expansion after months of peak-hour congestion on the existing eastern highway.</p>
            <p>Although construction schedules often draw criticism, the council retained strict quarterly milestone reviews for contractors.</p>
            <div class="comments-section"><p>Comments have to be in English. We have migrated to a new commenting platform Disqus.</p></div>
            <div class="jp-relatedposts"><a href="https://othersite.example/unrelated">Related Spam</a></div>
          </div>
        </main>
        <footer><a href="https://example.org/privacy">Terms & conditions</a></footer>
      </body>
    </html>
  `;

  const parsed = parseHtmlArticle(html, 'https://example-news.org/metro-transit-vote');
  assert.equal(parsed.hasAboutOrContact, true, 'Should detect About link in full header HTML');
  assert.equal(parsed.hasCorrectionsPolicy, true, 'Should detect Corrections link in full header HTML');
  assert.equal(parsed.extractionCompleteness, 'PARTIAL'); // < 1200 chars here
  assert.ok(!/active subscription/i.test(parsed.bodyText), 'Subscription banner must be stripped');
  assert.ok(!/commenting platform|disqus/i.test(parsed.bodyText), 'Comment widget must be stripped');
  assert.ok(/34-12/.test(parsed.bodyText), 'Factual vote tally must be preserved');
  assert.equal(parsed.outboundLinks.length, 1, 'Related/sidebar spam must be excluded from outboundLinks');
  assert.equal(parsed.outboundLinks[0].url, 'https://transit.gov.in/reports/2026-corridor.pdf');
  return 'Clean prose + 1 valid primary PDF link retained';
});

await runCase('Paywall Completeness', 'Long extracted article with schema paywall tag separates completeness from hard paywall block', () => {
  const longPara = 'The national energy regulator published audited grid generation statistics showing solar output rose 18% during the third quarter of 2026 across five western states. ';
  const repeated = Array.from({ length: 8 }, (_, i) => `<p>${i + 1}. ${longPara}</p>`).join('');
  const html = `
    <html>
      <head>
        <title>Solar Output Climbs 18% in Q3</title>
        <meta name="author" content="A. Verma" />
        <meta property="article:published_time" content="2026-11-10T10:00:00Z" />
        <script type="application/ld+json">{"isAccessibleForFree": false}</script>
      </head>
      <body><article>${repeated}</article></body>
    </html>
  `;
  const parsed = parseHtmlArticle(html, 'https://energy-daily.org/solar-q3');
  assert.equal(parsed.hasPaywallMarkup, true);
  assert.equal(parsed.extractionCompleteness, 'COMPLETE');
  assert.equal(parsed.paywallDetected, false, 'Complete >=1200 char extraction must not be flagged blocked');

  const shortPaywall = `<html><head><title>Locked</title><script type="application/ld+json">{"isAccessibleForFree": false}</script></head><body><article><p>Subscribe to read the full investigation into energy tariffs.</p></article></body></html>`;
  const parsedShort = parseHtmlArticle(shortPaywall, 'https://energy-daily.org/locked');
  assert.equal(parsedShort.paywallDetected, true);
  assert.equal(parsedShort.extractionCompleteness, 'PARTIAL');
  return 'Completeness & paywall state accurately separated';
});

// ---------------------------------------------------------------------------
// 2. CLAIM EXTRACTION & CLASSIFICATION ACROSS 8+ TOPICS
// ---------------------------------------------------------------------------
await runCase('Politics & Govt', 'Extracts election/legislation votes cleanly', () => {
  const claims = extractClaims(
    'Parliament passed the Clean Energy Transition Bill by a 289-194 margin on Tuesday after six hours of debate. Prime Minister Alvarez appointed former judge Elena Cho to lead the oversight panel.',
    'Parliament passes Clean Energy Transition Bill 289-194',
    'en'
  );
  assert.ok(claims.length >= 2);
  assert.ok(claims.some(c => /289-194/.test(c.text) && c.claimType === 'Fact'));
  return `${claims.length} factual claims extracted`;
});

await runCase('Sports (Generic)', 'Extracts draws, standings, match scores without sport-specific hardcoding', () => {
  const body = `
    Updated - December 07, 2026 01:23 am IST - GENEVA Championship Match - Credit: FEDERATION He gave everything he had.
    Player Alpha had a good chance on Sunday, but could not convert it.
    Match 10 ended in a draw eventually, in 43 moves. Player Beta maintained a 6-4 lead with a two-point margin going into the final four rounds.
    To be fair to Player Beta, he found the right defence in an unwise moment from his opponent.
  `;
  const claims = extractClaims(body, 'Player Alpha draws Match 10, trails 6-4', 'en');
  const texts = claims.map(c => c.text).join(' | ');
  assert.ok(!/Credit:\s*FEDERATION/i.test(texts), 'Photo credit metadata must never be extracted as claim');
  assert.ok(/draw|6-4/i.test(texts), 'Match result / standing scoreline must be extracted');
  const commentary = classifyClaimType('To be fair to Player Beta, he found a potentially impressive defence against an unwise opponent.');
  assert.equal(commentary.claimType, 'Opinion');
  assert.equal(commentary.claimSubType, 'Analysis / Commentary');
  return `Extracted: ${claims.map(c => c.id + ':' + c.claimType).join(', ')}`;
});

await runCase('Health & Acronyms', 'Lowercase pronoun "who" does not trigger WHO acronym; uppercase WHO does', () => {
  const commentaryWithWhoPronoun = classifyClaimType(
    'Then an unwise move made things better for the defender, who had seemed nervous earlier in the match.'
  );
  assert.equal(commentaryWithWhoPronoun.claimType, 'Opinion');

  const body = `
    The player, who seemed tired after the break, smiled politely to the crowd.
    WHO issued updated dengue vaccination guidance across twelve tropical nations in November 2026.
  `;
  const claims = extractClaims(body, 'WHO issues dengue vaccination guidance', 'en');
  assert.ok(claims.some(c => /\bWHO\b/.test(c.text)), 'Uppercase WHO factual claim preserved');
  assert.ok(!claims.some(c => /smiled politely/i.test(c.text)), 'Trivial pronoun "who" commentary excluded');
  return 'Case-sensitive acronym check verified';
});

await runCase('Business & Mixed Clauses', 'Mixed opinion + fact sentence splits out independently verifiable factual clause', () => {
  const claims = extractClaims(
    'Although analysts seemed disappointed by the tone, the Reserve Bank raised the benchmark repo rate by 25 basis points in August 2026. TechCorp also acquired CloudNova for $1.4 billion.',
    'Reserve Bank raises repo rate; TechCorp acquires CloudNova',
    'en'
  );
  assert.ok(claims.some(c => /repo rate/i.test(c.text) && c.claimType === 'Fact'));
  assert.ok(claims.some(c => /CloudNova/i.test(c.text) && c.claimType === 'Fact'));
  return `Mixed-clause extraction kept ${claims.length} factual items`;
});

await runCase('Science & Technology', 'Spacecraft launch & peer-reviewed finding extracted cleanly', () => {
  const claims = extractClaims(
    'ISRO launched the Aditya-L2 solar observatory rocket from Sriharikota on October 14, 2026. Researchers at IIT Madras also published a battery electrolyte study in Nature Energy.',
    'ISRO launches Aditya-L2 solar observatory',
    'en'
  );
  assert.ok(claims.length >= 2 && claims.every(c => c.claimType === 'Fact'));
  return `${claims.length} science claims extracted`;
});

await runCase('Crime & Entertainment', 'Court verdict & box-office release claims extracted cleanly', () => {
  const crimeClaims = extractClaims(
    'A federal jury convicted three executives of wire fraud in Chicago on Friday. Prosecutors had indicted the defendants in 2024.',
    'Jury convicts three executives in Chicago fraud trial',
    'en'
  );
  const entClaims = extractClaims(
    'The animated feature premiered at the Cannes Film Festival and grossed $142 million globally during its opening weekend.',
    'Animated feature grossed $142 million globally',
    'en'
  );
  assert.ok(crimeClaims.some(c => /convicted/i.test(c.text)));
  assert.ok(entClaims.some(c => /142 million/i.test(c.text)));
  return 'Crime & Entertainment factual extraction verified';
});

// ---------------------------------------------------------------------------
// 3. PRIMARY SOURCE AUTHORITY & ZERO SPECIAL PUBLISHER TREATMENT
// ---------------------------------------------------------------------------
await runCase('Primary Source Authority', 'Identifies authoritative official records even when unlinked; keeps uninspected social links 0 pts', () => {
  const authResult = checkPrimarySource(
    { domain: 'example-news.org', outboundLinks: [], bodyText: 'Story prose.' },
    [{
      claim: { text: 'World championship Game 10 ends in draw' },
      evidenceData: {
        coverage: {
          sources: [{
            sourceName: 'FIDE',
            publisherDomain: 'fide.com',
            rootDomain: 'fide.com',
            url: 'https://www.fide.com/news/game-10-2026',
            articleTitle: 'Salesforce FIDE World Championship Match 2026, Game 10',
            stance: 'DISCUSS',
            detailMatchScore: 38
          }]
        }
      }
    }]
  );
  assert.equal(authResult.status, 'FOUND');
  assert.equal(authResult.contentVerified, true);
  assert.equal(authResult.authoritativeRecordFound, true);

  const igResult = checkPrimarySource(
    {
      domain: 'altnews.in',
      outboundLinks: [{ url: 'https://www.instagram.com/reel/AbCd123/', domain: 'instagram.com', text: 'Instagram Reel' }],
      bodyText: 'Video clip shared in an Instagram Reel about drama shoot.'
    },
    []
  );
  assert.equal(igResult.contentVerified, false, 'Unverified social link must NOT auto-pass content verification');
  return 'Authoritative official source rewarded; unverified social link stays 0 pts';
});

await runCase('No Publisher Bias', 'Two domains with identical verified claims & on-page transparency produce fair factual parity', () => {
  const baseClaims = [
    { id: 'clm_0', claimType: 'Fact', verdict: { status: 'SUPPORTED', coverageSummary: { supportingIndependentSourcesCount: 3, independentSourcesCount: 3 } } },
    { id: 'clm_1', claimType: 'Opinion', verdict: { status: 'OPINION', coverageSummary: { supportingIndependentSourcesCount: 0, independentSourcesCount: 0 } } }
  ];
  const rA = compileProofDeskReport(
    { url: 'https://www.thehindu.com/news/a', domain: 'thehindu.com', isHttps: true, author: 'J. Doe', publishedDate: '2026-12-01T10:00:00Z', hasAboutOrContact: true, hasCorrectionsPolicy: true, bodyText: 'News text.' },
    baseClaims, analyzeSensationalism('Headline', 'News text.'), evaluateDomainTransparency({ url: 'https://www.thehindu.com/news/a', domain: 'thehindu.com', isHttps: true, author: 'J. Doe', publishedDate: '2026-12-01T10:00:00Z', hasAboutOrContact: true, hasCorrectionsPolicy: true }),
    {}
  );
  const rB = compileProofDeskReport(
    { url: 'https://independent-regional.org/news/a', domain: 'independent-regional.org', isHttps: true, author: 'J. Doe', publishedDate: '2026-12-01T10:00:00Z', hasAboutOrContact: true, hasCorrectionsPolicy: true, bodyText: 'News text.' },
    baseClaims, analyzeSensationalism('Headline', 'News text.'), evaluateDomainTransparency({ url: 'https://independent-regional.org/news/a', domain: 'independent-regional.org', isHttps: true, author: 'J. Doe', publishedDate: '2026-12-01T10:00:00Z', hasAboutOrContact: true, hasCorrectionsPolicy: true }),
    {}
  );
  assert.equal(rA.scoreBreakdown.components[0].rawScore, 100, 'Opinion commentary must not count as failed fact');
  assert.equal(rA.scoreBreakdown.components[0].rawScore, rB.scoreBreakdown.components[0].rawScore);
  assert.equal(rA.scoreBreakdown.components[1].rawScore, rB.scoreBreakdown.components[1].rawScore);
  return `Claims=${rA.scoreBreakdown.components[0].rawScore}/100, Corrob=${rA.scoreBreakdown.components[1].rawScore}/100 (Opinion excluded from penalty)`;
});

// ---------------------------------------------------------------------------
// 4. PARAGRAPH/DIGIT SPLITTING, CAPTIONS, IDIOMS, FORENSICS, COMMISSIONS
// ---------------------------------------------------------------------------
await runCase('Civic & Caption Fixture (The Hindu-style)', 'Long wire caption excluded, unpunctuated break preserved, digit split & "claimed the lives" stays Fact', () => {
  const html = `
    <html>
      <head><title>Odisha forms judicial commission to probe hooch tragedy</title></head>
      <body>
        <article>
          <div class="story-body">
            <p>Police personnel stand outside a hospital where several patients are undergoing treatment after multiple people died and others fell ill following the suspected consumption of spurious liquor in the Simulia area, in Balasore. File | Photo Credit: ANI</p>
            <p>The Odisha government on Monday (December 7, 2026) constituted a judicial commission under the chairmanship of retired Orissa High Court judge Justice Durga Prasanna Choudhury to probe the hooch tragedy that has claimed the lives of 37 people.</p>
            <p>Meanwhile, the Crime Branch sealed the house of the prime accused and collected blood and stool samples from hospitals, sending them to the forensic science laboratory.</p>
            <p>Of the 37 deceased, 24 died during treatment while 13 were brought dead to hospitals, the State government said in a statement on Monday (December 7). 19 people died at the SCB Medical College Hospital, Kataka.</p>
            <p>Following the deaths, 567 cases were registered, and 207 arrests were made within 24 hours.</p>
          </div>
        </article>
      </body>
    </html>
  `;
  const parsed = parseHtmlArticle(html, 'https://www.thehindu.com/news/sample');
  assert.ok(!/stand outside a hospital/i.test(parsed.bodyText), 'Long File | Photo Credit caption must be stripped');

  const claims = extractClaims(parsed.bodyText, parsed.title, 'en');
  const texts = claims.map(c => c.text);
  const commissionClaim = claims.find(c => /Durga Prasanna Choudhury/i.test(c.text));
  assert.ok(commissionClaim, 'Commission appointment claim must remain intact');
  assert.ok(commissionClaim.text.startsWith('The Odisha government on Monday'), 'Subject prefix must NOT be swallowed by Credit stripping');
  assert.equal(commissionClaim.claimType, 'Fact', '"claimed the lives of 37 people" must NOT trigger Quote classification');

  assert.ok(claims.some(c => /forensic science laboratory|567 cases|sealed the house/i.test(c.text)), 'Forensic/administrative facts must be extracted');
  assert.ok(!texts.some(t => /State government said in a statement.*\. 19 people died/i.test(t)), 'Digit-led follow-up sentence must split cleanly');

  const pSource = checkPrimarySource(parsed, []);
  assert.notEqual(pSource.referenceName, 'on Monday', 'Time phrases must never be mistaken for an institutional document');
  return `Extracted ${claims.length} clean claims; caption excluded, commission kept as Fact`;
});

await runCase('Second Publisher (Legal / Commission)', 'Handles unpunctuated paragraph break, photo-reporting prose preservation, and ordinary "claimed"', () => {
  const unpunctuatedBody =
    'Photo Credit: PTI\n\n' +
    'The Federal Aviation Ministry on Tuesday constituted an independent inquiry panel headed by retired Justice Arvind Kulkarni after an audit claimed the compliance victory was premature.\n\n' +
    'Investigators presented authentic radar photographs to the parliamentary committee during the morning briefing. File | Photo Credit: Press Agency\n\n' +
    'State regulators confirmed the review in a statement on Tuesday (October 14, 2026). 14 regional airstrips were ordered closed pending structural safety tests.\n\n' +
    'Inspectors collected fuel samples from storage tanks and sent them to the central forensic testing laboratory.';

  const claims = extractClaims(unpunctuatedBody, 'Aviation Ministry notifies inquiry panel after safety audit', 'en');
  const panelClaim = claims.find(c => /Arvind Kulkarni/i.test(c.text));
  assert.ok(panelClaim && panelClaim.text.startsWith('The Federal Aviation Ministry'), 'Unpunctuated paragraph boundary must not glue Credit line');
  assert.equal(panelClaim.claimType, 'Fact', 'Non-speech "claimed the compliance victory" must stay Fact');
  assert.ok(claims.some(c => /forensic testing laboratory/i.test(c.text)), 'Forensic testing claim extracted across publishers/topics');
  assert.ok(!claims.some(c => /14 regional airstrips/i.test(c.text) && /October 14, 2026\)\.\s*14 regional/i.test(c.text)), 'Digit-led sentence must split cleanly');
  return 'Second publisher legal/commission fixture verified';
});

await runCase('Evidence & Independence', 'Matches appointment/initial variants cleanly while rejecting unrelated committees & duplicate/syndicated sources', () => {
  const commissionClaim = {
    text: 'The Odisha government on Monday (December 7, 2026) constituted a judicial commission under the chairmanship of retired Orissa High Court judge Justice Durga Prasanna Choudhury to probe the hooch tragedy that has claimed the lives of 37 people.',
    claimType: 'Fact'
  };

  // Should match variant verbs & compressed/initial judge names
  const s1 = evaluateEvidenceStance(commissionClaim, '', 'Odisha Notifies Inquiry Commission Under Justice Durgaprasanna Choudhury into Simulia Hooch Tragedy', { articlePublishedDate: '2026-12-07T12:00:00Z' });
  const s2 = evaluateEvidenceStance(commissionClaim, '', 'Inquiry Commission Appointed: Ex-High Court judge D.P. Choudhury to probe Balasore hooch tragedy', { articlePublishedDate: '2026-12-07T12:00:00Z' });
  assert.equal(s1.stance, 'SUPPORT', `Expected SUPPORT for Durgaprasanna/Notifies variant, got ${s1.stance} (${s1.detailMatchScore}%)`);
  assert.equal(s2.stance, 'SUPPORT', `Expected SUPPORT for D.P. Choudhury/Appointed variant, got ${s2.stance} (${s2.detailMatchScore}%)`);

  // Should reject unrelated UGC Equity / Election Commissioner Supreme Court benches
  const unrelated1 = evaluateEvidenceStance(commissionClaim, '', 'Committee Constituted To Review UGC Equity Regulations 2026, UGC Tells Supreme Court', { articlePublishedDate: '2026-12-07T12:00:00Z' });
  const unrelated2 = evaluateEvidenceStance(commissionClaim, '', 'Supreme Court constitutes 5-judge Constitution Bench to decide validity of Election Commissioner Appointments Act', { articlePublishedDate: '2026-12-07T12:00:00Z' });
  assert.notEqual(unrelated1.stance, 'SUPPORT');
  assert.notEqual(unrelated2.stance, 'SUPPORT');

  // Duplicate / same root-domain & wire syndication deduplication + DISCUSS separation
  const indep = analyzeSourceIndependence([
    { sourceName: 'Example Times', publisherDomain: 'www.exampletimes.com', articleTitle: 'Agency copy (PTI) headline one', snippet: '', outletTier: 'major' },
    { sourceName: 'Example Times Regional', publisherDomain: 'regional.exampletimes.com', articleTitle: 'Rewritten local headline on same root domain', snippet: '', outletTier: 'regional' },
    { sourceName: 'Deccan Herald', publisherDomain: 'deccanherald.com', articleTitle: 'Different story (PTI) wire copy', snippet: '', outletTier: 'major' }
  ]);
  assert.equal(indep.independentSourcesCount, 1, 'Same root domain + wire syndication must deduplicate cleanly');

  const vQuote = computeClaimVerdict(
    { id: 'q1', text: 'Minister claimed the new policy would reduce costs dramatically.', claimType: 'Quote', hasAttribution: true, speaker: 'Minister' },
    {
      coverage: { totalSourcesFound: 2, independentSourcesCount: 2, supportingIndependentSourcesCount: 2, avgDetailMatch: 55, sources: [{ sourceName: 'Outlet A' }, { sourceName: 'Outlet B' }] },
      supportingSources: [{ sourceName: 'Outlet A', detailMatchScore: 55 }, { sourceName: 'Outlet B', detailMatchScore: 55 }],
      contradictingSources: [],
      discussingSources: []
    }
  );
  assert.equal(vQuote.attribution.status, 'CONFIRMED');
  assert.equal(vQuote.substance.status, 'UNVERIFIED_SUBSTANCE');
  return 'Variants SUPPORT, unrelated panels rejected, syndication=1 indep, quote split preserved';
});

await runCase('State Broadcaster Exclusion', 'Excludes state news broadcasters like newsonair.gov.in from acting as originating official primary sources', () => {
  const res = checkPrimarySource(
    { domain: 'sports.example.com', outboundLinks: [], bodyText: 'Match summary.' },
    [{
      claim: { text: 'Team A won match against Team B' },
      evidenceData: {
        coverage: {
          sources: [{
            sourceName: 'News On AIR',
            publisherDomain: 'newsonair.gov.in',
            rootDomain: 'newsonair.gov.in',
            url: 'https://newsonair.gov.in/news-story',
            articleTitle: 'Team A wins match against Team B',
            stance: 'SUPPORT',
            detailMatchScore: 70
          }]
        }
      }
    }]
  );
  assert.equal(res.status, 'NOT_FOUND', 'Government broadcast news outlets must not count as originating primary records');
  return 'State broadcast news excluded cleanly';
});

await runCase('False Claim & Hoax Guards', 'Blocks bag-of-words false positives on death hoaxes, supernatural claims, and conjunctive fake claims', () => {
  const hoaxClaim = { text: 'elon musk is dead and his ghost is flying in the town', claimType: 'Fact' };
  const falseCandidates = [
    "Why is Elon Musk so obsessed with 'ghost employees'?",
    'Ghost Of Thanos Lingers Over Elon Musk\'s "Flying Car" Reveal',
    'Why Wall Street Is Treating Elon Musk\'s Flying Acrobat With Caution',
    "Wall Street buzzing over potential SpaceX-Tesla merger in wake of 'flying' car demo",
    "Kathy Griffin gloats about using dead mother's social media to troll Elon Musk"
  ];
  for (const title of falseCandidates) {
    const ev = evaluateEvidenceStance(hoaxClaim, title, title, { articlePublishedDate: new Date().toISOString() });
    assert.notEqual(ev.stance, 'SUPPORT', `Must never SUPPORT unrelated headline "${title}", got ${ev.stance}`);
  }

  const hoaxVerdict = computeClaimVerdict(hoaxClaim, {
    coverage: {
      totalSourcesFound: 2,
      independentSourcesCount: 2,
      supportingIndependentSourcesCount: 0,
      discussingIndependentSourcesCount: 2,
      sources: [
        { sourceName: 'New York Post', outletTier: 'major', publishedAt: new Date().toISOString(), articleTitle: 'Elon Musk reveals flying car demo' },
        { sourceName: 'autoevolution', outletTier: 'regional', publishedAt: new Date().toISOString(), articleTitle: 'Elon Musk promises Tesla Roadster launch' }
      ]
    },
    supportingSources: [],
    contradictingSources: [],
    discussingSources: [{ sourceName: 'New York Post' }, { sourceName: 'autoevolution' }]
  });
  assert.equal(hoaxVerdict.status, 'CONTRADICTED', 'Uncorroborated death+ghost hoax must be CONTRADICTED');

  const hybridFake = { text: 'Virat Kohli retired and joined WWE', claimType: 'Fact' };
  const evHybrid = evaluateEvidenceStance(hybridFake, 'India great Virat Kohli announces retirement from Test cricket', 'Virat Kohli announces retirement from Test cricket');
  assert.notEqual(evHybrid.stance, 'SUPPORT', 'Partial retirement match must not confirm conjunctive fake claim');

  const shortClaims = extractClaims('PM modi is dead', 'PM modi is dead', 'en');
  assert.equal(shortClaims.length, 1, 'Short 3-4 word direct claim must extract cleanly');

  const pmClaim = { text: 'PM modi is dead', claimType: 'Fact' };
  const pmDistractors = [
    '“Deeply disturbed”: PM Modi condoles deaths of 8 in Tehri Garhwal bus accident',
    "PM Modi speaks to Yogi Adityanath, offers condolences over mother's death",
    "DH Evening Brief: PM Modi's bridge in Bihar, 13 dead in Manipur, Ladakh polls"
  ];
  for (const title of pmDistractors) {
    const ev = evaluateEvidenceStance(pmClaim, title, title, { articlePublishedDate: new Date().toISOString() });
    assert.notEqual(ev.stance, 'SUPPORT', `PM Modi distractor "${title}" must never SUPPORT death claim`);
  }
  const cenaEv = evaluateEvidenceStance(hybridFake, 'Following WWE retirement, John Cena beats Cristiano Ronaldo', 'Following WWE retirement, John Cena beats Cristiano Ronaldo');
  assert.notEqual(cenaEv.stance, 'SUPPORT', 'Unrelated WWE subject must never SUPPORT Virat Kohli claim');

  const shortMuskDeath = { text: 'elon musk is dead', claimType: 'Fact' };
  const muskDistractors = [
    'Quote of the day by Elon Musk: "I don\'t ever give up. I mean, I\'d have to be dead or…"',
    'Elon Musk says SpaceX has a plan to eliminate cell phone dead zones',
    'Elon Musk’s Tesla-SpaceX merger is dead. A resurrection isn’t off the table.',
    'How Elon Musk’s Actions Directly Led to the Preventable Deaths of Black Children',
    'The Cybertruck, Elon Musk’s Apocalypse-Ready Vehicle: Dead at 3',
    'Our Art Correspondent Weighs In on Elon Musk’s Cybertruck: Dumb, Ugly, and Mercifully Dead',
    'Elon Musk Said Nobody Died. The Graveyards in South Sudan Tell a Different Story.',
    'Elon Musk’s SpaceX and Tesla merger talks dead in the water'
  ];
  for (const title of muskDistractors) {
    const ev = evaluateEvidenceStance(shortMuskDeath, title, title, { articlePublishedDate: new Date().toISOString() });
    assert.notEqual(ev.stance, 'SUPPORT', `Metaphorical/quoted distractor "${title}" must never SUPPORT death claim, got ${ev.stance}`);
  }
  const genuineObituary = evaluateEvidenceStance(shortMuskDeath, 'Elon Musk dies aged 55 after brief illness, family confirms.', 'Elon Musk dies aged 55', { articlePublishedDate: new Date().toISOString() });
  assert.equal(genuineObituary.stance, 'SUPPORT', 'Genuine obituary attribution must still SUPPORT');

  // Direct person-death & political/legal attribution + negation + conjunctive entity guards
  assert.notEqual(
    evaluateEvidenceStance({ text: 'Taylor Swift is dead', claimType: 'Fact' }, '', 'Country singer known for guiding Taylor Swift, ‘country-versial’ lyrics, dead at 84').stance,
    'SUPPORT'
  );
  assert.notEqual(
    evaluateEvidenceStance({ text: 'Taylor Swift is dead', claimType: 'Fact' }, '', 'Taylor Swift Honors Dolly Parton\'s "Dazzling" Legacy After Death').stance,
    'SUPPORT'
  );
  assert.notEqual(
    evaluateEvidenceStance({ text: 'Narendra Modi resigned as Prime Minister yesterday', claimType: 'Fact' }, '', 'Union Minister Ravneet Singh Bittu Resigns From Modi Cabinet').stance,
    'SUPPORT'
  );
  assert.notEqual(
    evaluateEvidenceStance({ text: 'Donald Trump arrested and jailed in New York yesterday', claimType: 'Fact' }, '', 'Tennessee man jailed 37 days for Trump meme wins settlement').stance,
    'SUPPORT'
  );
  assert.equal(
    evaluateEvidenceStance({ text: 'Drinking lemon water cures stage 4 cancer', claimType: 'Fact' }, '', 'Drinking hot lemon water doesn\'t kill cancer cells').stance,
    'CONTRADICT'
  );
  assert.equal(
    evaluateEvidenceStance({ text: 'The earth is flat and NASA admitted it', claimType: 'Fact' }, '', 'No, NASA didn\'t admit the earth is flat').stance,
    'CONTRADICT'
  );

  return 'All false-positive & death-hoax distractors blocked; short claims supported';
});

await runCase('Structured Data Table Extraction', 'Extracts factual claims from HTML results/standings tables instead of navbar clutter', () => {
  const tableHtml = `
    <html>
      <head><title>Championship Final (Example Sports)</title></head>
      <body>
        <nav><a href="/home">Home</a><a href="/football">Football</a><a href="/f1">F1</a></nav>
        <main>
          <h3>Results</h3>
          <table>
            <tr><th>Pos</th><th>Driver</th><th>Team</th><th>Laps</th><th>Time</th><th>Pts</th></tr>
            <tr><td>1</td><td>Driver One</td><td>Team Red</td><td>50</td><td>1:25:10.000</td><td>25</td></tr>
            <tr><td>2</td><td>Driver Two</td><td>Team Blue</td><td>50</td><td>+2.140</td><td>18</td></tr>
            <tr><td>3</td><td>Driver Three</td><td>Team Silver</td><td>50</td><td>+5.900</td><td>15</td></tr>
          </table>
        </main>
      </body>
    </html>
  `;
  const parsed = parseHtmlArticle(tableHtml, 'https://example-sports.org/results');
  assert.equal(parsed.title, 'Championship Final (Example Sports)');
  assert.equal(parsed.extractionType, 'DATA_TABLE');
  assert.ok(/Driver One won the Championship Final/i.test(parsed.bodyText), 'Winner row must synthesize clean factual claim');
  const claims = extractClaims(parsed.bodyText, parsed.title, 'en');
  assert.ok(claims.some(c => /Driver One won the Championship Final/i.test(c.text)), 'Table winner claim must be extracted cleanly');
  assert.ok(!claims.some(c => /Football/i.test(c.text)), 'Navbar menu links must not leak into claims');
  return `Extracted ${claims.length} clean table-based factual claims`;
});

await runCase('Scorecard Summary & Sports Abbreviations', 'Extracts match banner result & event date cleanly while ignoring granular sub-stat tables and rejecting mismatched teams', () => {
  const scorecardHtml = `
    <html>
      <head><title>Team Alpha v Team Beta - Cricket - Example Sport</title></head>
      <body>
        <main>
          <div>Wed 9 Dec 2026 - Sat 12 Dec 2026</div>
          <div>Close Team Alpha Team Beta 276 all out (98.5) Yet to bat Team Alpha lead Team Beta by 276 runs Team Alpha innings: 276 all out from 98.5 overs Team Beta: yet to bat</div>
          <table>
            <tr><th>Bowler</th><th>Overs</th></tr>
            <tr><td>Player A</td><td>18.0</td></tr>
            <tr><td>Player B</td><td>19.0</td></tr>
          </table>
        </main>
      </body>
    </html>
  `;
  const parsed = parseHtmlArticle(scorecardHtml, 'https://example-sport.org/scorecard/1');
  assert.ok(parsed.publishedDate, 'Visible fixture header date should populate publishedDate');
  assert.ok(/Team Alpha innings: 276 all out from 98.5 overs/i.test(parsed.bodyText));
  assert.ok(/Team Alpha lead Team Beta by 276 runs/i.test(parsed.bodyText));
  assert.ok(!/Player A recorded overs/i.test(parsed.bodyText), 'Granular overs split must not crowd out scorecard summary');

  const saClaim = { text: 'South Africa Women innings: 276 all out from 98.5 overs.', claimType: 'Fact' };
  const saSupport = evaluateEvidenceStance(saClaim, '', 'India Vs South Africa Test Day 1: SA All Out For 276 In 1st Innings', { headline: 'South Africa Women v India Women - Cricket' });
  assert.equal(saSupport.stance, 'SUPPORT', 'Abbreviation SA should match South Africa when claim uses South Africa');

  const mismatchClaim = { text: 'South Africa Women v India Women - Cricket', claimType: 'Fact' };
  const wrongMatch = evaluateEvidenceStance(mismatchClaim, 'Australian cricketer Clayton against South Africa in 2018', 'A breath of fresh air for Australian cricket');
  assert.notEqual(wrongMatch.stance, 'SUPPORT', 'Bilateral South Africa v India claim must never SUPPORT an Australia vs South Africa story');
  return 'Scorecard summary, fixture date, abbreviation & team conflict verified';
});

await runCase('Verified News vs Fake Claim Score Separation', 'Real corroborated articles with interview quotes score strongly (>=75) while contradicted/unverified hoaxes stay low', () => {
  const pubMeta = {
    url: 'https://example-daily.org/story-1',
    domain: 'example-daily.org',
    isHttps: true,
    author: 'R. Sen',
    publishedDate: '2026-12-08T10:00:00Z',
    hasAboutOrContact: true,
    hasCorrectionsPolicy: true,
    bodyText: 'Example Daily report on public announcement.'
  };
  const realClaims = [
    { id: 'clm_0', claimType: 'Fact', text: 'Minister announced the rail corridor.', verdict: { status: 'SUPPORTED', coverageSummary: { supportingIndependentSourcesCount: 5, independentSourcesCount: 6 } } },
    { id: 'clm_1', claimType: 'Quote', text: 'Minister said families will benefit.', verdict: { status: 'UNVERIFIED', attribution: { status: 'UNCONFIRMED' }, coverageSummary: { supportingIndependentSourcesCount: 0, independentSourcesCount: 1 } } },
    { id: 'clm_2', claimType: 'Fact', text: 'Crews inspected two stations on Tuesday.', verdict: { status: 'UNVERIFIED', coverageSummary: { supportingIndependentSourcesCount: 0, independentSourcesCount: 0 } } }
  ];
  const realReport = compileProofDeskReport(
    pubMeta,
    realClaims,
    analyzeSensationalism('Minister announces rail corridor', pubMeta.bodyText),
    evaluateDomainTransparency(pubMeta),
    {}
  );
  assert.ok(realReport.credibilityScore >= 75, `Expected verified article >= 75, got ${realReport.credibilityScore}`);
  assert.equal(realReport.assessment, 'SUPPORTED');

  const fakeMeta = { url: null, domain: 'direct-input', isHttps: true, bodyText: 'Senator died yesterday and his ghost was seen flying over town.' };
  const fakeClaims = [
    { id: 'clm_0', claimType: 'Fact', text: fakeMeta.bodyText, verdict: { status: 'CONTRADICTED', coverageSummary: { supportingIndependentSourcesCount: 0, independentSourcesCount: 3 } } },
    { id: 'clm_1', claimType: 'Quote', text: 'Witness claimed the ghost spoke.', verdict: { status: 'UNVERIFIED', attribution: { status: 'UNCONFIRMED' }, coverageSummary: { supportingIndependentSourcesCount: 0, independentSourcesCount: 0 } } }
  ];
  const fakeReport = compileProofDeskReport(
    fakeMeta,
    fakeClaims,
    analyzeSensationalism(fakeMeta.bodyText, fakeMeta.bodyText),
    evaluateDomainTransparency(fakeMeta),
    {}
  );
  assert.ok(fakeReport.credibilityScore <= 25, `Expected fake hoax <= 25, got ${fakeReport.credibilityScore}`);
  assert.equal(fakeReport.assessment, 'CONTRADICTED');
  return `Real=${realReport.credibilityScore}/100 (${realReport.assessment}) vs Fake=${fakeReport.credibilityScore}/100 (${fakeReport.assessment})`;
});

await runEvaluatorTests(runCase);

// ---------------------------------------------------------------------------
// 5. OPTIONAL LIVE MULTI-PUBLISHER SCAN CHECKS (--live)
// ---------------------------------------------------------------------------
if (RUN_LIVE) {
  const liveUrls = [
    { topic: 'Live: The Hindu (Odisha Civic)', url: 'https://www.thehindu.com/news/national/odisha/odisha-hooch-tragedy-toll-updates-bandh-underway-in-balasore-december-7-2026/article71785984.ece' },
    { topic: 'Live: The Hindu (Chess Sports)', url: 'https://www.thehindu.com/sport/gukesh-lets-sindarov-off-the-hook-still-trails-by-two-points/article71784851.ece' },
    { topic: 'Live: NDTV (Cricket Sports)', url: 'https://sports.ndtv.com/india-vs-sri-lanka-2026-27/india-vs-sri-lanka-virat-kohli-tied-with-sachin-tendulkar-on-cusp-of-yet-another-world-record-12427375' },
    { topic: 'Live: Alt News (Fact-Check)', url: 'https://www.altnews.in/scripted-video-falsely-viral-as-distressed-father-confronting-spoilt-daughter-in-bihar/' },
    { topic: 'Live: The Onion (Satire)', url: 'https://theonion.com/scalper-touts-jets-tickets-poor-sight-lines/' }
  ];

  for (const item of liveUrls) {
    await runCase(item.topic, item.url, async () => {
      const res = await fetch(`${API_BASE}/scan`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: item.url, forceRefresh: true })
      });
      assert.equal(res.status, 200, `HTTP ${res.status}`);
      const { report } = await res.json();
      assert.ok(report.id, 'Missing report ID');

      if (item.topic.includes('Odisha Civic')) {
        assert.equal(report.articleType, 'NEWS');
        const claimTexts = report.claims.map(c => c.text).join(' | ');
        assert.ok(!/stand outside a hospital|Photo Credit/i.test(claimTexts), 'Photo caption must not appear in extracted claims');
        assert.equal(report.claims[0].verdict.status, 'SUPPORTED');
        const commission = report.claims.find(c => /Choudhury/i.test(c.text));
        assert.ok(commission, 'Commission claim must be extracted');
        assert.equal(commission.claimType, 'Fact', '"claimed the lives" must not misclassify as Quote');
        assert.equal(commission.verdict.status, 'SUPPORTED', `Commission claim should be SUPPORTED, got ${commission.verdict.status}`);
        assert.notEqual(report.primarySourceCheck.referenceName, 'on Monday');
      } else if (item.topic.includes('Chess Sports')) {
        assert.equal(report.articleType, 'NEWS');
        const claimTexts = report.claims.map(c => c.text).join(' | ');
        assert.ok(!/Updated\s*-\s*December\s*07|Credit:\s*FIDE|Active Subscription/i.test(claimTexts), 'Metadata/credit noise must not appear in claims');
        assert.equal(report.claims[0].verdict.status, 'SUPPORTED');
        assert.equal(report.primarySourceCheck.status, 'FOUND', 'Should identify official FIDE primary record');
      } else if (item.topic.includes('NDTV')) {
        assert.equal(report.articleType, 'NEWS');
        const c0 = report.claims.find(c => c.id === 'clm_0');
        const cHist = report.claims.find(c => c.verdict.temporalComponents?.isCompoundTemporalClaim);
        const cQuote = report.claims.find(c => c.claimType === 'Quote');
        assert.equal(c0.verdict.coverageSummary.supportingIndependentSourcesCount, 0);
        assert.ok(cHist, 'Expected historical/current temporal claim');
        assert.equal(cHist.verdict.temporalComponents?.historical?.status, 'SUPPORTED');
        assert.equal(cHist.verdict.temporalComponents?.currentStatus?.status, 'UNVERIFIED');
        assert.ok(cQuote, 'Expected Quote claim');
        assert.equal(cQuote.verdict.attribution?.status, 'CONFIRMED');
      } else if (item.topic.includes('Alt News')) {
        assert.equal(report.articleType, 'FACT_CHECK');
        assert.ok(report.factChecks.foundCount >= 1);
      } else if (item.topic.includes('The Onion')) {
        assert.equal(report.articleType, 'SATIRE');
        assert.equal(report.credibilityScore, null);
        assert.ok(report.claims.every(c => c.verdict.status === 'SATIRE'));
      }

      return `id=${report.id}, type=${report.articleType}, score=${report.scoreDisplay}, claims=${report.claims.map(c => `${c.id}[${c.claimType}:${c.verdict.status}]`).join(' ')}`;
    });
  }
}

let failed = 0;
for (const r of results) {
  if (r.status === 'FAIL') failed++;
  console.log(`[${r.status}] (${r.topic}) ${r.name} -> ${r.details || r.error}`);
}
console.log(`\nSummary: ${results.length - failed}/${results.length} passed.`);
if (failed > 0) process.exit(1);
