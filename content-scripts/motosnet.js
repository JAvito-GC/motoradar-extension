/**
 * MotoRadar Collector — motos.net (motos.coches.net) adapter.
 * Extracts listing data from search and listing pages.
 * Pagination orchestrated by background script via URL navigation.
 */

(function () {
  const PROCESSED = new Set();

  function extractListings() {
    const listings = [];

    const cards = document.querySelectorAll(
      '[data-ad-id], [class*="CardAd"], .mt-CardAd, ' +
      '[class*="sui-MoleculeCard"], [class*="result-item"], [class*="ListItem"], ' +
      'article, div[class*="card"][class*="ad"], [class*="listing-card"]'
    );

    console.log(`[MotoRadar] motos.net: scanning ${cards.length} cards`);

    cards.forEach((card) => {
      try {
        const link = card.querySelector('a[href*="/ocasion/"]')
          || card.querySelector('a[href*="/segunda-mano/"]')
          || card.querySelector('a[href*="coches.net"]')
          || card.querySelector('a[href]');
        const url = link ? new URL(link.href, window.location.origin).href : "";

        const sourceId = url.match(/-(\d{6,})\.htm/)?.[1]
          || url.match(/\/(\d{6,})/)?.[1]
          || url.match(/[?&]id=(\d+)/)?.[1]
          || card.getAttribute("data-ad-id")
          || "";

        if (!sourceId || PROCESSED.has(sourceId)) return;

        const title = card.querySelector('h2, h3, [class*="title"], [class*="Title"], [data-testid*="title"]')
          ?.textContent?.trim() || "";

        const priceEl = card.querySelector('[class*="price"], [class*="Price"]');
        const priceText = priceEl?.textContent?.trim() || "";
        const priceClean = priceText.replace(/[^\d.,]/g, "").replace(/\.(?=\d{3})/g, "").replace(",", ".");
        const price = parseFloat(priceClean);

        if (!title || !price || price <= 0) return;

        const combined = title + " " + (card.textContent || "");
        const isFilteredSearch = /[?&](BodyTypeId|ArrBodyType)=/i.test(window.location.search);
        if (!isFilteredSearch && !isEnduroListing(combined)) return;

        const img = card.querySelector("img");
        const imageUrl = img?.src || img?.dataset?.src || "";

        const locationEl = card.querySelector('[class*="location"], [class*="Location"], [class*="city"]');
        const location = locationEl?.textContent?.trim() || "";

        listings.push({
          source: "motos_net",
          source_id: sourceId,
          url: url,
          title: title,
          description: "",
          price: price,
          brand: extractBrand(combined),
          model: null,
          year: extractYear(combined),
          cc: extractCC(combined),
          km: extractKm(combined),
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
      console.log(`[MotoRadar] motos.net: found ${listings.length} listings`);
      sendListings(listings);
    }
    return listings.length;
  }

  if (window.location.pathname.includes("/search")) {
    setTimeout(async () => {
      window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" });
      await new Promise(r => setTimeout(r, 3000));

      const count = extractListings();

      chrome.runtime.sendMessage({
        action: "motosnetPageDone",
        count: count,
      });
    }, 5000);
  } else {
    extractListings();
    const observer = new MutationObserver(debounce(extractListings));
    observer.observe(document.body, { childList: true, subtree: true });
  }

  setupAutoCollect(extractListings);
})();
