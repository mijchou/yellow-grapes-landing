// Set the language before first paint. Only an explicit switch changes the stored choice.
(() => {
  const root = document.documentElement;
  const languages = root.dataset.languages.split(' ');
  const title = document.querySelector('title');
  const browser = /^zh/i.test(navigator.language) ? 'zh' : 'en';
  let saved;
  try { saved = localStorage.getItem('yg-lang'); } catch { /* Storage may be disabled. */ }

  let language = [saved, browser, ...languages].find(key => languages.includes(key));

  function applyLanguage() {
    root.lang = language === 'zh' ? 'zh-Hant' : 'en';
    document.title = title.dataset[language];
  }

  applyLanguage();
  document.addEventListener('DOMContentLoaded', () => {
    const toggle = document.getElementById('langToggle');
    const images = document.querySelectorAll('img[data-alt-zh]');
    function updateTranslations() {
      const toEnglish = language === 'zh';
      toggle.textContent = toEnglish ? 'EN' : '中';
      toggle.lang = toEnglish ? 'en' : 'zh-Hant';
      toggle.setAttribute('aria-label', toEnglish ? 'Switch to English' : '切換至繁體中文');
      for (const image of images) {
        image.dataset.altEn ||= image.alt;
        image.alt = language === 'zh' ? image.dataset.altZh : image.dataset.altEn;
      }
    }

    updateTranslations();
    toggle.hidden = false;
    toggle.addEventListener('click', () => {
      language = language === 'zh' ? 'en' : 'zh';
      applyLanguage();
      updateTranslations();
      try { localStorage.setItem('yg-lang', language); } catch { /* Keep the in-page choice. */ }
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
    for (const link of document.querySelectorAll('.card-image, .card-title')) {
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
