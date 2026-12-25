import { initLayout } from '../ui/layout.js';
import { initSearch } from '../ui/search.js';
import { cardHTML, applyPrices, setPricesLoading, bindCopyLinks } from '../ui/cards.js';
import { getApartments, getBuildings, searchAvailability } from '../core/api.js';
import { getSearch, setSearch, hasDates, onSearchChange, toQuery } from '../core/state.js';
import { TYPE_LABEL, plural, shortDate, nightsLabel } from '../core/format.js';
import { nightsBetween } from '../core/state.js';
import { track } from '../core/analytics.js';

const TYPES = ['studio', '1br', '2br']; // 'cottage' appears automatically when such a unit is published

(async function boot() {
  await initLayout();
  bindCopyLinks();
  const [{ items }, { items: buildings }] = await Promise.all([getApartments(), getBuildings()]);
  const byId = Object.fromEntries(buildings.map((b) => [b.id, b]));
  const grid = document.querySelector('[data-catalog-grid]');
  const filters = document.querySelector('[data-type-filters]');
  const summary = document.querySelector('[data-catalog-summary]');
  const types = [...TYPES, ...(items.some((a) => a.type === 'cottage') ? ['cottage'] : [])];

  async function render(s) {
    history.replaceState(null, '', location.pathname + toQuery(s)); // URL = shareable search, back button keeps it
    filters.innerHTML = [`<button type="button" class="filter-chip" data-type="" aria-pressed="${!s.type}">Все <small>${items.length}</small></button>`]
      .concat(types.map((t) => `<button type="button" class="filter-chip" data-type="${t}" aria-pressed="${s.type === t}">${TYPE_LABEL[t]} <small>${items.filter((a) => a.type === t).length}</small></button>`)).join('');

    let list = items.filter((a) => !s.type || a.type === s.type);
    grid.innerHTML = list.map((a, i) => cardHTML(a, byId[a.building], { eager: i < 3 })).join('');
    let text = `${list.length} ${plural(list.length, ['апартамент', 'апартамента', 'апартаментов'])}`;
    if (hasDates(s)) {
      setPricesLoading(grid);
      const res = await searchAvailability(s);
      // available first, then the rest (still visible, marked as booked)
      const order = (id) => (res.results[id]?.available ? 0 : 1);
      [...grid.children].sort((a, b) => order(a.dataset.apt) - order(b.dataset.apt)).forEach((el) => grid.append(el));
      applyPrices(grid, s, res);
      const free = list.filter((a) => res.results[a.id]?.available).length;
      text = `Свободно ${free} из ${list.length} на ${shortDate(s.arrival)} — ${shortDate(s.departure)}, ${nightsLabel(nightsBetween(s.arrival, s.departure))}`;
    }
    summary.innerHTML = `<span>${text}</span>`;
    if (!list.length) grid.innerHTML = '<div class="catalog__empty">Таких апартаментов пока нет. Снимите фильтр или напишите нам.</div>';
    track('view_item_list', { item_list_id: 'catalog', items: list.length, type: s.type || 'all' });
  }

  filters.addEventListener('click', (e) => {
    const b = e.target.closest('[data-type]');
    if (b) setSearch({ type: b.dataset.type || null });
  });
  initSearch(document.querySelector('[data-search]'), { mode: 'inline', onSubmit: () => {} });
  onSearchChange(render);
  render(getSearch());
})();
