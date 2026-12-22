# Phase 6b — Nearby Places Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

## Status (2026-12-22): read this first if you're picking the phase up

**Phase 6b is done on `phase-6b-places` and waiting for the owner to merge its PR into `modernize`** (based on `d9b5e89`). Tasks 1–7, the final whole-branch review, its fix wave and the Task 7 polish are done. `npm run ci` passes: shared 40, api 244, web 506. Prettier is clean.

- **Ledger:** `.superpowers/sdd/2026-11-29-phase-6b-places/progress.md`. It's git-ignored and exists only on this machine. It holds the pre-flight scan, every ruling, every deferred minor finding with its final-review triage, and the briefs, reports and review packages.
- **Execution method (the owner's choice):** agents for real code tasks (`itsadate-api`, `itsadate-web`), small fixes and docs inline, and reviews per PR rather than per tiny fix, because of the account's usage limit.
- **Owner input needed:** merge the PR. Every owner decision is closed (below).

### Commits (after the rebase onto `d9b5e89`)
- Plan: `f7f41cb`.
- Task 1, the pure helpers: `598637e`.
- Task 2, `GET /places`: `4e8d3dd`.
- Task 3, `GET /places/geocode`: `812eda6`. The Nominatim gate is injectable through `createNominatimGate({ gapMs, sleep, now })`.
- Task 4, the web data layer: `1ee7a08`, plus a stronger 502 no-retry test in `cb271ac`.
- Task 5, `PlacesPanel`, `PlaceList` and `LocationForm`: `3cc17be`.
- Task 6, the Leaflet map: `53b4c7b`, plus fix round 1 in `d5a283d` (stable marker icons, 44px zoom control at the top right). Leaflet 1.9.4, react-leaflet 5.0.0 and @types/leaflet 1.9.22 load in their own lazy chunk, about 155 kB (45 kB gzipped).
- Final-review fix wave:
  - `bb09d19` (API):
    - **Runtime-error remark:** an Overpass 200 answer carrying a "runtime error" `remark` (its own timeout) is now an upstream failure, so it's never shown as "no places" and never cached.
    - **Server list:** `OVERPASS_URL` is a comma-separated list of servers, tried in order, each with 8 s.
    - **Query timeout:** the query asks for `[timeout:7]`.
    - **Logs:** the warn logs name the failed server's host. The request log keeps the client IP again.
  - `ec84bee` (web):
    - **Attribution:** it now has a 44px hit area, and Leaflet's own "Leaflet" prefix is gone.
    - **Refit:** the map refits when the results change without a remount.
- Task 7 polish: `a046cef` (web), from the design critique:
  - **Pins over the "you" dot:** the dot has `zIndexOffset -1000`, so the nearest pin's number stays readable.
  - **Fit padding:** `paddingTopLeft [16, 56]`, `paddingBottomRight [56, 64]`, clearing the legend, the zoom control, the scale and the attribution. `zoomSnap 0.25` keeps a phone map from losing a whole zoom level to it.
  - **Radius ring and scale:** a dashed, muted ring at the selected radius, and Leaflet's metric scale bar bottom left. Both are in the approved design (frame 6). The scale is skipped on a zero-size map (jsdom).
  - **Compact card padding:** 20px at every width, in line with the rating card (`PanelCard compact`).
  - **"Plan it at home":** the design's house icon (the parked polish item).

### Owner click-test (2026-11-30) and the diagnosis
- **What the owner saw:** on "Summer festival day" (`placeType: 'park'`), "Find places near me" showed the error panel, "We couldn't reach the map service".
- **Cause:** public Overpass overload, not our request format. Unsandboxed `curl` from this PC: overpass-api.de timed out (15 s, twice). maps.mail.ru answered in 13.5 s, then 4.5 s. Nominatim answered in 0.5 s.
- **Fix:** the owner-approved fallback list. The default is `https://overpass-api.de/api/interpreter,https://maps.mail.ru/osm/tools/overpass/api/interpreter`. The owner was told that mail.ru is run by VK and receives the rounded coordinates and the place type.
- **Still to do:** the rest of the owner's part B checklist is untested by the owner: list, map, radius, typed place, denied, at-home and phone. Task 7's real-API check covers it.

### Task 7 results (2026-12-22)
- **Live Overpass was down everywhere.** With the default list, a viewpoint search from Athens showed the error panel after 8.6 s: overpass-api.de answered 502 "at capacity" in 1.3 s, and maps.mail.ru timed out at 8 s. In the same minute, private.coffee and kumi.systems answered 200 with a broken-database runtime error, and overpass.osm.jp refused the connection. The error panel was the correct result.
- **The rest of the real-API check ran against a local stand-in Overpass** (`OVERPASS_URL` pointed at it), so the real API, the real Nominatim and the built web were all exercised. Every step passed:
  - list and map for a viewpoint idea and a cafe idea
  - 10 km, then back to 3 km from the web cache
  - "Use a different place", then "Athens" (an API cache hit)
  - denied location → form, with all three validation messages
  - one dead server first → results after 8.3 s, with one warn line naming the host
  - every server dead → error panel after 16.3 s; after a restore, Try again works
  - one Overpass call per new search, none for a repeat; the upstream gets coordinates rounded to 2 places; no console errors
- **Screenshots** at 1280 and 360 of compact, found, denied, empty and error: zoom buttons 44×44, attribution link 89×44, no horizontal overflow, tiles load.
- **Critique:** polish, 5 findings. Fixed: the pin over the "you" dot, the fit padding, the radius ring and scale, and the compact padding (`a046cef`). Not taken, by ruling (below): the full-width results row, and the "Lookouts can be a short drive away." line.
- **Not yet seen with live results:** a real Overpass answer through the browser. Worth a look in the owner click-test, or in the Phase 7 rehearsal, once Overpass recovers.
- Report and screenshots: the ledger's 2026-12-22 session.

### Rulings (details in the ledger)
- **Main checkout:** we work in the main checkout, not a worktree, because Task 7 needs `apps/api/.env`.
- **Nominatim gate:** it is module-level, one per process, with an injectable sleep and clock.
- **Real-API check:** it uses the headless shell over CDP, not a desktop browser.
- **`out center tags 200`:** we keep it. If dense cities miss nearby places, raise the cap.
- **Places layout:** results open in place in the right column's card, with a 4:3 map above the list. They sit side by side only when the card is at least 42rem wide, through a container query. The owner chose to keep this on 2026-11-30.
- **The fast 3 → 10 km test:** it runs found 3 km → slow 5 km → 10 km, because the radius toggle only exists once results show.
- **Overpass fallback:** 8 s per server, so the worst case is about 16 s. The web's "taking longer" line can show briefly before the error panel. The web client has no timeout of its own.
- **Leaflet prefix:** removed. The plan's copy lists only "© OpenStreetMap contributors", and Leaflet's BSD licence doesn't require credit on the map.
- **Critique, full-width results row:** not taken. The owner chose the right column on 2026-11-30 (decision 1).
- **Critique, "Lookouts can be a short drive away.":** not taken. The plan's approved empty copy is the same for every place type, and "Lookouts" only fits viewpoints.
- **Parked:** the Nominatim gate's queue has no limit (low traffic). The other parked minors are listed in the ledger with the final review's triage.

### Owner decisions (closed 2026-11-30, list them in the PR)
1. **Places layout:** keep it in the right column, as built.
2. **New copy, approved as built:**
   - the form heading "Search by city or postcode"
   - "Enter a city or postcode."
   - "Enter at least 2 characters."
   - "Searching within N km…"
   - the waiting card's accessible name, "Places near you"
3. **`OSM_USER_AGENT` contact:** the owner's email. The owner sets it in `apps/api/.env` and in Render; agents never handle it.
4. **Overpass fallback list:** approved, including maps.mail.ru.

### For Phase 7
- **New Render env vars:**
  - `OVERPASS_URL`: the comma-separated list
  - `NOMINATIM_URL`
  - `OSM_USER_AGENT`: with the owner's contact
  - `PLACES_RATE_LIMIT_MAX`
- **Rate limit:** `TRUST_PROXY` matters for the places rate limit too.
- **OSM usage policies:** follow the tile and Nominatim policies, which cover the User-Agent, the 1 request per second limit, the attribution and caching.

**Goal:** On an idea's page, "Find places near me" finds real places that match the idea's place type, from OpenStreetMap, near the browser's location or near a typed city or postcode. It shows them as a numbered list and a Leaflet map.

**Architecture:**
- **API:** `features/places/` proxies Overpass (places) and Nominatim (geocoding). Pure helpers (filters, rounding, distance, parsing, LRU cache) sit apart from the HTTP client, so they test without the network. `createApp` takes an injectable `fetch`, so the route tests never call OSM.
- **Web:** `features/places/` has the query hooks, a geolocation hook, the `PlacesPanel` state machine on Idea detail, and a lazily loaded `PlacesMap` (react-leaflet). Leaflet only downloads after the first results.

**Tech Stack:**
- The Phase 2 API stack. Node 22's global `fetch` with `AbortSignal.timeout`.
- The Phase 5 web stack, plus new dependencies `leaflet`, `react-leaflet` and `@types/leaflet` (dev). Pin with `npm view <pkg> versions` to the newest release that supports React 19 and is at least two weeks old: react-leaflet 5.x and leaflet 1.9.x.

**Spec:** `docs/superpowers/specs/2026-11-20-its-a-date-modernization-design.md`. Goal 6, §8.3 (`GET /places`), §8.6 (Nearby places) and §9 ("Overpass query details per place type" are the builder's call).

**Read with it:**
- `.open-design/itsadate-screens/HANDOFF.md` §2 ("Places panel and map"), §5 Idea detail (D5, E1, E2, E3, R15) and §6 (R15).
- `idea-detail.html`: the compact places card in the default view, and board frames 5–10.
- `packages/shared/src/schemas/places.ts`, which already holds `placesQuerySchema` and `geocodeQuerySchema`.

## Global Constraints

**Branch and safety**
- Branch `phase-6b-places`, from `modernize` at `3fea3cd`. The PR goes into `modernize`.
- 6a runs alongside this phase. Both touch `IdeaDetailPage.tsx`, `src/test/msw/handlers.ts` and the docs. Whichever PR merges second rebases on `modernize` and resolves those files.
- Never check out a commit from before Phase 0 (`e1cf2fe` or older). Never read, print, stage or delete any `.env`. A worktree has no `apps/api/.env`, so run Task 7 from the main checkout.

**API rules**
- `GET /api/v1/places?ideaId=&lat=&lng=&radius=` (`placesQuerySchema`: radius 500–10000 m, default 3000) returns `PlaceDTO[]`. The list is sorted by `distanceM` ascending, with at most `PLACES_RESULTS_MAX` (20) entries. `optionalAuth` applies: the idea must be visible to the viewer (`ideasService.getVisible`; otherwise 404 `Idea not found`).
- An idea with `placeType: 'none'` answers 400 `BAD_REQUEST` "This idea doesn't need a place".
- `GET /api/v1/places/geocode?q=` (`geocodeQuerySchema`) returns a `GeocodeDTO` `{ lat: number; lng: number; label: string }`, or 404 `NOT_FOUND` "We couldn't find that place".
- **Privacy:**
  - Coordinates are rounded to 2 decimals (about 1 km) before any use: the upstream query, the cache key and the distance origin.
  - The exact coordinates never reach a log. The request log drops the query string for `/api/v1/places` paths.
- **Upstream:**
  - Overpass: POST `data=<query>` to each server in `env.OVERPASS_URL`, an ordered list tried first to last. Every server gets the same rounded-coordinate body and the same User-Agent. The query's server-side limit is `[timeout:7]`.
  - Nominatim: GET `${env.NOMINATIM_URL}/search?format=jsonv2&limit=1&q=`, with `Accept-Language: en`.
  - Every call sends `User-Agent: env.OSM_USER_AGENT`. Each Overpass server times out at 8 s (`AbortSignal.timeout(8_000)`) and Nominatim at 10 s.
  - Nominatim calls are spaced at least 1 s apart across the whole process (OSM policy).
- **Failure:** a timeout, a network error, a non-2xx status (including Overpass 429) or unparseable JSON from upstream becomes 502 `UPSTREAM` "We couldn't reach the map service". So does an Overpass body with no `elements` array, or one whose `remark` says `runtime error` (Overpass answers 200 when a query times out). For Overpass, such a failure only moves on to the next server in the list; the 502 comes when every server has failed. Each failed server logs one warning with its hostname only. Failures are never cached.
- **Cache:** an in-memory LRU per app instance holds 500 entries for 1 h.
  - Places are keyed `${placeType}|${lat2}|${lng2}|${radius}`, so ideas with the same place type share entries.
  - Geocode is keyed by the lowercased query, and caches misses too.
- **Rate limit:** `placesRateLimit(env)` covers both routes, per IP: `PLACES_RATE_LIMIT_MAX` requests (default 30) per 60 s. Over the limit it answers 429 `RATE_LIMITED` "Too many searches. Try again in a minute.".
- **New env vars** (validated in `config/env.ts`, documented in `apps/api/.env.example`):
  - `OVERPASS_URL`, a comma-separated ordered list of http(s) URLs, default `https://overpass-api.de/api/interpreter,https://maps.mail.ru/osm/tools/overpass/api/interpreter`
  - `NOMINATIM_URL`, default `https://nominatim.openstreetmap.org`
  - `OSM_USER_AGENT`, default `ItsADate/1.0`. The example file asks for a contact URL to be added, as the OSM policy wants.
  - `PLACES_RATE_LIMIT_MAX`, default 30.

**Place-type filters** (Overpass selectors; one `nwr` clause per selector, unioned)

| placeType | Selectors |
|---|---|
| `restaurant` | `["amenity"="restaurant"]` |
| `sushi` | `["amenity"="restaurant"]["cuisine"~"sushi",i]` |
| `cafe` | `["amenity"="cafe"]` |
| `bar` | `["amenity"~"^(bar\|pub)$"]` |
| `park` | `["leisure"="park"]` |
| `viewpoint` | `["tourism"="viewpoint"]` |
| `museum` | `["tourism"="museum"]` |
| `cinema` | `["amenity"="cinema"]` |
| `theatre` | `["amenity"="theatre"]` |
| `climbing_gym` | `["sport"="climbing"]["leisure"~"^(sports_centre\|fitness_centre)$"]` |
| `bowling` | `["leisure"="bowling_alley"]` |
| `escape_room` | `["leisure"="escape_game"]` |
| `spa` | `["leisure"="sauna"]`, `["amenity"="public_bath"]`, `["shop"="beauty"]["beauty"="spa"]` |
| `beach` | `["natural"="beach"]` |

**Place-type plurals** (web headings, `PLACE_TYPE_PLURALS` in `apps/web/src/lib/labels.ts`)

| placeType | Plural |
|---|---|
| `restaurant` | Restaurants |
| `sushi` | Sushi |
| `cafe` | Cafes |
| `bar` | Bars |
| `park` | Parks |
| `viewpoint` | Viewpoints |
| `museum` | Museums |
| `cinema` | Cinemas |
| `theatre` | Theatres |
| `climbing_gym` | Climbing gyms |
| `bowling` | Bowling alleys |
| `escape_room` | Escape rooms |
| `spa` | Spas |
| `beach` | Beaches |

Lower-case the plural inside sentences ("No viewpoints within 3 km"), except "Sushi" stays as is.

**Style** (`DESIGN.md`, binding)
- "Find places near me" is Idea detail's one coral fill (6a adds none). The fallback form's "Search" and the empty state's "Widen to 10 km" are coral only when no other coral fill is on screen at that moment. They replace the compact card, so it holds.
- Headings are Fraunces, with one italic phrase: "Viewpoints *near you*".
- Hit targets are at least 44px. The page works at 360px with no sideways scroll.

**Copy (verbatim, from `idea-detail.html`)**
- **Compact card:**
  - heading "<Plural> *near you*"
  - note "See <plural> close by. Your location is used only for this search."
  - the primary button "Find places near me"
- **Waiting:** a `role="status"` line, "Finding places near you…". After 15 s it reads "This is taking longer than usual." and a "Search by city or postcode" button appears.
- **Found:**
  - The sub-line reads "N places within R km of your location, nearest first." ("1 place"). After a typed search it ends "of <typed text>, nearest first."
  - The radius group is named "Search radius", with buttons "3 km", "5 km" and "10 km". Next to it is the ghost button "Use a different place".
  - Distances show as "850 m" under 1 km, then "1.2 km".
  - A website link's text is the host without `www.`. Its accessible name is "<host> (opens in a new tab)".
  - The foot reads "Place details come from OpenStreetMap and can be out of date, so check opening times before you head out. Your location is only used for this search."
- **Phone list:** the nearest 5 show first, then "Show all N". After expanding, the label becomes "Show nearest 5" (a label swap, no `aria-expanded`, E1).
- **Denied:**
  - heading "We can't see your location"
  - body "Location is blocked for this site in your browser, so we can't search around you. Type a city or postcode and we'll look there instead."
  - the field "City or postcode" and the button "Search"
  - the hint "To use your location next time, allow it in your browser's site settings."
  - Opened from "Search by city or postcode" or "Use a different place", the form shows only the heading "Search by city or postcode" plus the field and button. This copy is new: list it for owner approval.
- **Geocode miss:** the field error reads `We couldn't find "<text>". Check the spelling or try a postcode.`, and the field keeps the text.
- **Empty:** the heading "No <plural> within R km", the body "Widen the search and we'll check up to 10 km around you.", then "Widen to 10 km" and "Use a different place". At 10 km only the heading and "Use a different place" show.
- **Error:** a `role="alert"` panel with "We couldn't reach the map service", "Try again in a minute. The rest of this idea still works." and "Try again". It covers 502, 429 and the network error.
- **Map:** the attribution "© OpenStreetMap contributors" (linking to `https://www.openstreetmap.org/copyright`) and the legend "You are here".
- **At-home ideas:** with `placeType: 'none'` the card is left out, and Idea detail's meta line adds "Plan it at home" ("$ · 1–2 hours · Plan it at home", or that phrase alone).

**Code and testing**
- Query keys start with `'places'`. They hold no per-user data. `usePlaces` uses `retry: false`, so a 502 shows at once rather than after 30 s of retries.
- Tests never touch the network. The API injects `fetch`; the web uses MSW. Stub `navigator.geolocation` per test.
- `PlacesPanel` tests `vi.mock` the lazy `PlacesMap`. Only `PlacesMap.test.tsx` renders Leaflet.
- **Gates:** API tasks end with `npm test`, `npm run typecheck` and `npm run lint` for `@itsadate/api`; web tasks, the same for `@itsadate/web`. Task 7 adds `npm run ci` and `npx prettier --check .`.
- Every commit ends with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Location denied, unsupported or slow.** No path leaves a spinner forever. A denial, a missing `navigator.geolocation` or a position error opens the fallback form. Fifteen seconds of waiting offers "Search by city or postcode" (Tasks 4 and 5).
2. **The map service is down or slow.** The API answers 502 within about 16 s (two Overpass servers at 8 s each) and caches nothing. "Try again" repeats the same search (same coordinates and radius) without asking for location again (Tasks 2 and 5).
3. **Exact coordinates leak.** The upstream request body, the cache key and the request log all carry only the 2-decimal values (Task 2).
4. **Messy OSM data.**
   - Unnamed elements are dropped. Ways and relations use their `center`; elements with no coordinates are dropped.
   - A missing address leaves the line out, never "undefined".
   - A `website` without a scheme gets `https://`, and anything that isn't http(s) is dropped.
   - Duplicate names at the same rounded spot appear once (Task 1).
5. **Quick radius switching.** Switching 3 → 10 km while the 3 km search is in flight shows only the 10 km results and its count (Task 5).

---

### Task 1: Places helpers (API, pure)

Agent: `itsadate-api`.

**Files:**
- Create: `apps/api/src/features/places/overpass.ts`, `apps/api/src/features/places/geo.ts`, `apps/api/src/lib/lru-cache.ts`
- Modify: `packages/shared/src/dto.ts` (add `GeocodeDTO`, and `'UPSTREAM'` to `ApiErrorCode`)
- Test: `apps/api/src/features/places/overpass.test.ts`, `apps/api/src/features/places/geo.test.ts`, `apps/api/src/lib/lru-cache.test.ts`

**Interfaces:**
- Produces:
  - `PLACE_FILTERS: Record<Exclude<PlaceType, 'none'>, string[]>`: the table above.
  - `buildOverpassQuery(placeType: Exclude<PlaceType, 'none'>, at: { lat: number; lng: number }, radiusM: number): string`. It produces `[out:json][timeout:8];(` + one `nwr<selector>(around:R,LAT,LNG);` per selector + `);out center tags 200;`.
  - `parseOverpass(json: unknown, origin: { lat: number; lng: number }): PlaceDTO[]`. It applies Review Focus 4, computes `distanceM` (rounded to whole metres), sorts by distance and caps at `PLACES_RESULTS_MAX`. It throws `UpstreamFormatError` when `json.elements` isn't an array.
    - The address joins `addr:housenumber addr:street`, `addr:city` and `addr:postcode` with ", ", leaving out the parts that are missing.
    - The website comes from `website`, else `contact:website`.
  - `roundCoord(n: number): number`: 2 decimals, with `-0` returned as `0`.
  - `haversineM(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number`.
  - `createLruCache<V>({ max, ttlMs, now }: { max: number; ttlMs: number; now?: () => number }): { get(key: string): V | undefined; set(key: string, value: V): void }`. A `get` refreshes recency. An expired entry reads as missing.

- [ ] **Step 1: Write the failing tests:**
  - `buildOverpassQuery › spa unions three selectors around the point`: the exact string for lat 37.75, lng -122.42 and 3000.
  - `parseOverpass › drops unnamed and coordinate-less elements, uses center for ways`.
  - `› builds the address, omits it when empty`.
  - `› normalises websites`: `example.org` becomes `https://example.org`; `javascript:alert(1)` and `ftp://x` are dropped.
  - `› sorts by distance and caps at 20`: 25 elements in, 20 out, ascending.
  - `› dedupes the same name at the same rounded spot`.
  - `› throws UpstreamFormatError on { }`.
  - `roundCoord(37.98765) === 37.99`; `Object.is(roundCoord(-0.004), 0)`, so negative zero is normalised to 0 and never splits a cache key.
  - `haversineM({ lat: 37.9755, lng: 23.7348 }, { lat: 37.942, lng: 23.6465 })` (Syntagma to Piraeus port) is 8600 m ± 150.
  - LRU: `› evicts least recently used past max`; `› get refreshes recency`; `› expires after ttl` (with an injected `now`).
- [ ] **Step 2: Run** `npm test -w @itsadate/api -- places lru-cache`. Expected: FAIL.
- [ ] **Step 3: Implement.** The LRU is a `Map` in insertion order; no dependency.
- [ ] **Step 4: Run** the same command. Expected: PASS. Then run `npm test -w @itsadate/shared` and the API gates.
- [ ] **Step 5: Commit** `feat(api): overpass query, parsing and cache helpers`.

---

### Task 2: `GET /places` (API)

Agent: `itsadate-api`.

**Files:**
- Create: `apps/api/src/features/places/places.service.ts`, `apps/api/src/features/places/places.controller.ts`, `apps/api/src/features/places/places.routes.ts`, `apps/api/src/features/places/osm-client.ts`
- Modify: `apps/api/src/app.ts` (`AppDeps.fetch?: typeof fetch`, mount `/places`, and the request-log serializer), `apps/api/src/config/env.ts`, `apps/api/.env.example`, `apps/api/src/middleware/rate-limit.ts`, `apps/api/src/test/env.ts` (if it needs defaults)
- Test: `apps/api/src/features/places/places.test.ts`, `apps/api/src/config/env.test.ts`

**Interfaces:**
- Consumes: Task 1's helpers and `ideasService.getVisible`.
- Produces:
  - `createOsmClient({ env, fetch }: { env: Env; fetch: typeof fetch }): { overpass(query: string): Promise<unknown>; nominatimSearch(q: string): Promise<unknown> }`. It throws `upstreamError()` (a new `AppError(502, 'UPSTREAM', "We couldn't reach the map service")` in `lib/errors.ts`) on any failure listed in the API rules. Nominatim calls go through a process-wide gate with a 1 s minimum gap.
  - `createPlacesService({ osm, now? })`, with `search(query: PlacesQuery, viewer?: AuthContext): Promise<PlaceDTO[]>` and `geocode(q: string): Promise<GeocodeDTO>`. `geocode` is wired in Task 3.
  - `placesRoutes(env, service)` and `placesRateLimit(env)`. `createApp` builds one client, one service and one limiter per app instance.

- [ ] **Step 1: Write the failing tests** in `places.test.ts`. Use `createApp({ env: testEnv(), fetch: fakeFetch })`, where `fakeFetch` records calls and returns canned Overpass JSON:
  - `GET /places › returns places nearest first`: the response is an array of `PlaceDTO`, and `distanceM` ascends.
  - `› sends rounded coordinates upstream`: lat 37.987654 appears as `37.99` in the recorded body, and `37.987` appears nowhere.
  - `› sends the User-Agent`.
  - `› caches by place type and rounded cell`: two ideas with the same place type and two nearby points in one cell give 1 upstream call. A different radius gives a second call.
  - `› 502 UPSTREAM on timeout, 500, 429 and bad JSON, and the next request retries upstream` (nothing cached). Simulate the timeout with a `fetch` that rejects with a `TimeoutError` `DOMException`.
  - `› 400 for a placeType none idea`; `› 404 for a pending idea to a stranger, 200 for its creator`; `› 422 for lat 91, radius 100 and a missing ideaId`.
  - `› 429 after PLACES_RATE_LIMIT_MAX requests`: set it to 2 in this test's env.
  - `› the request log has no coordinates`: build the app with a pino logger writing to an in-memory stream, call `/places?...lat=37.987654...`, and assert that no log line contains `37.98`.
  - env: `› defaults the OSM settings`; `› rejects a non-URL OVERPASS_URL`.
- [ ] **Step 2: Run** `npm test -w @itsadate/api -- places env`. Expected: FAIL.
- [ ] **Step 3: Implement.** For the log, give `pinoHttp` a `serializers.req` that strips the query from `req.url` when the path starts with `/api/v1/places`.
- [ ] **Step 4: Run** the same command. Expected: PASS. Then the API gates.
- [ ] **Step 5: Commit** `feat(api): nearby places proxy (GET /places)`.

---

### Task 3: `GET /places/geocode` (API)

Agent: `itsadate-api`.

**Files:**
- Modify: `apps/api/src/features/places/places.service.ts`, `places.controller.ts`, `places.routes.ts`
- Test: `apps/api/src/features/places/geocode.test.ts`

**Interfaces:**
- Consumes: `createOsmClient().nominatimSearch` and the LRU (Tasks 1 and 2).
- Produces: `GET /places/geocode?q=` returns `GeocodeDTO`. `label` is Nominatim's `display_name`, and `lat` and `lng` are parsed from its strings and rounded with `roundCoord`.

- [ ] **Step 1: Write the failing tests:**
  - `geocode › returns the first match, rounded`.
  - `› 404 when Nominatim returns []`, and the miss is cached: the second call makes no upstream call.
  - `› caches case-insensitively`: "Athens" and then "athens" make 1 upstream call.
  - `› spaces Nominatim calls by 1 s`: two different queries in a row. With an injected clock or sleep, or with measured timestamps on the fake `fetch`, the second call starts ≥ 1000 ms after the first.
  - `› 502 on upstream failure`; `› 422 for q of 1 character`; `› shares the places rate limit`.
- [ ] **Step 2: Run** `npm test -w @itsadate/api -- geocode`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the same command. Expected: PASS. Then the API gates.
- [ ] **Step 5: Commit** `feat(api): geocode a city or postcode (GET /places/geocode)`.

---

### Task 4: Web data layer, geolocation and MSW

Agent: `itsadate-web`.

**Files:**
- Create: `apps/web/src/features/places/api.ts`, `apps/web/src/features/places/use-geolocation.ts`, `apps/web/src/test/fixtures/places.ts`, `apps/web/src/test/msw/places-handlers.ts`
- Modify: `apps/web/src/test/msw/handlers.ts`, `apps/web/src/lib/labels.ts` (`PLACE_TYPE_PLURALS`, `formatDistance`)
- Test: `apps/web/src/features/places/api.test.tsx`, `apps/web/src/features/places/use-geolocation.test.ts`, `apps/web/src/lib/labels.test.ts`

**Interfaces:**
- Produces:
  - `placesKeys.search(q: { ideaId: string; lat: number; lng: number; radius: number })`, which is `['places', ideaId, lat, lng, radius]`.
  - `usePlaces(q: { ideaId: string; lat: number; lng: number; radius: number } | null)`: `useQuery<PlaceDTO[], ApiError>`, `enabled: q !== null`, `retry: false`, `staleTime: 1 h`.
  - `useGeocode()`: `useMutation<GeocodeDTO, ApiError, string>`, with the key `['places', 'geocode']`.
  - `useGeolocation(): { status: 'idle' | 'locating' | 'located' | 'denied' | 'unavailable'; coords: { lat: number; lng: number } | null; request(): void }`. It calls `getCurrentPosition` with `{ enableHighAccuracy: false, timeout: 15_000, maximumAge: 600_000 }`. Error code 1 sets `denied`; codes 2 and 3, or no `navigator.geolocation`, set `unavailable`.
  - `PLACE_TYPE_PLURALS: Record<Exclude<PlaceType, 'none'>, string>`, from the table above.
  - `formatDistance(m: number): string`: "850 m" below 1000, then one decimal, "1.2 km". 999.6 m reads "1.0 km".
  - Fixtures: the 7 San Francisco viewpoints from `idea-detail.html` frame 6. Place 7 has no address and places 3 and 4 have no website, as in the design.
  - MSW: `GET */api/v1/places` and `*/places/geocode`, with `placesStore.mode: 'ok' | 'empty' | 'error' | 'slow'` and `placesStore.geocodeMiss: boolean`. The `ok` mode returns the fixtures filtered to `distanceM <= radius`.

- [ ] **Step 1: Write the failing tests:**
  - `formatDistance` at 0, 850, 999.6, 1000 and 1234.
  - `PLACE_TYPE_PLURALS` covers every non-none `PLACE_TYPES` entry.
  - `useGeolocation › located`, `› denied (code 1)`, `› unavailable (code 3, and no geolocation)`.
  - `usePlaces › idle with null, loads with a query, no retry on 502`: the MSW handler is called exactly once.
  - `useGeocode › resolves, and rejects with 404 on a miss`.
- [ ] **Step 2: Run** `npm test -w @itsadate/web -- places labels`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the same command. Expected: PASS. Then the web gates.
- [ ] **Step 5: Commit** `feat(web): places data layer and geolocation hook`.

---

### Task 5: Places panel on Idea detail

Agent: `itsadate-web`.

**Files:**
- Create: `apps/web/src/features/places/PlacesPanel.tsx`, `apps/web/src/features/places/PlaceList.tsx`, `apps/web/src/features/places/LocationForm.tsx`
- Modify: `apps/web/src/features/ideas/IdeaDetailPage.tsx` (mount the panel after "About this date"; add "Plan it at home" for `placeType: 'none'`)
- Test: `apps/web/src/features/places/PlacesPanel.test.tsx`; extend `apps/web/src/features/ideas/IdeaDetailPage.test.tsx`

**Interfaces:**
- Consumes: Task 4's hooks and labels. `PlacesMap` is loaded with `React.lazy(() => import('./PlacesMap'))` inside `<Suspense fallback={<Skeleton className="aspect-[4/3] …" />}>`. Task 6 creates the module; until then, the task adds a stub default export that renders the figure, the legend and the attribution with no map.
- Produces:
  - `PlacesPanel({ idea }: { idea: Pick<IdeaDTO, 'id' | 'placeType'> })`. It renders nothing for `none`.
  - Its states: `compact → waiting → found | empty | error`, with `denied` and `typed` leading to the form, and the form's success going to `waiting`. It holds `{ origin: { lat, lng, label: 'your location' | string }, radius }`, and refetching keeps the origin.
  - `PlaceList({ places, active, onActive })` renders an `<ol>`. Each `<li>` sets `onActive(i)` on mouse enter and on focus inside it, and clears it on mouse leave and blur (E2).
  - `PlacesMap` props (for Task 6): `{ places: PlaceDTO[]; origin: { lat: number; lng: number }; active: number | null; onActive: (i: number | null) => void }`.
- **Focus:** when results, the empty state, the error or the form replaces the compact card, focus moves to the new state's heading (`tabIndex={-1}`). On a geocode miss, focus stays in the field.

- [ ] **Step 1: Write the failing tests** (stubbed geolocation, MSW, `vi.mock('./PlacesMap')`, fake timers where noted):
  - `› compact card for a viewpoint idea`: "Viewpoints near you", "See viewpoints close by…" and "Find places near me". Nothing asks for location before the click.
  - `› none: no card, and the meta shows "Plan it at home"` (in the IdeaDetailPage test).
  - `› found`: "7 places within 3 km of your location, nearest first.", 7 list items in order, "1.2 km", no address line on place 7, and a link named "sfrecpark.org (opens in a new tab)".
  - `› radius 10 km refetches with radius=10000 and keeps the origin`. `› switching 3 → 10 fast shows only the 10 km result` (the `slow` mode on the first request).
  - `› slow`: after 15 s, "This is taking longer than usual." and "Search by city or postcode" (fake timers).
  - `› denied opens the form`, with the denial copy. `› a typed search shows "… within 3 km of 94110, nearest first."`.
  - `› geocode miss`: the field error `We couldn't find "Oaklnd". Check the spelling or try a postcode.`, the value is kept, and focus is in the field.
  - `› empty`: "No viewpoints within 3 km". "Widen to 10 km" then gives "No viewpoints within 10 km" with only "Use a different place".
  - `› error`: the alert copy. "Try again" calls the API again with the same lat, lng and radius, and geolocation isn't called a second time.
  - `› phone list shows 5, then "Show all 7" swaps to "Show nearest 5"`: `matchMedia` stubbed below 640px.
  - `› hover and focus set the active row; leaving clears it`.
  - axe is clean in compact, found, denied, empty and error.
- [ ] **Step 2: Run** `npm test -w @itsadate/web -- PlacesPanel IdeaDetailPage`. Expected: FAIL.
- [ ] **Step 3: Implement** to the screen's layout: on desktop the map and list sit side by side inside the right column's card; on phones the map is 4:3 above the list.
- [ ] **Step 4: Run** the same command. Expected: PASS. Then the web gates.
- [ ] **Step 5: Commit** `feat(web): places panel on idea detail`.

---

### Task 6: Leaflet map

Agent: `itsadate-web`.

**Files:**
- Modify: `apps/web/package.json` and `package-lock.json` (`leaflet`, `react-leaflet`, `@types/leaflet`), `apps/web/src/features/places/PlacesMap.tsx` (replace the stub)
- Test: `apps/web/src/features/places/PlacesMap.test.tsx`

**Interfaces:**
- Consumes: the `PlacesMap` props from Task 5.
- Produces: the default export `PlacesMap`.
  - A `MapContainer`, with scroll-wheel zoom off. A `TileLayer` with `https://tile.openstreetmap.org/{z}/{x}/{y}.png`, the attribution `&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors`, and `maxZoom` 19.
  - One `L.divIcon` marker per place, showing its number (`pin` classes from the design, `aria-hidden` content). The active one is raised and filled `--fg`.
  - A "you" marker at the origin. The view fits the bounds of all points with 32px padding.
  - Hovering a marker calls `onActive(i)`, and leaving it calls `onActive(null)`.
  - `import 'leaflet/dist/leaflet.css'` lives in this module only, so it ships in the lazy chunk.
  - The wrapping `<figure aria-label="Map of the places in the list">` carries the "You are here" legend.

- [ ] **Step 1: Write the failing test:** `PlacesMap › renders one numbered marker per place, the you marker and the OSM attribution`. Count `.leaflet-marker-icon` elements, 8 for 7 places, and find the text "OpenStreetMap" with the copyright link. If Leaflet can't lay out in jsdom, keep the assertions that work and record the gap. The Task 7 screenshots then cover the rest.
- [ ] **Step 2: Run** `npm test -w @itsadate/web -- PlacesMap`. Expected: FAIL (the stub renders no markers).
- [ ] **Step 3: Install** the pinned versions (`npm i -w @itsadate/web leaflet@<v> react-leaflet@<v>` and `npm i -D -w @itsadate/web @types/leaflet@<v>`). Then implement.
- [ ] **Step 4: Run** the same command. Expected: PASS. Run `npm run build -w @itsadate/web`, and check that the Leaflet code is in a separate chunk, not the entry chunk. Then the web gates.
- [ ] **Step 5: Commit** `feat(web): leaflet map for nearby places`.

---

### Task 7: Real-API check, design re-critique and docs

Agent: the controller, with `itsadate-api` and `itsadate-web` for fixes.

**Files:**
- Modify: `docs/superpowers/START-HERE.md`, `docs/superpowers/plans/2026-11-20-00-roadmap.md`, and this plan (add a Status section at the top)

- [x] **Step 1: Real-API check.** From the main checkout, run the API and the web against `itsadate_dev`. Then, in a real browser:
  - "Find places near me" on a viewpoint idea and on a cafe idea (allow location)
  - switch to 10 km
  - "Use a different place", then "Athens"
  - deny location, and check that the form shows
  - set `OVERPASS_URL` to an unroutable first server followed by a working one, and check that results still show (the API logs one warn line naming the failed host)
  - set every `OVERPASS_URL` server to an unroutable URL, and check that the error panel shows with a working Try again after you restore it

  Confirm a single search makes one Overpass call (the API log), and that a repeat within the hour makes none. Expected: every step matches the copy above. Record anything that doesn't in the ledger.
- [x] **Step 2: Screenshots** at 1280px and 360px of compact, found, denied, empty and error, with the cached headless shell (see memory "Headless screenshots"). Stub geolocation and the API with Playwright routes for the states you can't reach live. Run the `open-design:design-critic` agent against `idea-detail.html`. Fix anything in scope that it marks "rework" or "polish".
- [x] **Step 3: Run** `npm run ci` and `npx prettier --check .`. Expected: exit 0 for both.
- [x] **Step 4: Update the docs.**
  - Add the plan's Status section: the commits per task, the ledger (`.superpowers/sdd/2026-11-29-phase-6b-places/progress.md`), the new copy awaiting approval, and the new env vars Render needs at cutover.
  - In START-HERE, add the Phase 7 notes: set `OSM_USER_AGENT` with a contact URL in Render; the OSM tile and Nominatim usage policies; `TRUST_PROXY` matters for the places rate limit too.
  - Mark the roadmap's 6b row.
- [x] **Step 5: Commit** `docs: phase 6b status and hand-off`, then open the PR into `modernize`.
