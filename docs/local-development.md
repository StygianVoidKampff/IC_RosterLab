# Local IC Roster Lab

Development now runs locally. No new Site publication is performed by the local server. The previous owner-private Site remains an older, separate copy.

Run `npm run start:local` in `dashboard`, or `node --use-env-proxy dashboard/scripts/local-server.mjs` from the project root. Open http://127.0.0.1:4176. The server binds only to loopback and checks Host and POST Origin. A same-site HttpOnly random session cookie protects local writes. It ignores client-supplied identity headers and provides its own local identity to the existing account-scoped domain service.

Connections are available at `/settings`. The already approved root `.env.local` supplies the API key; replacing it on the settings page updates that same ignored file. It is never returned in connection status. Game credentials are independently scoped by local account UUID and encrypted with Windows DPAPI under the current OS user, using ignored `private/local-store/game-connections.json`. The current build only stores game credentials; Byteglow sync is not implemented. Secrets never enter journal records, model context, canonical roster files, or public code.

Local journals use an atomic file-backed adapter under ignored `private/local-store/`, keeping the same revision checks as the hosted journal. Hosted journals are separate: export them with the existing journal Export button before moving to the local app. Exports contain event data, not credentials. Keep this development server local; it is not a multi-user deployment or a general network authentication system.

OpenAI requests still leave the computer for inference, and opt-in spoiler requests fetch the named sources. Local storage does not mean offline inference. Simple roster lookups do not use the API.
