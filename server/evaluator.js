import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { extractClaims, detectLanguage } from './claimExtractor.js';
import {
  retrieveMultiSourceEvidence,
  queryFactCheckers,
  checkPrimarySource,
  discoverOfficialPrimarySources
} from './evidenceRetriever.js';
import { computeClaimVerdict, REPORT_VERSION } from './verdictEngine.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const BENCHMARK_VERSION = '2.2.0-dual-track';
export const DEFAULT_SNAPSHOT_FILE = path.join(__dirname, 'data', 'benchmarkSnapshots.json');

export const REVIEW_STATUSES = [
  'VALID',
  'REVIEW_REQUIRED',
  'HUMAN_APPROVED',
  'HUMAN_REJECTED'
];

export const EVALUATION_CLASSES = [
  'SUPPORTED',
  'CONTRADICTED',
  'UNVERIFIED',
  'MIXED',
  'NOT_APPLICABLE'
];

export const CONFUSION_COLUMNS = [...EVALUATION_CLASSES, 'FAILED'];

const PLACEHOLDER_EVIDENCE_PREFIX = /^(?:NONE_IN_SNAPSHOT|NONE_SUFFICIENT_IN_SNAPSHOT|PENDING|TBD|N\/A)\b/i;

export function normalizeReviewStatus(item = {}) {
  const st = String(item.reviewStatus || '').trim().toUpperCase();
  if (REVIEW_STATUSES.includes(st)) return st;
  return 'REVIEW_REQUIRED';
}

export function hasAdequateEvidenceReferences(item = {}) {
  const refs = Array.isArray(item.evidenceReferences) ? item.evidenceReferences : [];
  const substantive = refs
    .map(r => String(r || '').trim())
    .filter(r => r.length > 0 && !PLACEHOLDER_EVIDENCE_PREFIX.test(r));
  return substantive.length > 0;
}

/**
 * Strict gate for Track A (Validated Benchmark):
 * Only VALID or HUMAN_APPROVED records with valid independent gold labels, clean text,
 * adequate non-placeholder evidence references, and appropriate claim types may enter.
 */
export function checkValidatedEligibility(item = {}) {
  const goldCheck = normalizeGoldLabel(item);
  if (!goldCheck.valid) {
    return { eligible: false, reason: goldCheck.reason };
  }

  const revStatus = normalizeReviewStatus(item);
  if (revStatus === 'HUMAN_REJECTED') {
    return { eligible: false, reason: 'Excluded: reviewStatus is HUMAN_REJECTED.' };
  }
  if (revStatus === 'REVIEW_REQUIRED') {
    return { eligible: false, reason: `Excluded: reviewStatus is REVIEW_REQUIRED (${item.auditStatus || 'awaiting human review'}).` };
  }

  const auditSt = String(item.auditStatus || 'VALID').trim().toUpperCase();
  if (auditSt === 'MALFORMED_TEXT') {
    return { eligible: false, reason: 'Excluded: malformed claim text (auditStatus=MALFORMED_TEXT).' };
  }
  if (revStatus === 'VALID' && auditSt !== 'VALID') {
    return { eligible: false, reason: `Excluded: auditStatus is ${auditSt} (must be VALID).` };
  }
  if (auditSt === 'AMBIGUOUS_CLAIM_TYPE' || (item.claimType === 'PREDICTION_SPECULATIVE' && ['SUPPORTED', 'CONTRADICTED', 'MIXED'].includes(goldCheck.label))) {
    return { eligible: false, reason: 'Excluded: ambiguous or mismatched claim type for validated scoring.' };
  }

  if (!hasAdequateEvidenceReferences(item)) {
    return { eligible: false, reason: 'Excluded: lacks adequate independent evidence references (placeholder or empty evidenceReferences).' };
  }

  const provSource = String(item.goldLabelProvenance?.sourceType || '').trim();
  if (!provSource) {
    return { eligible: false, reason: 'Excluded: missing independent gold-label provenance.' };
  }
  if (revStatus === 'HUMAN_APPROVED' && provSource.toUpperCase() === 'SYNTHETIC_BENCHMARK_ITEM' && !item.goldLabelProvenance?.independentEvidenceInSnapshot) {
    return { eligible: false, reason: 'Excluded: HUMAN_APPROVED synthetic item lacks independent evidence verification.' };
  }

  return { eligible: true, reason: null };
}

