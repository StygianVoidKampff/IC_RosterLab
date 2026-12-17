# IC_RosterLab

Version **2026.11.29**

A local Idle Champions dashboard for comparing saved formations, tracking versioned benchmarks, and planning event variants against DPS and zone targets. It keeps account data scoped to each Steam or Epic account.

Account data powered by [Byteglow](https://ic.byteglow.com/). The Event planner uses publisher announcements and credits [Emmotes’ Idle Champions Spoilers](https://emmotes.github.io/ic_spoilers/) for opt-in spoiler references.

For direct roster updates, open **Settings**, select Steam or Epic, save that account's userId/hash once, and click **Sync roster**. The local server reads ownership, gear and Legendary data using the read-only protocol adapted from [Emmotes/ic_servercalls](https://github.com/Emmotes/ic_servercalls) (MIT). It appends a validated account snapshot while preserving formations, benchmarks and the other account. Direct reads are attributed to the game servers, and previous Byteglow data and portrait credits remain intact. No export files, chat handoffs or Oracle tokens are needed.

**Champions** mode provides a searchable reference styled like the lab, using [Emmotes’ Idle Champions Wiki](https://emmotes.github.io/ic_wiki/). Search names with accent and punctuation tolerance, use the arrow keys to select results, and browse overview, abilities, specializations, equipment and feats. Ownership and current item levels are shown only for the selected account. Reference text is cached locally for 24 hours with a saved-copy fallback during outages. It remains separate from roster snapshots and tested conclusions and uses no Oracle tokens.

**Eligibility** opens the general champion workspace: a twelve-seat crosswalk with V1/V2/V3 side by side, optional event focus, name/role/alignment search, status filters and saved-squad highlighting. Turning off event focus shows the full roster without variant restrictions. The **Event Picks** view preserves the Event desk matrix, planning notes and inline details. Owned stat/alignment feats and available slots are checked, with required feat changes flagged. Missing rules and unsupported clauses remain review cases. Position/damage rules and special champion bypasses require manual formation review. See [eligibility coverage](docs/variant-eligibility.md).

Accounts with synced champions but no saved squads show a searchable roster with seat filters and gear cards. Raw roster responses are retained in account-specific compressed backups, with a configurable 15-sync limit and optional encryption. Code-operation diagnostics use bounded summary logs. These files are separate from normalized project data and excluded from Git and exports. Credits are available from the Settings gear dropdown.

The **shared event strip** provides an event/champion picker, automatic slot 0 for the included new champion, quick markings, four free picks, an XP Flex pick and unlimited optional Platinum Buy markings across Formations, Champions and Events. A single numbered portrait row stays visible with New/Free/Flex/Platinum badges. Click to inspect a champion, double-click for the detailed event view, or right-click an editable slot to choose its champion. The labeled flag opens an in-place event selector and the full event roster with status menus on every page. Eligibility opens this panel automatically; manual event sync is in Settings. Unslotted champions are grouped as Candidates, Future, Unplanned/Meh and Parked, with category menus on right-click. Event variant requirements use one shared panel above the target strip and follow related champion selections; General Eligibility retains its search, filters and seat crosswalk. The Events workspace adds planning notes and pinned squad choices for each variant. Decisions autosave locally per account/event edition and survive event sync. Eligibility and required feat changes are rechecked against the current account roster. The formation target table follows the same event selection. See the [event planner design and behavior](docs/event-planner-design.md). Planning and eligibility checks run independently of DM Oracle.

The **header chest** opens code discovery and redemption for the selected account. Find public codes, or paste a monthly batch of email codes and preview the extracted candidates locally. Only selected codes and the month are imported; email text/addresses/links are not sent to the server. Private imports and redemption history are encrypted under ignored local storage, using Windows protection on Windows or the portable vault in the container. Redemption is explicit, serial and account-scoped, with stop/retry controls and interrupted-outcome handling. It adds rewards without opening chests and uses no AI. See [chest code behavior](docs/chest-code-redeemer-investigation.md).

## A note from the creator

Generative AI tools were used throughout this project's development. I used to be a developer a long, long time ago, but I no longer have the time or patience for it and I'm not building this to make money. I still wanted to get my ideas out there.

The design ideas and decisions here are mine, built on the stellar work of the community tools credited below. IC Roster Lab is intended to augment those tools, not replace them. All ideas are welcome, even if you think this is a generative, sloppy abomination. I've enjoyed putting it together and using it.

## Run the deployment container

Run `.\dev.cmd stack-up` to start the container on http://127.0.0.1:4176/.
Use `stack-status`, `stack-logs`, `stack-restart`, or `stack-down` to control it.
The same `dev` wrapper provides `up`, `status`, `logs`, `restart`, `stop`,
`down`, and `container-build` commands. Data stays in `runtime-data/`.
The app starts automatically whenever its container starts. See the
[deployment guide](container/README.md) for migration, backups and rebuilds.

## Run the development demo

Use Python 3.8 or newer and Node.js 24. From the repository root, run the `dev` helper (`dev.cmd` / `dev.ps1` on Windows, or `./dev` in Bash/Codespaces):

```powershell
.\dev local-up
```

Pass `-Install` (or `--install` in Bash) to force `npm --prefix dashboard install`, or `-NoBuild` (`--no-build`) to skip rebuilding the UI. Other subcommands: `.\dev build` and `.\dev test`.

Equivalent manual PowerShell commands:

```powershell
New-Item -ItemType Directory -Force private | Out-Null
if (-not (Test-Path private/project.json)) { Copy-Item examples/project.json private/project.json }
python scripts/export_dashboard.py
npm --prefix dashboard install
npm --prefix dashboard run build:ui
npm --prefix dashboard run start:local
```

Open [IC Roster Lab](http://127.0.0.1:4176/). Select **Squad 1** on the Steam demo account. Fresh installations contain only Squad 1 and Squad 2, with synthetic demo champions. The first successful real-account sync removes the seeded demo roster/gear and clears sample choices while preserving custom squads and notes. Use the **+** beside the squad tabs to create another squad. **Edit squad** lets you choose any catalog champion, fill empty bench seats and save alternates as a new version. **Notes** saves your own notes for that version. The demo does not require credentials or a paid API. The header refresh button updates events, champion reference data, public chest codes and every connected account. The local server also refreshes these together at startup when due and every 24 hours while running; successful timestamps survive restarts and failed sources retry after an hour. **Show spoilers** in Settings applies across pages and is saved in browser local storage, enabled by default. Upcoming previews are labeled and hidden when spoilers are off. Event and reference syncing uses public sources, never Oracle tokens. DM Oracle is available with an OpenRouter API key. The new local Event journal in the expanded event flag captures immutable baseline and after-sync item levels plus saved event picks, without AI. A historical account sync can supply the baseline; full-roster comparisons remain account scoped. See [event journal design](docs/event-journal.md). The legacy Oracle journal editor remains separate and paused. See [DM Oracle setup](docs/dm-oracle.md). The chest dialog defaults to **All accounts**, with combined redemption counts, separate Steam/Epic email-import panes, and independent histories and progress. Redemption requires an explicit click.

## Open the dashboard on your local network

Stop the current local server, then save the Windows host's private IPv4 address in `private/local-store/lan-address` and restart it. For example, from the repository root:

```powershell
New-Item -ItemType Directory -Force private/local-store | Out-Null
Set-Content -Encoding ascii private/local-store/lan-address '<your-private-IPv4>'
npm --prefix dashboard run start:local
```

On a device connected to the same network, open the LAN URL printed by the server. Sign in as `roster` with the password in `private/local-store/lan-password` on the host. You can replace the generated password with a long, unique password on one line of printable ASCII. Save the file as UTF-8 and restart the server to apply the change. LAN access uses HTTP, so use it on a trusted private network. The browser tab on the host can still use `http://127.0.0.1:4176/`.

If Windows Firewall blocks the connection, run the following from an administrator PowerShell, substituting the host address as needed:

```powershell
New-NetFirewallRule -DisplayName 'IC RosterLab LAN' -Direction Inbound -Action Allow -Protocol TCP -LocalAddress '<your-private-IPv4>' -LocalPort 4176 -RemoteAddress LocalSubnet -Profile Private
```

## Run in GitHub Codespaces

On the GitHub repository, open **Code → Codespaces → Create codespace on main**. The first setup copies the synthetic demo into the ignored `private/` directory if a project file is absent. Run this from the Codespace terminal after setup finishes:

```bash
npm --prefix dashboard run start:local
```

Open port **4176** from the **Ports** tab and leave its visibility set to **Private**. Restart the command after the Codespace stops for inactivity. Formation versions, benchmarks, and synced event references are saved inside the Codespace workspace. Deleting the Codespace removes those local files. The Codespaces demo has no Connections screen and needs no game credentials or Oracle API key.

## Checks

```powershell
python -m unittest discover -s tests
npm --prefix dashboard test
```

## Account data and release

Keep real account snapshots, formation benchmarks, event records, and credentials under the ignored local files and directories. Byteglow account imports use a local authorized export. See [local development](docs/local-development.md), [the data model](docs/data-model.md), and [dashboard setup](dashboard/README.md).

The repository contains source and a synthetic example by StygianVoidKampff. Licensed under the [MIT License](LICENSE).

Open **Credits & licenses** from the Settings gear dropdown for the creator
disclosure, project license summary, repository link and community attributions.
Game artwork and third-party materials retain their respective ownership and
licenses.

Raw sync archives use `.tar.gz` and retain the latest 15 roster syncs per account.
Configure retention and optional archive encryption in `runtime-data/settings.json`;
credentials always remain encrypted. See [sync archive storage](docs/sync-archives.md).
Chest-operation diagnostics use one 5 MB JSON Lines log per account; the separate
redemption history remains intact. Configure `code_operations_log_max_bytes` in
the same settings file to adjust the cap.
