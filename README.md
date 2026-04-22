# MotoRadar Extension

Browser extension that scrapes motorcycle listings from major Spanish classifieds platforms. Built for aggregating enduro, trail, and adventure bike prices into a single database.

## Supported Platforms

- **Wallapop** — infinite scroll extraction with auto-scroll
- **Milanuncios** — paginated crawl across multiple search queries
- **motos.net** (motos.coches.net) — paginated crawl with body type filters (enduro, trail)
- **moto-ocasion.com** — paginated crawl for trail/enduro categories
- **Facebook Marketplace** — SPA-aware extraction with popup dismissal

## Features

- **Auto-crawl mode**: background script orchestrates sequential pagination across hundreds of pages per platform, opening a single tab and navigating automatically
- **Structured data extraction**: each listing is parsed into a normalized schema (price, brand, model, year, km, cc, location, images)
- **Smart filtering**: enduro/trail keyword matching with reject lists to exclude road bikes, scooters, and other categories
- **Brand detection**: recognizes 30+ motorcycle brands with proper display names
- **Batch ingestion**: listings are batched and sent to a configurable API endpoint with retry logic and local queue fallback
- **Session stats**: popup shows real-time crawl progress (current page, filter, listing count)
- **Badge indicator**: live badge on the extension icon shows crawl status and listing count

## Architecture

```
background.js          — Service worker: batching, API calls, crawl orchestration
popup.html / popup.js  — Extension popup UI with crawl controls and stats
content-scripts/
  common.js            — Shared utilities: brand/year/cc/km extraction, filtering, scroll helpers
  wallapop.js          — Wallapop content script
  milanuncios.js       — Milanuncios content script
  motosnet.js          — motos.net content script
  motoocasion.js       — moto-ocasion content script
  facebook.js          — Facebook Marketplace content script
icons/
  icon.svg             — Extension icon
```

## Data Schema

Each extracted listing includes:

| Field | Type | Description |
|-------|------|-------------|
| `source` | string | Platform identifier (wallapop, milanuncios, motos_net, moto_ocasion, facebook) |
| `source_id` | string | Platform-specific listing ID |
| `url` | string | Direct link to listing |
| `title` | string | Listing title |
| `description` | string | Listing description (when available) |
| `price` | number | Price in EUR |
| `brand` | string | Detected motorcycle brand |
| `model` | string | Model name (null if not parsed) |
| `year` | number | Manufacturing year (2000-2029) |
| `cc` | number | Engine displacement in cc |
| `km` | number | Odometer reading |
| `location` | string | Seller location |
| `image_urls` | array | Listing image URLs |
| `is_professional` | boolean | Whether seller is a dealer |

## Setup

1. Clone this repository
2. Open `chrome://extensions/` (or `about:debugging` in Firefox)
3. Enable "Developer mode"
4. Click "Load unpacked" and select this directory
5. Open the extension popup and enter your API key
6. Update the API endpoint in `background.js` and `content-scripts/common.js` to point to your server

### Configuration

The extension sends collected listings to a configurable API endpoint. Update the following values to point to your own backend:

- `background.js` line with `fetch("https://your-api.example.com/api/ingest", ...)`
- `content-scripts/common.js` line with `const MOTORADAR_API = "https://your-api.example.com/api/ingest"`
- `manifest.json` — update `host_permissions` to include your API domain

## API Contract

The extension POSTs JSON to your API endpoint:

```json
{
  "listings": [
    {
      "source": "wallapop",
      "source_id": "abc123",
      "url": "https://...",
      "title": "KTM 350 EXC-F 2022",
      "price": 8500,
      "brand": "KTM",
      "year": 2022,
      "cc": 350,
      ...
    }
  ]
}
```

Headers: `Content-Type: application/json`, `X-API-Key: <your-key>`

## Tech

- Manifest V3 (Chrome & Firefox compatible)
- Pure JavaScript, no build step, no dependencies
- Content scripts with MutationObserver for SPA support
- Chrome Storage API for settings and queue persistence
- Chrome Alarms API for periodic queue retry

## License

MIT
