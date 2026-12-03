# PROGRESS

## 2026-12-03 — M1–M10 code complete (offline), platform playtest blocked

**Shipped (code):**
- M1: Devvit React template scaffolded (0.15.4), devvit.json per plan §16.4 (entrypoints default/game/_direct_launch, redis, realtime, reddit asUser, install + post-delete triggers, mod menu, 00:00 UTC cron).
- M2: `src/shared/engine.ts`: slide, legalMoves, applyRoute, isSolution, enumerateSolutions, shortestPath, routeCells, validShape. 16 tests, including a brute-force cross-check of the solver.
- M3: generator (mulberry32 + FNV-1a, weekday table), calendar, scoring, curated overrides, `tools/preview-week.ts`. A test generates 365 days, and every day meets its constraints deterministically.
- M4: server lifecycle (`core/game.ts`): epoch, getOrCreateDaily, idempotent createDailyPost (NX lock + stored postId), sticky share thread (`comment.distinguish(true)`), post sticky/unsticky, closeDay (points, week/all leaderboards, trailblazes, summary comment, 60-day lock expiry), runDaily (closes up to 7 missed days). API: state, lock (hSetNX, 409/410/400/401), share, subscribe, flair (with previous-flair restore), leaderboard (snoovatars cached 24 h), archive, peek, lakes (re-validated, rate-limited, runAs USER with an APP fallback).
- M5–M7: theme tokens, custom SVG icons, hand-drawn SVG board (ice sheen, cracks, snow-capped rocks, drifts, lantern glow, granite stone), slide timing proportional to distance, ice spray, ghost-ring markers + ray tap + swipe + arrow keys, undo/restart, hint chips, lock sheet, logged-out pending-lock resume, trail-map bloom, result card with count-up, tier stamp, discovery meter, streak and countdown, realtime live counters.
- M8–M10: share/flair/join buttons, leaderboard sheet, archive sheet + unranked replay + peek, a 3-card how-to with real mini boards, Lake Forge (paint tools, K stepper, live solver badge, name lists, test walk, publish).

**Checks:** `npm test` 23/23 green · `tsc --build` clean · eslint 0 errors · `vite build` OK.

**Decisions:**
- Used vitest (plan-sanctioned) instead of the template's `node --test`, because extensionless imports don't resolve under node strip-types.
- A daily lake counts as closed when its day number < today, computed live, so locks stop at midnight even if the cron is late. Points finalize when the cron runs closeDay.
- Lazy creation: `/api/state` never creates posts. Only the cron, install and the mod menu do.
- There's no "close day now" mod tool. Closing early would corrupt a live day.

**BLOCKED (needs the user):** `devvit playtest` stops at "Please finish setting up your developer account: https://developers.reddit.com/create-account?cli=true". Nothing can be verified on-platform until that's done.

**VERIFY items still open (§21):** cron timezone, distinguish/sticky, runAs USER pre-approval, setUserFlair permission, realtime channel naming, the PostDelete payload field (`postId` assumed), snoovatar images loading inside the webview.

**Judging-week preview (epoch 2026-12-03, days #7–#14):** generated and reviewed via `tools/preview-week.ts`. All have 6–14 routes and ≥ 2 first moves, so no curation is needed yet. Re-run once the real install date (the epoch) is known.

## 2026-12-03 (later): on-platform

- The app is registered and uploaded as **untrodden-game** (`untrodden` and `off-piste` were taken). Listing: https://developers.reddit.com/apps/untrodden-game. Version v0.0.1, private, not published.
- **VERIFIED on Reddit:** the install trigger posted day #1 (`t3_1ybyn3q`) on r/untrodden_game_dev. The logs show no sticky or distinguish errors, so the pinned thread and post sticky work.
- Playtest ready: https://www.reddit.com/r/untrodden_game_dev/?playtest=untrodden-game (v0.0.1.2).
- Chrome automation is blocked on reddit.com domains. Visual QA used `tools/preview/` instead: the real client, with `@devvit/web/client` stubbed and a mock in-memory /api. It's preview-only and never bundled. Viewed at 390×844, 390×512 and 320×512, plus desktop.
- Fixes from that QA: the stone no longer covers the lantern on the trail map, the streak spacing is fixed, the flair and join buttons stack on narrow screens, the Forge tool row and publish label no longer overflow, and the first-move hint sits below the board.
