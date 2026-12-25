/**
 * Shared page shell: header/footer partials (same files PHP includes server-side),
 * navigation, language switch (+RTL), contacts from settings, toast, reveal,
 * mobile quick bar and the AI assistant slot.
 */
import { CONFIG } from '../config.js';
import { getSettings } from '../core/api.js';
import { catalogUrl, onSearchChange } from '../core/state.js';
import { initAnalytics, track } from '../core/analytics.js';
import { icon } from '../core/format.js';

async function include(selector, url) {
  const slot = document.querySelector(selector);
  if (!slot || slot.children.length) return; // already rendered server-side
  const html = await fetch(url).then((r) => r.text());
  slot.outerHTML = html;
}

/* ---------- Dropdowns ---------- */
function initDropdowns(root = document) {
  const all = [...root.querySelectorAll('[data-dropdown]')];
  const close = (except) => all.forEach((d) => {
    if (d === except) return;
    d.classList.remove('is-open');
    d.querySelector('[aria-expanded]')?.setAttribute('aria-expanded', 'false');
  });
  all.forEach((d) => {
    const btn = d.querySelector('[aria-expanded]');
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const open = !d.classList.contains('is-open');
      close(d);
      d.classList.toggle('is-open', open);
      btn.setAttribute('aria-expanded', String(open));
    });
  });
  document.addEventListener('click', (e) => { if (!e.target.closest('[data-dropdown]')) close(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
}

/* ---------- Drawer ---------- */
function initDrawer() {
  const drawer = document.querySelector('[data-drawer]');
  const openBtn = document.querySelector('[data-drawer-open]');
  if (!drawer || !openBtn) return;
  const set = (open) => {
    drawer.classList.toggle('is-open', open);
    document.body.classList.toggle('is-locked', open);
    openBtn.setAttribute('aria-expanded', String(open));
    if (open) drawer.querySelector('[data-drawer-close]').focus();
    else openBtn.focus();
  };
  openBtn.addEventListener('click', () => set(true));
  drawer.querySelector('[data-drawer-close]').addEventListener('click', () => set(false));
  drawer.addEventListener('keydown', (e) => { if (e.key === 'Escape') set(false); });
}

/* ---------- Current page in nav ---------- */
function markCurrent() {
  const section = document.body.dataset.section;
  if (!section) return;
  document.querySelectorAll(`[data-nav="${section}"]`).forEach((a) => a.setAttribute('aria-current', 'page'));
}

/* ---------- Catalog links keep dates & guests ---------- */
function syncCatalogLinks() {
  const update = () => document.querySelectorAll('[data-catalog-link]').forEach((a) => { a.href = catalogUrl(); });
  update();
  onSearchChange(update);
}

/* ---------- Language ---------- */
const LANG_KEY = 'gp.lang';
export function applyLang(code) {
  const lang = CONFIG.languages.find((l) => l.code === code) || CONFIG.languages[0];
  document.documentElement.lang = lang.code;
  document.documentElement.dir = lang.rtl ? 'rtl' : 'ltr';
  document.querySelectorAll('[data-lang-current]').forEach((el) => { el.textContent = lang.code.toUpperCase(); });
  document.querySelectorAll('[data-lang-list] button').forEach((b) => b.setAttribute('aria-current', String(b.dataset.lang === lang.code)));
}
function initLang() {
  const list = document.querySelector('[data-lang-list]');
  if (!list) return;
  list.innerHTML = CONFIG.languages.map((l) =>
    `<button type="button" data-lang="${l.code}" lang="${l.code}">${l.label}<small>${l.code.toUpperCase()}</small></button>`).join('') +
    '<p class="lang-note">Переводы подключаем на этапе 2. В макете выбор иврита уже переключает страницу в RTL.</p>';
  list.addEventListener('click', (e) => {
    const b = e.target.closest('[data-lang]');
    if (!b) return;
    // Production: navigate to /{lang}/… (URL prefix per language, hreflang in <head>).
    try { localStorage.setItem(LANG_KEY, b.dataset.lang); } catch { /* noop */ }
    applyLang(b.dataset.lang);
    track('language_change', { language: b.dataset.lang });
  });
  let saved = null;
  try { saved = localStorage.getItem(LANG_KEY); } catch { /* noop */ }
  applyLang(saved || CONFIG.locale);
}

/* ---------- Contacts: single source (settings.json / admin) ---------- */
const CONTACT_HREF = {
  phone: (v) => `tel:${v.replace(/[^\d+]/g, '')}`,
  whatsapp: (v) => `https://wa.me/${v.replace(/\D/g, '')}`,
  viber: (v) => `viber://chat?number=${encodeURIComponent(v)}`,
  telegram: (v) => `https://t.me/${v.replace(/^@/, '')}`,
  email: (v) => `mailto:${v}`,
  googleMaps: (v) => v,
};
const CONTACT_TEXT = { telegram: (v) => `@${v.replace(/^@/, '')}` };
const SOCIAL_ICON = { instagram: 'link', facebook: 'link', tiktok: 'link', youtube: 'link' };

async function initContacts() {
  let settings;
  try { settings = await getSettings(); } catch { return; }
  const c = settings.contacts || {};
  document.querySelectorAll('[data-contact]').forEach((el) => {
    const key = el.dataset.contact;
    const val = c[key];
    const hideTarget = el.closest('li') || el;
    if (!val) { hideTarget.hidden = true; return; } // empty in admin → not shown
    el.href = CONTACT_HREF[key] ? CONTACT_HREF[key](val) : val;
    const t = el.querySelector('[data-contact-text]');
    if (t) t.textContent = CONTACT_TEXT[key] ? CONTACT_TEXT[key](val) : val;
  });
  const socials = document.querySelector('[data-socials]');
  if (socials) {
    const items = Object.entries(settings.socials || {}).filter(([, url]) => url);
    socials.innerHTML = items.map(([k, url]) =>
      `<a href="${url}" target="_blank" rel="noopener" aria-label="${k}">${icon(SOCIAL_ICON[k] || 'link')}</a>`).join('');
    socials.hidden = items.length === 0;
  }
}

/* ---------- Toast ---------- */
let toastEl, toastTimer;
export function toast(message, { iconName = 'check' } = {}) {
  if (!toastEl) {
    toastEl = document.createElement('div');
    toastEl.className = 'toast';
    toastEl.setAttribute('role', 'status');
    document.body.append(toastEl);
  }
  toastEl.innerHTML = `${icon(iconName)}<span></span>`;
  toastEl.querySelector('span').textContent = message;
  requestAnimationFrame(() => toastEl.classList.add('is-visible'));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('is-visible'), 2400);
}

export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch {
    const ta = Object.assign(document.createElement('textarea'), { value: text });
    ta.setAttribute('readonly', '');
    ta.className = 'sr-only';
    document.body.append(ta); ta.select();
    const ok = document.execCommand('copy'); ta.remove();
    return ok;
  }
}

