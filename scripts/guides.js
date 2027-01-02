'use strict';
const { layout, copy, escapeHtml: esc, guideOrigin } = require('./layout');
const { siteOrigin } = require('./legal.config');
const links = 'https://yellow-grapes-links.web.app';
const monthNames = '一 二 三 四 五 六 七 八 九 十 十一 十二'.split(' ');
const pathFor = g => '/' + g.slug + '/';
const label = (g, key) => g.en ? copy(g.zh[key], g.en[key]) :
  `<span lang="zh-Hant">${esc(g.zh[key])}</span>`;

function metadata(g) {
  const [year, month] = g.month.split('-');
  const date = new Date(g.month + '-01T00:00:00Z');
  const en = date.toLocaleDateString('en-US', {month:'long', year:'numeric', timeZone:'UTC'});
  return `<p class="guide-meta">${label(g,'type')}<i></i>${label(g,'area')}<i></i><time datetime="${esc(g.month)}">${copy(year+' '+monthNames[+month-1]+'月',en)}</time></p>`;
}
function tags(g) {
  const list = lang => g[lang].tags.map(tag => `<span>${esc(tag)}</span>`).join('');
  return `<div class="guide-tags"><div class="chip-list"${g.en?' data-lang="zh"':''}>${list('zh')}</div>${g.en?'<div class="chip-list" data-lang="en">'+list('en')+'</div>':''}</div>`;
}

// Only these text constructs can produce markup. All other input is literal.
function inline(text) {
  const pattern = /\*\*([^\n*]+)\*\*|\[([^\]\n]+)\]\((https?:\/\/[^\s()]+)\)/gi;
  let html = '', pos = 0;
  for (const match of text.matchAll(pattern)) {
    html += esc(text.slice(pos, match.index));
    html += match[1] ? `<strong>${esc(match[1])}</strong>` :
      `<a href="${esc(match[3])}" rel="noopener noreferrer">${esc(match[2])}</a>`;
    pos = match.index + match[0].length;
  }
  return html + esc(text.slice(pos));
}
function prose(text) {
  return text.split(/\r?\n\s*\r?\n/).map(block => {
    const lines = block.trim().split(/\r?\n/);
    const heading = lines[0]?.startsWith('## ') ? '<h2>'+esc(lines.shift().slice(3))+'</h2>' : '';
    return heading + (lines.length ? '<p>'+lines.map(inline).join('<br>')+'</p>' : '');
  }).join('\n');
}
function frame(g, content) {
  const path = g ? pathFor(g) : '/';
  const title = {zh:(g?.zh.title||'選店指南')+' — Yellow Grapes',en:(g?.en?.title||g?.zh.title||'Guides')+' — Yellow Grapes'};
  const description = g?.zh.intro || '從一間店出發，探索台灣的葡萄酒風景。';
  const head = `  <link rel="stylesheet" href="/guides.css?v=2">
  <script defer src="/reader.js"></script>${g?'\n  <script defer src="/poster.js"></script>':''}
  <meta property="og:type" content="${g?'article':'website'}">
  ${g?.version?'<meta name="guide-version" content="'+esc(g.version)+'">\n  ':''}<meta property="og:site_name" content="Yellow Grapes">
  <meta property="og:url" content="${guideOrigin+path}">
  <meta property="og:title" content="${esc(title.zh)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:image" content="${guideOrigin+esc(g?.shareImage||'/logo/app-icon.png')}">
  <meta name="twitter:card" content="summary_large_image">`;
  return layout({path:'/guides/',canonical:guideOrigin+path,landingBase:siteOrigin,
    title,description,head,main:content,languages:['zh','en'],initial:'zh'});
}
function cover(g) {
  return g.cover ? `<img src="${esc(g.cover)}" alt="" style="object-position:${g.focusX}% ${g.focusY}%">` :
    `<span class="guide-monogram" aria-hidden="true">${label(g,'title')}</span>`;
}
function collection(guides) {
  const cards = guides.map(g => `<article class="guide-card">
    <a class="card-image guide-cover" href="${pathFor(g)}" aria-labelledby="guide-${g.slug}">${cover(g)}</a>
    <h2 id="guide-${g.slug}"><a class="card-title" href="${pathFor(g)}">${label(g,'title')}</a></h2>
    <p class="guide-summary">${label(g,'intro')}</p>
    ${tags(g)}${metadata(g)}
  </article>`).join('\n');
  return frame(null, `<main id="main" class="guide-index">
    <h1>${copy('選店指南','Guides')}</h1>
    ${cards ? '<div class="guide-grid">'+cards+'</div>' : `<section class="guide-empty">
      <p>${copy('第一篇指南正在編輯中。','Our first guide is in the works.')}</p>
      <a href="https://events.grapes.com.tw/">${copy('看看近期的葡萄酒活動','Browse upcoming wine events')} ↗</a>
    </section>`}
  </main>`);
}

