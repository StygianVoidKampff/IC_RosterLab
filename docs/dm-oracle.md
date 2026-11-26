# DM Oracle and the event learning loop

Dungeon Master Oracle is an account-scoped adviser. The four shortcuts cover Scales of Tiamat, Blacksmithing contracts, shiny potions and event planning. Responses must distinguish Byteglow facts, player reports, hypotheses and recommendations. Raw credentials and game login identifiers never enter prompts. The server constructs context from validated normalized records; browser requests cannot supply authoritative roster context.

ChatGPT sign-in establishes Site identity. This hosted Site does not request ChatGPT-plan inference scopes or supply a visitor's subscription model list. The current model allowlist is GPT-6 Luna through the Site's API project. Eligible subscription API credits require a separately linked API organization. The initial verification returned `credit_balance_exhausted`; after the owner resolved billing, verification and a real Oracle answer succeeded on October 30. The local `.env.local` is ignored. A hosted `OPENAI_API_KEY` runtime secret must be configured through the native Sites secret mechanism before hosted inference can work. It must never be embedded in source or artifacts. OpenAI separately documents an optional ChatGPT-plan OAuth flow for open-source/locally hosted apps; remotely hosted apps require a separate supported integration (see https://developers.openai.com/siwc/token-sharing-open-source).

Event records are owned by the trusted signed-in Site user and local game account UUID. R2 keys partition by both. Journal saves use conditional ETags and revision numbers to avoid overwriting a concurrent edit. Each revision retains the prior record (up to 50 revisions). The explicit Save event action is required; chat advice never silently saves plans or spends resources. Exports retain account_id. The hosted deployment remains owner-private: the bundled roster is this owner's data, not a public multi-user roster store. Widening the audience requires replacing the bundled fixture with per-user authorized imports first.

Each event record contains: name, stage (planning/active/reviewed), champion selections and reasons, expected benefits/assumptions, target tiers and attempt plan, actual results, lessons from expected versus actual performance, spoiler status, record UUID, account_id, revision and timestamps. Plan → choose → unlock tiers → compare → learn is repeated for each event. Previous reviews enter the Oracle context only for the same game account. The earlier event's detailed results are not present in the supplied project and are not reconstructed or invented.

Spoiler sources are opt-in: [Emmotes preview](https://emmotes.github.io/ic_spoilers/) and [event roster](https://emmotes.github.io/ic_spoilers/event_roster.html). Source fetches are bounded to those exact URLs, timestamped and treated as untrusted reference text. Previews can change; roster buffs/rewards may reflect a prior event. Spoiler-marked event records are excluded from model context when previews are disabled. Byteglow remains the origin of synchronized account facts; these third-party previews are a separate source.

Current snapshot gaps matter: resource observation time, current spending costs, shiny/golden flags, rarity and item effect/cap data are unknown. The Oracle should ask for these before ranking precise costs or a best shiny slot. It must not equate low item level with best numerical return. Shared use and existing tested priorities inform candidate recommendations, followed by controlled tests.

Conversations live in the current browser tab, partitioned by account and team; switching context cancels an outstanding response. The event journal is cloud-backed and survives reloads. Assistant responses use an allowlisted Markdown renderer supporting tables, lists, headings and safe links. Raw HTML remains inert text. API input and output sizes are bounded; no tools can execute spending or mutate roster data.

## Account-wide event selection

Event records optionally include `candidate_ids`, `champion_ids` and `selection_limit`. Existing records remain readable. Candidate membership is user-confirmed from the event, not inferred from catalog search. The builder compares each candidate against the current account's ownership, average item level, Legendary coverage and both default/alternate named-team reuse. The user can select picks within a planning limit and save them with expectations and tier targets. The prior numbered Feast notes can seed the candidate pool without turning the tentative ranking into selected picks. An unrecognized upcoming champion stays in narrative notes until the catalog has a verified identity.

The Oracle's event context retains the whole account's compact roster comparison, the saved candidate/selection IDs, detailed gear for those candidates, current plans and up to six relevant event reviews. It does not optimize solely inside the event pool. A budgeted prompt is not proof of a globally optimal selection; inferred benefits still need tests and results.

## API cost controls

Default concise mode caps generation at 700 tokens with no reasoning; Detailed comparison uses 1,400 tokens with no reasoning. No failed or truncated response is automatically retried. History is at most four messages / 2,000 characters, with 600 characters per message. Request-specific data follows stable instructions and reference data; explicit 30-minute prompt-cache breakpoints stop before the changing question. Cache writes have a higher rate than ordinary input; hits are not guaranteed. Short requests are never padded to reach the caching minimum. A bounded in-memory cache reuses exact equivalent successful requests for up to ten minutes, partitioned by signed-in user and account. It can be lost on a cold start and is not the durable event journal.

Basic questions use short topic-specific instructions, roster summaries and relevant evidence. Slot-level gear is only included for named targets or event candidates; full account roster comparison is reserved for event questions. The prompt includes a deduplicated Legendary-effect dictionary only for relevant scales questions. Team references use compact indices. Spoiler excerpts are fetched only for event questions with spoilers enabled, capped at 2,000 characters per source (6,000 for Detailed) and labeled incomplete. Requests over 60,000 serialized bytes are refused with a request to narrow focus; bytes are not represented as exact token counts. Exact primary-DPS, Legendary-count, average-item-level and historical scales lookups use deterministic roster data with zero API tokens, visibly labeled Roster lookup. Strategic or ambiguous questions do not use this path.

Each answer returns provider-reported input/output, cache-read and cache-write tokens plus an estimated USD cost using dated model rates. It is not an invoice or subscription-credit conversion. Rates on 2026-10-30 per million tokens: ordinary input $0.10, cached input $0.01, 30-minute cache writes $0.125, output $0.50; a 12-hour write is $0.25 if reported. Source: https://developers.openai.com/api/docs/models/gpt-6-luna and https://developers.openai.com/api/docs/guides/prompt-caching.

A live Blacksmithing question measured 19,496 input tokens before optimization, 7,608 after the first pass, then 1,910 after the second pass (90% reduction against the original). The second response used 260 output tokens, with estimated request cost $0.000367425 including reported cache writes. A later one-sentence instruction refinement can slightly change token counts. This is one measured workload, not a guarantee for other questions. Use `dashboard/scripts/measure-oracle.mjs` for repeatable local measurements; it never prints the key.


## Local Oracle presentation and recommendation quality

The Oracle is a wide accordion above the formation panel, with the event journal to the left on desktop. Responses flow with the page instead of a narrow scrolling sidebar. Markdown tables scroll horizontally on small screens.

Event comparisons include The Art, The King and The Bloodline, saved account priorities, explicit candidate ownership/development summaries, and relevant test evidence. Recommendations rank likely marginal account value, distinguish observed results from forecasts, and propose a next test. Missing exact formulas limits numeric forecasts, rather than preventing useful qualitative advice.

Research current sources is optional and carries an additional search fee beyond the displayed model-token estimate. Detailed mode selects it by default; it can be unchecked independently. Each request permits at most one search call. Source links and actual search calls appear with the response. Historical spotlights must be checked against later rebalances.



## Full-event discovery and mechanics research (local revision)

For event questions, Use spoilers now enables full-event discovery and champion-mechanics research even when the separate research toggle is unchecked. Review candidates preserves an existing spoiler opt-in instead of resetting it from the saved event checkbox. Saved candidate IDs remain the player's shortlist; they are not the complete event roster.

The event adapter reads the entire matching section from Emmotes' roster and merges the matching upcoming-preview section. It preserves champions whose names are not yet in the account catalog, provenance, source timestamps, seats, featured/rebalance labels, and historical reward warnings. Failure to discover any options stops before a paid model call. Catalog IDs and account ownership still originate from Byteglow; source-derived seats are reference data, not changes to the canonical imported catalog.

A separate, bounded research request covers every discovered champion's mechanics, development breakpoints, permanent progression and temporary event effects. It receives public event data only, not the player's roster. The account comparison receives these notes plus account facts and saved evidence, without another search. Mechanics notes are cached for up to 24 hours by user/account, event revision, model and source contents. A source change, event edit, UTC-day change or explicit research-again request invalidates reuse. Earlier cached recommendations are invalidated by a cache version change. Public event sections are cached for one hour. Exact costs include both research and comparison stages, with separate stage figures, search calls, cache reads and writes visible in the UI; search fees are additional.

Recommendations must account for all discovered options, distinguish featured/unlocked champions from selectable flex picks, compare marginal development rather than generic tier rankings or low gear alone, and explain close alternatives. Historic tentative event rankings are hypotheses to reassess. User reports such as already-developed speed champions count as evidence; absence of controlled tests does not make established champion mechanics low confidence. Exact account gains remain predictions until tested. No specific replacement ranking is hard-coded.

`dashboard/scripts/evaluate-event-review.mjs` runs a bounded end-to-end review in an isolated in-memory journal and writes safe results to ignored private files. Tests cover complete source extraction, unknown upcoming champions, shortlist expansion, spoiler-triggered research, mechanics reuse, ownership and account separation. Live API checks use the existing authorized local key without exposing it.


## Default: Google/Gemini website, no API calls

The provider dropdown now defaults to Google / Gemini website. Preparing a prompt is entirely local. It includes the selected account's complete catalog/ownership summary, average item levels, Legendary coverage and total levels, named teams, player observations, saved event/draft context and the question. Steam evidence is excluded when Epic is selected. Credentials and account UUIDs are never exported in this prompt. Spoiler references and spoiler-marked event context require opt-in.

Copy prompt & open Google AI Mode copies the full brief and opens Google's website for pasting and follow-up conversation. A separate ordinary search link sends the question only, keeping the complete roster out of search URLs. Open Gemini supports the same prepared prompt. AI Overview/AI Mode answers remain on Google; this app has no direct access to their web session or cross-origin page contents. A manual paste-back control renders returned answers in the current chat. No embedded free Google result scraping or automatic response retrieval is claimed.

The paid API path remains an explicit alternative in the dropdown. A fresh request must carry paid_api_opt_in=true; older clients cannot accidentally start paid research. Default selection is always the website option on page load. No additional paid model tests were run after the user's switch to Google.


## Explicit feature pause

DM Oracle and Event journal are currently paused at the player’s request. Both panels mount collapsed with a short paused notice and no forms, event loads, connection checks, searches, or model calls. The backend also rejects chat and journal endpoints with HTTP 423, including requests from older open tabs. Saved journal records, credentials, conversations already held in other tabs, and formation data are not deleted. Formation versions remain enabled. Resume only on an explicit user request; `dashboard/dist/feature-state.mjs` is the shared gate.
