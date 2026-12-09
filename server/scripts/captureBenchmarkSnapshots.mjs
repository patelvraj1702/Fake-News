import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { EVALUATION_DATASET } from '../evaluationData.js';
import { extractClaims, detectLanguage } from '../claimExtractor.js';
import {
  retrieveMultiSourceEvidence,
  queryFactCheckers,
  discoverOfficialPrimarySources
} from '../evidenceRetriever.js';
import { REPORT_VERSION } from '../verdictEngine.js';
import { hashClaimText, DEFAULT_SNAPSHOT_FILE } from '../evaluator.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

async function captureItem(item) {
  const lang = item.lang || detectLanguage(item.claim || '');
  const nowIso = new Date().toISOString();
  const articleMeta = {
    title: item.claim,
    bodyText: item.claim,
    url: null,
    domain: 'benchmark-input',
    publisherName: null,
    publishedDate: null,
    referenceNowIso: nowIso
  };

  const claims = extractClaims(item.claim, item.claim, lang, articleMeta);
  const primaryClaim = claims[0];
  if (!primaryClaim) {
    throw new Error(`No claim extracted for ${item.id}`);
  }

  const [evidenceData, factChecks] = await Promise.all([
    retrieveMultiSourceEvidence(primaryClaim, articleMeta, { captureRawSnapshot: true }),
    queryFactCheckers(primaryClaim.text, primaryClaim.text, {}, { captureRawSnapshot: true })
  ]);

  const rawOfficialCapture = { officialCandidates: [] };
  await discoverOfficialPrimarySources(articleMeta, [{ claim: primaryClaim, evidenceData }], {
    rawCapture: rawOfficialCapture
  });

  const claimHash = hashClaimText(item.claim);
  return {
    snapshotId: `snap_${item.id}_${claimHash.slice(0, 8)}`,
    benchmarkId: item.id,
    claimHash,
    capturedAt: nowIso,
    pipelineVersion: REPORT_VERSION,
    evidence: evidenceData._rawSnapshot || {
      attemptedQueries: evidenceData.attemptedQueries || [],
      providersUsed: evidenceData.providersUsed || [],
      providerErrors: evidenceData.providerErrors || [],
      collectedArticles: []
    },
    factCheckCandidates: factChecks._rawCandidates || [],
    googleApiConfigured: Boolean(factChecks.googleApiConfigured),
    officialCandidates: rawOfficialCapture.officialCandidates || []
  };
}

async function main() {
  const outPath = DEFAULT_SNAPSHOT_FILE;
  fs.mkdirSync(path.dirname(outPath), { recursive: true });

  const existingById = new Map();
  if (fs.existsSync(outPath) && !process.argv.includes('--force')) {
    try {
      const prev = JSON.parse(fs.readFileSync(outPath, 'utf-8'));
      for (const s of prev.snapshots || []) {
        existingById.set(s.benchmarkId, s);
      }
    } catch {
      // Ignore corrupt prior snapshot
    }
  }

  const snapshots = [];
  for (let i = 0; i < EVALUATION_DATASET.length; i++) {
    const item = EVALUATION_DATASET[i];
    const hash = hashClaimText(item.claim);
    const prev = existingById.get(item.id);
    if (prev && prev.claimHash === hash && (prev.evidence?.collectedArticles?.length > 0 || prev.evidence?.providerErrors?.length === 0)) {
      console.log(`[SKIP] ${item.id} (${i + 1}/${EVALUATION_DATASET.length}) — existing valid snapshot`);
      snapshots.push(prev);
      continue;
    }

    let snap = await captureItem(item);
    // Retry once if rate-limited with 0 retrieved articles
    if (snap.evidence.collectedArticles.length === 0 && snap.evidence.providerErrors.length > 0) {
      console.log(`[RETRY] ${item.id} due to transient provider errors: ${snap.evidence.providerErrors[0]}`);
      await sleep(1800);
      snap = await captureItem(item);
    }

    console.log(
      `[CAPTURED] ${item.id} (${i + 1}/${EVALUATION_DATASET.length}) | articles=${snap.evidence.collectedArticles.length}, fc=${snap.factCheckCandidates.length}, official=${snap.officialCandidates.length}, errors=${snap.evidence.providerErrors.length}`
    );
    snapshots.push(snap);
    await sleep(300);
  }

  const payload = {
    snapshotSchemaVersion: 1,
    generatedAt: new Date().toISOString(),
    pipelineVersion: REPORT_VERSION,
    count: snapshots.length,
    snapshots
  };

  fs.writeFileSync(outPath, JSON.stringify(payload, null, 2), 'utf-8');
  console.log(`Saved ${snapshots.length} benchmark snapshots to ${outPath}`);
}

main().catch(err => {
  console.error('Snapshot capture failed:', err);
  process.exit(1);
});
