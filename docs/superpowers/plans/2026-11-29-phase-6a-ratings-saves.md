# Phase 6a — Ratings and Saves Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

## Status (2026-11-29): read this first if you're picking the phase up

**Phase 6a is done, and its PR into `modernize` is open.** All 7 tasks are complete. Each task passed its own review. The branch then passed the final whole-branch review after one fix wave, and a design re-critique after one polish pass. `npm run ci` passes: shared 40, api 198, web 438 tests. `prettier --check` is clean.

- **Branch:** `phase-6a-ratings-saves`, from `modernize` at `3fea3cd`.
- **Ledger:** `.superpowers/sdd/2026-11-29-phase-6a-ratings-saves/progress.md`. It's git-ignored and exists only on this machine. It holds every ruling, the deferred minor findings and the review reports.
- **Real-API check (Task 7 Step 1): passed** on `itsadate_dev`.
  - Tested: save, unsave, Undo on Profile, rate 4 then 2 then remove, the `top` sort, and the logged-out login links with their hints.
  - Arrow keys alone sent no PUT.
  - Every save and rating was reverted. The stats of all 53 ideas are identical before and after.
  - The throwaway user `phase6a-check-1795982429@itsadate-dev.test` remains in dev as a plain user.
- **Design re-critique (Task 7 Step 2):** the verdict was "polish", fixed in `3bc9d3e` and `f1af2b1`:
  - The card heart is a 36px dot in a 44px hit box.
  - Saved hearts fill with `--accent-ink`, as every approved screen does. The plan's "fill-accent" was wrong.
  - "Remove rating" is a flush ghost button, and the pill padding matches the mock.
  - The Saved panel bar ("N saved ideas") is added.

### Commits
- Task 1, rating routes: `7a93b9b`.
- Task 2, save routes, the Saved list and the safe admin delete: `1bf17f7`.
- Task 3, data layer: `765ccd8`, plus rapid taps serialized in `2cb0694`.
- Task 4, hearts: `194a923`, plus 401/404 tests in `8b7ded9`.
- Task 5, rating panel: `87b7133`, plus Enter on Remove and the sticky hover in `0f98a97`.
- Task 6, Saved tab and menu: `14dda47`.
- Final fix wave: `cf56d90`, `eb18f05`, `dd6d140`, `a61bf08`, `c447759`, `a07df6c`, `c7dcfbc`, `733fe17`, `7dd23cf`. They cover:
  - Saved "Show more" after un-saves, Undo after a tab switch, and the badge count.
  - A heart tap no longer cancels "Show more", and rollback is per idea.
  - The SharePage flake, admin refreshes of Saved, and the outline heart on the logged-out link.
  - One rating announcement, and the `/me/saved` index.
- Design polish: `3bc9d3e`, `f1af2b1`.

### Open owner decisions
1. **Card titles on the 4-column grid** clamp to 2 lines next to the rating, for example "Beginner improv…". The approved `home.html` and `profile.html` do the same. Pick one: allow 3 lines, move the rating under the title, or keep it as is.
2. **New copy not in the screens:**
   - "We couldn't remove your rating. Try again." (a failed Remove rating).
   - "We couldn't save that. Try again." on a failed Undo on Profile Saved.
3. **Undo order:** Undo puts the card back in place, but a later refetch moves it to the top, because the re-save gets a fresh `createdAt`. Keeping the original date needs an API change.
4. **`DESIGN.md` updates:**
   - Empty rating stars use `--muted`, not `--border`, as the plan chose for contrast.
   - Saved hearts are filled with ink, not coral.
5. **Self-rating:** creators can rate and save their own ideas. The spec doesn't say either way.

### For Phase 7
- The new Save index `{ user: 1, createdAt: -1, _id: -1 }` needs `syncIndexes()` on deploy, because `autoIndex` is off by design.
- The stats recompute (read, then write) can store a stale `ratingAvg` or `saveCount` under concurrent writes to one idea. The next write heals it. If it matters, use a version-guarded update or a transaction.
- Parked minor findings, all in the ledger:
  - A heart tap during the Saved tab's pre-"Show more" refetch can cancel it.
  - A re-run "Show more" that fails shows no toast.
  - While `useMe` loads, a logged-out heart is briefly a button.

