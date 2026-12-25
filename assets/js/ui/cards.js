/**
 * Apartment card — one component for the homepage carousel, catalog, complex pages
 * and "similar apartments". Data comes from Content API (via our sync); price from
 * Search API for the chosen dates, or the cached "from" price without dates.
 */
import { buildApartmentUrl, hasDates, nightsBetween } from '../core/state.js';
import { money, nightsLabel, escapeHtml, icon, plural, TYPE_LABEL } from '../core/format.js';
import { track } from '../core/analytics.js';
import { copyText, toast } from './layout.js';

export function cardHTML(apt, building, { eager = false } = {}) {
  const url = buildApartmentUrl(apt.slug);
  const facts = [
    TYPE_LABEL[apt.type] ? `<li>${TYPE_LABEL[apt.type]}</li>` : '',
    apt.area ? `<li>${apt.area} м²</li>` : '',
    `<li>до ${apt.maxGuests} ${plural(apt.maxGuests, ['гостя', 'гостей', 'гостей'])}</li>`,
  ].join('');
  return `
  <article class="apt-card" data-apt="${escapeHtml(apt.id)}">
    <div class="apt-card__media">
      <img src="${escapeHtml(apt.photos?.[0] || '')}" alt="${escapeHtml(apt.title)}, ${escapeHtml(building?.name || '')}" loading="${eager ? 'eager' : 'lazy'}" decoding="async" width="1200" height="896">
      <span class="apt-card__badge">${icon('building', 'icon--sm')}${escapeHtml(building?.name || '')}<span class="apt-card__num">№${escapeHtml(apt.number)}</span></span>
      <button type="button" class="apt-card__copy" data-copy="${url}" aria-label="Скопировать ссылку на апартамент">
        ${icon('link', 'icon--sm')}<span class="tooltip" role="status">Скопировать ссылку</span>
      </button>
    </div>
    <div class="apt-card__body">
      <ul class="apt-card__facts">${facts}</ul>
      <h3 class="apt-card__title"><a href="${url}" data-track="select_item" data-track-item="${escapeHtml(apt.id)}">${escapeHtml(apt.title)}</a></h3>
      <p class="apt-card__beds">${icon('bed', 'icon--sm')}${escapeHtml(apt.beds)}</p>
      <div class="apt-card__foot">
        <div class="apt-card__price" data-price>
          <strong>от ${money(apt.priceFrom)}</strong><small>за ночь, прямой тариф</small>
        </div>
        <span class="apt-card__go" aria-hidden="true">${icon('arrow-right')}</span>
      </div>
    </div>
  </article>`;
}

/** Apply Search API results to rendered cards. */
export function applyPrices(root, search, results) {
  root.querySelectorAll('[data-apt]').forEach((card) => {
    const box = card.querySelector('[data-price]');
    if (!box) return;
    box.classList.remove('is-loading', 'is-unavailable');
    if (!results || !hasDates(search)) {
      if (box.dataset.fromHtml) box.innerHTML = box.dataset.fromHtml;
      return;
    }
    if (!box.dataset.fromHtml) box.dataset.fromHtml = box.innerHTML;
    const r = results.results?.[card.dataset.apt];
    const n = nightsBetween(search.arrival, search.departure);
    if (r?.available) {
      box.innerHTML = `<strong>${money(r.total, results.currency)}</strong><small>за ${nightsLabel(n)}, прямой тариф</small>`;
    } else {
      box.classList.add('is-unavailable');
      box.innerHTML = `<strong>${r?.reason === 'capacity' ? 'Не хватит мест для вашей группы' : 'Занято на эти даты'}</strong><small>Посмотрите другие даты или похожие апартаменты</small>`;
    }
  });
}

export function setPricesLoading(root) {
  root.querySelectorAll('[data-price]').forEach((box) => {
    if (!box.dataset.fromHtml) box.dataset.fromHtml = box.innerHTML;
    box.classList.add('is-loading');
  });
}

/** Delegated "copy link" for any [data-copy] button. Permanent link, no dates. */
let copyBound = false;
export function bindCopyLinks() {
  if (copyBound) return;
  copyBound = true;
  document.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-copy]');
    if (!btn) return;
    e.preventDefault();
    const url = new URL(btn.dataset.copy, location.origin).href;
    if (await copyText(url)) {
      btn.classList.add('is-copied');
      const tip = btn.querySelector('.tooltip');
      if (tip) tip.textContent = 'Ссылка скопирована';
      toast('Ссылка на апартамент скопирована');
      track('share', { method: 'copy_link', item_id: btn.closest('[data-apt]')?.dataset.apt });
      setTimeout(() => { btn.classList.remove('is-copied'); if (tip) tip.textContent = 'Скопировать ссылку'; }, 2000);
    }
  });
}
