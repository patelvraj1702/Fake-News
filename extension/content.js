/**
 * VeriScope Content Script — DOM Extractor & In-Page Intelligent Highlighter
 * Highlights:
 * 1. Main Heading (with overall credibility status badge)
 * 2. Core Claims & Main Causes (color-coded by verdict: Supported, Contradicted, Mixed)
 * 3. Sensationalism / Clickbait Phrases (wavy warning underline)
 * 4. Cancel / Clear Highlights functionality with floating toolbar
 */

// Function to extract structured article information from the active DOM
function extractPageData() {
  const url = window.location.href;
  const domain = window.location.hostname.replace(/^www\./, '');
  const isHttps = window.location.protocol === 'https:';

  // 1. Extract Title
  let title = '';
  const ogTitle = document.querySelector('meta[property="og:title"], meta[name="twitter:title"]');
  if (ogTitle && ogTitle.content) {
    title = ogTitle.content.trim();
  } else {
    const h1 = document.querySelector('h1');
    title = (h1 ? h1.innerText : document.title).trim();
  }

  // 2. Extract Author
  let author = '';
  const authorMeta = document.querySelector('meta[name="author"], meta[property="article:author"], meta[name="byl"]');
  if (authorMeta && authorMeta.content) {
    author = authorMeta.content.replace(/^by\s+/i, '').trim();
  } else {
    const bylineEl = document.querySelector('[rel="author"], .byline, .author-name, [itemprop="author"]');
    if (bylineEl) {
      author = bylineEl.innerText.replace(/^by\s+/i, '').trim();
    }
  }

  // 3. Extract Published Date
  let publishedDate = '';
  const dateMeta = document.querySelector('meta[property="article:published_time"], meta[name="pubdate"], time[datetime]');
  if (dateMeta) {
    publishedDate = dateMeta.content || dateMeta.getAttribute('datetime') || dateMeta.innerText;
  }

  // 4. Extract High-Density Article Body
  const articleContainer = document.querySelector('article, [itemprop="articleBody"], .article-body, .story-body, main') || document.body;
  const paragraphs = Array.from(articleContainer.querySelectorAll('p'))
    .map(p => p.innerText.trim())
    .filter(text => text.length > 25 && !/^(cookie|advertisement|sign up|subscribe|copyright)/i.test(text));

  const bodyText = paragraphs.join('\n\n').slice(0, 18000);
  const selectedText = window.getSelection() ? window.getSelection().toString().trim() : '';

  return {
    url,
    domain,
    isHttps,
    title,
    author: author || 'Staff Reporter / Undisclosed',
    publishedDate: publishedDate || null,
    bodyText,
    selectedText: selectedText.length > 10 ? selectedText : null
  };
}

/**
 * Removes all in-page highlights and floating tools
 */
function clearAllHighlights() {
  // Remove inline claim pills
  const claimPills = document.querySelectorAll('.veriscope-claim-pill');
  claimPills.forEach(el => el.remove());

  // Remove highlighted marks
  const marks = document.querySelectorAll('.veriscope-highlight-mark');
  marks.forEach(mark => {
    const parent = mark.parentNode;
    if (parent) {
      parent.replaceChild(document.createTextNode(mark.textContent), mark);
      parent.normalize();
    }
  });

  // Remove heading decorator & claims summary drawer
  const headingDecorators = document.querySelectorAll('.veriscope-heading-badge');
  headingDecorators.forEach(el => el.remove());
  const claimsDrawer = document.getElementById('veriscope-claims-drawer');
  if (claimsDrawer) claimsDrawer.remove();

  const headings = document.querySelectorAll('.veriscope-highlighted-heading');
  headings.forEach(h => {
    h.classList.remove('veriscope-highlighted-heading');
    h.style.outline = '';
    h.style.padding = '';
  });

  // Clean tracked claim anchors
  document.querySelectorAll('[data-veriscope-claim-id]').forEach(el => el.removeAttribute('data-veriscope-claim-id'));

  // Remove floating toolbar
  const toolbar = document.getElementById('veriscope-floating-toolbar');
  if (toolbar) toolbar.remove();

  console.log('[VeriScope] All in-page highlights cancelled and cleared.');
}

