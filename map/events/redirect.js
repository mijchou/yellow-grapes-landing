// A verified app link opens the app before this web fallback runs.
// Use replace so Back returns to the calendar instead of looping through the store.
document.addEventListener('DOMContentLoaded', () => {
  const ios = /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const store = ios ? 'ios' : /Android/i.test(navigator.userAgent) ? 'android' : null;
  if (store) location.replace(document.querySelector('#download [data-store="' + store + '"]').href);
});
