import { initLayout } from '../ui/layout.js';
import { bindCopyLinks, cardHTML } from '../ui/cards.js';
import { getApartments, getBuildings } from '../core/api.js';
import { escapeHtml } from '../core/format.js';

(async function boot() {
  await initLayout();
  bindCopyLinks();
  const slug = location.pathname.split('/').filter(Boolean)[1];
  const [{ items }, data] = await Promise.all([getApartments(), getBuildings()]);
  const list = document.querySelector('[data-complex-list]');
  if (!slug) { // index: all complexes
    list.innerHTML = data.items.map((b) => {
      const n = items.filter((a) => a.building === b.id).length;
      return `<a class="complex-card" href="/complexes/${b.slug}/">
        ${b.photo ? `<img src="${escapeHtml(b.photo)}" alt="Корпус ${escapeHtml(b.name)}" loading="lazy" width="1200" height="896">` : ''}
        <div class="complex-card__body"><h2 class="h4">${escapeHtml(b.name)}</h2><p>${escapeHtml(b.fit)} · ${n} апарт. в каталоге</p></div>
      </a>`;
    }).join('');
    return;
  }
  const b = data.items.find((x) => x.slug === slug);
  if (!b) return;
  document.querySelector('[data-complex-title]').textContent = b.name;
  const hero = document.querySelector('[data-complex-hero]');
  if (hero && b.photo) { hero.innerHTML = `<img src="${escapeHtml(b.photo)}" alt="Корпус ${escapeHtml(b.name)}" width="1200" height="896">`; hero.hidden = false; }
  document.title = `${b.name}: апартаменты в Новом Гудаури | Gudapart`;
  list.innerHTML = items.filter((a) => a.building === b.id).map((a) => cardHTML(a, b)).join('');
})();
