/**
 * Search form: dates (range calendar) + guests → catalog.
 * Progressive enhancement of a plain GET form to /apartments/.
 *
 * Usage: initSearch(formEl, { mode: 'navigate' | 'inline', onSubmit })
 */
import { CONFIG } from '../config.js';
import { getSearch, setSearch, resetSearch, catalogUrl, toISO, fromISO, nightsBetween, hasDates, onSearchChange } from '../core/state.js';
import { shortDate, monthTitle, nightsLabel, guestsLabel, icon } from '../core/format.js';
import { track } from '../core/analytics.js';

const isMobile = () => matchMedia('(max-width: 767px)').matches;

export function initSearch(form, { mode = 'navigate', onSubmit } = {}) {
  if (!form) return;
  const $ = (s) => form.querySelector(s);
  const fields = {
    arrival: $('[data-field="arrival"]'),
    departure: $('[data-field="departure"]'),
    guests: $('[data-field="guests"]'),
  };
  const values = {
    arrival: $('[data-value="arrival"]'),
    departure: $('[data-value="departure"]'),
    guests: $('[data-value="guests"]'),
  };
  const clearBtns = [...form.querySelectorAll('[data-clear-dates]')];
  const hidden = Object.fromEntries(['arrival', 'departure', 'adults', 'children'].map((n) => [n, form.querySelector(`input[name="${n}"]`)]));
  const resetLink = form.parentElement.querySelector('[data-search-reset]');

  /* Draft = what the user is editing; committed to state on submit. */
  let draft = getSearch();

  /* ---------- Scrim for mobile sheets ---------- */
  const scrim = document.createElement('div');
  scrim.className = 'scrim';
  document.body.append(scrim);

  /* ---------- Calendar popover ---------- */
  const cal = document.createElement('div');
  cal.className = 'popover popover--calendar';
  cal.setAttribute('role', 'dialog');
  cal.setAttribute('aria-label', 'Выбор дат');
  form.append(cal);

  const today = new Date(); today.setHours(0, 0, 0, 0);
  const maxDate = new Date(today); maxDate.setDate(maxDate.getDate() + CONFIG.search.bookingHorizonDays);
  let view = new Date((fromISO(draft.arrival) || today).getFullYear(), (fromISO(draft.arrival) || today).getMonth(), 1);
  let hover = null;

  const dows = Array.from({ length: 7 }, (_, i) =>
    new Intl.DateTimeFormat(CONFIG.intlLocale, { weekday: 'short' }).format(new Date(2024, 0, 1 + i)));

  function monthHTML(first) {
    const y = first.getFullYear(), m = first.getMonth();
    const days = new Date(y, m + 1, 0).getDate();
    const offset = (first.getDay() + 6) % 7; // Monday-first
    const start = draft.arrival, end = draft.departure || (draft.arrival && hover && hover > draft.arrival ? hover : null);
    let cells = dows.map((d) => `<span class="cal__dow">${d}</span>`).join('');
    for (let i = 0; i < offset; i++) cells += '<span class="cal__day is-empty"></span>';
    for (let d = 1; d <= days; d++) {
      const date = new Date(y, m, d);
      const iso = toISO(date);
      const disabled = date < today || date > maxDate;
      const cls = ['cal__day'];
      if (iso === toISO(today)) cls.push('is-today');
      if (iso === start) cls.push('is-start');
      if (iso === end) cls.push('is-end');
      if (start && end && iso >= start && iso <= end) cls.push('in-range');
      const label = new Intl.DateTimeFormat(CONFIG.intlLocale, { day: 'numeric', month: 'long', weekday: 'long' }).format(date);
      cells += `<button type="button" class="${cls.join(' ')}" data-date="${iso}" ${disabled ? 'disabled' : ''} aria-label="${label}" aria-pressed="${iso === start || iso === end}"><span>${d}</span></button>`;
    }
    return `<div class="cal__month"><div class="cal__title">${monthTitle(first)}</div><div class="cal__grid">${cells}</div></div>`;
  }

  function renderCal() {
    const next = new Date(view.getFullYear(), view.getMonth() + 1, 1);
    const prevDisabled = view <= new Date(today.getFullYear(), today.getMonth(), 1);
    const nextDisabled = next > maxDate;
    const n = nightsBetween(draft.arrival, draft.departure);
    const summary = draft.arrival
      ? `<strong>${shortDate(draft.arrival)} — ${draft.departure ? shortDate(draft.departure) : '…'}</strong>${n ? ` · ${nightsLabel(n)}` : ''}`
      : 'Выберите дату заезда';
    cal.innerHTML = `
      <div class="popover__sheet-head"><strong>Даты поездки</strong><button type="button" class="icon-btn icon-btn--sm" data-close aria-label="Закрыть">${icon('close')}</button></div>
      <div class="cal__nav">
        <button type="button" class="icon-btn" data-nav="-1" aria-label="Предыдущий месяц" ${prevDisabled ? 'disabled' : ''}>${icon('chevron-left')}</button>
        <button type="button" class="icon-btn" data-nav="1" aria-label="Следующий месяц" ${nextDisabled ? 'disabled' : ''}>${icon('chevron-right')}</button>
      </div>
      <div class="cal">${monthHTML(view)}${monthHTML(next)}</div>
      <div class="popover__foot">
        <span class="popover__summary" aria-live="polite">${summary}</span>
        <button type="button" class="btn btn--ghost btn--sm" data-cal-clear ${draft.arrival ? '' : 'disabled'}>Сбросить</button>
        <button type="button" class="btn btn--sm" data-close>Готово</button>
      </div>`;
  }

  cal.addEventListener('click', (e) => {
    e.stopPropagation();
    const nav = e.target.closest('[data-nav]');
    if (nav && !nav.disabled) { view = new Date(view.getFullYear(), view.getMonth() + Number(nav.dataset.nav), 1); renderCal(); return; }
    if (e.target.closest('[data-cal-clear]')) { draft.arrival = draft.departure = null; renderCal(); paint(); return; }
    if (e.target.closest('[data-close]')) { closeAll(); return; }
    const day = e.target.closest('[data-date]');
    if (!day || day.disabled) return;
    const iso = day.dataset.date;
    if (!draft.arrival || draft.departure || iso <= draft.arrival) {
      draft.arrival = iso; draft.departure = null;
    } else {
      draft.departure = iso;
    }
    hover = null;
    renderCal(); paint();
    const focusBtn = cal.querySelector(`[data-date="${iso}"]`);
    focusBtn?.focus({ preventScroll: true });
    if (draft.arrival && draft.departure && !isMobile()) setTimeout(() => open('guests'), 260);
  });
  cal.addEventListener('pointerover', (e) => {
    const day = e.target.closest('[data-date]');
    if (!day || !draft.arrival || draft.departure) return;
    if (hover !== day.dataset.date) { hover = day.dataset.date; renderCal(); }
  });

  /* ---------- Guests popover ---------- */
  const gp = document.createElement('div');
  gp.className = 'popover popover--guests';
  gp.setAttribute('role', 'dialog');
  gp.setAttribute('aria-label', 'Гости');
  form.append(gp);

  function renderGuests() {
    const row = (key, title, sub, min, max) => `
      <div class="guests-row">
        <div><strong>${title}</strong><small>${sub}</small></div>
        <div class="stepper">
          <button type="button" class="icon-btn" data-step="${key}" data-d="-1" aria-label="Меньше: ${title}" ${draft[key] <= min ? 'disabled' : ''}>${icon('minus')}</button>
          <output aria-live="polite">${draft[key]}</output>
          <button type="button" class="icon-btn" data-step="${key}" data-d="1" aria-label="Больше: ${title}" ${draft[key] >= max ? 'disabled' : ''}>${icon('plus')}</button>
        </div>
      </div>`;
    gp.innerHTML = `
      <div class="popover__sheet-head"><strong>Гости</strong><button type="button" class="icon-btn icon-btn--sm" data-close aria-label="Закрыть">${icon('close')}</button></div>
      ${row('adults', 'Взрослые', 'от 13 лет', 1, CONFIG.search.maxAdults)}
      ${row('children', 'Дети', 'до 12 лет', 0, CONFIG.search.maxChildren)}
      <p class="guests-note">Едете большой компанией? Подберём несколько апартаментов рядом: <a data-contact="whatsapp" data-track="contact" data-track-channel="whatsapp_group" target="_blank" rel="noopener">напишите нам</a>.</p>
      <div class="popover__foot"><span class="popover__summary">${guestsLabel(draft.adults, draft.children)}</span><button type="button" class="btn btn--sm" data-close>Готово</button></div>`;
    const wa = document.querySelector('.site-header [data-contact="whatsapp"]');
    if (wa?.href) gp.querySelector('[data-contact]').href = wa.href;
  }
  gp.addEventListener('click', (e) => {
    e.stopPropagation();
    if (e.target.closest('[data-close]')) { closeAll(); return; }
    const b = e.target.closest('[data-step]');
    if (!b || b.disabled) return;
    const key = b.dataset.step;
    draft[key] += Number(b.dataset.d);
    renderGuests(); paint();
    gp.querySelector(`[data-step="${key}"][data-d="${b.dataset.d}"]`)?.focus({ preventScroll: true });
  });

  /* ---------- Open / close ---------- */
  let current = null;
  function open(which) {
    closeAll(false);
    current = which;
    const pop = which === 'guests' ? gp : cal;
    if (which === 'guests') renderGuests(); else renderCal();
    pop.classList.add('is-open');
    const trigger = which === 'guests' ? fields.guests : (which === 'departure' && draft.arrival ? fields.departure : fields.arrival);
    trigger.setAttribute('aria-expanded', 'true');
    if (isMobile()) { scrim.classList.add('is-open'); document.body.classList.add('is-locked'); }
    else place(pop);
  }

  /* Desktop placement: below if it fits, above if there is room, else scroll so it fits below. */
  const GAP = 10, MARGIN = 16;
  function place(pop) {
    pop.classList.remove('popover--up');
    const h = pop.offsetHeight;
    const r = form.getBoundingClientRect();
    const headerBottom = document.querySelector('.site-header')?.getBoundingClientRect().bottom || 0;
    const below = innerHeight - r.bottom - GAP - MARGIN;
    const above = r.top - headerBottom - GAP - MARGIN;
    if (h <= below) return;
    if (h <= above) { pop.classList.add('popover--up'); return; }
    // Not enough room either way: bring the form near the top so the popover is fully visible
    const delta = Math.min(r.top - headerBottom - MARGIN, h - below);
    if (delta > 0) scrollBy({ top: delta, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
  addEventListener('resize', () => {
    if (!current || isMobile()) return;
    place(current === 'guests' ? gp : cal);
  });
  function closeAll(restoreFocus = true) {
    if (!current && !cal.classList.contains('is-open') && !gp.classList.contains('is-open')) return;
    const was = current;
    current = null;
    [cal, gp].forEach((p) => p.classList.remove('is-open'));
    Object.values(fields).forEach((f) => f.setAttribute('aria-expanded', 'false'));
    scrim.classList.remove('is-open');
    document.body.classList.remove('is-locked');
    if (restoreFocus && was) (was === 'guests' ? fields.guests : fields.arrival).focus({ preventScroll: true });
  }
  fields.arrival.addEventListener('click', (e) => { e.stopPropagation(); current === 'arrival' ? closeAll() : open('arrival'); });
  fields.departure.addEventListener('click', (e) => { e.stopPropagation(); current === 'departure' ? closeAll() : open('departure'); });
  fields.guests.addEventListener('click', (e) => { e.stopPropagation(); current === 'guests' ? closeAll() : open('guests'); });
  scrim.addEventListener('click', () => closeAll());
  document.addEventListener('click', (e) => { if (current && !form.contains(e.target)) closeAll(false); });
  form.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeAll(); });

  clearBtns.forEach((b) => b.addEventListener('click', (e) => {
    e.stopPropagation();
    draft.arrival = draft.departure = null;
    setSearch({ arrival: null, departure: null });
    paint();
    if (cal.classList.contains('is-open')) renderCal();
    track('search_clear_dates');
  }));

  /* ---------- Paint field values ---------- */
  function paint() {
    const set = (el, text, placeholder) => {
      el.textContent = text || placeholder;
      el.classList.toggle('is-placeholder', !text);
    };
    // short placeholder on narrow phones so it never gets cut with an ellipsis
    const ph = matchMedia('(max-width: 400px)').matches ? 'Выбрать' : 'Выберите дату';
    set(values.arrival, draft.arrival && shortDate(draft.arrival), ph);
    set(values.departure, draft.departure && shortDate(draft.departure), ph);
    set(values.guests, guestsLabel(draft.adults, draft.children));
    clearBtns.forEach((b) => { b.hidden = !draft.arrival; });
    hidden.arrival.value = draft.arrival || '';
    hidden.departure.value = draft.departure || '';
    hidden.adults.value = draft.adults;
    hidden.children.value = draft.children;
    const dirty = draft.arrival || draft.departure || draft.adults !== CONFIG.search.defaultAdults || draft.children || draft.type;
    if (resetLink) resetLink.hidden = !dirty;
  }

  /* ---------- Submit ---------- */
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!draft.arrival || !draft.departure) { open(draft.arrival ? 'departure' : 'arrival'); return; }
    const s = setSearch({ ...draft });
    closeAll(false);
    track('search', { arrival: s.arrival, departure: s.departure, nights: nightsBetween(s.arrival, s.departure), adults: s.adults, children: s.children });
    if (mode === 'inline' && onSubmit) onSubmit(s);
    else if (CONFIG.homeOnly && document.querySelector('[data-apartments]')) {
      // home-only mode: the homepage slider shows availability and prices for these dates
      document.querySelector('[data-apartments]').scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else location.href = catalogUrl(s);
  });

  resetLink?.addEventListener('click', (e) => {
    e.preventDefault();
    draft = resetSearch();
    closeAll(false);
    paint();
    track('search_reset');
    if (mode === 'inline' && onSubmit) onSubmit(draft);
  });

  // External focus request (mobile quick bar, CTA buttons)
  document.addEventListener('gp:focus-search', () => {
    form.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => open(draft.arrival && !draft.departure ? 'departure' : 'arrival'), isMobile() ? 120 : 420);
  });

  onSearchChange((s) => { draft = { ...s }; paint(); });
  paint();
}
