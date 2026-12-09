import assert from 'node:assert/strict';
import { classifyClaimType } from '../claimExtractor.js';
import {
  normalizeGoldLabel,
  mapVerdictToCanonicalLabel,
  computeEvaluationMetricsFromRecords,
  evaluateSingleBenchmarkItem,
  runBenchmarkEvaluation,
  runDualTrackBenchmarkEvaluation,
  checkValidatedEligibility,
  hashClaimText
} from '../evaluator.js';
import { EVALUATION_DATASET, buildBenchmarkAuditReport, calculateEvaluationMetrics } from '../evaluationData.js';

export async function runEvaluatorTests(registerCase) {
  await registerCase('Evaluator: Metrics & Matrix', 'Computes multi-class confusion matrix, precision, recall, F1, and macro-F1 accurately', () => {
    const records = [
      { id: '1', domain: 'Health', lang: 'en', goldLabel: 'SUPPORTED', predictedLabel: 'SUPPORTED', outcome: 'EVALUATED' },
      { id: '2', domain: 'Health', lang: 'en', goldLabel: 'SUPPORTED', predictedLabel: 'UNVERIFIED', outcome: 'EVALUATED' },
      { id: '3', domain: 'Politics', lang: 'en', goldLabel: 'CONTRADICTED', predictedLabel: 'CONTRADICTED', outcome: 'EVALUATED' },
      { id: '4', domain: 'Science', lang: 'en', goldLabel: 'UNVERIFIED', predictedLabel: 'UNVERIFIED', outcome: 'EVALUATED' },
      { id: '5', domain: 'Business', lang: 'en', goldLabel: 'MIXED', predictedLabel: 'SUPPORTED', outcome: 'EVALUATED' }
    ];

    const report = computeEvaluationMetricsFromRecords(records, { snapshotStatus: 'READY' });
    assert.equal(report.datasetSize, 5);
    assert.equal(report.evaluatedCount, 5);
    assert.equal(report.excludedCount, 0);
    assert.equal(report.failedCount, 0);
    assert.equal(report.correctCount, 3);
    assert.equal(report.metrics.accuracy, 60);

    // SUPPORTED: TP=1, FP=1 (id 5), FN=1 (id 2) -> P=50, R=50, F1=50
    assert.equal(report.perClass.SUPPORTED.tp, 1);
    assert.equal(report.perClass.SUPPORTED.fp, 1);
    assert.equal(report.perClass.SUPPORTED.fn, 1);
    assert.equal(report.perClass.SUPPORTED.precision, 50);
    assert.equal(report.perClass.SUPPORTED.recall, 50);
    assert.equal(report.perClass.SUPPORTED.f1, 50);

    // CONTRADICTED: TP=1, FP=0, FN=0 -> P=100, R=100, F1=100
    assert.equal(report.perClass.CONTRADICTED.f1, 100);

    // UNVERIFIED: TP=1, FP=1 (id 2), FN=0 -> P=50, R=100, F1=66.67
    assert.equal(report.perClass.UNVERIFIED.precision, 50);
    assert.equal(report.perClass.UNVERIFIED.recall, 100);
    assert.equal(report.perClass.UNVERIFIED.f1, 66.67);

    // MIXED: TP=0, FP=0, FN=1 -> predictedCount=0 (precision=null undefined, R=0, F1=0)
    assert.equal(report.perClass.MIXED.precision, null);
    assert.equal(report.perClass.MIXED.precisionUndefined, true);
    assert.equal(report.perClass.MIXED.recall, 0);
    assert.equal(report.perClass.MIXED.f1, 0);

    // Macro F1 = (50 + 100 + 66.6667 + 0) / 4 = 54.17
    assert.equal(report.metrics.macroF1, 54.17);
    return `Accuracy=${report.metrics.accuracy}%, MacroF1=${report.metrics.macroF1}%`;
  });

  await registerCase('Evaluator: Zero-Support False Positives', 'Predicted-only class with 0 gold support penalizes Macro Precision and Macro F1 instead of being hidden', () => {
    const records = [
      { id: 'z1', domain: 'General', lang: 'en', goldLabel: 'SUPPORTED', predictedLabel: 'SUPPORTED', outcome: 'EVALUATED' },
      { id: 'z2', domain: 'General', lang: 'en', goldLabel: 'CONTRADICTED', predictedLabel: 'NOT_APPLICABLE', outcome: 'EVALUATED' }
    ];
    const report = computeEvaluationMetricsFromRecords(records, { snapshotStatus: 'READY' });

    // NOT_APPLICABLE has support=0, predictedCount=1, tp=0, fp=1
    assert.equal(report.perClass.NOT_APPLICABLE.support, 0);
    assert.equal(report.perClass.NOT_APPLICABLE.predictedCount, 1);
    assert.equal(report.perClass.NOT_APPLICABLE.precision, 0);
    assert.equal(report.perClass.NOT_APPLICABLE.precisionUndefined, false);
    assert.equal(report.perClass.NOT_APPLICABLE.recall, null);
    assert.equal(report.perClass.NOT_APPLICABLE.recallUndefined, true, 'Zero-support recall must be undefined (null), distinct from 0');
    assert.equal(report.perClass.NOT_APPLICABLE.f1, 0);
    assert.equal(report.perClass.NOT_APPLICABLE.f1Undefined, false);

    // Macro Precision averages over [SUPPORTED(100), CONTRADICTED(0), NOT_APPLICABLE(0)] = 33.33% (NOT 50%!)
    assert.deepEqual(report.metrics.macroConventions.precisionClasses, ['SUPPORTED', 'CONTRADICTED', 'NOT_APPLICABLE']);
    assert.equal(report.metrics.macroPrecision, 33.33);

    // Macro Recall averages strictly over [SUPPORTED(100), CONTRADICTED(0)] = 50%
    assert.deepEqual(report.metrics.macroConventions.recallClasses, ['SUPPORTED', 'CONTRADICTED']);
    assert.equal(report.metrics.macroRecall, 50);

    // Macro F1 averages over [SUPPORTED(100), CONTRADICTED(0), NOT_APPLICABLE(0)] = 33.33%
    assert.deepEqual(report.metrics.macroConventions.f1Classes, ['SUPPORTED', 'CONTRADICTED', 'NOT_APPLICABLE']);
    assert.equal(report.metrics.macroF1, 33.33);
    return `MacroP=${report.metrics.macroPrecision}%, MacroR=${report.metrics.macroRecall}%, MacroF1=${report.metrics.macroF1}%`;
  });

  await registerCase('Evaluator: Audited Schema & Integrity', 'All 50 benchmark records have required structured fields, provenance, clusters, snapshots, and audit trails', async () => {
    assert.equal(EVALUATION_DATASET.length, 50);
    for (const item of EVALUATION_DATASET) {
      assert.ok(item.id, 'Missing id');
      assert.ok(item.cleanClaim, `Missing cleanClaim on ${item.id}`);
      assert.ok(item.lang, `Missing lang on ${item.id}`);
      assert.ok(item.domain, `Missing domain on ${item.id}`);
      assert.ok(item.claimType, `Missing claimType on ${item.id}`);
      assert.ok(item.goldVerdict, `Missing goldVerdict on ${item.id}`);
      assert.ok(item.goldLabelProvenance?.sourceType, `Missing goldLabelProvenance on ${item.id}`);
      assert.ok(Array.isArray(item.evidenceReferences) && item.evidenceReferences.length > 0, `Missing evidenceReferences on ${item.id}`);
      assert.ok(['VALID', 'REVIEW_REQUIRED'].includes(item.reviewStatus), `Invalid reviewStatus on ${item.id}`);
      assert.ok(item.eventClusterId, `Missing eventClusterId on ${item.id}`);
      assert.ok(item.snapshotId, `Missing snapshotId on ${item.id}`);
      assert.ok(item.auditTrail?.originalGoldLabel, `Missing auditTrail on ${item.id}`);
    }

    const e21 = EVALUATION_DATASET.find(x => x.id === 'eval_21');
    const e24 = EVALUATION_DATASET.find(x => x.id === 'eval_24');
    assert.equal(e21.eventClusterId, e24.eventClusterId, 'Multilingual 5G COVID hoax variants must share eventClusterId');

    const e34 = EVALUATION_DATASET.find(x => x.id === 'eval_34');
    assert.equal(e34.reviewStatus, 'REVIEW_REQUIRED');
    assert.equal(e34.auditStatus, 'MALFORMED_TEXT');
    assert.ok(!/\(ખોટો મેસેજ\)/.test(e34.cleanClaim), 'cleanClaim must strip label leakage while preserving original claim');

    const audit = buildBenchmarkAuditReport(EVALUATION_DATASET);
    assert.equal(audit.counts.total, 50);
    assert.equal(audit.counts.valid + audit.counts.reviewRequired, 50);
    return `Schema 50/50 valid (VALID=${audit.counts.valid}, REVIEW_REQUIRED=${audit.counts.reviewRequired})`;
  });

  await registerCase('Evaluator: Label Integrity', 'UNVERIFIED is never mapped to CONTRADICTED and non-factual types map to NOT_APPLICABLE', () => {
    assert.equal(mapVerdictToCanonicalLabel('UNVERIFIED', 'Fact'), 'UNVERIFIED');
    assert.equal(mapVerdictToCanonicalLabel('WIDELY REPORTED UNVERIFIED', 'Fact'), 'UNVERIFIED');
    assert.notEqual(mapVerdictToCanonicalLabel('UNVERIFIED', 'Fact'), 'CONTRADICTED');
    assert.equal(mapVerdictToCanonicalLabel('PARTIALLY SUPPORTED', 'Fact'), 'MIXED');
    assert.equal(mapVerdictToCanonicalLabel('MIXED EVIDENCE', 'Fact'), 'MIXED');
    assert.equal(mapVerdictToCanonicalLabel('SATIRE', 'Fact'), 'NOT_APPLICABLE');
    assert.equal(mapVerdictToCanonicalLabel('OPINION', 'Opinion'), 'NOT_APPLICABLE');
    assert.equal(mapVerdictToCanonicalLabel('PREDICTION', 'Prediction'), 'NOT_APPLICABLE');
    assert.equal(mapVerdictToCanonicalLabel('SEARCH FAILED', 'Fact'), 'FAILED');
    return 'All canonical label mappings verified';
  });

  await registerCase('Evaluator: Exclusion & Failures', 'Excludes missing/tainted gold labels and penalizes failed examples without counting them correct', async () => {
    const missingGold = { id: 'ex_1', claim: 'Valid statement without label.', domain: 'Health', lang: 'en', groundTruth: '' };
    const predLeakGold = { id: 'ex_2', claim: 'Some statement.', domain: 'Health', lang: 'en', groundTruth: 'SUPPORTED', labelOrigin: 'model_prediction' };
    const pubLeakGold = { id: 'ex_3', claim: 'Another statement.', domain: 'Health', lang: 'en', groundTruth: 'SUPPORTED', labelOrigin: 'publisher_reputation' };
    const missingSnap = { id: 'fail_1', claim: 'Mars has two natural satellites Phobos and Deimos.', domain: 'Science', lang: 'en', groundTruth: 'SUPPORTED' };
    const searchErrClaim = 'Alpha Beta Gamma Delta station opened in 2026.';
    const searchErrSnap = {
      snapshotId: 'snap_err',
      benchmarkId: 'fail_2',
      claimHash: hashClaimText(searchErrClaim),
      capturedAt: '2026-12-09T12:00:00Z',
      evidence: {
        attemptedQueries: ['Alpha Beta'],
        providersUsed: ['News Aggregation Feed'],
        providerErrors: ['HTTP 429', 'Bing timeout'],
        collectedArticles: []
      },
      factCheckCandidates: [],
      officialCandidates: []
    };
    const fail2 = { id: 'fail_2', claim: searchErrClaim, domain: 'Tech & AI', lang: 'en', groundTruth: 'SUPPORTED' };

    const validClaim = 'Test verified statement from independent outlets in November 2026.';
    const validSnap = {
      snapshotId: 'snap_ok',
      benchmarkId: 'ok_1',
      claimHash: hashClaimText(validClaim),
      capturedAt: '2026-12-09T12:00:00Z',
      evidence: {
        attemptedQueries: ['Test verified statement November 2026'],
        providersUsed: ['News Aggregation Feed'],
        providerErrors: [],
        collectedArticles: [
          {
            sourceName: 'Reuters',
            publisherDomain: 'reuters.com',
            articleTitle: 'Test verified statement confirmed in November 2026 report',
            snippet: 'Test verified statement from independent outlets in November 2026 is confirmed.',
            url: 'https://reuters.com/test-1',
            publishedAt: '2026-11-20T10:00:00Z',
            outletTier: 'major',
            sourceWeight: 1.4
          },
          {
            sourceName: 'Associated Press',
            publisherDomain: 'apnews.com',
            articleTitle: 'Independent outlets confirm test verified statement in November 2026',
            snippet: 'Official release confirms test verified statement in November 2026.',
            url: 'https://apnews.com/test-2',
            publishedAt: '2026-11-21T10:00:00Z',
            outletTier: 'major',
            sourceWeight: 1.4
          }
        ]
      },
      factCheckCandidates: [],
      officialCandidates: []
    };
    const ok1 = { id: 'ok_1', claim: validClaim, domain: 'Politics', lang: 'en', groundTruth: 'SUPPORTED' };

    const snapshotsById = new Map([
      ['fail_2', searchErrSnap],
      ['ok_1', validSnap]
    ]);

    const res = await runBenchmarkEvaluation([missingGold, predLeakGold, pubLeakGold, missingSnap, fail2, ok1], { snapshotsById });
    assert.equal(res.datasetSize, 6);
    assert.equal(res.excludedCount, 3, '3 invalid/tainted gold labels must be excluded');
    assert.equal(res.failedCount, 2, 'Missing snapshot and SEARCH FAILED must be recorded as failedCount=2');
    assert.equal(res.evaluatedCount, 1);
    assert.equal(res.correctCount, 1);
    // Strict accuracy = 1 / (1 evaluated + 2 failed) = 33.33%, NOT 100%!
    assert.equal(res.metrics.accuracy, 33.33, 'Failed evaluations must reduce overall accuracy and never count as correct');
    assert.equal(res.confusionMatrix.matrix.SUPPORTED.FAILED, 2);
    assert.ok(res.results.find(r => r.id === 'ex_1').exclusionReason);
    assert.ok(res.results.find(r => r.id === 'ex_2').exclusionReason.includes('disallowed'));
    assert.equal(normalizeGoldLabel({ groundTruth: 'SUPPORTED' }).valid, true);
    return `Excluded=3, Failed=2, Evaluated=1, StrictAccuracy=${res.metrics.accuracy}%`;
  });

  await registerCase('Evaluator: Determinism & Reputation Isolation', 'Frozen inputs produce identical results and publisher reputation cannot turn empty evidence into SUPPORTED', async () => {
    const claimText = 'A major conglomerate silently closed fourteen factories in December 2026.';
    const emptySnapshot = {
      snapshotId: 'snap_iso_1',
      benchmarkId: 'iso_1',
      claimHash: hashClaimText(claimText),
      capturedAt: '2026-12-09T12:00:00Z',
      evidence: {
        attemptedQueries: ['major conglomerate closed fourteen factories'],
        providersUsed: ['News Aggregation Feed'],
        providerErrors: [],
        collectedArticles: []
      },
      factCheckCandidates: [],
      officialCandidates: []
    };

    const row = { id: 'iso_1', claim: claimText, domain: 'Finance', lang: 'en', groundTruth: 'UNVERIFIED', sourceWeight: 1.5, reliabilityTier: 'Gold Standard Wire' };
    const runA = await evaluateSingleBenchmarkItem(row, emptySnapshot);
    const runB = await evaluateSingleBenchmarkItem(row, emptySnapshot);
    assert.equal(runA.predictedLabel, 'UNVERIFIED', 'Zero evidence must yield UNVERIFIED even if item metadata carries high reputation fields');
    assert.deepEqual(runA, runB, 'Repeated evaluation over frozen snapshot must be bit-identical');

    // Also run the full live-frozen 50-claim benchmark twice to assert repeatability
    const eval1 = await calculateEvaluationMetrics({ evaluatedAt: '2026-12-09T00:00:00.000Z' });
    const eval2 = await calculateEvaluationMetrics({ evaluatedAt: '2026-12-09T00:00:00.000Z' });
    assert.equal(eval1.datasetSize, EVALUATION_DATASET.length);
    assert.deepEqual(eval1.confusionMatrix, eval2.confusionMatrix, 'Full 50-claim confusion matrix must be identical across deterministic replays');
    assert.deepEqual(eval1.metrics, eval2.metrics, 'Full 50-claim metrics must be identical across deterministic replays');
    return `50-claim deterministic replay verified (validatedAccuracy=${eval1.metrics.accuracy}%, macroP=${eval1.metrics.macroPrecision}%, macroF1=${eval1.metrics.macroF1}%, validated=${eval1.validatedCount}/${eval1.totalSamples})`;
  });

  await registerCase('Evaluator: Dual-Track Review Status Gates', 'Enforces VALID, REVIEW_REQUIRED, HUMAN_APPROVED (with complete evidence), HUMAN_REJECTED, and track isolation', async () => {
    const mkSnap = (id, claim) => ({
      snapshotId: `snap_${id}`,
      benchmarkId: id,
      claimHash: hashClaimText(claim),
      capturedAt: '2026-12-09T12:00:00Z',
      evidence: {
        attemptedQueries: [claim],
        providersUsed: ['News Aggregation Feed'],
        providerErrors: [],
        collectedArticles: []
      },
      factCheckCandidates: [],
      officialCandidates: []
    });

    const cValid = 'Alpha agency ratified charter updates in October 2025.';
    const cRev = 'Anonymous blogger claims comet will turn purple next month.';
    const cAppOk = 'Beta court issued tax ruling in November 2025.';
    const cAppNoEv = 'Gamma panel announced secret merger without citations.';
    const cRej = 'Delta rumor rejected by human reviewers for malformed framing.';

    const items = [
      {
        id: 't_valid', claim: cValid, domain: 'Politics', lang: 'en', claimType: 'FACTUAL',
        groundTruth: 'UNVERIFIED', reviewStatus: 'VALID', auditStatus: 'VALID',
        goldLabelProvenance: { sourceType: 'PUBLISHED_IFCN_FACT_CHECK_RECORD', independentEvidenceInSnapshot: true },
        evidenceReferences: ['Reuters: Alpha agency charter update']
      },
      {
        id: 't_rev', claim: cRev, domain: 'Science', lang: 'en', claimType: 'PREDICTION_SPECULATIVE',
        groundTruth: 'UNVERIFIED', reviewStatus: 'REVIEW_REQUIRED', auditStatus: 'AMBIGUOUS_CLAIM_TYPE',
        goldLabelProvenance: { sourceType: 'SYNTHETIC_BENCHMARK_ITEM', independentEvidenceInSnapshot: false },
        evidenceReferences: ['NONE_IN_SNAPSHOT']
      },
      {
        id: 't_app_ok', claim: cAppOk, domain: 'Finance', lang: 'en', claimType: 'FACTUAL',
        groundTruth: 'UNVERIFIED', reviewStatus: 'HUMAN_APPROVED', auditStatus: 'VALID',
        goldLabelProvenance: { sourceType: 'PUBLISHED_COURT_RECORD', independentEvidenceInSnapshot: false },
        evidenceReferences: ['Official Court Docket 2025-11']
      },
      {
        id: 't_app_noev', claim: cAppNoEv, domain: 'Finance', lang: 'en', claimType: 'FACTUAL',
        groundTruth: 'UNVERIFIED', reviewStatus: 'HUMAN_APPROVED', auditStatus: 'VALID',
        goldLabelProvenance: { sourceType: 'SYNTHETIC_BENCHMARK_ITEM', independentEvidenceInSnapshot: false },
        evidenceReferences: ['NONE_SUFFICIENT_IN_SNAPSHOT']
      },
      {
        id: 't_rej', claim: cRej, domain: 'General', lang: 'en', claimType: 'FACTUAL',
        groundTruth: 'CONTRADICTED', reviewStatus: 'HUMAN_REJECTED', auditStatus: 'MALFORMED_TEXT',
        goldLabelProvenance: { sourceType: 'SYNTHETIC_BENCHMARK_ITEM', independentEvidenceInSnapshot: false },
        evidenceReferences: ['FactCheck: Refuted rumor']
      }
    ];

    const snapshotsById = new Map(items.map(it => [it.id, mkSnap(it.id, it.claim)]));
    const dual = await runDualTrackBenchmarkEvaluation(items, { snapshotsById });

    // Track A Validated includes t_valid and t_app_ok only; excludes REVIEW_REQUIRED, HUMAN_APPROVED without real evidence, and HUMAN_REJECTED
    assert.deepEqual(dual.validatedTrack.includedIds, ['t_valid', 't_app_ok']);
    assert.equal(dual.validatedTrack.evaluatedCount, 2);
    assert.equal(dual.validatedTrack.excludedCount, 3);
    assert.equal(checkValidatedEligibility(items[3]).eligible, false, 'HUMAN_APPROVED without real evidenceReferences must be blocked');

    // Track B Provisional includes VALID + HUMAN_APPROVED + REVIEW_REQUIRED (4 items), excludes HUMAN_REJECTED
    assert.deepEqual(dual.provisionalTrack.includedIds, ['t_valid', 't_rev', 't_app_ok', 't_app_noev']);
    assert.equal(dual.provisionalTrack.evaluatedCount, 4);
    assert.equal(dual.provisionalTrack.excludedCount, 1);

    // Ensure Track A exclusion did not mutate Track B record
    const trackBRev = dual.provisionalTrack.results.find(r => r.id === 't_rev');
    const trackARev = dual.validatedTrack.results.find(r => r.id === 't_rev');
    assert.equal(trackARev.outcome, 'EXCLUDED');
    assert.equal(trackBRev.outcome, 'EVALUATED', 'Track A must not mutate Track B records');

    // Full 50-record check: Track A = 19 VALID, Track B = 50 Provisional
    const prodDual = await calculateEvaluationMetrics({ evaluatedAt: '2026-12-09T00:00:00.000Z' });
    assert.equal(prodDual.validatedTrack.evaluatedCount, 19);
    assert.equal(prodDual.validatedTrack.excludedCount, 31);
    assert.equal(prodDual.provisionalTrack.evaluatedCount, 50);
    assert.equal(prodDual.provisionalTrack.label, 'Provisional results — includes records awaiting human review.');
    return `TrackA=${prodDual.validatedTrack.evaluatedCount}/50 (acc=${prodDual.validatedTrack.metrics.accuracy}%), TrackB=${prodDual.provisionalTrack.evaluatedCount}/50 (acc=${prodDual.provisionalTrack.metrics.accuracy}%)`;
  });

  await registerCase('Evaluator: Prediction vs Scheduled Announcements', 'Distinguishes verifiable scheduled plans and past announcement outcomes from speculative forecasts', () => {
    const forecast = classifyClaimType('Artificial intelligence could take over critical hospital systems within the next 6 months.');
    assert.equal(forecast.claimType, 'Prediction', 'Genuine risk forecast must stay Prediction');

    const schedule1 = classifyClaimType('NASA is scheduled to launch the Artemis II mission in April 2027.');
    assert.equal(schedule1.claimType, 'Fact', 'Explicit scheduled event must be Fact, not Prediction');
    assert.equal(schedule1.claimSubType, 'Scheduled Announcement / Plan');

    const schedule2 = classifyClaimType('The new metro rail terminal will be inaugurated next month by the transit board.');
    assert.equal(schedule2.claimType, 'Fact', 'Concrete scheduled opening next month must not fall into modal speculation');

    const pastOutcome = classifyClaimType('Earlier this year officials announced the bridge project would open within six months, and operations began as scheduled.');
    assert.equal(pastOutcome.claimType, 'Fact', 'Historical check of whether an announced event occurred must be Fact');
    return 'Speculative forecast vs verifiable schedule vs past-announcement outcome verified';
  });

  await registerCase('Global Opinion vs Verifiable Rankings & Adjectives', 'Separates personal opinions from factual claims with subjective adjectives, verifiable rankings, and multi-domain reports', async () => {
    // 1. Factual claims containing subjective/superlative adjectives or regulatory imperatives
    assert.equal(
      classifyClaimType('The airline suffered its worst operational disruption in 20 years after the winter storm.').claimType,
      'Fact',
      'Bounded historical superlative record must classify as Fact'
    );
    assert.equal(
      classifyClaimType('The museum opened the best-selling botanical exhibition of 2025 in London.').claimType,
      'Fact',
      'Compound factual descriptor best-selling must classify as Fact'
    );
    assert.equal(
      classifyClaimType('Under federal FAA safety rules, carriers must recall defective turbine parts immediately.').claimType,
      'Fact',
      'Statutory/regulatory compliance mandate must classify as Fact'
    );

    // 2. Genuine personal opinions & normative commentary stay Opinion -> NOT_APPLICABLE
    const op1 = classifyClaimType('I think the referee made an unfair and terrible call that ruined the game.');
    assert.equal(op1.claimType, 'Opinion');
    assert.equal(mapVerdictToCanonicalLabel('OPINION', op1.claimType), 'NOT_APPLICABLE');

    const op2 = classifyClaimType('In my view, that stadium is overrated and the league should apologize.');
    assert.equal(op2.claimType, 'Opinion');
    assert.equal(mapVerdictToCanonicalLabel('OPINION', op2.claimType), 'NOT_APPLICABLE');

    const op3 = classifyClaimType('City X is the worst holiday destination and deserves harsh criticism.');
    assert.equal(op3.claimType, 'Opinion');

    // 3. Verifiable institutional rankings, honors & comparisons classify as Fact
    assert.equal(
      classifyClaimType('Skytrax ranked Changi Airport the best airport in the world in 2025.').claimType,
      'Fact'
    );
    assert.equal(
      classifyClaimType('The Academy Awards honored the drama with Best Picture during the 2024 ceremony.').claimType,
      'Fact'
    );
    assert.equal(
      classifyClaimType('An international cultural agency officially declared a regional poem the best literary work in history.').claimType,
      'Fact'
    );

    // 4. Multi-domain cross-publisher check (Business & Sports) + eval_27 end-to-end replay
    const evalReport = await calculateEvaluationMetrics({ evaluatedAt: '2026-12-09T00:00:00.000Z' });
    const eval27 = evalReport.validatedTrack.results.find(r => r.id === 'eval_27');
    assert.equal(eval27.detectedClaimType, 'Fact', 'eval_27 must classify as Fact via general institutional designation rule');
    assert.equal(eval27.predictedLabel, 'CONTRADICTED', 'eval_27 must now reach CONTRADICTED using frozen Vishvas News & Snopes fact-checks');
    return `Global opinion & ranking separation verified; eval_27=${eval27.predictedLabel}, TrackA_Acc=${evalReport.validatedTrack.metrics.accuracy}%`;
  });
}

// Allow standalone execution
const isMain = process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('evaluatorTests.mjs');
if (isMain) {
  const outcomes = [];
  await runEvaluatorTests(async (topic, name, fn) => {
    try {
      const details = await fn();
      outcomes.push({ topic, name, status: 'PASS', details });
    } catch (err) {
      outcomes.push({ topic, name, status: 'FAIL', error: err.message });
    }
  });
  let fails = 0;
  for (const r of outcomes) {
    if (r.status === 'FAIL') fails++;
    console.log(`[${r.status}] (${r.topic}) ${r.name} -> ${r.details || r.error}`);
  }
  console.log(`\nEvaluator Tests: ${outcomes.length - fails}/${outcomes.length} passed.`);
  if (fails > 0) process.exit(1);
}
