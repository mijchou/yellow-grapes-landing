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
    function updateToggle() {
      const toEnglish = language === 'zh';
      toggle.textContent = toEnglish ? 'EN' : '中';
      toggle.lang = toEnglish ? 'en' : 'zh-Hant';
      toggle.setAttribute('aria-label', toEnglish ? 'Switch to English' : '切換至繁體中文');
    }

    updateToggle();
    toggle.hidden = false;
    toggle.addEventListener('click', () => {
      language = language === 'zh' ? 'en' : 'zh';
      applyLanguage();
      updateToggle();
      try { localStorage.setItem('yg-lang', language); } catch { /* Keep the in-page choice. */ }
    });

    // Preserve the direct links if deployment settings are unavailable.
    const ios = window.YELLOW_GRAPES_IOS_APP_STORE_URL;
    const android = window.YELLOW_GRAPES_ANDROID_PLAY_STORE_URL;
    const appleLink = document.querySelector('[data-store="ios"]');
    const playLink = document.querySelector('[data-store="android"]');
    if (appleLink && ios?.startsWith('https://apps.apple.com/')) appleLink.href = ios;
    if (playLink && android?.startsWith('https://play.google.com/store/apps/details?')) playLink.href = android;
  });
})();
