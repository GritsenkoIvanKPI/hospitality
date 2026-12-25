import { initLayout } from '../ui/layout.js';
import { mountBookingModule } from '../core/exely.js';
import { getSearch, hasDates } from '../core/state.js';
import { shortDate, guestsLabel } from '../core/format.js';

(async function boot() {
  await initLayout();
  const s = getSearch();
  const rem = document.querySelector('[data-reminder]');
  if (hasDates(s)) {
    rem.hidden = false;
    rem.querySelector('span').textContent = `Ваши даты: ${shortDate(s.arrival)} — ${shortDate(s.departure)}, ${guestsLabel(s.adults, s.children)}. Выберите их в модуле ниже.`;
  }
  const account = new URLSearchParams(location.search).get('view') === 'account';
  document.querySelector('[data-booking-title]').textContent = account ? 'Мой кабинет' : 'Бронирование';
  mountBookingModule(document.getElementById('tl-booking-form'));
})();
