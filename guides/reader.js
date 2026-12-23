'use strict';
(() => {
  const origin = 'https://asia-east1-yellow-grapes-prod.cloudfunctions.net/guidePublic';
  const path = location.pathname.replace(/index\.html$/, '').replace(/\/?$/, '/');

  async function refresh() {
    if (location.hostname !== 'yellow.grapes.com.tw' ||
        !/^\/guides\/(?:[a-z0-9-]{1,80}\/)?$/.test(path)) return;
    const current = document.getElementById('main');
    if (!current) return;
    const title = document.querySelector('title');
    function setTitle(labels) {
      Object.assign(title.dataset, labels);
      document.title = title.dataset[document.documentElement.lang === 'en' ? 'en' : 'zh'];
    }
    const pending = current.querySelector('[data-loading]');
    const originalTitle = {...title.dataset};
    if (pending) {
      current.querySelector('[data-unavailable]').hidden = true;
      pending.hidden = false;
      setTitle({zh:'選店指南 — Yellow Grapes', en:'Guides — Yellow Grapes'});
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetch(origin + path, {
        signal:controller.signal, cache:'no-store', credentials:'omit', redirect:'error',
      });
      if (response.status === 404 && path !== '/guides/') {
        if (!current.hasAttribute('data-missing')) location.replace('/guides/');
        return;
      }
      if (!response.ok) return;
      const source = await response.text();
      const html = new DOMParser().parseFromString(source, 'text/html');
      const main = html.querySelector('main#main');
      const canonical = html.querySelector('link[rel="canonical"]');
      if (!main || !canonical || canonical.href !== location.origin + path ||
          main.querySelector('script, iframe, object, embed, form')) return;
      if (main.isEqualNode(current)) return;
      for (const image of main.querySelectorAll('img')) {
        const src = image.getAttribute('src');
        if (!/^\/guides\/media\/[a-f0-9]{64}\.jpg$/.test(src)) return;
        image.src = origin + src;
      }
      setTitle(html.querySelector('title').dataset);
      document.querySelector('link[rel="canonical"]').href = canonical.href;
      current.replaceWith(main);
      bind(main);
    } catch {
      // A disconnected reader can still read the last static edition.
    } finally {
      clearTimeout(timer);
      if (pending && current.isConnected) {
        pending.hidden = true;
        current.querySelector('[data-unavailable]').hidden = false;
        setTitle(originalTitle);
      }
    }
  }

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
    const share = root.querySelector('[data-share]');
    if (share) share.onclick = async () => {
      const url = document.querySelector('[rel=canonical]').href;
      try {
        if (navigator.share) return await navigator.share({title:document.title, url});
        await navigator.clipboard.writeText(url);
        const status = document.querySelector('.guide-status');
        status.textContent = document.documentElement.lang === 'en' ? 'Link copied' : '已複製連結';
        setTimeout(()=>{status.textContent='';},2500);
      } catch (error) {
        if (error.name !== 'AbortError') window.prompt('複製連結 · Copy link',url);
      }
    };
  }

  bind(document);
  refresh();
  window.addEventListener('pageshow', e => { if (e.persisted) refresh(); });
})();