/**
 * Eligibility gate for Track B (Provisional Benchmark):
 * Includes VALID, HUMAN_APPROVED, and REVIEW_REQUIRED records with valid gold labels; excludes only HUMAN_REJECTED or missing/invalid gold labels.
 */
export function checkProvisionalEligibility(item = {}) {
  const goldCheck = normalizeGoldLabel(item);
  if (!goldCheck.valid) {
    return { eligible: false, reason: goldCheck.reason };
  }
  const revStatus = normalizeReviewStatus(item);
  if (revStatus === 'HUMAN_REJECTED') {
    return { eligible: false, reason: 'Excluded: reviewStatus is HUMAN_REJECTED.' };
  }
  return { eligible: true, reason: null };
}

const DISALLOWED_GOLD_ORIGINS = new Set([
  'model_prediction',
  'proofdesk_prediction',
  'auto_prediction',
  'publisher_reputation',
  'source_weight',
  'source_tier'
]);

export function hashClaimText(text = '') {
  return crypto.createHash('sha256').update(String(text || '').trim(), 'utf8').digest('hex');
}

export function normalizeGoldLabel(item = {}) {
  const origin = String(item.labelOrigin || item.goldOrigin || '').trim().toLowerCase();
  if (origin && DISALLOWED_GOLD_ORIGINS.has(origin)) {
    return {
      valid: false,
      label: null,
      reason: `Gold label origin "${origin}" is disallowed (cannot use model predictions or publisher reputation as ground truth).`
    };
  }

  const raw = String(item.groundTruth ?? '').trim().toUpperCase();
  if (!raw) {
    return {
      valid: false,
      label: null,
      reason: 'Missing independent gold label.'
    };
  }

  if (raw === 'SUPPORTED' || raw === 'CONTRADICTED' || raw === 'UNVERIFIED' || raw === 'MIXED') {
    return { valid: true, label: raw, reason: null };
  }
  if (raw === 'PARTIALLY SUPPORTED' || raw === 'PARTIALLY_SUPPORTED' || raw === 'MIXED EVIDENCE') {
    return { valid: true, label: 'MIXED', reason: null };
  }
  if (raw === 'NOT APPLICABLE' || raw === 'NOT_APPLICABLE' || raw === 'N/A' || raw === 'SATIRE' || raw === 'OPINION' || raw === 'PREDICTION') {
    return { valid: true, label: 'NOT_APPLICABLE', reason: null };
  }

  return {
    valid: false,
    label: null,
    reason: `Unrecognized gold label "${raw}".`
  };
}

/**
 * Canonically maps Proof Desk verdict.status to benchmark evaluation classes.
 * Strictly preserves UNVERIFIED separate from CONTRADICTED and non-factual types as NOT_APPLICABLE.
 */
export function mapVerdictToCanonicalLabel(verdictStatus = '', claimType = '') {
  const st = String(verdictStatus || '').trim().toUpperCase();
  const cType = String(claimType || '').trim().toUpperCase();

  if (!st || st === 'SEARCH FAILED') return 'FAILED';
  if (st === 'SUPPORTED') return 'SUPPORTED';
  if (st === 'CONTRADICTED') return 'CONTRADICTED';
  if (st === 'PARTIALLY SUPPORTED' || st === 'MIXED EVIDENCE' || st === 'MIXED') return 'MIXED';
  if (st === 'UNVERIFIED' || st === 'WIDELY REPORTED UNVERIFIED') return 'UNVERIFIED';
  if (st === 'SATIRE' || st === 'OPINION' || st === 'PREDICTION') return 'NOT_APPLICABLE';
  if (cType === 'OPINION' || cType === 'PREDICTION') return 'NOT_APPLICABLE';

  return 'FAILED';
}

