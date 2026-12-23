# Yellow Grapes wine events

The event site serves complete HTML pages, static JSON, a sitemap and optimized images. The browser reads only files on the events site. No Firebase client, API keys, or per-visit database queries are needed. Firestore remains the source for the app, master panel and portal.

| Environment | Firebase project | Dedicated Hosting site | Canonical URL |
| --- | --- | --- | --- |
| Development | `yellow-grapes-dev` | `yellow-grapes-events-dev` | https://yellow-grapes-events-dev.web.app |
| Production | `yellow-grapes-prod` | `yellow-grapes-events-prod` | https://events.grapes.com.tw |

## Preview and test

Use Node 22 for the event package. From the landing repository root run the following commands.

```sh
npm ci --prefix events
npm run test:events
npm run preview:events
```

Open [the local calendar](http://127.0.0.1:4174/). All fixture listings are fictional. Set `PORT` if the default is busy. Restart after editing. The preview and tests prepare a private copy of the current shared layout, font, styles and language script. Rebuild the landing CSS first if its source changed.

- Run `npm test` for existing app links, navigation, policies and the Pages launch switch. Run `python3 events/test/check_preview.py` with Python Playwright and Chromium installed while the preview is running for English and Traditional Chinese browser checks.
- For the worker integration test, run an isolated Firestore emulator on a loopback port using project ID `demo-yellow-grapes-events`. Run `FIRESTORE_EMULATOR_HOST=127.0.0.1:8867 node --test events/test/worker.integration.js` with the matching port. It uses an in-memory bucket and Hosting substitute. The test refuses a remote database.
- A separate manual integration test, `node events/test/hosting-smoke.js --replace-dev-samples`, **replaces the dedicated development site** with fictional listings, edits them, archives one and withdraws them. Run only with the development publisher paused and a disposable development release. It uses the active gcloud account. It ends with an empty calendar. Resume with a forced refresh after testing if a previous development feed needs restoring.
- Run `npm --prefix events run audit:events -- yellow-grapes-dev` with Application Default Credentials for a read-only dry run. Use the corresponding production project only during authorized preflight. The audit reads all active merchants and related public records. It may download new images. Review its counts, estimated compressed bytes, issue list and withdrawals. Exit code 2 means data or media issues need review. Resolve missing and duplicate IDs through the existing editor or an approved repair before launch. The publisher never assigns IDs or writes to merchants.

## What gets published

1. The merchant trigger compares the fields used by public discovery. Two additional triggers pick up changes to `event_partners` and `event_description_formats`. They mark the merchant for a new read. Late notifications can never replace a merchant with the contents of an old notification.
2. Once a minute a scheduled function checks the private `_event_publisher/control.json` object in the media bucket. The publisher is disabled by default. An enabled run with changes takes a lease and rereads the affected merchants. A full scan runs on initialization, on request and once a day. Each run resolves linked venues against the current catalog.
3. The first release starts with active and upcoming events. The organizer must be active with positive priority and map discovery enabled. A listing needs a visible, named, dated event and a stable ID. The public path is derived from the organizer ID and event ID. Dates use the event zone, then the organizer zone, then Taipei for Taiwan. Events with no end time expire at the next local midnight. An earlier end clock means next day.
4. Published events remain available after expiry while publicly retained. At the deadline the page loses registration and active Event markup, gains an ended label and points visitors to upcoming events. Hidden or removed listings disappear from the next release, including their private-to-that-page images. A direct visit receives HTTP 404. Search engines, other platforms and browser caches may retain earlier copies.
5. `lib/build.js` transforms published event crops only. The uploader uses a fresh name for each crop. Hosting reuses unchanged files by hash. A missing photo uses a fallback and triggers a later retry. Download tokens, editing sources, member records and full Firestore documents stay out of public files.
6. `lib/hosting.js` builds and finalizes a [Hosting version](https://firebase.google.com/docs/hosting/api-deploy) before releasing it. A newer edit or a lost lease blocks stale publication. The worker stores its private index, archive IDs and manifest in `_event_publisher/current.json.gz` in the project's media bucket. Protect this object from public access and lifecycle deletion. Preserve a recovery copy before resets. The browser never requests this object.
7. `/upcoming-events.json` contains summary data only. HTML and this feed come from the same projection. The calendar filters dates locally and uses static city pages. Visible tabs check a small revision file once a minute and on return. Each event has a separate revision file. The current cache policy is 30 seconds. One to two minutes is a target for a new visit under normal load. Long uploads, retries and an already open tab can add time.

## Deployment and activation

Deploy the named Functions codebase independently. GitHub Pages never deploys these functions. The Firebase CLI runs `prepare-assets.js` before upload. Re-deploy this package when the shared layout changes.

1. Both dedicated sites have been created. Check the target project, billing, service permissions and site ID with `firebase hosting:sites:list --project <project-id>`. Verify the mapping in `lib/hosting.js`. Never target the wine list, default site or portal.
2. Choose a runtime identity for each environment. In the gitignored file `events/.env.<project-id>` set `WINE_EVENTS_RUNTIME_SA` to its full service account email. Use runtime credentials and keep keys out of the repository. Check the permissions below before deploying.
3. Run `firebase deploy --only functions:wine-events --project yellow-grapes-dev`. Verify the four function names, Taiwan region, and retry prompt. Acknowledge retries only for the three queue triggers. Review any deletion prompt separately. Confirm the scheduled function can run. After release approval repeat for `yellow-grapes-prod` with the production mapping and data audit.
4. Use `node events/operator.js yellow-grapes-dev status` with operator credentials to verify the target. Run `node events/operator.js yellow-grapes-dev enable` to activate development. Substitute the production project only for the production rollout. The operator tool preserves pending IDs and the current lease. The next scheduled run reads active records and publishes the new site. A development site with `noindex` is still public. Use only public-safe records. Validate an edit, overnight end, hidden event and deletion. Verify files, app fallback, headers, social metadata, thumbnails and elapsed time. Check installed-app links on actual iOS and Android devices. Android requires the existing Play signing association on the landing domain.
5. The production custom domain is registered with [Firebase Hosting](https://firebase.google.com/docs/hosting/custom-domain). Its HiNet DNS record is a CNAME from `events` in the `grapes.com.tw` zone to `yellow-grapes-events-prod.web.app`. Check the current Hosting requirements before changing DNS. Verify the certificate and pages on `https://events.grapes.com.tw`, robots instructions, sitemap, old links and missing-event response. Keep the existing records for other subdomains and the GitHub Pages CNAME unchanged.
6. The landing site links directly to the production calendar. After publishing a layout change, verify the main navigation, both `/wine-events/` and `/monthly-events/` redirects, the calendar’s home and download links, and the store links.

## Runtime access

- The second-generation Firestore triggers need `roles/eventarc.eventReceiver` on the project and `roles/run.invoker` on each of their three private Cloud Run services. Check the actual Eventarc service account after deployment. A deployment can succeed while deliveries return 403. Grant invocation to that account on `queuewineevents`, `queuewineeventpartners` and `queuewineeventformatting` individually. The scheduler's configured OIDC identity needs invocation access to `publishwineevents`. Keep these services private.
- The runtime needs only `datastore.entities.get` and `datastore.entities.list` for Firestore. These permissions can read all documents if granted project-wide. The publisher makes no database writes. The queue, lease and activation flag share one private Storage object. Writers use generation preconditions to preserve concurrent edits.
- Allow reading published merchant crops under `merchants/<id>/events/` and maintaining the private queue and snapshot under `_event_publisher/` in the project's media bucket. Only the runtime needs this access. No new public Storage or Firestore rule is required.
- The publisher verifies the site and releases versions through the [Hosting API](https://firebase.google.com/docs/projects/iam/permissions). The account needs Hosting site read and update access. A project-level grant can affect other sites. The application also checks the target project and exact site ID before every upload.
- If a scheduled job was paused during setup, resume only `firebase-schedule-publishWineEvents-asia-east1` in the intended project when ready. The control flag and the scheduler must both permit publication.

The runtime and Eventarc identity is `wine-events@<project-id>.iam.gserviceaccount.com` in each environment. The project custom role `wineEventsPublisher` contains the two Firestore and two Hosting permissions above. The two bucket-level grants on `yellow-grapes-dev-media` use the conditions below. Production uses the same conditions with the bucket name `yellow-grapes-prod-media` in its own project.

| Role | IAM condition |
| --- | --- |
| `roles/storage.objectViewer` | `resource.name.startsWith('projects/_/buckets/yellow-grapes-dev-media/objects/merchants/') && resource.name.extract('/merchants/{id}/events/') != ''` |
| `roles/storage.objectUser` | `resource.name.startsWith('projects/_/buckets/yellow-grapes-dev-media/objects/_event_publisher/')` |

For cloud validation, route a temporary development build's three triggers and its worker query to a separate test collection. Use a fictional listing and a uniquely named test poster. Verify that each write changes the queue revision and that a scheduled release reaches Hosting. Check the public page, calendar, feed, sitemap and thumbnail after creation and edits. Move the listing into the past, verify the archived page, hide it and verify HTTP 404 for the page and poster. Delete only the test documents and poster, wait for the queue to drain and pause publication. Remove the temporary triggers, deploy the normal codebase, verify its trigger filters and perform a full refresh after reviewing the data audit. Never create a test merchant in the app collection for this check.

## Operations and recovery

- Check the control record for `lastSuccess`, `lastFailure`, `nextEnd`, `retry`, `lockUntil` and `inFlight`. Times are epoch milliseconds. A newer edit or pause during an upload sets `lastSuperseded` and leaves the latest work queued. The worker is idle between changes and deadlines. Review Cloud Logging for failed runs, photo warnings and the message “Wine event publication delayed” for pending changes older than three minutes. Configure a log alert for that message and scheduler failures with the project’s notification channel.
- Hosting bandwidth, stored releases, scheduled invocations, background reads and image processing still cost money. Review [project-wide Hosting usage](https://firebase.google.com/docs/hosting/usage-quotas-pricing), set a release retention limit, and configure billing alerts. Reducing old deployment versions preserves the archive in the current version.
- To withdraw one event, hide it in its editor. If a trigger was missed, run `node events/operator.js <project-id> refresh` to reconcile. Verify the direct page and unreferenced images return 404 and the listing is gone from the feed and sitemap. For an urgent outage, disable the dedicated event site through Hosting if stale content cannot safely remain public.
- To pause publication run `node events/operator.js <project-id> pause`. This does not unpublish existing files. Wait for any running release to finish. The worker checks its lease and queue revision before release. Recover a missing index from a verified backup before resuming. On a bad release restore only a known safe version that excludes withdrawn content, then use the enable command and verify the rebuilt site. Avoid resetting the index, which records which ended events previously had public pages.