/* ---------- Header shadow on scroll ---------- */
function initHeaderScroll() {
  const header = document.querySelector('[data-header]');
  if (!header) return;
  const on = () => header.classList.toggle('is-scrolled', scrollY > 8);
  on();
  addEventListener('scroll', on, { passive: true });
}

/* ---------- Reveal ---------- */
export function initReveal(root = document) {
  const els = root.querySelectorAll('.reveal:not(.is-in)');
  if (!('IntersectionObserver' in window)) { els.forEach((el) => el.classList.add('is-in')); return; }
  const io = new IntersectionObserver((entries) => entries.forEach((en) => {
    if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); }
  }), { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
  els.forEach((el) => io.observe(el));
}

/* ---------- Mobile quick bar: appears when the hero search leaves the screen ---------- */
function initQuickbar() {
  const target = document.querySelector('[data-quickbar-anchor]');
  const bar = document.createElement('div');
  bar.className = 'quickbar';
  bar.innerHTML = `
    <a class="btn btn--accent" href="${target ? '#search' : catalogUrl()}" data-quickbar-go>${icon('calendar', 'icon--sm')} Проверить даты</a>
    <a class="icon-btn icon-btn--wa" data-contact="whatsapp" data-track="contact" data-track-channel="whatsapp" aria-label="WhatsApp" target="_blank" rel="noopener">${icon('whatsapp')}</a>`;
  document.body.append(bar);
  if (!target) { bar.classList.add('is-visible'); return; }
  bar.querySelector('[data-quickbar-go]').addEventListener('click', (e) => {
    e.preventDefault();
    document.dispatchEvent(new CustomEvent('gp:focus-search'));
  });
  new IntersectionObserver(([en]) => {
    bar.classList.toggle('is-visible', !en.isIntersecting && en.boundingClientRect.top < 0);
  }).observe(target);
}

/* ---------- AI assistant (AI Textura) ---------- */
function initAssistant() {
  const { scriptSrc } = CONFIG.ai;
  if (scriptSrc) {
    const s = document.createElement('script');
    s.async = true; s.src = scriptSrc;
    document.body.append(s);
    return;
  }
  // Placeholder launcher until the widget code is received. Falls back to WhatsApp.
  const btn = document.createElement('a');
  btn.className = 'ai-launcher';
  btn.dataset.contact = 'whatsapp';
  btn.target = '_blank'; btn.rel = 'noopener';
  btn.dataset.track = 'contact'; btn.dataset.trackChannel = 'assistant_placeholder';
  btn.setAttribute('aria-label', 'Задать вопрос команде');
  btn.innerHTML = `${icon('chat')}<span>Задать вопрос</span>`;
  document.body.append(btn);
}

/* ---------- Boot ---------- */
export async function initLayout() {
  await Promise.all([
    include('[data-include="header"]', '/partials/header.html'),
    include('[data-include="footer"]', '/partials/footer.html'),
  ]);
  document.querySelectorAll('[data-year]').forEach((el) => { el.textContent = new Date().getFullYear(); });
  initAnalytics();
  initDropdowns();
  initDrawer();
  markCurrent();
  syncCatalogLinks();
  initLang();
  initHeaderScroll();
  initQuickbar();
  initAssistant();
  await initContacts();
  initReveal();
  if (CONFIG.homeOnly) initHomeOnly();
}

/* ---------- Home-only mode: no navigation away from the homepage ---------- */
const CATALOG_PATH = /^\/apartments\/?$/;
export function scrollToApartments() {
  const target = document.querySelector('[data-apartments]');
  if (!target) { location.href = '/'; return; }
  target.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
}
function initHomeOnly() {
  document.documentElement.classList.add('is-home-only');
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href]');
    if (!a || a.target === '_blank' || e.defaultPrevented) return;
    const url = new URL(a.getAttribute('href'), location.href);
    if (url.origin !== location.origin) return; // tel:, mailto:, WhatsApp, Telegram, etc.
    const home = url.pathname === '/' || url.pathname === '/index.html';
    if (home) {
      // "/#section" from the homepage: let the in-page anchor work
      if (location.pathname === '/' || location.pathname === '/index.html') return;
      return; // from any other page (should not happen) going home is allowed
    }
    e.preventDefault();
    e.stopPropagation();
    document.querySelector('.drawer.is-open [data-drawer-close], .drawer.is-open .drawer__close')?.click();
    if (CATALOG_PATH.test(url.pathname)) { scrollToApartments(); return; }
    toast('Этот раздел скоро откроется. Сейчас всё доступно на главной', { iconName: 'sparkle' });
  }, true);
}
