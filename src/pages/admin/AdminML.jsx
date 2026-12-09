import { useState, useEffect } from 'react';
import { UserLayout } from '../../components/layout/UserLayout';
import { proofDeskService } from '../../services/api';

function formatPct(value, isUndefined = false) {
  if (isUndefined || value === null || value === undefined || Number.isNaN(Number(value))) {
    return 'Undefined (N/A)';
  }
  return `${Number(value).toFixed(2)}%`;
}

function outcomeStyle(outcome, correct) {
  if (outcome === 'FAILED') {
    return { bg: '#fef2f2', color: '#991b1b', border: '#fecaca', label: 'FAILED' };
  }
  if (outcome === 'EXCLUDED') {
    return { bg: '#f5f5f4', color: '#57534e', border: '#d6d3d1', label: 'EXCLUDED' };
  }
  if (correct) {
    return { bg: '#ecfdf5', color: '#065f46', border: '#a7f3d0', label: 'MATCH' };
  }
  return { bg: '#fffbeb', color: '#92400e', border: '#fde68a', label: 'MISMATCH' };
}

function reviewBadgeStyle(reviewStatus) {
  if (reviewStatus === 'VALID' || reviewStatus === 'HUMAN_APPROVED') {
    return { bg: '#ecfdf5', color: '#065f46', border: '#a7f3d0' };
  }
  if (reviewStatus === 'HUMAN_REJECTED') {
    return { bg: '#fef2f2', color: '#991b1b', border: '#fecaca' };
  }
  return { bg: '#fffbeb', color: '#92400e', border: '#fde68a' };
}

function labelBadgeClass(label) {
  const key = String(label || '').toLowerCase();
  if (key === 'supported') return 'badge badge-supported';
  if (key === 'contradicted') return 'badge badge-contradicted';
  if (key === 'mixed' || key === 'partially supported') return 'badge badge-mixed';
  if (key === 'failed') return 'badge badge-contradicted';
  return 'badge badge-unverified';
}

