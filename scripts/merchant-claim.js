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
        text: ['登入 Yellow Grapes，從地圖打開店家頁面，滑到下方點選「認領商家」。',
          'Sign in, open your listing on the map and tap Claim business (認領商家) near the bottom.'],
      },
      {
        file: 'area1-2', alt: ['店家認領申請中的 Instagram 與 Facebook 聯絡選項', 'Instagram and Facebook contact options on the listing claim form'],
        title: ['選擇聯絡方式', 'Send your request'],
        text: ['選擇 Instagram 或 Facebook 作為聯絡管道，再點選「提交認領申請」。',
          'Choose Instagram or Facebook so we can reach you, then tap Submit claim request (提交認領申請).'],
      },
      {
        file: 'area1-3', alt: ['個人頁上輸入解鎖密碼的欄位', 'The passkey field on the member page'],
        title: ['解鎖店家卡片', 'Unlock your listing'],
        text: ['收到我們傳送的解鎖密碼後，回到個人頁，在店家卡片上輸入密碼。',
          'Once we send you a passkey, go to your profile and enter it on your business card.'],
      },
      {
        file: 'area1-4', alt: ['解鎖後的店主卡片與「管理商家」按鈕', 'The Business button on the unlocked owner card'],
        title: ['開始管理店家', 'Manage your listing'],
        text: ['在店主卡片上點選「管理商家」，就能更新店家資訊、編輯酒單與發佈活動。',
          'Tap Business (管理商家) on your owner card to update your details, edit your wine list and publish events.'],
      },
    ],
  },
  {
    id: 'listing',
    label: ['店家管理', 'Your listing'],
    title: ['從營業時間到今天的酒單', 'From opening hours to today’s wine list'],
    shots: [
      {
        file: 'area2-1', alt: ['個人頁店主卡片上的「管理商家」', 'Business (管理商家) on the owner card'],
        title: ['進入管理頁面', 'Open your listing'],
        text: ['在個人頁找到你的店家，點選「管理商家」，就能開啟編輯面板。',
          'Find your venue on your profile and tap Business (管理商家) to open the editor.'],
      },
      {
        file: 'area2-2', alt: ['總覽中的地圖顯示設定、商家照片與基本資訊', 'Map visibility, photos and business details in the overview'],
        title: ['更新店家資訊', 'Keep details current'],
        text: ['換一張店內照片，寫下店家的特色，或調整營業時間與預約方式。',
          'Add a new photo, tell visitors about your venue and keep your hours and booking details up to date.'],
      },
      {
        file: 'area2-3', alt: ['葡萄酒分頁中的酒款照片、產區與單瓶售價', 'Wine list with bottle photos, regions and prices'],
        title: ['編輯葡萄酒單', 'Edit your wine list'],
        text: ['在「葡萄酒」分頁新增酒款，讓客人來店前就能看看最近有哪些酒。',
          'Add bottles under Wines (葡萄酒) so guests can browse your selection before they visit.'],
      },
      {
        file: 'area2-4', alt: ['店家活動清單中的海報、日期與顯示設定', 'Event posters, dates and visibility settings in the editor'],
        title: ['管理店內活動', 'Manage events'],
        text: ['在「活動」分頁查看接下來的品酒會、回顧過去的場次，或點選「＋」新增活動。',
          'Open Events (活動) to check upcoming tastings, revisit past events or tap + to add a new date.'],
      },
    ],
  },
  {
    id: 'events',
    label: ['活動發布', 'Events'],
    title: ['讓客人在地圖上找到活動', 'Put your next tasting on the map'],
    shots: [
      {
        file: 'area3-1', alt: ['活動編輯頁的照片、日期、時間與入場費選項', 'Event editor with photo, date, time and admission options'],
        title: ['新增活動', 'Create an event'],
        text: ['上傳活動照片，填寫名稱、日期與時間，再說明入場費用或參加條件。',
          'Choose a photo, name the event and set the date and time. Include the price or any entry requirements.'],
      },
      {
        file: 'area3-2', alt: ['店家頁面「活動」分頁中的近期場次、時間與票價', 'Upcoming events, times and prices on the listing’s Events tab'],
        title: ['在店家頁面查看', 'On your listing'],
        text: ['發布後，客人打開店家頁面的「活動」分頁，就能看到近期場次。',
          'Once you publish, guests can see upcoming dates under Events (活動) on your listing.'],
      },
      {
        file: 'area3-3', alt: ['「杯中哲學家」活動詳情頁的時間、票價與地點', 'Date, ticket price and venue for Philosophers in a Glass'],
        title: ['查看活動詳情', 'All the details'],
        text: ['點進活動，就能確認時間與地點、開啟地圖，或把活動分享給朋友。',
          'Guests can open the event to check the time and address, get directions or share it with friends.'],
      },
      {
        file: 'area3-4', alt: ['地圖上開啟「活動」篩選後顯示的店家與日期', 'Map showing venues and dates with the events filter on'],
        title: ['從地圖發現活動', 'Find events nearby'],
        text: ['開啟地圖上的「活動」篩選，附近的客人也能找到你的品酒會。',
          'People exploring the area can turn on the Events (活動) filter to find your tasting on the map.'],
      },
    ],
  },
  {
    id: 'team',
    label: ['管理員', 'Your team'],
    title: ['和店內夥伴一起管理', 'Manage your page together'],
    shots: [
      {
        file: 'area4-1', alt: ['店主卡片上的「店內夥伴」入口', 'Team (店內夥伴) on the owner card'],
        title: ['開啟店內夥伴', 'Open Team'],
        text: ['在個人頁的店主卡片上點選「店內夥伴」，查看誰正在協助管理店家。',
          'Tap Team (店內夥伴) on your owner card to see who helps manage your page.'],
      },
      {
        file: 'area4-2', alt: ['管理員名單與「邀請管理員」按鈕', 'Manager list and invitation button'],
        title: ['邀請管理員', 'Invite a manager'],
        text: ['店主可以在這裡查看管理員名單，點選「邀請管理員」邀請新夥伴。',
          'As the owner, tap Invite a manager (邀請管理員) to add a teammate.'],
      },
      {
        file: 'area4-3', alt: ['店主用手機掃描夥伴出示的帳號 QR Code', 'An owner scanning a teammate’s account QR code'],
        title: ['由店主掃描', 'Scan their code'],
        text: ['用你的手機掃描夥伴的帳號 QR Code，也可以選擇手動輸入帳號 ID。',
          'Scan your teammate’s account QR code with your phone, or enter their account ID.'],
      },
      {
        file: 'area4-4', alt: ['夥伴手機上的「我的帳號 QR Code」畫面', 'My account QR code on the teammate’s phone'],
        title: ['由夥伴出示', 'Show the account code'],
        text: ['請夥伴在自己的手機上開啟個人頁，點選個人卡片上的 QR Code，出示給店主掃描。',
          'Ask your teammate to open their profile and tap the QR symbol on their card to show you their code.'],
      },
    ],
  },
  {
    id: 'web',
    label: ['電腦版', 'Web portal'],
    title: ['換到大螢幕，輕鬆編輯酒單', 'A bigger screen for a longer wine list'],
    shots: [
      {
        file: 'area5-1', alt: ['店主卡片上的「在電腦上編輯」選項', 'Edit on computer on the owner card'],
        title: ['從手機開始', 'Start on your phone'],
        text: ['在個人頁的店主卡片下方，點選「在電腦上編輯」，開啟掃描器。',
          'On your owner card, tap Edit on computer (在電腦上編輯) to open the scanner.'],
      },
      {
        file: 'area5-2', alt: ['用手機連接網頁版的掃描畫面', 'The web sign-in scanner in the app'],
        title: ['掃描網頁上的 QR Code', 'Scan the sign-in code'],
        text: ['在電腦開啟下方連結，用手機掃描登入頁面上的 QR Code。',
          'Open the portal on your computer using the link below. Scan its QR code with your phone.'],
        portal: true,
      },
      {
        file: 'area5-3', wide: true, alt: ['Golden Grapes 網頁登入頁面上的 QR Code 與連線碼', 'Golden Grapes sign-in page showing a QR code and connection number'],
        title: ['確認連線，開始編輯', 'Confirm the connection'],
        text: ['核對手機和電腦顯示的連線碼。確認兩邊一致後，在手機上同意連線，就能在電腦上編輯店家資訊與酒單。',
          'Check that the numbers on your phone and computer match. Confirm on your phone to edit your listing and wine list on the web.'],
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
        text: ['在店主卡片上開啟「貴賓款待計畫」，點選「我有興趣」，和我們分享你的想法。禮遇經你確認後才會上線。',
          'Open the Member Benefits Program (貴賓款待計畫) on your owner card and tap “I’m interested” (我有興趣) to share your idea. Your offer goes live only after you approve it.'],
      },
    ],
  },
];