function roundPct(val) {
  if (val === null || val === undefined || Number.isNaN(val)) return null;
  return +Number(val).toFixed(2);
}

/**
 * Computes multi-class confusion matrix, accuracy, precision, recall, F1, and macro-F1.
 * Failed examples remain visible in matrix[actual]['FAILED'] and reduce recall/overall accuracy.
 */
export function computeEvaluationMetricsFromRecords(records = [], meta = {}) {
  const datasetSize = records.length;
  const excludedRecords = records.filter(r => r.outcome === 'EXCLUDED');
  const failedRecords = records.filter(r => r.outcome === 'FAILED');
  const evaluatedRecords = records.filter(r => r.outcome === 'EVALUATED');
  const attemptedRecords = records.filter(r => r.outcome === 'EVALUATED' || r.outcome === 'FAILED');

  const matrix = {};
  for (const actual of EVALUATION_CLASSES) {
    matrix[actual] = {};
    for (const col of CONFUSION_COLUMNS) {
      matrix[actual][col] = 0;
    }
  }

  let correctCount = 0;
  for (const rec of attemptedRecords) {
    const actual = rec.goldLabel;
    const pred = rec.outcome === 'FAILED' ? 'FAILED' : rec.predictedLabel;
    if (matrix[actual] && CONFUSION_COLUMNS.includes(pred)) {
      matrix[actual][pred] += 1;
    }
    if (rec.outcome === 'EVALUATED' && actual === pred) {
      correctCount += 1;
    }
  }

  const perClass = {};
  const precisionEntries = [];
  const recallEntries = [];
  const f1Entries = [];

  for (const cls of EVALUATION_CLASSES) {
    const tp = matrix[cls][cls];
    let fp = 0;
    for (const r of EVALUATION_CLASSES) {
      if (r !== cls) fp += matrix[r][cls];
    }
    let fn = 0;
    for (const col of CONFUSION_COLUMNS) {
      if (col !== cls) fn += matrix[cls][col];
    }

    const support = tp + fn; // includes FAILED attempts for that actual class
    const predictedCount = tp + fp;
    const isActiveOrPredicted = support > 0 || predictedCount > 0;

    // Precision is undefined (null) when predictedCount === 0; defined as tp/predictedCount when predictedCount > 0
    const precisionRatio = predictedCount > 0 ? tp / predictedCount : null;
    // Recall is undefined (null) when actual support === 0; defined as tp/support when support > 0
    const recallRatio = support > 0 ? tp / support : null;
    // F1 = 2*TP / (2*TP + FP + FN): defined (including = 0 for predicted-only false positives) whenever support > 0 || predictedCount > 0
    const f1Denom = 2 * tp + fp + fn;
    const f1Ratio = isActiveOrPredicted ? (f1Denom > 0 ? (2 * tp) / f1Denom : 0) : null;

    perClass[cls] = {
      class: cls,
      tp,
      fp,
      fn,
      support,
      predictedCount,
      failedCount: matrix[cls].FAILED,
      precision: roundPct(precisionRatio !== null ? precisionRatio * 100 : null),
      recall: roundPct(recallRatio !== null ? recallRatio * 100 : null),
      f1: roundPct(f1Ratio !== null ? f1Ratio * 100 : null),
      precisionUndefined: precisionRatio === null,
      recallUndefined: recallRatio === null,
      f1Undefined: f1Ratio === null
    };

    if (isActiveOrPredicted) {
      // Every class with support > 0 OR predictedCount > 0 enters Macro Precision & Macro F1
      precisionEntries.push({ cls, value: precisionRatio ?? 0 });
      f1Entries.push({ cls, value: f1Ratio ?? 0 });
    }
    if (support > 0) {
      // Macro Recall averages strictly over classes with actual ground-truth support > 0
      recallEntries.push({ cls, value: recallRatio ?? 0 });
    }
  }

  const attemptedCount = attemptedRecords.length;
  const evaluatedCount = evaluatedRecords.length;
  const excludedCount = excludedRecords.length;
  const failedCount = failedRecords.length;

  let metricsStatus = 'READY';
  if (datasetSize === 0 || attemptedCount === 0) {
    metricsStatus = 'UNAVAILABLE';
  } else if (evaluatedCount === 0 && failedCount > 0) {
    metricsStatus = 'FAILED';
  } else if (failedCount > 0) {
    metricsStatus = 'PARTIAL_FAILURES';
  }

  const canComputeAggregate = attemptedCount > 0 && (evaluatedCount > 0 || failedCount > 0);
  const accuracy = canComputeAggregate ? roundPct((correctCount / attemptedCount) * 100) : null;
  const completedOnlyAccuracy = evaluatedCount > 0 ? roundPct((correctCount / evaluatedCount) * 100) : null;
  const macroPrecision =
    canComputeAggregate && precisionEntries.length > 0
      ? roundPct((precisionEntries.reduce((s, x) => s + x.value, 0) / precisionEntries.length) * 100)
      : null;
  const macroRecall =
    canComputeAggregate && recallEntries.length > 0
      ? roundPct((recallEntries.reduce((s, x) => s + x.value, 0) / recallEntries.length) * 100)
      : null;
  const macroF1 =
    canComputeAggregate && f1Entries.length > 0
      ? roundPct((f1Entries.reduce((s, x) => s + x.value, 0) / f1Entries.length) * 100)
      : null;

  // Compute dataset composition & benchmark audit summary dynamically from actual dataset
  const languages = {};
  const domains = {};
  const groundTruthCounts = {};
  const reviewStatusCounts = {};
  const auditCategoryCounts = {};
  for (const rec of records) {
    const langKey = rec.lang || 'unknown';
    languages[langKey] = (languages[langKey] || 0) + 1;
    const domKey = rec.domain || 'Unspecified';
    domains[domKey] = (domains[domKey] || 0) + 1;
    const gtKey = rec.goldLabel || 'EXCLUDED';
    groundTruthCounts[gtKey] = (groundTruthCounts[gtKey] || 0) + 1;
    const revKey = rec.reviewStatus || 'UNAUDITED';
    reviewStatusCounts[revKey] = (reviewStatusCounts[revKey] || 0) + 1;
    const auditKey = rec.auditStatus || 'UNAUDITED';
    auditCategoryCounts[auditKey] = (auditCategoryCounts[auditKey] || 0) + 1;
  }

  return {
    benchmarkVersion: meta.benchmarkVersion || BENCHMARK_VERSION,
    pipelineVersion: meta.pipelineVersion ?? REPORT_VERSION,
    evaluatedAt: meta.evaluatedAt || new Date().toISOString(),
    evaluationMode: meta.evaluationMode || 'FROZEN_SNAPSHOT_REPLAY',
    snapshotStatus: meta.snapshotStatus || (failedCount > 0 && evaluatedCount === 0 ? 'MISSING' : 'READY'),
    snapshotGeneratedAt: meta.snapshotGeneratedAt || null,
    snapshotFile: meta.snapshotFile || 'server/data/benchmarkSnapshots.json',
    metricsStatus,
    datasetSize,
    attemptedCount,
    evaluatedCount,
    excludedCount,
    failedCount,
    correctCount,
    languages,
    domains,
    groundTruthCounts,
    reviewStatusCounts,
    auditCategoryCounts,
    confusionMatrix: {
      classes: EVALUATION_CLASSES,
      columns: CONFUSION_COLUMNS,
      matrix
    },
    metrics: {
      accuracy,
      completedOnlyAccuracy,
      precision: macroPrecision,
      recall: macroRecall,
      f1Score: macroF1,
      macroPrecision,
      macroRecall,
      macroF1,
      macroConventions: {
        precisionClasses: precisionEntries.map(e => e.cls),
        recallClasses: recallEntries.map(e => e.cls),
        f1Classes: f1Entries.map(e => e.cls),
        precisionRule: 'Averaged over all classes with actual support > 0 OR predictedCount > 0 (unpredicted actual classes contribute 0; false-positive predicted-only classes contribute tp/predictedCount = 0).',
        recallRule: 'Averaged over all classes with actual support > 0 (failed predictions count as FN).',
        f1Rule: 'Averaged over all classes with actual support > 0 OR predictedCount > 0 via 2*TP / (2*TP + FP + FN), so predicted-only false positives are penalized as 0 instead of hidden.',
        undefinedVsZero: 'Per-class precision is null when predictedCount === 0; per-class recall is null when support === 0; per-class f1 is 0 when predictedCount > 0 && tp === 0 (never conflating unpredicted/unsupported undefined denominators with true 0 scores).'
      }
    },
    perClass,
    results: records
  };
}

