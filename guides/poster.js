'use strict';

function bindGuidePoster() {
  const dialog = document.querySelector('#guide-share');
  if (!dialog) return;

  const find = selector => dialog.querySelector(selector);
  const preview = find('img');
  const download = find('[download]');
  const send = find('[data-send]');
  const status = find('.share-status');
  const url = document.querySelector('[rel=canonical]').href;
  const filename = 'yellow-grapes-' + new URL(url).pathname.split('/').filter(Boolean).at(-1) + '.png';
  const english = () => document.documentElement.lang === 'en';

  // Use the published edition on screen, including the Chinese-only fallback.
  function content() {
    const title = document.querySelector('.guide-heading h1');
    const en = english() && !!title.querySelector('[data-lang="en"]');
    const lang = en ? 'en' : 'zh';
    const meta = document.querySelector('.guide-meta');
    const edition = `:is(:not([data-lang]), [data-lang="${lang}"])`;
    const [category, area] = meta.querySelectorAll('span' + edition);
    const byline = document.querySelectorAll('.guide-byline > span' + edition);
    const tags = document.querySelector('.guide-tags > div' + edition);
    return {
      title: title.innerText,
      category: category.textContent,
      area: area.textContent,
      date: meta.querySelector('time').dateTime.replace('-', '.'),
      author: Array.from(byline, span => span.textContent).join(''),
      intro: document.querySelector('.guide-intro').innerText,
      tags: Array.from(tags.children, tag => tag.textContent),
    };
  }

  async function photo() {
    const first = document.querySelector('.guide-gallery img, .guide-still img')?.getAttribute('src');
    const sources = new Set([dialog.dataset.cover, first].filter(Boolean));
    for (const src of sources) {
      const image = new Image();
      image.crossOrigin = 'anonymous';
      image.src = src;
      try {
        await image.decode();
        return image;
      } catch {
        // A removed custom cover may still have a published gallery fallback.
      }
    }
    if (sources.size) throw new Error('No readable cover');
    return null;
  }

  const width = 1080, height = 1920, edge = 76, inner = width - 2 * edge;
  const ink = '#312f29', muted = '#635d52', border = '#c6bfae';
  const serif = 'Baskerville, Georgia, "Songti TC", "Noto Serif TC", serif';
  const sans = 'system-ui, "Noto Sans TC", sans-serif';

  function shorten(ctx, text, limit) {
    if (ctx.measureText(text).width <= limit) return text;
    const letters = Array.from(text);
    while (letters.length && ctx.measureText(letters.join('') + '…').width > limit) letters.pop();
    return letters.join('').trimEnd() + '…';
  }

  // Wrap Latin words together. Keep closing punctuation on its preceding line.
  function lines(ctx, text, count) {
    const tokens = text.trim().replace(/\s+/g, ' ').match(/[\p{Script=Latin}\p{N}’'-]+|./gu) || [];
    const result = [];
    let line = '';
    for (const token of tokens) {
      const parts = ctx.measureText(token).width > inner ? Array.from(token) : [token];
      for (const part of parts) {
        if (ctx.measureText(line + part).width > inner && part !== ' ') {
          if (result.length === count - 1) {
            return [...result, shorten(ctx, line.trimEnd() + '…', inner)];
          }
          let carry = '';
          if (/^[，。、！？」』）.,!?]/u.test(part)) {
            const chars = Array.from(line);
            carry = chars.pop();
            line = chars.join('');
          }
          result.push(line.trimEnd());
          line = carry;
        }
        line += part;
      }
    }
    if (line.trim()) result.push(line.trim());
    return result;
  }

  function drawCover(ctx, image, top, bottom) {
    const h = bottom - top;
    if (!image) {
      // Text-only guides use the same muted paper as the collection placeholder.
      ctx.fillStyle = '#e7dfca';
      ctx.fillRect(edge, top, inner, h);
      ctx.fillStyle = '#75644c';
      ctx.font = 'italic 200px ' + serif;
      ctx.textAlign = 'center';
      ctx.fillText('YG', width / 2, top + h / 2);
      ctx.textAlign = 'left';
      return;
    }
    const scale = Math.max(inner / image.naturalWidth, h / image.naturalHeight);
    const sw = inner / scale, sh = h / scale;
    const sx = (image.naturalWidth - sw) * Number(dialog.dataset.x) / 100;
    const sy = (image.naturalHeight - sh) * Number(dialog.dataset.y) / 100;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, sx, sy, sw, sh, edge, top, inner, h);
  }

  function drawCard(data, image) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#f7f4ea';
    ctx.fillRect(0, 0, width, height);
    ctx.textBaseline = 'middle';

    ctx.font = '500 34px ' + sans;
    ctx.fillStyle = muted;
    const category = shorten(ctx, data.category, 350);
    const divider = edge + ctx.measureText(category).width + 30;
    ctx.fillText(category, edge, 200);
    ctx.fillText(shorten(ctx, data.area, width - edge - divider - 235), divider + 30, 200);
    ctx.textAlign = 'right';
    ctx.fillText(data.date, width - edge, 200);
    ctx.textAlign = 'left';
    ctx.fillStyle = border;
    ctx.fillRect(divider, 184, 2, 32);
    ctx.fillRect(edge, 254, inner, 2);

    ctx.fillStyle = ink;
    let size = 74, title;
    for (; size >= 40; size -= 2) {
      ctx.font = '500 ' + size + 'px ' + serif;
      title = lines(ctx, data.title, 9);
      if (title.length * size * 1.32 <= 345 || size === 40) break;
    }
    const leading = Math.round(size * 1.32);
    title.forEach((line, i) => ctx.fillText(line, edge, 302 + leading * (i + .5)));

    ctx.font = '42px ' + serif;
    const intro = lines(ctx, data.intro, 3);
    // Let the image take up unused text space. Leave the lower paper for a Link sticker.
    const photoBottom = 1310 - intro.length * 65;
    drawCover(ctx, image, 338 + leading * title.length, photoBottom);
    ctx.fillStyle = muted;
    ctx.font = '500 34px ' + sans;
    ctx.fillText(shorten(ctx, data.author, inner), edge, photoBottom + 64);
    ctx.fillStyle = ink;
    ctx.font = '42px ' + serif;
    intro.forEach((line, i) => ctx.fillText(line, edge, photoBottom + 149 + i * 65));

    ctx.font = '32px ' + sans;
    ctx.lineWidth = 2;
    ctx.strokeStyle = border;
    ctx.fillStyle = muted;
    let x = edge;
    for (const tag of data.tags) {
      const w = Math.ceil(ctx.measureText(tag).width) + 56;
      if (x + w > width - edge) continue;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x, 1457, w, 68, 34);
      else ctx.rect(x, 1457, w, 68);
      ctx.stroke();
      ctx.fillText(tag, x + 28, 1491);
      x += w + 18;
    }
    return new Promise((resolve, reject) => canvas.toBlob(
      blob => blob ? resolve(blob) : reject(new Error('PNG export failed')), 'image/png'
    ));
  }

  // Encode before the share tap so the system share sheet keeps user activation.
  let request = 0, imageURL, file;
  async function prepare() {
    const current = ++request;
    find('[data-loading]').hidden = false;
    find('[data-retry]').hidden = true;
    status.textContent = '';
    try {
      const image = await photo();
      if (current !== request) return;
      const blob = await drawCard(content(), image);
      if (current !== request) return;
      imageURL = URL.createObjectURL(blob);
      preview.src = download.href = imageURL;
      download.download = filename;
      preview.hidden = download.hidden = false;
      if (navigator.share && navigator.canShare && window.File) {
        file = new File([blob], filename, {type: blob.type});
        send.hidden = !navigator.canShare({files: [file]});
      }
    } catch {
      if (current === request && !imageURL) find('[data-retry]').hidden = false;
    } finally {
      if (current === request) find('[data-loading]').hidden = true;
    }
  }

  document.querySelector('[data-share]').onclick = () => {
    dialog.showModal();
    prepare();
  };
  find('[data-retry]').onclick = prepare;
  find('[data-close]').onclick = () => dialog.close();
  dialog.addEventListener('close', () => {
    request++;
    preview.hidden = download.hidden = send.hidden = true;
    preview.removeAttribute('src');
    download.removeAttribute('href');
    if (imageURL) URL.revokeObjectURL(imageURL);
    file = imageURL = null;
  });

  find('[data-copy]').onclick = async () => {
    try {
      await navigator.clipboard.writeText(url);
      status.textContent = english() ? 'Guide link copied' : '已複製文章連結';
    } catch {
      window.prompt(english() ? 'Copy guide link' : '複製文章連結', url);
    }
  };
  send.onclick = async () => {
    try {
      await navigator.share({files: [file]});
    } catch (error) {
      if (error.name !== 'AbortError') {
        status.textContent = english() ? 'Please download the image to share it.' : '請先下載圖卡再分享。';
      }
    }
  };
}

document.addEventListener('guide-loaded', bindGuidePoster);
bindGuidePoster();