**Goal:** Logged-in users rate approved ideas 1–5 stars (one editable rating each) and save ideas with a heart. Average, count and save count update at once. Profile gets its Saved tab, and the account menu gets "Saved ideas".

**Architecture:**
- **API:** two small features, `features/ratings/` and `features/saves/`, each with service, controller and repository. Their routes mount on the existing `/ideas` and `/me` routers. Every write recomputes the idea's stored stats with the Phase 2 repository helpers, then returns the fresh `IdeaDTO`.
- **Web:** `features/ratings/` and `features/saves/`, each with an `api.ts` (TanStack Query hooks) and its components. A mutation's returned `IdeaDTO` is patched into every cached copy of that idea (detail, Home lists, Your ideas, Saved), so no list refetches and nothing jumps.

**Tech Stack:**
- The Phase 2 API stack: Express 5, Mongoose 8, Zod 4, Vitest with Supertest and mongodb-memory-server.
- The Phase 5 web stack: React 19, TanStack Query 5, react-router 7, Tailwind v4, MSW 3, axe-core.
- No new dependencies.

**Spec:** `docs/superpowers/specs/2026-11-20-its-a-date-modernization-design.md`. Goals 5 and 6b, §8.3 (the rating and save routes, the Rating and Save models), §8.4 (the card heart, Idea detail, Profile Saved).

**Read with it:**
- `.open-design/itsadate-screens/HANDOFF.md` §2 ("Heart with count", "Rating panel", "Toast with action"), §3 (StarRatingInput, Header and Account menu, Login hints) and §5 (D1, G1, G4, G7, R27).
- The screens `idea-detail.html` (board frames 1, 2 and 12), `profile.html` (Saved tab, frames 2, 3, 4 and 6) and `home.html` (frame 8).
- `docs/superpowers/START-HERE.md`, the Phase 2 hand-off notes for 6a.

## Global Constraints

**Branch and safety**
- Branch `phase-6a-ratings-saves`, from `modernize` at `3fea3cd`. The PR goes into `modernize`.
- Never check out a commit from before Phase 0 (`e1cf2fe` or older).
- Never read, print, stage or delete any `.env`.
- A git worktree has no `apps/api/.env`. Run the real-API check (Task 7) from the main checkout.

**API rules**
- Paths are under `/api/v1`: `PUT /ideas/:id/rating` (body `{ value: 1..5 }`), `DELETE /ideas/:id/rating`, `PUT /ideas/:id/save`, `DELETE /ideas/:id/save` and `GET /me/saved?page=&pageSize=`. All need a session (`requireAuth`).
- Only **approved** ideas can be rated or saved. Any other status, a missing idea or a malformed id answers 404 `Idea not found`, the same as `GET /ideas/:id` gives a stranger. A malformed id is a 422 from `idParamsSchema`.
- PUT and DELETE are idempotent. A second identical call returns 200 and changes nothing.
- The four writes return the updated `IdeaDTO` (200), with `myRating` and `saved` for the caller.
- Stats are recomputed with `ratingsRepository.statsForIdea` and `savesRepository.countForIdea`, then stored with `ideasRepository.setRatingStats` and `ideasRepository.setSaveCount`. Never use `$inc`.
- `GET /me/saved` lists the caller's saves newest first. It skips saves whose idea is gone or no longer approved, and `total` counts only what it returns.
- The error shape is `{ error: { code, message, details? } }`, from `lib/errors.ts`.

**Style** (`DESIGN.md`, binding)
- Coral `#F06A4C` only as a fill with dark text. At most two coral fills per screen state. Idea detail has none today; Phase 6b's "Find places near me" becomes its one fill, so 6a adds none there.
- DM Sans never above 600. Lucide icons at 1.75px stroke.
- Hit targets are at least 44px. Empty stars use `--muted` (`text-muted`), not `--border`.

**Copy (verbatim)**
- Heart toasts on Home and Idea detail:
  - "Saved. You'll find it on your profile." (success)
  - "Removed from your saved ideas." (info)
  - "We couldn't save that. Try again." (error)
