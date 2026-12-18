# Deployment container

This is the application runtime, separate from `.devcontainer`. It contains Node,
Python (required by the existing data validator), built UI and production dependencies.
It does not include the repository history, editor, development tools or personal data.

From the repository root:

```sh
docker compose up -d --build
```

Open http://127.0.0.1:4176/. Data persists in `runtime-data/` on the host;
replacing the image does not replace that directory. A fresh installation starts
with the synthetic demo. Configure accounts in Settings.

Windows controls from the repository root:

```powershell
.\dev.cmd stack-up
.\dev.cmd stack-status
.\dev.cmd stack-logs
.\dev.cmd stack-restart
.\dev.cmd stack-down
```

The same `dev` wrapper also supports `.\dev.cmd up`, `stop`, `down`, `restart`,
`status`, `logs`, and `container-build`. Use `up -Build` after source changes, or
`up -NoBuild` to require the existing image. CMD launchers work with the default
Windows PowerShell execution policy. Bash supports `./dev stack-up` and the
same stack commands. The old development server is `dev local-up`.

Starting the container always starts the app through its default entrypoint/CMD.
Compose uses `restart: unless-stopped`, so it resumes when Docker starts unless
you explicitly stopped it. Docker Desktop itself must be running; enable its
start-at-sign-in setting if desired. `stop`/`down` preserve the data directory.

To move existing Windows data, first stop the current app and run on its original
Windows host (the destination must not already exist):

```sh
node container/migrate-windows.mjs runtime-data
docker compose up -d --build
```

Migration copies account snapshots, formations, plans, code history, caches and
archives, and re-encrypts protected data for the container. The original `private/`
folder is unchanged. Do not mount the original Windows-protected directory directly
into Linux: its encrypted credentials and histories cannot be decrypted there.

Back up the entire runtime-data directory, including local-store/vault.key.
The key is stored beside the encrypted records; host filesystem access controls
and host disk/backup encryption remain important. Never commit this directory or
copy it into an image. IC_ROSTER_DATA_DIR can select another host data directory.
Do not run the Windows app and container against the same data directory together.
The default port mapping is restricted to the local host. The development container
remains available independently for coding.

Compose caps the application at `400m` memory with no extra container swap.
This is separate from Docker/WSL's own memory overhead. On Windows, a host-local
`.wslconfig` can cap the complete WSL 2 VM, for example `[wsl2]` with `memory=2GB`.
That setting affects all WSL 2 distributions and needs a WSL restart to apply;
it does not belong in the image or persistent account data.

Verified with Docker Desktop: image builds successfully, an isolated Linux container
serves the dashboard with HTTP 200, and portable credential encryption round-trips.
The smoke test uses synthetic data and no external network access.

On a new installation, the first-run dialog offers Demo or account setup. Settings opens in a dialog; choosing Demo leaves a Setup here hint until an account is connected. The choice is saved in the persistent data directory. Existing connected installations skip onboarding. Credentials saved through Settings are encrypted, including the optional Oracle API key. No AI subscription or key is needed for squads, syncing, event planning or the journal.

Raw server archives default to unencrypted `.tar.gz`, retaining 15 roster syncs
per account. Edit `runtime-data/settings.json` to change the limit or enable
archive encryption. Chest history and normalized account snapshots are not
pruned. Chest-operation diagnostics use one 5 MB `code-operations.jsonl` log per
account, with oldest complete entries trimmed as needed. Configure the byte cap
with `code_operations_log_max_bytes` in the same settings file. Existing raw archives migrate and are verified at startup before the
retention limit is applied. See [sync archive storage](../docs/sync-archives.md).

## Prebuilt nightly packages

Nightlies are built directly from `main` every day at **09:23 UTC** (02:23 MST /
03:23 MDT). There is no integration branch. Both the Python and dashboard tests
must pass before the container can be published to GitHub Container Registry.
GitHub schedules can be delayed; the schedule becomes active after the workflow
is merged into the repository's default branch (`main`).

Each successful scheduled build publishes:

- `ghcr.io/stygianvoidkampff/ic_rosterlab:nightly` ? newest successful nightly.
- `ghcr.io/stygianvoidkampff/ic_rosterlab:nightly-YYYYMMDD` ? UTC build date.
- A `sha-` tag and image revision label identifying the source commit.

A rerun on the same UTC day can replace that day's tag. Use the image digest for
an immutable reference. Nightlies are development snapshots, not versioned GitHub
releases. Version releases remain manually selected `v*` tags; the schedule does
not create commits, Git tags or releases. Existing main-push builds still publish
`main` and `latest`; a nightly does not change those tags. Actions' **Run workflow**
option on `main` runs tests and rebuilds its normal main/latest package.

From the repository root, install or update the prebuilt nightly with:

```sh
docker compose -f compose.nightly.yaml pull
docker compose -f compose.nightly.yaml up -d --no-build
```

This uses the same port, memory limit and persistent data directory as the source
Compose setup. Always run it from the same checkout (or use the same Compose
project name and `IC_ROSTER_DATA_DIR`) when updating an existing installation.
The app is not updated automatically on your machine: pulling and recreating the
container is explicit. Back up `runtime-data/` before updating; keep your vault key
with the backup. Image rollback does not reverse persistent data migrations.

For a specific nightly, replace the image tag in `compose.nightly.yaml` with, for
example, `nightly-20261218`. The image currently targets Linux AMD64, including
Docker Desktop on Windows; other architectures are not built by this workflow.
The GHCR package must be public for users to pull it without signing in; its
visibility can be configured in GitHub's package settings after publishing.
