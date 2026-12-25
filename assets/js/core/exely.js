/**
 * Exely booking engine integration (widget on /booking/).
 *
 * Known limits (Exely support, Oct–Nov 2026):
 * — only `room-type` and `special-offer` can be preset via URL; dates/guests cannot;
 * — styling is done by Exely integrators (no custom CSS).
 *
 * Our workarounds on the site side:
 * 1. "Забронировать" on an apartment → /booking/?room-type=<exelyRoomTypeId>.
 * 2. The guest's chosen dates are shown above the module as a reminder chip.
 * 3. Before mounting after a NEW search we clear module state the widget may keep in our
 *    storage (dates of the previous booking). Hypothesis — verify on the live module.
 */
import { CONFIG } from '../config.js';
import { getSearch } from './state.js';
import { track } from './analytics.js';

export function bookingUrl({ roomTypeId, specialOffer } = {}) {
  const p = new URLSearchParams();
  if (roomTypeId) p.set(CONFIG.exely.roomTypeParam, roomTypeId);
  if (specialOffer) p.set(CONFIG.exely.specialOfferParam, specialOffer);
  p.set('fresh', '1');
  return `${CONFIG.exely.bookingPath}?${p}`;
}

export function clearModuleState() {
  const re = CONFIG.exely.stateKeyPattern;
  for (const store of [localStorage, sessionStorage]) {
    try {
      Object.keys(store).filter((k) => re.test(k)).forEach((k) => store.removeItem(k));
    } catch { /* storage unavailable */ }
  }
}

/** Mount the module into a container on /booking/. */
export function mountBookingModule(container) {
  const { contextId, loaderSrc } = CONFIG.exely;
  const params = new URLSearchParams(location.search);
  if (params.get('fresh') === '1') clearModuleState();

  const s = getSearch();
  track('begin_checkout', { room_type: params.get(CONFIG.exely.roomTypeParam) || 'any', nights_selected: Boolean(s.arrival) });

  if (!contextId || !loaderSrc) {
    container.dataset.state = 'pending';
    return false; // module code not received yet: page shows a placeholder
  }

  // Standard async queue loader used by the Exely/TravelLine integration snippet.
  const w = window;
  const q = [['setContext', contextId, CONFIG.locale], ['embed', 'booking-form', { container: container.id }]];
  const t = (w.travelline = w.travelline || {});
  const ti = (t.integration = t.integration || {});
  ti.__cq = ti.__cq ? ti.__cq.concat(q) : q;
  if (!ti.__loader) {
    ti.__loader = true;
    const el = document.createElement('script');
    el.async = true;
    el.src = loaderSrc;
    document.head.append(el);
  }
  return true;
}
