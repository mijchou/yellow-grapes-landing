'use strict';

const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { copy, escapeHtml, layout, storeBadges } = require('./layout');

// Each pair is [Traditional Chinese, English]. Image stems match the supplied originals.
const sections = [
  {
    id: 'claim',
    label: ['認領店家', 'Claim'],
    title: ['認領店家，隨時發佈資訊與活動。', 'Claim your listing. Share updates and events anytime.'],
    subtitle: ['在 Yellow Grapes 完成店家認領後，你就能親自更新營業時間、整理酒單，讓客人掌握最新活動。',
      'Verify your listing on Yellow Grapes to keep your hours current, update your wine list and share upcoming tastings with guests.'],
    shots: [
      {
        file: 'area1-1', alt: ['店家頁面下方的「認領商家」按鈕', 'Claim business (認領商家) near the bottom of a listing'],
        title: ['找到你的店', 'Find your listing'],
        text: ['從地圖打開店家頁面，滑到下方點選「認領商家」。',
          'Sign in, open your listing on the map and tap Claim business (認領商家) near the bottom.'],
      },
      {
        file: 'area1-2', alt: ['店家認領申請中的 Instagram 與 Facebook 聯絡選項', 'Instagram and Facebook contact options on the listing claim form'],
        title: ['選擇聯絡方式', 'Send your request'],
        text: ['選擇一個聯絡方式作為聯絡管道，再點選「提交認領申請」。',
          'Choose Instagram or Facebook so we can reach you, then tap Submit claim request (提交認領申請).'],
      },
      {
        file: 'area1-3', alt: ['個人頁上輸入解鎖密碼的欄位', 'The passkey field on the member page'],
        title: ['解鎖店家卡片', 'Unlock your listing'],
        text: ['收到我們傳送的解鎖密碼後，在店家卡片上輸入密碼。',
          'Once we send you a passkey, go to your profile and enter it on your business card.'],
      },
      {
        file: 'area1-4', alt: ['解鎖後的店主卡片與「管理商家」按鈕', 'The Business button on the unlocked owner card'],
        title: ['開始管理店家', 'Manage your listing'],
        text: ['就可以在店主卡片上管理店家。',
          'Tap Business (管理商家) on your owner card to update your details, edit your wine list and publish events.'],
      },
    ],
  },
  {
    id: 'listing',
    label: ['店家管理', 'Your listing'],
    title: ['管理你的店家', 'From opening hours to today’s wine list'],
    shots: [
      {
        file: 'area2-1', alt: ['個人頁店主卡片上的「管理商家」', 'Business (管理商家) on the owner card'],
        title: ['進入管理頁面', 'Open your listing'],
        text: ['點選「管理商家」，就能開啟編輯面板。',
          'Find your venue on your profile and tap Business (管理商家) to open the editor.'],
      },
      {
        file: 'area2-2', alt: ['總覽中的地圖顯示設定、商家照片與基本資訊', 'Map visibility, photos and business details in the overview'],
        title: ['更新店家資訊', 'Keep details current'],
        text: ['更新店家照片、介紹、營業時間、預約方式等資訊。',
          'Add a new photo, tell visitors about your venue and keep your hours and booking details up to date.'],
      },
      {
        file: 'area2-3', alt: ['葡萄酒分頁中的酒款照片、產區與單瓶售價', 'Wine list with bottle photos, regions and prices'],
        title: ['編輯葡萄酒單', 'Edit your wine list'],
        text: ['在「葡萄酒」分類新增酒款，讓客人來店前先瀏覽酒單。',
          'Add bottles under Wines (葡萄酒) so guests can browse your selection before they visit.'],
      },
      {
        file: 'area2-4', alt: ['店家活動清單中的海報、日期與顯示設定', 'Event posters, dates and visibility settings in the editor'],
        title: ['管理店內活動', 'Manage events'],
        text: ['在「活動」分頁查看或新增活動，也能回顧過往場次。',
          'Open Events (活動) to check upcoming tastings, revisit past events or tap + to add a new date.'],
      },
    ],
  },
  {
    id: 'events',
    label: ['活動發布', 'Events'],
    title: ['發布活動，讓客人輕鬆找到', 'Put your next tasting on the map'],
    shots: [
      {
        file: 'area3-1', alt: ['活動編輯頁的照片、日期、時間與入場費選項', 'Event editor with photo, date, time and admission options'],
        title: ['新增活動', 'Create an event'],
        text: ['上傳照片，填寫活動名稱、日期與時間，並說明入場費用或參加條件。',
          'Choose a photo, name the event and set the date and time. Include the price or any entry requirements.'],
      },
      {
        file: 'area3-2', alt: ['店家頁面「活動」分頁中的近期場次、時間與票價', 'Upcoming events, times and prices on the listing’s Events tab'],
        title: ['在店家頁面查看', 'On your listing'],
        text: ['發布後，客人可在店家頁面的「活動」分頁查看近期場次。',
          'Once you publish, guests can see upcoming dates under Events (活動) on your listing.'],
      },
      {
        file: 'area3-3', alt: ['「杯中哲學家」活動詳情頁的時間、票價與地點', 'Date, ticket price and venue for Philosophers in a Glass'],
        title: ['查看活動詳情', 'All the details'],
        text: ['點進活動即可查看時間、地點，開啟地圖或分享給朋友。',
          'Guests can open the event to check the time and address, get directions or share it with friends.'],
      },
      {
        file: 'area3-4', alt: ['地圖上開啟「活動」篩選後顯示的店家與日期', 'Map showing venues and dates with the events filter on'],
        title: ['從地圖發現活動', 'Find events nearby'],
        text: ['附近的客人可透過地圖上的「活動」篩選，找到你的活動。',
          'People exploring the area can turn on the Events (活動) filter to find your tasting on the map.'],
      },
    ],
  },
  {
    id: 'team',
    label: ['管理員', 'Your team'],
    title: ['邀請夥伴，一起管理店家', 'Manage your page together'],
    shots: [
      {
        file: 'area4-1', alt: ['店主卡片上的「店內夥伴」入口', 'Team (店內夥伴) on the owner card'],
        title: ['開啟店內夥伴', 'Open Team'],
        text: ['點選店主卡片上的「店內夥伴」，進入店內夥伴頁面。',
          'Tap Team (店內夥伴) on your owner card to see who helps manage your page.'],
      },
      {
        file: 'area4-2', alt: ['管理員名單與「邀請管理員」按鈕', 'Manager list and invitation button'],
        title: ['邀請管理員', 'Invite a manager'],
        text: ['在此查看管理員名單，點選「邀請管理員」邀請新夥伴。',
          'As the owner, tap Invite a manager (邀請管理員) to add a teammate.'],
      },
      {
        file: 'area4-3', alt: ['店主用手機掃描夥伴出示的帳號 QR Code', 'An owner scanning a teammate’s account QR code'],
        title: ['由店主掃描', 'Scan their code'],
        text: ['用手機掃描夥伴的帳號 QR Code，或手動輸入帳號 ID。',
          'Scan your teammate’s account QR code with your phone, or enter their account ID.'],
      },
      {
        file: 'area4-4', alt: ['夥伴手機上的「我的帳號 QR Code」畫面', 'My account QR code on the teammate’s phone'],
        title: ['由夥伴出示', 'Show the account code'],
        text: ['請夥伴開啟個人頁，點選個人卡片上的 QR Code，出示給店主掃描。',
          'Ask your teammate to open their profile and tap the QR symbol on their card to show you their code.'],
      },
    ],
  },
  {
    id: 'web',
    label: ['電腦版', 'Web portal'],
    title: ['換到大螢幕，在電腦上編輯資訊', 'Manage your business on a bigger screen'],
    shots: [
      {
        file: 'area5-1', alt: ['店主卡片上的「在電腦上編輯」選項', 'Edit on computer on the owner card'],
        title: ['從手機開始', 'Start on your phone'],
        text: ['點選店主卡片下方的「在電腦上編輯」，開啟掃描器。',
          'On your owner card, tap Edit on computer (在電腦上編輯) to open the scanner.'],
      },
      {
        file: 'area5-2', alt: ['用手機連接網頁版的掃描畫面', 'The web sign-in scanner in the app'],
        title: ['掃描網頁上的 QR Code', 'Scan the QR code'],
        text: ['在電腦開啟下方連結，用手機掃描網頁上的 QR Code。',
          'Open this link on your computer. Scan the code with your phone.'],
        portalLink: true,
      },
    ],
    portals: [
      {
        src: 'images/portal-1.svg', width: 1145, height: 665,
        alt: ['Golden Grapes 登入頁面上的 QR Code 和連線碼', 'QR code and connection code on the Golden Grapes sign-in page'],
        title: ['確認連線', 'Confirm the connection'],
        text: ['核對手機和電腦上的連線碼。兩邊一致時，在手機上點選「確認連接」。',
          'Check that the codes on your phone and computer match, then confirm the connection on your phone.'],
      },
      {
        src: 'images/portal-3.svg', width: 1510, height: 861,
        alt: ['「總覽」中的商家照片、基本資訊和連結', 'Business photos, contact details and links in Overview'],
        title: ['編輯商家資訊', 'Edit business details'],
        text: ['在「總覽」新增店內照片，更新地址、電話、菜單和社群連結。',
          'Open Overview to add photos, update your address and phone number, or change your menu and social links.'],
      },
      {
        src: 'images/portal-2.svg', width: 1510, height: 861,
        alt: ['「活動」頁面上的活動清單和「新增活動」按鈕', 'Event listings and the Add event button on the Events page'],
        title: ['管理活動', 'Manage events'],
        text: ['在「活動」查看即將舉辦或已結束的活動。要安排下一場品酒會，點選「新增活動」。',
          'Open Events to review upcoming and past events. Select Add event to schedule your next tasting.'],
      },
    ],
  },
  {
    id: 'partnership',
    label: ['合作計畫', 'Partnership'],
    title: ['帶喜歡葡萄酒的人，找到你的店。', 'Bring wine lovers to your door.'],
    shots: [
      {
        file: 'area6-2', alt: ['貴賓款待計畫的合作邀請與「我有興趣」按鈕', 'Program invitation with the “I’m interested” button'],
        title: ['貴賓款待計畫・籌備中', 'Member Benefits Program · Coming soon'],
      },
    ],
  },
];

