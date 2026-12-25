import { CONFIG } from '../config.js';
import { fromISO } from './state.js';

const L = () => document.documentElement.lang || CONFIG.intlLocale;

const SYMBOL = { GEL: '₾', USD: '$', EUR: '€' };
export const money = (n, currency = CONFIG.currency) =>
  `${new Intl.NumberFormat(CONFIG.intlLocale, { maximumFractionDigits: 0 }).format(n)}\u00a0${SYMBOL[currency] || currency}`;

export const shortDate = (iso) =>
  iso ? new Intl.DateTimeFormat(CONFIG.intlLocale, { day: 'numeric', month: 'short' }).format(fromISO(iso)).replace('.', '') : '';

export const monthTitle = (date) =>
  new Intl.DateTimeFormat(CONFIG.intlLocale, { month: 'long', year: 'numeric' }).format(date).replace(' г.', '');

export const weekdayShort = () => {
  // Monday-first week
  const base = new Date(2024, 0, 1); // Monday
  return Array.from({ length: 7 }, (_, i) =>
    new Intl.DateTimeFormat(CONFIG.intlLocale, { weekday: 'short' }).format(new Date(2024, 0, 1 + i)));
};

/** Russian plural: plural(5, ['ночь','ночи','ночей']) */
export function plural(n, forms) {
  const a = Math.abs(n) % 100, b = a % 10;
  if (a > 10 && a < 20) return forms[2];
  if (b > 1 && b < 5) return forms[1];
  if (b === 1) return forms[0];
  return forms[2];
}

export const nightsLabel = (n) => `${n} ${plural(n, ['ночь', 'ночи', 'ночей'])}`;

export function guestsLabel(adults, children) {
  const a = `${adults} ${plural(adults, ['взрослый', 'взрослых', 'взрослых'])}`;
  return children ? `${a}, ${children} ${plural(children, ['ребёнок', 'ребёнка', 'детей'])}` : a;
}

export const TYPE_LABEL = { studio: 'Студия', '1br': '1 спальня', '2br': '2 спальни', cottage: 'Коттедж' };

export const escapeHtml = (s = '') =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const icon = (name, cls = '') =>
  `<svg class="icon ${cls}" aria-hidden="true"><use href="/assets/img/icons.svg#i-${name}"></use></svg>`;

export { L as currentLang };
