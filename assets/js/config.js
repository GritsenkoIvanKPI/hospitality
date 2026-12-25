/**
 * Site configuration — one place for every external system.
 * Secrets (Exely API keys) never live here: they stay server-side in api/config.php.
 */
export const CONFIG = {
  /**
   * HOME-ONLY MODE (launch phase): visitors can use only the homepage.
   * Internal links to other pages are intercepted (catalog links scroll to the apartments
   * slider, everything else shows a "coming soon" note); direct URLs are redirected to "/"
   * by .htaccess (block "HOME-ONLY MODE") and by serve.mjs locally.
   * To open the full site: set false here, remove the .htaccess block, run serve.mjs with HOME_ONLY=0.
   */
  homeOnly: true,

  locale: 'ru',
  intlLocale: 'ru-RU',
  currency: 'GEL',

  /** 9 languages (contract). Base content language: RU; others via AI translation at stage 2. */
  languages: [
    { code: 'ru', label: 'Русский' },
    { code: 'en', label: 'English' },
    { code: 'uk', label: 'Українська' },
    { code: 'ka', label: 'ქართული' },
    { code: 'de', label: 'Deutsch' },
    { code: 'pl', label: 'Polski' },
    { code: 'fr', label: 'Français' },
    { code: 'it', label: 'Italiano' },
    { code: 'he', label: 'עברית', rtl: true },
  ],

  /**
   * Data layer.
   * mode 'auto': try the PHP API first, fall back to static JSON in /data (local prototype, no PHP).
   * mode 'api' | 'static' force one of them.
   */
  data: {
    mode: 'auto',
    api: {
      apartments: '/api/apartments.php',
      search: '/api/search.php',
      settings: '/api/settings.php',
      lead: '/api/lead.php',
    },
    static: {
      apartments: '/data/apartments.json',
      buildings: '/data/buildings.json',
      settings: '/data/settings.json',
      reviews: '/data/reviews.json',
      faq: '/data/faq.json',
    },
  },

  /**
   * Exely booking engine (widget). Confirmed by Exely support:
   * — dates/guests can NOT be passed via URL, only room-type and special-offer;
   * — custom CSS is not possible, styling is done by Exely integrators from our style guide.
   */
  exely: {
    providerId: '502810',
    // From Exely admin → Integration → booking module code. Leave empty until received.
    contextId: '',
    loaderSrc: '',            // e.g. the integration loader URL from the module code
    bookingPath: '/booking/', // our page that hosts the module
    roomTypeParam: 'room-type',
    specialOfferParam: 'special-offer',
    // Guest account ("Мой кабинет"): Exely means only, no second account on Gudapart.
    cabinetPath: '/booking/?view=account',
    // Keys the module may leave in our localStorage/sessionStorage (to clear stale dates on a new search).
    // Hypothesis to verify on the live module: see docs/INTEGRATION.md → "Сброс дат".
    stateKeyPattern: /^(tl|travelline|exely|ibe)[-_.]/i,
  },

  analytics: {
    ga4MeasurementId: '',   // G-XXXXXXX (the same ID is set inside Exely for module events)
    metaPixelId: '',
    debug: false,
  },

  ai: {
    // AI Textura ready-made widget. Script URL / key come from their team.
    scriptSrc: '',
    widgetId: '',
  },

  search: {
    maxAdults: 12,
    maxChildren: 8,
    defaultAdults: 2,
    bookingHorizonDays: 365,
    storageKey: 'gp.search',
  },
};
