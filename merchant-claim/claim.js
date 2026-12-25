'use strict';

(() => {
  const nav = document.querySelector('.claim-nav');
  const toggle = nav.querySelector('button');
  const links = [...nav.querySelectorAll('a')];
  const sections = links.map(link => document.querySelector(link.hash));
  const mobile = matchMedia('(max-width: 47.999rem)');
  let current = 0;

  function setMenu(open) {
    toggle.setAttribute('aria-expanded', String(open));
  }

  toggle.hidden = false;
  toggle.addEventListener('click', () => setMenu(toggle.getAttribute('aria-expanded') !== 'true'));
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
      setMenu(false);
      toggle.focus();
    }
  });
  nav.addEventListener('focusout', event => {
    if (event.relatedTarget && !nav.contains(event.relatedTarget)) setMenu(false);
  });
  document.addEventListener('pointerdown', event => {
    if (!nav.contains(event.target)) setMenu(false);
  });
  nav.querySelector('#claim-links').addEventListener('click', () => setMenu(false));
  mobile.addEventListener('change', () => setMenu(false));

  function updateSection() {
    const boundary = nav.getBoundingClientRect().bottom + innerHeight * .18;
    let next = 0;
    sections.forEach((section, i) => {
      if (section.getBoundingClientRect().top <= boundary) next = i;
    });
    if (next === current) return;
    links[current].removeAttribute('aria-current');
    current = next;
    const link = links[current];
    link.setAttribute('aria-current', 'location');
    toggle.querySelector('.claim-number').textContent =
      link.querySelector('.claim-number').textContent + ' / ' + String(links.length).padStart(2, '0');
    toggle.querySelector('.claim-active').replaceChildren(
      ...Array.from(link.querySelectorAll('[data-lang]'), span => span.cloneNode(true)),
    );
  }

  // Preserve the reader's vertical position when the translated text reflows.
  document.getElementById('langToggle').addEventListener('click', () => {
    const section = sections[current];
    const top = section.getBoundingClientRect().top;
    requestAnimationFrame(() => {
      window.scrollBy({ top: section.getBoundingClientRect().top - top, behavior: 'instant' });
    });
  }, true);

  window.addEventListener('scroll', updateSection, { passive: true });
  window.addEventListener('resize', updateSection);
  window.addEventListener('pageshow', updateSection);
  updateSection();

  for (const gallery of document.querySelectorAll('.claim-gallery')) {
    const controls = gallery.parentElement.querySelector('.claim-controls');
    const [back, forward] = controls.querySelectorAll('button');
    const count = controls.querySelector('.claim-count');
    const slides = [...gallery.children];
    const last = slides.length - 1;
    let active = 0;
    slides[0].classList.add('is-current');

    function target(index) {
      const slide = slides[index];
      return slide.offsetLeft + (slide.clientWidth - gallery.clientWidth) / 2;
    }

    // The end images snap to the gutters. The others snap to the centre.
    function sync() {
      if (!mobile.matches) return;
      const x = gallery.scrollLeft;
      let next = 0;
      if (x >= gallery.scrollWidth - gallery.clientWidth - 1) next = last;
      else if (x > 1) next = Math.round((x - target(0)) / (target(1) - target(0)));
      if (active === next) return;
      slides[active].classList.remove('is-current');
      active = next;
      slides[active].classList.add('is-current');
      count.textContent = active + 1;
      back.disabled = active === 0;
      forward.disabled = active === last;
    }

    function move(step) {
      const next = Math.max(0, Math.min(last, active + step));
      gallery.scrollTo({ left: target(next) });
    }

    back.addEventListener('click', () => move(-1));
    forward.addEventListener('click', () => move(1));
    gallery.addEventListener('scroll', sync, { passive: true });
    gallery.addEventListener('keydown', event => {
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        move(event.key === 'ArrowLeft' ? -1 : 1);
      }
    });
    function onResize() {
      gallery.tabIndex = mobile.matches ? 0 : -1;
      if (mobile.matches) gallery.scrollTo({ left: target(active), behavior: 'instant' });
    }
    controls.hidden = false;
    window.addEventListener('resize', onResize);
    sync();
    onResize();
  }
})();