- Profile Saved toasts:
  - "Removed from your saved ideas." with an "Undo" action
  - "Back in your saved ideas." (success)
  - "We couldn't remove that. Try again." (error)
- Rating toasts: "Rating saved" (success), "Rating removed" (info), "We couldn't save your rating. Try again." (error).
- Rating panel:
  - The legend is "Rate this idea" until rated, then "Your rating".
  - Not rated, the note reads "Pick a star to rate it.". Rated: "You gave it **N out of 5**. Pick a star to change it."
  - While saving: "Saving your rating…". The ghost button reads "Remove rating".
  - Logged out: the label "Your rating", the note "Rate it once you've tried it." and a secondary link "Log in to rate".
- Saved tab:
  - Empty: "Nothing saved yet." / "Tap the heart on any idea to save it for later." / "Browse ideas".
  - Loading: "Loading your saved ideas…". Error: "We couldn't load your saved ideas." with "Try again".
- The account menu item is "Saved ideas".

**Accessibility**
- Hearts are buttons named `Save <title>` with `aria-pressed` (G4). Never name them "Saved: …".
- A logged-out heart is a link named `Log in to save <title>` to `/login?next=<path+search+hash>&reason=save`. The rating's link uses `reason=rate`. `loginHint` in `features/auth/safe-next.ts` already has both hints.
- Every page test runs `axe` (`src/test/axe.ts`) with 0 violations. Pages work at 360px.

**Code and testing**
- Mutation keys start with `'me'` (for example `['me', 'saves', id]`), so the global 401 handler (`lib/query-client.ts`) ends the session on a 401.
- Per-user query keys start with `'me'`. Login and logout already clear every non-`auth` query.
- MSW is 3.x. Add handlers next to `src/test/msw/ideas-handlers.ts`, backed by its `ideaStore`.

**Gates and commits**
- API tasks end with `npm test -w @itsadate/api`, `npm run typecheck -w @itsadate/api` and `npm run lint -w @itsadate/api` passing.
- Web tasks end with the same three for `@itsadate/web`.
- Task 7 also runs `npm run ci` and `npx prettier --check .` at the root.
- Every commit ends with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Rapid heart taps.** Two quick taps, or a double click, end in the state of the last tap. The count never goes below 0 or out of step with the server. API: two parallel `PUT /save` calls leave one Save and `saveCount` 1 (Task 2). Web: the button ignores clicks while its own request is in flight (Task 4).
2. **Arrow keys through the stars (D1).** Moving from 1 to 5 with arrow keys sends no requests. Enter, Space, a click, or focus leaving the group sends exactly one PUT, with the last value (Task 5).
3. **A session that expired mid-page.** A 401 from a heart or a star rolls the optimistic change back, shows the error toast, and the page then shows its logged-out state (the login link) (Tasks 4 and 5).
4. **An idea removed or un-approved after the page loaded.** A 404 on rate or save rolls back and shows the error toast. `GET /me/saved` leaves such ideas out, and its `total` matches (Tasks 2, 4 and 6).
5. **Undo on Profile.** Undo puts the card back in the same place, not at the top, and focuses its heart. A failed un-save brings the card back with "We couldn't remove that. Try again." (Task 6).

---

### Task 1: Rating routes (API)

Agent: `itsadate-api`.

**Files:**
- Modify: `apps/api/src/features/ratings/ratings.repository.ts`, `apps/api/src/features/ideas/ideas.routes.ts`, `apps/api/src/features/ideas/ideas.service.ts`
- Create: `apps/api/src/features/ratings/ratings.service.ts`, `apps/api/src/features/ratings/ratings.controller.ts`
- Test: `apps/api/src/features/ratings/ratings.test.ts`, `apps/api/src/features/ratings/ratings.repository.test.ts`

