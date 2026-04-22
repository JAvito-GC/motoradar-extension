/**
 * MotoRadar Collector — Wallapop adapter.
 * Extracts listing data from Wallapop search results and listing pages.
 */

(function () {
  const PROCESSED = new Set();

  function extractListings() {
    const listings = [];

    // Search results page — each card is an <a> with item data
    const cards = document.querySelectorAll(
      'a[href*="/item/"], [class*="ItemCard"], [data-testid*="item"]'
    );

    cards.forEach((card) => {
      try {
        const link = card.closest("a") || card.querySelector("a");
        const url = link ? link.href : "";
        const sourceId = url.match(/\/item\/(\w+)/)?.[1] || "";

        if (!sourceId || PROCESSED.has(sourceId)) return;

        const title =
          card.querySelector('[class*="title"], [class*="Title"], h2, h3')
            ?.textContent?.trim() || "";

        const priceEl = card.querySelector(
          '[class*="price"], [class*="Price"]'
        );
        const priceText = priceEl?.textContent?.trim() || "";
        const price = parseFloat(priceText.replace(/[^\d,]/g, "").replace(",", "."));

        if (!title || !price || price <= 0) return;

        const combined = title + " " + (card.textContent || "");
        if (!isEnduroListing(combined)) return;

        const img = card.querySelector("img");
        const imageUrl = img?.src || img?.dataset?.src || "";

        const locationEl = card.querySelector(
          '[class*="location"], [class*="Location"]'
        );
        const location = locationEl?.textContent?.trim() || "";

        listings.push({
          source: "wallapop",
          source_id: sourceId,
          url: url,
          title: title,
          description: "",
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
      console.log(`[MotoRadar] Wallapop: found ${listings.length} enduro listings`);
      sendListings(listings);
    }
  }

  // Run on page load
  extractListings();

  // Re-run when page content changes (infinite scroll, navigation)
  const observer = new MutationObserver(debounce(extractListings));
  observer.observe(document.body, { childList: true, subtree: true });

  // Auto-scroll after user clicks "Cargar mas" — detect new content appearing
  let autoScrollActive = false;

  async function startAutoScroll() {
    if (autoScrollActive) return;
    autoScrollActive = true;
    console.log("[MotoRadar] Wallapop: auto-scroll started");

    let lastHeight = document.body.scrollHeight;
    let noChangeCount = 0;

    for (let i = 0; i < 30; i++) {
      window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" });
      await new Promise(r => setTimeout(r, 2000));
      extractListings();

      const newHeight = document.body.scrollHeight;
      if (newHeight === lastHeight) {
        noChangeCount++;
        // Try clicking "Cargar mas" if scroll stopped growing
        clickLoadMoreButton();
        await new Promise(r => setTimeout(r, 2000));
        if (noChangeCount >= 3) break;
      } else {
        noChangeCount = 0;
      }
      lastHeight = newHeight;
    }

    console.log(`[MotoRadar] Wallapop: auto-scroll finished, ${PROCESSED.size} total listings`);
    autoScrollActive = false;
  }

  // Watch for "Cargar mas" being clicked by the user — detect page height jump
  let watchHeight = document.body.scrollHeight;
  setInterval(() => {
    const newHeight = document.body.scrollHeight;
    // If page grew significantly (user loaded more content), start auto-scrolling
    if (newHeight > watchHeight + 500 && !autoScrollActive) {
      startAutoScroll();
    }
    watchHeight = newHeight;
  }, 3000);

  setupAutoCollect(extractListings);
})();
