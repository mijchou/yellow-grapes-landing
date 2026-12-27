// Set the language before first paint. Only an explicit switch changes the stored choice.
(() => {
  const root = document.documentElement;
  const languages = root.dataset.languages.split(' ');
  const title = document.querySelector('title');
  const browser = /^zh/i.test(navigator.language) ? 'zh' : 'en';
  const shared = ['yellow', 'guides', 'events'].some(site => window.location.hostname === site + '.grapes.com.tw');

  function saveSharedLanguage(value) {
    if (!shared) return;
    try {
      document.cookie = `yg-lang=${value}; Domain=grapes.com.tw; Path=/; Max-Age=31536000; SameSite=Lax; Secure`;
    } catch { /* Local storage can still remember the choice on this site. */ }
  }

  function savedLanguage() {
    // A newer choice on another subdomain takes precedence over this site's copy.
    if (shared) {
      try {
        const match = document.cookie.match(/(?:^|;\s*)yg-lang=(zh|en)(?:;|$)/);
        if (match) return match[1];
      } catch { /* Cookies may be disabled. */ }
    }
    let local;
    try { local = localStorage.getItem('yg-lang'); } catch { /* Storage may be disabled. */ }
    if (local === 'zh' || local === 'en') {
      saveSharedLanguage(local); // Carry forward a choice made before the sites shared it.
      return local;
    }
  }

  let language = [savedLanguage(), browser, ...languages].find(key => languages.includes(key));

  function applyLanguage() {
    root.lang = language === 'zh' ? 'zh-Hant' : 'en';
    document.title = title.dataset[language];
  }

  function setupMapMarquee(marquee) {
    const wave = marquee.querySelector('.map-wave');
    const curve = wave.querySelector('path');
    const labels = wave.querySelector('tspan');
    const motion = wave.querySelector('animate');
    const button = marquee.querySelector('button');
    const preference = window.matchMedia('(prefers-reduced-motion: no-preference)');
    if (!motion.beginElement || !preference.addEventListener) return;

    const pixelsPerSecond = 18;
    let paused = false;
    let visible = true;

    function updatePlayback() {
      button.classList.toggle('is-paused', paused);
      button.setAttribute('aria-label', language === 'zh'
        ? (paused ? '繼續捲動關鍵字' : '暫停捲動關鍵字')
        : (paused ? 'Resume scrolling keywords' : 'Pause scrolling keywords'));
      if (paused || !visible || !preference.matches) wave.pauseAnimations();
      else wave.unpauseAnimations();
    }

    function draw() {
      marquee.classList.toggle('is-moving', preference.matches);
      updatePlayback();
      if (!preference.matches) return;

      const { width, height } = wave.getBoundingClientRect();
      const halfWave = Math.min(160, Math.max(110, width / 6));
      const segments = Math.ceil(width / halfWave);
      curve.setAttribute('d', `M0 ${height / 2} q${halfWave / 2} -16 ${halfWave} 0` +
        ` t${halfWave} 0`.repeat(segments));

      // Measure a complete cycle, including its trailing separator. Additional
      // copies cover even a viewport wider than the translated keyword list.
      const keywords = marquee.querySelector(`[data-lang="${language}"]`).textContent;
      const cycle = (keywords + '・').replaceAll('・', '　・　');
      labels.textContent = cycle;
      const length = labels.getComputedTextLength();
      if (!length) {
        marquee.classList.remove('is-moving');
        return;
      }
      labels.textContent = cycle.repeat(Math.ceil(curve.getTotalLength() / length) + 1);
      motion.setAttribute('from', -length);
      motion.setAttribute('to', 0);
      motion.setAttribute('dur', `${length / pixelsPerSecond}s`);
      motion.beginElement();
    }

    button.addEventListener('click', () => {
      paused = !paused;
      updatePlayback();
    });
    preference.addEventListener('change', draw);
    new ResizeObserver(draw).observe(marquee);
    if (window.IntersectionObserver) {
      new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        updatePlayback();
      }).observe(marquee);
    }
    document.fonts.ready.then(draw);
    return draw;
  }

  applyLanguage();
  document.addEventListener('DOMContentLoaded', () => {
    const homeHeader = document.querySelector('.home-header');
    function updateHeader() {
      homeHeader.classList.toggle('is-scrolled', window.scrollY > 0);
    }
    if (homeHeader) {
      updateHeader();
      window.addEventListener('scroll', updateHeader, { passive: true });
    }
    // Keep sticky galleries and menus below the header when navigation wraps.
    const header = document.querySelector('.has-store-badges .site-header');
    if (header && window.ResizeObserver) {
      new ResizeObserver(([entry]) => {
        root.style.setProperty('--header-offset', entry.contentRect.height + 'px');
      }).observe(header);
    }

    const toggle = document.getElementById('langToggle');
    const images = document.querySelectorAll('img[data-alt-zh]');
    const marquee = document.querySelector('.map-marquee');
    const drawMarquee = marquee && window.ResizeObserver && setupMapMarquee(marquee);
    function updateTranslations() {
      const toEnglish = language === 'zh';
      toggle.textContent = toEnglish ? 'EN' : '中';
      toggle.lang = toEnglish ? 'en' : 'zh-Hant';
      toggle.setAttribute('aria-label', toEnglish ? 'Switch to English' : '切換至繁體中文');
      for (const image of images) {
        image.dataset.altEn ||= image.alt;
        image.alt = language === 'zh' ? image.dataset.altZh : image.dataset.altEn;
      }
      drawMarquee?.();
    }

    updateTranslations();
    toggle.hidden = false;
    toggle.addEventListener('click', () => {
      language = language === 'zh' ? 'en' : 'zh';
      applyLanguage();
      updateTranslations();
      saveSharedLanguage(language);
      try { localStorage.setItem('yg-lang', language); } catch { /* Keep the in-page choice. */ }
    });
    window.addEventListener('pageshow', event => {
      if (homeHeader) updateHeader();
      if (!event.persisted) return;
      const saved = savedLanguage();
      if (saved === language || !languages.includes(saved)) return;
      language = saved;
      applyLanguage();
      updateTranslations();
    });

    // Preserve the direct links if deployment settings are unavailable.
    const ios = window.YELLOW_GRAPES_IOS_APP_STORE_URL;
    const android = window.YELLOW_GRAPES_ANDROID_PLAY_STORE_URL;
    if (ios?.startsWith('https://apps.apple.com/')) {
      for (const link of document.querySelectorAll('[data-store="ios"]')) link.href = ios;
    }
    if (android?.startsWith('https://play.google.com/store/apps/details?')) {
      for (const link of document.querySelectorAll('[data-store="android"]')) link.href = android;
    }

    // Some touch browsers wait until release to apply :active. Start feedback
    // on contact, but let the browser handle scrolling and link navigation.
    for (const link of document.querySelectorAll('.card-image, .card-title, .city-links a')) {
      link.addEventListener('pointerdown', event => {
        if (event.isPrimary && event.pointerType !== 'mouse') link.classList.add('is-pressed');
      });
      const release = () => link.classList.remove('is-pressed');
      link.addEventListener('pointerup', release);
      link.addEventListener('pointercancel', release);
      link.addEventListener('pointerleave', release);
    }

    // On phones the copy can enter view well before its image.
    const items = document.querySelectorAll('.feature-copy, .feature img');
    if (!items.length || !window.IntersectionObserver ||
        !window.matchMedia('(prefers-reduced-motion: no-preference)').matches) return;

    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.remove('is-pending');
        observer.unobserve(entry.target);
      }
    }, { rootMargin: '0px 0px -32px' });
    for (const item of items) {
      observer.observe(item);
      item.classList.add('is-pending');
    }
  });
})();
