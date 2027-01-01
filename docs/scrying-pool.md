# Parties and Telemetry

Open **Parties** in the main navigation. Select a party for the current account, give it a name, assignment and adventure, then use Formation, Telemetry, Compare runs or Event development. Four local party slots are planning aids. They do not identify unlocked parties on the server. No AI, game writes or running AHK process are required.

## Prepare and reuse a setup

1. Choose Q, W or E. Start from a saved squad version, an observed lineup after importing logs, or an empty board. Select a column pattern and review slot order against the actual adventure. Patterns are manual sketches, not verified server layouts.
2. Select a slot, pick an owned champion and review item levels, roles and available specialization choices. Append choices in order or type them. Record familiar assignments. Use Swap to move a champion with its choices. Copy another favorite to avoid rebuilding similar setups.
3. Save a named set of all three favorites. Restore it to another party on the same account. This copies the local party plan, including assignment and layout. It does not move imported observations. Use the checklist while setting up the game. Browser data is local to this origin and profile.
4. Import a snapshot under the party it represents. There is no automatic association between logger sessions and game parties. Confirm the session before interpreting results. Trials assignments do not imply the Briv logger tracks Trials progress.

## Farm analysis

The Telemetry tab hosts the adapted standalone dashboard in a sandboxed frame (dashboard/src/telemetry.html). It includes the pace graph, date windows, failures, breaks, stacking, run ledger, chest and resource markers, gem calculator and event planner. The parent stores dashboard edits by account and party. Standalone browser data does not transfer with telemetry.json. Compare runs uses the snapshot alone, excluding edits in the embedded dashboard. Keep formation comparison and adjusted pace distinct until the two use one shared calculation module.

Select telemetry.json from IC_Telemetry, then use the same picker again for briv_runs.formations.csv and one or more daily .log files from runs. Use files from a single account and logger installation. The import is in memory and scoped to the selected account. Choosing a JSON file replaces the previous snapshot. Choosing logs replaces the previous lineup evidence. Reloading clears the import. Snapshots do not update live.

The comparison groups by the most frequent observed nonempty lineup in compact @2 zone samples and the visible farm settings. It uses the slot order as recorded. A blank formation at reset is weak evidence. A modal lineup is also only an observation. A missing day or unmapped formation is unknown. One run can use multiple formations. Groups may contain different potion states. Do not infer a better miner squad from these numbers alone.

Pace is the sum of measured gems divided by total elapsed hours including recovery. Negative unresolved balances are excluded while failures still count. A confirmed two-run purchase contributes only if both runs are in the same selection. The JSON file lacks dashboard browser-only adjustments, so totals can differ.

The event calculator reads the current account's equipment and keeps manual scenarios in this browser by account, edition and champion. Compare one champion at a time. No wallet sync is assumed. Only include unclaimed future rewards and unopened golds. Never re-add opened chests. The calculator estimates gold chest drops, with a 12% natural chance and a guaranteed epic at the supplied counter, resetting to ten. Set the first-ever counter to four when applicable. The simplified model counts one upgrade per hit until six. Paid packs each add one gold. Their two silvers do not contribute epics. An estimate of gem cost uses average bounty conversion, and is never a guarantee of token yield.

## Next milestone: verify the local drafts against game formations

1. Use existing account-specific saved squad versions for the intended miner roster and alternates. Store an experiment's squad ID and immutable version, never just its display name. Keep existing squad fields and historical evidence intact.
2. Add a separate placement record per account, adventure layout and saved favorite. Capture server save ID where available, ordered slots including blanks, specialization choices, familiar positions, and capture time. Link several records to one miner squad version for travel, stacking and recovery. Do not assume every user assigns the same roles to Q/W/E.
3. Inspect the [Emmotes Create Formations tool](https://emmotes.github.io/ic_servercalls/#createFormationsTab) and [public implementation](https://github.com/Emmotes/ic_servercalls/blob/HEAD/docs/scripts/tab_createFormations.js) as a reference. Verify read-only field mapping with fixtures before considering direct sync. Keep account credentials in the existing local server. Any future game writes require separate user approval, a diff, saved rollback data and an idle-farm check.
4. Match observed hero IDs to roster identities and bench seats. Preserve zone ranges, layout and favorite transitions. Distinguish exact matches, partial lineups and unknowns. Preview assignment to a saved squad before attaching evidence.
5. Compare weighted G/H, failure and retry rates, elapsed recovery, stacks and sample size. Match adventure, potion windows, patch, Briv settings, addon status and gear epochs. Split unknown potion states. Present a candidate substitution and a one-variable test with a baseline, minimum sample, stop rule and rollback. Require observed results before declaring an improvement. Never automatically deploy a suggestion.

## Remaining Telemetry scope

- Versioned browser export with explicit source and account mapping, corrected run pairs, gaps and independent timestamped chest, smithing and potion markers. Optional read-only Docker input. No dependency on AHK.
- Consolidate the embedded and standalone dashboard sources. Validate totals against the same adjusted export.
- Event tier selector per champion with separate claimed, unopened and projected rewards. Include pity, free golds, paid packs, expected new Epic slots, full purple probability, and extra gems. Example: six missing, counter four, 12 unclaimed reward golds and ten packs yield about 3.80 new Epic slots and an 8.3% full Epic chance. Keep pack iLvl projections distinct from free golds and blacksmith levels.
- Audit direct sync for inventory and counters. Budget tokens once across prioritized picks. Include owned regular gold chests, reserve, feat availability, bounty conversions, basic potions, contract sizes, item caps and potion expiry. Compare forecasts against immutable event journal snapshots. Feed scoped calculations to Oracle using mocked tests.

## Contract advisor

Formation includes an account-wide preview of two supported thresholds. [Briv 3J](https://www.reddit.com/r/idlechampions/comments/1av3bx1) uses Golden Epic slot 4 at 1626. [Ellywick](https://wikiwiki.jp/idlechampion/Ellywick) uses slot 2 with The Celestial Suite, no Fate or temporary boosts. [Contract sizes](https://www.reddit.com/r/idlechampions/comments/1auxscr/) determine the estimated cost. Multiply the remaining gap by the number of uncapped slots and divide by 120. Random allocation, newly capped slots and gear drops change the outcome.

Next, compare actual inventory with the target, validate the active specialization, simulate the adventure route, and record a before/after marker. Never assume a jump breakpoint improves pace. Compare matched runs with the same boosts and lineup. Show a stop condition, alternatives and an explanation of missing inputs. Do not spend automatically.
