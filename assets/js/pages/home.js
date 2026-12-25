import { initLayout, initReveal } from '../ui/layout.js';
import { initSearch } from '../ui/search.js';
import { initCarousel, renderLoop } from '../ui/carousel.js';
import { cardHTML, applyPrices, setPricesLoading, bindCopyLinks } from '../ui/cards.js';
import { renderExplorer } from '../ui/explorer.js';
import { getApartments, getBuildings, getReviews, getFaq, searchAvailability, isDemoData } from '../core/api.js';
import { getSearch, hasDates, onSearchChange, catalogUrl, nightsBetween } from '../core/state.js';
import { escapeHtml, icon, plural, money, shortDate, nightsLabel, guestsLabel } from '../core/format.js';
import { track } from '../core/analytics.js';

async function renderApartments() {
  const section = document.querySelector('[data-apartments]');
  const [{ items }, { items: buildings }] = await Promise.all([getApartments(), getBuildings()]);
  const byId = Object.fromEntries(buildings.map((b) => [b.id, b]));
  const viewport = section.querySelector('[data-carousel-viewport]');
  renderLoop(viewport, items.map((a, i) => cardHTML(a, byId[a.building], { eager: i < 4 })));
  initCarousel(section, { count: items.length });
  section.querySelector('[data-apt-total]').textContent = `${items.length} ${plural(items.length, ['апартамент', 'апартамента', 'апартаментов'])} в каталоге`;
  track('view_item_list', { item_list_id: 'home_carousel', items: items.length });

  const refreshPrices = async (s) => {
    const note = section.querySelector('[data-price-note]');
    if (!hasDates(s)) { applyPrices(viewport, s, null); note.textContent = 'Цены «от» за ночь. Выберите даты, чтобы увидеть наличие и стоимость поездки.'; return; }
    setPricesLoading(viewport);
    const res = await searchAvailability(s);
    applyPrices(viewport, s, res);
    const free = Object.values(res.results).filter((r) => r.available).length;
    note.textContent = `На выбранные даты свободно ${free} из ${items.length}. Цена указана за всё проживание по прямому тарифу.`;
  };
  refreshPrices(getSearch());
  onSearchChange(refreshPrices);

  // facts strip: numbers come from the catalog itself, nothing invented
  const types = new Set(items.map((a) => a.type));
  document.querySelector('[data-fact="apartments"]').textContent = items.length;
  document.querySelector('[data-fact="buildings"]').textContent = new Set(items.map((a) => a.building)).size;
  document.querySelector('[data-fact="types"]').textContent = types.size;

  return { items, buildings };
}

async function renderBuildings(items) {
  const root = document.querySelector('[data-buildings]');
  const data = await getBuildings();
  renderExplorer(root, { buildings: data.items, items });
}

async function renderReviews() {
  const root = document.querySelector('[data-reviews]');
  const data = await getReviews();
  const viewport = root.querySelector('[data-carousel-viewport]');
  renderLoop(viewport, data.items.map((r) => `
    <article class="review-card">
      ${r.photo ? `<div class="review-card__photo"><img src="${escapeHtml(r.photo)}" alt="Фото гостя: ${escapeHtml(r.name)}" loading="lazy" decoding="async" width="1200" height="896"></div>` : ''}
      <div class="review-card__body">
        <div class="review-card__top">
          <span class="review-card__stars" role="img" aria-label="Оценка ${r.rating} из 5">${icon('star').repeat(r.rating)}</span>
          ${r.stay ? `<span class="review-card__stay">${icon('building', 'icon--sm')}${escapeHtml(r.stay)}</span>` : ''}
        </div>
        <blockquote>${escapeHtml(r.text)}</blockquote>
        <footer>
          <span class="review-card__avatar" aria-hidden="true">${escapeHtml(r.name[0])}</span>
          <span class="review-card__who"><strong>${escapeHtml(r.name)}</strong><span>${escapeHtml(r.meta)}</span></span>
        </footer>
      </div>
    </article>`));
  initCarousel(root, { count: data.items.length });
}

/**
 * FAQ accordion: one question open at a time, smooth open/close.
 * The panel height glides (the page below has to move anyway, so it moves smoothly
 * instead of jumping); the answer itself fades and slides in with opacity/transform.
 * Respects prefers-reduced-motion. Works with keyboard (Enter/Space on summary).
 */