**Interfaces:**
- Produces:
  - `ideasService.getApproved(id: string): Promise<PopulatedIdea>`, which throws `notFound('Idea not found')` unless the idea exists and is approved. Task 2 uses it too.
  - `ideasService.dtoFor(id: string, viewerId: string): Promise<IdeaDTO>`, which re-reads the idea and maps it. Task 2 uses it too.
  - `ratingsRepository.upsert(ideaId: string, userId: string, value: number): Promise<void>`, an `updateOne` with upsert on `(idea, user)`.
  - `ratingsRepository.remove(ideaId: string, userId: string): Promise<void>`.
  - `ratingsService.set(ideaId, value, viewer: AuthContext): Promise<IdeaDTO>` and `ratingsService.clear(ideaId, viewer): Promise<IdeaDTO>`. Both recompute and store the stats.
  - The routes `PUT /ideas/:id/rating` (`validate({ params: idParamsSchema, body: ratingSchema })`) and `DELETE /ideas/:id/rating`, both behind `requireAuth`.

- [ ] **Step 1: Write the failing tests** in `ratings.test.ts` (`useTestDb`, `createTestUser`, `createTestIdea`):
  - `PUT rating › creates a rating and returns the idea`: value 4 gives 200 with `myRating: 4`, `ratingAvg: 4`, `ratingCount: 1`.
  - `› changes an existing rating`: 4, then 2, gives `ratingCount: 1`, `ratingAvg: 2` and one Rating document.
  - `› averages across users`: users rate 5 and 4, so the second response has `ratingAvg: 4.5` and `ratingCount: 2`. `GET /ideas/:id` as a third user shows the same, with `myRating: null`.
  - `› 404 for pending, rejected and missing ideas`: each gives 404 `NOT_FOUND`, and no Rating is stored.
  - `› 422 for 0, 6, 3.5, "4" and a missing value`, and for a malformed id.
  - `› 401 without a session`.
  - `DELETE rating › removes it and recomputes`: two raters (5 and 3), one deletes, so `ratingAvg: 5`, `ratingCount: 1` and `myRating: null`.
  - `› is idempotent`: DELETE with no rating gives 200 and leaves the stats alone. With no ratings left, `ratingAvg: 0` and `ratingCount: 0`.
  - Repository: `upsert twice keeps one document` and `remove deletes only that user's rating`.
- [ ] **Step 2: Run** `npm test -w @itsadate/api -- ratings`. Expected: FAIL (the routes return 404 "Route not found").
- [ ] **Step 3: Implement** the repository methods, `ideasService.getApproved` and `dtoFor`, `ratingsService`, the controller (HTTP only, `authedOf` as in `ideas.controller.ts`) and the two routes in `ideasRoutes`.
- [ ] **Step 4: Run** the same command. Expected: PASS. Then the API gates.
- [ ] **Step 5: Commit** `feat(api): rate ideas (PUT/DELETE /ideas/:id/rating)`.

---

### Task 2: Save routes, Saved list and safe idea delete (API)

Agent: `itsadate-api`.

**Files:**
- Modify: `apps/api/src/features/saves/saves.repository.ts`, `apps/api/src/features/ideas/ideas.routes.ts`, `apps/api/src/features/me/me.routes.ts`, `apps/api/src/features/admin/admin-ideas.service.ts`
- Create: `apps/api/src/features/saves/saves.service.ts`, `apps/api/src/features/saves/saves.controller.ts`
- Test: `apps/api/src/features/saves/saves.test.ts`; extend `apps/api/src/features/admin/admin-ideas.test.ts`

**Interfaces:**
- Consumes: `ideasService.getApproved` and `ideasService.dtoFor` (Task 1).
- Produces:
  - `savesRepository.add(userId: string, ideaId: string): Promise<void>`. Use `updateOne(..., { $setOnInsert }, { upsert: true })`, and treat a duplicate-key error (E11000) from a parallel insert as success.
  - `savesRepository.remove(userId: string, ideaId: string): Promise<void>`.
  - `savesRepository.savedApprovedPage(userId: string, page: number, pageSize: number): Promise<{ ideaIds: string[]; total: number }>`. One aggregation: match the user's saves, `$lookup` the idea, keep approved ones, sort by save `createdAt` desc, then `_id` desc, and `$facet` into the page and the count.
  - `savesService.save(ideaId, viewer): Promise<IdeaDTO>`, `savesService.unsave(ideaId, viewer): Promise<IdeaDTO>` and `savesService.listSaved(page, viewer): Promise<Paginated<IdeaDTO>>`. The list keeps the order of `ideaIds`.
  - The routes `PUT /ideas/:id/save`, `DELETE /ideas/:id/save` and `GET /me/saved` (`validate({ query: paginationSchema })`), all behind `requireAuth`.