const imageFile = shot => shot.src || `merchant-claim/images/${shot.file}.webp`;
const claimImages = sections.flatMap(({ shots, portals = [] }) => [...shots, ...portals].map(imageFile));

function portalPreview(shot, image) {
  return `<a class="claim-image portal-preview" href="/${shot.src}" aria-haspopup="dialog">
            <span class="claim-sr">${copy('放大查看', 'Enlarge image')}</span>
            <span class="portal-zoom" aria-hidden="true">
              <svg viewBox="0 0 20 20" width="18" height="18" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" fill="none">
                <circle cx="8" cy="8" r="6"/><path d="m12.5 12.5 5 5M5.5 8h5M8 5.5v5"/>
              </svg>
            </span>
            ${image}
          </a>`;
}

function figure(shot, { first = false, preview = false } = {}) {
  const [zh, en] = shot.alt;
  const portal = shot.portalLink ? `<a class="claim-link" href="https://golden.grapes.com.tw/">golden.grapes.com.tw <span aria-hidden="true">↗</span></a>` : '';
  const image = `<img src="/${imageFile(shot)}" width="${shot.width || 780}" height="${shot.height || 1688}"
              ${first ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async"
              alt="${escapeHtml(en)}" data-alt-zh="${escapeHtml(zh)}">`;
  return `        <figure>
          <figcaption>
            <strong>${copy(...shot.title)}</strong>${shot.text ? `
            <p>${copy(...shot.text)}</p>` : ''}${portal}
          </figcaption>
          ${preview ? portalPreview(shot, image) : `<div class="claim-image">
            ${image}
          </div>`}
        </figure>`;
}

