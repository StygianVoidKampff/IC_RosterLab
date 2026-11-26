# IC_RosterLab

Version **2026.11.15**

A local Idle Champions dashboard for comparing saved formations, tracking versioned benchmarks, and planning event variants against DPS and zone targets. It keeps account data scoped to each Steam or Epic account.

Account data powered by [Byteglow](https://ic.byteglow.com/). The Event planner uses publisher announcements and credits [Emmotes’ Idle Champions Spoilers](https://emmotes.github.io/ic_spoilers/) for opt-in spoiler references.

## Run the demo

Use Python 3.8 or newer and Node.js 24. From the repository root, run these PowerShell commands:

```powershell
New-Item -ItemType Directory -Force private | Out-Null
if (-not (Test-Path private/project.json)) { Copy-Item examples/project.json private/project.json }
python scripts/export_dashboard.py
npm --prefix dashboard run start:local
```

Open [IC Roster Lab](http://127.0.0.1:4176/). Select **The Art** on the Steam demo account. The demo does not require credentials or a paid API. Click **Sync events** to fetch public event data. The DM Oracle and Event Journal are paused.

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
