/**
 * Search state: dates + guests (+ apartment type in the catalog).
 *
 * Rules from the brief:
 * — values survive navigation back to the catalog within the current search
 *   (URL params first, then sessionStorage of this tab);
 * — "Сбросить" wipes everything: after a reset no old dates are substituted;
 * — a direct apartment link never carries dates (see buildApartmentUrl).
 */
import { CONFIG } from '../config.js';

const KEY = CONFIG.search.storageKey;
const listeners = new Set();

const ISO = /^\d{4}-\d{2}-\d{2}$/;

export const toISO = (d) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};
export const fromISO = (s) => {
  if (!s || !ISO.test(s)) return null;
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};
export const nightsBetween = (a, b) => {
  const A = fromISO(a), B = fromISO(b);
  if (!A || !B) return 0;
  return Math.round((B - A) / 86400000);
};

function empty() {
  return { arrival: null, departure: null, adults: CONFIG.search.defaultAdults, children: 0, type: null };
}

function sanitize(s) {
  const out = empty();
  const today = toISO(new Date());
  if (s.arrival && ISO.test(s.arrival) && s.arrival >= today) out.arrival = s.arrival;
  if (out.arrival && s.departure && ISO.test(s.departure) && s.departure > out.arrival) out.departure = s.departure;
  const a = parseInt(s.adults, 10);
  const c = parseInt(s.children, 10);
  if (a >= 1 && a <= CONFIG.search.maxAdults) out.adults = a;
  if (c >= 0 && c <= CONFIG.search.maxChildren) out.children = c;
  if (['studio', '1br', '2br', 'cottage'].includes(s.type)) out.type = s.type;
  return out;
}

function readUrl() {
  const p = new URLSearchParams(location.search);
  if (!['arrival', 'departure', 'adults', 'children', 'type'].some((k) => p.has(k))) return null;
  return sanitize(Object.fromEntries(p.entries()));
}

function readSession() {
  try { return sanitize(JSON.parse(sessionStorage.getItem(KEY)) || {}); } catch { return null; }
}

let state = readUrl() || readSession() || empty();

export function getSearch() { return { ...state }; }

export function hasDates(s = state) { return Boolean(s.arrival && s.departure); }

export function setSearch(patch, { persist = true } = {}) {
  state = sanitize({ ...state, ...patch });
  if (persist) {
    try { sessionStorage.setItem(KEY, JSON.stringify(state)); } catch { /* private mode */ }
  }
  listeners.forEach((fn) => fn(getSearch()));
  return getSearch();
}

export function resetSearch() {
  state = empty();
  try { sessionStorage.removeItem(KEY); } catch { /* noop */ }
  listeners.forEach((fn) => fn(getSearch()));
  return getSearch();
}

export function onSearchChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }

/** Query string for the catalog that keeps the current search. */
export function toQuery(s = state) {
  const p = new URLSearchParams();
  if (s.arrival) p.set('arrival', s.arrival);
  if (s.departure) p.set('departure', s.departure);
  if (s.adults !== CONFIG.search.defaultAdults || s.arrival) p.set('adults', s.adults);
  if (s.children) p.set('children', s.children);
  if (s.type) p.set('type', s.type);
  const q = p.toString();
  return q ? `?${q}` : '';
}

export const catalogUrl = (s = state) => `/apartments/${toQuery(s)}`;

/** Permanent apartment link: no dates, works in a fresh browser. */
export const buildApartmentUrl = (slug, { absolute = false } = {}) =>
  `${absolute ? location.origin : ''}/apartments/${encodeURIComponent(slug)}/`;
