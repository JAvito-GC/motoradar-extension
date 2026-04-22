/**
 * MotoRadar Collector — shared utilities for all site adapters.
 */

const MOTORADAR_API = "https://your-api.example.com/api/ingest";

let _extractedCount = 0;

const ENDURO_ONLY_BRANDS = [
  "ktm", "husqvarna", "gasgas", "sherco", "beta", "tm", "fantic",
  "rieju", "husaberg", "ajp", "vertigo", "ossa", "montesa", "swm",
  "jotagas", "scorpa",
];

const MIXED_BRANDS = [
  "yamaha", "honda", "kawasaki", "suzuki", "bmw", "ducati", "triumph",
  "aprilia", "cfmoto", "royal enfield", "benelli", "voge", "kove",
];

const ENDURO_BRANDS = [...ENDURO_ONLY_BRANDS, ...MIXED_BRANDS];

const ENDURO_KEYWORDS = [
  "enduro", "trail", "adventure", "supermotard", "supermoto",
  "exc", "excf", "exc-f",
  "beta rr", "bmw gs",
  "wr", "crf", "klx", "drz", "dr-z", "txc", "sef", "se-f",
  "smr", "smc",
  "norden", "tenere", "ténéré", "africa twin", "transalp",
  "versys", "v-strom", "vstrom", "tiger", "multistrada",
  "tuareg", "caponord", "himalayan", "trk",
  "rally", "desert",
];

const REJECT_KEYWORDS = [
  "naked", "sportiva", "sport touring", "touring", "custom", "cruiser",
  "chopper", "scooter", "ciclomotor", "quad", "sidecar", "trike",
  "cbr", "gsx-r", "gsxr", "zx-", "yzf-r", "r1 ", "r6 ", "r3 ",
  "ninja ", "hayabusa", "panigale", "streetfighter", "diavel",
  "monster ", "speed triple", "street triple", "mt-", "z900", "z650",
  "z400", "duke 125 ", "rc 125", "rc 390", "rs 660",
  "goldwing", "gold wing", "electra glide", "road king", "harley",
  "burgman", "tmax", "x-max", "forza",
];

const _SHORT_KW_RE = /(?<![a-zA-Z])(?:fe|te|ec)(?![a-zA-Z])/i;
const _CONTEXT_RE = /(?:bmw\b.*\bgs\b|beta\b.*\brr\b)/i;

/**
 * Check if a listing text is enduro/trail related.
 */
function isEnduroListing(text) {
  const lower = text.toLowerCase();
  if (REJECT_KEYWORDS.some(rk => lower.includes(rk))) return false;
  if (ENDURO_KEYWORDS.some(kw => lower.includes(kw))) return true;
  if (_SHORT_KW_RE.test(lower)) return true;
  if (_CONTEXT_RE.test(lower)) return true;
  const brand = extractBrand(text);
  if (brand && ENDURO_ONLY_BRANDS.some(b => brand.toLowerCase() === b)) return true;
  return false;
}

/**
 * Extract brand from text.
 */
const BRAND_DISPLAY = {
  "gasgas": "GasGas", "bmw": "BMW", "ktm": "KTM", "tm": "TM",
  "ajp": "AJP", "swm": "SWM", "cfmoto": "CFMoto",
  "royal enfield": "Royal Enfield",
};

function extractBrand(text) {
  const lower = text.toLowerCase();
  for (const brand of ENDURO_BRANDS) {
    if (lower.includes(brand)) {
      return BRAND_DISPLAY[brand] || brand.charAt(0).toUpperCase() + brand.slice(1);
    }
  }
  return null;
}

/**
 * Extract year (2000-2029) from text.
 */
function extractYear(text) {
  const match = text.match(/\b(20[0-2]\d)\b/);
  return match ? parseInt(match[1]) : null;
}

/**
 * Extract CC from text.
 */
function extractCC(text) {
  const patterns = [
    /(\d{2,4})\s*cc\b/i,
    /(\d{3,4})\s*(?:exc|fe|ec|wr|crf|se|rr|te)\b/i,
  ];
  for (const p of patterns) {
    const m = text.match(p);
    if (m) {
      const val = parseInt(m[1]);
      if (val >= 50 && val <= 1300) return val;
    }
  }
  return null;
}

/**
 * Send collected listings to the background script for API submission.
 */
function sendListings(listings) {
  if (listings.length === 0) return 0;

  _extractedCount += listings.length;

  chrome.runtime.sendMessage({
    action: "ingest",
    listings: listings,
    source: window.location.hostname,
  });

  return listings.length;
}

/**
 * Get stored API key from extension settings.
 */
async function getApiKey() {
  return new Promise((resolve) => {
    chrome.storage.sync.get(["apiKey"], (result) => {
      resolve(result.apiKey || "");
    });
  });
}

/**
 * Extract kilometers from text.
 */
function extractKm(text) {
  const m = text.match(/([\d.,]+)\s*km\b/i);
  if (m) {
    const val = parseInt(m[1].replace(/[.,]/g, ""));
    if (val > 0 && val < 500000) return val;
  }
  return null;
}

/**
 * Debounce helper — waits for page to stop changing before extracting.
 */
function debounce(fn, delay = 2000) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

/**
 * Try to click "load more" / "cargar mas" buttons on the page.
 */
function clickLoadMoreButton() {
  const selectors = [
    'button[class*="load-more"]', 'button[class*="LoadMore"]',
    'a[class*="load-more"]', '[data-testid*="load-more"]',
  ];
  for (const sel of selectors) {
    const btn = document.querySelector(sel);
    if (btn && btn.offsetParent !== null) { btn.click(); return true; }
  }

  const texts = ["cargar más", "ver más", "load more", "show more", "mostrar más"];
  const clickables = document.querySelectorAll('button, a[role="button"], [role="button"]');
  for (const el of clickables) {
    const t = el.textContent?.trim()?.toLowerCase() || "";
    if (texts.some(kw => t.includes(kw)) && t.length < 60 && el.offsetParent !== null) {
      el.click();
      return true;
    }
  }
  return false;
}

/**
 * Auto-scroll the page to trigger infinite scroll / lazy loading.
 * Also clicks "load more" buttons after each scroll.
 */
async function autoScrollPage(maxScrolls = 15, scrollDelay = 2000) {
  let lastHeight = document.body.scrollHeight;
  let noChangeCount = 0;

  for (let i = 0; i < maxScrolls; i++) {
    window.scrollTo(0, document.body.scrollHeight);
    clickLoadMoreButton();
    await new Promise((r) => setTimeout(r, scrollDelay));

    const newHeight = document.body.scrollHeight;
    if (newHeight === lastHeight) {
      noChangeCount++;
      if (noChangeCount >= 2) break;
    } else {
      noChangeCount = 0;
    }
    lastHeight = newHeight;
  }
}

/**
 * Set up auto-collect listener. Call from each content script with its extractFn.
 */
function setupAutoCollect(extractFn) {
  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg.action === "autoCollect") {
      (async () => {
        _extractedCount = 0;
        await autoScrollPage();
        extractFn();
        chrome.runtime.sendMessage({
          action: "pageComplete",
          count: _extractedCount,
        });
      })();
      sendResponse({ ok: true });
      return true;
    }
  });
}
