import { useState } from 'react';
import {
  ExternalLink,
  ChevronDown,
  ChevronUp,
  Bookmark,
  BookmarkCheck,
  ShieldCheck,
  MessageSquareText,
  FileDiff,
  ArrowRight,
  Flag,
  CheckSquare,
  Link2,
  Clock,
  Info,
  Sparkles
} from 'lucide-react';
import {
  STANCE_META,
  OUTLET_TIER_LABELS,
  getClaimMeta,
  getClaimTypeMeta,
  getPublisherInfo,
  getToneInfo,
  sanitizeDisplayText
} from '../../utils/verdictHelpers';

function getSingleClaimBadge(claim) {
  const verdict = claim.verdict || {};
  const type = claim.claimType || verdict.claimType || 'Fact';
  const meta = getClaimMeta(verdict.status);
  const typeMeta = getClaimTypeMeta(type);

  if (verdict.status === 'SATIRE') {
    return {
      text: `${type} · Fictional (Satire N/A)`,
      tone: 'unverified',
      Icon: typeMeta.Icon
    };
  }
  if (type === 'Prediction') {
    return {
      text: 'Prediction · Not Scored',
      tone: 'unverified',
      Icon: typeMeta.Icon
    };
  }
  if (type === 'Opinion') {
    return {
      text: 'Opinion · Not Scored',
      tone: 'unverified',
      Icon: typeMeta.Icon
    };
  }
  if (type === 'Quote') {
    const attrStatus = verdict.attribution?.status;
    const substStatus = verdict.substance?.status;
    const isOpinionSubst = Boolean(verdict.substance?.label && /opinion|subjective/i.test(verdict.substance.label));
    if (attrStatus === 'CONFIRMED' && substStatus === 'SUPPORTED') {
      return {
        text: 'Quote · Attribution & Facts Confirmed',
        tone: 'supported',
        Icon: typeMeta.Icon
      };
    }
    const attrLabel =
      attrStatus === 'CONFIRMED'
        ? isOpinionSubst
          ? 'Attribution Confirmed (Opinion Unscored)'
          : 'Attribution Confirmed (Claim Unverified)'
        : verdict.attribution?.label || verdict.label || meta.label;
    const tone =
      attrStatus === 'CONFIRMED' || attrStatus === 'PARTIALLY_CONFIRMED'
        ? 'mixed-evidence'
        : attrStatus === 'DISPUTED'
          ? 'contradicted'
          : 'unverified';
    return {
      text: `Quote · ${attrLabel}`,
      tone,
      Icon: typeMeta.Icon
    };
  }

  const confText =
    verdict.confidence !== null && verdict.confidence !== undefined
      ? ` (${verdict.confidence}%)`
      : '';
  return {
    text: `Fact · ${verdict.label || meta.label}${confText}`,
    tone: meta.tone,
    Icon: meta.Icon
  };
}