function TrackMatrixAndPerClass({ track, title, subtitle, accentBg, accentBorder, badgeText, badgeColor }) {
  if (!track) return null;
  const classes = track.confusionMatrix?.classes || ['SUPPORTED', 'CONTRADICTED', 'UNVERIFIED', 'MIXED', 'NOT_APPLICABLE'];
  const columns = track.confusionMatrix?.columns || [...classes, 'FAILED'];
  const matrix = track.confusionMatrix?.matrix || {};
  const perClass = track.perClass || {};
  const m = track.metrics || {};

  return (
    <div className="card" style={{ padding: '1.35rem', border: `1px solid ${accentBorder}`, background: accentBg }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem', flexWrap: 'wrap', marginBottom: '0.85rem' }}>
        <div>
          <span
            style={{
              display: 'inline-block',
              fontSize: '0.68rem',
              fontWeight: 700,
              fontFamily: 'var(--font-mono)',
              padding: '0.18rem 0.5rem',
              borderRadius: 4,
              background: badgeColor.bg,
              color: badgeColor.text,
              border: `1px solid ${badgeColor.border}`,
              marginBottom: '0.35rem'
            }}
          >
            {badgeText}
          </span>
          <h3 style={{ fontSize: '1.12rem', margin: 0, color: '#191816' }}>{title}</h3>
          <p style={{ fontSize: '0.78rem', color: '#57534e', margin: '0.2rem 0 0' }}>{subtitle}</p>
        </div>
        <div style={{ fontSize: '0.78rem', color: '#57534e', textAlign: 'right', fontFamily: 'var(--font-mono)' }}>
          <div><strong>Evaluated:</strong> {track.evaluatedCount} / {track.datasetSize}</div>
          <div><strong>Excluded:</strong> {track.excludedCount} · <strong>Failed:</strong> {track.failedCount}</div>
        </div>
      </div>

      {/* Track Metric Strip */}
      <div className="proof-stat-strip" style={{ gridTemplateColumns: 'repeat(4, 1fr)', marginBottom: '1.15rem', background: '#ffffff' }}>
        <div className="proof-stat-cell">
          <div className="proof-stat-label">ACCURACY</div>
          <div className="proof-stat-val">{formatPct(m.accuracy)}</div>
          <div style={{ fontSize: '0.68rem', color: '#78716c', marginTop: 2 }}>
            {track.correctCount ?? 0} / {track.attemptedCount ?? 0} attempted
          </div>
        </div>
        <div className="proof-stat-cell">
          <div className="proof-stat-label">MACRO PRECISION</div>
          <div className="proof-stat-val">{formatPct(m.macroPrecision)}</div>
          <div style={{ fontSize: '0.68rem', color: '#78716c', marginTop: 2 }}>
            Over {m.macroConventions?.precisionClasses?.length || 0} active/predicted classes
          </div>
        </div>
        <div className="proof-stat-cell">
          <div className="proof-stat-label">MACRO RECALL</div>
          <div className="proof-stat-val">{formatPct(m.macroRecall)}</div>
          <div style={{ fontSize: '0.68rem', color: '#78716c', marginTop: 2 }}>
            Over {m.macroConventions?.recallClasses?.length || 0} gold classes
          </div>
        </div>
        <div className="proof-stat-cell">
          <div className="proof-stat-label">MACRO F1-SCORE</div>
          <div className="proof-stat-val">{formatPct(m.macroF1)}</div>
          <div style={{ fontSize: '0.68rem', color: '#78716c', marginTop: 2 }}>
            Over {m.macroConventions?.f1Classes?.length || 0} active/predicted classes
          </div>
        </div>
      </div>

      {/* Confusion Matrix + Per-Class Table Side by Side */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', alignItems: 'start' }}>
        <div style={{ background: '#ffffff', border: '1px solid #eae7df', borderRadius: 6, padding: '0.9rem', overflowX: 'auto' }}>
          <div style={{ fontSize: '0.78rem', fontWeight: 700, marginBottom: '0.5rem', color: '#191816' }}>
            Confusion Matrix (Actual \ Predicted)
          </div>
          <table className="proof-table" style={{ fontSize: '0.72rem' }}>
            <thead>
              <tr>
                <th>ACTUAL \ PRED</th>
                {columns.map(col => (
                  <th key={col} style={{ textAlign: 'center', fontFamily: 'var(--font-mono)' }}>{col}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {classes.map(actual => (
                <tr key={actual}>
                  <td style={{ fontWeight: 600, fontFamily: 'var(--font-mono)' }}>{actual}</td>
                  {columns.map(pred => {
                    const count = matrix[actual]?.[pred] || 0;
                    const isDiag = actual === pred && count > 0;
                    const isFailCol = pred === 'FAILED' && count > 0;
                    return (
                      <td
                        key={pred}
                        style={{
                          textAlign: 'center',
                          fontFamily: 'var(--font-mono)',
                          fontWeight: count > 0 ? 700 : 400,
                          background: isDiag ? '#ecfdf5' : isFailCol ? '#fef2f2' : 'transparent',
                          color: isDiag ? '#065f46' : isFailCol ? '#991b1b' : count > 0 ? '#191816' : '#a8a29e'
                        }}
                      >
                        {count}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div style={{ background: '#ffffff', border: '1px solid #eae7df', borderRadius: 6, padding: '0.9rem', overflowX: 'auto' }}>
          <div style={{ fontSize: '0.78rem', fontWeight: 700, marginBottom: '0.5rem', color: '#191816' }}>
            Per-Class Metrics
          </div>
          <table className="proof-table" style={{ fontSize: '0.72rem' }}>
            <thead>
              <tr>
                <th>CLASS</th>
                <th>SUP</th>
                <th>PRED</th>
                <th>PRECISION</th>
                <th>RECALL</th>
                <th>F1</th>
              </tr>
            </thead>
            <tbody>
              {classes.map(cls => {
                const row = perClass[cls];
                if (!row || (row.support === 0 && row.predictedCount === 0)) return null;
                return (
                  <tr key={cls}>
                    <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 600 }}>{cls}</td>
                    <td style={{ fontFamily: 'var(--font-mono)' }}>{row.support}</td>
                    <td style={{ fontFamily: 'var(--font-mono)' }}>{row.predictedCount}</td>
                    <td style={{ fontFamily: 'var(--font-mono)' }}>{formatPct(row.precision, row.precisionUndefined)}</td>
                    <td style={{ fontFamily: 'var(--font-mono)' }}>{formatPct(row.recall, row.recallUndefined)}</td>
                    <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 600 }}>{formatPct(row.f1, row.f1Undefined)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default function AdminML() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState(null);

  const [filterDomain, setFilterDomain] = useState('ALL');
  const [filterLang, setFilterLang] = useState('ALL');
  const [filterOutcome, setFilterOutcome] = useState('ALL');
  const [filterReview, setFilterReview] = useState('ALL');
  const [filterTrack, setFilterTrack] = useState('ALL');

  const runRerunEvaluation = async () => {
    setRunning(true);
    setError(null);
    try {
      const res = await proofDeskService.runEvaluation();
      setData(res);
    } catch (err) {
      setError(err?.message || 'Unable to load benchmark evaluation results from backend.');
    } finally {
      setRunning(false);
    }
  };

  useEffect(() => {
    let active = true;
    proofDeskService.getEvaluation()
      .then(res => {
        if (active) setData(res);
      })
      .catch(err => {
        if (active) setError(err?.message || 'Unable to load benchmark evaluation results from backend.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const results = data?.results || data?.dataset || [];
  const validatedTrack = data?.validatedTrack || null;
  const provisionalTrack = data?.provisionalTrack || null;
  const revCounts = data?.reviewStatusCounts || data?.reviewStatusSummary || {
    VALID: 0,
    REVIEW_REQUIRED: 0,
    HUMAN_APPROVED: 0,
    HUMAN_REJECTED: 0
  };
  const macroConventions = validatedTrack?.metrics?.macroConventions || data?.metrics?.macroConventions || null;

  const domainOptions = Object.keys(data?.domains || {}).sort();
  const langOptions = Object.keys(data?.languages || {}).sort();

  const filtered = results.filter(item => {
    if (filterDomain !== 'ALL' && item.domain !== filterDomain) return false;
    if (filterLang !== 'ALL' && item.lang !== filterLang) return false;
    if (filterReview !== 'ALL' && item.reviewStatus !== filterReview) return false;
    if (filterTrack === 'VALIDATED_ONLY' && !item.includedInValidated) return false;
    if (filterTrack === 'EXCLUDED_FROM_VALIDATED' && item.includedInValidated) return false;
    if (filterOutcome === 'MATCH' && !(item.outcome === 'EVALUATED' && item.correct)) return false;
    if (filterOutcome === 'MISMATCH' && !(item.outcome === 'EVALUATED' && !item.correct)) return false;
    if (filterOutcome === 'FAILED' && item.outcome !== 'FAILED') return false;
    if (filterOutcome === 'EXCLUDED' && item.outcome !== 'EXCLUDED') return false;
    return true;
  });

  const evaluationNotReady =
    !loading &&
    !error &&
    (!data || data.snapshotStatus === 'MISSING' || (validatedTrack?.metricsStatus === 'UNAVAILABLE' && provisionalTrack?.metricsStatus === 'UNAVAILABLE'));

  return (
    <UserLayout>
      <div style={{ maxWidth: 1180, display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem', flexWrap: 'wrap' }}>
          <div>
            <div className="meta-tag">DUAL-TRACK BENCHMARK · VALIDATED VS. PROVISIONAL</div>
            <h1 className="serif-heading" style={{ fontSize: '2.1rem', margin: '0.25rem 0 0.45rem', color: '#191816' }}>
              Verification Engine Benchmark Evaluation
            </h1>
            <p style={{ fontSize: '0.88rem', color: '#57534e', lineHeight: 1.55, maxWidth: 800, margin: 0 }}>
              Primary validated accuracy reflects only audited records with clean text, appropriate claim types, and independent evidence.
              Unreviewed records remain visible separately under the Provisional Track.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={loading || running}
            onClick={runRerunEvaluation}
            style={{ fontSize: '0.82rem', whiteSpace: 'nowrap' }}
          >
            {running ? 'Running Replay…' : 'Re-run Snapshot Evaluation'}
          </button>
        </div>

        {/* Loading / Error / Unavailable States */}
        {loading && (
          <div className="card" style={{ padding: '1.5rem', color: '#57534e', fontSize: '0.9rem' }}>
            Running dual-track deterministic evaluation against frozen evidence snapshots…
          </div>
        )}

        {error && (
          <div className="card" style={{ padding: '1.25rem', border: '1px solid #fecaca', background: '#fef2f2', color: '#991b1b' }}>
            <strong>Evaluation Unavailable:</strong> {error}
          </div>
        )}

        {evaluationNotReady && (
          <div className="card" style={{ padding: '1.25rem', border: '1px solid #fde68a', background: '#fffbeb', color: '#92400e' }}>
            <strong>Evaluation Status: {data?.metricsStatus || 'UNAVAILABLE'}</strong> —{' '}
            {data?.snapshotStatus === 'MISSING'
              ? 'Frozen evidence snapshots are missing or unreadable. Capture snapshots before computing metrics.'
              : 'No benchmark examples completed evaluation cleanly.'}
          </div>
        )}

        {!loading && !error && data && (
          <>
            {/* Governance & Review Status Counts Strip */}
            <div className="proof-stat-strip" style={{ gridTemplateColumns: 'repeat(5, 1fr)' }}>
              <div className="proof-stat-cell">
                <div className="proof-stat-label">VALIDATED TRACK RECORDS</div>
                <div className="proof-stat-val" style={{ color: '#065f46' }}>{validatedTrack?.evaluatedCount ?? 0}</div>
                <div style={{ fontSize: '0.68rem', color: '#78716c', marginTop: 2 }}>VALID + eligible HUMAN_APPROVED</div>
              </div>
              <div className="proof-stat-cell">
                <div className="proof-stat-label">PROVISIONAL TRACK RECORDS</div>
                <div className="proof-stat-val">{provisionalTrack?.evaluatedCount ?? 0}</div>
                <div style={{ fontSize: '0.68rem', color: '#78716c', marginTop: 2 }}>All eligible ({data.totalSamples} total)</div>
              </div>
              <div className="proof-stat-cell">
                <div className="proof-stat-label">REVIEW_REQUIRED</div>
                <div className="proof-stat-val" style={{ color: '#92400e' }}>{revCounts.REVIEW_REQUIRED ?? 0}</div>
                <div style={{ fontSize: '0.68rem', color: '#78716c', marginTop: 2 }}>Excluded from Track A</div>
              </div>
              <div className="proof-stat-cell">
                <div className="proof-stat-label">HUMAN_APPROVED</div>
                <div className="proof-stat-val">{revCounts.HUMAN_APPROVED ?? 0}</div>
                <div style={{ fontSize: '0.68rem', color: '#78716c', marginTop: 2 }}>Verified by human reviewer</div>
              </div>
              <div className="proof-stat-cell">
                <div className="proof-stat-label">HUMAN_REJECTED</div>
                <div className="proof-stat-val" style={{ color: revCounts.HUMAN_REJECTED > 0 ? '#991b1b' : '#57534e' }}>
                  {revCounts.HUMAN_REJECTED ?? 0}
                </div>
                <div style={{ fontSize: '0.68rem', color: '#78716c', marginTop: 2 }}>Excluded from all scoring</div>
              </div>
            </div>

            {/* Metadata Strip */}
            <div
              className="card"
              style={{
                padding: '0.8rem 1.25rem',
                display: 'flex',
                flexWrap: 'wrap',
                gap: '1.35rem',
                fontSize: '0.78rem',
                color: '#57534e',
                background: '#faf9f5'
              }}
            >
              <div><strong>Benchmark:</strong> <code>{data.benchmarkVersion}</code></div>
              <div><strong>Pipeline:</strong> <code>v{data.pipelineVersion}</code></div>
              <div><strong>Snapshot Status:</strong> <code>{data.snapshotStatus}</code></div>
              <div><strong>Evaluated At:</strong> <code>{data.evaluatedAt ? new Date(data.evaluatedAt).toLocaleString() : 'N/A'}</code></div>
              {data.snapshotGeneratedAt && (
                <div><strong>Snapshots Captured:</strong> <code>{new Date(data.snapshotGeneratedAt).toLocaleString()}</code></div>
              )}
            </div>

            {/* Track A — Validated Benchmark */}
            <TrackMatrixAndPerClass
              track={validatedTrack}
              title="Track A — Validated Benchmark Performance"
              subtitle="Primary trustworthy performance metric: includes only VALID and evidence-backed HUMAN_APPROVED examples with clean text and independent ground truth."
              accentBg="#f8fcf9"
              accentBorder="#a7f3d0"
              badgeText="TRACK A · VALIDATED GOLD PERFORMANCE"
              badgeColor={{ bg: '#ecfdf5', text: '#065f46', border: '#6ee7b7' }}
            />

            {/* Track B — Provisional Benchmark */}
            <TrackMatrixAndPerClass
              track={provisionalTrack}
              title="Track B — Provisional Benchmark"
              subtitle="Provisional results — includes records awaiting human review. Do not present provisional metrics as validated system accuracy."
              accentBg="#fffdf7"
              accentBorder="#fde68a"
              badgeText="TRACK B · PROVISIONAL RESULTS — INCLUDES RECORDS AWAITING HUMAN REVIEW"
              badgeColor={{ bg: '#fef3c7', text: '#92400e', border: '#fcd34d' }}
            />

            {/* Macro Metric Convention Callout */}
            {macroConventions && (
              <div className="card" style={{ padding: '0.95rem 1.25rem', background: '#faf9f5', fontSize: '0.78rem', color: '#44403c', lineHeight: 1.55 }}>
                <div style={{ fontWeight: 700, marginBottom: '0.25rem', color: '#191816' }}>Macro Metric Conventions (Both Tracks)</div>
                <div><strong>Macro Precision:</strong> {macroConventions.precisionRule}</div>
                <div><strong>Macro Recall:</strong> {macroConventions.recallRule}</div>
                <div><strong>Macro F1:</strong> {macroConventions.f1Rule}</div>
                <div><strong>Undefined vs. Zero:</strong> {macroConventions.undefinedVsZero}</div>
              </div>
            )}

            {/* Full Record Explorer */}
            <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
              <div style={{ padding: '1rem 1.35rem', borderBottom: '1px solid #eae7df', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
                <h3 style={{ fontSize: '1.05rem', margin: 0, color: '#191816' }}>
                  All {results.length} Benchmark Records &amp; Track Membership ({filtered.length} shown)
                </h3>

                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <select
                    value={filterTrack}
                    onChange={(e) => setFilterTrack(e.target.value)}
                    style={{ fontSize: '0.78rem', padding: '0.3rem 0.6rem', border: '1px solid #ddd9cf', borderRadius: 4, background: '#faf9f5' }}
                  >
                    <option value="ALL">All Tracks (50)</option>
                    <option value="VALIDATED_ONLY">Track A: Validated Only</option>
                    <option value="EXCLUDED_FROM_VALIDATED">Excluded from Track A</option>
                  </select>

                  <select
                    value={filterReview}
                    onChange={(e) => setFilterReview(e.target.value)}
                    style={{ fontSize: '0.78rem', padding: '0.3rem 0.6rem', border: '1px solid #ddd9cf', borderRadius: 4, background: '#faf9f5' }}
                  >
                    <option value="ALL">All Review Statuses</option>
                    <option value="VALID">VALID</option>
                    <option value="HUMAN_APPROVED">HUMAN_APPROVED</option>
                    <option value="REVIEW_REQUIRED">REVIEW_REQUIRED</option>
                    <option value="HUMAN_REJECTED">HUMAN_REJECTED</option>
                  </select>

                  <select
                    value={filterOutcome}
                    onChange={(e) => setFilterOutcome(e.target.value)}
                    style={{ fontSize: '0.78rem', padding: '0.3rem 0.6rem', border: '1px solid #ddd9cf', borderRadius: 4, background: '#faf9f5' }}
                  >
                    <option value="ALL">All Outcomes</option>
                    <option value="MATCH">Matches Only</option>
                    <option value="MISMATCH">Mismatches Only</option>
                    <option value="FAILED">Failed Only</option>
                    <option value="EXCLUDED">Excluded Only</option>
                  </select>

                  <select
                    value={filterLang}
                    onChange={(e) => setFilterLang(e.target.value)}
                    style={{ fontSize: '0.78rem', padding: '0.3rem 0.6rem', border: '1px solid #ddd9cf', borderRadius: 4, background: '#faf9f5' }}
                  >
                    <option value="ALL">All Languages</option>
                    {langOptions.map(l => (
                      <option key={l} value={l}>{l.toUpperCase()}</option>
                    ))}
                  </select>

                  <select
                    value={filterDomain}
                    onChange={(e) => setFilterDomain(e.target.value)}
                    style={{ fontSize: '0.78rem', padding: '0.3rem 0.6rem', border: '1px solid #ddd9cf', borderRadius: 4, background: '#faf9f5' }}
                  >
                    <option value="ALL">All Domains</option>
                    {domainOptions.map(d => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div style={{ overflowX: 'auto' }}>
                <table className="proof-table">
                  <thead>
                    <tr>
                      <th style={{ width: '95px' }}>ID / CLUSTER</th>
                      <th style={{ width: '130px' }}>GOLD / TRACKS</th>
                      <th style={{ width: '145px' }}>PREDICTION</th>
                      <th style={{ width: '90px' }}>OUTCOME</th>
                      <th>CLAIM, EXCLUSION REASONS &amp; PROVENANCE</th>
                      <th style={{ width: '100px' }}>DOMAIN</th>
                      <th style={{ width: '55px' }}>LANG</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((item) => {
                      const out = outcomeStyle(item.outcome, item.correct);
                      const revStyle = reviewBadgeStyle(item.reviewStatus);
                      const goldDisplay = item.goldLabel || item.rawGoldTruth || 'MISSING';
                      return (
                        <tr key={item.id}>
                          <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.74rem', color: '#78716c' }}>
                            <div><strong>{item.id}</strong></div>
                            {item.eventClusterId && <div style={{ fontSize: '0.62rem', color: '#a8a29e' }}>{item.eventClusterId}</div>}
                            {item.snapshotId && <div style={{ fontSize: '0.62rem', color: '#a8a29e' }}>{item.snapshotId}</div>}
                          </td>
                          <td>
                            <span className={labelBadgeClass(goldDisplay)}>{goldDisplay}</span>
                            <div style={{ marginTop: 4, display: 'flex', flexDirection: 'column', gap: 2 }}>
                              <span
                                style={{
                                  display: 'inline-block',
                                  fontSize: '0.63rem',
                                  fontWeight: 700,
                                  fontFamily: 'var(--font-mono)',
                                  padding: '0.12rem 0.35rem',
                                  borderRadius: 3,
                                  background: revStyle.bg,
                                  color: revStyle.color,
                                  border: `1px solid ${revStyle.border}`,
                                  width: 'fit-content'
                                }}
                              >
                                {item.reviewStatus}
                              </span>
                              <span style={{ fontSize: '0.64rem', fontFamily: 'var(--font-mono)', color: item.includedInValidated ? '#065f46' : '#92400e' }}>
                                {item.includedInValidated ? 'Track A + B' : 'Track B Only'}
                              </span>
                            </div>
                          </td>
                          <td>
                            {item.predictedLabel ? (
                              <div>
                                <span className={labelBadgeClass(item.predictedLabel)}>{item.predictedLabel}</span>
                                {item.rawStatus && item.rawStatus !== item.predictedLabel && (
                                  <div style={{ fontSize: '0.68rem', color: '#78716c', marginTop: 3 }}>Raw: {item.rawStatus}</div>
                                )}
                              </div>
                            ) : (
                              <span style={{ fontSize: '0.74rem', color: '#78716c' }}>—</span>
                            )}
                          </td>
                          <td>
                            <span
                              style={{
                                display: 'inline-block',
                                fontSize: '0.68rem',
                                fontWeight: 700,
                                fontFamily: 'var(--font-mono)',
                                padding: '0.18rem 0.45rem',
                                borderRadius: 4,
                                background: out.bg,
                                color: out.color,
                                border: `1px solid ${out.border}`
                              }}
                            >
                              {out.label}
                            </span>
                          </td>
                          <td style={{ fontSize: '0.83rem', color: '#191816' }}>
                            <div>{item.claim}</div>
                            {item.validatedExclusionReason && (
                              <div style={{ fontSize: '0.71rem', color: '#92400e', marginTop: 3 }}>
                                <strong>Track A Exclusion:</strong> {item.validatedExclusionReason}
                              </div>
                            )}
                            {item.auditTrail?.reason && (
                              <div style={{ fontSize: '0.71rem', color: '#57534e', marginTop: 3 }}>
                                <strong>Audit:</strong> {item.auditTrail.reason}
                              </div>
                            )}
                            {(item.failureReason || item.verdictReason) && (
                              <div style={{ fontSize: '0.71rem', color: '#78716c', marginTop: 3, lineHeight: 1.4 }}>
                                {item.failureReason || item.verdictReason}
                              </div>
                            )}
                          </td>
                          <td style={{ fontSize: '0.78rem', color: '#57534e' }}>
                            <div>{item.domain}</div>
                            {item.benchmarkClaimType && (
                              <div style={{ fontSize: '0.66rem', color: '#78716c', marginTop: 2 }}>{item.benchmarkClaimType}</div>
                            )}
                          </td>
                          <td>
                            <span
                              style={{
                                fontFamily: 'var(--font-mono)',
                                fontSize: '0.75rem',
                                color: item.lang === 'gu' ? 'var(--color-accent)' : '#78716c',
                                fontWeight: 600
                              }}
                            >
                              {(item.lang || 'en').toUpperCase()}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>
    </UserLayout>
  );
}
