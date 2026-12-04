# Tiny Memories

Little moments. Forever memories.

Tiny Memories is a private, Hebrew-first family journal for preserving children's words, stories, photos, and voices. It uses the Next.js App Router, TypeScript, Tailwind and shadcn-style primitives, with Supabase for authentication, PostgreSQL, and private object storage.

## Run the development demo

Use Node.js 22 or newer and npm.

```bash
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). The development demo opens when both Supabase variables are empty. It works without a backend and saves changes, photos, and recordings in the current browser's IndexedDB. Signing out clears that journal. Emily's supplied example, **רישותים → שירותים**, retains an approximate age of four and has no invented birth or memory date. Other examples are labeled demo data. The audio example is a synthesized tune and the photos are fictional. The production build requires a configured backend.

## Connect Supabase

1. Start a disposable local Supabase stack with the [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started) and its supported container runtime, or create a dedicated Supabase project. From this checkout, run `supabase start` for local development. The supplied configuration allows local test registrations without email confirmation.
2. Copy `.env.example` to `.env.local`. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` from `supabase status` or the project's Connect panel. Set `NEXT_PUBLIC_APP_URL` to the app origin. Restart Next.js after changing environment variables. The maximum recording duration defaults to five minutes and can be changed with `NEXT_PUBLIC_MAX_RECORDING_SECONDS`.
3. For a hosted project you are authorized to configure, run `supabase link --project-ref <ref>`, review `supabase db push --dry-run`, then apply `supabase db push`. The migration creates the schema, guarded functions, policies, and three private buckets. It inserts zero example memories. Review existing extensions, storage policies, and triggers before applying the migration to a shared project.
4. In hosted Supabase Auth, enable email/password and email confirmation, configure SMTP, set Site URL to the app origin, and add the exact `<app-origin>/auth/callback` redirect URL. Add the local callback to a development project when needed. The Storage project limit must allow at least 25 MiB. Supabase's [redirect URL guide](https://supabase.com/docs/guides/auth/redirect-urls) explains the configuration. To support opening confirmation emails on a different device, set the Confirm signup template link to `{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}`. The callback supports both links. See the [email template guide](https://supabase.com/docs/guides/auth/auth-email-templates).
5. Create an account, confirm it by email, create a family, and add a child. Owners can create invitation links for confirmed emails in Settings and share them privately with their intended recipients. Links expire after seven days and can be redeemed once. Owners can change membership and must retain at least one owner.

The app uses the publishable key plus each person's authenticated Supabase session. Family checks are enforced by SQL grants, guarded write functions, row-level security, and storage policies. Audio and images use short-lived signed URLs. Photo thumbnails are generated in the browser and the originals are stored separately. Removed and abandoned objects are cleaned through Storage when an editor or owner opens that family journal. The service worker only caches public static assets and framework bundles.

## Google sign-in

