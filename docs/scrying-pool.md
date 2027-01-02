# Parties and Telemetry

Open **Parties** in the main navigation. Select a party for the current account, give it a name, assignment and adventure, then use Formation, Telemetry, Compare runs or Event development. Four local party slots are planning aids. They do not identify unlocked parties on the server. No AI, game writes or running AHK process are required.

## Party snapshots

The local server reads party details from the selected account's latest archived sync. Each party shows its last known adventure or map status. A local plan can exist without a synced party. Reset gems and area describe that moment only. Use imported runs for hourly rates.

In Formation, choose the lineup at sync or a saved formation (a star marks a favorite). Load it into the selected local Q, W or E draft to copy champions and empty slots in server order. Map geometry, specializations and familiar assignments are not imported. Column layouts are manual sketches. This never writes to the game or associates a telemetry file with a party.

## Prepare and reuse a setup

1. Choose Q, W or E. Start from a saved squad version, an observed lineup after importing logs, or an empty board. Select a column pattern and review slot order against the actual adventure. Patterns are manual sketches, not verified server layouts.
2. Select a slot, pick an owned champion and review item levels, roles and available specialization choices. Append choices in order or type them. Record familiar assignments. Use Swap to move a champion with its choices. Copy another favorite to avoid rebuilding similar setups.
3. Save a named set of all three favorites. Restore it to another party on the same account. This copies the local party plan, including assignment and layout. It does not move imported observations. Use the checklist while setting up the game. Browser data is local to this origin and profile.
4. Import a snapshot under the party it represents. There is no automatic association between logger sessions and game parties. Confirm the session before interpreting results. Trials assignments do not imply the Briv logger tracks Trials progress.

## Farm analysis

The Telemetry tab hosts the adapted standalone dashboard in a sandboxed frame (dashboard/src/telemetry.html). It includes the pace graph, date windows, failures, breaks, stacking, run ledger, chest and resource markers, gem calculator and event planner. The parent stores dashboard edits by account and party. Standalone browser data does not transfer with telemetry.json. Compare runs uses the snapshot alone, excluding edits in the embedded dashboard. Keep formation comparison and adjusted pace distinct until the two use one shared calculation module.

### Optional Telemetry

In Settings, turn Telemetry off to hide Telemetry and Compare runs for this server and stop reading the export. The assignment survives. Other tabs pick up the setting within a minute. This does not start or stop the separate collector.

The base Compose file runs independently with manual imports available. The optional override shares only a directory with the independent Telemetry container. No network link or startup order is required. If the collector stops, the last published file remains available.

The embedded dashboard uses a reviewed, data-free copy of contract/telemetry.html. Set IC_TELEMETRY_TEMPLATE to the upstream template path when running the UI build to warn on drift. Never copy dashboard.html or personal exports into the build.

### Connect an export directory

Set IC_TELEMETRY_EXPORT_DIR on the Docker host to the absolute directory containing telemetry.json. Add `-f compose.telemetry.yaml` after your usual Compose file arguments, retaining your existing project name and data directory. The override mounts only the export directory read-only. For direct Node hosting, set IC_ROSTER_TELEMETRY_DIR to that directory instead.

If the collector publishes root-only files (0600), use compose.telemetry-reader.yaml instead of compose.telemetry.yaml. Its isolated, networkless helper reads only the export mount and publishes an atomic copy every 15 seconds when changed. Roster Lab reads the copy through a read-only named volume. The copy persists when the collector stops or the UI is disabled. Keep this volume private and use a separate Compose project for each source. Stop the helper separately to suspend copying.

Choose the account, then **Parties > party number > Telemetry > Connect**. Confirm the assignment. One assignment is stored for this server, shared across browsers. Disconnect before changing the player or logger behind the directory. The export has no verified account or party identity. Reassigning moves access to the complete history. Neither action edits the export.

While viewing the assigned party, the app checks every minute. Check now forces a check. Each new valid snapshot replaces the previous one, including corrected runs. A failed refresh retains the last good snapshot in the open view. The timestamp shows file generation time and does not indicate whether the logger is running. Use IC_Telemetry's Watch.cmd for ongoing publication or RefreshHeadless.cmd for a single update.

### Manual imports

Choose telemetry.json for the current party. Version 1.1 includes ordered lineups. For older files, add briv_runs.formations.csv and daily .log files together. Manual imports stay in this tab until reload. The mounted feed takes priority while connected.

The comparison groups by the most frequent observed nonempty lineup in zone samples and the full configuration fingerprint when available, falling back to visible settings. It uses the slot order as recorded. A blank formation at reset is weak evidence. A modal lineup is also only an observation. A missing day or unmapped formation is unknown. One run can use multiple formations. Groups may contain different potion states. Do not infer a better miner squad from these numbers alone.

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

Open Champions, select a champion and choose Goals. Custom farming and squad item targets are saved by account and champion on the server. Squad names are labels captured at creation. Built-in goals for Briv, Ellywick, Hew Maan and Sentry use synchronized gear, with known item caps preferred for Hew Maan and Sentry. [Briv 3J](https://www.reddit.com/r/idlechampions/comments/1av3bx1) uses Golden Epic slot 4 at 1626. [Ellywick](https://wikiwiki.jp/idlechampion/Ellywick) uses slot 2 with The Celestial Suite, no Fate or temporary boosts. [Contract sizes](https://www.reddit.com/r/idlechampions/comments/1auxscr/) determine the estimated cost. Multiply the remaining gap by the number of uncapped slots and divide by 120. Random allocation, newly capped slots and gear drops change the outcome.

Next, compare actual inventory with the target, validate the active specialization, simulate the adventure route, and record a before/after marker. Never assume a jump breakpoint improves pace. Compare matched runs with the same boosts and lineup. Show a stop condition, alternatives and an explanation of missing inputs. Do not spend automatically.
