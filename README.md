# Untrodden

**Find the path nobody else takes.**

Untrodden is a daily ice-sliding puzzle built on Reddit's Devvit Web. Every day at 00:00 UTC a new frozen lake is posted to the subreddit. Slide your stone onto the lantern in **exactly K slides**. Most lakes have many valid routes, and your score depends on **how few other players picked the same one**. Meanwhile the whole community works together to uncover every route before the lake freezes over at midnight.

It's an original game, built from scratch during the hackathon period. It is not a port.

## How to play

1. **Stones glide.** Tap a glowing ring, swipe, or press an arrow key. The stone slides until it hits a rock or the edge, or until it stops in a snowdrift. Passing over the lantern doesn't count; you have to come to rest on it.
2. **Exactly K slides.** Rest on the lantern after exactly the number of slides shown. You can never stop twice on the same spot (the start counts). Undo and Restart are always available.
3. **Lock in one trail.** When you reach the lantern, lock your route in. You get one per day.
4. **The trail map blooms.** Everyone's routes draw onto the ice. Thick grooves are the popular roads, faint scratches are the rare ones, and yours glows amber.

## Scoring

| Term | Meaning |
|---|---|
| Footfall | How many locked players share your route, including you |
| Tier | **Trailblazer** (you alone) · **Wayfinder** (≤ 5% of travellers) · **Scout** (≤ 25%) · **Wanderer** |
| Trail Points | `round(100 / footfall)`, finalized when the lake closes at 00:00 UTC. A unique route = 100, a route shared by 2 = 50 |
| Discovery | Routes the community has found, out of the total the solver counts. Routes nobody found are revealed as dashed "untrodden" lines at close |
| Streak | Consecutive days with a locked trail |
| Title | Lifetime title from trailblazes: Wanderer → Pathfinder (1) → Trailblazer (5) → Cartographer (15) → Lakewalker (40) |

Copying a route someone posted in the thread makes that route *more* crowded, so the copier scores less. Sharing balances itself.

## Daily content

- A scheduler job runs at `0 0 * * *` (UTC). It closes yesterday's lake (points, leaderboards, a summary comment) and posts today's, with a pinned share thread.
- Difficulty follows the weekday, NYT-style: **Mon** First Ice (6×7, 4 slides) → **Tue** Thin Ice → **Wed** Midweek Drift → **Thu** Snowbound → **Fri** Whiteout → **Sat** Deep Winter → **Sun** The Long Walk (7×9, 8 slides).
- Puzzles are generated from a seeded PRNG, and every one is checked by an exhaustive solver. Each puzzle is guaranteed solvable, has a bounded number of routes, has no trivial shortcut, and offers at least 2 different first moves. Once generated, a puzzle is stored and never regenerated.

## Community features

- **Share my trail:** posts a spoiler-tagged comment (`>!➡️⬇️…!<`) as a reply under the pinned thread.
- **Wear my title:** opt-in user flair with your lifetime title and streak. Turning it off restores your previous flair.
- **Join the subreddit:** its own button, shown only after you play.
- **Leaderboard:** Trail Points this week and all time, with snoovatars.
- **Past lakes:** replay any closed lake unranked, then see how many people walked your route.
- **Lake Forge:** paint your own lake (rock, snow, ice, stone, lantern), choose 3–8 slides, and name it from two word lists. A live solver badge shows the route count, and only fair lakes (3–80 routes, no one-slide win) can be published. Each lake becomes its own post with the same rarity loop.

Every Reddit action is its own clearly labelled button. None is ever required to play.

## For moderators

- The app posts lake #1 on install, then posts a new lake automatically every day.
- Subreddit menu → **"Untrodden: post today's lake"** creates today's post if the cron missed it. It's safe to repeat.
- Deleting a community-lake post deletes that lake's data.

## Data & privacy

The app stores the following per subreddit, in Devvit Redis: your Reddit user id and username, your locked route per lake, and streak, points and flair preferences. Per-lake lock data expires 60 days after a lake closes. There are no external network calls or trackers, and no free text is entered anywhere in the app (lake names come from fixed word lists).

**Known platform limitation:** until Reddit approves the app version, comments and lake posts made "as the user" may appear from the app account. That's why share comments include `u/username`.

## Tech

- **Devvit Web 0.15** with a React 19 + Vite + Tailwind 4 client. The board is hand-drawn SVG with CSS/WAAPI motion; there's no game engine.
- **Hono** server on Devvit's serverless runtime, using Redis (hashes and sorted sets), the scheduler, realtime, triggers and the Reddit API.
- **Shared engine** (`src/shared`): rules, DFS solver, seeded generator, calendar and scoring. The client and server run the same code, and the server re-validates every route.

```
src/shared   engine.ts generator.ts calendar.ts scoring.ts api.ts (+ vitest tests)
src/server   core/game.ts (lifecycle, locks, close-day) routes/api.ts routes/internal.ts
src/client   splash.tsx (inline feed card) game.tsx (expanded app) components/*
tools        preview-week.ts (curate upcoming lakes)
```

Inline view (`splash.html`) paints the board from `postData` with no network wait. Expanded view (`game.html`) is also registered as `_direct_launch`.

## Develop

```bash
npm install
npm test               # vitest: engine rules, solver cross-check, 365-day generator, scoring, calendar
npm run test:types     # tsc
npm run lint
npm run dev            # devvit playtest on r/untrodden_game_dev
npx tsx tools/preview-week.ts 2026-12-03 7 8   # preview lakes #7–#14 for a given epoch
npx devvit upload      # upload a private version (never publish for the hackathon)
```

No environment variables are needed. Devvit supplies Redis, Reddit API access and the scheduler.

## Credits

The fonts are Fraunces and Atkinson Hyperlegible, both under the SIL Open Font License, via Fontsource. All art and icons are original SVG. Code is under the MIT License.