function normalizeForMatch(str = '') {
  return String(str || '')
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getClaimStatusStyle(claim) {
  const status = claim.verdict?.status || 'UNVERIFIED';
  const supInd = claim.verdict?.coverageSummary?.supportingIndependentSourcesCount ?? claim.verdict?.coverageSummary?.supportingCount ?? 0;
  let bg = 'rgba(234, 179, 8, 0.22)';
  let border = '#d97706';
  let statusBadgeText = claim.verdict?.label || 'UNVERIFIED';

  if (status === 'SUPPORTED') {
    bg = 'rgba(16, 185, 129, 0.18)';
    border = '#10b981';
    statusBadgeText = `VERIFIED · ${supInd} PUBLISHER${supInd === 1 ? '' : 'S'}`;
  } else if (status === 'PARTIALLY SUPPORTED') {
    bg = 'rgba(234, 179, 8, 0.22)';
    border = '#d97706';
    statusBadgeText = `PARTIAL · ${supInd} SOURCE${supInd === 1 ? '' : 'S'}`;
  } else if (status === 'CONTRADICTED' || status === 'MIXED EVIDENCE') {
    bg = 'rgba(239, 68, 68, 0.22)';
    border = '#ef4444';
    statusBadgeText = status === 'CONTRADICTED' ? 'DEBUNKED / CONTRADICTED' : 'CONFLICTING REPORTS';
  } else if (status === 'SATIRE') {
    bg = 'rgba(120, 113, 108, 0.16)';
    border = '#78716c';
    statusBadgeText = 'SATIRE (N/A)';
  } else if (status === 'PREDICTION' || status === 'OPINION') {
    bg = 'rgba(120, 113, 108, 0.16)';
    border = '#78716c';
    statusBadgeText = `${status} (NOT SCORED)`;
  } else if (status === 'WIDELY REPORTED UNVERIFIED' && claim.verdict?.attribution?.status === 'CONFIRMED') {
    bg = 'rgba(234, 179, 8, 0.22)';
    border = '#d97706';
    statusBadgeText = 'QUOTE CONFIRMED (CLAIM UNVERIFIED)';
  }
  return { status, bg, border, statusBadgeText };
}

function findMatchingDomElement(claimText, candidateElements) {
  const normClaim = normalizeForMatch(claimText);
  if (!normClaim || normClaim.length < 15) return null;

  const prefix = normClaim.slice(0, 38);
  const middle = normClaim.length > 65 ? normClaim.slice(20, 60) : '';
  const clauses = normClaim
    .split(/[,;—:-]+/)
    .map(c => c.trim())
    .filter(c => c.length >= 24);

  const claimTokens = Array.from(
    new Set(normClaim.replace(/[^\w\s]/g, ' ').split(/\s+/).filter(w => w.length >= 4))
  );

  let bestTokenMatch = null;
  let bestScore = 0;

  for (const el of candidateElements) {
    if (el.querySelector('.veriscope-highlight-mark')) continue;
    const raw = el.innerText || '';
    const normEl = normalizeForMatch(raw);
    if (normEl.length < 25 || normEl.length > 1600) continue;

    // 1. Direct normalized prefix/middle match
    if (normEl.includes(prefix) || (middle && normEl.includes(middle))) {
      return el;
    }

    // 2. Any distinctive clause >= 24 chars matches
    if (clauses.some(cl => normEl.includes(cl))) {
      return el;
    }

    // 3. Token-overlap fallback (>= 60% overlap & >= 4 shared words)
    if (claimTokens.length >= 4) {
      let hits = 0;
      for (const t of claimTokens) {
        if (normEl.includes(t)) hits++;
      }
      const ratio = hits / claimTokens.length;
      if (hits >= 4 && ratio >= 0.6 && ratio > bestScore) {
        bestScore = ratio;
        bestTokenMatch = el;
      }
    }
  }

  return bestTokenMatch;
}

/**
 * Highlights main heading, key claims/causes, and adds floating cancel toolbar + key-claims panel
 */
function highlightKeyElements(report) {
  if (!report) return;
  clearAllHighlights(); // Clear previous marks first

  const claims = report.claims || [];
  let headingHighlighted = 0;
  let claimsHighlighted = 0;

  // 1. HIGHLIGHT MAIN HEADING
  const h1 = document.querySelector('h1') || document.querySelector('h2.article-title');
  if (h1) {
    h1.classList.add('veriscope-highlighted-heading');
    h1.style.outline = '2px dashed #0f172a';
    h1.style.outlineOffset = '6px';
    h1.style.borderRadius = '4px';
    h1.style.position = 'relative';

    const headingBadge = document.createElement('div');
    headingBadge.className = 'veriscope-heading-badge';
    headingBadge.style.cssText = `
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      font-size: 11px;
      font-weight: 700;
      color: #0f172a;
      background: #faf9f5;
      border: 1px solid #0f172a;
      border-radius: 4px;
      padding: 3px 8px;
      margin-bottom: 8px;
      letter-spacing: 0.04em;
    `;
    const isSatire = Boolean(
      report.satireDetected || report.articleType === 'SATIRE'
    );
    const scoreColor = isSatire
      ? '#57534e'
      : report.credibilityScore >= 70
        ? '#047857'
        : report.credibilityScore >= 40
          ? '#b45309'
          : '#b91c1c';
    const scoreLabel = isSatire
      ? 'SATIRE / PARODY (NOT SCORED)'
      : report.credibilityScore === null || report.credibilityScore === undefined
        ? 'N/A'
        : `${report.articleType === 'FACT_CHECK' ? 'INVESTIGATION' : 'CREDIBILITY'}: ${report.credibilityScore}/100`;
    headingBadge.innerHTML = `
      <span style="display:inline-block;width:7px;height:7px;border-radius:50%;background:${scoreColor};"></span>
      VERISCOPE AUDITED HEADLINE · ${scoreLabel} · ${report.assessment}
    `;
    h1.parentNode.insertBefore(headingBadge, h1);
    headingHighlighted = 1;
  }

  // 2. HIGHLIGHT CLAIMS & MAIN CAUSES IN BODY
  const rawNodes = Array.from(
    document.querySelectorAll('article p, main p, .story-body p, [data-component="text-block"] p, blockquote, article li, p, td')
  );
  const textContainers = rawNodes.filter(el => {
    if (el.closest('nav, header, footer, aside, #veriscope-floating-toolbar, #veriscope-claims-drawer')) return false;
    if (el.querySelector('p')) return false;
    const style = window.getComputedStyle(el);
    return style.display !== 'none' && style.visibility !== 'hidden';
  });

  const normHeadline = normalizeForMatch(report.headline || (h1 ? h1.innerText : ''));

  for (const claim of claims) {
    if (!claim.text || claim.text.length < 15) continue;
    const { bg, border, statusBadgeText } = getClaimStatusStyle(claim);

    const matchedEl = findMatchingDomElement(claim.text, textContainers);
    if (matchedEl) {
      const claimDomId = `veriscope-claim-${claim.id || claimsHighlighted}`;
      matchedEl.setAttribute('data-veriscope-claim-id', claimDomId);
      const pill = document.createElement('span');
      pill.className = 'veriscope-claim-pill';
      pill.style.cssText = `
        display: inline-block;
        margin-right: 6px;
        padding: 1px 6px;
        border-radius: 3px;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        font-size: 10px;
        font-weight: 700;
        letter-spacing: 0.03em;
        color: #0f172a;
        background: ${bg};
        border: 1px solid ${border};
        vertical-align: middle;
      `;
      pill.textContent = statusBadgeText;

      const mark = document.createElement('mark');
      mark.className = 'veriscope-highlight-mark';
      mark.style.cssText = `
        background-color: ${bg} !important;
        border-bottom: 2.5px solid ${border} !important;
        color: inherit !important;
        padding: 2px 5px !important;
        border-radius: 4px !important;
        cursor: help !important;
        display: inline !important;
        position: relative !important;
      `;
      mark.title = `[VeriScope Proof Desk] ${statusBadgeText}\n${claim.verdict?.verdictReason || ''}`;
      mark.textContent = matchedEl.innerText;

      matchedEl.innerHTML = '';
      matchedEl.appendChild(pill);
      matchedEl.appendChild(mark);
      claimsHighlighted++;
    } else if (normHeadline && normalizeForMatch(claim.text) === normHeadline && h1) {
      h1.setAttribute('data-veriscope-claim-id', `veriscope-claim-${claim.id || 'head'}`);
    }
  }

  // 3. FLOATING TOOLBAR WITH KEY CLAIMS DRAWER + CANCEL ACTION
  createFloatingToolbar(headingHighlighted + claimsHighlighted, claimsHighlighted, claims);
}

/**
 * Creates floating toolbar at bottom right with Key Claims toggle & Clear / Cancel action
 */
function createFloatingToolbar(totalCount, claimsCount, claims = []) {
  const existing = document.getElementById('veriscope-floating-toolbar');
  if (existing) existing.remove();
  const existingDrawer = document.getElementById('veriscope-claims-drawer');
  if (existingDrawer) existingDrawer.remove();

  const autoShowDrawer = claimsCount === 0 && claims.length > 0;

  const bar = document.createElement('div');
  bar.id = 'veriscope-floating-toolbar';
  bar.style.cssText = `
    position: fixed;
    bottom: 24px;
    right: 24px;
    background: #0f172a;
    color: #ffffff;
    border: 1px solid #334155;
    border-radius: 8px;
    box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.35);
    padding: 10px 14px;
    display: flex;
    align-items: center;
    gap: 10px;
    z-index: 9999999;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    font-size: 12px;
  `;

  bar.innerHTML = `
    <div style="display:flex;align-items:center;gap:6px;">
      <svg width="16" height="16" viewBox="0 0 64 64" fill="none">
        <rect x="4" y="4" width="56" height="56" rx="14" fill="#1e293b"/>
        <path d="M25 38L31 43L43 27" stroke="#10b981" stroke-width="4" stroke-linecap="round"/>
      </svg>
      <span><strong>VeriScope:</strong> ${totalCount} highlighted (${claimsCount} claim${claimsCount === 1 ? '' : 's'})</span>
    </div>
    ${claims.length > 0 ? `<button id="veriscope-claims-toggle-btn" style="
      background: #10b981;
      color: #06281e;
      border: none;
      border-radius: 4px;
      padding: 4px 8px;
      font-size: 11px;
      font-weight: 700;
      cursor: pointer;
    ">Key Claims (${claims.length})</button>` : ''}
    <button id="veriscope-cancel-btn" style="
      background: #1e293b;
      color: #f1f5f9;
      border: 1px solid #475569;
      border-radius: 4px;
      padding: 4px 8px;
      font-size: 11px;
      font-weight: 600;
      cursor: pointer;
    ">
      ✕ Cancel Highlights
    </button>
  `;

  document.body.appendChild(bar);

  if (claims.length > 0) {
    const drawer = document.createElement('div');
    drawer.id = 'veriscope-claims-drawer';
    drawer.style.cssText = `
      position: fixed;
      bottom: 74px;
      right: 24px;
      width: 380px;
      max-height: 320px;
      overflow-y: auto;
      background: #faf9f5;
      color: #1c1917;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      box-shadow: 0 14px 30px -8px rgba(0, 0, 0, 0.25);
      padding: 12px;
      z-index: 9999998;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      display: ${autoShowDrawer ? 'block' : 'none'};
    `;
    const itemsHtml = claims.map((c, idx) => {
      const { bg, border, statusBadgeText } = getClaimStatusStyle(c);
      const safeText = String(c.text || '').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const safeReason = String(c.verdict?.verdictReason || '').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      return `
        <div class="veriscope-drawer-item" data-target-id="veriscope-claim-${c.id || idx}" style="border-left:3px solid ${border};background:#fff;border:1px solid #e7e5e4;border-left-width:3px;border-left-color:${border};border-radius:5px;padding:8px;margin-bottom:8px;cursor:pointer;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
            <span style="font-size:10px;font-weight:700;padding:1px 6px;border-radius:3px;background:${bg};color:#0f172a;">${statusBadgeText}</span>
            <span style="font-size:10px;color:#78716c;">#${idx + 1} · ${c.claimType || 'Fact'}</span>
          </div>
          <div style="font-size:12px;font-weight:600;color:#1c1917;line-height:1.35;">"${safeText}"</div>
          ${safeReason ? `<div style="font-size:11px;color:#57534e;margin-top:4px;line-height:1.3;">${safeReason}</div>` : ''}
        </div>
      `;
    }).join('');
    drawer.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;padding-bottom:6px;border-bottom:1px solid #e7e5e4;">
        <strong style="font-size:12px;color:#0f172a;">Key Extracted Claims (${claims.length})</strong>
        <button id="veriscope-drawer-close" style="background:none;border:none;font-size:12px;font-weight:700;color:#57534e;cursor:pointer;">✕</button>
      </div>
      <div style="font-size:10px;color:#57534e;margin-bottom:8px;line-height:1.35;">
        Tip: Click a claim to jump to it on the page · <span style="color:#047857;font-weight:700;">Green</span> Verified · <span style="color:#b45309;font-weight:700;">Amber</span> Needs Proof · <span style="color:#b91c1c;font-weight:700;">Red</span> Disputed
      </div>
      ${itemsHtml}
    `;
    document.body.appendChild(drawer);

    const toggleBtn = document.getElementById('veriscope-claims-toggle-btn');
    if (autoShowDrawer) toggleBtn.textContent = 'Hide Key Claims';
    toggleBtn.addEventListener('click', () => {
      const isHidden = drawer.style.display === 'none';
      drawer.style.display = isHidden ? 'block' : 'none';
      toggleBtn.textContent = isHidden ? 'Hide Key Claims' : `Key Claims (${claims.length})`;
    });
    document.getElementById('veriscope-drawer-close').addEventListener('click', () => {
      drawer.style.display = 'none';
      toggleBtn.textContent = `Key Claims (${claims.length})`;
    });
    drawer.querySelectorAll('.veriscope-drawer-item').forEach(row => {
      row.addEventListener('click', () => {
        const targetId = row.getAttribute('data-target-id');
        const targetEl = targetId ? document.querySelector(`[data-veriscope-claim-id="${targetId}"]`) : null;
        if (targetEl) targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    });
  }

  document.getElementById('veriscope-cancel-btn').addEventListener('click', () => {
    clearAllHighlights();
  });
}

// Message Listener from Popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'EXTRACT_PAGE_DATA') {
    const data = extractPageData();
    sendResponse({ success: true, data });
  } else if (request.action === 'HIGHLIGHT_CLAIMS') {
    highlightKeyElements(request.report);
    sendResponse({ success: true });
  } else if (request.action === 'CLEAR_HIGHLIGHTS') {
    clearAllHighlights();
    sendResponse({ success: true });
  }
  return true;
});
