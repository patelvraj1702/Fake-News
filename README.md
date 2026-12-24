# VeriScope — Browser-Based Website Credibility & Claim Verification System

**VeriScope (Proof Desk)** is a full-stack fake news detection, claim verification, and media transparency platform. It combines a **React 19** editorial research dashboard, a **Node.js / Express 5** multi-source verification API, a **bilingual English & Gujarati NLP claim pipeline**, and a **Manifest V3 Chrome Extension** for one-click in-browser fact-checking.

---

## Table of Contents

- [Key Features](#key-features)
- [Tools, Technologies & External APIs](#tools-technologies--external-apis)
- [System Architecture](#system-architecture)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
- [Environment Variables](#environment-variables)
- [Chrome Extension (Manifest V3) Setup](#chrome-extension-manifest-v3-setup)
- [REST API Reference](#rest-api-reference)
- [Testing & Dual-Track Benchmark Evaluation](#testing--dual-track-benchmark-evaluation)

---

## Key Features

- **Bilingual Claim Extraction & Classification (English & Gujarati):** Detects English, Gujarati (`[\u0A80-\u0AFF]`), and unsupported scripts; classifies extracted statements into `Fact`, `Quote`, `Prediction`, or `Opinion`; and maps Gujarati keywords to English search queries for cross-lingual corroboration.
- **Multi-Source Live Evidence Retrieval:** Cross-references claims against live Google News RSS, Bing News RSS, Wikipedia (`en.wikipedia.org` / `gu.wikipedia.org`), curated IFCN & Indian fact-checkers (`PIB Fact Check`, `Alt News`, `BOOM FactCheck`, `Factly`, `Vishvas News`, `Newschecker`, `FactCrescendo`, `THIP Media`, `Snopes`, `PolitiFact`), and optionally the Google Fact Check Tools API.
- **Wire Syndication & Source Independence Analysis:** Detects syndicated wire copy (`PTI`, `ANI`, `Reuters`, `AP`, `AFP`, `IANS`) and deduplicates mirror articles so syndicated clones are not double-counted as independent corroboration.
- **Verdict Engine & Domain Transparency:** Splits speaker attribution from factual substance, supports verdicts (`SUPPORTED`, `CONTRADICTED`, `MIXED`, `UNVERIFIED`, `SATIRE`, `NOT_APPLICABLE`), flags clickbait/sensational phrasing, discovers official primary sources, and evaluates publisher transparency with a transparent `40 / 30 / 20 / 10` score breakdown.
- **Manifest V3 Chrome Extension:** Extracts headline, author, timestamp, and readable body directly from the active tab DOM, supports right-click text verification via context menu, and highlights verified/contradicted claims and clickbait phrases directly on the webpage with a floating clear-highlights toolbar.
- **Stealth Edit / Article Change Detection:** Re-fetches previously scanned URLs (`POST /api/scans/:id/diff`) to detect post-publication headline changes and added/removed body segments.
- **SSRF & Scraper Protections:** Blocks `localhost`, `127.0.0.1`, `::1`, private RFC 1918/link-local IP ranges, `.local`/`.internal` hosts, and non-HTTP(S) schemes while stripping paywall banners, comment widgets, ads, and photo-credit noise.
- **User & Admin Dashboards:** Includes URL/text verification (`/check`), proof reports (`/result/:id`), scan history (`/history`), saved bookmarks (`/saved`), proof assistant (`/assistant`), and admin views for analytics, publisher registry, feedback reports, and ML benchmark evaluation (`/admin/*`).

---

## Tools, Technologies & External APIs

### Frontend Web Application
| Tool / Package | Version | Purpose |
| :--- | :--- | :--- |
| **React** | `^19.2.8` | Component-based UI for the Proof Desk web app and Admin views |
| **React DOM** | `^19.2.8` | Browser DOM rendering |
| **React Router DOM** | `^7.18.3` | Client-side routing across public, user, and `/admin/*` views |
| **Vite** | `^8.3.0` | Fast frontend dev server (port `5173`) with `/api` proxy and production bundler |
| **@vitejs/plugin-react** | `^6.1.1` | React JSX transform and Fast Refresh integration |
| **Recharts** | `^3.10.1` | Interactive charts for analytics and benchmark metrics |
| **Lucide React** | `^1.45.0` | UI icon components |
| **clsx** | `^2.1.1` | Conditional CSS class composition |

### Backend & NLP Verification Pipeline
| Tool / Package | Version / Runtime | Purpose |
| :--- | :--- | :--- |
| **Node.js (ESM)** | v18+ (tested on v24.13.1) | Server runtime, native `fetch` / `AbortSignal.timeout`, ES module architecture |
| **Express** | `^5.3.0` | REST API server (port `5000`) for scanning, diffs, feedback, analytics, and evaluation |
| **CORS** | `^2.8.6` | Cross-origin resource sharing for web app and Chrome extension |
| **dotenv** | `^18.0.9` | Loads `.env` configuration (`PORT`, `GOOGLE_FACT_CHECK_API_KEY`) |
| **JSON File Storage** | Built-in `fs` | Local persistence in `server/data/scans.json`, `feedback.json`, and `benchmarkSnapshots.json` |

### Browser Extension
| Component | Specification | Purpose |
| :--- | :--- | :--- |
| **Chrome Extension APIs** | Manifest V3 (`v2.5.0`) | Uses `activeTab`, `scripting`, `storage`, and `contextMenus` permissions |
| **Popup UI & Scripts** | Vanilla HTML / CSS / JS | `popup.html`, `popup.js`, `popup.css`, `background.js` (service worker), `content.js` (DOM extractor & in-page highlighter) |

### External Data & Verification APIs
| Service / Source | Integration | Purpose |
| :--- | :--- | :--- |
| **Google News RSS Search** | `news.google.com/rss/search` | Live multi-edition (`IN`, `GB`, `US`, `gu-IN`) news retrieval & scoped IFCN fact-check queries |
| **Bing News RSS Search** | `bing.com/news/search` | Secondary live news feed with article lead snippets |
| **Wikipedia MediaWiki API** | `en.wikipedia.org` & `gu.wikipedia.org` | Background encyclopedic entity and historical fact retrieval |
| **Google Fact Check Tools API** | `factchecktools.googleapis.com/v1alpha1` | Optional ClaimReview lookup when `GOOGLE_FACT_CHECK_API_KEY` is configured |
| **Official & Primary Portals** | Scoped queries & outbound link checks | Corroboration against `.gov`, `.gov.in`, `.gov.uk`, `who.int`, `un.org`, `nasa.gov`, `sec.gov`, `isro.gov.in`, `pib.gov.in`, etc. |

### Linting, Testing & Documentation Assets
| Tool | Version | Purpose |
| :--- | :--- | :--- |
| **oxlint** | `^1.81.0` | Fast static linter configured with `react` and `oxc` plugins (`.oxlintrc.json`) |
| **Node Test Runner (`node:assert/strict`)** | Built-in | 27-case deterministic regression and benchmark evaluator test suite (`npm test`) |
| **Presentation Deck** | `VerifyAI_Presentation.pptx` | Project overview slide deck included in the repository root |

---

## System Architecture

```text
┌────────────────────────────────────────────────────────┐
│                   CLIENT LAYER                         │
│  ┌─────────────────────────┐  ┌─────────────────────┐  │
│  │ Manifest V3 Chrome Ext  │  │  React 19 + Vite    │  │
│  │ (DOM Scraper & Overlay) │  │  (Meridian Desk UI) │  │
│  └───────────┬─────────────┘  └──────────┬──────────┘  │
└──────────────┼───────────────────────────┼─────────────┘
               │ HTTP REST (JSON)          │ (/api proxy -> :5000)
┌──────────────▼───────────────────────────▼─────────────┐
│               NODE.JS / EXPRESS 5 BACKEND              │
│  ┌──────────────────────────────────────────────────┐  │
│  │ SSRF Guard & HTML Scraper (scraper.js)           │  │
│  ├──────────────────────────────────────────────────┤  │
│  │ Bilingual Claim Extractor (claimExtractor.js)    │  │
│  ├──────────────────────────────────────────────────┤  │
│  │ Query Engine & Evidence Retriever                │  │
│  │ (Google/Bing RSS, Wikipedia API, IFCN, FactCheck)│  │
│  ├──────────────────────────────────────────────────┤  │
│  │ Source Registry & Independence Deduplicator      │  │
│  ├──────────────────────────────────────────────────┤  │
│  │ Verdict Engine & Transparency Scorer             │  │
│  ├──────────────────────────────────────────────────┤  │
│  │ Stealth Edit Diff & Dual-Track Evaluator         │  │
│  └──────────────────────────────────────────────────┘  │
└──────────────────────────────┬─────────────────────────┘
                               │
┌──────────────────────────────▼─────────────────────────┐
│               PERSISTENCE & BENCHMARKS                 │
│  • server/data/scans.json               (Scan Cache)   │
│  • server/data/feedback.json            (User Reports) │
│  • server/data/benchmarkSnapshots.json  (Frozen Eval)  │
│  • server/evaluationData.js             (50-Claim Set) │
└────────────────────────────────────────────────────────┘
```

---

## Project Structure

```text
Fake-News/
├── extension/                       # Manifest V3 Chrome extension
│   ├── icons/                       # Extension icons (16, 32, 48, 128 px)
│   ├── background.js                # Service worker & context menu action
│   ├── content.js                   # DOM extractor & in-page claim highlighter
│   ├── manifest.json                # Extension manifest (v2.5.0)
│   ├── popup.html / popup.js / .css # Extension popup UI and scan workflow
│   └── README.md                    # Extension-specific setup notes
├── public/                          # Static SVG branding assets
├── server/                          # Express 5 backend & NLP verification engine
│   ├── data/
│   │   ├── benchmarkSnapshots.json  # Frozen multi-source evidence snapshots
│   │   ├── feedback.json            # User verdict feedback entries
│   │   └── scans.json               # Saved proof reports & URL cache
│   ├── scripts/
│   │   └── captureBenchmarkSnapshots.mjs
│   ├── tests/
│   │   ├── evaluatorTests.mjs       # Dual-track evaluator unit tests
│   │   └── regressionSuite.mjs      # 27-case regression & optional --live suite
│   ├── claimExtractor.js            # English/Gujarati claim extraction & typing
│   ├── evaluationData.js            # 50-sample audited ground-truth dataset
│   ├── evaluator.js                 # Track A & Track B benchmark evaluation engine
│   ├── evidenceRetriever.js         # Multi-provider retrieval & stance matching
│   ├── index.js                     # Express API routes & scan pipeline
│   ├── queryEngine.js               # Salient entity & corroboration query builder
│   ├── scraper.js                   # SSRF-guarded HTML fetcher & cleaner
│   ├── sourceRegistry.js            # Curated Indian/global outlets & satire/IFCN lists
│   ├── storage.js                   # JSON persistence & URL cache normalization
│   └── verdictEngine.js             # Scoring, sensationalism, transparency & reports
├── src/                             # React 19 frontend application
│   ├── components/                  # Navbar, Sidebar, Layouts, Logo, Verdict views
│   ├── context/AuthContext.jsx      # Auth state provider
│   ├── data/mockData/               # UI fallback/seed data modules
│   ├── pages/                       # Landing, Dashboard, CheckNews, ResultPage, History, Saved, Assistant, Admin/*
│   ├── router/AppRouter.jsx         # Route definitions
│   ├── services/api.js              # Frontend API client
│   └── utils/                       # Formatters and verdict display helpers
├── index.html
├── package.json
├── vite.config.js                   # Vite config (port 5173, /api -> :5000 proxy)
├── .oxlintrc.json                   # oxlint configuration
└── VerifyAI_Presentation.pptx       # Project presentation slides
```

---

## Getting Started

### Prerequisites
- **Node.js** v18 or higher (uses built-in `fetch` and `AbortSignal.timeout`; tested on Node `v24.13.1`)
- **npm** (comes with Node.js)
- **Google Chrome / Edge / Brave** (optional, for the browser extension)

### 1. Clone and Install Dependencies
```bash
git clone https://github.com/patelvraj1702/Fake-News.git
cd Fake-News
npm install
```

### 2. Start the Backend API Server (Port `5000`)
```bash
npm run server
```
Expected output:
```text
[VeriScope Backend v3.0] Proof Desk API running on http://localhost:5000
```

### 3. Start the Frontend Web App (Port `5173`)
In a separate terminal:
```bash
npm run dev
```
Open **`http://localhost:5173`** in your browser. Vite automatically proxies `/api/*` requests to `http://localhost:5000`.

### Available npm Scripts
| Command | Action |
| :--- | :--- |
| `npm run server` | Starts the Express backend (`node server/index.js`) |
| `npm run dev` | Starts the Vite React development server on port `5173` |
| `npm run build` | Builds the production frontend bundle (`vite build`) |
| `npm run preview` | Previews the production Vite build |
| `npm run lint` | Runs `oxlint` static analysis across the codebase |
| `npm test` | Runs the 27-case offline regression and evaluator test suite (`node server/tests/regressionSuite.mjs`) |

---

## Environment Variables

Create a `.env` file in the repository root if you want to customize the server port or enable the Google Fact Check Tools API:

```env
PORT=5000
GOOGLE_FACT_CHECK_API_KEY=your_api_key_here
```

- `PORT` *(optional)* — Backend server port (defaults to `5000`).
- `GOOGLE_FACT_CHECK_API_KEY` *(optional)* — Enables direct ClaimReview queries via `factchecktools.googleapis.com/v1alpha1`. When omitted, VeriScope automatically uses scoped IFCN fact-check RSS queries without failing.

---

## Chrome Extension (Manifest V3) Setup

The extension lives in the [`extension/`](./extension) directory.

### Installation
1. Open Chrome, Edge, or Brave and go to `chrome://extensions` (or `edge://extensions` / `brave://extensions`).
2. Enable **Developer mode** in the top-right corner.
3. Click **Load unpacked**.
4. Select the `extension/` folder inside your cloned `Fake-News` directory.
5. Pin the **VeriScope** icon to your browser toolbar.

### Workflow
1. Ensure the backend server (`npm run server`) is running on `http://localhost:5000` (and optionally the frontend on `http://localhost:5173` for full report links).
2. Navigate to any article and click the **VeriScope** toolbar icon → **Scan Current Page** (or highlight any text on a page, right-click, and select **Verify statement with VeriScope Proof Desk**).
3. Review the inline claim breakdown, click **Highlight Claims in Page** to mark supported/contradicted claims and clickbait phrasing on the article, or click **Open Full Proof Report ↗** to view the complete report in the web app.

---

## REST API Reference

| Endpoint | Method | Description |
| :--- | :--- | :--- |
| `/api/health` | `GET` | Returns backend status, version (`3.0.0`), and timestamp |
| `/api/registry` | `GET` | Lists curated publishers, fact-checkers, wire services, and reliability tiers |
| `/api/scan` | `POST` | Runs claim extraction, live evidence retrieval, primary source checks, and verdict scoring for a `url` or `bodyText` (cached by normalized URL unless `forceRefresh: true`) |
| `/api/scans` | `GET` | Returns saved proof reports from `server/data/scans.json` |
| `/api/scans/:id` | `GET` | Fetches a single proof report by ID |
| `/api/scans/:id/bookmark` | `POST` | Toggles saved/bookmarked status for a proof report |
| `/api/scans/:id/diff` | `POST` | Re-scrapes the live URL and reports headline or line-level body changes (stealth edit detection) |
| `/api/feedback` | `POST` | Stores user issue reports (`Incorrect Verdict`, comments) in `server/data/feedback.json` |
| `/api/analytics` | `GET` | Returns proof desk aggregate statistics and topic breakdown |
| `/api/evaluation` | `GET` | Runs and returns the dual-track benchmark evaluation metrics |
| `/api/evaluation/run` | `POST` | Triggers a benchmark evaluation run and returns Track A / Track B metrics |

---

## Testing & Dual-Track Benchmark Evaluation

### Regression & Unit Tests
Run the offline test suite (covers HTML scraper sanitization, paywall separation, English/Gujarati claim extraction, wire syndication deduplication, hoax/false-positive guards, and evaluator integrity):
```bash
npm test
```
To also run live end-to-end checks against a running backend (`http://localhost:5000/api`):
```bash
node server/tests/regressionSuite.mjs --live
```

### Dual-Track Benchmark (`v2.2.0-dual-track`)
`server/evaluationData.js` and `server/evaluator.js` evaluate a **50-claim annotated dataset** across Health, Science, Politics, Finance, Tech & AI, and Regional News (English and Gujarati) using frozen evidence snapshots (`server/data/benchmarkSnapshots.json`) to enforce determinism and provenance isolation:

- **Track A (Validated Subset — 19 / 50 claims with `VALID` review status & verified snapshot provenance):**
  - Accuracy: **57.89%**
  - Macro Precision: **66.67%**
  - Macro Recall: **58.52%**
  - Macro F1: **49.17%**
- **Track B (Provisional Full Set — 50 / 50 claims):**
  - Accuracy: **40.00%**

To refresh frozen benchmark snapshots from live feeds, run:
```bash
node server/scripts/captureBenchmarkSnapshots.mjs
```