- [ ] **Step 1: Write the failing tests** in `saves.test.ts`:
  - `PUT save › saves and counts`: 200, `saved: true`, `saveCount: 1`.
  - `› is idempotent`: two PUTs leave `saveCount: 1` and one Save document.
  - `› survives a parallel double tap`: `Promise.all` of two PUTs gives two 200s, one document and `saveCount: 1`.
  - `› 404 for pending, rejected and missing ideas`; `› 401 without a session`; `› 422 for a malformed id`.
  - `DELETE save › unsaves and counts`: two savers, one unsaves, so `saved: false` and `saveCount: 1`.
  - `› is idempotent`: DELETE when not saved gives 200 and `saveCount: 0`.
  - `GET /me/saved › newest save first`: save A, then B, gives `[B, A]` with `saved: true` on each.
  - `› skips ideas that are gone or no longer approved`: save 3, set one to `rejected` and delete one directly, so `total: 1` and one item.
  - `› paginates`: 3 saves with `pageSize=2` give 2 items on page 1, 1 on page 2, and `total: 3` both times.
  - `› only the caller's saves`; `› 401 without a session`; `› 422 for pageSize=100`.
  - In `admin-ideas.test.ts`, `DELETE › removes the idea's ratings and saves`: after the delete, no Rating or Save references the idea.
- [ ] **Step 2: Run** `npm test -w @itsadate/api -- saves admin-ideas`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement** the repository, service, controller and routes. In `adminIdeasService.remove`, check that the idea exists (404 otherwise), delete its ratings and saves, then delete the idea. That way a failure never leaves orphans pointing at a deleted idea.
- [ ] **Step 4: Run** the same command. Expected: PASS. Then the API gates.
- [ ] **Step 5: Commit** `feat(api): save ideas and list saved (PUT/DELETE /ideas/:id/save, GET /me/saved)`.

---

### Task 3: Web data layer for ratings and saves

Agent: `itsadate-web`.

**Files:**
- Create: `apps/web/src/features/ideas/cache.ts`, `apps/web/src/features/ratings/api.ts`, `apps/web/src/features/saves/api.ts`, `apps/web/src/test/msw/engagement-handlers.ts`
- Modify: `apps/web/src/test/msw/handlers.ts` (spread the new handlers in), `apps/web/src/test/msw/ideas-handlers.ts` (have `ideaStore.reset` also reset the saves and ratings state)
- Test: `apps/web/src/features/ideas/cache.test.ts`, `apps/web/src/features/saves/api.test.tsx`, `apps/web/src/features/ratings/api.test.tsx`

**Interfaces:**
- Consumes: `ideaKeys` from `features/ideas/api.ts`.
- Produces:
  - `savedKeys.list = ['me', 'saved'] as const`.
  - `patchIdea(qc: QueryClient, id: string, update: (idea: IdeaDTO) => IdeaDTO): () => void`. It applies `update` to the detail entry and to every matching item in every infinite list under `['ideas', 'list']`, `ideaKeys.mine` and `savedKeys.list`, and returns a rollback that restores exactly what it changed.
  - `useToggleSave(id: string)`, a mutation whose variable is `{ save: boolean }`. On mutate it applies `saved` and `saveCount ± 1` optimistically through `patchIdea`. On error it rolls back. On success it patches in the server DTO, then runs `invalidateQueries({ queryKey: savedKeys.list, refetchType: 'none' })`. The key is `['me', 'saves', id]`.
  - `useSavedIdeas()`, an infinite query on `GET /me/saved` with `PAGE_SIZE_DEFAULT` and the same `nextPage` rule as `useMyIdeas`.
  - `useSetRating(id: string)` (variable `{ value: 1 | 2 | 3 | 4 | 5 }`) and `useClearRating(id: string)`. They are not optimistic: on success they patch the server DTO in through `patchIdea`. The keys are `['me', 'ratings', id]`.
  - MSW: `PUT/DELETE */api/v1/ideas/:id/save` and `/rating`, plus `GET */api/v1/me/saved`, all on `ideaStore`. They follow the API rules above: 401 with no session, 404 for a non-approved idea, and recomputed `ratingAvg` (rounded to 1 decimal), `ratingCount` and `saveCount`. There is also an `engagementStore.failNext(status: number)` switch for error tests.

