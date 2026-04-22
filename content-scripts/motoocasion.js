/**
 * MotoRadar Collector — moto-ocasion.com adapter.
 * Extracts listing data from moto-ocasion.com search pages.
 * Pagination orchestrated by background script.
 */

(function () {
  const PROCESSED = new Set();

  function extractListings() {
    const listings = [];

    const cards = document.querySelectorAll("div.moto-card[data-href]");

    console.log(`[MotoRadar] moto-ocasion: scanning ${cards.length} cards`);

    cards.forEach((card) => {
      try {
        const url = card.dataset.href || "";
        const sourceId = url.match(/\/([^/]+)\/?$/)?.[1] || "";

        if (!sourceId || PROCESSED.has(sourceId)) return;

        const title = card.querySelector("h4.moto-title")?.textContent?.trim() || "";

        const priceEl = card.querySelector("p.moto-price");
        const priceText = priceEl?.textContent?.trim() || "";
        const priceClean = priceText.replace(/[^\d]/g, "");
        const price = parseInt(priceClean, 10);

        if (!title || !price || price <= 0) return;

        const yearEl = card.querySelector("p.badge-ano");
        const yearText = yearEl?.textContent?.trim() || "";
        const year = parseInt(yearText, 10) || null;

        const kmEl = card.querySelector("p.badge-kilometros");
        const kmText = kmEl?.textContent?.trim() || "";
        const km = parseInt(kmText.replace(/[^\d]/g, ""), 10) || null;

        const img = card.querySelector(".moto-image-wrapper img");
        const imageUrl = img?.src || img?.dataset?.src || "";

        const combined = title + " " + (card.textContent || "");

        const category = url.match(/motos-de-ocasion\/([^/]+)\//)?.[1] || "";

        listings.push({
          source: "moto_ocasion",
          source_id: sourceId,
          url: url,
          title: title,
          description: "",
          price: price,
          brand: extractBrand(combined),
          model: null,
          year: year,
          cc: extractCC(combined),
          km: km,
          location: "",
          province: "",
          image_urls: imageUrl ? [imageUrl] : [],
          seller_name: null,
          is_professional: true,
        });

        PROCESSED.add(sourceId);
      } catch (e) {
        // Skip individual card errors
      }
    });

    if (listings.length > 0) {
      console.log(`[MotoRadar] moto-ocasion: found ${listings.length} listings`);
      sendListings(listings);
    }
    return listings.length;
  }

  setTimeout(async () => {
    window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" });
    await new Promise(r => setTimeout(r, 4000));

    const count = extractListings();

    chrome.runtime.sendMessage({
      action: "motoocasionPageDone",
      count: count,
    });
  }, 5000);

  const observer = new MutationObserver(debounce(extractListings));
  observer.observe(document.body, { childList: true, subtree: true });

  setupAutoCollect(extractListings);
})();
