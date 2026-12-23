# LittleZBC v3.0.1 — Modular Church Edition

A phone-first React/Vite + Firebase church site for Zephyr Baptist Church. This release preserves the complete v2.4.1 code as a separate earlier ZIP; the new edition is modular with small-church defaults, not a data migration or reset.

## v3.0.1 update (from working v3.0)

- The real church photo now fades more naturally into the brick-red homepage, with a vertical fade on small screens.
- Existing announcement and event photo descriptions appear as captions immediately below each image preview; the full-photo viewer stays available.
- Includes the corrected triviaSequence syntax in firestore.rules accepted in the test project after the v3.0 installation.
- Removes old hard-coded test-project fallbacks from Firebase configuration. Keep your complete existing .env.local; if the configuration banner appears, compare it with the Firebase Web SDK in your test project and fill in the missing values. Storage bucket is optional for this version; the other five values are required.
- No new package dependencies. Stop Vite, back up the current project, and copy all files inside the v3.0.1 update ZIP into the project root, merging/replacing as requested. Keep .env.local and node_modules. If you already published the corrected v3.0 rules, no change to the live rules is necessary for the UI patch.
- See PRODUCTION-SETUP.md for the next step; do not publish test accounts or the test database.

## Full installation / update to v3.0 (Windows)

1. Stop the Vite dev server with Ctrl+C. Back up the entire current project, including .env.local, and keep the v2.4.1 ZIP.
2. Extract the new ZIP to a temporary folder. Copy **all contents** into your existing project folder and choose Replace. Preserve the existing .env.local and node_modules. Do not replace .env.local with .env.example.
3. The old direct video cleanup worker is retired. If present, remove the old local video-cleanup folder; do not deploy it. **If already deployed**, pause/remove its Cron Trigger in Cloudflare, and remove the VIDEO_BUCKET binding from the Pages project. Do not delete old R2 media without a separate backup/retention decision. The new /api/video endpoint denies all upload/playback requests and status reports not configured.
4. In Firebase Console, back up the current Firestore rules, then replace them with the **entire** new firestore.rules and Publish. Do not paste only a portion. This modifies your test project's access policy, but does not delete records. Do this only in your test project until tested.
5. Run `npm run dev`. No new npm dependency is required for an existing working installation. For a fresh copy run `npm install` first.
6. Sign in as administrator → My Church → My responsibilities → Feature management (or Admin → Feature management). Expand the card. Small-church defaults apply automatically before any settings are saved. Set choices and press Save feature settings. Restore small church defaults stages the defaults; press Save to apply.
7. Verify using dummy accounts before production. Run `node --test tests/*.test.js` and `npm run build`.

## What stays and what starts off

- Always available: public church details and ordinary worship hours; account registration, approved member profiles, profile photo, password reset, persistent sign-in, staff roles and permissions, member approvals and My Church.
- Initially enabled: announcements, calendar/special events and RSVP, giving, daily scripture, prayer, children's ministry, volunteering, fellowship meals, refreshment contributions, birthdays/anniversaries and push notifications (when configured).
- Initially off: community feed, friends/messaging, Helping Hands/Give & Share, testimonies, pantry stock inventory, polls and automatic Bible trivia. Enable these from Feature management. External YouTube/Facebook links remain supported; direct uploads are disabled, not a toggle.

The single public Firestore document siteSettings/features stores the complete Boolean map. Only approved administrators/owners can write it. The legacy siteSettings/public engagement flags no longer control v3.0. If you previously disabled Church Life items using that screen, the new small-church defaults take precedence. The app ignores unknown/malformed keys and requires a server-confirmed flags snapshot. Existing records are not deleted or copied. Settings are non-sensitive; public wording, regular hours and giving link metadata stored in the public settings document remain publicly readable even when a related page is hidden. Private collections have rule-level feature gates in addition to the original role checks.

### Dependencies and restoration

