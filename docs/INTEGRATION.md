# Gudapart: integrations and project structure

Local preview: `node serve.mjs` → http://localhost:3000 (no PHP needed: the front end falls back to `/data/*.json` and a mock availability search).
Approved look: muted slate-blue accent (`tokens.css`), interior photo on the first screen.

## Structure

```
index.html                  homepage
apartments/index.html       catalog (dates + guests + type, reset)
apartment.html              apartment page, served for /apartments/<slug>/ (permanent link)
complexes/, complex.html    complexes list / page for /complexes/<slug>/
booking/index.html          Exely booking module + «Мой кабинет» (?view=account)
services/ gudauri/ sale/ owners/ shop/ contacts/ privacy/ offer/ guest/   prepared sections
partials/header.html, footer.html   one source for every page (PHP include later)
assets/css/tokens.css       design tokens (accent: slate blue)
assets/js/config.js         every external system configured in one place
assets/js/core/             state (search), api (data layer), exely, analytics, format
assets/js/ui/               layout, search (calendar/guests), cards, carousel, scheme
data/*.json                 demo data in the production shape + site-managed overlay
api/*.php                   server endpoints (Exely keys stay here)
cron/sync-exely.php         hourly catalog sync
```

## Data flow

1. Client fills photos, descriptions, amenities **once in Exely**.
2. `cron/sync-exely.php` (hourly) → Content API → normalized via `api/lib/Catalog.php`, merged with `data/overlay.json` (building, type, number, video: what Exely does not store) → `storage/apartments.json`. New published units appear automatically (carousel, catalog).
3. Front end reads `/api/apartments.php`; prices/availability for dates via `/api/search.php` → Search API (cached 5 min; Exely limits 50/s, 200/min, 3000/h).
4. «Забронировать» → `/booking/?room-type=<exelyRoomTypeId>&fresh=1` → Exely module (`assets/js/core/exely.js`).

## Exely: what is needed from the client / Exely

| Item | Where it goes |
|---|---|
| Content API + Search API credentials (API подключения) | `api/config.php` (server only) |
| Booking module code (context id + loader URL) | `assets/js/config.js → exely.contextId / loaderSrc` |
| Exact Content/Search API field names (first real response) | `api/lib/Catalog.php → map()`, `api/search.php` |
| Guest cabinet: widget or link | `exely.cabinetPath` |
| GA4 Measurement ID (also set inside Exely for module events) | `analytics.ga4MeasurementId` |

Known limits (confirmed by Exely support): dates and guests cannot be passed to the module via URL (only `room-type`, `special-offer`); module styling is done by Exely integrators from our style guide.

**Date reset (brief §8).** Our search has × on dates and «Сбросить всё»; after a reset nothing is substituted. For the module itself: on every new booking from the site we open it with `fresh=1` and clear module keys from our domain storage (`exely.stateKeyPattern`). This is a hypothesis: check on the live module which keys it uses; if it stores state on its own domain, it is an Exely-side question.

## Other systems

- **Analytics:** `track()` sends to GA4 and Meta Pixel at once: search, view_item_list, select_item, begin_checkout, contact (WhatsApp/phone/Telegram), share (copy link), generate_lead. Any element can be tracked with `data-track="event"`.
- **Contacts:** `data/settings.json` (→ admin panel). Every `[data-contact]` on every page reads it; empty values are hidden (socials, Google Maps).
- **Forms:** one endpoint `api/lead.php` for transfer, services, products, sale, owners, contact: honeypot + timing + rate limit, saved to `storage/leads`, e-mail, optional Telegram, optional CRM webhook.
- **AI Textura:** set `ai.scriptSrc` → widget loads; until then a placeholder button opens WhatsApp. Mobile quick bar leaves the right corner free for the chat bubble.
- **Languages:** 9 languages in `config.languages`; Hebrew switches the layout to RTL (all CSS uses logical properties). URL prefixes `/en/…` are prepared in `.htaccess`; translations come at stage 2.
- **SEO:** canonical, hreflang, LodgingBusiness and FAQPage JSON-LD, permanent URLs, `robots.txt`; legacy Exely-site URLs are 301-redirected in `.htaccess` (complete the list after crawling the current site).

## Demo content to replace before launch

Generated photos (`assets/img/generated/`), demo apartments, reviews (marked «Макет: тексты-примеры» on the page), building positions on the schematic and the `TBD-*` room type ids.
