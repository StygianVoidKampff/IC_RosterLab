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

Verified with Docker Desktop: image builds successfully, an isolated Linux container
serves the dashboard with HTTP 200, and portable credential encryption round-trips.
The smoke test uses synthetic data and no external network access.
