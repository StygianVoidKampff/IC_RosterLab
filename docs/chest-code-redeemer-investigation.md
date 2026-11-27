# Chest code discovery and redemption investigation

Implemented on `feature/chest-code-redeemer`, 2026-11-27. The roster adapter remains read-only; a separate mutation adapter supports explicit code redemption. Development tests used mocked redemption responses; no real codes were redeemed.

## Current implementation

The header chest opens a native dialog for the existing selected account. It glows and displays a badge for pending candidates. Find codes refreshes the public catalog. Ready/History views show source, advertised or confirmed rewards, account result and retry eligibility. Redeem submits only the reviewed selection to a batch captured for that account. Closing the dialog does not cancel or redirect the batch; Stop batch preserves unattempted codes. Successful and already-redeemed codes cannot be selected for another attempt on the same account.

Import email codes accepts a monthly paste of codes or email text, parses candidates in the browser and previews checkboxes before import. The server accepts only selected normalized codes, account ID and batch month; no full email body or contact information is uploaded. Imports and all account histories are protected with Windows DPAPI under `private/chest-codes/accounts/`. The shared public catalog is separate at `private/chest-codes/public-codes.json`. All of these files are excluded from Git. Account private codes are not copied into canonical data.json, exports or Oracle context.

The backend uses HTTPS POST to a validated game server, refreshes outdated instance IDs, archives raw responses in the existing encrypted sync archive and stores a safe archive UUID with the final attempt. Requests are serialized with a two-second spacing. One account cannot run overlapping batches or sync its roster during redemption. Unknown transport/storage outcomes stop the batch and require explicit retry; in-flight records recovered after restart become unknown. Prior cached discovery remains intact if the source fetch/parser fails. The public source is user-refreshed; closed dialogs only refresh the selected account's local badge periodically. No Discord or mailbox integration is enabled.

The first implementation is for the local Windows app. Public candidate discovery can run without account credentials; private imports/redemption require local Windows storage support. A connected account is required to redeem. Chest purchasing/opening is not implemented.

## Findings

