'use strict';
(() => {
  function bind(root) {
    const gallery = root.querySelector('.guide-gallery');
    if (gallery) {
      const slides = [...gallery.querySelectorAll('figure')];
      let index = 0, start;
      const move = direction => {
        slides[index].hidden = true;
        index = (index + direction + slides.length) % slides.length;
        slides[index].hidden = false;
      };
      gallery.querySelectorAll('[data-step]').forEach(button => {
        button.onclick = () => move(+button.dataset.step);
      });
      gallery.tabIndex = 0;
      gallery.onkeydown = e => {
        if (e.key === 'ArrowLeft') move(-1);
        if (e.key === 'ArrowRight') move(1);
        if (e.key === 'Enter' && e.target === gallery) gallery.classList.toggle('is-fit');
      };
      gallery.onpointerdown = e => {
        if (e.target.tagName !== 'IMG') return;
        e.target.setPointerCapture(e.pointerId);
        start = [e.clientX,e.clientY];
      };
      gallery.ondragstart = () => false;
      gallery.onpointercancel = () => {start = null;};
      gallery.onpointerup = e => {
        if (!start) return;
        const dx = e.clientX-start[0], dy = e.clientY-start[1];
        start = null;
        if (Math.abs(dx) > 35 && Math.abs(dx)>Math.abs(dy)) move(dx<0?1:-1);
        else if (Math.hypot(dx,dy) < 8) gallery.classList.toggle('is-fit');
      };
    }
  }

  bind(document);
})();