function portalGroup(portals) {
  return `        <div class="claim-portals">
          <div class="portal-intro">
            <strong>${copy('連線後，在電腦上管理商家', 'Connect and start editing')}</strong>
            <p>${copy('核對連線碼，在手機上確認連接，就能用電腦編輯商家資訊和管理活動。點選下方圖片可放大查看。',
              'Match the codes and confirm on your phone. You can now edit your listing and manage events on your computer. Tap an image to zoom in.')}</p>
          </div>
          <div class="portal-stack">
${portals.map(shot => figure(shot, { preview: true })).join('\n')}
          </div>
        </div>`;
}

function portalViewer() {
  return `    <dialog id="portal-viewer" aria-labelledby="portal-title" aria-describedby="portal-description">
      <div class="portal-toolbar">
        <strong id="portal-title"></strong>
        <button type="button" id="portal-out"><span class="claim-sr">${copy('縮小', 'Zoom out')}</span><span aria-hidden="true">−</span></button>
        <button type="button" id="portal-in"><span class="claim-sr">${copy('放大', 'Zoom in')}</span><span aria-hidden="true">+</span></button>
        <button type="button" id="portal-close" autofocus><span class="claim-sr">${copy('關閉預覽', 'Close preview')}</span><span aria-hidden="true">×</span></button>
      </div>
      <div class="portal-canvas"></div>
      <p id="portal-description"></p>
    </dialog>`;
}

function navigation() {
  const links = sections.map(({ id, label }, i) => `        <a href="#${id}"${i ? '' : ' aria-current="location"'}>
          <span class="claim-number" aria-hidden="true">0${i+1}</span>${copy(...label)}
        </a>`);
  return `    <nav class="claim-nav" aria-labelledby="claim-contents">
      <span class="claim-sr" id="claim-contents">${copy('認領店家目錄', 'Guide contents')}</span>
      <button type="button" aria-controls="claim-links" aria-expanded="false" hidden>
        <span class="claim-number">01 / 06</span>
        <span class="claim-active">${copy(...sections[0].label)}</span>
        <span class="claim-menu-label">${copy('目錄', 'Contents')}</span>
      </button>
      <div id="claim-links">
${links.join('\n')}
      </div>
    </nav>`;
}

