# VeriScope — Browser Extension (Manifest V3)

VeriScope is a Manifest V3 browser extension (`v2.5.0`) that enables one-click fact-checking and claim verification on any active webpage without manually copying or pasting URLs.

---

## Capabilities
1. **One-Click Active Tab Scanning (`popup.js`):** Extracts article headline, author byline, publication timestamp, domain, and body text directly from the active DOM and submits it to `http://localhost:5000/api/scan`.
2. **Context Menu Claim Check (`background.js`):** Right-click any selected text on a webpage and choose **Verify statement with VeriScope Proof Desk** to open `http://localhost:5173/check?text=...`.
3. **In-Page Highlighting (`content.js`):** Highlights supported, contradicted, and mixed claims along with clickbait/sensational phrases directly on the active article, complete with a floating clear-highlights toolbar.
4. **Full Proof Desk Link:** Opens the full evidence scorecard at `http://localhost:5173/result/:id`.

---

## Tools & Permissions (`manifest.json`)
- **Manifest Version:** `3`
- **Permissions:** `activeTab`, `scripting`, `storage`, `contextMenus`
- **Host Permissions:** `http://localhost:5000/*`, `http://localhost:5173/*`, `<all_urls>`
- **Architecture:** Vanilla HTML/CSS/JavaScript (`popup.html`, `popup.js`, `popup.css`, `background.js` service worker, `content.js` content script)

---

## How to Install in Chrome / Edge / Brave

1. Open your browser and navigate to:
   - **Chrome:** `chrome://extensions`
   - **Edge:** `edge://extensions`
   - **Brave:** `brave://extensions`
2. Enable **Developer mode** (toggle switch in the top-right corner).
3. Click **Load unpacked**.
4. Select the `extension/` folder inside your cloned `Fake-News` repository directory.
5. Pin the **VeriScope** icon to your browser toolbar for quick access.

---

## Usage Workflow
1. Ensure the VeriScope backend is running on `http://localhost:5000` (`npm run server`) and optionally start the web UI (`npm run dev`).
2. Open any news article or website in your browser.
3. Click the **VeriScope** extension icon.
4. Click **Scan Current Page**.
5. Inspect the claim verdicts, click **Highlight Claims in Page** to view inline highlights, or click **Open Full Proof Report ↗** to inspect citations, domain transparency, and source independence.
