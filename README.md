# Yellow Grapes

The [homepage](https://yellow.grapes.com.tw/), [privacy policy](https://yellow.grapes.com.tw/privacy) and [terms](https://yellow.grapes.com.tw/terms) are static pages in Traditional Chinese and English. They share a small Node template, a stylesheet and a language switch.

## Preview locally

Use the Node and Tailwind versions in the repository. Run `npm ci` after a fresh checkout, then `npm run preview`. Open [the local site](http://127.0.0.1:4173/). Set `PORT` to change the port. Stop the server with Ctrl+C.

The homepage and tests work without Firebase credentials. For a full preview, `npm run build:legal` generates both legal pages with read access to Firestore. It uses `GOOGLE_APPLICATION_CREDENTIALS` locally or the `FIREBASE_SERVICE_ACCOUNT` secret in CI. The preview uses the most recent local copies. If a copy is missing, the preview redirects to the published policy.

## Where to edit

| Change | Source |
| --- | --- |
| Homepage, map sections, placeholder pages and link redirects | [scripts/build-home.js](scripts/build-home.js) |
| 認領店家 page, captions, galleries and section menu | [scripts/merchant-claim.js](scripts/merchant-claim.js), [merchant-claim/claim.css](merchant-claim/claim.css), [merchant-claim/claim.js](merchant-claim/claim.js) |
| Header, footer, contact links, icons and shared page structure | [scripts/layout.js](scripts/layout.js) |
| 選店指南 pages, typography and gallery controls | [scripts/guides.js](scripts/guides.js), [guides](guides/) |
| Guide editing, private staging, app links and rollout | [Guide publication](guide-service/README.md) |
| Colors, type, spacing and responsive layout | [src/input.css](src/input.css) |
| Urbanist variable font and its SIL Open Font License | [fonts](fonts/) |
| Language choice and configured download links | [site.js](site.js) |
| Policy presentation, dates and translation fallback | [scripts/build-legal.js](scripts/build-legal.js) |
| Legal document IDs, language codes and permanent URLs | [scripts/legal.config.js](scripts/legal.config.js) |
| Public assets and app routes | [scripts/assemble-site.js](scripts/assemble-site.js) |

Use `copy('繁體中文', 'English')` in the templates for short translated labels. The homepage, Guides and Wine Events share the visitor's choice through a one-year `yg-lang` cookie on `grapes.com.tw`. Local storage preserves the choice per site if cookies are unavailable. A policy with one available language opens in that language and preserves the visitor's preference.

Run `npm run build` after editing the homepage, shared layout or CSS. Keep the generated `index.html`, `about/index.html`, `guides/index.html`, `creator-column/index.html`, `wine-events/index.html`, `monthly-events/index.html` and `dist/output.css` in sync with their sources. Both event paths forward existing bookmarks to [Wine Events](https://events.grapes.com.tw/). Use `npm run watch` for CSS editing. For changes to the shared layout or policy template, `npm run build:all` also regenerates both policies.

## Homepage artwork

The homepage serves the original files to preserve their color profiles. The Events and BYOB pictures switch between `images/mobile-{events,byo}.png` and `images/desktop-{events,byo}.png` at the same breakpoint as the desktop layout. Keep the image dimensions in `scripts/build-home.js` in sync with the PNGs.

The Taiwan map uses `images/map-huge.svg`. If Taiwan moves within the SVG, update the island dimensions and anchor in `.taiwan-art` and `.taiwan img` in `src/input.css`. Check the entire coast and all labels on desktop and mobile.

The map SVGs place embedded PNG tiles directly with `<use>` to avoid visible seams from repeating fills. Guides and Wine Events each ship their own scrolling background, `images/background-guidepage.svg` and `images/background-eventpage.svg` respectively. Keep their aspect ratios in `src/input.css` in sync with the SVG dimensions so the fades line up on long pages. Other landing subpages use `images/map-pattern.png`, the original tile at (0, 8610). Match `--page-bg` and the browser theme to the pale yellow northwest of Taiwan.

To refresh the opening photo, keep the source image’s Display P3 profile in the WebP file.

```sh
cwebp -q 91 -sharp_yuv -metadata icc images/sample.png -o images/sample.webp
```

The build excludes unused artwork in `images/legacy/`. Keep active sources for the opening photo and merchant screenshots outside the archive.

## 認領店家

Open [the local business owner guide](http://127.0.0.1:4173/merchant-claim/) with the preview server running. Edit the Chinese and English text together in `scripts/merchant-claim.js`. Run `npm run build` to refresh `merchant-claim/index.html` and the shared header.

The phone screenshots use WebP files in `merchant-claim/images/`. To refresh them, put the source PNGs in `images/merchant-claim/` and run `node scripts/prepare-claim-images.js` with `cwebp` installed. A file named `update-area2-3.PNG`, for example, takes priority over `area2-3.PNG` without overwriting it. The web portal uses `images/portal-1.svg` through `images/portal-3.svg` directly. Check that the account and sign-in QR codes and example event data are suitable for publication before releasing.

## Before publishing

1. Run `npm test` for offline checks of the page templates, translations, store settings, app links and site assembly.
2. Check the local site in both languages. Follow the visible header links and use the wordmark to return home. Verify the footer links to /privacy and /terms, the social profiles and the contact email. Test a narrow phone screen, a desktop and keyboard navigation.
3. To inspect the files for GitHub Pages, run `node scripts/assemble-site.js _site` after building all pages. Use an empty output directory. The assembly copies only listed assets and writes store configuration and app associations.

GitHub Actions publishes on a push to main or a manual deployment. The build reads the official policy text from Firestore each time. Edit policies in the master panel and run a new deployment after publication there. Keep /privacy and /terms stable for the app and store listings.

The homepage includes working fallback store links. The deployment variables `IOS_APP_STORE_URL` and `ANDROID_PLAY_STORE_URL` supply overrides. Keep the iOS banner marker in the homepage template. The existing contact service and its historical messages are independent of the website. The site links directly to email, Instagram and Threads.

## 選店指南

The [guide collection](https://guides.grapes.com.tw/) and articles are published together on the dedicated Firebase Hosting site `yellow-grapes-guides-prod`. The master panel controls their content. Run `npm run preview:guides` for a local example at [the site root](http://127.0.0.1:4173/). The [guide publisher notes](guide-service/README.md) cover testing and the first domain switch.

GitHub Pages retains forwarding pages for `/guides/`, `/creator-column/` and the original article links. Older app versions can still open a guide through `/guides/{slug}/`. On the first deployment `scripts/check-guide-move.js` checks that the new domain, app maps, articles and images are ready. Later edits in the master panel no longer trigger a Pages build.

## Wine events

The calendar is a separate Firebase Hosting site. See the [event publisher guide](events/README.md) for development, deployment, costs and recovery. Use Node 22 for this package. Run `npm ci --prefix events`, `npm run test:events` and `npm run preview:events` to open a [local calendar with fictional listings](http://127.0.0.1:4174/). The preview needs no Firebase access.

Both the landing preview and GitHub Pages link directly to the live calendar. Rebuild the shared CSS before deploying the event publisher, then refresh the calendar to update its copy of the navigation.