Fellowship meals require Calendar AND Volunteer Management. Refreshment signups require Children's Ministry AND Calendar AND Volunteer Management. Pantry inventory requires Children's Ministry, but snacks do not require pantry inventory. A required switch being off pauses dependent modules even when their switch is On; the card labels them Paused. Re-enabling requirements restores the saved desired state, unless the dependent switch itself was set Off. Existing calendar dates and separately managed volunteer positions remain records; a published meal's calendar event can remain visible as a calendar event when Fellowship is paused. Meal and refreshment creation controls and their Firestore writes are blocked when required features are disabled; old commitments are not silently removed. Re-enable Volunteer Management before cancelling a meal with linked crews. Re-enable pantry to reconcile an existing refreshment stock reservation. Existing calendar events already exported to a phone are not remotely removed; tell members about any cancellation. Communicate changes to people who have signed up before disabling a module.

Feature settings suppress unnecessary page subscriptions, role shortcuts, old deep links and notification worker queue queries for disabled modules. Enabled features retain their normal access restrictions. Worker may still hold existing pending jobs and old push registrations; disabled queues are not delivered, and old jobs are handled using the existing stale-reminder rules if resumed. A notification already sent or an imported personal calendar alarm cannot be recalled. Deployed Functions and Worker must both be replaced to enforce the updated flags.

### Public design

Brick-red, cream and gold theme, real church photo, compact service-time/location strip, featured events and daily scripture, upcoming list, volunteer banner and visit/install guidance. Your saved church wording, service hours, address, and giving details stay authoritative. Confirm the actual street address and service schedule with church leadership before launch. Centered existing credit retained. Any new default text only applies where there is no saved custom wording.

## Before the church receives the site

Use a **new production Firebase project** for the final church (recommended) instead of reusing the project containing personal test information. Do not copy test accounts or Firestore data. Configure Authentication, a new Firestore database, web app config and authorized domains; publish rules; register the first production admin and manually approve the matching users/{uid} document as owner in Firebase Console. Use separate production credentials for push/account operations and a distinct production scheduler. Confirm the church controls domain registration, hosting and Firebase access. Do not collect real child, counseling or prayer data until the rules emulator and dummy-account tests pass.

No Firebase or Cloudflare resources were modified during this build. Current user profile/account deletion behavior is not a comprehensive historical erasure tool. Retain only necessary data; handle data cleanup deliberately and separately. Verify any public information with church leadership.

## Validation checklist

- Member login, remember me, password reset, approval/suspension, profile image and optional celebration dates.
- Test approved ordinary member, pending member, administrator, teacher, aide, counselor and pastor. Verify confidential request access and scoped child records.
- Disable Community and Messaging separately: no corresponding page/tab/activity links; own photo still works. Re-enable each independently; old records remain.
- Disable calendar or volunteers: Fellowship and Refreshments visibly pause, no new linked records can be created. Re-enable, verify old events, commitments and pantry reservations.
- Try a direct URL and stale tab to disabled module. Check rules prevent read/write, not just navigation. Confirm non-admin cannot save settings.
- Restore defaults and save; verify all tabs/shortcuts and counts. Test small-screen phones in both orientations. Test notification sender, worker, opt-out and quiet disabled queues in hosted staging.
- Test before publishing production and keep a copy of prior rules. The included tests/firestore.rules.smoke.mjs requires a separately configured Firestore emulator and @firebase/rules-unit-testing. It was not run in the build workspace.
- See Church-Tech-Handoff-Guide.html for the plain-English administrator guide. Print it or save as PDF from a browser.

## New installation

Node.js 20.19+ or 22.12+, VS Code, Firebase Authentication and Firestore. Copy .env.example to .env.local and fill in the public Firebase web SDK configuration; npm install, npm run dev. Never place service account credentials in VITE variables, client code or source ZIP.

## One-time hosting and push setup (when ready — not needed for local testing)

### Cloudflare Pages

1. Create a private GitHub repository, put the project in it, and do not commit `.env.local`, `.dev.vars`, any service-account JSON or keys. The supplied .gitignore excludes common secret files; verify git status before committing.
2. In Cloudflare Dashboard → Workers & Pages, create a Pages project connected to that repository. Build command `npm run build`; build output `dist`. Keep the `functions` directory in the repository root beside package.json, not inside src or dist. Pages automatically routes /api/push to the function.
3. Set the public build variables `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID` using the values already in your local .env.local. Add the public VAPID variable below. Deploy; add the exact pages.dev hostname and any custom domain to Firebase Authentication → Settings → Authorized domains.

