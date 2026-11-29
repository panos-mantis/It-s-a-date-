# START HERE — resuming the It's a Date modernization

Last updated: 2026-11-30 (Phases 2–6a merged; 6b in progress on `phase-6b-places`). Read this first in a new session, then the files it points to.

> This copy is on branch `phase-6b-places`. The copy on `modernize` was written before PR #8 merged, so it still says the 6a PR is open. When you rebase 6b onto `modernize`, keep this "How to resume" section and the 6a section from `modernize`'s "Where things stand".

## How to resume

1. Open the folder `C:\Users\manti\Desktop\its-a-date` in VS Code and start a **new** Claude Code conversation. Work in this main checkout, not a git worktree: the 6b real-API check needs `apps/api/.env`, which only this folder has.
2. Phases 2–6a are merged into `modernize` (PRs #4–#8). PR #8 (6a, ratings and saves) merged at `cb8a96b` on 2026-11-29.
3. **First: fix the two 6a timing bugs that made CI red.** PR #8 merged with its CI run failing (run 46307520733). 3 of 438 web tests failed on GitHub's slower runner; they pass locally. Both are real races, not flaky tests:
   - **Double-click saves twice** (`SaveButton.test.tsx`, "a quick double click sends one request": two "Saved" toasts). `SaveButton` ignores clicks while `isPending`. That state comes from the last render, so two clicks before a re-render both call `mutate` with the old `saved: false`, and two PUTs go out. Fix: a synchronous `useRef` in-flight guard, set in the click handler before `mutate` and cleared when the mutation settles.
   - **A failed rating leaves the wrong stars** (`RatingPanel.test.tsx`, "a failure restores the old value" and "a 404 shows the error toast and the old value": the stars stay on 2). `StarRatingInput` resets its shown value only when it sees `busy` go from true to false. On a slow machine the failure arrives before a render with `busy: true`, so no reset happens. Fix: reset the shown value when the mutation fails (for example `RatingPanel` passes a reset counter or key that bumps in `onError`), and keep the test.
   - **Owner feedback from the 2026-11-30 click-test (part A).** Fold these into the same branch:
     - **Heart toasts change width.** "Saved. You'll find it on your profile." and "Removed from your saved ideas." render at different widths, which looks unprofessional. Give toasts one consistent width: a fixed width on desktop, capped to the viewport on phones, with text wrapping inside. Check the action toast (Undo) at the same width. The toast lives in `components/ui/Toast*`.
     - **Filled stars must not be black.** The owner finds the black (`--fg`) filled stars off-putting: "doesn't make me feel like I like this". Make filled stars warm. Use coral `--accent`, which `DESIGN.md` already lists as "the active rating" use of coral, on `StarRatingInput` in the rating panel and on the read-only `StarRating` (the "★ 2.8 · 4 ratings" summary and the cards). Keep the empty stars `--muted`. This changes the plan's choice and Phase 5's "dark stars".
       - Re-check contrast: a coral glyph on cream is decorative next to its text label, so axe should stay clean.
       - Re-check the coral-fill budget: stars are icons, not fills. This follows the 6a heart ruling.
       - Record it in `DESIGN.md`.
     - **Account menu order: approved** by the owner.
     - **Owner question, already answered:** the "♥ N" pill is the idea's `saveCount`, the number of people who saved it, including you. No change needed.
   - Do it on a branch from `modernize` (for example `fix-6a-ci-races`), with one `itsadate-web` implementer and one `itsadate-reviewer` check. Prove each fix by making the test fail first: slow the test down, or flush the mutation before the re-render. Then open a PR into `modernize` and wait for green CI before asking the owner to merge.
4. **Then: finish Phase 6b (nearby places).** Its plan, `docs/superpowers/plans/2026-11-29-phase-6b-places.md`, starts with a Status section that says exactly where to pick up: Tasks 1–5 are done, Task 6's fix round 1 needs its scoped re-review, then the final review and Task 7. Rebase `phase-6b-places` onto `modernize` before the final whole-branch review. 6a and 6b both changed `IdeaDetailPage.tsx`, `src/test/msw/handlers.ts` and these docs.
5. Each phase ends with its own PR into `modernize`. Never merge a PR yourself: the owner merges.

**Hand-off notes from Phase 5**
- **6a: ratings and saves.** Wire these onto the finished pages (ruling P1 left them out):
  - the heart on cards and on Idea detail (the "♥ 276" pill)
  - the "Your rating" panel (`StarRatingInput`; HANDOFF §3)
  - Profile's Saved tab
  - the "Saved ideas" account-menu item (`/profile#saved`)

  Profile currently shows "Your ideas" as a heading, not a tablist. Use `components/ui/Tabs` once Saved exists. The login hints for `reason=save` and `reason=rate` already exist in `features/auth/safe-next.ts`.
- **6b: places.** Add the places card on Idea detail (HANDOFF §2 "Places panel and map", frames 5–10). Idea detail has no coral fill today; "Find places near me" becomes the page's one coral fill.
- **7: uploads.**
  - **Endpoint:** add `POST /api/v1/uploads/image`. It takes multipart form field `image` and returns `{ url, publicId }`. Share and Admin Edit already call it through `useUploadImage` (`features/ideas/api.ts`, XHR for progress). Until the endpoint exists, the photo step shows "That photo didn't upload. Try a JPEG, PNG or WebP under 5 MB.", so no idea can be created yet.
  - **Error classification:** `PhotoDropZone` treats every non-5xx error as a rejected file. Make only 400, 413, 415 and 422 mean "rejected", give 401 a "log in again" message, and treat everything else as dropped.
  - **XHR:** add a timeout, an abort, and a Cancel upload button (design frame 2).
- **Owner decisions:** the open ones are listed in the Phase 5 plan's Status section.

**Execution method (owner's choice): agent per task.** Use superpowers:subagent-driven-development.
- Each task gets a fresh implementer agent, using the project agent named for that phase in the roadmap: Phase 2 `itsadate-api`, Phase 3 `itsadate-web`, Phase 4 `itsadate-designer`.
- Each task then gets a fresh `itsadate-reviewer` check before the next one starts.
- The phase ends with a whole-branch review on the most capable model.
- Keep the ledger in `.superpowers/sdd/<date>-phase-N-<name>/progress.md`.
- Plan files go in `docs/superpowers/plans/` as `<date>-phase-N-<name>.md`. Use the Phase 1 plan as the format model.

## Read in this order

1. Spec (approved): `docs/superpowers/specs/2026-11-20-its-a-date-modernization-design.md`
2. Roadmap (phases, agents, order, branch rules): `docs/superpowers/plans/2026-11-20-00-roadmap.md`
3. Phase 1 plan (done; the format model for new plans): `docs/superpowers/plans/2026-11-20-phase-1-foundation.md`. The Phase 1 code to build on is `packages/shared/src/` (contract names are binding), `apps/api/src/app.ts` and `apps/web/`.
4. Style guide for any UI work: `DESIGN.md` (Coral Friendly)
5. For history only: the Phase 0 plan and its ledger, `.superpowers/sdd/2026-11-20-phase-0-security/progress.md`

## Where things stand

**Phase 5 (pages) is merged into `modernize` (PR #7, 2026-11-28).**
- **Pages built** in `apps/web`, from the approved screens: Home, Idea detail, Share an idea, Log in / Sign up, Profile (Your ideas), Admin (Pending, All ideas, Edit, Tags, Users) and 404.
- **Shared pieces:** the new kit components and the data layer. MSW handlers mirror the real API.
- **API change:** one, the admin ideas `q` search.
- **Checks:**
  - Checked against the real API on `itsadate_dev` with a throwaway admin. Every change was reverted, and two throwaway plain users remain.
  - Re-critiqued against the screens; the "polish" fixes are in.
  - Final whole-branch review clean after one fix wave.
  - `npm run ci` passes (shared 40, api 171, web 366 tests).
- **Ledger:** `.superpowers/sdd/2026-11-26-phase-5-pages/progress.md`.

**Phase 4 (designs) is merged into `modernize` (PR #6).** The notes below are kept for reference.
- All 7 screens are designed, checked, critiqued and reviewed, in `.open-design/itsadate-screens/`: Home, Idea detail, Share an idea, Log in and sign up, Profile, Admin and Page not found. Each works at desktop and phone width.
- The owner signed off Home and Idea detail on 2026-11-25 ("i let you decide im fine with everything", after round 1).
- The collection check passes: no broken links, dead ends, unlinked screens or unreachable tasks. The one nav drift left, on auth's logged-out header, is accepted.
- Details, rulings and the commit list are in the plan's Status section.

**Hand-off notes (Phase 5, from Phase 4)**
- Read `.open-design/itsadate-screens/HANDOFF.md` first. Per screen, it gives the path, the states and the kit components used. It also lists the new components to build, every change to the Phase 3 kit and header ("Phase 5 restyles"), the API gaps, the parked reviewer notes and the prototype-only behaviour not to copy.
- Port one screen at a time with `port_open_design_artifact_to_app`. The "Show design states" toggle on each screen is design-only: port the frames inside it, not the toggle.
- API gaps to close in Phase 5: add `q` to the admin ideas query (R31). Decide whether budget and duration can be cleared to null (R32).
- `content.md` and `_shared/data.json` in that folder hold the sample content. `data.json` is close to the DTO shapes (`packages/shared/src/dto.ts`): before using it in MSW mocks, map `tags` slugs to `TagDTO` objects, `image` to `{url, publicId}` (alt and credit are design-only), and dates to ISO timestamps (R37).

**Phase 3 (web foundation) is merged into `modernize` (PR #5, 2026-11-25).** The notes below are kept for Phase 5.
- Built: Tailwind v4 theme, UI kit, typed API client, auth hooks, router, layout, header with account menu, and the log in and sign up pages. Setup is in `README.md`.
- Checked against the real API through the Vite proxy (register, me, logout, login, wrong password): all as expected.
- The throwaway dev user from that check is `phase3-check-1795565405@itsadate-dev.test` (in the dev database, `itsadate_dev`; it was created through the local API, which reads `apps/api/.env`).
- Headless Chromium screenshots at 1280px and 360px match DESIGN.md, and the header fits on one line at 360px. The owner click-test (focus rings, account menu, `/share` → log in → back) is still to do, and it's listed in the PR body.

**Hand-off notes (Phase 5, web)**
- The kit's components and props live in `apps/web/src/components/ui/index.ts`. `Card` handles `image: null`.
- Still to build: the phone search sheet and the real Home page. Both are designed now (Phase 4, `HANDOFF.md`).
- Tag icons are Lucide names. Use a curated name to component map. Don't import the whole `icons` object.
- `renderApp` (`src/test/render.tsx`) and `authStore` exist for page tests.
- `react-router` is pinned to 7.x (8.x exists; the spec names 7).
- `msw` is 3.x. Its option is `onUnhandledFrame` (not `onUnhandledRequest`).
- `tsconfig` is split into app, test and node configs.
- The theme lives in `apps/web/src/styles/index.css`. `apps/web/tests/theme.test.ts` keeps it 1:1 with `tokens.css`.
- The 409 copy is the API's "An account with this email already exists".
- `RedirectIfAuthed` honours `?next` through `safeNext`.
- `ErrorPage` tells a 404 apart from other errors.
- On npm arborist errors, run `npm i --package-lock-only`, then `npm i`.
- Query keys starting with `'auth'` are exempt from the 401 handling and survive logout. `useLogout` callers must navigate away (the guard sends a successful logout to home). Login and register clear all non-auth queries.
- `vite preview` now proxies `/api` too (port 4173).

**Phase 2 (API) is merged into `modernize` (PR #4).**
- The API is rebuilt (`/api/v1`, cookie auth, roles, tags, ideas, admin) with `migrate`, `create-admin` and `seed` scripts. The legacy API (`apps/api/legacy/`) is deleted from git, so `reset-admins` and `copy-to-dev` are gone. Setup and script commands are in `README.md`.
- Dev DB `itsadate_dev` is migrated and seeded (53 ideas). The owner's dev admin `png.mantis@gmail.com` exists.
- The local env now lives at **`apps/api/.env`** (untracked, ignored). `apps/api/legacy/.env` is kept on disk as a backup (untracked); the owner deletes it after Phase 7.

**Hand-off notes**
- Phases 3 and 5 (web):
  - Shared names added to `packages/shared`: `idParamsSchema`, `adminIdeaQuerySchema`, `adminUserQuerySchema`, `roleUpdateSchema`, `ValidationIssue` and `ValidationErrorDetails`.
  - The session cookie is `itsadate_session`.
  - A validation error (422) carries `details: { issues: [{ location, path, message }] }`.
  - `GET /admin/users` was added (not in the spec's route list).
  - The pending-ideas queue is oldest first.
  - Search uses a regex, not the spec's text index.
- Phase 6a (ratings and saves):
  - The rating and save routes are not built yet. They must recompute with `ratingsRepository.statsForIdea` and `savesRepository.countForIdea`, then store with `ideasRepository.setRatingStats` and `ideasRepository.setSaveCount`.
  - Unique indexes on (idea, user) for ratings and (user, idea) for saves already exist.
  - Admin `DELETE` of an idea currently deletes the idea first. Delete its ratings and saves before the idea.
  - `GET /me/saved` must skip saves whose idea is gone.
- Phase 7 cutover runbook:
  - Order: back up, deploy, and let the API take no writes. Then run `migrate --dry-run --db ItsADate`, `migrate --db ItsADate`, `create-admin --db ItsADate` and `seed --mode prod --db ItsADate`.
  - `migrate` must run before `create-admin`; otherwise an admin role on a duplicate account can be lost.
  - `syncIndexes` drops hand-made Atlas indexes.
  - After any schema index change, re-run `migrate`. The server warns about missing indexes at startup.
  - Migrated and seeded ideas have `image: null` and keep their legacy `_id`s, which the photo list needs. Images stay null until Cloudinary exists.
  - New ideas can't be created until uploads exist: `isOwnImage` needs `CLOUDINARY_CLOUD_NAME`.
  - The prod to dev refresh for the rehearsal uses `mongodump` and `mongorestore` (`copy-to-dev` is gone).
  - Verify `req.ip` behind Vercel and Render (`TRUST_PROXY`) and consider `skipSuccessfulRequests` for the login rate limit.
  - In the rehearsal, log in as the owner on the migrated prod copy. No password-reset tool exists, and `create-admin` never changes a password.
  - Asset deletion must check that no other idea uses the same `publicId` (`isOwnImage` accepts any image in our folder).
  - The seed uses `$setOnInsert`, so adding photos to already-seeded ideas needs an explicit update step.
  - `seedKey`s are frozen literals in `apps/api/src/seed/ideas.ts`. Never edit them.
- Phase 0 findings now resolved: unapproved ideas readable by id now return 404; `register` returns a `UserDTO` only, never the hash; tokens now expire after 7 days.

**Phase 1 is done: merged into `modernize` on 2026-11-23 (PR #3), CI green.**
- `modernize` now has: npm workspaces `packages/shared` (Zod contracts, DTOs), `apps/api` (Express 5 skeleton, `/healthz`, port 4000), `apps/web` (Vite + React 19 skeleton, port 5173, proxies `/api` to 4000). The old web app lives in `apps/web/legacy/` (the old API folder was removed in Phase 2). Root `npm run ci` passes, and so does a fresh clone. GitHub Actions runs `prettier --check` and `npm run ci`. Husky + lint-staged pre-commit.
- The local `.env` moved to `apps/api/legacy/.env` in Phase 1, and to `apps/api/.env` in Phase 2 (see above).
- Node engines: `^22.22.2 || >=24.15.0` (the lockfile's real floor).

**Notes for the Phase 2–4 plans (from the Phase 1 final review):**
- Phase 2: Express 5's `req.query` is a read-only getter, so `validate()` must store parsed input elsewhere (e.g. `res.locals` or a typed `req.validated`). Check on the server that image URLs and `publicId` belong to the app's own Cloudinary folder (the shared schema only enforces https). Add error middleware (malformed JSON or an oversize body returns HTML today), env validation, SIGTERM shutdown, and `eslint .` for the api's config files. Dedupe is already enforced: `tagIds` must be unique.
- Phase 3: query fields in `ideaQuerySchema`/`placesQuerySchema` are preprocessed (an empty string means absent), so their Zod *input* type is `unknown`. Forms should type with `z.input<>`. The exported `*Input`/`IdeaQuery` names are *output* types. Split web tsconfig into app and node configs (today `src/` sees Node types). `loginSchema` is deliberately lenient (no email-format check, password up to 1024) so legacy users can still log in; `registerSchema` is strict (password ≤ 72 bytes).
- Phase 7: `"prepare": "husky"` fails on installs without dev deps (Render with `NODE_ENV=production`). Use `npm ci --include=dev` or `HUSKY=0`.

**Phase 0 is done (2026-11-22).**
- `main` has PR #1 (secrets and `node_modules` untracked, admin routes locked, open admin signup removed, dev DB and admin-reset scripts) and PR #2 (reset-admins prompt fix). Both are deployed on Render.
- The live API returns 401 on admin routes without a token, and `/user/register/admin` returns 404. It serves 19 approved ideas.
- Production (`ItsADate`) has exactly **one admin: `png.mantis@gmail.com`**. 12 old admins were demoted, not deleted. The owner logged in at the live `/Admin` and it works.
- **`modernize`** exists on GitHub, created from `main` at `fbae295`. Local checkout is on `modernize`.
- Atlas DB password and JWT secret were rotated on 2026-11-20. Render has them as env vars.

**Local setup (the owner's PC):**
- `apps/api/.env` is untracked and git-ignored (the legacy copy at `apps/api/legacy/.env` is an untracked backup). It points at **`itsadate_dev`**. It has `DNS_SERVERS=1.1.1.1,8.8.8.8`, because Node can't resolve `mongodb+srv` on this PC. Its `JWT_SECRET` is local-only and differs from production.
- **This `.env` is irreplaceable without the owner**: only the owner has the DB password. Never delete, print or stage it. The live copy is `apps/api/.env`; `apps/api/legacy/.env` is a backup.
- **Never check out a commit from before Phase 0** (`e1cf2fe` or older). It overwrites, then deletes, the local `.env` and `node_modules`. This happened on 2026-11-22. To update a stale branch, use `git fetch` and `git branch -f`.
- Prod and dev share one cluster and one DB user. Only the database name at the end of `MONGODB_URI` differs: `/ItsADate` exists only in Render's env vars, and `/itsadate_dev` is in the local `.env`. Scripts reach prod only with an explicit `--db ItsADate` and a typed confirmation.

## Facts a new session needs

- **Live frontend:** https://its-a-date.onrender.com (Render static site "it's a date"). **Live API:** https://its-a-date-backend-pm.onrender.com (Render service "its a date backend pm"). The admin panel is at `/Admin` and isn't linked from the menu.
- **All idea images are broken.** Firebase Storage returns HTTP 402. That also means nobody can add a new idea on the live site, because the form requires a Firebase upload. Phase 7 replaces Firebase with Cloudinary and free-licence photos. This is not a regression.
- The old navbar always shows "Log in" and "Register", even when logged in. That's expected in the legacy app.
- The prod admin account's name is literally "Your Name" (a placeholder slipped through). The owner can fix it by re-running `reset-admins` with `--name`. Harmless.
- **Emails aren't unique** in `users` (some appear 2–6 times). The Phase 2 migration merges duplicates.
- Render has two similar backend services: **"its a date backend pm"** is live; **"it's a date backend"** is unused and broken.
- The same Atlas cluster also hosts `petAdoption`, `mvpUsers` and `shatask`. Not part of this project.
- Deferred minor findings from Phase 0 reviews (for example, unapproved ideas readable via `/date/:id`, and `/user/register` returning the password hash) are listed in the Phase 0 ledger; the main ones are resolved by Phase 2 (see the hand-off notes).
- The auto-mode permission classifier blocks reading secret stores (VS Code history, Render env) and forging production admin tokens. Ask the owner instead.

## Owner to-dos (not blocking Phase 1)

- Create a free Cloudinary account before Phase 7.
- Recommended before cutover: in Atlas, create a second DB user with access only to `itsadate_dev` and use it in the local `.env`, so the dev machine can't touch prod data.
- Optional: fix the admin's name (see above).
- Optional: Phase 0 Task 6, purge old secrets from git history (they're rotated already).
- Optional: delete the unused Render service "it's a date backend".
