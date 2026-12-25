/* Apartment page. Opened by a permanent link /apartments/<slug>/ — works without login,
   in a fresh browser, without dates from a previous search. */
import { initLayout } from '../ui/layout.js';
import { bindCopyLinks, cardHTML } from '../ui/cards.js';
import { getApartments, getBuildings, searchAvailability } from '../core/api.js';
import { getSearch, hasDates, buildApartmentUrl, nightsBetween } from '../core/state.js';
import { bookingUrl } from '../core/exely.js';
import { money, nightsLabel, shortDate, guestsLabel, escapeHtml, icon, TYPE_LABEL } from '../core/format.js';
import { track } from '../core/analytics.js';

(async function boot() {
  await initLayout();
  bindCopyLinks();
  const slug = decodeURIComponent(location.pathname.split('/').filter(Boolean)[1] || new URLSearchParams(location.search).get('slug') || '');
  const [{ items }, { items: buildings }] = await Promise.all([getApartments(), getBuildings()]);
  const apt = items.find((a) => a.slug === slug);
  const root = document.querySelector('[data-apartment]');
  if (!apt) { root.innerHTML = '<div class="catalog__empty">Апартамент не найден или снят с публикации. <a class="link-arrow" href="/apartments/">Все апартаменты</a></div>'; return; }
  const b = buildings.find((x) => x.id === apt.building);
  document.title = `${apt.title}, ${b?.name} №${apt.number} | Gudapart`;
  track('select_item', { item_id: apt.id });
  const s = getSearch();
  let priceHTML = `<strong>от ${money(apt.priceFrom)}</strong><small>за ночь, прямой тариф</small>`;
  if (hasDates(s)) {
    const r = (await searchAvailability(s)).results[apt.id];
    priceHTML = r?.available
      ? `<strong>${money(r.total)}</strong><small>за ${nightsLabel(nightsBetween(s.arrival, s.departure))}, прямой тариф</small>`
      : '<strong>Занято</strong><small>на выбранные даты, посмотрите похожие ниже</small>';
  }
  root.innerHTML = `
    <div>
      <div class="apt-page__gallery"><img src="${apt.photos[0]}" alt="${escapeHtml(apt.title)}"></div>
      <dl class="apt-page__specs">
        <div class="spec"><dt>Корпус</dt><dd><a href="/complexes/${b?.slug}/">${escapeHtml(b?.name || '')}</a></dd></div>
        <div class="spec"><dt>Тип</dt><dd>${TYPE_LABEL[apt.type]}</dd></div>
        <div class="spec"><dt>Гостей</dt><dd>до ${apt.maxGuests}</dd></div>
        <div class="spec"><dt>Кровати</dt><dd>${escapeHtml(apt.beds)}</dd></div>
        <div class="spec"><dt>Площадь</dt><dd>${apt.area} м²</dd></div>
        <div class="spec"><dt>Этаж</dt><dd>${apt.floor}</dd></div>
      </dl>
      <p class="muted">Здесь будут: галерея и видеообзор, описание и оснащение из Exely, расположение на карте, правила проживания и условия отмены (из системы, не вручную), похожие апартаменты.</p>
    </div>
    <aside class="book-card">
      <span class="tag apt-card__building">${icon('building', 'icon--sm')}${escapeHtml(b?.name || '')} · №${escapeHtml(apt.number)}</span>
      <h1 class="h3">${escapeHtml(apt.title)}</h1>
      <div class="book-card__price">${priceHTML}</div>
      ${hasDates(s) ? `<div class="book-card__dates">${shortDate(s.arrival)} — ${shortDate(s.departure)} · ${guestsLabel(s.adults, s.children)}</div>` : ''}
      <a class="btn btn--accent btn--lg btn--block" href="${bookingUrl({ roomTypeId: apt.exelyRoomTypeId })}" data-track="begin_checkout" data-track-item="${apt.id}">Забронировать</a>
      <div class="book-card__row">
        <button type="button" class="btn btn--ghost btn--sm" data-copy="${buildApartmentUrl(apt.slug)}">${icon('link', 'icon--sm')} Скопировать ссылку</button>
        <a class="btn btn--whatsapp btn--sm" data-contact="whatsapp" target="_blank" rel="noopener" data-track="contact" data-track-channel="whatsapp_apartment">${icon('whatsapp', 'icon--sm')} Спросить</a>
      </div>
      <p class="book-card__note">Прямой тариф: условия, предоплата и правила отмены видны в модуле бронирования до оплаты. Даты нужно будет выбрать в модуле Exely ещё раз: передать их автоматически система пока не позволяет.</p>
    </aside>`;
  const wa = document.querySelector('.site-header [data-contact="whatsapp"]');
  if (wa?.href) root.querySelector('[data-contact]').href = wa.href;
  const similar = items.filter((a) => a.id !== apt.id && (a.type === apt.type || a.building === apt.building)).slice(0, 3);
  document.querySelector('[data-similar]').innerHTML = similar.map((a) => cardHTML(a, buildings.find((x) => x.id === a.building))).join('');
})();
