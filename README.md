# IC Roster Lab

Version **2026.12.16**

A local dashboard for building Idle Champions squads, tracking their development,
and planning events. Manage Steam and Epic accounts independently, compare
variant eligibility, and keep a record of what works for your roster.

![IC Roster Lab squad dashboard](docs/images/dashboard.png)

*Demo roster and benchmark data shown. Champion portraits are copyrighted game
artwork; see [License and credits](#license-and-credits).*

## What you can do

- Build named squads with alternates, editable notes, version history, and Avg DPS
  / BUD Spike benchmarks.
- Browse champions, equipment, abilities, feats, and your synced roster.
- Plan event picks and compare saved squads against supported variant restrictions.
- Use the DPS/zone target scale to preview event tiers, and capture before/after
  development in an event journal.
- Discover public chest codes and import email codes, with separate account
  selections and redemption histories.

The optional DM Oracle is experimental. It requires an OpenRouter API key;
roster sync, squads, event planning, and code redemption work without AI.

## Quick start

Install Git and Docker with Docker Compose. Docker Desktop provides both Docker
and Compose on Windows and macOS; Linux users can use Docker Engine with the
Compose plugin. Node.js and Python are included in the container.

Run these commands in a terminal on **Windows, Linux, or macOS**:

```sh
git clone https://github.com/StygianVoidKampff/IC_RosterLab.git
cd IC_RosterLab
docker compose up -d --build
```

Open **http://127.0.0.1:4176/**. On first launch, choose **Try demo** or
**Set up my accounts**. For your own roster, open the Settings gear, choose
**Settings & connections**, and save the userId/hash for each account you want to
connect. The first successful sync replaces the synthetic demo roster.

The app uses **TCP port 4176**. The supplied Compose configuration binds to
`127.0.0.1`, so access is local to the host by default. Access from another device
requires a suitable network binding and TCP port 4176 to be reachable.

## Running and updating

Run these from the cloned repository on any supported platform:

```sh
docker compose ps                 # Check status
docker compose logs --tail 100    # Read logs
docker compose stop              # Stop the app; keep data
docker compose up -d              # Start the app again
git pull
docker compose up -d --build      # Rebuild after updating the source
```

For convenience, Windows also has `.\dev.cmd stack-up`; Linux and macOS have
`./dev stack-up`. See the [deployment guide](container/README.md) for the wrapper
commands, moving installations, and container settings.

Prebuilt containers are also available as `latest` from `main`, with no local build
required. See [prebuilt installation and updates](container/README.md#prebuilt-packages).

## Your data and settings

Data stays in the local **`runtime-data/`** directory across container updates.
Each account has its own roster, squads, benchmarks, event records, and
credentials. Back up the whole directory, including `local-store/vault.key`.
Keep real account data and credentials out of Git.

- Connection credentials and private redemption history are encrypted.
- Each successful game sync keeps the latest **5 normalized snapshots** for that
  account plus older snapshots linked by project records. The first trim saves a
  private recovery copy in `project.json.before-retention.json`. Existing event
  journal captures retain their own champion data.
- Raw roster backups default to unencrypted `.tar.gz`, keeping the latest
  **15 syncs per account**. Expiring a raw backup does not remove the normalized
  roster snapshots or event journals.
- Code-operation diagnostics use one **5 MB** log per account. Expiring log
  entries does not delete the separate redemption history.
- `runtime-data/settings.json` controls backup retention, optional backup
  encryption, and the operation-log size limit. See [storage configuration](docs/sync-archives.md).
- Theme and spoiler preferences are saved in the browser through Settings.

The header refresh updates events, champion reference data, public codes, and all
connected accounts. Due sources also refresh automatically once per day.
Redeeming codes always requires an explicit action.

## Guides and development

- [Container deployment and migration](container/README.md)
- [Local development](docs/local-development.md)
- [Event planning and eligibility](docs/event-planner-design.md)
- [Eligibility coverage and limitations](docs/variant-eligibility.md)
- [Event development journal](docs/event-journal.md)
- [Alpha DM Oracle](docs/dm-oracle.md)
- [Release notes](docs/releases/2026.12.16.md)

## A note from the creator

Generative AI tools were used throughout this project's development. I used to be a developer a long, long time ago, but I no longer have the time or patience for it and I'm not building this to make money. I still wanted to get my ideas out there.

The design ideas and decisions here are mine, built on the stellar work of the community tools credited below. IC Roster Lab is intended to augment those tools, not replace them. All ideas are welcome, even if you think this is a generative, sloppy abomination. I've enjoyed putting it together and using it.

## License and credits

IC Roster Lab is licensed under the [MIT License](LICENSE). Game artwork,
trademarks, and third-party materials retain their respective ownership and
licenses.

- **[Byteglow](https://ic.byteglow.com/)** provided the original account-data
  foundation and champion thumbnail references. Account data powered by Byteglow;
  direct syncs retain their game-server provenance.
- **[Emmotes](https://github.com/Emmotes)** supplies the
  [server-call protocol](https://github.com/Emmotes/ic_servercalls),
  [event previews](https://emmotes.github.io/ic_spoilers/),
  [champion wiki](https://emmotes.github.io/ic_wiki/), and
  [roster reference](https://emmotes.github.io/ic_rosters/).
- Public chest codes come from [Incendar](https://incendar.com/idlechampions_codes.php).
  The workflow was informed by [Xeio's Idle Code Redeemer](https://github.com/Xeio/IdleCodeRedeemer).
- [Idle Champions of the Forgotten Realms](https://www.idlechampions.com/) is by
  [Codename Entertainment Inc.](http://www.codenameentertainment.com/).
  Champion portraits and map art are copyright Codename Entertainment Inc.; game
  characters and other materials belong to their respective owners, including
  Wizards of the Coast.

Full acknowledgements and third-party license links are available under
**Settings > Credits & licenses** in the app.

### Champion rankings

The champion page and event portrait popup show [Tyredack's overall tier](https://docs.google.com/document/d/1R_exQd-hmfyY8nD0-DGeQtMZ9MqfowIPQKx_rR8u0jM/edit). Custom is reserved for personal rankings. Tyredack's tier is one creator's assessment.

The local server checks the public Google Docs export daily and on manual refresh. It matches portraits in the first chart against local fingerprints by champion ID and reads the tier from the row. It sends no roster or credentials. Only the resulting ranks and sync metadata are cached. A dash indicates an unmatched champion. Cached indicates the latest check failed. Click the tier to see the source.

New artwork needs a reviewed fingerprint in `dashboard/local/portrait-signatures.json`. The importer expects the current 11-column layout and S through F color bands. Layout changes, duplicate matches or fewer than 95% of known portraits matched trigger fallback to the previous successful import.
