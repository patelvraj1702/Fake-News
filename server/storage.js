import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.join(__dirname, 'data');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const SCANS_FILE = path.join(DATA_DIR, 'scans.json');
const SOURCES_FILE = path.join(DATA_DIR, 'sources.json');
const FEEDBACK_FILE = path.join(DATA_DIR, 'feedback.json');

function readJSON(file, fallback = []) {
  try {
    if (!fs.existsSync(file)) {
      fs.writeFileSync(file, JSON.stringify(fallback, null, 2), 'utf-8');
      return fallback;
    }
    const data = fs.readFileSync(file, 'utf-8');
    return JSON.parse(data);
  } catch (err) {
    console.error(`Error reading ${file}:`, err);
    return fallback;
  }
}

function writeJSON(file, data) {
  try {
    fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf-8');
  } catch (err) {
    console.error(`Error writing ${file}:`, err);
  }
}

export function normalizeUrlForCache(rawUrl = '') {
  try {
    const u = new URL(rawUrl.trim());
    u.hash = '';
    const toDelete = [];
    for (const key of u.searchParams.keys()) {
      if (/^(utm_|fbclid|gclid|ref|source)/i.test(key)) toDelete.push(key);
    }
    toDelete.forEach(k => u.searchParams.delete(k));
    u.hostname = u.hostname.toLowerCase();
    return u.toString().replace(/\/$/, '');
  } catch {
    return String(rawUrl || '').trim();
  }
}

export const db = {
  getScans() {
    return readJSON(SCANS_FILE, []);
  },

  getScanById(id) {
    const scans = this.getScans();
    return scans.find(s => s.id === id) || null;
  },

  getCachedScanByUrl(rawUrl, maxAgeMs = 24 * 60 * 60 * 1000) {
    if (!rawUrl) return null;
    const target = normalizeUrlForCache(rawUrl);
    const scans = this.getScans();
    const match = scans.find(s => s.url && normalizeUrlForCache(s.url) === target);
    if (!match) return null;

    // Require v17 report schema (clean winner/table extraction + event/place token separation)
    if ((match.reportVersion || 0) < 17) return null;

    const ageMs = Date.now() - Date.parse(match.updatedAt || match.scannedAt || 0);
    if (Number.isNaN(ageMs) || ageMs > maxAgeMs) return null;
    return match;
  },

  saveScan(scanData) {
    const scans = this.getScans();
    const normUrl = scanData.url ? normalizeUrlForCache(scanData.url) : null;
    const existingIndex = scans.findIndex(
      s => s.id === scanData.id || (normUrl && s.url && normalizeUrlForCache(s.url) === normUrl)
    );

    if (existingIndex >= 0) {
      const previous = scans[existingIndex];
      scanData.previousVersion = {
        scannedAt: previous.scannedAt,
        headline: previous.headline,
        bodyText: previous.bodyText,
        credibilityScore: previous.credibilityScore,
        claims: previous.claims
      };
      scans[existingIndex] = { ...previous, ...scanData, updatedAt: new Date().toISOString() };
      writeJSON(SCANS_FILE, scans);
      return scans[existingIndex];
    }

    scans.unshift(scanData);
    writeJSON(SCANS_FILE, scans);
    return scanData;
  },

  toggleBookmark(id) {
    const scans = this.getScans();
    const scan = scans.find(s => s.id === id);
    if (scan) {
      scan.isSaved = !scan.isSaved;
      writeJSON(SCANS_FILE, scans);
      return { id, isSaved: scan.isSaved };
    }
    return null;
  },

  saveFeedback(entry) {
    const items = readJSON(FEEDBACK_FILE, []);
    const record = {
      id: `fb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      ...entry,
      createdAt: new Date().toISOString()
    };
    items.unshift(record);
    writeJSON(FEEDBACK_FILE, items);
    return record;
  },

  getFeedback() {
    return readJSON(FEEDBACK_FILE, []);
  },

  getSources() {
    return readJSON(SOURCES_FILE, []);
  },

  saveSources(sources) {
    writeJSON(SOURCES_FILE, sources);
  }
};