- [ ] **Step 1: Write the failing tests:**
  - `patchIdea updates detail and every list copy, and rollback restores them`: seed one detail and two list pages.
  - `useToggleSave › flips at once and keeps the server's count`.
  - `› rolls back on 404 and on network error`.
  - `› a 401 rolls back and clears the session`: `authKeys.me` becomes `null`.
  - `useSavedIdeas › loads pages`.
  - `useSetRating › patches avg, count and myRating from the response`.
  - `useClearRating › sets myRating to null`.
- [ ] **Step 2: Run** `npm test -w @itsadate/web -- cache saves ratings`. Expected: FAIL (the modules are missing).
- [ ] **Step 3: Implement** `cache.ts`, the two `api.ts` files and the MSW handlers.
- [ ] **Step 4: Run** the same command. Expected: PASS. Then the web gates.
- [ ] **Step 5: Commit** `feat(web): data layer for ratings and saves`.

---

### Task 4: Hearts on cards and on Idea detail

Agent: `itsadate-web`.

**Files:**
- Create: `apps/web/src/features/saves/SaveButton.tsx`
- Modify: `apps/web/src/features/ideas/IdeaGrid.tsx` (pass `action`), `apps/web/src/features/ideas/IdeaDetailPage.tsx` (the pill on the photo)
- Test: `apps/web/src/features/saves/SaveButton.test.tsx`; extend `HomePage.test.tsx` and `IdeaDetailPage.test.tsx`