### Firebase Cloud Messaging

1. Firebase Console → Project settings → Cloud Messaging → Web Push certificates. Generate a key pair if there isn't one already. Copy the **public** VAPID key.
2. Add the line `VITE_FIREBASE_VAPID_KEY=PUBLIC_KEY_HERE` to the existing .env.local (do not replace other lines), and add the same **public build environment variable** to Cloudflare Pages. Redeploy after setting it.
3. In Google Cloud Console for the **same LittleZBC project**, IAM & Admin → Service Accounts, create a dedicated service account for sending. Give it only the **Firebase Cloud Messaging API Admin** role (roles/firebasecloudmessaging.admin); do not give it Owner, Editor or Firestore data roles. Confirm the Firebase Cloud Messaging API (HTTP v1) is enabled. Generate a JSON key for that dedicated account (if key creation is permitted by your project's organization policy).
4. In Cloudflare Pages project → Settings → Variables and Secrets, add the complete service-account JSON as an **encrypted runtime secret** named `FIREBASE_SERVICE_ACCOUNT`. Do not name this secret with a VITE_ prefix, put it in .env.local, distribute it in a ZIP, share it in chat, or commit it. Securely store/delete local downloaded key material as appropriate. If the key is exposed, revoke and replace it. Redeploy.
5. On the HTTPS hosted site, sign in as an approved administrator and enable phone notifications under My profile; choose test my registered devices under Admin → Push notifications. Confirm receipt, tap the message, and verify it opens the site. Test one opted-in ordinary member and one opted-out account before sending to the whole congregation. If the sender fails, check the runtime secret, public VAPID variable, FCM API, IAM role, authorized domain, device/browser permissions, and published Firestore rules.
6. Local Vite intentionally does not run the server function. For local-only notification sending, set up a separate Cloudflare Pages Functions development environment with Wrangler and a private ignored .dev.vars file; no private key is needed for the normal local account/prayer/community tests. Prefer testing real notifications on the hosted preview or production site after setup.

Reference documentation:
- https://firebase.google.com/docs/cloud-messaging/js/client
- https://firebase.google.com/docs/cloud-messaging/send/v1-api
- https://firebase.google.com/docs/firestore/use-rest-api
- https://developers.cloudflare.com/pages/functions/bindings/
- https://firebase.google.com/docs/auth/web/manage-users


### After hosting: configure secure account operations

Local Vite does not execute the Cloudflare Pages Functions. Password-reset emails and suspension work locally; direct administrator password changes and full authentication deletion require hosting and a separate encrypted service credential. The account endpoint is `functions/api/accounts.js`. The frontend never handles a service account key. Do **not** put a service account key in the ZIP, source, GitHub, public folder or any VITE_ variable.

1. In Google Cloud Console for the LittleZBC Firebase project, create a dedicated service account with Firebase Authentication Admin (or a narrower custom role granting `firebaseauth.users.update` and `firebaseauth.users.delete`). Do not grant broad Firestore or messaging permissions to this key. Create a JSON key only if necessary for the Pages integration; store it securely.
2. In your Cloudflare Pages project's encrypted production secrets, add `ACCOUNT_ADMIN_SERVICE_ACCOUNT` with the entire JSON value. Ensure it points to the same Firebase project. Deploy the Pages Functions with the static Vite build. Configure the Firebase authorized domain as required. Never paste the private key into chat or client-side config.
3. Use a dummy member first. Sign in as an administrator within the past ten minutes (sign out/in again if necessary). In Members & approvals → Account actions, choose Change password, enter a new password of at least 12 characters twice, and confirm. The member should change it privately afterward. Prefer reset-by-email so the administrator does not need to know the password. The browser and Firestore do not store password text. The endpoint validates the caller's current approved administrator profile via Firebase, checks same-origin requests, blocks self/owner/service-account targets and verifies recent sign-in. 
4. For an account you wish to delete, verify that it is the correct dummy user. Type DELETE. Check that the Authentication user disappears in Firebase Console, the deleted profile is minimal, the old login cannot access member data, the social profile is gone, and the administrator is still signed in. If the server is not configured, the app only locks the account and shows Finish permanent deletion. Do not claim full deletion until that completes. Retry after server setup or after fresh sign-in if the backend reports an incomplete operation.
5. Optional: for delegated non-admin push senders, in addition to the existing FCM-only `FIREBASE_SERVICE_ACCOUNT`, add the restricted scheduler account's `FIREBASE_WEB_API_KEY`, `FIREBASE_SCHEDULER_EMAIL`, and `FIREBASE_SCHEDULER_PASSWORD` as encrypted **Pages** secrets. Use only the dedicated scheduler described below, never an administrator. This allows the Pages sender to verify approval and read device registrations server-side without granting staff direct access. If not configured, the notification sender remains available only to full administrators. Retain the separate Worker secrets for scheduled reminders.
6. Monitor usage and service limits. No paid subscription or billing upgrade is applied automatically; IAM key creation, Firebase Auth configuration and Cloudflare deployment remain your responsibility. The setup has not been connected to your real Firebase project in this build.


### New scheduler setup — after Cloudflare hosting is ready

Do not add the scheduler to the browser or deploy it until you have tested rules using dummy accounts. Use a separate Cloudflare Worker, not a Pages Function, because Cron Triggers require a Worker scheduled handler. This is optional for local testing.

1. In Firebase Authentication, manually create a dedicated email/password user with a unique strong password (not a real church member). Copy its UID. In Firestore create `users/{UID}` manually with `name` = Notification scheduler, `email` = that address, `status` = approved, `role` = scheduler, `careRole` = none. Do not assign an administrator or owner role; app administrators cannot grant the scheduler role. The account can only access its own profile and data needed for reminders; it cannot read prayer requests, private messages or other members' contact profiles.
2. Publish the new Firestore rules. Enable the ordinary Firebase Cloud Messaging setup in the existing push instructions further down. Keep the FCM-only service account key private; do not grant it Firestore, Editor, or Owner privileges. Use the public Firebase Web API key for password sign-in (it must permit Firebase Auth).
3. From the project root in VS Code, run `npx wrangler login`. When ready, deploy the Worker with `npx wrangler deploy --config scheduler/wrangler.toml`. It has no public HTTP route and runs once a minute. It will report missing settings until you add secrets. Configure each secret using the commands below; Wrangler prompts privately for the value:
   - `npx wrangler secret put FIREBASE_WEB_API_KEY --config scheduler/wrangler.toml`
   - `npx wrangler secret put FIREBASE_SCHEDULER_EMAIL --config scheduler/wrangler.toml`
   - `npx wrangler secret put FIREBASE_SCHEDULER_PASSWORD --config scheduler/wrangler.toml`
   - `npx wrangler secret put FIREBASE_SERVICE_ACCOUNT --config scheduler/wrangler.toml` (full FCM-only service account JSON; do not paste into frontend).
4. Confirm Cron Triggers in Cloudflare dashboard. Tail worker logs and test with dummy data and a real opted-in phone. For an easy reminder test create a shift just over two hours in the future and sign up before the two-hour checkpoint. Older notification registrations require checking Volunteer reminders / Private message alerts / Reactions and comments on my posts / Helping Hands and Give & Share in My profile and saving preferences. A message notification is generic and normally queued for the next minute; heavy simultaneous activity delays alerts. The worker reads the feature settings once per tick and skips disabled queues. The supply queue runs every sixth minute; otherwise even minutes process enabled volunteer, message, community and help queues, and odd minutes process enabled help cleanup and volunteer status jobs. Processing is bounded; the worker sends only opted-in, approved recipients. It claims jobs before sending to avoid duplicates and skips expired jobs. If the worker fails after claiming a job, that alert may be missed; attendance and messages remain available.
5. Monitor Firebase Usage and Cloudflare Worker logs/usage. Free quotas and CPU limits apply (https://firebase.google.com/docs/firestore/quotas and https://developers.cloudflare.com/workers/platform/limits). The limited batches are intended for a small congregation; no paid plan or automatic billing is required by this source, but usage is not guaranteed to fit every quota. Do not upgrade to paid services without the church's approval. If the free CPU cap causes failures, pause the Cron Trigger and investigate before changing plans.


