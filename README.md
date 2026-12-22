# Yellow Grapes

The [homepage](https://yellow.grapes.com.tw/), [privacy policy](https://yellow.grapes.com.tw/privacy) and [terms](https://yellow.grapes.com.tw/terms) are static pages in Traditional Chinese and English. They share a small Node template, a stylesheet and a language switch.

## Preview locally

Use the Node and Tailwind versions in the repository. Run `npm ci` after a fresh checkout, then `npm run preview`. Open [the local site](http://127.0.0.1:4173/). Set `PORT` to change the port. Stop the server with Ctrl+C.

The homepage and tests work without Firebase credentials. For a full preview, `npm run build:legal` generates both legal pages with read access to Firestore. It uses `GOOGLE_APPLICATION_CREDENTIALS` locally or the `FIREBASE_SERVICE_ACCOUNT` secret in CI. The preview uses the most recent local copies. If those are missing, the two routes return a reminder to run the legal build.

## Where to edit

| Change | Source |
| --- | --- |
| Introduction, downloads, edition credit and social preview | [scripts/build-home.js](scripts/build-home.js) |
| Header, footer, contact links, icons and shared page structure | [scripts/layout.js](scripts/layout.js) |
| Ivory, ink, type, spacing and responsive layout | [src/input.css](src/input.css) |
| Urbanist variable font and its SIL Open Font License | [fonts](fonts/) |
| Language choice and configured download links | [site.js](site.js) |
| Policy presentation, dates and translation fallback | [scripts/build-legal.js](scripts/build-legal.js) |
| Legal document IDs, language codes and permanent URLs | [scripts/legal.config.js](scripts/legal.config.js) |
| Public assets and app routes | [scripts/assemble-site.js](scripts/assemble-site.js) |

Use `copy('繁體中文', 'English')` in the templates for short translated labels. The browser remembers an explicit language selection in `yg-lang`. A policy with one available language opens in that language and preserves the visitor's preference.

Run `npm run build` after editing the homepage, shared layout or CSS. Keep the generated `index.html` and `dist/output.css` in sync with their sources. Use `npm run watch` for CSS editing. For changes to the shared layout or policy template, `npm run build:all` regenerates all three pages.

## Before publishing

1. Run `npm test` for offline checks of the page templates, translations, store settings, app links and site assembly.
2. Check the local site in both languages. Follow the footer links to /privacy and /terms. On each page, use Contact to reach its footer and the wordmark to return home. Test a narrow phone screen, a desktop and keyboard navigation.
3. To inspect the files for GitHub Pages, run `node scripts/assemble-site.js _site` after building all pages. Use an empty output directory. The assembly copies only listed assets and writes store configuration and app associations.

GitHub Actions publishes on a push to main or a manual deployment. The build reads the official policy text from Firestore each time. Edit policies in the master panel and run a new deployment after publication there. Keep /privacy and /terms stable for the app and store listings.

The homepage includes working fallback store links. The deployment variables `IOS_APP_STORE_URL` and `ANDROID_PLAY_STORE_URL` supply overrides. Keep the iOS banner marker in the homepage template. The existing contact service and its historical messages are independent of the website. The site links directly to email, Instagram and Threads.
