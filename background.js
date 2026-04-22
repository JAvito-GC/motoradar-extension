/**
 * MotoRadar Collector v0.4 — background service worker.
 * Receives listings from content scripts, batches them, sends to API.
 * Orchestrates motos.net and Milanuncios sequential pagination.
 */

let pendingListings = [];
let sessionCount = 0;
let autoCollecting = false;

const BATCH_INTERVAL_MS = 30000;

// --- motos.net crawl state ---

let motosnetCrawl = null;

const MOTOSNET_FILTERS = [
  { name: "enduro", bodyTypeId: 3 },
  { name: "trail", bodyTypeId: 7 },
];

const MOTOSNET_MAX_PAGES = 400;

function motosnetUrl(bodyTypeId, page) {
  let url = `https://motos.coches.net/search/?BodyTypeId=${bodyTypeId}&fi=SortDate&or=-1&hasPhoto=&onlyPeninsula=false&Section1Id=3000`;
  if (page > 1) url += `&pg=${page}`;
  return url;
}

async function startMotosnetCrawl() {
  if (motosnetCrawl?.running) return;

  motosnetCrawl = {
    tabId: null,
    filters: [...MOTOSNET_FILTERS],
    currentFilter: 0,
    currentPage: 1,
    totalListings: 0,
    emptyPages: 0,
    running: true,
    startTime: Date.now(),
  };

  console.log("[MotoRadar] Starting motos.net crawl");
  updateBadge("MN");

  const filter = motosnetCrawl.filters[0];
  const tab = await chrome.tabs.create({ url: motosnetUrl(filter.bodyTypeId, 1), active: false });
  motosnetCrawl.tabId = tab.id;
}

function stopMotosnetCrawl() {
  if (!motosnetCrawl) return;
  motosnetCrawl.running = false;
  if (motosnetCrawl.tabId) chrome.tabs.remove(motosnetCrawl.tabId).catch(() => {});
  const elapsed = Math.round((Date.now() - motosnetCrawl.startTime) / 1000);
  console.log(`[MotoRadar] motos.net crawl stopped — ${motosnetCrawl.totalListings} listings in ${elapsed}s`);
  chrome.storage.local.set({ lastMotosnetRun: { timestamp: new Date().toISOString(), totalListings: motosnetCrawl.totalListings, elapsed } });
  motosnetCrawl = null;
  updateBadge(String(sessionCount));
}

async function onMotosnetPageDone(count) {
  if (!motosnetCrawl?.running) return;
  motosnetCrawl.totalListings += count;
  motosnetCrawl.emptyPages = count === 0 ? motosnetCrawl.emptyPages + 1 : 0;
  updateBadge(String(motosnetCrawl.totalListings));

  if (motosnetCrawl.emptyPages >= 2 || motosnetCrawl.currentPage >= MOTOSNET_MAX_PAGES) {
    motosnetCrawl.currentFilter++;
    if (motosnetCrawl.currentFilter >= motosnetCrawl.filters.length) {
      stopMotosnetCrawl();
      return;
    }
    motosnetCrawl.currentPage = 1;
    motosnetCrawl.emptyPages = 0;
  } else {
    motosnetCrawl.currentPage++;
  }

  const filter = motosnetCrawl.filters[motosnetCrawl.currentFilter];
  console.log(`[MotoRadar] motos.net → ${filter.name} page ${motosnetCrawl.currentPage}`);
  await delay(3000);

  try {
    await chrome.tabs.update(motosnetCrawl.tabId, { url: motosnetUrl(filter.bodyTypeId, motosnetCrawl.currentPage) });
  } catch (e) {
    console.error("[MotoRadar] Tab navigation failed", e);
    stopMotosnetCrawl();
  }
}

// --- Milanuncios crawl state ---

let milanunciosCrawl = null;

const MILANUNCIOS_QUERIES = [
  "enduro", "trail", "adventure",
  "supermotard", "KTM enduro", "Husqvarna enduro",
  "GasGas enduro", "Beta trail", "BMW GS",
];

const MILANUNCIOS_MAX_PAGES = 50;

function milanunciosUrl(query, page) {
  let url = `https://www.milanuncios.com/motos-de-cross/?s=${encodeURIComponent(query)}&orden=relevance`;
  if (page > 1) url += `&pagina=${page}`;
  return url;
}

