# IC_RosterLab

Version **2026.11.27**

A local Idle Champions dashboard for comparing saved formations, tracking versioned benchmarks, and planning event variants against DPS and zone targets. It keeps account data scoped to each Steam or Epic account.

Account data powered by [Byteglow](https://ic.byteglow.com/). The Event planner uses publisher announcements and credits [Emmotes’ Idle Champions Spoilers](https://emmotes.github.io/ic_spoilers/) for opt-in spoiler references.

For direct roster updates, open **Settings**, select Steam or Epic, save that account's userId/hash once, and click **Sync roster**. The Windows local server reads ownership, gear and Legendary data using the read-only protocol adapted from [Emmotes/ic_servercalls](https://github.com/Emmotes/ic_servercalls) (MIT). It appends a validated account snapshot while preserving formations, benchmarks and the other account. Direct reads are attributed to the game servers, and previous Byteglow data and portrait credits remain intact. No export files, chat handoffs or Oracle tokens are needed.

**Champions** mode provides a searchable reference styled like the lab, using [Emmotes’ Idle Champions Wiki](https://emmotes.github.io/ic_wiki/). Search names with accent and punctuation tolerance, use the arrow keys to select results, and browse overview, abilities, specializations, equipment and feats. Ownership and current item levels are shown only for the selected account. Reference text is cached locally for 24 hours with a saved-copy fallback during outages. It remains separate from roster snapshots and tested conclusions and uses no Oracle tokens.

**Eligibility** opens the general champion workspace: a twelve-seat crosswalk with V1/V2/V3 side by side, optional event focus, name/role/alignment search, status filters and saved-squad highlighting. Turning off event focus shows the full roster without variant restrictions. The **Squad comparison** view preserves the Event desk matrix, planning notes and inline details. Owned stat/alignment feats and available slots are checked, with required feat changes flagged. Missing rules and unsupported clauses remain review cases. Position/damage rules and special champion bypasses require manual formation review. See [eligibility coverage](docs/variant-eligibility.md).

Accounts with synced champions but no saved squads show a searchable roster with seat filters and gear cards. Complete sync responses are retained in account-specific Windows-encrypted local archives for future features, separate from safe normalized project data and excluded from Git and exports. Credits are collected in the shared footer.

The **shared event strip** provides an event/champion picker, quick markings, four free picks, an XP Flex pick and unlimited optional Platinum Buy markings across Formations, Champions and Events. It collapses to a numbered portrait row with Free/Flex/Platinum badges. The Events workspace adds planning notes and pinned squad choices for each variant. Decisions autosave locally per account/event edition and survive event sync. Eligibility and required feat changes are rechecked against the current account roster. The formation target table follows the same event selection. See the [event planner design and behavior](docs/event-planner-design.md). This feature uses no AI calls and does not reactivate the paused Event Journal or DM Oracle.

The **header chest** opens code discovery and redemption for the selected account. Find public codes, or paste a monthly batch of email codes and preview the extracted candidates locally. Only selected codes and the month are imported; email text/addresses/links are not sent to the server. Private imports and redemption history are Windows-encrypted under ignored local storage. Redemption is explicit, serial and account-scoped, with stop/retry controls and interrupted-outcome handling. It adds rewards without opening chests and uses no AI. See [chest code behavior](docs/chest-code-redeemer-investigation.md).

## Run the demo

Use Python 3.8 or newer and Node.js 24. From the repository root, run these PowerShell commands:

```powershell
New-Item -ItemType Directory -Force private | Out-Null
if (-not (Test-Path private/project.json)) { Copy-Item examples/project.json private/project.json }
python scripts/export_dashboard.py
npm --prefix dashboard install
npm --prefix dashboard run build:ui
npm --prefix dashboard run start:local
```

Open [IC Roster Lab](http://127.0.0.1:4176/). Select **The Art** on the Steam demo account. The demo does not require credentials or a paid API. Events automatically check for updates at startup and daily while the local dashboard remains open, including after returning from sleep. Successful sync timestamps persist across reloads and tabs; failed automatic attempts retry after an hour while preserving saved events. **Sync events** forces an immediate refresh. **Show spoilers** is checked by default to fetch tentative upcoming events and their available variant details from Emmotes; published announcements come from Steam. Upcoming previews are labeled and hidden when spoilers are off. Event syncing uses public pages, never Oracle tokens. The DM Oracle and Event Journal are paused.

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

The repository contains source and a synthetic example. A project license has yet to be selected.
