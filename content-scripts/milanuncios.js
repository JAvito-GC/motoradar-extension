/**
 * MotoRadar Collector — Milanuncios adapter.
 * Extracts listing data, then signals background to navigate to next page.
 */

(function () {
  const PROCESSED = new Set();

  function extractListings() {
    const listings = [];

    const cards = document.querySelectorAll(
      '[class*="AdCard"], [class*="ad-card"], article[class*="Ad"], .ma-AdCard'
    );

    console.log(`[MotoRadar] Milanuncios: scanning ${cards.length} cards`);

    cards.forEach((card) => {
      try {
        const link = card.querySelector('a[href*="/motos"], a[href*="/anuncio"]');
        const url = link ? new URL(link.href, window.location.origin).href : "";
        const sourceId = url.match(/[-/](\d{8,})/)?.[1] || url.match(/\/(\d+)\.htm/)?.[1] || "";

        if (!sourceId || PROCESSED.has(sourceId)) return;

        const title =
          card.querySelector('[class*="title"], [class*="Title"], h2, h3, .ma-AdCard-title')
            ?.textContent?.trim() || "";

        const priceEl = card.querySelector(
          '[class*="price"], [class*="Price"], .ma-AdCard-price'
        );
        const priceText = priceEl?.textContent?.trim() || "";
        const price = parseFloat(priceText.replace(/[^\d,]/g, "").replace(",", "."));

        if (!title || !price || price <= 0) return;

        const description =
          card.querySelector('[class*="description"], [class*="Description"], .ma-AdCard-description')
            ?.textContent?.trim() || "";

        const combined = title + " " + description;
        if (!isEnduroListing(combined)) return;

        const img = card.querySelector("img");
        const imageUrl = img?.src || img?.dataset?.src || "";

        const locationEl = card.querySelector(
          '[class*="location"], [class*="Location"], .ma-AdCard-location'
        );
        const location = locationEl?.textContent?.trim() || "";

        listings.push({
          source: "milanuncios",
          source_id: sourceId,
          url: url,
          title: title,
          description: description,
          price: price,
          brand: extractBrand(combined),
          model: null,
          year: extractYear(combined),
          cc: extractCC(combined),
          km: null,
          location: location,
          province: null,
          image_urls: imageUrl ? [imageUrl] : [],
          seller_name: null,
          is_professional: false,
        });

        PROCESSED.add(sourceId);
      } catch (e) {
        // Skip individual card errors
      }
    });

    if (listings.length > 0) {
      console.log(`[MotoRadar] Milanuncios: found ${listings.length} enduro listings`);
      sendListings(listings);
    }
    return listings.length;
  }

  // On page load: scroll down, extract, signal background
  setTimeout(async () => {
    window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" });
    await new Promise(r => setTimeout(r, 2000));

    const count = extractListings();

    chrome.runtime.sendMessage({
      action: "milanunciosPageDone",
      count: count,
    });
  }, 3000);

  const observer = new MutationObserver(debounce(extractListings));
  observer.observe(document.body, { childList: true, subtree: true });

  setupAutoCollect(extractListings);
})();