async function startMilanunciosCrawl() {
  if (milanunciosCrawl?.running) return;

  milanunciosCrawl = {
    tabId: null,
    queries: [...MILANUNCIOS_QUERIES],
    currentQuery: 0,
    currentPage: 1,
    totalListings: 0,
    emptyPages: 0,
    running: true,
    startTime: Date.now(),
  };

  console.log("[MotoRadar] Starting Milanuncios crawl");
  updateBadge("MA");

  const url = milanunciosUrl(milanunciosCrawl.queries[0], 1);
  const tab = await chrome.tabs.create({ url, active: true });
  milanunciosCrawl.tabId = tab.id;
}

function stopMilanunciosCrawl() {
  if (!milanunciosCrawl) return;
  milanunciosCrawl.running = false;
  if (milanunciosCrawl.tabId) chrome.tabs.remove(milanunciosCrawl.tabId).catch(() => {});
  const elapsed = Math.round((Date.now() - milanunciosCrawl.startTime) / 1000);
  console.log(`[MotoRadar] Milanuncios crawl stopped — ${milanunciosCrawl.totalListings} listings in ${elapsed}s`);
  chrome.storage.local.set({ lastMilanunciosRun: { timestamp: new Date().toISOString(), totalListings: milanunciosCrawl.totalListings, elapsed } });
  milanunciosCrawl = null;
  updateBadge(String(sessionCount));
}

async function onMilanunciosPageDone(count) {
  if (!milanunciosCrawl?.running) return;
  milanunciosCrawl.totalListings += count;
  milanunciosCrawl.emptyPages = count === 0 ? milanunciosCrawl.emptyPages + 1 : 0;
  updateBadge(String(milanunciosCrawl.totalListings));

  if (milanunciosCrawl.emptyPages >= 2 || milanunciosCrawl.currentPage >= MILANUNCIOS_MAX_PAGES) {
    milanunciosCrawl.currentQuery++;
    if (milanunciosCrawl.currentQuery >= milanunciosCrawl.queries.length) {
      stopMilanunciosCrawl();
      return;
    }
    milanunciosCrawl.currentPage = 1;
    milanunciosCrawl.emptyPages = 0;
  } else {
    milanunciosCrawl.currentPage++;
  }

  const query = milanunciosCrawl.queries[milanunciosCrawl.currentQuery];
  console.log(`[MotoRadar] Milanuncios → "${query}" page ${milanunciosCrawl.currentPage}`);
  await delay(2000);

  try {
    await chrome.tabs.update(milanunciosCrawl.tabId, { url: milanunciosUrl(query, milanunciosCrawl.currentPage) });
  } catch (e) {
    console.error("[MotoRadar] Tab navigation failed", e);
    stopMilanunciosCrawl();
  }
}

// --- Moto-ocasion crawl state ---

let motoocasionCrawl = null;

const MOTOOCASION_MAX_PAGES = 30;

function motoocasionUrl(page) {
  if (page <= 1) {
    return "https://www.moto-ocasion.com/motos-de-ocasion/?product_cat%5B%5D=trail&product_cat%5B%5D=enduro";
  }
  return `https://www.moto-ocasion.com/motos-de-ocasion/page/${page}/?product_cat%5B%5D=trail&product_cat%5B%5D=enduro`;
}

async function startMotoocasionCrawl() {
  if (motoocasionCrawl?.running) return;

  motoocasionCrawl = {
    tabId: null,
    currentPage: 1,
    totalListings: 0,
    emptyPages: 0,
    running: true,
    startTime: Date.now(),
  };

  console.log("[MotoRadar] Starting moto-ocasion crawl");
  updateBadge("MO");

  const tab = await chrome.tabs.create({ url: motoocasionUrl(1), active: false });
  motoocasionCrawl.tabId = tab.id;
}

function stopMotoocasionCrawl() {
  if (!motoocasionCrawl) return;
  motoocasionCrawl.running = false;
  if (motoocasionCrawl.tabId) chrome.tabs.remove(motoocasionCrawl.tabId).catch(() => {});
  const elapsed = Math.round((Date.now() - motoocasionCrawl.startTime) / 1000);
  console.log(`[MotoRadar] moto-ocasion crawl stopped — ${motoocasionCrawl.totalListings} listings in ${elapsed}s`);
  chrome.storage.local.set({ lastMotoocasionRun: { timestamp: new Date().toISOString(), totalListings: motoocasionCrawl.totalListings, elapsed } });
  motoocasionCrawl = null;
  updateBadge(String(sessionCount));
}