- [Emmotes Server Calls](https://github.com/Emmotes/ic_servercalls/blob/main/docs/scripts/serverCalls.js) implements `redeemCombination(combo)` by sending `redeemcoupon` with a `code`, authenticated account identity and current instance ID. Its request layer handles play-server changes and outdated instance IDs. MIT attribution already exists in the app.
- [Xeio's IdleCodeRedeemer](https://github.com/Xeio/IdleCodeRedeemer) is MIT licensed. Inspected commit: `139750966a8a3c5e22650e7aa93f990c41d50f50` (manifest 1.9.3). Its content script reads rendered message text in the official Discord combinations channel, extracts 12/16-character code patterns including allowed symbols and optional hyphens, and sends candidates to the extension worker. It uses the user's existing browser login, not a public Discord feed. It scans loaded messages; it does not establish a complete historical inventory.
- The extension deduplicates pending/redeemed codes, serializes requests with a two-second delay, refreshes an outdated instance ID, and distinguishes redeemed, previously redeemed, expired, invalid and otherwise unavailable codes. Two seconds is an observed extension setting, not a verified official game rate limit. Its separate chest purchasing/opening functionality is outside this proposed feature.
- [Incendar's public code tracker](https://incendar.com/idlechampions_codes.php) returned HTTP 200 through the local Node fetch path. A read-only exploratory parser extracted 47 distinct code-like input values. These include recent and older entries; extraction does not prove they are active, eligible or unclaimed. The page also contains dates and reward descriptions that can be retained as source metadata. No documented public API or redistribution permission was established.
- [Discord's message API](https://docs.discord.com/developers/resources/message#get-channel-messages) requires channel permissions; message content access has separate intent restrictions. A bot must have authorized access to the source server/channel. Merely belonging to the official server as a user does not let us add a bot there. [Discord prohibits automating normal user accounts outside its OAuth2/bot API](https://support.discord.com/hc/en-us/articles/115002192352-Automated-User-Accounts-Self-Bots). Avoid extracting a personal Discord token or treating user authentication as a bot credential.

## Recommended first version

### Header chest and account context

User direction, 2026-11-27: open the feature from a shiny, glowing chest in the top app header. It uses the existing account selector; do not add another account picker inside the chest panel.

- Give the chest an accessible `Chest codes` label and a restrained gold glow. Respect reduced-motion preferences; avoid a continuous distracting pulse.
- A small badge counts unattempted candidate codes for the selected account. A glow means candidates are available, not that the game has verified rewards. Keep an ordinary chest appearance when there are none.
- Open a compact panel/dialog headed `Chest codes · <selected account label>`, with public-code discovery, email-code import and redemption results together. Show `Redeem N codes` as the explicit account-scoped action.
- Switching the account immediately updates the displayed queue/history. Each submitted redemption batch retains the account UUID captured at submission; changing the selector must never redirect an in-flight batch to another account. Keep its original account label on progress/results.
- A discovery error must not wipe the saved queue or make a previous successful scan appear current. Show checked time and retry state compactly.

### Monthly email-code workflow

The user collects email codes and usually redeems them about once a month. Start with **Import email codes** inside the chest panel, accepting multiple codes or pasted email text in one operation. Parse locally without an LLM, show extracted candidates for review, and deduplicate against that account's queue/history. Do not require one-at-a-time entry.

- Treat email codes as private and account-bound by default. Import into the currently selected account and display that destination clearly. Do not place them in the shared public-code inventory, offer them to other accounts automatically, or publish them in exports/source control.
- Store extracted codes and minimal safe provenance (`email import`, import time, optional user-entered month/batch label). Do not retain full email bodies, sender/recipient addresses, subject lines, personal links or tracking parameters. Parser fixtures must be synthetic.
- Use a review step because email text also contains unrelated tokens. Preserve valid code symbols; separate candidates from confirmed codes/rewards. Associate the batch with its import month without assuming the code expires at month's end.
- Show account-specific duplicate/already-redeemed/expired/unavailable results in the same redemption history as public codes. Keep failed or uncertain attempts distinguishable from confirmed success.
- Optional file import for `.eml` or plain text can follow; process contents locally and retain extracted codes only. A future connected-mailbox integration could retrieve a bounded date range after the user chooses the correct mailbox and game account, but is not part of the initial feature and is not authorized to read email now.
- A code-import batch is a convenience grouping, not a separate redemption engine. Public and private codes use the same queue, server-side credential handling and mutation adapter, with visibility/source rules applied per code.

An unresolved choice for later design is how much monthly email automation the user wants: batch paste/file import versus a connected mailbox. Do not block the public-code or batch-import design on that decision.

Use a server-side public-page adapter (Incendar initially), with manual code/text import as a fallback. Build the source boundary so a permitted Discord feed or an optional browser companion can be added later. Fetch a configured source, parse code records, normalize and deduplicate, then show a queue for the selected Steam/Epic account. No LLM is needed for discovery, parsing or redemption.

Suggested flow: **Find codes → review new codes → Redeem new codes → results**. Show the destination account prominently, source/check time, candidate count and resulting rewards/statuses. Start with user-triggered redemption. Optional daily/startup discovery can come later; automatic redemption should be an explicit account setting.

Codes are a shared discovery inventory; redemption attempts are per account. Never mark a code redeemed globally just because Steam claimed it. Expired/invalid classifications should retain the server response and source observation; do not permanently suppress corrected or account-specific codes across all accounts. Preserve symbol characters and validate whole tokens rather than extracting arbitrary substrings. Keep date/reward text as untrusted source claims until the game response confirms rewards.

## Storage and integration

- `CodeSource`: source ID, URL, credit, checked time, adapter version and fetch/cache status.
- `ChestCode`: normalized code, first/last seen, source observations, reported date/expiry and advertised reward. Keep independent observations when multiple sources provide the same code.
- Private email imports additionally carry local account UUID, private visibility, source kind and optional import-batch UUID/label. Public-code lookup must never return another account's private imports.
- `CodeRedemption`: local account UUID, normalized code, attempt ID/time, status, confirmed rewards and safe error category. Pending/in-flight/unknown-outcome attempts are distinct from success. Key terminal success by account+code, not code alone.
- Reuse the selected account's existing encrypted Connections credentials on the local server. Read current server and instance details before redemption; refresh stale instances and validate redirects. Use HTTPS POST bodies so credentials do not enter request URLs, browser state or logs.
- Add a separate mutation adapter with an explicit allowlist for `redeemcoupon`; do not expand the existing read-only roster adapter into a general-purpose game command endpoint.
- Serialize account operations, lock duplicate submissions and back off on failures/rate limits. Persist the queue and results for restart/retry. If a network failure leaves the outcome unknown, reconcile the retry response (including Already redeemed) rather than promising exactly-once network delivery.
- Archive raw game responses through the existing encrypted local archive mechanism with operation provenance. Return only safe normalized outcomes to the browser. Discovery should never receive game credentials.
- Local-only history stays in ignored private storage. Do not commit actual account redemption histories, private codes or credentials. Public source attribution belongs in the common Credits popup, not repeated app citations.

## Implementation scope

The direct redemption protocol is known; the unverified pieces are live success/failure response behavior against the user's accounts and long-term source stability/completeness. A public-source first version needs one discovery adapter, parser fixtures, durable account-scoped queue/history, a dedicated redemption adapter, a compact Codes workspace and tests for isolation/retries/duplicates/errors. We can reuse existing credentials, local API protections, source credit UI and encrypted archives.

Discord-native collection is a separate phase: use an authorized bot/feed when available, or evaluate a narrowly scoped browser companion and applicable Discord rules before implementation. An ordinary app page cannot directly inspect another origin's logged-in Discord DOM; that is why the existing product uses an extension.

Before a public release, retain upstream MIT notices for reused code, credit Xeio and Emmotes, and establish acceptable source fetching/redistribution with any third-party code-list provider. There is no AI/API token cost for this proposed pipeline; normal network hosting/source costs still apply.