export function loadBenchmarkSnapshots(snapshotFilePath = DEFAULT_SNAPSHOT_FILE) {
  try {
    if (!fs.existsSync(snapshotFilePath)) {
      return { exists: false, generatedAt: null, snapshotsById: new Map(), error: 'Snapshot file not found.' };
    }
    const raw = JSON.parse(fs.readFileSync(snapshotFilePath, 'utf-8'));
    const items = Array.isArray(raw?.snapshots) ? raw.snapshots : Array.isArray(raw) ? raw : [];
    const map = new Map();
    for (const snap of items) {
      if (snap && snap.benchmarkId) {
        map.set(snap.benchmarkId, snap);
      }
    }
    return {
      exists: true,
      generatedAt: raw?.generatedAt || null,
      pipelineVersion: raw?.pipelineVersion || null,
      snapshotsById: map,
      error: null
    };
  } catch (err) {
    return { exists: false, generatedAt: null, snapshotsById: new Map(), error: err.message };
  }
}

/**
 * Evaluates a single benchmark item using frozen evidence snapshots against Proof Desk's real pipeline.
 */
export async function evaluateSingleBenchmarkItem(item, snapshot = null) {
  const goldCheck = normalizeGoldLabel(item);
  const baseRecord = {
    id: item.id,
    claim: item.claim,
    cleanClaim: item.cleanClaim || item.claim,
    domain: item.domain || 'Unspecified',
    lang: item.lang || 'en',
    benchmarkClaimType: item.claimType || null,
    rawGoldTruth: item.groundTruth ?? null,
    goldLabel: goldCheck.label,
    goldLabelProvenance: item.goldLabelProvenance || null,
    evidenceReferences: item.evidenceReferences || [],
    reviewStatus: item.reviewStatus || 'UNAUDITED',
    auditStatus: item.auditStatus || 'UNAUDITED',
    auditNotes: item.auditNotes || null,
    eventClusterId: item.eventClusterId || null,
    expectedSnapshotId: item.snapshotId || null,
    auditTrail: item.auditTrail || null,
    predictedLabel: null,
    rawStatus: null,
    detectedClaimType: null,
    correct: false,
    outcome: 'EXCLUDED',
    snapshotId: snapshot?.snapshotId || item.snapshotId || null,
    snapshotCapturedAt: snapshot?.capturedAt || null,
    exclusionReason: null,
    failureReason: null,
    confidence: null,
    verdictReason: null,
    evidenceCounts: null
  };

  if (!goldCheck.valid) {
    return {
      ...baseRecord,
      outcome: 'EXCLUDED',
      exclusionReason: goldCheck.reason
    };
  }

  if (!snapshot || !snapshot.evidence || !Array.isArray(snapshot.evidence.collectedArticles)) {
    return {
      ...baseRecord,
      outcome: 'FAILED',
      predictedLabel: 'FAILED',
      failureReason: 'Missing or invalid frozen evidence snapshot.'
    };
  }

  const expectedHash = hashClaimText(item.claim);
  if (snapshot.claimHash && snapshot.claimHash !== expectedHash) {
    return {
      ...baseRecord,
      outcome: 'FAILED',
      predictedLabel: 'FAILED',
      failureReason: 'Snapshot claim hash mismatch — dataset claim changed after snapshot capture.'
    };
  }

  try {
    const lang = item.lang || detectLanguage(item.claim || '');
    const referenceNowIso = snapshot.capturedAt || new Date().toISOString();
    const articleMeta = {
      title: item.claim,
      bodyText: item.claim,
      url: null,
      domain: 'benchmark-input',
      publisherName: null,
      publishedDate: null,
      referenceNowIso
    };

    const extracted = extractClaims(item.claim, item.claim, lang, articleMeta);
    const primaryClaim = extracted?.[0];
    if (!primaryClaim) {
      return {
        ...baseRecord,
        outcome: 'FAILED',
        predictedLabel: 'FAILED',
        failureReason: 'Claim extractor returned 0 claims for benchmark statement.'
      };
    }

    const evidenceData = await retrieveMultiSourceEvidence(primaryClaim, articleMeta, {
      frozenEvidence: snapshot.evidence
    });

    const factChecks = await queryFactCheckers(primaryClaim.text, primaryClaim.text, {}, {
      frozenFactCheckCandidates: Array.isArray(snapshot.factCheckCandidates) ? snapshot.factCheckCandidates : [],
      googleApiConfigured: Boolean(snapshot.googleApiConfigured)
    });

    const claimsWithEvidence = [{ claim: primaryClaim, evidenceData }];
    const discoveredOfficial = await discoverOfficialPrimarySources(articleMeta, claimsWithEvidence, {
      frozenOfficialCandidates: Array.isArray(snapshot.officialCandidates) ? snapshot.officialCandidates : []
    });
    const primarySourceCheck = checkPrimarySource(articleMeta, claimsWithEvidence, discoveredOfficial);

    const verdict = computeClaimVerdict(primaryClaim, evidenceData, primarySourceCheck, factChecks, {
      referenceNowIso
    });

    const canonicalPred = mapVerdictToCanonicalLabel(verdict?.status, primaryClaim.claimType);
    if (canonicalPred === 'FAILED') {
      return {
        ...baseRecord,
        outcome: 'FAILED',
        predictedLabel: 'FAILED',
        rawStatus: verdict?.status || 'SEARCH FAILED',
        detectedClaimType: primaryClaim.claimType,
        verdictReason: verdict?.verdictReason || null,
        failureReason:
          verdict?.status === 'SEARCH FAILED'
            ? `Snapshot recorded search failure (${verdict.verdictReason || 'provider error'}).`
            : `Unmapped verdict status "${verdict?.status}".`
      };
    }

    return {
      ...baseRecord,
      outcome: 'EVALUATED',
      predictedLabel: canonicalPred,
      rawStatus: verdict.status,
      detectedClaimType: primaryClaim.claimType,
      correct: canonicalPred === goldCheck.label,
      confidence: verdict.confidence,
      verdictReason: verdict.verdictReason,
      evidenceCounts: {
        totalRelevant: evidenceData.coverage?.totalSourcesFound || 0,
        supporting: evidenceData.supportingSources?.length || 0,
        discussing: evidenceData.discussingSources?.length || 0,
        contradicting: evidenceData.contradictingSources?.length || 0,
        independentSupporting: evidenceData.coverage?.supportingIndependentSourcesCount || 0,
        factCheckMatches: factChecks?.foundCount || 0
      }
    };
  } catch (err) {
    return {
      ...baseRecord,
      outcome: 'FAILED',
      predictedLabel: 'FAILED',
      failureReason: err.message || 'Evaluation threw an unexpected error.'
    };
  }
}