function formatShortDate(iso) {
  if (!iso) return null;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function CitationChips({ citations = [] }) {
  if (!citations || citations.length === 0) return null;
  return (
    <span className="ai-overview-citations">
      {citations.map((cit, idx) => (
        <a
          key={idx}
          href={cit.url}
          target="_blank"
          rel="noopener noreferrer"
          className="ai-overview-cite-pill"
          title={`${sanitizeDisplayText(cit.sourceName)}: ${sanitizeDisplayText(cit.title)}`}
          aria-label={`Source: ${sanitizeDisplayText(cit.sourceName)}`}
        >
          <Link2 size={11} />
        </a>
      ))}
    </span>
  );
}

export function AiOverviewCard({ report }) {
  const [expanded, setExpanded] = useState(false);
  if (!report) return null;

  // Use server-computed grounded overview, or build clean client fallback for older stored scans
  const overview = report.aiOverview || (() => {
    const claims = report.claims || [];
    const contradicted = claims.filter(c => c.verdict?.status === 'CONTRADICTED');
    const supported = claims.filter(c => c.verdict?.status === 'SUPPORTED');
    const isSatire = Boolean(report.satireDetected || report.articleType === 'SATIRE' || report.credibilityScore === null);
    if (isSatire) {
      return {
        title: 'AI Overview',
        tone: 'neutral',
        leadPrefix: 'Satire / Parody —',
        leadText: `Content from ${report.publisher || report.domain} is fictional humor rather than factual journalism.`,
        leadCitations: [],
        bullets: [{ label: 'Classification', text: 'Exempt from factual credibility scoring (N/A).', citations: [] }],
        moreBullets: [],
        sourceCount: 0
      };
    }
    const tone = contradicted.length > 0 ? 'danger' : supported.length >= 2 ? 'good' : 'caution';
    const leadPrefix = contradicted.length > 0 ? 'No,' : supported.length >= 2 ? 'Verified Summary —' : 'Unconfirmed —';
    const leadText = contradicted.length > 0
      ? `searched evidence contradicts "${report.headline}".`
      : supported.length >= 2
        ? `${supported.length} of ${claims.length} checked claims are supported by independent sources.`
        : `Could not independently confirm "${report.headline}".`;
    return {
      title: 'AI Overview',
      tone,
      leadPrefix,
      leadText,
      leadCitations: [],
      bullets: claims.slice(0, 3).map(c => ({
        label: c.verdict?.label || c.verdict?.status || 'Claim',
        text: `"${c.text}" — ${c.verdict?.verdictReason || ''}`,
        citations: (c.verdict?.coverageSummary?.sources || []).slice(0, 2).map(s => ({
          sourceName: s.sourceName,
          title: s.articleTitle,
          url: s.url
        }))
      })),
      moreBullets: [],
      sourceCount: report.searchTelemetry?.uniqueArticlesRetrieved || 0
    };
  })();

  const hasMore = overview.moreBullets && overview.moreBullets.length > 0;

  return (
    <div className={`card ai-overview-card tone-${overview.tone || 'neutral'}`}>
      <div className="ai-overview-header">
        <div className="ai-overview-badge">
          <Sparkles size={14} />
          <span>{overview.title || 'AI Overview'}</span>
        </div>
        {overview.sourceCount > 0 && (
          <span className="ai-overview-meta">
            Grounded in {overview.sourceCount} checked reference{overview.sourceCount === 1 ? '' : 's'}
          </span>
        )}
      </div>

      <p className="ai-overview-lead">
        <strong className="ai-overview-lead-prefix">{overview.leadPrefix}</strong>{' '}
        <span>{sanitizeDisplayText(overview.leadText)}</span>
        <CitationChips citations={overview.leadCitations} />
      </p>

      {overview.bullets?.length > 0 && (
        <ul className="ai-overview-list">
          {overview.bullets.map((b, idx) => (
            <li key={idx} className="ai-overview-item">
              <strong className="ai-overview-item-label">{b.label}:</strong>{' '}
              <span>{sanitizeDisplayText(b.text)}</span>
              <CitationChips citations={b.citations} />
            </li>
          ))}
          {expanded && hasMore && overview.moreBullets.map((b, idx) => (
            <li key={`more-${idx}`} className="ai-overview-item ai-overview-item-more">
              <strong className="ai-overview-item-label">{b.label}:</strong>{' '}
              <span>{sanitizeDisplayText(b.text)}</span>
              <CitationChips citations={b.citations} />
            </li>
          ))}
        </ul>
      )}

      {hasMore && (
        <button
          type="button"
          className="ai-overview-more-btn"
          onClick={() => setExpanded(prev => !prev)}
        >
          <span>{expanded ? 'Show less' : 'More'}</span>
          {expanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
        </button>
      )}
    </div>
  );
}

export function SimpleDiffBanner({ diffData }) {
  if (!diffData) return null;
  const hasChanges =
    diffData.headlineChanged ||
    (diffData.addedSegments && diffData.addedSegments.length > 0) ||
    (diffData.removedSegments && diffData.removedSegments.length > 0);

  return (
    <div className={`simple-diff-banner ${hasChanges ? 'has-changes' : 'no-changes'}`}>
      <div className="simple-diff-header">
        <FileDiff size={18} />
        <strong>
          {hasChanges ? 'Article Edits Detected Since First Scan' : 'No Edits Detected'}
        </strong>
      </div>
      <p className="simple-diff-summary">{diffData.summary}</p>
      {diffData.headlineChanged && (
        <div className="simple-diff-headlines">
          <div><span>Earlier:</span> "{diffData.originalHeadline}"</div>
          <div><span>Now:</span> "{diffData.currentHeadline}"</div>
        </div>
      )}
      {diffData.addedSegments?.length > 0 && (
        <div className="simple-diff-list">
          {diffData.addedSegments.slice(0, 3).map((s, idx) => (
            <div key={idx} className="diff-line-added">+ {s}</div>
          ))}
        </div>
      )}
    </div>
  );
}

export function SimpleHeroCard({
  report,
  overall,
  saved,
  onToggleSave,
  onCheckDiff,
  diffLoading,
  onSubmitFeedback
}) {
  const [showScoreBreakdown, setShowScoreBreakdown] = useState(false);
  const [showFeedbackForm, setShowFeedbackForm] = useState(false);
  const [issueType, setIssueType] = useState('Wrong Verdict / Score');
  const [feedbackComment, setFeedbackComment] = useState('');
  const [feedbackStatus, setFeedbackStatus] = useState(''); // '' | 'sending' | 'saved' | 'error'

  const isSatire = Boolean(
    report.satireDetected || report.articleType === 'SATIRE' || report.credibilityScore === null
  );
  const isFactCheck = Boolean(
    report.articleType === 'FACT_CHECK' || report.assessment === 'FACT_CHECK' || report.isFactCheckArticle
  );
  const score = isSatire ? null : Math.max(0, Math.min(100, Number(report.credibilityScore ?? 0)));
  const cleanAuthor =
    report.author && !/^(staff reporter \/ undisclosed|undisclosed)$/i.test(report.author)
      ? report.author
      : 'Author not listed';

  const publishedStr = formatShortDate(report.publishedDate);
  const checkedStr = formatShortDate(report.scannedAt);
  const breakdownComponents = report.scoreBreakdown?.components || [];

  const handleFeedbackSubmit = async (e) => {
    e.preventDefault();
    if (!onSubmitFeedback) return;
    setFeedbackStatus('sending');
    try {
      await onSubmitFeedback({ issueType, comment: feedbackComment });
      setFeedbackStatus('saved');
      setFeedbackComment('');
    } catch {
      setFeedbackStatus('error');
    }
  };

  return (
    <div className={`card simple-hero-card tone-${overall.tone}`}>
      {report.extractionWarning && (
        <div className="simple-warning-strip">
          <Info size={16} />
          <span>{report.extractionWarning}</span>
        </div>
      )}

      <div className="simple-hero-top">
        <div className="simple-source-meta">
          <span className="simple-domain-pill">{report.domain || 'Submitted Text'}</span>
          <span className="simple-meta-dot">•</span>
          <span>{cleanAuthor}</span>
          <span className="simple-meta-dot">•</span>
          <span>
            Published: {publishedStr || 'Not listed'}
          </span>
          <span className="simple-meta-dot">•</span>
          <span>Checked: {checkedStr}</span>
          {report.isStale && (
            <span className="stale-flag-pill" title="Published over 90 days ago">
              <Clock size={12} />
              Possibly outdated ({report.publishedAgeDays}d old)
            </span>
          )}
        </div>

        <div className="simple-hero-actions">
          {report.url && (
            <a
              href={report.url}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-secondary btn-sm"
            >
              Read Original <ExternalLink size={14} />
            </a>
          )}
          <button className="btn btn-secondary btn-sm" onClick={onToggleSave}>
            {saved ? <BookmarkCheck size={14} /> : <Bookmark size={14} />}
            {saved ? 'Saved' : 'Save'}
          </button>
          {report.url && (
            <button
              className="btn btn-secondary btn-sm"
              onClick={onCheckDiff}
              disabled={diffLoading}
            >
              <FileDiff size={14} />
              {diffLoading ? 'Checking...' : 'Check Edits'}
            </button>
          )}
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              setShowFeedbackForm(!showFeedbackForm);
              setFeedbackStatus('');
            }}
          >
            <Flag size={14} />
            Report a wrong result
          </button>
        </div>
      </div>

      <h2 className="simple-article-title">{sanitizeDisplayText(report.headline)}</h2>

      <div className={`simple-verdict-banner tone-${overall.tone}`}>
        <div className="simple-verdict-main">
          <span className={`simple-verdict-pill tone-${overall.tone}`}>{overall.badge}</span>
          <h3 className="simple-verdict-heading">{overall.headline}</h3>
          <p className="simple-verdict-desc">{overall.summary}</p>
          <p className="decision-aid-note">
            This is a decision aid, not a final judgment of truth.
          </p>
        </div>

        <div className="simple-score-panel">
          <div className="simple-score-row">
            <span className="simple-score-big">{isSatire ? 'N/A' : score}</span>
            <span className="simple-score-outof">
              {isSatire ? 'Satire / Parody' : isFactCheck ? '/ 100 Investigation' : '/ 100'}
            </span>
          </div>
          <div className="simple-score-label">{overall.scoreLabel}</div>
          {!isSatire && (
            <>
              <div className="simple-score-bar-track" aria-label={`Score ${score} out of 100`}>
                <div
                  className={`simple-score-bar-fill tone-${overall.tone}`}
                  style={{ width: `${score}%` }}
                />
              </div>
              <div className="simple-score-scale">
                <span>0 Low</span>
                <span>100 High</span>
              </div>
            </>
          )}
          {breakdownComponents.length > 0 && (
            <button
              type="button"
              className="score-explain-toggle"
              onClick={() => setShowScoreBreakdown(!showScoreBreakdown)}
            >
              {showScoreBreakdown ? 'Hide pillar breakdown' : `How this ${isSatire ? 'assessment' : 'score'} was calculated`}
              {showScoreBreakdown ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            </button>
          )}
        </div>
      </div>

      {showScoreBreakdown && breakdownComponents.length > 0 && (
        <div className="score-breakdown-drawer">
          <div className="score-breakdown-head">
            <strong>
              {isSatire
                ? 'Satire / Parody Assessment (Factual Score: N/A)'
                : `How this ${score}/100 ${isFactCheck ? 'investigation ' : ''}score was calculated`}
            </strong>
            <span>
              Five-pillar model: 35% {isFactCheck ? 'Process Rigor' : 'Claim Verification'} · 20% Corroboration · 20% Publisher · 15% Primary Source · 10% Tone
            </span>
          </div>
          <div className="score-breakdown-grid">
            {breakdownComponents.map(comp => {
              const hasNumeric = comp.contribution !== null && comp.contribution !== undefined;
              const barPct = hasNumeric
                ? Math.min(100, Math.round((comp.contribution / comp.weightPct) * 100))
                : 0;
              return (
                <div key={comp.key} className="score-comp-card">
                  <div className="score-comp-top">
                    <span className="score-comp-name">{comp.label} ({comp.weightPct}%)</span>
                    <strong className="score-comp-pts">
                      {hasNumeric ? `+${comp.contribution} / ${comp.weightPct} pts (${comp.rawScore}/100)` : 'N/A'}
                    </strong>
                  </div>
                  <div className="score-comp-bar">
                    <div
                      className="score-comp-bar-fill"
                      style={{ width: `${barPct}%` }}
                    />
                  </div>
                  <p className="score-comp-desc">{comp.explanation}</p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {showFeedbackForm && (
        <form className="feedback-drawer" onSubmit={handleFeedbackSubmit}>
          <div className="feedback-drawer-head">
            <strong>Report a wrong result</strong>
            <button type="button" className="feedback-close-btn" onClick={() => setShowFeedbackForm(false)}>
              Close
            </button>
          </div>
          <div className="feedback-fields">
            <select
              className="form-input feedback-select"
              value={issueType}
              onChange={(e) => setIssueType(e.target.value)}
            >
              <option value="Wrong Verdict / Score">Wrong verdict or score</option>
              <option value="Claim Misclassified">Claim type (Fact/Quote/Prediction/Opinion) is wrong</option>
              <option value="Missed Fact-Check or Source">Missed an important source or fact-check</option>
              <option value="Author / Date Extracted Wrong">Author or publish date extracted incorrectly</option>
            </select>
            <input
              type="text"
              className="form-input"
              placeholder="Optional: explain what should be corrected..."
              value={feedbackComment}
              onChange={(e) => setFeedbackComment(e.target.value)}
            />
            <button type="submit" className="btn btn-primary btn-sm" disabled={feedbackStatus === 'sending'}>
              {feedbackStatus === 'sending' ? 'Saving...' : 'Submit Feedback'}
            </button>
          </div>
          {feedbackStatus === 'saved' && (
            <div className="feedback-msg-ok">Feedback saved — thank you for helping improve Proof Desk.</div>
          )}
          {feedbackStatus === 'error' && (
            <div className="feedback-msg-err">Could not save feedback right now. Please try again.</div>
          )}
        </form>
      )}
    </div>
  );
}

export function AtAGlanceStrip({
  report,
  claims = [],
  verifiedCount,
  totalCount,
  publisherInfo,
  toneInfo
}) {
  const contradicted = report.counts?.contradicted || 0;
  const predictions = report.counts?.predictions || 0;
  const quotes = report.counts?.quotes ?? claims.filter(c => (c.claimType || c.verdict?.claimType) === 'Quote').length;
  const quotesConfirmed =
    report.counts?.quotesConfirmed ??
    claims.filter(c => (c.claimType || c.verdict?.claimType) === 'Quote' && c.verdict?.attribution?.status === 'CONFIRMED').length;
  const quotesPartial =
    report.counts?.quotesPartial ??
    claims.filter(c => (c.claimType || c.verdict?.claimType) === 'Quote' && c.verdict?.attribution?.status === 'PARTIALLY_CONFIRMED').length;
  const quotesUnconfirmed = Math.max(0, quotes - quotesConfirmed - quotesPartial);

  const unresolved =
    (report.counts?.unverified || 0) +
    (report.counts?.mixed || 0) +
    (report.counts?.widelyReportedUnverified || 0) +
    (report.counts?.partiallySupported || 0);
  const domainScore = report.domainTransparency?.score ?? 0;
  const clickbaitScore = report.sensationalism?.clickbaitScore ?? 8;

  let claimsHeading = `${verifiedCount} of ${totalCount} confirmed`;
  let claimsSub =
    contradicted > 0
      ? `${contradicted} disputed · ${unresolved} need proof`
      : unresolved > 0
        ? `${unresolved} still need independent confirmation`
        : 'All checked factual claims confirmed';

  if (report.articleType === 'SATIRE' || report.satireDetected) {
    claimsHeading = `${totalCount} fictional statement${totalCount === 1 ? '' : 's'} (not checked)`;
    claimsSub = 'Satire/parody statements are fictional and not scored for factual accuracy';
  } else if (report.articleType === 'FACT_CHECK' && report.factCheckAnalysis) {
    claimsHeading = `${totalCount} verification finding${totalCount === 1 ? '' : 's'} extracted`;
    claimsSub = `Original Claim Verdict: ${report.factCheckAnalysis.originalClaimVerdict || report.factCheckAnalysis.debunkVerdict}`;
  } else if (quotes > 0 && verifiedCount === 0 && contradicted === 0) {
    claimsHeading = `Quote attributions confirmed: ${quotesConfirmed} of ${quotes}`;
    claimsSub = `${quotesPartial} partially matched · ${quotesUnconfirmed} unconfirmed (claims unverified)`;
  } else if (predictions > 0 && verifiedCount === 0 && quotes === 0) {
    claimsHeading = `${predictions} prediction${predictions > 1 ? 's' : ''} (not scored)`;
    claimsSub = 'Future forecasts are not scored true or false';
  }

  return (
    <div className="simple-glance-grid">
      <div className="card simple-glance-card">
        <div className="glance-eyebrow">1. Claims Checked</div>
        <div className="glance-value">{claimsHeading}</div>
        <p className="glance-sub">{claimsSub}</p>
      </div>

      <div className="card simple-glance-card">
        <div className="glance-eyebrow">2. Publisher Transparency</div>
        <div className="glance-value">
          {domainScore}/100 — {publisherInfo.label}
        </div>
        <p className="glance-sub">{publisherInfo.description}</p>
      </div>

      <div className="card simple-glance-card">
        <div className="glance-eyebrow">3. Headline &amp; Writing Tone</div>
        <div className="glance-value">{toneInfo.label}</div>
        <p className="glance-sub">
          {toneInfo.risk} ({clickbaitScore}/100) — {toneInfo.description}
        </p>
      </div>
    </div>
  );
}

export function VerificationSignalsStrip({ report }) {
  const fc = report.factChecks || {
    summary: 'No existing fact-checks found',
    checkedSources: ['Google Fact Check Index', 'PIB Fact Check', 'Alt News', 'BOOM FactCheck', 'Factly'],
    matches: []
  };
  const primary = report.primarySourceCheck || {
    status: 'NOT_FOUND',
    label: 'Primary source: not found',
    details: 'No direct link to an original interview, lecture, document, or study was detected.'
  };

  return (
    <div className="signals-extra-grid">
      <div className="card signal-extra-card">
        <div className="signal-extra-head">
          <CheckSquare size={16} />
          <strong>Existing Fact-Checks</strong>
          <span className={`signal-pill ${fc.matches?.length > 0 ? 'found' : 'none'}`}>
            {fc.summary}
          </span>
        </div>
        <p className="signal-extra-sub">
          Checked: {(fc.checkedSources || []).join(' · ')}
        </p>
        {fc.matches?.length > 0 && (
          <div className="factcheck-matches-list">
            {fc.matches.map((m, idx) => (
              <a
                key={idx}
                href={m.url}
                target="_blank"
                rel="noopener noreferrer"
                className="factcheck-match-link"
              >
                <strong>{m.publisher}</strong> ({m.rating}): {sanitizeDisplayText(m.title)} <ExternalLink size={12} />
              </a>
            ))}
          </div>
        )}
      </div>

      <div className="card signal-extra-card">
        <div className="signal-extra-head">
          <Link2 size={16} />
          <strong>Primary Source Check</strong>
          <span className={`signal-pill ${primary.status === 'FOUND' && primary.contentVerified ? 'found' : 'none'}`}>
            {primary.label || (primary.status === 'FOUND' ? 'Primary source: found' : 'Primary source: not found')}
          </span>
        </div>
        <p className="signal-extra-sub">{primary.details}</p>
        {primary.url && (
          <a
            href={primary.url}
            target="_blank"
            rel="noopener noreferrer"
            className="factcheck-match-link"
          >
            Inspect candidate link: {primary.referenceName || primary.url} <ExternalLink size={12} />
          </a>
        )}
      </div>
    </div>
  );
}

export function FactCheckBreakdownCard({ analysis }) {
  if (!analysis || !analysis.isFactCheck) return null;

  const invScore = analysis.investigationScore ?? analysis.verificationQualityScore ?? 0;
  const origVerdict = analysis.originalClaimVerdict || 'Unverified';

  return (
    <div className="card factcheck-breakdown-card">
      <div className="fc-breakdown-top">
        <div>
          <span className="fc-type-pill">Article Type: Fact-check</span>
          <span className="fc-publisher-meta">
            Publisher: <strong>{analysis.publisherName}</strong> ({analysis.publisherCategory})
          </span>
        </div>
        <span className="fc-quality-pill">
          Investigation Score: {invScore}/100
        </span>
      </div>

      <div className="fc-debunked-box">
        <div className="fc-box-header">
          <span className="fc-debunked-label">Original Claim Verdict</span>
          <span className="fc-rating-badge">
            {origVerdict}{analysis.debunkVerdict && analysis.debunkVerdict !== origVerdict ? ` (${analysis.debunkVerdict})` : ''}
          </span>
        </div>
        <p className="fc-debunked-text">"{analysis.originalClaim}"</p>
      </div>

      <div className="fc-conclusion-box">
        <div className="fc-sub-heading">Fact-Check Conclusion</div>
        <p className="fc-conclusion-text">{analysis.conclusion}</p>
      </div>

      {analysis.supportingEvidence && analysis.supportingEvidence.length > 0 && (
        <div className="fc-evidence-box">
          <div className="fc-sub-heading">
            Verification Findings ({analysis.verificationMethods?.length || 0} method{(analysis.verificationMethods?.length || 0) === 1 ? '' : 's'})
          </div>
          <ul className="fc-evidence-list">
            {analysis.supportingEvidence.map((ev, idx) => (
              <li key={idx}>{ev}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export function QuickSummaryView({
  report,
  claims,
  overall,
  verifiedCount,
  totalCount,
  saved,
  onToggleSave,
  onCheckDiff,
  diffLoading,
  diffData,
  onSwitchToSimple,
  onSubmitFeedback
}) {
  const publisherInfo = getPublisherInfo(report.domainTransparency?.score || 70, report.domainTransparency);
  const toneInfo = getToneInfo(report.sensationalism?.clickbaitScore ?? 8);

  return (
    <div className="simple-view-stack">
      <SimpleHeroCard
        report={report}
        overall={overall}
        saved={saved}
        onToggleSave={onToggleSave}
        onCheckDiff={onCheckDiff}
        diffLoading={diffLoading}
        onSubmitFeedback={onSubmitFeedback}
      />

      <SimpleDiffBanner diffData={diffData} />

      <AtAGlanceStrip
        report={report}
        claims={claims}
        verifiedCount={verifiedCount}
        totalCount={totalCount}
        publisherInfo={publisherInfo}
        toneInfo={toneInfo}
      />

      <VerificationSignalsStrip report={report} />

      {report.factCheckAnalysis?.isFactCheck && (
        <FactCheckBreakdownCard analysis={report.factCheckAnalysis} />
      )}

      <div className="card quick-checklist-card">
        <div className="quick-checklist-head">
          <div>
            <h3 className="simple-section-title">Quick Claims Checklist</h3>
            <p className="simple-section-sub">
              Central claims ranked by importance, tagged by type (Fact, Quote, Prediction, Opinion).
            </p>
          </div>
          <button className="btn btn-primary btn-sm" onClick={onSwitchToSimple}>
            See Sources &amp; Attribution Split <ArrowRight size={14} />
          </button>
        </div>

        <div className="quick-checklist-items">
          {claims.map((claim, idx) => {
            const singleBadge = getSingleClaimBadge(claim);
            const Icon = singleBadge.Icon;
            return (
              <div key={claim.id || idx} className="quick-checklist-row">
                <div className={`quick-row-icon tone-${singleBadge.tone}`}>
                  <Icon size={18} />
                </div>
                <div className="quick-row-body">
                  <div className="quick-row-quote">"{claim.text}"</div>
                  {claim.verdict?.attribution && claim.verdict?.substance && (
                    <div className="quick-row-split">
                      Attribution: <strong>{claim.verdict.attribution.label}</strong> | Substance: <strong>{claim.verdict.substance.label}</strong>
                    </div>
                  )}
                </div>
                <span className={`simple-claim-pill tone-${singleBadge.tone}`}>{singleBadge.text}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function SimpleBreakdownView({
  report,
  claims,
  overall,
  verifiedCount,
  totalCount,
  saved,
  onToggleSave,
  onCheckDiff,
  diffLoading,
  diffData,
  expandedClaimId,
  setExpandedClaimId,
  simpleFilter,
  setSimpleFilter,
  onSubmitFeedback
}) {
  const publisherInfo = getPublisherInfo(report.domainTransparency?.score || 70, report.domainTransparency);
  const toneInfo = getToneInfo(report.sensationalism?.clickbaitScore ?? 8);

  const countsByGroup = claims.reduce(
    (acc, c) => {
      const grp = getClaimMeta(c.verdict?.status).filterGroup;
      acc[grp] = (acc[grp] || 0) + 1;
      return acc;
    },
    { confirmed: 0, 'needs-proof': 0, disputed: 0 }
  );

  const visibleClaims = claims.filter(c => {
    if (simpleFilter === 'all') return true;
    return getClaimMeta(c.verdict?.status).filterGroup === simpleFilter;
  });

  const filterButtons = [
    { key: 'all', label: `All (${claims.length})` },
    { key: 'confirmed', label: `Confirmed (${countsByGroup.confirmed})` },
    { key: 'needs-proof', label: `Needs Proof (${countsByGroup['needs-proof']})` },
    { key: 'disputed', label: `Disputed (${countsByGroup.disputed})` }
  ];

  const subPoints = report.domainTransparency?.subPoints || report.domainTransparency?.indicators || [];
  const flaggedPhrases = report.sensationalism?.flaggedPhrases || [];

  return (
    <div className="simple-view-stack">
      <SimpleHeroCard
        report={report}
        overall={overall}
        saved={saved}
        onToggleSave={onToggleSave}
        onCheckDiff={onCheckDiff}
        diffLoading={diffLoading}
        onSubmitFeedback={onSubmitFeedback}
      />

      <SimpleDiffBanner diffData={diffData} />

      <AtAGlanceStrip
        report={report}
        claims={claims}
        verifiedCount={verifiedCount}
        totalCount={totalCount}
        publisherInfo={publisherInfo}
        toneInfo={toneInfo}
      />

      <VerificationSignalsStrip report={report} />

      {report.factCheckAnalysis?.isFactCheck && (
        <FactCheckBreakdownCard analysis={report.factCheckAnalysis} />
      )}

      {/* Claim-by-Claim Cards */}
      <div className="card simple-claims-section">
        <div className="simple-claims-header">
          <div>
            <h3 className="simple-section-title">What Each Claim Means</h3>
            <p className="simple-section-sub">
              Core claims extracted from the article (skipping minor background), separated by Attribution vs Substance.
            </p>
          </div>
          <div className="simple-filter-pills">
            {filterButtons.map(btn => (
              <button
                key={btn.key}
                className={`simple-filter-btn ${simpleFilter === btn.key ? 'active' : ''}`}
                onClick={() => setSimpleFilter(btn.key)}
              >
                {btn.label}
              </button>
            ))}
          </div>
        </div>

        <div className="simple-claim-cards-list">
          {visibleClaims.length === 0 ? (
            <div className="simple-empty-filter">
              No claims fall into this category. Select "All" to view every claim.
            </div>
          ) : (
            visibleClaims.map((claim, idx) => {
              const meta = getClaimMeta(claim.verdict?.status);
              const singleBadge = getSingleClaimBadge(claim);
              const BadgeIcon = singleBadge.Icon;
              const cov = claim.verdict?.coverageSummary || {};
              const rawSources = cov.sources || [];
              const newsSources = rawSources.filter(
                s => !s.isBackgroundReference && !String(s.publisherDomain || '').includes('wikipedia.org')
              );
              const backgroundRefs =
                cov.backgroundReferences ||
                rawSources.filter(
                  s => s.isBackgroundReference || String(s.publisherDomain || '').includes('wikipedia.org')
                );
              const totalArticles = cov.backgroundReferences ? (cov.totalSourcesFound || newsSources.length) : newsSources.length;
              const indCount = cov.independentSourcesCount || 0;
              const supIndCount = cov.supportingIndependentSourcesCount ?? 0;
              const disIndCount = cov.discussingIndependentSourcesCount ?? 0;
              const conIndCount = cov.contradictingIndependentSourcesCount ?? 0;
              const isOpen = expandedClaimId === claim.id;

              const attribution = claim.verdict?.attribution;
              const substance = claim.verdict?.substance;
              const temporal = claim.verdict?.temporalComponents;

              return (
                <div key={claim.id || idx} className={`simple-claim-card tone-${singleBadge.tone}`}>
                  <div className="simple-claim-card-top">
                    <div className="simple-claim-badges">
                      <span className={`simple-claim-pill tone-${singleBadge.tone}`}>
                        <BadgeIcon size={14} />
                        {singleBadge.text}
                      </span>
                    </div>

                    <button
                      className="simple-sources-toggle-btn"
                      onClick={() => setExpandedClaimId(isOpen ? null : claim.id)}
                    >
                      {totalArticles > 0
                        ? `${isOpen ? 'Hide' : 'See'} ${totalArticles} News Source${totalArticles > 1 ? 's' : ''}`
                        : backgroundRefs.length > 0
                          ? `${isOpen ? 'Hide' : 'See'} Background Reference (${backgroundRefs.length})`
                          : isOpen
                            ? 'Hide Details'
                            : 'Why Unverified?'}
                      {isOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                    </button>
                  </div>

                  <blockquote className="simple-claim-quote">"{claim.text}"</blockquote>

                  {claim.originalLanguage === 'gu' && claim.englishTranslation && (
                    <div className="claim-regional-note" style={{ marginBottom: '0.5rem' }}>
                      <span className="lang-tag">ગુજરાતી</span>
                      <span className="lang-translation">
                        Translated: "{claim.englishTranslation}"
                      </span>
                    </div>
                  )}

                  {/* Attribution vs Substance Split Bar */}
                  {(attribution || substance) && (
                    <div className="attribution-substance-split">
                      {attribution && (
                        <div className={`split-chip attr-${attribution.status.toLowerCase()}`}>
                          <span className="split-key">Attribution:</span>
                          <strong>{attribution.label}</strong>
                        </div>
                      )}
                      {substance && (
                        <div className={`split-chip subst-${substance.status.toLowerCase()}`}>
                          <span className="split-key">Substance:</span>
                          <strong>{substance.label}</strong>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Temporal Historical vs. Current Status Split Bar */}
                  {temporal?.isCompoundTemporalClaim && (
                    <div className="attribution-substance-split">
                      <div className={`split-chip ${temporal.historical?.status === 'SUPPORTED' ? 'attr-confirmed' : 'subst-unverified_substance'}`}>
                        <span className="split-key">{temporal.historical?.label}:</span>
                        <strong>{temporal.historical?.status === 'SUPPORTED' ? 'Confirmed' : temporal.historical?.status}</strong>
                      </div>
                      <div className={`split-chip ${temporal.currentStatus?.status === 'SUPPORTED' ? 'attr-confirmed' : 'subst-unverified_substance'}`}>
                        <span className="split-key">{temporal.currentStatus?.label}:</span>
                        <strong>{temporal.currentStatus?.status === 'SUPPORTED' ? 'Confirmed' : 'Unverified'}</strong>
                      </div>
                    </div>
                  )}

                  <p className="simple-claim-explanation">
                    <strong>In plain words:</strong>{' '}
                    {claim.verdict?.verdictReason || meta.description}
                  </p>

                  {totalArticles > 0 && (
                    <div className="source-dedup-meta">
                      {totalArticles} article{totalArticles > 1 ? 's' : ''} found, <strong>{indCount} relevant independent publisher{indCount === 1 ? '' : 's'}</strong>
                      {' '}({supIndCount} supporting, {disIndCount} discussing{conIndCount > 0 ? `, ${conIndCount} contradicting` : ''})
                      {cov.tierBreakdown && (
                        <span>
                          {' '}· {cov.tierBreakdown.major || 0} major, {cov.tierBreakdown.official || 0} official/archive, {cov.tierBreakdown.regional || 0} regional
                        </span>
                      )}
                    </div>
                  )}

                  {isOpen && (
                    <div className="simple-claim-sources-drawer">
                      {cov.independenceWarning && (
                        <div className="syndication-warning-box">
                          {cov.independenceWarning}
                        </div>
                      )}
                      {newsSources.length > 0 ? (
                        <div className="simple-sources-grid">
                          {newsSources.map((src, sIdx) => {
                            const stanceInfo = STANCE_META[src.stance] || STANCE_META.DISCUSS;
                            const cleanTitle = sanitizeDisplayText(src.articleTitle);
                            const cleanSnippet = sanitizeDisplayText(src.snippet);
                            const showSnippet =
                              cleanSnippet &&
                              (!cleanTitle ||
                                !cleanSnippet.toLowerCase().startsWith(cleanTitle.toLowerCase()));
                            const tierLabel = OUTLET_TIER_LABELS[src.outletTier] || src.reliabilityTier || 'Outlet';

                            return (
                              <div key={sIdx} className="simple-source-card">
                                <div className="simple-source-card-top">
                                  <div>
                                    <span className="simple-source-name">{src.sourceName}</span>
                                    <span className="simple-source-tier"> · {tierLabel}</span>
                                  </div>
                                  <span className={`simple-stance-tag stance-${stanceInfo.className}`}>
                                    {stanceInfo.label}
                                  </span>
                                </div>
                                <div className="simple-source-title">"{cleanTitle}"</div>
                                {showSnippet && (
                                  <p className="simple-source-snippet">"{cleanSnippet}"</p>
                                )}
                                <a
                                  href={src.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="simple-source-link"
                                >
                                  Read this source <ExternalLink size={12} />
                                </a>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="simple-no-sources-box">
                          No relevant news articles matched the key entities and topic words for this claim.
                          {" "}<strong>"Unconfirmed" does not automatically mean false</strong> — it means outside corroboration was not found.
                        </div>
                      )}

                      {backgroundRefs.length > 0 && (
                        <div className="background-reference-block">
                          <div className="background-ref-header">
                            <span className="background-ref-badge">Background reference</span>
                            <span className="background-ref-note">
                              Encyclopedic context only — Wikipedia is not counted as proof.
                            </span>
                          </div>
                          <div className="simple-sources-grid">
                            {backgroundRefs.map((ref, rIdx) => (
                              <div key={rIdx} className="simple-source-card background-ref-card">
                                <div className="simple-source-card-top">
                                  <span className="simple-source-name">{ref.sourceName}</span>
                                  <span className="background-ref-tag">Background reference</span>
                                </div>
                                <div className="simple-source-title">"{sanitizeDisplayText(ref.articleTitle)}"</div>
                                {ref.snippet && (
                                  <p className="simple-source-snippet">"{sanitizeDisplayText(ref.snippet)}"</p>
                                )}
                                <a
                                  href={ref.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="simple-source-link"
                                >
                                  Open Wikipedia <ExternalLink size={12} />
                                </a>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Bottom Trust & Tone Checklist */}
      <div className="simple-bottom-grid">
        <div className="card simple-trust-card">
          <div className="simple-trust-head">
            <ShieldCheck size={18} />
            <h3>Publisher Transparency Breakdown ({report.domainTransparency?.score || 70}/100)</h3>
          </div>
          <p className="simple-section-sub" style={{ marginBottom: '0.9rem' }}>
            {publisherInfo.description}
            {report.domainTransparency?.totalDeducted > 0 && (
              <span> ({report.domainTransparency.totalDeducted} points deducted for missing disclosures.)</span>
            )}
          </p>
          <div className="simple-check-list">
            {subPoints.map((ind, idx) => (
              <div key={idx} className="simple-check-item">
                <span className={ind.verified ? 'simple-dot-ok' : 'simple-dot-warn'}>
                  {ind.verified ? '✓' : '−'}
                </span>
                <div className="simple-check-row-content">
                  <div className="simple-check-top">
                    <span className="simple-check-title">{ind.label}</span>
                    {typeof ind.maxPoints === 'number' && (
                      <span className={`subpoint-pts ${ind.deduction > 0 ? 'deducted' : 'earned'}`}>
                        {ind.deduction > 0 ? `-${ind.deduction} pts` : `+${ind.earned}/${ind.maxPoints}`}
                      </span>
                    )}
                  </div>
                  {ind.details && <div className="simple-check-detail">{ind.details}</div>}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="card simple-trust-card">
          <div className="simple-trust-head">
            <MessageSquareText size={18} />
            <h3>Headline &amp; Tone Check</h3>
          </div>
          <p className="simple-section-sub" style={{ marginBottom: '0.9rem' }}>
            {toneInfo.label} — {toneInfo.description}
          </p>
          {flaggedPhrases.length > 0 ? (
            <div className="simple-flagged-wrap">
              <div className="simple-flagged-label">Phrases flagged as dramatic or sensational:</div>
              {flaggedPhrases.map((phrase, idx) => (
                <div key={idx} className="simple-flagged-row">
                  <span className="phrase-badge">{phrase.category}</span>
                  <span className="phrase-quote">"{phrase.phrase}"</span>
                  <span className="phrase-tip">{phrase.explanation}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="simple-calm-tone-box">
              ✓ No clickbait phrases, all-caps shouting, or exaggerated hype words were found in this article.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