const imageFile = shot => `merchant-claim/images/${shot.file}.webp`;
const claimImages = sections.flatMap(section => section.shots.map(imageFile));

function figure(shot, first) {
  const [zh, en] = shot.alt;
  const portal = shot.portal ? `<a class="claim-link" href="https://golden.grapes.com.tw/">golden.grapes.com.tw <span aria-hidden="true">↗</span></a>` : '';
  return `        <figure${shot.wide ? ' class="claim-wide"' : ''}>
          <figcaption>
            <strong>${copy(...shot.title)}</strong>
            <p>${copy(...shot.text)}</p>${portal}
          </figcaption>
          <div class="claim-image">
            <img src="/${imageFile(shot)}" ${shot.wide ? 'width="1145" height="731"' : 'width="780" height="1688"'}
              ${first ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async"
              alt="${escapeHtml(en)}" data-alt-zh="${escapeHtml(zh)}">
          </div>
        </figure>`;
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

function controls({ id, shots }) {
  return `      <div class="claim-controls" hidden>
        <span aria-live="polite" aria-atomic="true">${copy('圖片', 'Image')} <span class="claim-count">1</span> / ${shots.length}</span>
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
        ${heading}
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
  return `${open}
      <div class="claim-heading">
        ${heading}${subtitle ? `
        <p class="claim-overview">${copy(...subtitle)}</p>` : ''}
${intro ? startClaim() : ''}
      </div>
${controls(section)}
      <div class="claim-gallery" id="${id}-images" role="group" aria-labelledby="${id}-title">
${shots.map((shot, i) => figure(shot, intro && i === 0)).join('\n')}
      </div>
    </section>`;
}

function renderMerchantClaim({ path, zh, en }) {
  const css = readFileSync(join(__dirname, '../merchant-claim/claim.css'));
  const cssVersion = createHash('sha256').update(css).digest('hex').slice(0, 12);
  return layout({
    path,
    title: { zh: `${zh} — Yellow Grapes`, en: `${en} — Yellow Grapes` },
    description: '在 Yellow Grapes 認領店家，管理店家資訊與酒單、發布葡萄酒活動，並邀請夥伴一起管理。 Claim your listing, update your wine list and publish events.',
    languages: ['zh', 'en'], initial: 'zh',
    head: `  <link rel="stylesheet" href="/merchant-claim/claim.css?v=${cssVersion}">
  <script defer src="/merchant-claim/claim.js"></script>`,
    main: `  <main id="main" class="claim-page">
${navigation()}
${sections.map(sectionMarkup).join('\n')}
  </main>`,
  });
}

module.exports = { renderMerchantClaim, claimImages };