function cloneEvaluationRecord(rec) {
  return {
    ...rec,
    evidenceReferences: Array.isArray(rec.evidenceReferences) ? [...rec.evidenceReferences] : [],
    goldLabelProvenance: rec.goldLabelProvenance ? { ...rec.goldLabelProvenance } : null,
    auditTrail: rec.auditTrail ? { ...rec.auditTrail } : null,
    evidenceCounts: rec.evidenceCounts ? { ...rec.evidenceCounts } : null
  };
}

/**
 * Runs deterministic evaluation over a benchmark dataset using frozen snapshots.
 */
export async function runBenchmarkEvaluation(dataset = [], options = {}) {
  const snapshotFile = options.snapshotFile || DEFAULT_SNAPSHOT_FILE;
  const loaded = options.snapshotsById
    ? {
        exists: true,
        generatedAt: options.snapshotGeneratedAt || null,
        snapshotsById: options.snapshotsById,
        error: null
      }
    : loadBenchmarkSnapshots(snapshotFile);

  const records = [];
  for (const item of dataset) {
    const snap = loaded.snapshotsById.get(item.id) || null;
    records.push(await evaluateSingleBenchmarkItem(item, snap));
  }

  let snapshotStatus = 'READY';
  if (!loaded.exists) {
    snapshotStatus = 'MISSING';
  } else if (records.some(r => r.outcome === 'FAILED' && /Missing|invalid|hash/i.test(r.failureReason || ''))) {
    snapshotStatus = loaded.snapshotsById.size === 0 ? 'MISSING' : 'PARTIAL';
  }

  return computeEvaluationMetricsFromRecords(records, {
    benchmarkVersion: options.benchmarkVersion || BENCHMARK_VERSION,
    pipelineVersion: REPORT_VERSION,
    evaluatedAt: options.evaluatedAt || new Date().toISOString(),
    evaluationMode: 'FROZEN_SNAPSHOT_REPLAY',
    snapshotStatus,
    snapshotGeneratedAt: loaded.generatedAt,
    snapshotFile: path.relative(path.join(__dirname, '..'), snapshotFile).replace(/\\/g, '/')
  });
}