async function onMotoocasionPageDone(count) {
  if (!motoocasionCrawl?.running) return;
  motoocasionCrawl.totalListings += count;
  motoocasionCrawl.emptyPages = count === 0 ? motoocasionCrawl.emptyPages + 1 : 0;
  updateBadge(String(motoocasionCrawl.totalListings));

  if (motoocasionCrawl.emptyPages >= 3 || motoocasionCrawl.currentPage >= MOTOOCASION_MAX_PAGES) {
    stopMotoocasionCrawl();
    return;
  }

  motoocasionCrawl.currentPage++;
  console.log(`[MotoRadar] moto-ocasion → page ${motoocasionCrawl.currentPage}`);
  await delay(5000);

  try {
    await chrome.tabs.update(motoocasionCrawl.tabId, { url: motoocasionUrl(motoocasionCrawl.currentPage) });
  } catch (e) {
    console.error("[MotoRadar] Tab navigation failed", e);
    stopMotoocasionCrawl();
  }
}

// --- Handle tabs being closed manually ---

chrome.tabs.onRemoved.addListener((tabId) => {
  if (motosnetCrawl?.tabId === tabId) {
    motosnetCrawl.running = false;
    motosnetCrawl = null;
    updateBadge(String(sessionCount));
  }
  if (milanunciosCrawl?.tabId === tabId) {
    milanunciosCrawl.running = false;
    milanunciosCrawl = null;
    updateBadge(String(sessionCount));
  }
  if (motoocasionCrawl?.tabId === tabId) {
    motoocasionCrawl.running = false;
    motoocasionCrawl = null;
    updateBadge(String(sessionCount));
  }
});

// --- Generic collect (Wallapop only) ---

const COLLECT_URLS = [
  "https://es.wallapop.com/app/search?category_ids=14000&keywords=enduro",
  "https://es.wallapop.com/app/search?category_ids=14000&keywords=trail+moto",
];

async function startAutoCollect() {
  if (autoCollecting) return;
  autoCollecting = true;
  updateBadge("...");

  const opened = [];
  for (const url of COLLECT_URLS) {
    try {
      const tab = await chrome.tabs.create({ url, active: false });
      opened.push(tab.id);
      await delay(500);
    } catch (e) {
      console.error(`[MotoRadar] Could not open ${url}:`, e);
    }
  }

  updateBadge(`${opened.length}`);
  autoCollecting = false;

  await chrome.storage.local.set({
    lastRun: {
      timestamp: new Date().toISOString(),
      sitesCompleted: opened.length,
      totalSites: COLLECT_URLS.length,
      mode: "manual-tabs",
    },
  });
  updateBadge(String(sessionCount));
}

// --- Initialization ---

async function initialize() {
  const local = await chrome.storage.local.get(["pendingBatch"]);
  pendingListings = local.pendingBatch || [];
  try {
    const session = await chrome.storage.session.get(["sessionCount"]);
    sessionCount = session.sessionCount || 0;
  } catch {
    sessionCount = 0;
  }
  await retryLocalQueue();
  updateBadge(String(sessionCount));
}

initialize();

// --- Storage helpers ---

async function persistPending() {
  await chrome.storage.local.set({ pendingBatch: pendingListings });
}

async function persistSessionCount() {
  try {
    await chrome.storage.session.set({ sessionCount });
  } catch {
    await chrome.storage.local.set({ sessionCount });
  }
}

// --- Flush & retry ---

async function flushListings() {
  if (pendingListings.length === 0) return;
  const batch = [...pendingListings];
  pendingListings = [];
  await persistPending();

  try {
    const stored = await chrome.storage.sync.get(["apiKey"]);
    const apiKey = stored.apiKey || "";
    if (!apiKey) {
      await storeLocally(batch);
      return;
    }
    const resp = await fetch("https://your-api.example.com/api/ingest", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-API-Key": apiKey },
      body: JSON.stringify({ listings: batch }),
    });
    if (resp.ok) {
      const data = await resp.json();
      console.log(`[MotoRadar] Sent ${batch.length} listings:`, data);
    } else {
      console.error(`[MotoRadar] API error ${resp.status}`);
      await storeLocally(batch);
    }
  } catch (e) {
    console.error("[MotoRadar] Network error:", e);
    await storeLocally(batch);
  }
}

async function storeLocally(listings) {
  const { localQueue = [] } = await chrome.storage.local.get(["localQueue"]);
  localQueue.push(...listings);
  await chrome.storage.local.set({ localQueue: localQueue.slice(-5000) });
}