function startClaim() {
  return `        <details class="claim-start">
          <summary>${copy('立即認領', 'Start your claim')}<span aria-hidden="true"></span></summary>
          <div class="claim-instructions">
            <p>${copy('登入 Yellow Grapes，搜尋並打開你的店家頁面。滑到下方點選「認領商家」，選擇聯絡管道，再點選「提交認領申請」。',
              'Sign in to Yellow Grapes and find your listing. Scroll down to Claim business (認領商家), choose how we can reach you and tap Submit claim request.')}</p>
            <p>${copy('收到解鎖密碼後，回到個人頁，在店家卡片輸入密碼，即可開始管理。',
              'When you receive your passkey, enter it on the business card in your profile to unlock the listing.')}</p>
            <div class="downloads">${storeBadges}</div>
          </div>
        </details>`;
}

function controls({ id, shots, portals }) {
  return `      <div class="claim-controls" hidden>
        <span aria-live="polite" aria-atomic="true">${copy('圖片', 'Image')} <span class="claim-count">1</span> / ${shots.length + (portals ? 1 : 0)}</span>
        <button type="button" aria-controls="${id}-images" disabled>
          <span class="claim-sr">${copy('上一張', 'Previous image')}</span><span aria-hidden="true">←</span>
        </button>
        <button type="button" aria-controls="${id}-images">
          <span class="claim-sr">${copy('下一張', 'Next image')}</span><span aria-hidden="true">→</span>
        </button>
      </div>`;
}

function sectionMarkup(section, index) {
  const { id, title, subtitle, shots } = section;
  const heading = `<h${index ? 2 : 1} id="${id}-title">${copy(...title)}</h${index ? 2 : 1}>`;
  const open = `    <section id="${id}" aria-labelledby="${id}-title" tabindex="-1">`;
  if (id === 'partnership') {
    return `${open}
      <div class="claim-invitation">
        ${heading.replace('，找到', '，<br>找到')}
        <p>${copy('我們正在邀請首批店家成為我們的合作伙伴，一起帶大家認識你的店、認識葡萄酒。',
          'Join us as one of our first partners. Together, we’ll introduce people to your venue and the wines you love.')}</p>
        <p>${copy('今晚去哪裡喝一杯？週末哪裡有品酒會？當有人帶著這些問題打開 Yellow Grapes，就能在地圖上找到你的店，看看你挑了什麼葡萄酒、哪些活動即將到來。',
          'Where can I go for a glass tonight? Is there a tasting this weekend? When people open Yellow Grapes with those questions, they can find you on the map, explore the wines you’ve chosen and see which events are coming up.')}</p>
        <p>${copy('成為我們的合作伙伴，只要為貴賓會員準備一份小禮。比如，客人點一杯酒，你就招待一份點心，讓第一次來店的客人也試試你設計的餐酒搭。這份禮遇由你決定，我們不收合作費，也不抽成。',
          'To become a partner, all you need to do is offer our members a small treat. For example, you could serve a complimentary bite with a glass of wine so first-time guests can try a pairing you’ve created. You choose the offer. There’s no fee to join, and we take no commission.')}</p>
        <a class="claim-link" href="mailto:contact@grapes.com.tw">${copy('聯絡我們', 'Contact us')} <span aria-hidden="true">↗</span></a>
      </div>
${figure(shots[0])}
    </section>`;
  }

  const intro = index === 0;
  const slides = shots.map((shot, i) => figure(shot, { first: intro && i === 0 }));
  if (section.portals) slides.push(portalGroup(section.portals));
  return `${open}
      <div class="claim-heading">
        ${heading}${subtitle ? `
        <p class="claim-overview">${copy(...subtitle)}</p>` : ''}
${intro ? startClaim() : ''}
      </div>
${controls(section)}
      <div class="claim-gallery" id="${id}-images" role="group" aria-labelledby="${id}-title">
${slides.join('\n')}
      </div>
    </section>`;
}

function renderMerchantClaim({ path, zh, en }) {
  const version = file => createHash('sha256')
    .update(readFileSync(join(__dirname, '../merchant-claim', file))).digest('hex').slice(0, 12);
  return layout({
    path,
    title: { zh: `${zh} — Yellow Grapes`, en: `${en} — Yellow Grapes` },
    description: '在 Yellow Grapes 認領店家，管理店家資訊與酒單、發布葡萄酒活動，並邀請夥伴一起管理。 Claim your listing, update your wine list and publish events.',
    languages: ['zh', 'en'], initial: 'zh',
    head: `  <link rel="stylesheet" href="/merchant-claim/claim.css?v=${version('claim.css')}">
  <script defer src="/merchant-claim/claim.js?v=${version('claim.js')}"></script>`,
    main: `  <main id="main" class="claim-page">
${navigation()}
${sections.map(sectionMarkup).join('\n')}
${portalViewer()}
  </main>`,
  });
}

module.exports = { renderMerchantClaim, claimImages };
