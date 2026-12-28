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
| Balance is too forgiving once many towers are placed (see the gameplay pass below) | Little tension for players who understand tower defence |

## Gameplay pass (28 December 2026)

Scripted bots, 8 games per setup, plus one Elf run viewed in the browser. These are not human results.

**Correction:** an earlier version said a player who never upgrades wins 0 of 48. That bot also left coins unspent. With the best placement, building many towers and never upgrading won 31 of 32. With rougher placement it won none, with up to 40 towers.

| Finding | Evidence |
| --- | --- |
| No danger for two thirds of the game | 80 games with rougher placement lost no gate strength before wave 20 |
| Three towers can win alone | Longwatch, Bone Ballista and Furnace Belcher each won 8 of 8 |
| Expensive gear can be a trap | Human: buying the dearest gear as soon as possible won 1 of 8, skipping gear won 8 of 8 |
| Collecting coins by hand barely matters | Same results, a few percent more coins |
| Little to do during a wave | No skills and no way to call the next wave early |
| Losing at wave 30 ends the run | The save is deleted; the end screen does not say why you lost |

Features to add, most valuable first:

1. Active skills with cooldowns (S to M): for example meteor, freeze, emergency gate repair.
2. Call the next wave early for bonus coins (S).
3. Difficulty levels and a harder first 20 waves (S).
4. Rebalance the three dominant towers and gear prices (S).
5. Retry a lost wave once, and show damage per tower on the end screen (S). The retry can later be a rewarded ad.
6. Choose one of two upgrades when a tower ascends (M).
7. Boss abilities, such as stunning towers or summoning creeps (M).
8. Full refund for a tower sold before its first wave (S).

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
