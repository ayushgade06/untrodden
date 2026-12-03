# Devpost submission: Untrodden

**Name:** Untrodden
**Tagline:** Find the path nobody else takes.
**Category:** Best Daily Game. Not a port: built from scratch during the submission period on Devvit Web.

**Links**
- App listing: https://developers.reddit.com/apps/untrodden-game
- Demo subreddit: https://www.reddit.com/r/UntroddenGame
- Demo post: https://www.reddit.com/r/UntroddenGame/comments/1ybzg0q (lake #1; link the latest daily post at submission time)
- Video (< 1 min): (YouTube link)
- Repo: https://github.com/ayushgade06/untrodden (MIT)

---

## Inspiration
Daily puzzles on Reddit are solitary: you solve, you leave, and your result has nothing to do with anyone else. We wanted a daily puzzle where **the community is part of the score**. That turns "what route did you take?" into a real conversation.

## What it does
Every day at 00:00 UTC a new frozen lake appears. You slide a stone. It glides until it hits a rock, the edge or a snowdrift. Rest it on the lantern in **exactly K slides**.

Most lakes have many valid routes, and an exhaustive solver knows exactly how many. You lock in one, and then the **trail map blooms**: every player's route draws itself onto the ice. Thick grooves are the popular roads, faint scratches the rare ones, and yours glows amber.

- **Your score is rarity.** "Walked by 1 of 142" makes you a *Trailblazer*. Trail Points = 100 ÷ footfall.
- **A shared goal.** The community races to uncover every route before midnight. Routes nobody found are revealed as dashed "untrodden" lines when the lake freezes over.
- **Daily rhythm.** Difficulty ramps Monday → Sunday ("First Ice" → "The Long Walk"). There are streaks, a countdown, and a summary comment when each lake closes, naming that day's Trailblazers.
- **Reddit-native.**
  - Spoiler-tagged trail shares in a pinned thread. Copying a shared route makes it more crowded, so it hurts the copier.
  - Opt-in title flair, from Pathfinder up to Lakewalker.
  - Snoovatar leaderboards, weekly and all-time.
  - A Join button.
- **Lake Forge (player-made levels).** Players paint their own lakes. A live solver only lets fair ones through (3–80 routes, no one-slide win), and each becomes its own post with the same rarity loop.
- **Past lakes.** Replay any closed lake unranked and see how many people walked your route.

## How we built it
- **Platform:** Devvit Web 0.15. React 19 and Tailwind 4 on the client, Hono on the server, Redis hashes and sorted sets for storage, plus the scheduler, realtime, triggers and the Reddit API.
- **One shared TypeScript engine** (rules, DFS solver, seeded generator, scoring) runs on both client and server. The server re-validates every route; the client only renders.
- **Generator:** a seeded PRNG plus solver checks. Every daily lake is guaranteed solvable, has a bounded number of routes, has no trivial shortcut, and offers at least two different first moves. Lakes are stored once and never regenerated.
- **Art:** hand-drawn SVG, with no game engine: ice sheen, snow-capped rocks, a lantern glow, and a granite stone whose slide time scales with distance.
- **Feed card:** paints instantly from post data, with no network wait.
- **Tests:** unit tests cover the rules, a brute-force cross-check of the solver, 365 consecutive generated days, scoring and the calendar.

## Challenges
- Making rarity feel good with few players. The discovery meter and "first traveller" copy make even a quiet lake rewarding.
- Generating boards that are fair, varied and non-trivial, all from a deterministic seed.
- Keeping every Reddit action a separate, explicit, honest button, as the Devvit rules require.

## Accomplishments
- A scoring mechanic we haven't seen in a daily puzzle: your result depends on what everyone *else* chose.
- A cohesive, hand-made visual identity instead of default UI.
- The game runs unattended: daily posts, closing and leaderboards are fully automatic.

## What's next
Streak-reminder notifications once eligible, seasonal lakes, a mod-curated "Lake of the Week" from Lake Forge, and new tile types such as cracked ice.

---

## Video plan (< 60 s)
| Time | Shot | Caption |
|---|---|---|
| 0–5 s | Feed card in r/UntroddenGame | "Every day, one frozen lake." |
| 5–20 s | Tap Play, glowing rings, 6 slides onto the lantern | "Slide your stone to the lantern in exactly 6 moves." |
| 20–35 s | Lock in → trail map blooms → "Walked by N of M" + tier stamp | "But the real game: find the route nobody else took." |
| 35–45 s | Discovery meter, then a share in the thread, then flair | "Together, the community uncovers every route." |
| 45–55 s | Lake Forge → publish → new post | "Then build your own lake." |
| 55–60 s | Wordmark | "Untrodden. Find the path nobody else takes." |

## Screenshots checklist
Feed card · play screen mid-route · trail-map bloom · result card · leaderboard · Lake Forge.

## Final checklist
- [x] App installed on r/UntroddenGame (public, < 200 members), today's lake live
- [ ] The midnight job has posted on 2 consecutive days with no manual action
- [x] Public GitHub repo pushed (MIT)
- [ ] Video uploaded (public, < 1 min)
- [ ] Devpost form submitted before **Dec 8, 6:00 pm PT** (target: Dec 8 18:00 IST)
- [ ] App NOT published (upload only)