/**
 * Executes isolated Track A (Validated Benchmark) and Track B (Provisional Benchmark)
 * from identical frozen snapshots without mutating either track's records.
 */
export async function runDualTrackBenchmarkEvaluation(dataset = [], options = {}) {
  const evaluatedAt = options.evaluatedAt || new Date().toISOString();
  const baseRun = await runBenchmarkEvaluation(dataset, { ...options, evaluatedAt });
  const baseById = new Map(baseRun.results.map(r => [r.id, r]));

  const validatedRecords = [];
  const provisionalRecords = [];
  const reviewStatusSummary = {
    VALID: 0,
    REVIEW_REQUIRED: 0,
    HUMAN_APPROVED: 0,
    HUMAN_REJECTED: 0
  };

  for (const item of dataset) {
    const revSt = normalizeReviewStatus(item);
    reviewStatusSummary[revSt] = (reviewStatusSummary[revSt] || 0) + 1;

    const evaluated = baseById.get(item.id);
    if (!evaluated) continue;

    // Build Track A (Validated) record as an independent clone
    const valGate = checkValidatedEligibility(item);
    const trackARec = cloneEvaluationRecord(evaluated);
    if (!valGate.eligible) {
      trackARec.outcome = 'EXCLUDED';
      trackARec.predictedLabel = null;
      trackARec.correct = false;
      trackARec.exclusionReason = valGate.reason;
      trackARec.includedInTrack = false;
    } else {
      trackARec.includedInTrack = trackARec.outcome !== 'EXCLUDED';
    }
    trackARec.evaluationTrack = 'VALIDATED';
    validatedRecords.push(trackARec);

    // Build Track B (Provisional) record as an independent clone
    const provGate = checkProvisionalEligibility(item);
    const trackBRec = cloneEvaluationRecord(evaluated);
    if (!provGate.eligible) {
      trackBRec.outcome = 'EXCLUDED';
      trackBRec.predictedLabel = null;
      trackBRec.correct = false;
      trackBRec.exclusionReason = provGate.reason;
      trackBRec.includedInTrack = false;
    } else {
      trackBRec.includedInTrack = trackBRec.outcome !== 'EXCLUDED';
    }
    trackBRec.evaluationTrack = 'PROVISIONAL';
    provisionalRecords.push(trackBRec);
  }

  const sharedMeta = {
    benchmarkVersion: options.benchmarkVersion || BENCHMARK_VERSION,
    pipelineVersion: baseRun.pipelineVersion,
    evaluatedAt,
    evaluationMode: baseRun.evaluationMode,
    snapshotStatus: baseRun.snapshotStatus,
    snapshotGeneratedAt: baseRun.snapshotGeneratedAt,
    snapshotFile: baseRun.snapshotFile
  };

  const validatedTrack = {
    trackId: 'VALIDATED',
    label: 'Validated Benchmark (Track A)',
    description: 'Includes only VALID or HUMAN_APPROVED records with independent gold labels, clean claim text, adequate evidence references, and appropriate claim types.',
    isValidated: true,
    isProvisional: false,
    ...computeEvaluationMetricsFromRecords(validatedRecords, sharedMeta),
    includedIds: validatedRecords.filter(r => r.outcome !== 'EXCLUDED').map(r => r.id),
    excludedRecords: validatedRecords
      .filter(r => r.outcome === 'EXCLUDED')
      .map(r => ({ id: r.id, reviewStatus: r.reviewStatus, auditStatus: r.auditStatus, reason: r.exclusionReason }))
  };

  const provisionalTrack = {
    trackId: 'PROVISIONAL',
    label: 'Provisional results — includes records awaiting human review.',
    description: 'Evaluates all eligible benchmark records including REVIEW_REQUIRED items. Never treat provisional metrics as validated accuracy.',
    isValidated: false,
    isProvisional: true,
    ...computeEvaluationMetricsFromRecords(provisionalRecords, sharedMeta),
    includedIds: provisionalRecords.filter(r => r.outcome !== 'EXCLUDED').map(r => r.id),
    excludedRecords: provisionalRecords
      .filter(r => r.outcome === 'EXCLUDED')
      .map(r => ({ id: r.id, reviewStatus: r.reviewStatus, auditStatus: r.auditStatus, reason: r.exclusionReason }))
  };

  const combinedDatasetRows = provisionalTrack.results.map(provRow => {
    const valRow = validatedTrack.results.find(v => v.id === provRow.id);
    return {
      ...cloneEvaluationRecord(provRow),
      includedInValidated: Boolean(valRow && valRow.outcome !== 'EXCLUDED'),
      validatedOutcome: valRow?.outcome || 'EXCLUDED',
      validatedExclusionReason: valRow?.exclusionReason || null,
      includedInProvisional: provRow.outcome !== 'EXCLUDED',
      provisionalExclusionReason: provRow.exclusionReason || null
    };
  });

  // Top-level metrics & confusionMatrix always reflect VALIDATED Track A, never Provisional Track B.
  return {
    ...sharedMeta,
    primaryTrack: 'VALIDATED',
    reviewStatusSummary,
    validatedCount: validatedTrack.evaluatedCount,
    provisionalCount: provisionalTrack.evaluatedCount,
    validatedTrack,
    provisionalTrack,
    // Primary aliases strictly expose Track A (Validated Benchmark)
    datasetSize: validatedTrack.datasetSize,
    attemptedCount: validatedTrack.attemptedCount,
    evaluatedCount: validatedTrack.evaluatedCount,
    excludedCount: validatedTrack.excludedCount,
    failedCount: validatedTrack.failedCount,
    correctCount: validatedTrack.correctCount,
    metricsStatus: validatedTrack.metricsStatus,
    languages: provisionalTrack.languages,
    domains: provisionalTrack.domains,
    groundTruthCounts: validatedTrack.groundTruthCounts,
    reviewStatusCounts: reviewStatusSummary,
    auditCategoryCounts: provisionalTrack.auditCategoryCounts,
    confusionMatrix: validatedTrack.confusionMatrix,
    metrics: validatedTrack.metrics,
    perClass: validatedTrack.perClass,
    results: combinedDatasetRows
  };
}
