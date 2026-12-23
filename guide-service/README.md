# Publishing 選店指南

Open **選店指南 → 新增指南** in the master panel. Use a short, permanent URL name such as `taipei-wine-bars`. Chinese text, a month, at least one public shop and a selected photo or custom cover are required to publish. Partial translations stay private until **一併發布英文版** is selected and all English fields are filled in. Headings use `## `, bold uses `**文字**` and links use `[文字](https://example.com)`. Separate paragraphs with blank lines.

Search by merchant name and check the area before adding a branch. The shop arrows set the order on the page and app map. Select individual photos, adjust their order separately and click a selected thumbnail to choose the cover. An optional custom image replaces the card and sharing cover. It also supplies the still image if the gallery is empty. The two sliders set the crop position. Check the desktop and phone preview before publishing.

Saving keeps the live edition unchanged. Confirming publication saves pending edits and freezes one revision. Confirming withdrawal preserves the draft and URL reservation. The list refreshes during a pending operation. Check **需要更新** for missing shops or photos. Review both language editions manually since automatic removal leaves editorial prose intact. The last public shop disappearing withdraws the guide. After that, republish explicitly to restore it.

## Local checks

Use Node 22 for the worker, including its native Sharp dependency. From the landing repository run these commands.

```sh
npm ci
npm ci --prefix guide-service
npm run build
npm test
npm run test:guides
npm ci --prefix events
npm run test:events
npm run preview:guides
```

Visit [/guides/](http://127.0.0.1:4173/guides/) and [/guides/mobile-preview/](http://127.0.0.1:4173/guides/mobile-preview/). Set `GUIDE_PREVIEW_IMAGES` to a local directory containing `1.jpg`, `2.jpg` and `3.jpg` for the fictional examples. Without images the preview demonstrates text covers. The ordinary build uses the empty collection. Neither the sample text nor the preview images are assembled into the site.

The explicit integration check `node guide-service/test/dev-check.js` uses the current gcloud account, reads six public development shops, and exercises the server operations against real Firestore and Storage. It creates only temporary records under `guideChecks/{randomId}` and `_guides/checks/{randomId}/` in `yellow-grapes-dev`. It attempts cleanup in a finally block. It does not test the signed-in browser session or dispatch to GitHub. Run `node guide-service/prepare.js` first after template edits.

In the master panel run `flutter test test/guides_screen_test.dart`, `flutter build web` and `npm --prefix functions test`. In the app run `flutter test test/services/guide_map_service_test.dart test/services/deep_link_service_test.dart` on the host. Reserve device checks for physical iOS and Android hardware.

## Data and release boundaries

* `guideAdmin` in `asia-east1` is the only editor endpoint. It requires Firebase App Check, a panel admin claim and no owner portal merchant claim. Client applications have no direct access to draft records or custom cover files. Keep the existing Firestore and Storage rules. Production guide records live in the separate `yellow-guides` database. The worker has read-only access to the app database and reads only five merchant fields. Development uses its own default database. Check the actual deployed rules and reject anonymous, ordinary user and owner portal sessions in each environment.
* The only server writes are to `guideDrafts`, `guideSlugs`, `guideRevisions/{id}/versions`, `guideReleases`, `guideJobs/current` and the `_guides/` prefix of the environment's media bucket. Source merchants and their photos are read-only. Custom covers are re-encoded and stored privately. The original upload is discarded. Public images are re-encoded, stripped of metadata and stored under content hashes.
* `queueGuideMerchant` only queues a rebuild for a referenced merchant when publication, title or gallery fields change. `publishGuides` checks the queue every minute and reconciles hourly. A network failure delays the job. Confirmed deletion removes just the affected content. A fresh generation supersedes stale job results. A manual retry uses the last requested revision, excluding any subsequent draft edits. The production job trigger starts a publication immediately after a save-and-publish request.
* Development writes private packages only. The production reader serves just the collection, selected photos, articles and map data named by the active package. The worker verifies all current pages and maps. The reader has access only to prepared packages. It cannot access either database or private covers. GitHub Pages serves a static copy for crawlers and disconnected readers. The guide script replaces stale content with the current Firebase edition. New slugs use the same reader in the 404 template until the next snapshot. Search engines and social previews may take longer to reflect a change.
* The public `/guides/{slug}/map.json` contains selected IDs, titles, slug, schema and version. It contains no coordinates. The app requests only those merchants, rechecks discoverability and only pins public locations. Reading and sharing the article never requires the app.

## Release sequence

1. Build the site so `dist/output.css` is current. Prepare and test the worker. Deploy only the guide functions to development. Use the explicit command below. Never use an untargeted Firebase deployment.

```sh
firebase deploy --only functions:guides:guideAdmin,functions:guides:queueGuideMerchant,functions:guides:publishGuides --project yellow-grapes-dev --non-interactive
```

2. Verify the development panel as an administrator. Save and reopen a draft, try a rejected translation, preview, stage, revise and withdraw. Development staging is labelled **開發版已產生（未公開）**. The app map host and production public URLs stay separate.
3. Production uses a separate Firestore database named yellow-guides in asia-east1. The dedicated guide-worker service account has database-user permission there, viewer permission on the app database, and Eventarc delivery. Restrict its bucket permissions to read merchant gallery files and manage guide covers and packages. The guide-reader account needs only object viewer on _guides/packages/. Keep both identities separate from admin users. Confirm private triggers are invokable by Eventarc and the scheduler.
4. Configure the production function environment with GUIDES_DELIVERY=firebase. Leave GUIDES_LINKS_READY=false until the mobile release is verified. Deploy only the guideAdmin, queueGuideMerchant, guidePublic, onGuideRequested and publishGuides functions in the guides codebase. Keep the existing panel launch procedure. Run the panel’s run_prod.sh locally, log in and select 選店指南.
5. For static snapshots, use GitHub workload identity federation with the main-branch deployment workflow only. Set GUIDE_IDENTITY_PROVIDER and GUIDE_DELIVERY=enabled. Allow reads on _guides/packages/ and management of _guides/base/ only. A standard deployment generates the policy pages and establishes the confirmed baseline. The guide-poll workflow compares the public Firebase and Pages release stamps every five minutes, using its own ephemeral GitHub token to request a snapshot of an approved digest. No personal GitHub token is stored in Firebase. Polling can be delayed. Run the preview workflow manually after long inactivity if GitHub has disabled scheduling.
6. The dedicated yellow-grapes-links.web.app site is for app links and install fallbacks only. Deploy hosting:yellow-grapes-links with the public Play signing fingerprint. Check both association files, store links and article return paths. No invitation link belongs on this host.
7. Release the app with the production Android filter and iOS associated domains. On physical devices check cold and warm launches, anonymous use, multiple cities, list-only shops, merchant sheets, restoring filters, messages and browsers, withdrawal and missing-app fallback. Enable GUIDES_LINKS_READY=true after verification. Redeploy publishGuides, onGuideRequested and guideAdmin and republish the approved guides.

## Recovery

Set `guideJobs/current.paused` to true to prevent further Firebase releases, then check any already-dispatched workflow and the requested package pointer before running a normal site deployment. An existing workflow may finish. Do not disable the GitHub delivery variable as a rollback. Preserve the last confirmed baseline and drafts. Restore a validated package that excludes all withdrawn content, or build a clean collection excluding affected guides. Recheck the index, article URLs, map files and selected images. Clear the pause, retry pending changes and confirm the queue drains. Monitor failed jobs, function duration, image storage and background reads as the collection grows.
