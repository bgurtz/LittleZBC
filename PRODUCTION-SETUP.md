# Zephyr Baptist Church — launch preparation
Target website: https://www.zephyrbaptist.org
Installed phone app: LittleZBC

This is a preparation checklist, not permission to make the site public. The existing littlezbc Firebase project contains test information; preserve it privately. No DNS, Firebase project, hosting, or billing settings have been changed by this update.

## 1. Create a separate, empty Firebase project

1. Open https://console.firebase.google.com/ and choose Create a project / Add project, rather than opening the existing LittleZBC project.
2. Display name: Zephyr Baptist Church. Suggested project ID: zephyrbaptist-prod (choose a different unused ID if necessary). Keep the free Spark plan unless church leadership separately approves a change. Analytics is optional; leave it off for this small site.
3. Register a Web app (the angle-brackets icon) with the nickname Zephyr Baptist Website. No Firebase Hosting setup is needed; Cloudflare Pages is our intended host. Keep the web SDK configuration for this new project, not the old one.
4. Authentication > Sign-in method: enable Email/Password, then save. If you decide to enable Google sign-in as well, configure it and test it separately. For local testing, explicitly add localhost in Authentication > Settings > Authorized domains if it is not present.
5. Firestore Database: create the Standard edition database using the default database ID "(default)". Choose a suitable US region (a central US region is reasonable for Texas) after confirming the location; this choice is difficult to change. Start in Production mode (locked down), not Test mode.
6. Once the new database exists, open its Rules tab, verify the project name and ID at the top, then paste the entire corrected firestore.rules included in v3.0.1 and Publish. Do not change or delete the old project's rules or records.

Stop here and confirm the new project is created. Do not import any test users, announcements, profiles, children, prayer requests or volunteer records.

## 2. Connect only when ready to test the new project

- Keep your current VS Code testing folder and its existing .env.local unchanged. For testing the new project, use a SEPARATE working copy of the project and a separate .env.local created from the included .env.example. Do not copy the old .env.local to the production working copy.
- Fill in the new Firebase Web SDK fields using the new Firebase dashboard. Use the apiKey, authDomain, projectId, messagingSenderId, appId (and storageBucket if supplied) from the same project. VAPID is optional until push is set up. The code no longer falls back to the old project. Verify the project ID before signing in or building.
- Never put service account keys, private VAPID keys, billing credentials or passwords in VITE_ variables, .env.example, GitHub or a download. Only Firebase web app config and public VAPID keys are client-facing.
- Register a designated church-controlled first admin account while connected to the new project. In the new Firestore Console, locate the corresponding users/{uid} document and set status to approved and role to owner. Verify the same UID in Authentication first. Do not create a privileged account by loosening Firestore rules.
- Use only synthetic test records while validating the new project. Verify ordinary members and pending accounts cannot read or modify restricted records, role-specific child access and pastor/counselor confidentiality, feature pauses, password reset, and member approvals. Run the security rules emulator tests before accepting sensitive real information. Remove synthetic records deliberately before handoff.
- Confirm the exact church street address and regular service schedule with church leadership. Earlier drafts list different addresses and service times; don't assume either one is correct. Confirm giving links and permission to share public photos. Enable only the small-church modules that are used.

## 3. Cloudflare hosting — later, after database checks

- Keep the new domain registered in Cloudflare. Do not attach it publicly yet.
- Use a private GitHub repository for the application source. Do not include node_modules, dist, local env files, backups, test data, or credentials. Review git status before the first commit. Keep functions/ alongside package.json; uploading only a dist ZIP through a static-file uploader is not the full app deployment.
- In Cloudflare Workers & Pages create a Pages project from that repository. Build command: npm run build. Output directory: dist. Use the repository root. Configure the six public VITE_FIREBASE_* build variables from the new project (storageBucket only if available) and optional public VAPID key. Set up the separate production secrets for push and account operations as described in README.md. Never reuse test-project secrets or the test scheduler.
- A pages.dev deployment or preview can be publicly reachable even when the custom domain is not attached. Do not deploy confidential/test information; use access controls for private staging and never collect real sensitive information until permissions are verified.
- When authorized to launch, add www.zephyrbaptist.org under Pages > Custom domains, confirm the DNS and HTTPS certificate, and redirect zephyrbaptist.org to the www hostname preserving the path/query. Add the live hostname and any approved staging hostname to Firebase Authentication > Settings > Authorized domains. Verify on real iPhone and Android devices, including persistent sign-in, phone calendar, add-to-home-screen and opted-in push alerts.
- Do not upgrade billing automatically. Monitor usage and check free allowances; the domain still has annual renewal costs.

## 4. Anonymous maintenance

Choose a church-domain support address such as support@zephyrbaptist.org and confirm a private workflow for receiving and replying without exposing a personal email address. Forwarding alone is not an anonymous outbound mailbox. Do not list a support address in the handoff guide until it is actually configured. Church leadership should have appropriate control and recovery access to domain, hosting and Firebase. The existing footer attribution stays unchanged.

Official references:
- Firebase web setup: https://firebase.google.com/docs/web/setup
- Firebase password authentication: https://firebase.google.com/docs/auth/web/password-auth
- Firestore creation: https://firebase.google.com/docs/firestore/manage-databases
- Cloudflare Pages build settings: https://developers.cloudflare.com/pages/configuration/build-configuration/
- Cloudflare Pages custom domains: https://developers.cloudflare.com/pages/configuration/custom-domains/
