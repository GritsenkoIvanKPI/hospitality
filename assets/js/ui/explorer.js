/**
 * Buildings explorer (homepage): tabs with buildings → a panel with the building's photo,
 * who it suits, real numbers from the catalog and its apartments.
 * ARIA tabs: arrow keys move between buildings, hover/click/focus switch the panel.
 */
import { buildApartmentUrl } from '../core/state.js';
import { money, plural, escapeHtml, icon, TYPE_LABEL } from '../core/format.js';
import { track } from '../core/analytics.js';

const aptWord = (n) => plural(n, ['апартамент', 'апартамента', 'апартаментов']);

export function renderExplorer(root, { buildings, items }) {
  const tabs = root.querySelector('[data-ex-tabs]');
  const panel = root.querySelector('[data-ex-panel]');
  if (!tabs || !panel) return;

  const byB = Object.fromEntries(buildings.map((b) => [b.id, items.filter((a) => a.building === b.id)]));
  // buildings with apartments first, keep original order otherwise
  const list = [...buildings].sort((a, b) => (byB[b.id].length > 0) - (byB[a.id].length > 0));

  tabs.innerHTML = list.map((b, i) => {
    const n = byB[b.id].length;
    return `
    <button type="button" class="ex-tab" role="tab" id="ex-tab-${b.id}" aria-controls="ex-panel" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}" data-b="${b.id}">
      <span class="ex-tab__name">${escapeHtml(b.name)}</span>
      <span class="ex-tab__sub">${n ? `${n} ${aptWord(n)}` : 'скоро в каталоге'}</span>
    </button>`;
  }).join('');

  // photo layer: one <img> per building, cross-faded
  const media = panel.querySelector('[data-ex-media]');
  media.innerHTML = list.map((b) => {
    const src = b.photo || byB[b.id][0]?.photos?.[0] || '/assets/img/generated/hero-gudauri.jpg';
    return `<img src="${escapeHtml(src)}" alt="" data-b="${b.id}" loading="lazy" decoding="async" width="1200" height="896">`;
  }).join('');
  const body = panel.querySelector('[data-ex-body]');

  let current = null;
  function show(id, { focus = false } = {}) {
    if (id === current) return;
    current = id;
    const b = list.find((x) => x.id === id);
    const apts = byB[id];
    tabs.querySelectorAll('[role="tab"]').forEach((t) => {
      const on = t.dataset.b === id;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      if (on && focus) t.focus();
      // mobile: tabs are a horizontal row → keep the active one visible (never scrolls the page)
      if (on && tabs.scrollWidth > tabs.clientWidth) {
        tabs.scrollTo({ left: t.offsetLeft - tabs.offsetLeft - 16, behavior: 'smooth' });
      }
    });
    panel.setAttribute('aria-labelledby', `ex-tab-${id}`);
    media.querySelectorAll('img').forEach((img) => img.classList.toggle('is-active', img.dataset.b === id));

    const from = apts.length ? Math.min(...apts.map((a) => a.priceFrom)) : null;
    const types = [...new Set(apts.map((a) => TYPE_LABEL[a.type]))].join(', ');
    const maxGuests = apts.length ? Math.max(...apts.map((a) => a.maxGuests)) : null;
    body.innerHTML = `
      <div class="ex-head">
        <h3 class="h3">${escapeHtml(b.name)}</h3>
        <p class="ex-fit">${escapeHtml(b.fit)}</p>
      </div>
      ${apts.length ? `
      <dl class="ex-stats">
        <div><dt>В каталоге</dt><dd>${apts.length} ${aptWord(apts.length)}</dd></div>
        <div><dt>Цена</dt><dd>от ${money(from)}<small> / ночь</small></dd></div>
        <div><dt>Форматы</dt><dd>${types}, до ${maxGuests} гостей</dd></div>
      </dl>
      <ul class="ex-apts">
        ${apts.slice(0, 3).map((a) => `
        <li><a class="ex-apt" href="${buildApartmentUrl(a.slug)}" data-track="select_item" data-track-item="${escapeHtml(a.id)}">
          <img src="${escapeHtml(a.photos[0])}" alt="" loading="lazy" width="120" height="90">
          <span class="ex-apt__text"><strong>${escapeHtml(a.title)}</strong><span>№${escapeHtml(a.number)} · ${TYPE_LABEL[a.type]} · до ${a.maxGuests} гостей</span></span>
          <span class="ex-apt__price">от ${money(a.priceFrom)}</span>
        </a></li>`).join('')}
      </ul>` : '<p class="ex-empty">Апартаменты в этом корпусе скоро появятся в каталоге. Напишите нам, если хотите жить именно здесь.</p>'}
      <div class="ex-actions">
        <a class="btn" href="/complexes/${escapeHtml(b.slug)}/">О корпусе ${escapeHtml(b.name)} ${icon('arrow-right', 'icon--move')}</a>
        <a class="link-arrow" href="/complexes/">Все комплексы ${icon('arrow-right')}</a>
      </div>`;
    body.classList.remove('is-in');
    requestAnimationFrame(() => requestAnimationFrame(() => body.classList.add('is-in')));
  }

  tabs.addEventListener('click', (e) => {
    const t = e.target.closest('[data-b]');
    if (!t) return;
    show(t.dataset.b);
    track('select_building', { building: t.dataset.b });
  });
  // desktop: hover previews the building
  tabs.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse') return;
    const t = e.target.closest('[data-b]');
    if (t) show(t.dataset.b);
  });
  tabs.addEventListener('keydown', (e) => {
    const keys = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };
    if (!(e.key in keys) && e.key !== 'Home' && e.key !== 'End') return;
    e.preventDefault();
    const ids = list.map((b) => b.id);
    let i = ids.indexOf(current);
    if (e.key === 'Home') i = 0;
    else if (e.key === 'End') i = ids.length - 1;
    else {
      const rtl = getComputedStyle(tabs).direction === 'rtl' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight');
      i = (i + keys[e.key] * (rtl ? -1 : 1) + ids.length) % ids.length;
    }
    show(ids[i], { focus: true });
  });

  show(list[0].id);
}
