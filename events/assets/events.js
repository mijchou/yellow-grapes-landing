'use strict';

(() => {
  const one = selector => document.querySelector(selector);
  const form = one('#filters');
  const listings = [...document.querySelectorAll('.listing')];
  const detail = one('.detail');
  const city = one('#city');
  const main = one('main');
  const language = () => document.documentElement.lang === 'en' ? 'en' : 'zh';
  if (!main || !form && !detail) return;

  const batchSize = 9;
  // Keep the expanded list on this history entry so Back can restore its scroll position.
  let limit = form ? (history.state?.eventLimit ?? batchSize) : Infinity;
  let matches = [];

  function revealBatch() {
    for (const card of matches.slice(limit, limit + batchSize)) card.hidden = false;
    limit += batchSize;
    history.replaceState({...history.state, eventLimit:limit}, '');
  }

  function fillViewport() {
    // At high resolutions or low zoom there may be no scrollbar to trigger the next batch.
    while (limit < matches.length && document.documentElement.scrollHeight <= innerHeight) {
      revealBatch();
    }
  }

  function filter() {
    const now = Date.now();
    const {start,end} = form ? activeDates() : {};
    matches = [];
    for (const card of listings) {
      const d = card.dataset;
      const match = Number(d.end) > now && (!start || (end >= d.day && start <= d.last));
      if (match) matches.push(card);
      card.hidden = !match || matches.length > limit;
    }
    if (form) {
      one('#count').textContent = matches.length;
      one('#empty').hidden = !!matches.length;
      if (!form.hidden) fillViewport();
    }
    if (detail && now >= Number(detail.dataset.end)) {
      one('#ended').hidden = false;
      one('.register')?.remove();
    }
  }

  // Calendar dates use ISO keys for comparison. UTC only carries the date
  // components so browser time zones and DST never shift Taiwan's calendar.
  const dayMs = 86400000;
  const taipei = new Intl.DateTimeFormat('sv-SE', {
    timeZone:'Asia/Taipei', year:'numeric', month:'2-digit', day:'2-digit',
  });
  const today = () => taipei.format(new Date());
  const key = ms => new Date(ms).toISOString().slice(0,10);
  const valid = s => /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s)) && key(Date.parse(s)) === s;
  const activeDates = () => {
    const params = new URLSearchParams(location.search);
    const days = params.get('days');
    if (days === '7' || days === '30') {
      const start = today();
      return {days,start,end:key(Date.parse(start)+(Number(days)-1)*dayMs)};
    }
    const start = params.get('date');
    const end = params.get('to') || start;
    // Existing ?date= links remain single-day selections.
    return valid(start) && valid(end) && end >= start ? {start,end} : {};
  };

  function setupCalendar() {
    const custom = one('#custom');
    const range = one('.range');
    const picker = one('#picker');
    const grid = one('#days');
    const done = one('#done');
    const choices = [...form.querySelectorAll('[data-days]')];
    const startOfMonth = s => Date.parse(s+'-01');
    const firstMonth = () => today().slice(0,7);
    let month, start, end;
    const label = (zh,en) => language()==='zh' ? zh : en;

    function drawSelection() {
      const dates = activeDates();
      const open = !picker.hidden;
      const selected = open || !!(dates.start && !dates.days);
      for (const choice of choices) {
        choice.setAttribute('aria-pressed',String(!open && dates.days===choice.dataset.days));
      }
      custom.setAttribute('aria-pressed',String(selected));
      custom.setAttribute('aria-expanded',String(open));
      range.hidden = !selected;
      done.hidden = !open;
      done.disabled = !end;
      for (const button of grid.querySelectorAll('button')) {
        const date = button.dataset.day;
        const edge = date===start || date===end;
        const inside = date>start && date<end;
        button.classList.toggle('endpoint',edge);
        button.setAttribute('aria-pressed',String(edge || inside));
      }
      const show = d => d.replaceAll('-','/');
      one('#selection').textContent = !start ? label('選擇開始日期','Choose a start date')
        : !end ? show(start)+' – '+label('選擇結束日期','Choose end date')
        : start===end ? show(start) : show(start)+' – '+show(end);
    }

    function drawMonth() {
      const first = new Date(startOfMonth(month));
      const locale = language()==='zh' ? 'zh-TW' : 'en-US';
      const format = options => new Intl.DateTimeFormat(locale,{...options,timeZone:'UTC'});
      const longDate = format({dateStyle:'full'});
      one('#month').textContent = format({year:'numeric',month:'long'}).format(first);
      one('#previous').disabled = month <= firstMonth();
      const weekdays = one('#weekdays');
      weekdays.replaceChildren();
      for (const day of label('日一二三四五六','SMTWTFS')) {
        const span = document.createElement('span');
        span.textContent = day;
        weekdays.append(span);
      }
      grid.replaceChildren();
      for (let i=0; i<first.getUTCDay(); i++) grid.append(document.createElement('span'));
      const current = today();
      grid.dataset.today = current;
      for (let value=first.getTime(); key(value).startsWith(month); value+=dayMs) {
        const day = key(value);
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = Number(day.slice(-2));
        button.dataset.day = day;
        button.setAttribute('aria-label',longDate.format(value));
        button.disabled = day < current;
        if (day===current) button.setAttribute('aria-current','date');
        grid.append(button);
      }
      drawSelection();
    }

    function closePicker() {
      picker.hidden = true;
      ({start,end} = activeDates());
      drawSelection();
    }
    function apply(query) {
      limit = batchSize;
      history.replaceState(null,'',location.pathname+query);
      closePicker();
      filter();
    }
    function moveMonth(delta) {
      const date = new Date(startOfMonth(month));
      date.setUTCMonth(date.getUTCMonth()+delta);
      month = key(date).slice(0,7);
      drawMonth();
    }
    one('#previous').onclick = () => moveMonth(-1);
    one('#next').onclick = () => moveMonth(1);
    for (const choice of choices) choice.onclick = () => {
      const days = choice.dataset.days;
      apply(activeDates().days===days ? '' : '?days='+days);
    };
    custom.onclick = () => {
      if (!picker.hidden) return closePicker();
      ({start,end} = activeDates());
      if (start && start < today()) start = end = null;
      month = start ? start.slice(0,7) : firstMonth();
      picker.hidden = false;
      drawMonth();
    };
    form.onkeydown = event => {
      if (event.key==='Escape' && !picker.hidden) { closePicker(); custom.focus(); }
    };
    grid.onclick = event => {
      const day = event.target.dataset.day;
      if (!day || day<today()) return;
      // Draft changes never affect the event list until Done.
      if (!start || end || day<start) { start=day; end=null; }
      else end=day;
      drawSelection();
    };
    done.onclick = () => {
      if (!start || !end) return;
      apply('?date='+start+(start===end ? '' : '&to='+end));
      custom.focus();
    };
    const translate = () => {
      for (const option of city.options) option.textContent = option.dataset[language()];
      if (!picker.hidden) drawMonth();
      else drawSelection();
    };
    new MutationObserver(translate).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
    const restore = () => {
      city.value = location.pathname.split('/')[1];
      closePicker();
      filter();
    };
    restore();
    translate();
    window.addEventListener('pageshow',restore);
    form.hidden = false;
    const eventGrid = one('.listings');
    window.addEventListener('scroll', () => {
      if (limit < matches.length && eventGrid.getBoundingClientRect().bottom <= innerHeight + 200) {
        revealBatch();
      }
    }, {passive:true});
    window.addEventListener('resize', fillViewport);
    form.addEventListener('submit',event=>event.preventDefault());
    form.addEventListener('reset',event=>{
      event.preventDefault();
      if (city.value) location.assign('/');
      else apply('');
    });
    city.addEventListener('change',()=>{
      location.assign((city.value ? '/'+city.value+'/' : '/')+location.search);
    });
    return () => {
      if (!picker.hidden && grid.dataset.today!==today()) {
        if (start<today()) start=end=null;
        if (month<firstMonth()) month=firstMonth();
        drawMonth();
      }
    };
  }

  const checkDay = form && one('#custom') ? setupCalendar() : null;
  const map = one('#view-map');
  if (map) {
    // Leave the HTTPS anchor untouched on phones so the OS can open the app.
    const mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
      (navigator.platform==='MacIntel' && navigator.maxTouchPoints>1);
    if (!mobile) {
      const dialog = one('#map-dialog');
      map.setAttribute('aria-haspopup','dialog');
      map.onclick = event => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        dialog.showModal();
      };
      dialog.onclick = event => {
        if (event.target===dialog) dialog.close();
      };
    }
  }

  function setupGallery(gallery) {
    // Recalculate the sticky offset as lazy images load or the columns resize.
    if (window.ResizeObserver) {
      new ResizeObserver(([entry]) => {
        gallery.style.setProperty('--gallery-height',entry.contentRect.height+'px');
      }).observe(gallery);
    }

    const viewer = one('#image-viewer');
    if (!viewer?.showModal) return;
    const links = [...gallery.querySelectorAll('a')];
    const photo = one('.viewer-photo');
    const zoom = one('#viewer-zoom');
    const count = one('#viewer-count');
    let index, opener;

    function setZoom(enlarged) {
      zoom.setAttribute('aria-pressed',String(enlarged));
      photo.classList.toggle('zoomed',enlarged);
      photo.scrollLeft = enlarged ? (photo.scrollWidth - photo.clientWidth) / 2 : 0;
      photo.scrollTop = enlarged ? (photo.scrollHeight - photo.clientHeight) / 2 : 0;
    }
    function show(i) {
      index = (i + links.length) % links.length;
      setZoom(false);
      // Only load the rest of the gallery once the viewer is used.
      if (!photo.childElementCount) {
        for (const link of links) {
          const image = new Image();
          image.alt = link.querySelector('img').alt;
          image.src = link.href;
          photo.append(image);
        }
      }
      for (const [n,image] of Array.from(photo.children).entries()) {
        image.setAttribute('aria-hidden',String(n !== index));
      }
      if (count) count.textContent = (index + 1)+' / '+links.length;
    }
    links.forEach((link,i) => {
      link.onclick = event => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        opener = link;
        show(i);
        viewer.showModal();
      };
    });
    zoom.onclick = () => setZoom(!photo.classList.contains('zoomed'));
    one('#viewer-close').onclick = () => viewer.close();
    viewer.onclick = event => {
      if (event.target === viewer) viewer.close();
    };
    viewer.onclose = () => opener.focus({preventScroll:true});

    if (links.length < 2) return;
    one('#viewer-prev').onclick = () => show(index - 1);
    one('#viewer-next').onclick = () => show(index + 1);
    viewer.onkeydown = event => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      show(index + (event.key === 'ArrowRight' ? 1 : -1));
    };
    // Leave zoomed images free to pan in both directions.
    let start;
    photo.onpointerdown = event => {
      start = event.isPrimary && event.pointerType !== 'mouse' && !photo.classList.contains('zoomed')
        ? event : null;
    };
    photo.onpointercancel = () => { start = null; };
    photo.onpointerup = event => {
      if (!start || event.pointerId !== start.pointerId) return;
      const dx = event.clientX - start.clientX;
      const dy = event.clientY - start.clientY;
      start = null;
      if (Math.abs(dx) > Math.max(40, Math.abs(dy) * 1.5)) show(index + (dx < 0 ? 1 : -1));
    };
  }

  const gallery = one('.gallery');
  if (gallery) setupGallery(gallery);

  const share = one('#share');
  if (share) {
    share.hidden = false;
    share.addEventListener('click',async()=>{
      const url = share.dataset.shareUrl || one('link[rel=canonical]').href;
      try {
        if (navigator.share) return await navigator.share({title:document.title,url});
        await navigator.clipboard.writeText(url);
        one('#copied').hidden = false;
        setTimeout(()=>{ one('#copied').hidden = true; },3000);
      } catch (error) {
        if (error.name !== 'AbortError') window.prompt(language() === 'en' ? 'Copy link' : '複製連結',url);
      }
    });
  }

  // Recheck a tiny static version file. Avoid polling the full calendar or the database.
  let pending = false;
  async function refresh() {
    if (document.hidden || pending) return;
    checkDay?.();
    filter();
    pending = true;
    try {
      const url = detail ? location.pathname.replace(/(\/index\.html|\/)$/,'')+'/revision.json' : '/revision.json';
      const response = await fetch(url,{cache:'no-cache'});
      if (detail && response.status === 404) {
        location.reload();
        return;
      }
      if (!response.ok) return;
      const { revision } = await response.json();
      if (revision && revision !== main.dataset.revision) location.reload();
    } catch { /* Keep the readable HTML while offline. */ }
    finally { pending = false; }
  }
  filter();
  document.addEventListener('visibilitychange',refresh);
  window.addEventListener('pageshow',event=>{ if (event.persisted) refresh(); });
  setInterval(refresh,60000);
})();
