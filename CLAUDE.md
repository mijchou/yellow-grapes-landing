# Yellow Grapes landing site

See [README.md](README.md) for local preview, source files, tests and deployment. The homepage and legal pages share `scripts/layout.js`, `src/input.css` and `site.js`. Edit the source files and rebuild to update the generated pages.

The design uses warm ivory paper, charcoal text, fine rules and a dark footer. The wordmark, edition credit and navigation use the local Urbanist font in `fonts/`. Keep the homepage introduction free of background images and illustrations. The phone and desktop versions share one responsive layout.

The site links to email, Instagram and Threads. The historical Google Apps Script in `scripts/apps-script/contact-form.gs` is independent of the website build. The original artwork is retained in the repository. Only the app icon and social preview are currently packaged.

The iOS and Android store settings also serve the manager invitation and merchant routes. Preserve the banner marker in `scripts/build-home.js`. Publishing requires explicit approval.

## Legal pages (Terms & Privacy)

`/terms` and `/privacy` are **build-time snapshots** of policies whose single
source of truth is **Firestore** — never edit policy text in this repo.

- **Source of truth:** Firestore project **`yellow-grapes-prod`**, collection
  **`legal_documents`**, docs **`tos`** and **`privacy_policy`**. Fields read:
  `current_version` (int), `updated_at` (Timestamp → "Last updated"),
  `articles_zh` / `articles_en` (arrays of `{ title, body }`, plain text). These
  are authored by the sibling **master panel**; the app reads the same docs.
- **Build mechanism:** `npm run build:legal` (`scripts/build-legal.js`) fetches
  the docs with the **Firebase Admin SDK** (a trusted server-side read that
  bypasses security rules — no public reads, no rule changes) and renders
  `terms.html` / `privacy.html` via the shared layout and stylesheet. Both languages render with the same 中/EN
  toggle as the landing page. **Nothing is fetched at runtime; no Firebase SDK
  ships to the browser.** The rendered pages are **gitignored** CI artifacts.
- **All paths/IDs/locales** live in one object: `scripts/legal.config.js`.
- **Public URLs:** `/terms`, `/privacy` — baked into the app
  (`yellow_grapes_app/.../legal_acceptance_dialog.dart`) and the App Store /
  Play listings. **Do not change them.**
- **⚠ Redeploy after editing a policy:** editing in the master panel writes to
  Firestore but does **not** trigger a landing deploy. After editing, re-run the
  deploy (GitHub → **Actions → Deploy to GitHub Pages → Run workflow**). The
  visible **"Last updated"** date (from `updated_at`) is the drift safeguard — if
  it looks stale on the live page, you forgot to redeploy.

### One-time manual setup (Firebase + GitHub)

1. **Service-account key** (read access to Firestore): Firebase Console → project
   **`yellow-grapes-prod`** → ⚙ **Project settings → Service accounts → Generate
   new private key**. Downloads a JSON file. Keep it secret; never commit it
   (`.gitignore` covers `service-account*.json`).
2. **GitHub secret:** repo **Settings → Secrets and variables → Actions → New
   repository secret** → name **`FIREBASE_SERVICE_ACCOUNT`**, value = the entire
   JSON file contents.
3. **Pages source:** repo **Settings → Pages → Build and deployment → Source →
   GitHub Actions** (one-time switch from "Deploy from a branch"). The custom
   domain is preserved via the `CNAME` file in the artifact.
4. **Local preview (optional):** `export GOOGLE_APPLICATION_CREDENTIALS=/path/to/key.json`
   then `npm run build:all` and `npm run preview`. The build
   script also accepts `FIREBASE_SERVICE_ACCOUNT` (JSON string) like CI does.

No Firestore rule changes are required — the Admin SDK bypasses rules.

## Gotchas

- **Node 18** pins this to Tailwind **v3**. Tailwind v4 needs Node 20+ and a
  different (CSS-first) config; don't `npm install tailwindcss@latest` without
  bumping Node and migrating the config.
- `tailwindcss --watch` exits instantly when stdin is closed (non-interactive /
  background shells). Run `npm run watch` in a real terminal/TTY.

## Outstanding TODOs
- OG/Twitter preview uses the portrait `app-map.png` (crops in wide cards); a
  dedicated 1200×630 `images/og.png` would preview better.
- Set the `PLAY_APP_SIGNING_CERT_SHA256` secret to the Play **app signing**
  certificate when available. Missing configuration omits Android associations;
  malformed supplied values fail the build. The upload/debug certificate is not a substitute.


### Shared merchant and event links (29 October 2026)

The shared route is `/merchant/?id=MERCHANT_ID&event=EVENT_ID` (omit `event` for a merchant). `merchant/index.html` provides the branded fallback and event-aware heading. Both store URLs are configured for the public production listings. `scripts/assemble-site.js` packages this page, its assets, store configuration, and associations for GitHub Pages. Missing Android signing configuration omits `assetlinks.json` but still generates iOS associations; a malformed supplied fingerprint fails the build. Publishing requires explicit approval for the prepared update.

### Account deletion page (6 November 2026)

`/delete-account/` (`delete-account/index.html`) is the **Delete account URL** in the Google Play Data safety form. It is deliberately **not linked from `index.html`** — don't add a link. Don't change the URL. Its lists of deleted and kept data mirror the app's `deleteAccount` callable (`../yellow_grapes_app/functions/src/account.ts`) and the backup schedule (`backup-cleanup.ts`); update the page when either changes.
