document.addEventListener("DOMContentLoaded", async () => {
  const sessionEl = document.getElementById("session-count");
  const pendingEl = document.getElementById("pending-count");
  const statusEl = document.getElementById("status");
  const apiKeyInput = document.getElementById("api-key");
  const saveBtn = document.getElementById("save-key");
  const flushBtn = document.getElementById("flush-btn");
  const autoBtn = document.getElementById("auto-btn");

  const motosnetBtn = document.getElementById("motosnet-btn");
  const mnProgress = document.getElementById("motosnet-progress");
  const mnFilter = document.getElementById("mn-filter");
  const mnPage = document.getElementById("mn-page");
  const mnListings = document.getElementById("mn-listings");

  const milanunciosBtn = document.getElementById("milanuncios-btn");
  const maProgress = document.getElementById("milanuncios-progress");
  const maQuery = document.getElementById("ma-query");
  const maPage = document.getElementById("ma-page");
  const maListings = document.getElementById("ma-listings");

  const motoocasionBtn = document.getElementById("motoocasion-btn");
  const moProgress = document.getElementById("motoocasion-progress");
  const moPage = document.getElementById("mo-page");
  const moListings = document.getElementById("mo-listings");

  const stored = await chrome.storage.sync.get(["apiKey"]);
  const apiKey = stored.apiKey || "";
  if (apiKey) {
    apiKeyInput.value = apiKey;
    statusEl.textContent = "Conectado";
    statusEl.className = "status status-ok";
  }

  function refreshStats() {
    chrome.runtime.sendMessage({ action: "getStats" }, (resp) => {
      if (!resp) return;
      sessionEl.textContent = resp.sessionCount;
      pendingEl.textContent = resp.pendingCount;

      if (resp.motosnetCrawl?.running) {
        mnProgress.style.display = "block";
        mnFilter.textContent = resp.motosnetCrawl.currentFilter;
        mnPage.textContent = resp.motosnetCrawl.currentPage;
        mnListings.textContent = resp.motosnetCrawl.totalListings;
        motosnetBtn.textContent = "Parar motos.net";
        motosnetBtn.className = "stop";
      } else {
        mnProgress.style.display = "none";
        motosnetBtn.textContent = "Crawl motos.net (enduro + trail)";
        motosnetBtn.className = "motosnet";
      }

      if (resp.milanunciosCrawl?.running) {
        maProgress.style.display = "block";
        maQuery.textContent = resp.milanunciosCrawl.currentQuery;
        maPage.textContent = resp.milanunciosCrawl.currentPage;
        maListings.textContent = resp.milanunciosCrawl.totalListings;
        milanunciosBtn.textContent = "Parar Milanuncios";
        milanunciosBtn.className = "stop";
      } else {
        maProgress.style.display = "none";
        milanunciosBtn.textContent = "Crawl Milanuncios (8 busquedas)";
        milanunciosBtn.className = "milanuncios";
      }

      if (resp.motoocasionCrawl?.running) {
        moProgress.style.display = "block";
        moPage.textContent = resp.motoocasionCrawl.currentPage;
        moListings.textContent = resp.motoocasionCrawl.totalListings;
        motoocasionBtn.textContent = "Parar moto-ocasion";
        motoocasionBtn.className = "stop";
      } else {
        moProgress.style.display = "none";
        motoocasionBtn.textContent = "Crawl moto-ocasion";
        motoocasionBtn.className = "secondary";
      }
    });
  }

  refreshStats();
  setInterval(refreshStats, 2000);

  saveBtn.addEventListener("click", async () => {
    const key = apiKeyInput.value.trim();
    if (key) {
      await chrome.storage.sync.set({ apiKey: key });
      statusEl.textContent = "Clave guardada";
      statusEl.className = "status status-ok";
    }
  });

  flushBtn.addEventListener("click", () => {
    chrome.runtime.sendMessage({ action: "forceFlush" }, (resp) => {
      if (resp?.ok) {
        pendingEl.textContent = "0";
        statusEl.textContent = "Enviado";
        statusEl.className = "status status-ok";
      }
    });
  });

  motosnetBtn.addEventListener("click", () => {
    const isRunning = motosnetBtn.classList.contains("stop");
    chrome.runtime.sendMessage({ action: isRunning ? "stopMotosnet" : "startMotosnet" }, (resp) => {
      if (resp?.ok) {
        statusEl.textContent = isRunning ? "motos.net parado" : "Crawl motos.net en marcha...";
        statusEl.className = isRunning ? "status status-warn" : "status status-ok";
      }
    });
  });

  milanunciosBtn.addEventListener("click", () => {
    const isRunning = milanunciosBtn.classList.contains("stop");
    chrome.runtime.sendMessage({ action: isRunning ? "stopMilanuncios" : "startMilanuncios" }, (resp) => {
      if (resp?.ok) {
        statusEl.textContent = isRunning ? "Milanuncios parado" : "Crawl Milanuncios en marcha...";
        statusEl.className = isRunning ? "status status-warn" : "status status-ok";
      }
    });
  });

  motoocasionBtn.addEventListener("click", () => {
    const isRunning = motoocasionBtn.classList.contains("stop");
    chrome.runtime.sendMessage({ action: isRunning ? "stopMotoocasion" : "startMotoocasion" }, (resp) => {
      if (resp?.ok) {
        statusEl.textContent = isRunning ? "moto-ocasion parado" : "Crawl moto-ocasion en marcha...";
        statusEl.className = isRunning ? "status status-warn" : "status status-ok";
      }
    });
  });

  autoBtn.addEventListener("click", () => {
    chrome.runtime.sendMessage({ action: "startAutoCollect" }, (resp) => {
      if (resp?.ok) {
        statusEl.textContent = "Pestanas abiertas — scrollea para recolectar";
        statusEl.className = "status status-auto";
      }
    });
  });
});