1. In Google Cloud, configure Google Auth Platform for Tiny Memories. Create an OAuth client of type **Web application**. For local testing, add `http://localhost:3000` under **Authorized JavaScript origins**. Add the deployed app's HTTPS origin for production. For an external app in testing, add your Google account under **Audience → Test users**. [Google Auth Platform setup](https://developers.google.com/workspace/guides/configure-oauth-consent)
2. In the Google client, set **Authorized redirect URIs** to the callback displayed in **Supabase → Authentication → Sign In / Providers → Google**. For a hosted project, it is `https://<project-ref>.supabase.co/auth/v1/callback`. Copy the Google **Client ID** and **Client Secret** into that Supabase provider page, enable Google, and save. Keep the secret in Supabase. [Supabase Google provider setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-google)
3. In **Supabase → Authentication → URL Configuration**, add `http://localhost:3000/auth/callback` to **Redirect URLs** for local development. Add the equivalent HTTPS callback for production. Use the same origin to open the app and receive the callback. Refresh the sign-in page after saving. [Supabase redirect URL setup](https://supabase.com/docs/guides/auth/redirect-urls)

## Checks

```bash
npm run lint
npm run typecheck
npm test
npx playwright install chromium
npm run test:e2e
npm run build
```

The Vitest suite includes real PostgreSQL policy tests using PGlite and stand-ins for Supabase Auth and Storage tables. Playwright exercises the demo in Chromium at desktop and 320px mobile sizes, including voice capture with a fake microphone. Set `PLAYWRIGHT_CHANNEL=chrome` to use installed Google Chrome. Playwright starts its own app server unless `PLAYWRIGHT_BASE_URL` is set.

Run `npm run test:supabase` against a disposable local Supabase stack to verify Supabase Auth, PostgREST, Storage, signed downloads, and role isolation end to end. Load the local URL and publishable key from `.env.local` first, for example with `node --env-file=.env.local tests/db/supabase-live.mjs`. The suite creates disposable families and users. It rejects non-local URLs. To regenerate checked-in database types after changing the migration, run `npm run db:types`.

Also verify on physical iPhone Safari and Android Chrome over HTTPS. Test allowing and denying microphone access, recording in that browser's native format, playing and seeking, attaching a camera photo, adding the PWA to the home screen, and signing out. The automated Chromium tests do not replace these hardware checks.

## Vercel

Import the repository into a Vercel project with the Next.js preset and Node 22 or newer. Set the same three required environment variables for the target environment and supply the target app's HTTPS origin. Use a separate Supabase project or branch for preview deployments and register their callback URLs in its Auth configuration. Apply migrations to the approved target before promoting the deployment. The app supplies no service-role key. See the [Vercel Next.js guide](https://vercel.com/docs/frameworks/full-stack/nextjs).

Install on iPhone through Safari's Share menu and **Add to Home Screen**. On Android, use Chrome's **Install app** or **Add to Home screen**. Internet access is required to open and modify private journal data.

## Back up and restore

1. In Settings, a family owner can export the complete journal or choose a child and/or year. The ZIP contains UTF-8 JSON and CSV, child profiles, originals for all included memory attachments, a manifest, and a standalone HTML journal. The archive includes memories in Trash and marks them as such. Undated memories are included when no year is selected.
2. Unzip into a directory and open `index.html` in a browser. Keep the `media/` directory alongside it. Open a few photos and play a recording to validate the backup. Store a second encrypted copy separately from the active journal.
3. The ZIP is a portable archive. To restore the application itself after loss, restore a Supabase database backup to a fresh project using the [Supabase restore guide](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore), copy original and thumbnail objects to the corresponding private buckets using the Storage API, then reconnect the application. Restore and test in isolation before updating the live app. Database backups do not contain the Storage object bodies. A ZIP-to-app importer is outside this release.
4. For range exports, check date and child selection before relying on the resulting archive. Server downloads stream original media sequentially. Split large collections by child or year to stay within the hosting runtime and the current ZIP32 limit.

## File map

- `src/app` contains App Router screens, authentication callback, PWA metadata, and the authenticated export endpoint.
- `src/features` contains journal, families, children, media, and archive logic.
- `src/messages` contains English and Hebrew UI strings.
- `supabase/migrations` contains the versioned database and Storage policies.
- `tests` covers journal logic, archive integrity, role boundaries, and browser workflows.

## Artwork

The built-in imagegen tool created both fictional photo assets.

- `public/journal-cover.webp`

  > Create a 3:2 landscape editorial scrapbook photograph asset for a family journal dashboard. On a smooth pale warm peach paper backdrop, two overlapping white-bordered instant film photos sit off-center, one showing a small fictional girl from behind wearing a straw hat in a golden wildflower meadow, the other showing small hands holding a bunch of white daisies. Sun-washed analog film, soft realistic shadows, quiet premium art direction, torn natural kraft tape at one top edge, subtle paper grain, muted terracotta honey and cream. Entire frame arranged as a single flat lay with lots of breathing room. No visible faces, text, letters, logos, illustrations, watermarks or typography.

- `public/demo/wildflowers.webp`

  > A single wide 3:2 candid editorial photo for a fictional family scrapbook demo, close crop at waist height of a little girl's hands carrying fresh tiny white daisies in a sunlit wildflower meadow, oatmeal cotton long sleeves, golden grasses and olive green, nostalgic analog film and rich soft contrast, no faces visible, no text, no frame or graphics.
