# Cinderroad: product review and roadmap

Reviewed 25 December 2026, at the first-draft commit. Based on reading the code, running `npm run balance`, and playing in headless Chromium at desktop and iPhone sizes. Not tested on real phones or with real players.

## Verdict

A good prototype that is not yet a product. It is small (about 240 KB gzipped), looks coherent, has 4 clans, 16 towers, 12 gear items, 30 waves and bosses, and needs no server.

It has no reason to come back tomorrow, no way to measure players, and no way to earn.

## What 500 concurrent users means

Peak concurrent ≈ daily players × minutes per day ÷ 1440 × peak factor.

Assuming 20 minutes per player per day and a peak twice the average, 500 at peak needs about **18,000 daily players**. Both inputs are assumptions; replace them with measured values.

Server load is not the problem: the game is one static file, so a CDN serves it. **Traffic and retention are the problem.** A new site will not reach 18,000 daily players on its own, so the plan relies on web game portals that already have an audience.

## Findings as a player

| Finding | Why it matters |
| --- | --- |
| One map | After one win on each clan there is little left |
| Nothing carries over between runs (only best wave) | No reason to return |
| A full run is about 13 minutes of wave time at 1x, plus build time | A loss late in a run is costly and there is no revive or checkpoint choice |
| Phone, portrait: tower cards hide the description, and touch has no tooltip | New players cannot tell what a tower does before buying |
| Phone, portrait: the tower panel takes about half the screen | Little battlefield is visible while upgrading |
| Phone, landscape: the "Coming next" box and build bar cover most of the map | Close to unplayable; portals get heavy mobile traffic |
| Onboarding is one message and a help dialog | Likely early drop-off |
| Saves only after a cleared wave, in this browser only | Progress is lost on another device; reloading mid-wave retries the wave |
| No music; sound is synthesised effects | Feels like a demo |
| English only, fonts are Latin subsets | Adding Thai needs a Thai font too |
| Balance bot: a player who upgrades wins 34 of 48 games; one who never upgrades wins 0 of 48 | New players must be taught to upgrade early |

## Roadmap

Size: S small, M medium, L large.

### Phase 0: measure (do first)

| Item | Size |
| --- | --- |
| Analytics events: run start, wave reached, loss wave, clan, tower built, upgrade, device, session length | S |
| Host on a CDN (Cloudflare Pages or GitHub Pages) with automatic build and deploy from GitHub | S |
| Error reporting | S |
| Decide the licence. The GitHub repository is public and has no licence file; consider making it private | S |
| Ship third-party notices for three.js and the two fonts; check the name "Cinderroad" for trademark conflicts | S |

### Phase 1: keep the first session

| Item | Size |
| --- | --- |
| Mobile layout: collapsible panels, short tower descriptions, landscape layout | M |
| Guided first three waves: place, upgrade, fit gear | M |
| Show range and damage type before buying, on touch | S |
| Music and better hit feedback | M |

### Phase 2: bring players back

| Item | Size |
| --- | --- |
| Meta progression: stars per map, unlockable towers or perks | M |
| 5 to 8 maps with their own road shapes (the road is already data in `src/data.js`) | M |
| Difficulty levels and endless mode | S |
| Daily challenge: same seed for everyone, one score (the game already accepts a random seed) | M |
| Leaderboard, with server-side plausibility checks because browser scores can be faked | M |
| Achievements and a share-result button | S |

### Phase 3: earn

| Item | Size |
| --- | --- |
| Portal SDK integration (ads, cloud save) | M |
| Rewarded ad: restore 5 gate strength once per run | S |
| Rewarded ad: bonus starting coins | S |
| Ad break between runs only, never during a wave | S |
| Cosmetic tower skins; later, a fifth clan or map pack | M |
| Steam version with more maps, after web retention is proven | L |

Keep paid power out of daily challenge and leaderboard runs.

## Where to publish

Check current terms on the portals' own developer pages; the figures below mostly come from third-party guides.

| Channel | Notes |
| --- | --- |
| itch.io | Easy first test and feedback |
| CrazyGames | No revenue during the initial "Basic Launch"; full launch needs their SDK and only their ads. Revenue share not confirmed |
| Poki | Reported 50/50 on players Poki brings; preferred deal is web exclusivity for years. Decide before signing |
| Steam | US$100 per app, 30% base cut. Needs much more content than today |

## Rough revenue, if the traffic target is met

Illustrative only. 18,000 daily players × 3 ads each × US$3 per thousand views ≈ US$160 a day, or about US$4,900 a month before the portal's share. All three numbers are assumptions.

## Gates

Proposed targets, to be adjusted after the first data:

| Before moving on | Target |
| --- | --- |
| Phase 1 done | 60% of new players reach wave 5 |
| Phase 2 done | 20% return next day, 5% after 7 days |
| Scale up promotion | Average session 15 minutes or more |

## Not recommended now

Real-time multiplayer. It needs game servers, matchmaking and anti-cheat, and 500 concurrent players of a single-player game need none of that.
