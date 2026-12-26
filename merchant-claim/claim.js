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
    const desktopShots = gallery.id === 'web-images' ? [...gallery.querySelectorAll('figure')] : [];
    let active = 0;
    let stops = [];
    slides[0].classList.add('is-current');

    function sync() {
      const x = gallery.scrollLeft;
      back.disabled = x <= 1;
      forward.disabled = x >= gallery.scrollWidth - gallery.clientWidth - 1;
      if (!mobile.matches) return;
      const next = stops.reduce((best, stop, i) =>
        Math.abs(stop - x) < Math.abs(stops[best] - x) ? i : best, 0);
      if (active === next) return;
      slides[active].classList.remove('is-current');
      active = next;
      slides[active].classList.add('is-current');
      count.textContent = active + 1;
    }

    function move(step) {
      const x = gallery.scrollLeft;
      const next = step > 0 ? stops.find(stop => stop > x + 1) : stops.findLast(stop => stop < x - 1);
      if (next !== undefined) gallery.scrollTo({ left: next });
    }

    back.addEventListener('click', () => move(-1));
    forward.addEventListener('click', () => move(1));
    gallery.addEventListener('scroll', sync, { passive: true });
    gallery.addEventListener('keydown', event => {
      if (stops.length && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
        event.preventDefault();
        move(event.key === 'ArrowLeft' ? -1 : 1);
      }
    });
    function onResize() {
      // Match the CSS snap points. Desktop reveals the next full screenshot
      // at the right edge. Several images may already fit at the first stop.
      const items = mobile.matches ? slides : desktopShots;
      const max = gallery.scrollWidth - gallery.clientWidth;
      stops = items.map(item => {
        const delta = item.clientWidth - gallery.clientWidth;
        const x = item.offsetLeft + (mobile.matches ? delta / 2 : delta);
        return Math.max(0, Math.min(max, x));
      });
      gallery.tabIndex = items.length ? 0 : -1;
      if (mobile.matches) gallery.scrollTo({ left: stops[active], behavior: 'instant' });
      sync();
    }
    controls.hidden = false;
    window.addEventListener('resize', onResize);
    onResize();
  }

  const viewer = document.getElementById('portal-viewer');
  if (!viewer?.showModal) return;
  const canvas = viewer.querySelector('.portal-canvas');
  const zoomIn = viewer.querySelector('#portal-in');
  const zoomOut = viewer.querySelector('#portal-out');
  const photo = new Image();
  canvas.append(photo);
  const pointers = new Map();
  let opener;
  let scale = 1, x = 0, y = 0;

  // Keep the image within reach at every zoom level, including after rotation.
  function render() {
    const limitX = Math.max(0, (photo.offsetWidth * scale - canvas.clientWidth) / 2);
    const limitY = Math.max(0, (photo.offsetHeight * scale - canvas.clientHeight) / 2);
    x = Math.max(-limitX, Math.min(limitX, x));
    y = Math.max(-limitY, Math.min(limitY, y));
    photo.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
    canvas.classList.toggle('is-zoomed', scale > 1);
    zoomOut.disabled = scale === 1;
    zoomIn.disabled = scale === 6;
  }

  function zoom(factor, focusX = 0, focusY = 0) {
    const next = Math.max(1, Math.min(6, scale * factor));
    x = focusX + (x - focusX) * next / scale;
    y = focusY + (y - focusY) * next / scale;
    scale = next;
    render();
  }

  for (const link of document.querySelectorAll('.portal-preview')) {
    link.addEventListener('click', event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      opener = link;
      const caption = link.closest('figure').querySelector('figcaption');
      const translated = selector => Array.from(caption.querySelectorAll(selector), span => span.cloneNode(true));
      viewer.querySelector('#portal-title').replaceChildren(...translated('strong > span'));
      viewer.querySelector('#portal-description').replaceChildren(...translated('p > span'));
      photo.alt = link.querySelector('img').alt;
      photo.src = link.href;
      scale = 1;
      x = y = 0;
      viewer.showModal();
      render();
    });
  }
  viewer.querySelector('#portal-close').onclick = () => viewer.close();
  viewer.onclose = () => {
    pointers.clear();
    opener.focus({ preventScroll: true });
  };
  zoomIn.onclick = () => zoom(1.5);
  zoomOut.onclick = () => zoom(1 / 1.5);
  viewer.onkeydown = event => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    switch (event.key) {
      case '+': case '=': return zoom(1.5);
      case '-': return zoom(1 / 1.5);
      case 'ArrowLeft': x += 60; break;
      case 'ArrowRight': x -= 60; break;
      case 'ArrowUp': y += 60; break;
      case 'ArrowDown': y -= 60; break;
      default: return;
    }
    event.preventDefault();
    render();
  };
  new ResizeObserver(render).observe(canvas);

  // A drag moves the image. During a pinch the other finger anchors the zoom.
  canvas.onpointerdown = event => {
    if (event.button !== 0 || pointers.size >= 2) return;
    canvas.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, event);
  };
  canvas.onlostpointercapture = event => pointers.delete(event.pointerId);
  canvas.onpointermove = event => {
    const previous = pointers.get(event.pointerId);
    if (!previous) return;
    pointers.set(event.pointerId, event);
    if (pointers.size === 1) {
      x += event.clientX - previous.clientX;
      y += event.clientY - previous.clientY;
      render();
      return;
    }
    const anchor = [...pointers.values()].find(point => point !== event);
    const distance = point => Math.hypot(point.clientX - anchor.clientX, point.clientY - anchor.clientY);
    const box = canvas.getBoundingClientRect();
    zoom(distance(event) / Math.max(1, distance(previous)),
      anchor.clientX - box.left - box.width / 2, anchor.clientY - box.top - box.height / 2);
  };
})();