**Interfaces:**
- Consumes: `useToggleSave` (Task 3), `useMe`, `useToast`.
- Produces: `SaveButton({ idea, variant }: { idea: Pick<IdeaDTO, 'id' | 'title' | 'saved' | 'saveCount'>; variant: 'round' | 'pill' })`.
  - `round`: a 44px round heart on the 94% cream overlay (`bg-overlay`), with no count. Used on cards.
  - `pill`: the overlay pill "♥ 276". The count is visible and `aria-hidden`. The button has `aria-describedby` pointing at a visually hidden "276 people saved it" ("1 person saved it"; 0 saves needs no text).
  - Saved: `fill-accent text-accent-ink`. Not saved: the outline heart in `text-fg`.
  - Clicks while its own request is pending do nothing (`aria-disabled` is not needed, because the state stays readable).
  - An optional `onToggle?: (next: boolean) => void`. When it's given, it replaces the button's own mutation and toasts (Task 6's Saved tab uses it).

- [ ] **Step 1: Write the failing tests:**
  - `SaveButton › logged in, a click saves`: `aria-pressed` goes from false to true, and the success toast reads "Saved. You'll find it on your profile.".
  - `› a second click unsaves`: the info toast reads "Removed from your saved ideas.".
  - `› a failure rolls back`: with `engagementStore.failNext(500)`, `aria-pressed` returns to false and the error toast reads "We couldn't save that. Try again.".
  - `› a quick double click sends one request`: count the MSW calls.
  - `› logged out it is a link`: named "Log in to save Golden-hour viewpoint drive", with an `href` of `/login?next=%2Fideas%2F<id>&reason=save`.
  - `› the accessible name is "Save <title>"`, with no "Saved" in it.
  - Home: each card has one heart button, and axe is clean. Detail: the pill shows the count and updates to 277 after a save, and axe is clean.
- [ ] **Step 2: Run** `npm test -w @itsadate/web -- SaveButton HomePage IdeaDetailPage`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement** `SaveButton` and wire it in. The `next` value is `pathname + search + hash` from `useLocation`, encoded with `encodeURIComponent`.
- [ ] **Step 4: Run** the same command. Expected: PASS. Then the web gates.
- [ ] **Step 5: Commit** `feat(web): save hearts on cards and idea detail`.

---

### Task 5: Rating panel on Idea detail

Agent: `itsadate-web`.

**Files:**
- Modify: `apps/web/src/components/ui/StarRating.tsx` (the `StarRatingInput` restyle and its commit behaviour), `apps/web/src/features/ideas/IdeaDetailPage.tsx`
- Create: `apps/web/src/features/ratings/RatingPanel.tsx`
- Test: `apps/web/src/components/ui/StarRating.test.tsx`, `apps/web/src/features/ratings/RatingPanel.test.tsx`

**Interfaces:**
- Consumes: `useSetRating` and `useClearRating` (Task 3), `useMe`, `useToast`.
- Produces:
  - `StarRatingInput({ value, onCommit, busy, legend, note, describedBy }: { value: number | null; onCommit: (v: 1|2|3|4|5) => void; busy?: boolean; legend: string; note: ReactNode; describedBy?: string })`.
    - Stars are 24px inside 44×44 labels, with empty stars in `text-muted`.
    - A pointer click commits at once.
    - An arrow key moves the shown value without committing.
    - Enter or Space commits the shown value, and so does focus leaving the fieldset (`onBlur` with a `relatedTarget` outside it), but only if the shown value differs from `value`.
    - While `busy`, the stars stay focusable and show the pending value.
  - `RatingPanel({ idea }: { idea: IdeaDTO })`. It renders under "About this date", in the design's bordered panel.
    - Logged out: the "Log in to rate" link, `reason=rate`.
    - Logged in: `StarRatingInput`, plus "Remove rating" (a ghost button, only while `myRating` is set).
    - After a failed save, the stars show the old value again.
    - After "Remove rating", focus moves to the first star.

- [ ] **Step 1: Write the failing tests:**
  - StarRatingInput: `› a click commits once with that value`.
  - `› arrow keys from 1 to 5 commit nothing, then Enter commits 5 once`.
  - `› Tab out after arrowing commits the shown value once`.
  - `› Tab out without a change commits nothing`.
  - `› empty stars use text-muted`.
  - RatingPanel: `› unrated: legend "Rate this idea" and "Pick a star to rate it."`.
  - `› picking 4 shows "Saving your rating…", then "Rating saved"`: the legend becomes "Your rating", the note reads "You gave it 4 out of 5. Pick a star to change it.", and the summary becomes "★ <new avg> · <n> ratings".
  - `› a failure restores the old value`: with `failNext(500)`, the toast reads "We couldn't save your rating. Try again.".
  - `› Remove rating clears it`: the "Rating removed" toast shows, the button is gone, and focus is on the first star.
  - `› logged out shows "Log in to rate"`, linking to `/login?next=…&reason=rate`.
  - axe is clean in each state.
- [ ] **Step 2: Run** `npm test -w @itsadate/web -- StarRating RatingPanel`. Expected: FAIL.
- [ ] **Step 3: Implement.** Keep one radio group with roving arrow keys (native radios). Track the "shown" value in local state, separate from the committed `value`.
- [ ] **Step 4: Run** the same command. Expected: PASS. Then the web gates.
- [ ] **Step 5: Commit** `feat(web): rating panel on idea detail`.

---

### Task 6: Profile Saved tab and the account menu

Agent: `itsadate-web`.

**Files:**
- Modify: `apps/web/src/features/profile/ProfilePage.tsx` (split it), `apps/web/src/app/layout/AccountMenu.tsx`, `apps/web/src/app/layout/Header.tsx` (the "Your ideas" current mark follows the hash)
- Create: `apps/web/src/features/profile/YourIdeasTab.tsx`, `apps/web/src/features/profile/SavedTab.tsx`
- Test: `apps/web/src/features/profile/ProfilePage.test.tsx`, `apps/web/src/app/layout/Header.test.tsx`

**Interfaces:**
- Consumes: `useSavedIdeas` and `useToggleSave` (Task 3), `SaveButton` (Task 4), `Tabs` and `tabDomId` from `components/ui`.
- Produces:
  - Profile renders `<Tabs label="Your profile">` with `ideas` ("Your ideas" plus a count badge) and `saved` ("Saved" plus a count badge). The counts come from each query's `total` and show once loaded.
  - `<title>` reads "Your ideas · It's a Date" or "Saved ideas · It's a Date", following the tab.
  - `SavedTab`: cards like Home's (first tag only, rating, meta, "New" badge rule from `IdeaGrid`), each with a `round` `SaveButton` in its saved state. `SavedTab` passes `onToggle` (Task 4), so it owns the un-save, its toasts and Undo.
  - Un-save:
    - The card hides at once (a local `hidden` set) and the toast "Removed from your saved ideas." shows with "Undo".
    - Focus moves to the heart of the next card, or the previous one if it was last, or the Saved panel if none are left.
    - Undo PUTs the save, un-hides the card in the same place, focuses its heart and shows "Back in your saved ideas.".
    - A failed DELETE un-hides the card and shows "We couldn't remove that. Try again.".
    - The `refetchType: 'none'` invalidation (Task 3) keeps the card's slot while the tab is open.
  - The account menu items, in order: "Your ideas" (`/profile#ideas`), "Saved ideas" (`/profile#saved`), "Admin" (admins), "Log out". A menu item is current (`aria-current="page"`) only when both path and hash match. A bare `/profile` counts as `#ideas`.
  - The header's "Your ideas" link is current only on `/profile` with `#ideas` or no hash.

- [ ] **Step 1: Write the failing tests:**
  - `Profile › tabs "Your ideas 5" and "Saved 3", and #saved opens Saved`.
  - `› Saved empty state`: "Nothing saved yet." with "Browse ideas" linking to `/`.
  - `› Saved loading and error`: "Loading your saved ideas…"; with `failNext(500)`, "We couldn't load your saved ideas." and Try again recovers.
  - `› un-save hides the card, Undo puts it back in place`: the card order is the same as before, and focus is on its heart.
  - `› a failed un-save brings the card back with the error toast`.
  - `› un-saving the last card shows the empty state and focuses the panel`.
  - Header: `› account menu order and the Saved ideas link`. `› current mark follows the hash`: on `/profile#saved`, "Saved ideas" has `aria-current="page"` and "Your ideas" doesn't.
  - axe is clean on both tabs.
- [ ] **Step 2: Run** `npm test -w @itsadate/web -- ProfilePage Header`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the same command. Expected: PASS. Then the web gates.
- [ ] **Step 5: Commit** `feat(web): saved tab on profile and saved ideas in the menu`.

---

### Task 7: Real-API check, design re-critique and docs

Agent: the controller, with `itsadate-web` for fixes.

**Files:**
- Modify: `docs/superpowers/START-HERE.md`, `docs/superpowers/plans/2026-11-20-00-roadmap.md`, and this plan (add a Status section at the top)

- [ ] **Step 1: Real-API check.** From the main checkout, run the API (`npm run dev -w @itsadate/api`, on `itsadate_dev`) and the web (`npm run dev -w @itsadate/web`). Use a throwaway user, `phase6a-check-<epoch>@itsadate-dev.test`:
  - save, unsave, and undo on Profile
  - rate 4, change to 2, remove
  - `top` sort on Home reflects the change
  - log out: the hearts become login links

  Revert every change the throwaway user made. Expected: every step behaves as the tests say. Record anything that doesn't in the ledger.
- [ ] **Step 2: Screenshots** at 1280px and 360px of Home, Idea detail (rated, unrated and logged out) and Profile Saved (default and empty), with the cached headless shell (see memory "Headless screenshots"). Run the `open-design:design-critic` agent against `idea-detail.html` and `profile.html`. Fix anything it marks "rework" or "polish" that is in this phase's scope.
- [ ] **Step 3: Run** `npm run ci` and `npx prettier --check .`. Expected: exit 0 for both.
- [ ] **Step 4: Update the docs.**
  - Add the plan's Status section: the commits per task, the ledger path (`.superpowers/sdd/2026-11-29-phase-6a-ratings-saves/progress.md`) and any open owner decisions.
  - In START-HERE, update "Where things stand" and the hand-off notes for Phase 7.
  - Mark the roadmap's 6a row.
- [ ] **Step 5: Commit** `docs: phase 6a status and hand-off`, then open the PR into `modernize`.
