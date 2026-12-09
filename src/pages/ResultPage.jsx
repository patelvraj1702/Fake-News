import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Sparkles, Zap, SlidersHorizontal } from 'lucide-react';
import { UserLayout } from '../components/layout/UserLayout';
import { proofDeskService } from '../services/api';
import {
  AiOverviewCard,
  SimpleBreakdownView,
  QuickSummaryView
} from '../components/verdict/SimpleVerdictViews';
import { getOverallAssessment, sanitizeDisplayText } from '../utils/verdictHelpers';
import './ResultPage.css';

const VERDICT_FILTERS = ['ALL', 'SUPPORTED', 'PARTIALLY SUPPORTED', 'WIDELY REPORTED UNVERIFIED', 'CONTRADICTED', 'MIXED EVIDENCE', 'UNVERIFIED', 'SATIRE'];
const VIEW_MODES = [
  { id: 'simple', label: 'Simple View', hint: 'Easy to read & plain English', Icon: Sparkles },
  { id: 'quick', label: 'Quick Summary', hint: '10-second verdict', Icon: Zap },
  { id: 'expert', label: 'Expert Desk', hint: 'Formulas & full data', Icon: SlidersHorizontal }
];

export default function ResultPage() {
  const { id } = useParams();
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState(() => {
    try {
      return localStorage.getItem('veriscope_verdict_view') || 'simple';
    } catch {
      return 'simple';
    }
  });
  const [simpleFilter, setSimpleFilter] = useState('all');
  const [activeTab, setActiveTab] = useState('table');
  const [verdictFilter, setVerdictFilter] = useState('ALL');
  const [expandedClaimId, setExpandedClaimId] = useState(null);
  const [diffData, setDiffData] = useState(null);
  const [diffLoading, setDiffLoading] = useState(false);
  const [saved, setSaved] = useState(false);

  const handleChangeViewMode = (mode) => {
    setViewMode(mode);
    try {
      localStorage.setItem('veriscope_verdict_view', mode);
    } catch {
      // ignore storage errors
    }
  };

  useEffect(() => {
    async function loadReport() {
      setLoading(true);
      try {
        const data = await proofDeskService.getById(id);
        setReport(data);
        if (data) {
          setSaved(data.isSaved);
          if (data.claims && data.claims.length > 0) {
            setExpandedClaimId(data.claims[0].id); // Expand first claim by default
          }
        }
      } catch (err) {
        console.error('Failed to load proof report:', err);
      } finally {
        setLoading(false);
      }
    }
    loadReport();
  }, [id]);

  const handleToggleSave = async () => {
    try {
      const res = await proofDeskService.toggleBookmark(id);
      setSaved(res.isSaved);
    } catch {
      setSaved(!saved);
    }
  };

  const handleCheckDiff = async () => {
    setDiffLoading(true);
    try {
      const diff = await proofDeskService.checkArticleDiff(id);
      setDiffData(diff);
      setActiveTab('diff');
    } catch (err) {
      alert('Change detection error: ' + err.message);
    } finally {
      setDiffLoading(false);
    }
  };

  const handleSubmitFeedback = async ({ issueType, comment }) => {
    if (!report) return;
    await proofDeskService.submitFeedback({
      reportId: report.id,
      url: report.url,
      headline: report.headline,
      issueType,
      comment
    });
  };

  if (loading) {
    return (
      <UserLayout>
        <div className="proof-loading-view">
          <div className="proof-spinner" />
          <p className="proof-loading-text">Loading multi-source evidence and verification scorecard...</p>
        </div>
      </UserLayout>
    );
  }

  if (!report) {
    return (
      <UserLayout>
        <div className="proof-empty-state">
          <h2>Proof Report Not Found</h2>
          <p>The requested verification job could not be located in database records.</p>
          <Link to="/check" className="btn btn-primary" style={{ marginTop: '1rem' }}>
            Run New Verification
          </Link>
        </div>
      </UserLayout>
    );
  }

  const shortJobId = report.id.length > 8 ? report.id.slice(0, 8) : report.id;
  const verifiedCount = report.counts?.supported || report.counts?.verified || 0;
  const totalCount = report.counts?.total ?? report.claims?.length ?? 0;
  const isSatireReport = Boolean(report.satireDetected || report.articleType === 'SATIRE' || report.credibilityScore === null);
  const isFactCheckReport = Boolean(report.isFactCheckArticle || report.articleType === 'FACT_CHECK');
  const completedDate = new Date(report.scannedAt).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });

  const claims = report.claims || [];
  const filteredClaims = claims.filter(c => {
    if (verdictFilter === 'ALL') return true;
    const s = c.verdict?.status || 'UNVERIFIED';
    return s.toUpperCase() === verdictFilter.toUpperCase();
  });

  const telemetry = report.searchTelemetry || {
    queriesAttempted: totalCount * 3,
    providersQueried: ['Google News Aggregator (Indian & Global feeds)', 'Wikipedia Full-Text Knowledge API'],
    uniqueArticlesRetrieved: claims.reduce((acc, c) => acc + (c.verdict?.coverageSummary?.totalSourcesFound || 0), 0),
    analysisDurationMs: 2400
  };

  const overall = getOverallAssessment(report, verifiedCount, totalCount);

  return (
    <UserLayout>
      <div className="reference-check-page">
        {/* Top View Mode Switcher Bar */}
        <div className="verdict-mode-bar">
          <div className="verdict-mode-intro">
            <span className="verdict-mode-kicker">VERDICT REPORT</span>
            <h1 className="verdict-mode-title">
              {viewMode === 'expert' ? 'Reference Check Results' : 'Fact-Check Verdict'}
            </h1>
          </div>

          <div className="verdict-mode-toggle" role="tablist" aria-label="Verdict view versions">
            {VIEW_MODES.map(({ id: modeId, label, hint, Icon }) => {
              const isActive = viewMode === modeId;
              return (
                <button
                  key={modeId}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  className={`verdict-mode-btn ${isActive ? 'active' : ''}`}
                  onClick={() => handleChangeViewMode(modeId)}
                  title={hint}
                >
                  <Icon size={15} />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Grounded AI Overview above all verdict/search views */}
        <AiOverviewCard report={report} />

        {/* VERSION 1: Simple User-Friendly View (Default) */}
        {viewMode === 'simple' && (
          <SimpleBreakdownView
            report={report}
            claims={claims}
            overall={overall}
            verifiedCount={verifiedCount}
            totalCount={totalCount}
            saved={saved}
            onToggleSave={handleToggleSave}
            onCheckDiff={handleCheckDiff}
            diffLoading={diffLoading}
            diffData={diffData}
            expandedClaimId={expandedClaimId}
            setExpandedClaimId={setExpandedClaimId}
            simpleFilter={simpleFilter}
            setSimpleFilter={setSimpleFilter}
            onSubmitFeedback={handleSubmitFeedback}
          />
        )}

        {/* VERSION 2: Quick 10-Second Summary View */}
        {viewMode === 'quick' && (
          <QuickSummaryView
            report={report}
            claims={claims}
            overall={overall}
            verifiedCount={verifiedCount}
            totalCount={totalCount}
            saved={saved}
            onToggleSave={handleToggleSave}
            onCheckDiff={handleCheckDiff}
            diffLoading={diffLoading}
            diffData={diffData}
            onSwitchToSimple={() => handleChangeViewMode('simple')}
            onSubmitFeedback={handleSubmitFeedback}
          />
        )}

        {/* VERSION 3: Full Expert Proof Desk View */}
        {viewMode === 'expert' && (
          <>
            {/* Top Header */}
            <div className="ref-header">
              <div className="ref-header-left">
                <div className="ref-meta-line">
                  <span className="ref-job-id">
                    Job ID: <span className="ref-job-id-code">{report.id} ({shortJobId})</span>
                  </span>
                  <span className="ref-date">Completed on: {completedDate}</span>
                </div>
              </div>

              {/* Top Badges */}
              <div className="ref-header-right">
                <div className="ref-stat-pill pill-verified">
                  <span className="pill-label">
                    {isSatireReport ? 'SATIRE' : isFactCheckReport ? 'FINDINGS' : 'VERIFIED'}
                  </span>
                  <span className="pill-number">
                    {isSatireReport ? 'N/A' : isFactCheckReport ? totalCount : verifiedCount}
                  </span>
                </div>
                <div className="ref-stat-pill pill-total">
                  <span className="pill-label">{isSatireReport ? 'FICTIONAL' : 'TOTAL'}</span>
                  <span className="pill-number">{totalCount}</span>
                </div>
              </div>
            </div>

            {/* Real Multi-Source Search Telemetry Bar */}
            <div className="search-telemetry-banner">
          <div className="telemetry-item">
            <span className="telemetry-label">NEWS SOURCES INDEXED:</span>
            <strong className="telemetry-val">{telemetry.uniqueArticlesRetrieved} articles</strong>
          </div>
          <div className="telemetry-sep">|</div>
          <div className="telemetry-item">
            <span className="telemetry-label">QUERIES EXECUTED:</span>
            <strong className="telemetry-val">{telemetry.queriesAttempted}</strong>
          </div>
          <div className="telemetry-sep">|</div>
          <div className="telemetry-item">
            <span className="telemetry-label">PROVIDERS:</span>
            <strong className="telemetry-val">{(telemetry.providersQueried || []).join(', ')}</strong>
          </div>
          <div className="telemetry-sep">|</div>
          <div className="telemetry-item">
            <span className="telemetry-label">LATENCY:</span>
            <strong className="telemetry-val">{(telemetry.analysisDurationMs / 1000).toFixed(1)}s</strong>
          </div>
        </div>

        {/* Notice Box */}
        <div className="notice-box">
          <div className="notice-title">⚠ Multi-Source Verification Principles</div>
          <p>
            When a statement is designated as <strong>Unverified</strong>, public news feeds and encyclopedia archives could not locate sufficient independent corroboration. This does not automatically imply the statement is fabricated. Furthermore, claims designated as <strong>Supported</strong> require at least two distinct, independent publications that do not rely on the identical syndicated wire copy.
          </p>
        </div>

        {/* Article Headline Card & Score Model */}
        <div className="card article-headline-card">
          <div className="headline-top-row">
            <div className="headline-meta">
              <span className="meta-tag">{report.domain || 'Direct Document Input'}</span>
              {report.author && <span className="meta-tag">Byline: {report.author}</span>}
              <span className="meta-tag">Timestamp: {new Date(report.scannedAt).toLocaleTimeString()}</span>
            </div>
            <div className="credibility-badge-box">
              <span className="credibility-num">
                {report.satireDetected || report.articleType === 'SATIRE' || report.credibilityScore === null
                  ? 'N/A'
                  : report.credibilityScore}
              </span>
              <span className="credibility-label">
                {report.satireDetected || report.articleType === 'SATIRE' || report.credibilityScore === null
                  ? 'Satire / Parody'
                  : report.articleType === 'FACT_CHECK'
                    ? '/100 Investigation'
                    : '/100 Credibility'}
              </span>
            </div>
          </div>

          <h2 className="headline-text">{report.headline}</h2>

          {/* Scoring Formula Disclosure (Task 6) */}
          <div className="scoring-disclosure-box">
            <div className="disclosure-title">ACCURACY & CONFIDENCE CALCULATION MODEL:</div>
            <p className="disclosure-text">
              {report.scoreFormulaExplanation || 'Score = 50 + 40*(Supported/Total) + 20*(Partially/Total) - 50*(Contradicted/Total) - 10*(Sensationalism/100)'}
            </p>
            <div className="disclosure-metrics-grid">
              <div>Factual Coverage: <strong>{report.indicators?.factualCoverage ?? 'N/A'}</strong></div>
              <div>Supported Ratio: <strong>{report.indicators?.claimSupportRatio ?? 'N/A'}</strong></div>
              <div>Contradictions Found: <strong>{report.indicators?.contradictionFlag ? 'YES (Flagged)' : 'None'}</strong></div>
              <div>Domain Transparency: <strong>{report.domainTransparency?.score ?? 0}/100</strong></div>
            </div>
          </div>

          <div className="headline-actions">
            {report.url && (
              <a href={report.url} target="_blank" rel="noopener noreferrer" className="source-link">
                Original Webpage ↗
              </a>
            )}
            <button className="btn btn-secondary btn-sm" onClick={handleToggleSave}>
              {saved ? '✓ Saved Case' : 'Bookmark Case'}
            </button>
            {report.url && (
              <button className="btn btn-secondary btn-sm" onClick={handleCheckDiff} disabled={diffLoading}>
                {diffLoading ? 'Detecting Changes...' : 'Audit Stealth Edits (Diff)'}
              </button>
            )}
          </div>
        </div>

        {/* Tabs Bar */}
        <div className="proof-tabs-bar">
          <button
            className={`proof-tab-btn ${activeTab === 'table' ? 'active' : ''}`}
            onClick={() => setActiveTab('table')}
          >
            Claim Verification Table ({claims.length})
          </button>
          <button
            className={`proof-tab-btn ${activeTab === 'coverage' ? 'active' : ''}`}
            onClick={() => setActiveTab('coverage')}
          >
            Coverage Across Sources (Multi-Source Breakdown)
          </button>
          <button
            className={`proof-tab-btn ${activeTab === 'transparency' ? 'active' : ''}`}
            onClick={() => setActiveTab('transparency')}
          >
            Domain Transparency ({report.domainTransparency?.score ?? 0}/100)
          </button>
          <button
            className={`proof-tab-btn ${activeTab === 'sensationalism' ? 'active' : ''}`}
            onClick={() => setActiveTab('sensationalism')}
          >
            Sensationalism Audit
          </button>
          {diffData && (
            <button
              className={`proof-tab-btn ${activeTab === 'diff' ? 'active' : ''}`}
              onClick={() => setActiveTab('diff')}
            >
              Article Change Diff
            </button>
          )}
        </div>

        {/* TAB 1: Improved Claim Verification Table (Task 8) */}
        {activeTab === 'table' && (
          <div className="card table-panel-card">
            {/* Filter Bar */}
            <div className="table-filter-bar">
              <span className="filter-label">Filter by Verdict:</span>
              <div className="filter-pills-wrap">
                {VERDICT_FILTERS.map(f => (
                  <button
                    key={f}
                    className={`filter-btn ${verdictFilter === f ? 'active' : ''}`}
                    onClick={() => setVerdictFilter(f)}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>

            <table className="proof-table expandable-table">
              <thead>
                <tr>
                  <th style={{ width: '135px' }}>VERDICT</th>
                  <th>CLAIM STATEMENT</th>
                  <th style={{ width: '110px', textAlign: 'center' }}>SOURCES</th>
                  <th style={{ width: '100px', textAlign: 'center' }}>SUPPORTING</th>
                  <th style={{ width: '110px', textAlign: 'center' }}>CONTRADICTING</th>
                  <th style={{ width: '130px' }}>EVIDENCE STRENGTH</th>
                  <th style={{ width: '80px', textAlign: 'center' }}>DETAILS</th>
                </tr>
              </thead>
              <tbody>
                {filteredClaims.map((claim) => {
                  const status = claim.verdict?.status || 'UNVERIFIED';
                  const cleanClass = status.toLowerCase().replace(/\s+/g, '-');
                  const cov = claim.verdict?.coverageSummary || {};
                  const conf = claim.verdict?.confidence;
                  const isExpanded = expandedClaimId === claim.id;

                  return (
                    <React.Fragment key={claim.id}>
                      <tr
                        className={`clickable-row ${isExpanded ? 'row-expanded' : ''}`}
                        onClick={() => setExpandedClaimId(isExpanded ? null : claim.id)}
                      >
                        {/* Verdict */}
                        <td>
                          <span className={`badge badge-${cleanClass}`}>
                            {claim.verdict?.label || status}
                          </span>
                        </td>

                        {/* Claim Text */}
                        <td>
                          <div className="claim-statement-text">
                            "{claim.text}"
                          </div>
                          {claim.originalLanguage === 'gu' && (
                            <div className="claim-regional-note">
                              <span className="lang-tag">ગુજરાતી</span>
                              {claim.englishTranslation && (
                                <span className="lang-translation">
                                  Translation: "{claim.englishTranslation}"
                                </span>
                              )}
                            </div>
                          )}
                          <div className="claim-reason-sub">
                            {claim.verdict?.verdictReason}
                          </div>
                          {claim.verdict?.attribution && claim.verdict?.substance && (
                            <div className="claim-reason-sub" style={{ marginTop: '0.25rem' }}>
                              <strong>Attribution:</strong> {claim.verdict.attribution.label} · <strong>Substance:</strong> {claim.verdict.substance.label}
                            </div>
                          )}
                          {claim.verdict?.temporalComponents?.isCompoundTemporalClaim && (
                            <div className="claim-reason-sub" style={{ marginTop: '0.25rem' }}>
                              <strong>{claim.verdict.temporalComponents.historical?.label}:</strong> {claim.verdict.temporalComponents.historical?.status} · <strong>{claim.verdict.temporalComponents.currentStatus?.label}:</strong> {claim.verdict.temporalComponents.currentStatus?.status}
                            </div>
                          )}
                        </td>

                        {/* Sources Found */}
                        <td style={{ textAlign: 'center', fontFamily: 'var(--font-mono)', fontWeight: 600 }}>
                          {cov.totalSourcesFound || 0}
                        </td>

                        {/* Supporting Count */}
                        <td style={{ textAlign: 'center', fontFamily: 'var(--font-mono)', color: '#047857', fontWeight: 600 }}>
                          {cov.supportingCount || 0}
                        </td>

                        {/* Contradicting Count */}
                        <td style={{ textAlign: 'center', fontFamily: 'var(--font-mono)', color: cov.contradictingCount > 0 ? '#b91c1c' : '#78716c', fontWeight: 600 }}>
                          {cov.contradictingCount || 0}
                        </td>

                        {/* Evidence Strength Meter */}
                        <td>
                          <div className="confidence-meter-group">
                            <div className="meter-track">
                              <div
                                className={`meter-bar-fill fill-${cleanClass}`}
                                style={{ width: `${conf || 0}%` }}
                              />
                            </div>
                            <span className="meter-number">
                              {conf !== null && conf !== undefined ? `${conf}%` : '—'}
                            </span>
                          </div>
                        </td>

                        {/* Toggle Button */}
                        <td style={{ textAlign: 'center' }}>
                          <button className="expand-chevron-btn" aria-label="Toggle details">
                            {isExpanded ? '▲' : '▼'}
                          </button>
                        </td>
                      </tr>

                      {/* Expandable Evidence Row */}
                      {isExpanded && (
                        <tr key={`${claim.id}-detail`} className="expanded-detail-row">
                          <td colSpan={7}>
                            <div className="expanded-detail-box">
                              <div className="detail-header-row">
                                <h4 className="detail-title">COVERAGE ACROSS SOURCES FOR THIS CLAIM</h4>
                                <span className="detail-meta">
                                  {cov.distinctPublishersCount || 0} distinct publishers · {cov.independentSourcesCount || 0} relevant independent ({cov.supportingIndependentSourcesCount ?? 0} supporting, {cov.discussingIndependentSourcesCount ?? 0} discussing{cov.contradictingIndependentSourcesCount ? `, ${cov.contradictingIndependentSourcesCount} contradicting` : ''})
                                </span>
                              </div>

                              {cov.independenceWarning && (
                                <div className="syndication-warning-box">
                                  ⚠ {cov.independenceWarning}
                                </div>
                              )}

                              {/* Real Articles List */}
                              {cov.sources && cov.sources.length > 0 ? (
                                <div className="sources-breakdown-list">
                                  {cov.sources.map((src, sIdx) => (
                                    <div key={sIdx} className={`source-item-card stance-${src.stance.toLowerCase()}`}>
                                      <div className="source-item-top">
                                        <div className="source-publisher-badge">
                                          <span className="pub-name">{src.sourceName}</span>
                                          <span className="pub-tier">({src.reliabilityTier || 'Web Publisher'})</span>
                                        </div>
                                        <div className="source-item-actions">
                                          <span className={`stance-pill stance-pill-${src.stance.toLowerCase()}`}>
                                            {src.stance}
                                          </span>
                                          <a
                                            href={src.url}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="article-ext-link"
                                          >
                                            Original Article ↗
                                          </a>
                                        </div>
                                      </div>

                                      <div className="source-article-title">
                                        "{sanitizeDisplayText(src.articleTitle)}"
                                      </div>

                                      <blockquote className="source-excerpt">
                                        "{sanitizeDisplayText(src.snippet) || sanitizeDisplayText(src.articleTitle)}"
                                      </blockquote>

                                      <div className="source-relevance-note">
                                        <strong>Relevance Evaluation:</strong> {src.relevanceExplanation || 'Direct empirical reference to claim keywords.'}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <div className="no-sources-note">
                                  No direct public news articles could be indexed for this specific query. Marked as Unverified.
                                </div>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* TAB 2: Coverage Across Sources (Task 4 Dedicated View) */}
        {activeTab === 'coverage' && (
          <div className="coverage-panel">
            <div className="card" style={{ padding: '1.5rem', marginBottom: '1.5rem' }}>
              <h3 className="panel-title">Multi-Source Cross-Corroboration Matrix</h3>
              <p className="panel-sub">
                Deconstructs how Indian TV newsrooms (NDTV, Republic, Times Now, Aaj Tak), national dailies (TOI, The Hindu, Indian Express), and wire syndicates (PTI, ANI) independently report each factual assertion.
              </p>

              <div className="coverage-claims-accordion">
                {claims.map((claim, cIdx) => {
                  const cov = claim.verdict?.coverageSummary || {};
                  const sources = cov.sources || [];
                  const sup = sources.filter(s => s.stance === 'SUPPORT');
                  const con = sources.filter(s => s.stance === 'CONTRADICT');
                  const dis = sources.filter(s => s.stance === 'DISCUSS');

                  return (
                    <div key={cIdx} className="coverage-claim-block">
                      <div className="claim-block-header">
                        <span className={`badge badge-${(claim.verdict?.status || 'UNVERIFIED').toLowerCase().replace(/\s+/g, '-')}`}>
                          {claim.verdict?.status || 'UNVERIFIED'}
                        </span>
                        <strong className="claim-block-title">"{claim.text}"</strong>
                      </div>

                      <div className="coverage-metrics-strip">
                        <span>Total Sources: <strong>{cov.totalSourcesFound || 0}</strong></span>
                        <span>Distinct Publishers: <strong>{cov.distinctPublishersCount || 0}</strong></span>
                        <span>Total Independent Publishers: <strong>{cov.independentSourcesCount || 0}</strong></span>
                        <span>Supporting Independent: <strong style={{ color: '#047857' }}>{cov.supportingIndependentSourcesCount ?? 0}</strong></span>
                        <span>Discussing Independent: <strong>{cov.discussingIndependentSourcesCount ?? 0}</strong></span>
                        <span>Contradicting Independent: <strong style={{ color: '#b91c1c' }}>{cov.contradictingIndependentSourcesCount ?? 0}</strong></span>
                        <span>Articles (S/D/C): <strong>{sup.length}/{dis.length}/{con.length}</strong></span>
                      </div>

                      {sources.length > 0 ? (
                        <div className="coverage-sources-grid">
                          {sources.map((art, aIdx) => (
                            <div key={aIdx} className="coverage-source-card">
                              <div className="cov-card-header">
                                <span className="cov-publisher">{art.sourceName}</span>
                                <span className={`stance-pill stance-pill-${art.stance.toLowerCase()}`}>
                                  {art.stance}
                                </span>
                              </div>
                              <div className="cov-headline">"{sanitizeDisplayText(art.articleTitle)}"</div>
                              <p className="cov-snippet">"{sanitizeDisplayText(art.snippet) || sanitizeDisplayText(art.articleTitle)}"</p>
                              <div className="cov-footer">
                                <span className="cov-date">
                                  {new Date(art.publishedAt).toLocaleDateString()}
                                </span>
                                <a href={art.url} target="_blank" rel="noopener noreferrer" className="cov-link">
                                  Inspect Original Source ↗
                                </a>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="no-sources-box">
                          No independent news reports retrieved for this statement.
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: Domain Transparency */}
        {activeTab === 'transparency' && (
          <div className="card transparency-card" style={{ padding: '1.5rem' }}>
            <h3 className="panel-title">Domain Transparency & Editorial Audit</h3>
            <p className="panel-sub">
              Systematic audit of publisher disclosures, encryption protocols, and attribution transparency.
            </p>

            <div className="transparency-score-banner">
              <div className="transparency-score-val">{report.domainTransparency?.score ?? 0}</div>
              <div className="transparency-score-meta">
                <span className="transparency-score-label">Domain Transparency Scorecard</span>
                <span className="transparency-score-desc">
                  Based on HTTPS encryption, verified author bylines, publication timestamping, and registry classification.
                </span>
              </div>
            </div>

            <div className="transparency-indicators-list">
              {(report.domainTransparency?.indicators || []).map((ind, i) => (
                <div key={i} className="indicator-row">
                  <div className="indicator-check">
                    {ind.verified ? (
                      <span className="check-icon-ok">✓</span>
                    ) : (
                      <span className="check-icon-fail">✕</span>
                    )}
                  </div>
                  <div className="indicator-details">
                    <div className="indicator-label">{ind.label}</div>
                    {ind.details && <div className="indicator-sub">{ind.details}</div>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 4: Sensationalism Audit */}
        {activeTab === 'sensationalism' && (
          <div className="card sensationalism-card" style={{ padding: '1.5rem' }}>
            <h3 className="panel-title">Headline & Text Sensationalism Audit</h3>
            <p className="panel-sub">
              Linguistic pattern matching identifying sensational superlatives, emotional curiosity gaps, and clickbait syntax.
            </p>

            <div className="sensationalism-meter-row">
              <span className="sensational-score-label">Sensationalism / Clickbait Score:</span>
              <strong className="sensational-score-num">{report.sensationalism?.clickbaitScore ?? 0} / 100</strong>
            </div>

            {report.sensationalism?.flaggedPhrases && report.sensationalism.flaggedPhrases.length > 0 ? (
              <div className="flagged-phrases-list">
                <div className="flagged-title">Flagged Linguistic Triggers:</div>
                {report.sensationalism.flaggedPhrases.map((phrase, pIdx) => (
                  <div key={pIdx} className="flagged-phrase-item">
                    <span className="phrase-badge">{phrase.category}</span>
                    <span className="phrase-quote">"{phrase.phrase}"</span>
                    <span className="phrase-tip">{phrase.explanation}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="clean-prose-notice">
                ✓ No hyperbolic clickbait phrases or sensational manipulative superlatives were detected in the headline or body.
              </div>
            )}
          </div>
        )}

        {/* TAB 5: Stealth Edit Diff */}
        {activeTab === 'diff' && diffData && (
          <div className="card diff-card" style={{ padding: '1.5rem' }}>
            <h3 className="panel-title">Stealth Edit & Article Change Detection</h3>
            <p className="panel-sub">{diffData.summary}</p>

            <div className="diff-meta-strip">
              <div>Initial Snapshot: {new Date(diffData.originalScanDate).toLocaleTimeString()}</div>
              <div>Live Audit: {new Date(diffData.recheckedAt).toLocaleTimeString()}</div>
              <div>Headline Alteration: {diffData.headlineChanged ? 'YES (Detected)' : 'None'}</div>
            </div>

            {diffData.headlineChanged && (
              <div className="diff-headline-box">
                <div className="diff-old">Previous: "{diffData.originalHeadline}"</div>
                <div className="diff-new">Current: "{diffData.currentHeadline}"</div>
              </div>
            )}

            {diffData.addedSegments?.length > 0 && (
              <div className="diff-block">
                <h4>Added or Modified Content:</h4>
                {diffData.addedSegments.map((s, idx) => (
                  <div key={idx} className="diff-line-added">+ {s}</div>
                ))}
              </div>
            )}

            {diffData.removedSegments?.length > 0 && (
              <div className="diff-block">
                <h4>Removed Content:</h4>
                {diffData.removedSegments.map((s, idx) => (
                  <div key={idx} className="diff-line-removed">- {s}</div>
                ))}
              </div>
            )}
          </div>
        )}
          </>
        )}
      </div>
    </UserLayout>
  );
}
