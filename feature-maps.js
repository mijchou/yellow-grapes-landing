// Keep the original, full image on desktop and when scripting is unavailable.
(() => {
  const desktop = matchMedia('(min-width: 48rem) and (min-height: 30rem), (min-width: 60rem)');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const duration = 24000;

  function setup(art) {
    const view = art.querySelector('.map-window');
    const image = view.querySelector('img');
    const play = art.querySelector('.map-play');
    const zoom = art.querySelector('.map-zoom');
    const ratio = image.getAttribute('width') / (2 * image.getAttribute('height'));
    let automatic = !reduced.matches;
    let visible = false;
    let animation;
    let drag;
    let moved = false;

    function playback() {
      if (!animation) return;
      if (visible && !document.hidden) animation.play();
      else animation.pause();
    }

    function start() {
      // Move the image right first, then gently retrace the same path.
      const progress = view.scrollLeft / view.clientWidth;
      view.scrollLeft = 0;
      animation = image.animate(
        [{ transform: 'translateX(-50%)' }, { transform: 'translateX(0)' }],
        { duration, direction: 'alternate', iterations: Infinity },
      );
      animation.currentTime = (1 - progress) * duration;
      art.classList.add('is-playing');
      playback();
    }

    function stop() {
      automatic = false;
      if (!animation) return;
      // Hand the exact visible position to native scrolling before the swipe.
      const offset = view.getBoundingClientRect().left - image.getBoundingClientRect().left;
      animation.cancel();
      animation = null;
      view.scrollLeft = offset;
      art.classList.remove('is-playing');
    }

    function resize() {
      if (animation) {
        animation.cancel();
        animation = null;
        art.classList.remove('is-playing');
      }
      art.classList.remove('is-close');
      art.classList.toggle('is-mobile', !desktop.matches);
      view.scrollTo(0, 0);
      if (desktop.matches) {
        view.removeAttribute('tabindex');
        view.style.aspectRatio = '';
        return;
      }
      view.tabIndex = 0;
      view.style.aspectRatio = ratio;
      view.scrollLeft = view.clientWidth / 2;
      if (automatic) start();
    }

    function toggleZoom(event) {
      stop();
      const box = view.getBoundingClientRect();
      const close = !art.classList.contains('is-close');
      // Center the tapped location. The zoom button uses the current midpoint.
      const x = close && event ? event.clientX - box.left : box.width / 2;
      const y = close && event ? event.clientY - box.top : box.height / 2;
      const scale = close ? 2 : 0.5;
      const left = (view.scrollLeft + x) * scale - box.width / 2;
      const top = (view.scrollTop + y) * scale - box.height / 2;
      art.classList.toggle('is-close', close);
      view.scrollTo(left, top);
    }

    play.addEventListener('click', () => {
      if (animation) return stop();
      if (art.classList.contains('is-close')) toggleZoom();
      automatic = true;
      start();
    });
    zoom.addEventListener('click', () => toggleZoom());
    view.addEventListener('keydown', event => {
      if (desktop.matches) return;
      stop();
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        toggleZoom();
      } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        view.scrollLeft += view.clientWidth / 3 * (event.key === 'ArrowLeft' ? -1 : 1);
      }
    });
    view.addEventListener('wheel', event => {
      if (desktop.matches) return;
      stop();
      if (!art.classList.contains('is-close')) view.scrollLeft += event.deltaX;
    }, { passive: true });
    view.addEventListener('pointerdown', event => {
      if (desktop.matches) return;
      stop();
      moved = false;
      // At 2× the browser handles vertical page scrolling. At 4× it can
      // scroll the map natively in both directions, including momentum.
      if (!event.isPrimary || event.button !== 0) return;
      if (event.pointerType !== 'mouse' && art.classList.contains('is-close')) return;
      view.setPointerCapture(event.pointerId);
      drag = { x: event.clientX, y: event.clientY, left: view.scrollLeft, top: view.scrollTop };
    });
    view.addEventListener('pointermove', event => {
      if (!drag) return;
      const dx = drag.x - event.clientX;
      const dy = drag.y - event.clientY;
      if (Math.hypot(dx, dy) > 4) moved = true;
      if (moved) view.scrollTo(drag.left + dx, drag.top + dy);
    });
    view.addEventListener('lostpointercapture', () => { drag = null; });
    view.addEventListener('click', event => {
      if (!desktop.matches && !moved) toggleZoom(event);
    });

    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      playback();
    });
    observer.observe(view);
    document.addEventListener('visibilitychange', playback);
    desktop.addEventListener('change', resize);
    reduced.addEventListener('change', () => { if (reduced.matches) stop(); });
    resize();
  }

  if (window.IntersectionObserver && Element.prototype.animate) {
    document.querySelectorAll('.feature-art').forEach(setup);
  }
})();