function related(g, all) {
  const score = other => (g.zh.area === other.zh.area ? 2 : 0) +
    g.zh.tags.filter(tag => other.zh.tags.includes(tag)).length;
  return all.filter(other=>other.slug!==g.slug && score(other)>0)
    .sort((a,b)=>score(b)-score(a)||b.month.localeCompare(a.month)).slice(0,3);
}
function gallery(g) {
  if (!g.images.length) return `<div class="guide-still">${cover(g)}</div>`;
  const slides = g.images.map((p,i)=>`<figure${i?' hidden':''}>
    <img src="${esc(p.url)}" alt="${esc(p.name)}" ${i?'loading="lazy"':'fetchpriority="high"'}>
    <figcaption><span>${String(i+1).padStart(2,'0')} / ${String(g.images.length).padStart(2,'0')}</span>${esc(p.name)}</figcaption>
  </figure>`);
  return `<section class="guide-gallery" aria-label="店家照片 · Gallery"><div aria-live="polite">${slides.join('')}</div>
    ${slides.length > 1 ? `<div class="guide-controls">
      <button aria-label="上一張照片 · Previous" data-step="-1">←</button>
      <button aria-label="下一張照片 · Next" data-step="1">→</button></div>`:''}</section>`;
}
function shareDialog(g) {
  return `<dialog class="guide-share" id="guide-share" aria-labelledby="share-heading"
      data-cover="${esc(g.cover || '')}" data-x="${g.focusX ?? 50}" data-y="${g.focusY ?? 50}">
    <div class="share-panel">
      <header>
        <h2 id="share-heading">${copy('分享圖卡','Share a Story card')}</h2>
        <button type="button" data-close autofocus aria-label="關閉 · Close">×</button>
      </header>
      <div class="share-preview">
        <img hidden width="1080" height="1920" alt="Story card preview" data-alt-zh="限時動態圖卡預覽">
        <p role="status" data-loading>${copy('正在製作圖卡…','Preparing your card…')}</p>
        <button type="button" hidden data-retry>${copy('無法製作圖卡，點此重試','Couldn’t create the card. Try again')}</button>
      </div>
      <div class="share-actions">
        <p>${copy('先複製文章連結，再把圖卡加入 Instagram 限時動態，將網址貼到「連結」貼圖中。',
          'Copy the guide link, add the image to your Instagram Story, then paste the URL into a Link sticker.')}</p>
        <button type="button" data-copy>${copy('複製文章連結','Copy guide link')}</button>
        <div class="share-files">
          <a hidden download>${copy('下載圖卡','Download image')}</a>
          <button type="button" hidden data-send>${copy('分享圖卡','Share image')} ↗</button>
        </div>
        <p class="share-status" role="status"></p>
      </div>
    </div>
  </dialog>`;
}
function article(g, all, {linkHost='',mapEnabled=false,preview=false}={}) {
  const others = related(g,all);
  const rows = g.shops.map((s,i)=>{
    const base = linkHost || siteOrigin;
    const href = base+'/merchant/?id='+encodeURIComponent(s.id)+'&amp;guide='+g.slug;
    return `<li><a href="${href}"><span>${String(i+1).padStart(2,'0')}</span>${esc(s.name)}<span aria-hidden="true">↗</span></a></li>`;
  });
  return frame(g,`<main id="main" class="guide-detail">
    <div class="guide-top">
      <a href="/">←　${copy('選店指南','Guides')}</a>
      <button data-share${preview?' disabled':' aria-haspopup="dialog" aria-controls="guide-share"'}>${copy('分享圖卡','Share a Story card')}　↗</button>
    </div>
    ${preview?'':shareDialog(g)}
    <div class="guide-heading"><h1>${label(g,'title')}</h1>${metadata(g)}</div>
    ${gallery(g)}
    <div class="guide-story">
      <p class="guide-byline">${copy('文　','By ')}${label(g,'author')}</p>
      <p class="guide-intro">${label(g,'intro')}</p>
      ${tags(g)}
      <section class="guide-shops">
        <h2>${copy('本篇選店','In this guide')}</h2><ol>${rows.join('')}</ol>
        ${mapEnabled && linkHost ? `<a class="guide-map" href="${linkHost}/map/guide/?slug=${g.slug}">${copy('在 App 中查看所有店家','View all on the app map')}　↗</a>`:''}
      </section>
      <div class="guide-prose">
        <div lang="zh-Hant"${g.en?' data-lang="zh"':''}>${prose(g.zh.body)}</div>
        ${g.en?'<div lang="en" data-lang="en">'+prose(g.en.body)+'</div>':''}
      </div>
      ${others.length ? `<section class="guide-related"><h2>${copy('延伸閱讀','More guides')}</h2>
        ${others.map(o=>`<a href="${pathFor(o)}"><div>${cover(o)}</div><span>${label(o,'title')}<small>${label(o,'area')}</small></span><span>→</span></a>`).join('')}
      </section>`:''}
    </div>
  </main>`);
}
module.exports = { article, collection, related, prose, links };