function initAccordion(root) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';
  const running = new WeakMap();

  function animate(d, opening) {
    const from = d.offsetHeight; // measure mid-animation height before cancelling
    running.get(d)?.cancel();
    const summary = d.querySelector('summary');
    const answer = d.querySelector('.faq__answer');
    if (opening) d.open = true;
    d.classList.toggle('is-closing', !opening);
    const border = d.offsetHeight - d.clientHeight; // bottom divider line
    const to = (opening ? d.scrollHeight : summary.offsetHeight) + border;
    if (reduce.matches) { finish(); return; }

    d.style.overflow = 'hidden';
    const dur = Math.min(520, Math.max(300, Math.abs(to - from) * 1.4));
    const anim = d.animate({ height: [`${from}px`, `${to}px`] }, { duration: dur, easing: EASE });
    answer.animate(
      opening
        ? { opacity: [0, 1], transform: ['translateY(-8px)', 'none'] }
        : { opacity: [1, 0], transform: ['none', 'translateY(-4px)'] },
      { duration: opening ? dur : dur * 0.6, easing: EASE, fill: 'both' },
    );
    running.set(d, anim);
    anim.onfinish = finish;
    anim.oncancel = () => { d.style.overflow = ''; };

    function finish() {
      if (!opening) d.open = false;
      d.classList.remove('is-closing');
      d.style.overflow = '';
      answer.getAnimations().forEach((a) => a.cancel());
      running.delete(d);
    }
  }

  root.querySelectorAll('details').forEach((d) => {
    d.removeAttribute('name'); // we manage exclusivity ourselves so closing can animate
    d.querySelector('summary').addEventListener('click', (e) => {
      e.preventDefault();
      const opening = !d.open || d.classList.contains('is-closing');
      if (opening) {
        root.querySelectorAll('details[open]').forEach((o) => { if (o !== d && !o.classList.contains('is-closing')) animate(o, false); });
      }
      animate(d, opening);
    });
  });
}

async function renderFaq() {
  const root = document.querySelector('[data-faq]');
  const { items } = await getFaq();
  root.innerHTML = items.map((f, i) => `
    <details class="faq__item" name="faq" ${i === 0 ? 'open' : ''}>
      <summary>${escapeHtml(f.q)}<span class="faq__toggle" aria-hidden="true">${icon('plus')}</span></summary>
      <p class="faq__answer">${escapeHtml(f.a)}</p>
    </details>`).join('');
  initAccordion(root);
  // FAQPage structured data for Google / AI search
  const ld = document.createElement('script');
  ld.type = 'application/ld+json';
  ld.textContent = JSON.stringify({
    '@context': 'https://schema.org', '@type': 'FAQPage',
    mainEntity: items.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
  });
  document.head.append(ld);
}

function bindSearchCtas() {
  document.querySelectorAll('[data-focus-search]').forEach((b) => b.addEventListener('click', (e) => {
    e.preventDefault();
    document.dispatchEvent(new CustomEvent('gp:focus-search'));
  }));
  const all = document.querySelectorAll('[data-catalog-link]');
  all.forEach((a) => { a.href = catalogUrl(); });
}

/** Final CTA panel: mirrors the current search and adapts the main action. */
function renderCta(items) {
  const root = document.querySelector('[data-cta]');
  if (!root) return;
  const dates = root.querySelector('[data-cta-dates]');
  const guests = root.querySelector('[data-cta-guests]');
  const note = root.querySelector('[data-cta-note]');
  const primary = root.querySelector('[data-cta-primary]');
  const label = root.querySelector('[data-cta-primary-label]');
  const from = Math.min(...items.map((a) => a.priceFrom).filter(Boolean));
  const paint = (s) => {
    const withDates = hasDates(s);
    dates.textContent = withDates
      ? `${shortDate(s.arrival)} — ${shortDate(s.departure)}, ${nightsLabel(nightsBetween(s.arrival, s.departure))}`
      : 'Не выбраны';
    dates.classList.toggle('is-empty', !withDates);
    guests.textContent = guestsLabel(s.adults, s.children);
    label.textContent = withDates ? 'Показать свободные' : 'Проверить даты';
    primary.href = withDates ? catalogUrl(s) : '#search';
    note.textContent = `${items.length} ${plural(items.length, ['апартамент', 'апартамента', 'апартаментов'])} в каталоге${Number.isFinite(from) ? `, от ${money(from)} за ночь` : ''}`;
    root.querySelectorAll('[data-catalog-link]').forEach((a) => { a.href = catalogUrl(s); });
  };
  primary.addEventListener('click', (e) => {
    if (hasDates(getSearch())) { track('cta_show_available'); return; }
    e.preventDefault();
    document.dispatchEvent(new CustomEvent('gp:focus-search'));
  });
  paint(getSearch());
  onSearchChange(paint);
}

(async function boot() {
  await initLayout();
  initSearch(document.querySelector('[data-search]'));
  bindSearchCtas();
  bindCopyLinks();
  const { items } = await renderApartments();
  renderCta(items);
  await Promise.all([renderBuildings(items), renderReviews(), renderFaq()]);
  document.documentElement.classList.toggle('is-demo-data', isDemoData());
  initReveal();
})();
