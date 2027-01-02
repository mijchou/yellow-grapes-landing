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

Visit [the collection](http://127.0.0.1:4173/) and [the phone preview](http://127.0.0.1:4173/mobile-preview/). Set `GUIDE_PREVIEW_IMAGES` to a local directory containing `1.jpg`, `2.jpg` and `3.jpg` for the fictional examples. Without images the preview demonstrates text covers. The sample text and preview images stay local. The landing build generates only forwarding pages for the old guide URLs.

With the local guide preview running, use `python3 guide-service/test/check_preview.py` with Python Playwright to check the card links, both languages, PNG download and simulated file sharing. Set `BROWSER=webkit` to repeat in WebKit. Public readers can copy the article link and add it to a Link sticker in Instagram. The private editor preview keeps sharing disabled.

The explicit integration check `node guide-service/test/dev-check.js` uses the current gcloud account, reads six public development shops, and exercises the server operations against real Firestore and Storage. It creates only temporary records under `guideChecks/{randomId}` and `_guides/checks/{randomId}/` in `yellow-grapes-dev`. It attempts cleanup in a finally block. It does not test the signed-in browser session or dispatch to GitHub. Run `node guide-service/prepare.js` first after template edits.

In the master panel run `flutter test test/guides_screen_test.dart`, `flutter build web` and `npm --prefix functions test`. In the app run `flutter test test/services/guide_map_service_test.dart test/services/deep_link_service_test.dart` on the host. Reserve device checks for physical iOS and Android hardware.

## Data and release boundaries

* `guideAdmin` in `asia-east1` is the only editor endpoint. It requires Firebase App Check, a panel admin claim and no owner portal merchant claim. Client applications have no direct access to draft records or custom cover files. Keep the existing Firestore and Storage rules. Production guide records live in the separate `yellow-guides` database. The worker has read-only access to the app database and reads only five merchant fields. Development uses its own default database. Check the actual deployed rules and reject anonymous, ordinary user and owner portal sessions in each environment.
* The editor and worker use `guideDrafts`, `guideSlugs`, `guideRevisions/{id}/versions`, `guideReleases`, `guideJobs/current` and the `_guides/` prefix of the environment's media bucket. Source merchants and their photos are read-only. Custom covers are re-encoded and stored privately. The original upload is discarded. Public images are re-encoded, stripped of metadata and stored under content hashes.
* `queueGuideMerchant` only queues a rebuild for a referenced merchant when publication, title or gallery fields change. `publishGuides` checks the queue every minute and reconciles hourly. A network failure delays the job. Confirmed deletion removes just the affected content. A fresh generation supersedes stale job results. A manual retry uses the last requested revision, excluding any subsequent draft edits. The production job trigger starts a publication immediately after a save-and-publish request.
* Development writes private packages only. Production publishes a complete version to `yellow-grapes-guides-prod`. The worker builds the guide list, articles, photos, map files, styles, fonts and sitemap from approved revisions. It checks for a newer edit before releasing. The worker verifies published versions and withdrawn pages before reporting success. It skips unchanged releases on hourly checks.
* The app reads `/guidePublic/guides/{slug}/map.json` from the existing Firebase function. The function serves the same map as `https://guides.grapes.com.tw/{slug}/map.json`. It accepts only validated slugs. An unavailable guide returns 404 and an upstream failure returns 503. The app checks the listed shops again before displaying them.
* The guide and event publishers use [the same upload code](../scripts/hosting-release.js). Their target site IDs are fixed separately. The Firebase CLI Hosting entry in `firebase.json` belongs to the app link fallback site. It never deploys articles.

## Release and recovery

1. Run the checks above. Keep the dev worker private. For development deploy only the named guide functions needed for the check in `yellow-grapes-dev`. Never use the production site for fictional guides.
2. Confirm the Firebase Hosting site ID and project. The production worker `guide-worker@yellow-grapes-prod.iam.gserviceaccount.com` uses the custom role `guideHostingPublisher` for `firebasehosting.sites.get` and `firebasehosting.sites.update` in addition to its existing guide access. This grant applies to every Hosting site in the project. The publisher targets only `yellow-grapes-guides-prod`. Obtain approval for the scope before changing IAM. Keep the app database read-only for the worker.
3. For the initial move, stage only the approved editions and compare [the Firebase site](https://yellow-grapes-guides-prod.web.app/) with the old index, shop order and image files. In HiNet's `grapes.com.tw` zone, Firebase requested a CNAME from `guides` to `yellow-grapes-guides-prod.web.app`. Keep the other records intact. Wait for Firebase to report a connected domain and verify the custom HTTPS address before changing any links. Recheck the old inventory for edits or withdrawals.
4. Set `GUIDES_DELIVERY=hosting` in the gitignored `guide-service/.env.yellow-grapes-prod`. Preserve `GUIDES_LINKS_READY` at its current value. This flag controls the separate map button rollout. Coordinate the switch between edits and let any current publish complete. Deploy only the relevant guide functions. The predeploy step copies the current shared assets.

```sh
firebase deploy --project yellow-grapes-prod --only functions:guides:guideAdmin,functions:guides:guidePublic,functions:guides:queueGuideMerchant,functions:guides:publishGuides,functions:guides:onGuideRequested
```

5. Confirm a production publication through the worker. Check that both articles, their selected shops and photos, sharing metadata and the sitemap match. Run `node scripts/check-guide-move.js` before the landing deployment. The first deployment requires a matching index and an app map served by the new worker. Retire the old guide poll and snapshot assembly together with the landing change. Test the old links and the new navigation. A known bookmark gets an immediate HTML redirect. The 404 page forwards other validated guide slugs in the browser.
6. Refresh the shared navigation in the events publisher, update the master panel and deploy `hosting:yellow-grapes-links` with the existing Play signing fingerprint. The app source targets the new reader and can ship in its next regular release. On physical devices, check both app and browser paths, including an unavailable guide. Keep the existing app link domains and invitation routes unchanged.

If a deployment fails before the switch, keep the existing guide pages live. Pause the worker with `guideJobs/current.paused` and let active jobs finish before recovery. Preserve drafts, reservations and the last approved versions. Before restoring any Hosting release, check that it excludes later withdrawals and removed photos. Otherwise rebuild from the current approved revisions. Resume and verify the index, articles, map data, images and any expected 404s. Check Firebase Hosting usage and retained versions as the collection grows.