async function retryLocalQueue() {
  const { localQueue = [] } = await chrome.storage.local.get(["localQueue"]);
  if (localQueue.length === 0) return;
  pendingListings.push(...localQueue);
  await chrome.storage.local.set({ localQueue: [] });
  await persistPending();
  await flushListings();
}

// --- Utils ---

function delay(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function updateBadge(text) {
  const crawling = motosnetCrawl?.running || milanunciosCrawl?.running || motoocasionCrawl?.running;
  chrome.action.setBadgeText({ text });
  chrome.action.setBadgeBackgroundColor({ color: crawling ? "#22c55e" : "#f59e0b" });
}

// --- Message Handling ---

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === "ingest") {
    pendingListings.push(...message.listings);
    sessionCount += message.listings.length;
    const crawlCount = motosnetCrawl?.running ? motosnetCrawl.totalListings
      : milanunciosCrawl?.running ? milanunciosCrawl.totalListings : null;
    updateBadge(String(crawlCount ?? sessionCount));
    persistPending();
    persistSessionCount();
  }

  if (message.action === "motosnetPageDone") onMotosnetPageDone(message.count || 0);
  if (message.action === "milanunciosPageDone") onMilanunciosPageDone(message.count || 0);
  if (message.action === "motoocasionPageDone") onMotoocasionPageDone(message.count || 0);

  if (message.action === "getStats") {
    Promise.all([
      chrome.storage.local.get("lastRun"),
      chrome.storage.local.get("lastMotosnetRun"),
      chrome.storage.local.get("lastMilanunciosRun"),
      chrome.storage.local.get("lastMotoocasionRun"),
    ]).then(([{ lastRun }, { lastMotosnetRun }, { lastMilanunciosRun }, { lastMotoocasionRun }]) => {
      sendResponse({
        sessionCount,
        pendingCount: pendingListings.length,
        autoCollecting,
        motosnetCrawl: motosnetCrawl ? {
          running: motosnetCrawl.running,
          currentFilter: motosnetCrawl.filters[motosnetCrawl.currentFilter]?.name || "",
          currentPage: motosnetCrawl.currentPage,
          totalListings: motosnetCrawl.totalListings,
        } : null,
        milanunciosCrawl: milanunciosCrawl ? {
          running: milanunciosCrawl.running,
          currentQuery: milanunciosCrawl.queries[milanunciosCrawl.currentQuery] || "",
          currentPage: milanunciosCrawl.currentPage,
          totalListings: milanunciosCrawl.totalListings,
        } : null,
        motoocasionCrawl: motoocasionCrawl ? {
          running: motoocasionCrawl.running,
          currentPage: motoocasionCrawl.currentPage,
          totalListings: motoocasionCrawl.totalListings,
        } : null,
        lastRun: lastRun || null,
        lastMotosnetRun: lastMotosnetRun || null,
        lastMilanunciosRun: lastMilanunciosRun || null,
        lastMotoocasionRun: lastMotoocasionRun || null,
      });
    });
    return true;
  }

  if (message.action === "forceFlush") {
    flushListings().then(() => sendResponse({ ok: true }));
    return true;
  }

  if (message.action === "startAutoCollect") {
    startAutoCollect().then(() => sendResponse({ ok: true }));
    return true;
  }

  if (message.action === "startMotosnet") {
    startMotosnetCrawl().then(() => sendResponse({ ok: true }));
    return true;
  }

  if (message.action === "stopMotosnet") {
    stopMotosnetCrawl();
    sendResponse({ ok: true });
    return true;
  }

  if (message.action === "startMilanuncios") {
    startMilanunciosCrawl().then(() => sendResponse({ ok: true }));
    return true;
  }

  if (message.action === "stopMilanuncios") {
    stopMilanunciosCrawl();
    sendResponse({ ok: true });
    return true;
  }

  if (message.action === "startMotoocasion") {
    startMotoocasionCrawl().then(() => sendResponse({ ok: true }));
    return true;
  }

  if (message.action === "stopMotoocasion") {
    stopMotoocasionCrawl();
    sendResponse({ ok: true });
    return true;
  }
});

// --- Alarms (queue retry only) ---

chrome.alarms.create("retryQueue", { periodInMinutes: 5 });
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === "retryQueue") retryLocalQueue();
});

// --- Periodic batch flush ---

setInterval(flushListings, BATCH_INTERVAL_MS);

// --- Cleanup on suspend ---

chrome.runtime.onSuspend?.addListener(async () => {
  await persistPending();
  await flushListings();
});
