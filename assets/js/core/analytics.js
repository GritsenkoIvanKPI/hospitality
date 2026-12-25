/**
 * Analytics: one call → GA4 (gtag/dataLayer) + Meta Pixel.
 * Site-side events cover the funnel up to the Exely module; the module itself sends
 * its own step/purchase events to the same GA4 Measurement ID (configured in Exely).
 *
 * Event map (GA4 recommended names → Meta standard events):
 *   search              → Search
 *   view_item_list      → (none)
 *   select_item         → ViewContent
 *   begin_checkout      → InitiateCheckout   (opening the Exely module)
 *   generate_lead       → Lead               (site forms)
 *   contact             → Contact            (WhatsApp / phone / Telegram)
 *   share               → (none)             (copy apartment link)
 */
import { CONFIG } from '../config.js';

const META_MAP = { search: 'Search', select_item: 'ViewContent', begin_checkout: 'InitiateCheckout', generate_lead: 'Lead', contact: 'Contact' };

window.dataLayer = window.dataLayer || [];

export function initAnalytics() {
  const { ga4MeasurementId, metaPixelId } = CONFIG.analytics;
  if (ga4MeasurementId) {
    const s = document.createElement('script');
    s.async = true;
    s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(ga4MeasurementId)}`;
    document.head.append(s);
    window.gtag = function gtag() { window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    window.gtag('config', ga4MeasurementId);
  }
  if (metaPixelId && !window.fbq) {
    /* standard Meta Pixel bootstrap */
    const n = (window.fbq = function fbq() { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); });
    n.push = n; n.loaded = true; n.version = '2.0'; n.queue = [];
    const s = document.createElement('script');
    s.async = true; s.src = 'https://connect.facebook.net/en_US/fbevents.js';
    document.head.append(s);
    window.fbq('init', metaPixelId);
    window.fbq('track', 'PageView');
  }
  // Delegated tracking for any element with data-track="event" data-track-*="..."
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-track]');
    if (!el) return;
    const params = {};
    for (const [k, v] of Object.entries(el.dataset)) {
      if (k.startsWith('track') && k !== 'track') params[k.slice(5).toLowerCase()] = v;
    }
    track(el.dataset.track, params);
  });
}

export function track(event, params = {}) {
  const payload = { ...params, page_path: location.pathname };
  if (typeof window.gtag === 'function') window.gtag('event', event, payload);
  else window.dataLayer.push({ event, ...payload });
  if (typeof window.fbq === 'function' && META_MAP[event]) window.fbq('track', META_MAP[event], params);
  if (CONFIG.analytics.debug) console.info('[track]', event, payload);
}
