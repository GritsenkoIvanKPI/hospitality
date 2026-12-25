/**
 * Data layer. The UI only talks to this module.
 *
 * Production: PHP endpoints in /api (server-side Exely Content API + Search API,
 * keys never reach the browser). Local prototype: static JSON from /data and a
 * deterministic availability mock with the same response shape as /api/search.php.
 */
import { CONFIG } from '../config.js';
import { nightsBetween, fromISO } from './state.js';

const cache = new Map();
let apiAvailable = CONFIG.data.mode === 'api' ? true : CONFIG.data.mode === 'static' ? false : null;

async function getJSON(url, opts = {}) {
  const res = await fetch(url, { headers: { Accept: 'application/json' }, ...opts });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  const type = res.headers.get('content-type') || '';
  if (!type.includes('json')) throw new Error(`Not JSON: ${url}`);
  return res.json();
}

/** Try the PHP API once; remember the result for the session. */
async function viaApi(apiUrl, staticUrl) {
  if (apiAvailable !== false && apiUrl) {
    try {
      const data = await getJSON(apiUrl);
      apiAvailable = true;
      return data;
    } catch (e) {
      if (apiAvailable === true) throw e;
      apiAvailable = false;
    }
  }
  return getJSON(staticUrl);
}

function memo(key, loader) {
  if (!cache.has(key)) cache.set(key, loader().catch((e) => { cache.delete(key); throw e; }));
  return cache.get(key);
}

export const isDemoData = () => apiAvailable !== true;

/** Published apartments (carousel, catalog). New published units appear automatically. */
export function getApartments() {
  return memo('apartments', async () => {
    const data = await viaApi(CONFIG.data.api.apartments, CONFIG.data.static.apartments);
    return { ...data, items: (data.items || []).filter((a) => a.published !== false) };
  });
}

export const getBuildings = () => memo('buildings', () => getJSON(CONFIG.data.static.buildings));
export const getSettings = () => memo('settings', () => viaApi(CONFIG.data.api.settings, CONFIG.data.static.settings));
export const getReviews = () => memo('reviews', () => getJSON(CONFIG.data.static.reviews));
export const getFaq = () => memo('faq', () => getJSON(CONFIG.data.static.faq));

/**
 * Availability + price for dates.
 * Response shape (same as api/search.php):
 * { arrival, departure, nights, currency, results: { [apartmentId]: { available, total, perNight } } }
 */
export async function searchAvailability({ arrival, departure, adults = 2, children = 0 }) {
  if (!arrival || !departure) return null;
  const key = `search:${arrival}:${departure}:${adults}:${children}`;
  return memo(key, async () => {
    if (apiAvailable !== false) {
      try {
        const q = new URLSearchParams({ arrival, departure, adults, children });
        const data = await getJSON(`${CONFIG.data.api.search}?${q}`);
        apiAvailable = true;
        return data;
      } catch {
        apiAvailable = false;
      }
    }
    return mockSearch({ arrival, departure, adults, children });
  });
}

/* ---------------- Local mock (prototype only) ---------------- */

function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) / 4294967295;
}

function nightFactor(date) {
  const m = date.getMonth(), d = date.getDate(), wd = date.getDay();
  let f = 1;
  if ((m === 11 && d >= 27) || (m === 0 && d <= 8)) f *= 1.45; // New Year peak
  else if (m === 1 || m === 2) f *= 1.15;                       // high season
  if (wd === 5 || wd === 6) f *= 1.12;                          // weekend
  return f;
}

async function mockSearch({ arrival, departure, adults, children }) {
  const { items } = await getApartments();
  const nights = nightsBetween(arrival, departure);
  const start = fromISO(arrival);
  const guests = Number(adults) + Number(children);
  const results = {};
  for (const a of items) {
    const fits = guests <= a.maxGuests;
    const free = hash(`${a.id}|${arrival}|${departure}`) > 0.22;
    let total = 0;
    for (let i = 0; i < nights; i++) {
      const d = new Date(start); d.setDate(d.getDate() + i);
      total += Math.round(a.priceFrom * nightFactor(d) / 5) * 5;
    }
    results[a.id] = fits && free
      ? { available: true, total, perNight: Math.round(total / nights) }
      : { available: false, reason: fits ? 'booked' : 'capacity' };
  }
  await new Promise((r) => setTimeout(r, 380)); // feel of a network call
  return { arrival, departure, nights, currency: CONFIG.currency, results, source: 'mock' };
}

/* ---------------- Forms (single module for every request type) ---------------- */

/**
 * type: transfer | service | product | sale | owner | contact
 * Server: api/lead.php → validation, anti-spam, storage, e-mail/Telegram notification, CRM webhook.
 */
export async function sendLead(type, payload) {
  const res = await fetch(CONFIG.data.api.lead, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ type, payload, page: location.pathname, ts: Date.now() }),
  });
  if (!res.ok) throw new Error(`lead ${res.status}`);
  return res.json();
}
