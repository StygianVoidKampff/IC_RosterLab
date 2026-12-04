# Local IC Roster Lab

Chest code endpoints live under `/api/local/chest-codes`. GET reads the selected account's safe queue/history; session/Origin-protected POST routes handle public discovery, code-only private imports, explicit redemption and cancellation. Encrypted histories and queues live in `private/chest-codes/accounts/`; the public catalog is shared separately. Email text is parsed only in the browser. Code operations archive full game responses through `private/sync-archive/` with safe response references in history. The existing roster reader exposes no new mutations. Development/end-to-end tests must mock redeem calls; no real code should be redeemed as a test. No AI endpoints are involved.

Event selection plans use `/api/local/event-plans` and ignored `private/event-plans/`. GET loads an account/event plan; POST requires the normal local session and Origin checks plus the expected revision. Writes validate event champion keys, marking values, unique numbered slots, and formation/snapshot account ownership. Filenames are hashes of account UUID and annual event edition, so preview promotion keeps decisions while different years/accounts remain isolated. Pending browser drafts are scoped the same way. This storage is separate from the paused Event Journal and raw sync archives.

Development now runs locally. No new Site publication is performed by the local server. The previous owner-private Site remains an older, separate copy.

Run `.\dev local-up` from the project root (or `./dev local-up` in Bash/Codespaces) to initialize `private/project.json` if missing, export validated dashboard data, install `dashboard` dependencies if needed, build the UI, and start the local server. You can also run `npm run start:local` in `dashboard`, or `node --use-env-proxy dashboard/scripts/local-server.mjs` from the project root. Open http://127.0.0.1:4176. The server binds only to loopback and checks Host and POST Origin. A same-site HttpOnly random session cookie protects local writes. It ignores client-supplied identity headers and provides its own local identity to the existing account-scoped domain service.

Connections are available at `/settings`. The ignored root `.env.local` stores `OPENROUTER_API_KEY` when saved through Connections. Connection status reports whether a key is configured. See [DM Oracle setup](dm-oracle.md). Game credentials are independently scoped by local account UUID and encrypted with Windows DPAPI under the current OS user, using ignored `private/local-store/game-connections.json`. Settings includes Sync roster for the selected account. It uses the read-only discovery, getuserdetails and filtered getdefinitions protocol adapted from Emmotes/ic_servercalls (MIT). Credentials are sent only in HTTPS POST bodies to validated Idle Champions hosts. New snapshots record the game servers as their source; older Byteglow provenance is preserved. Every successful sync also saves the complete received account response and requested definitions in a Windows DPAPI-encrypted archive under ignored `private/sync-archive/<account_id>/<sync_id>.dpapi`. This retains fields not yet supported by the UI, including future features, without placing raw contact fields, hashes or instance IDs in canonical project files, browser responses or exports. Archives can be decrypted only by the same Windows user on the original machine. A snapshot stores only the safe `provenance.raw_sync_id` reference. Archive writing precedes normalization so a received response remains available if model validation later rejects it. An archive protection/write failure prevents the normalized sync from being saved. The server-only `readArchivedGameSync` helper supports future adapters; no raw browser or Oracle endpoint is exposed. Sync appends a snapshot and preserves formation versions, benchmarks and other-account data. A private project.json.before-sync.json backup is retained. Incomplete or invalid responses leave canonical data unchanged. The Python model validator runs before the atomic save. Direct sync requires the local Windows setup and Python 3.8 or newer. Secrets never enter journal records, model context, canonical roster files, or public code.

Local journals use an atomic file-backed adapter under ignored `private/local-store/`, keeping the same revision checks as the hosted journal. Hosted journals are separate: export them with the existing journal Export button before moving to the local app. Exports contain event data, not credentials. Keep this development server local; it is not a multi-user deployment or a general network authentication system.

Submitting an Oracle question uses OpenRouter for inference. The agent reads synced event data and saved account context through read-only tools.


### Browser display preferences

Settings > Display preferences > Show spoilers controls event previews and
unreleased champion reference/eligibility entries across the app. It defaults to
on and persists under `ic-roster-lab.preferences.spoilers` in local storage for
all accounts in that browser origin. Changes propagate to open tabs through the
storage event; no account sync or server credential storage is involved.


### Combined daily refresh

The local server starts a due refresh at startup and checks again every 15 minutes
while running. All due sources start together: published events (and previews
when enabled), Emmotes champion reference data, public chest codes, and roster,
gear, legendary and feat snapshots for every connected local Windows account.
Steam and Epic retain independent credentials and snapshot histories. Code
redemption remains manual.

`private/local-store/daily-refresh.json` retains per-source attempts and successes
across restarts. Automatic pulls happen once every 24 hours per successful source.
Failed or busy sources retry after one hour without repeating successful sources.
Failures retain saved data. An account redeeming codes defers its roster refresh.
Concurrent refresh requests share the running operation.

The header refresh button forces all sources and connected accounts using
`POST /api/local/daily-refresh` with `{force:true,includeSpoilers:boolean}`.
Automatic browser checks omit `force`; `GET /api/local/daily-refresh` returns
schedule status. Both POST options are optional booleans. Existing Origin and
local-session checks apply. The last requested spoiler preference is remembered
for background event pulls. Open tabs check locally every minute and on becoming
visible, then update their roster, event, reference and code views from cached
data. Per-account sync in Connections and explicit source buttons remain available.
Public discovery preserves private imports, redemption results and running batches.


### Chest codes across accounts

The header chest opens All accounts by default, independent of the main account
selector. Ready and History show account-labelled rows, with optional Steam/Epic
filters. Redeem for all accounts starts separate explicit batches for the selected
eligible codes on connected, idle accounts. Its count sums account-code pairs: one
public code selected on two accounts counts as two redemptions. Account-specific
redeem and Stop buttons remain available, with individual and combined progress.
Failures starting one account do not replay or cancel another account's batch.
Successful/claimed history is excluded; uncertain retries require explicit selection
and confirmation. Per-account redemption accepts up to 1,000 codes per batch.

Import email codes shows separate named account panes, allowing both monthly lists
to be reviewed together and imported with one action. Every request retains its
explicit account UUID; raw email text is never sent or stored. A failed account's
review list is preserved for retry, while successfully imported lists are cleared.
Private imports and histories retain their existing encrypted account-specific
storage. UI tests must intercept every chest mutation path (including nested
`/import`, `/redeem`, and `/cancel` paths) before interacting with these actions.
