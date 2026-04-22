/**
 * MotoRadar Collector — Facebook Marketplace adapter.
 * Extracts listing data from Facebook Marketplace search results.
 * Requires user to be logged in.
 */

(function () {
  const PROCESSED = new Set();

  /**
   * Dismiss Facebook's cookie consent and login popups.
   */
  function dismissPopups() {
    // Cookie consent — "Allow all cookies" / "Permitir todas las cookies"
    const cookieTexts = ["allow all", "permitir todas", "accept all", "aceptar todo", "solo cookies esenciales", "essential cookies"];
    document.querySelectorAll('button, [role="button"], a[role="button"]').forEach(el => {
      const t = el.textContent?.trim()?.toLowerCase() || "";
      if (cookieTexts.some(kw => t.includes(kw)) && t.length < 60 && el.offsetParent !== null) {
        el.click();
      }
    });

    // Login popup close button — "X" button / [aria-label="Close"]
    const closeSelectors = [
      '[aria-label="Close"]', '[aria-label="Cerrar"]',
      'div[role="dialog"] [aria-label="Close"]',
      'div[role="dialog"] [aria-label="Cerrar"]',
    ];
    for (const sel of closeSelectors) {
      const btn = document.querySelector(sel);
      if (btn && btn.offsetParent !== null) {
        btn.click();
        break;
      }
    }
  }

  // Try to dismiss popups on load and again after a few seconds
  setTimeout(dismissPopups, 2000);
  setTimeout(dismissPopups, 5000);

  function extractListings() {
    const listings = [];

    // Facebook Marketplace listing cards — structure changes frequently
    // Look for links to /marketplace/item/ pages
    const links = document.querySelectorAll('a[href*="/marketplace/item/"]');

    links.forEach((link) => {
      try {
        const url = new URL(link.href, window.location.origin).href;
        const sourceId = url.match(/\/item\/(\d+)/)?.[1] || "";

        if (!sourceId || PROCESSED.has(sourceId)) return;

        // Walk up to find the card container
        const card = link.closest('[class*="x9f619"]') ||
                     link.closest('[role="article"]') ||
                     link.parentElement?.parentElement;

        if (!card) return;

        const texts = Array.from(card.querySelectorAll("span"))
          .map((s) => s.textContent?.trim())
          .filter(Boolean);

        // Facebook typically shows: title, price, location
        // Price is usually the first span with a currency symbol
        let title = "";
        let price = 0;
        let location = "";

        for (const t of texts) {
          if (!price && /[\d.,]+\s*€|€\s*[\d.,]+/.test(t)) {
            price = parseFloat(t.replace(/[^\d,]/g, "").replace(",", "."));
          } else if (!title && t.length > 5 && t.length < 200) {
            title = t;
          } else if (!location && t.length > 2 && t.length < 50 && !t.includes("€")) {
            location = t;
          }
        }

        if (!title || !price || price <= 0) return;

        const combined = title + " " + texts.join(" ");
        if (!isEnduroListing(combined)) return;

        const img = card.querySelector("img");
        const imageUrl = img?.src || "";

        listings.push({
          source: "facebook",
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
      console.log(`[MotoRadar] Facebook: found ${listings.length} enduro listings`);
      sendListings(listings);
    }
  }

  extractListings();

  // Facebook is heavily SPA — watch for DOM changes
  const observer = new MutationObserver(debounce(extractListings, 3000));
  observer.observe(document.body, { childList: true, subtree: true });

  setupAutoCollect(extractListings);
})();
