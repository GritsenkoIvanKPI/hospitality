/**
 * Looping carousel of ALL published apartments (brief, Q4):
 * manual scrolling in a circle — after the last comes the first and vice versa;
 * arrows on desktop, native swipe on touch; no item limit.
 *
 * Technique: the list is rendered three times (clones aria-hidden + inert);
 * when the scroll settles inside a clone set we jump by one set width without animation.
 */
export function initCarousel(root, { count }) {
  const viewport = root.querySelector('[data-carousel-viewport]');
  const prev = root.querySelector('[data-carousel-prev]');
  const next = root.querySelector('[data-carousel-next]');
  const counter = root.querySelector('[data-carousel-count]');
  if (!viewport || !count) return;

  const items = () => [...viewport.children];
  const step = () => {
    const [a, b] = items();
    return b ? Math.abs(b.offsetLeft - a.offsetLeft) : viewport.clientWidth;
  };
  const setWidth = () => step() * count;
  const rtl = () => getComputedStyle(viewport).direction === 'rtl';
  const pos = () => Math.abs(viewport.scrollLeft);
  const setPos = (x) => { viewport.scrollLeft = rtl() ? -x : x; };

  // Jump by exactly one set width: the snap position stays aligned, so no visible move.
  const jumpTo = (x) => viewport.scrollTo({ left: rtl() ? -x : x, behavior: 'instant' });

  function normalize() {
    const w = setWidth();
    if (!w) return;
    const x = pos();
    if (x < w * 0.5) jumpTo(x + w);
    else if (x >= w * 1.5) jumpTo(x - w);
    updateCounter();
  }

  const progress = root.querySelector('.carousel__progress span');
  const perView = () => Math.max(1, Math.round(viewport.clientWidth / step()));

  function updateCounter() {
    const i = ((Math.round(pos() / step()) % count) + count) % count;
    const pv = Math.min(perView(), count);
    if (counter) {
      const last = ((i + pv - 1) % count) + 1;
      const pad = (n) => String(n).padStart(2, '0');
      counter.innerHTML = pv > 1 ? `<b>${pad(i + 1)}–${pad(last)}</b> из ${pad(count)}` : `<b>${pad(i + 1)}</b> из ${pad(count)}`;
    }
    if (progress) {
      progress.style.setProperty('--pages', count / pv);
      progress.style.setProperty('--page', i / pv);
    }
  }

  // start in the middle set
  requestAnimationFrame(() => { setPos(setWidth()); updateCounter(); });

  let t;
  const settle = () => { clearTimeout(t); t = setTimeout(normalize, 120); };
  if ('onscrollend' in window) viewport.addEventListener('scrollend', normalize);
  else viewport.addEventListener('scroll', settle, { passive: true });
  viewport.addEventListener('scroll', () => requestAnimationFrame(updateCounter), { passive: true });

  const go = (dir) => {
    const d = rtl() ? -dir : dir;
    viewport.scrollBy({ left: d * step() * Math.min(perView(), count), behavior: 'smooth' });
  };
  prev?.addEventListener('click', () => go(-1));
  next?.addEventListener('click', () => go(1));
  root.addEventListener('keydown', (e) => {
    if (e.target.closest('input, textarea')) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); go(rtl() ? -1 : 1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(rtl() ? 1 : -1); }
  });

  let rw;
  addEventListener('resize', () => { clearTimeout(rw); rw = setTimeout(() => { const i = Math.round(pos() / step()) % count; setPos(setWidth() + i * step()); }, 150); });
  new MutationObserver(() => requestAnimationFrame(() => setPos(setWidth()))).observe(document.documentElement, { attributes: true, attributeFilter: ['dir'] });
}

/** Render list ×3 for the loop. Clones stay clickable (swipe lands on them) but are
 *  hidden from screen readers and removed from the tab order. */
export function renderLoop(viewport, htmlList) {
  const set = htmlList.join('');
  viewport.innerHTML = set + set + set;
  const n = htmlList.length;
  [...viewport.children].forEach((el, i) => {
    if (i >= n && i < n * 2) return;
    el.setAttribute('aria-hidden', 'true');
    el.querySelectorAll('a, button').forEach((f) => f.setAttribute('tabindex', '-1'));
  });
}
