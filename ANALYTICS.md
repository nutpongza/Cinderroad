# Play statistics

The game sends anonymous events to [PostHog](https://posthog.com). It is off until you add a key.

## Turn it on

1. Create a PostHog account and project. Pick the US or EU region.
2. In the project settings, copy the **project API key** (starts with `phc_`), not a personal API key.
3. In the project settings, turn on **Discard client IP data**.
4. Put the key in `src/config.js` (change `POSTHOG_HOST` too for an EU project).
5. Run `npm run build`, then publish `index.html`.

Plays from `file://` or `localhost` are not counted. Add `?analytics=1` to the address to send them anyway,
or `?debug` to print events in the browser console.

## Events

| Event | When | Main properties |
| --- | --- | --- |
| `session_start` | Page opened, or back after 30 minutes away | |
| `session_time` | Page hidden or closed | `seconds` on screen so far |
| `run_start` | A game begins or continues | `run`, `clan`, `resumed` |
| `first_tower` | First tower of a run | `tower` |
| `first_upgrade` | First rank or gear of a run | |
| `wave_end` | A wave is cleared (waves 1 to 29) | `wave`, `lives`, `towers`, `ranks`, `gear`, `seconds` |
| `run_end` | Run won, lost or left from the menu | `result`, `wave`, `towers` |
| `client_error` | A script error (at most 5 per page) | `message`, `where` |

Every event also has `session`, `version`, `site`, `first_seen`, `new_player`, `touch`, `width`, `height` and `language`.

Closing the tab mid-run sends no `run_end`. Use the last `wave_end` of that `run` to see where the player stopped.

## Questions to answer first

| Question | PostHog insight |
| --- | --- |
| Where do new players drop off? | Funnel: `session_start`, `run_start`, `first_tower`, `wave_end` with `wave` = 1, then `wave` = 5 |
| How many reach wave 5? (target 60%) | Same funnel |
| Which wave ends runs? | Trend of `run_end` where `result` = `lost`, broken down by `wave` |
| Is one clan too weak? | `run_end`, broken down by `clan` and `result` |
| Do upgraders last longer? | Retention or funnel split on `first_upgrade` |
| Do players come back? (target 20% next day, 5% after 7) | Retention on `session_start` |
| How long do they play? | Maximum `seconds` of `session_time` per `session` |
| Does mobile do worse? | Any of the above, broken down by `touch` |

## Cost

A full 30-wave run is about 35 events. PostHog advertises 1 million free events a month, which is plenty for
early testing but not for 18,000 daily players. Check current pricing before you promote the game, and cut
`wave_end` to every fifth wave if needed.

## Privacy

- No names, emails or accounts. The player ID is a random string kept in the browser.
- The title screen shows a switch to turn statistics off. Browsers set to Do Not Track or Global Privacy Control send nothing.
- Publish a short privacy notice. Laws such as Thailand's PDPA or the EU's GDPR may require consent before collecting; this has not had a legal review.
- Game portals may block or forbid outside requests. Check each portal's rules.
