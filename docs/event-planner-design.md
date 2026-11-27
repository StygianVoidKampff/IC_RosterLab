# Event planner design proposal

Status: Event desk implemented, with shared context and inline eligibility on `feature/unified-event-workspace`, 2026-11-27. The prior working baseline is tagged `v2026.11.27`. Pick board remains an alternative design.

## Unified event workspace

General eligibility is restored as the main navigation destination. It provides the full account roster and an optional event-focused seat-by-variant crosswalk (all three variants side by side), independent of event-pick assignment or saved squads. The Squad comparison subview retains the Event desk design. Planned portrait chips open that subview directly; the Eligibility navigation button returns to the general view. Search, status/ownership filters and squad highlighting are read-only and do not alter event decisions. Public champion reference can load even if the event library is unavailable.

The shared panel is collapsible and defaults to the compact view, remembering its open/closed state locally. Collapsed picks show a slot number, champion portrait/name and a Free/Flex/Platinum flag. Slots 1–4 are free picks; slot 5 is the additional XP-unlocked Flex pick. Any number of champions can be marked Platinum Buy; each purchase appears separately after the five free/Flex picks. The expanded panel can show an additional purchase picker. This is planning only; event XP unlock eligibility is not yet verified automatically and no purchase is made. Existing assigned Platinum picks are always included in the summary.

Only the four free picks and the XP Flex pick have unique assignments and swap behavior. Platinum Buy is an unlimited marking, preserving every purchase choice and its notes/pinned squads. Hiding the additional Platinum picker does not clear purchases. Older multi-label Flex decisions remain readable and unchanged until the user selects one pick; ambiguous legacy assignments are shown with a count instead of being silently discarded.

The event picker, spoiler setting, selected event champion/marking and free/Flex/optional Platinum pick selectors live above every main workspace. Changing between Formations, Champions and Events keeps that context and the same plan editor mounted. Changing accounts retains the event/champion being examined while replacing all picks, decisions, snapshots and squad references with the new account's records. Pick-slot selectors use the existing swap/clear rules and preserve notes and pinned versions.

The Squad comparison subview uses the Event desk roster and squad-by-variant matrix. Its variant headings open an inline champion inspector with search, owned-only and status filters, twelve bench groups, feat requirements and pinned-squad highlighting. Accounts without saved squads can still browse general eligibility, mark picks and inspect each variant's eligible champions.

The DPS/zone scale and variant-tier target table remain on Formations. They follow the shared event/champion context; their duplicate event/champion/spoiler/sync controls are hidden. Automatic daily public-event sync and cumulative target highlights remain active.

The inspector receives explicit champion/reference and variant inputs instead of fetching or selecting an event itself. This is the seam for a future adventure context adapter; no general adventure dataset or adventure-completion predictions are introduced here. Account-specific event-plan storage and revision checks are unchanged.

## First implementation

The **Event plan** workspace provides all markings, a four-slot summary, ownership and item levels, a three-variant squad matrix, short notes and links into the existing eligibility workspace. Decisions start Unplanned; the mockup's sample picks are not imported. New Champ remains an editable marking in this first iteration.

Changes autosave after a short pause. Saves are serialized and use revision checks; another tab's edits cannot be overwritten silently. Pending edits have a browser-local recovery draft and an unload warning. Save errors expose Retry and Reload saved plan controls. Reloading asks before discarding a pending draft. Switching account/event flushes pending changes to their original scope.

Plans are stored atomically under ignored `private/event-plans/`, keyed by local account UUID and annual event edition. Preview and published event IDs for the same named event/year resolve to the same plan; different editions remain separate. See `schema/event-plan.schema.json`. The canonical account model and old paused Event Journal are unchanged. No AI or Oracle requests are used.

Per-variant choices pin a formation instance UUID/version and the snapshot used when chosen. Older pinned versions remain visible after a new lineup version is saved. Scores are recalculated from the latest account snapshot, with a Roster rechecked note when appropriate. Required event champions and per-champion blocked/review/feat changes remain visible through cell tooltips and expanded rules.

The full planner currently requires the local server (including Codespaces). A portable standalone dashboard cannot load/save these server-backed plans. Event sync preserves decisions because planning storage is separate from public event references.

## Purpose

Plan champion selections for an entire event by comparing each candidate's three variants against the account's saved squads. Keep the event roster visible so assigning and revising picks takes little navigation. This complements the existing eligibility view; it does not reactivate DM Oracle or the old event journal.

## Proposed layouts

**Event desk (recommended):** one compact event roster on the left, with an inline status selector per champion. Selecting a champion displays its squad comparisons on the right: one row per squad and columns for V1, V2 and V3. Each cell shows the eligible percentage with eligible/unsure/blocked segments. Clicking a cell nominates that squad for that variant. Four compact pick slots stay above the roster.

**Pick board:** the four selected slots lead the page, with the remaining event champions in a compact tray below. Selecting any champion opens the same squad comparison detail beneath the board. This emphasizes reviewing the final picks more than working through all candidates.

Both layouts show all event champions, fast status changes, ownership/item level context, optional short notes, and a single-event progress count. Avoid extra dialogs for ordinary decisions.

## Markings

- Unplanned (default)
- New Champ
- Slot 1, Slot 2, Slot 3, Slot 4
- Flex Slot
- Platinum Buy
- Future
- Parked
- Meh

The preview uses one selector containing these options. Numbered slots are unique within an account/event plan. Moving a champion between occupied numbered slots swaps the picks; assigning an unnumbered champion to an occupied slot returns the old pick to Unplanned. Surface the displaced champion when implementing this interaction.

New-champion/featured status also belongs to the event roster itself. Keep that factual metadata separate from the player's marking, so changing a plan cannot change who the event introduces. An unresolved design choice is whether New Champ should remain an editable marking, become only an automatic badge, or coexist with a numbered pick.

## Eligibility and squad choices

- Use the selected account's current snapshot and saved squad versions.
- Show three variant columns instead of collapsing different restrictions into one score.
- Preserve unsure/blocked segments and existing feat requirement flags.
- An eligibility percentage is not a predicted tier completion or DPS benchmark.
- If the event champion is required but absent, flag that the lineup needs adjustment, even when its other members are 100% eligible. The mockup labels this `+ event champ`.
- Nominating a squad should pin its formation instance/version. Later roster or lineup changes can trigger a recheck without rewriting the player's choice.
- Epic can plan picks without saved squads; show its own ownership and explain that squad comparison awaits saved Epic formations.

## Suggested storage boundary

Introduce an account-scoped EventPlan identified by local UUID, account_id and event_id. Champion decisions hold a stable champion ID, marking, note and optional per-variant formation_instance_id selections. Record updated_at and snapshot_id for the last evaluation. Treat calculated eligibility as derived data rather than permanent conclusions.

Keep synchronized event rosters and account state separate from planning decisions. Refreshing either must not erase decisions. Distinguish event editions, preserve older event plans, and never copy Steam conclusions into Epic. Account-wide inventory/development markings can be a later optional layer; they must not overwrite event-specific choices.

## Mockup behavior and limits

The interactive conversation preview compares the saved Simril roster against the local account snapshots and saved formation versions as of design time. Initial markings are illustrative, not recommendations or saved player decisions. Account switching isolates preview decisions. No app files, actual plans, game state, model requests or deployment are changed by preview interactions.

Before implementation, confirm the preferred layout and New Champ/numbered-slot relationship. A later iteration can add event objectives, tier targets and post-event review without making the initial selection workflow depend on those features.

The shared panel no longer repeats the champion-plus-marking chooser or a Compare squads button. Champion selection and markings are edited in the event roster. The general crosswalk has its own read-only event-variant champion selector for choosing restrictions, without changing plan assignments.


### Shared champion requirements viewer

The formation screen exposes a View champion requirements selector. It and the
Eligibility champion selector share the inspected event champion in both
directions, including after an event-library refresh. Inspection does not assign
or save event picks. A single click on a planned portrait selects that champion while staying on the
current page: Formations opens and updates variant targets, Champions opens its
codex entry, and Eligibility updates its current comparison. A double-click opens
Eligibility squad comparison for that champion. Neither action changes event picks.

General eligibility and squad comparison display the same compact requirements
component near the top: required champion and movement status, alignment, role,
other hard restrictions, and all four zone/DPS targets. Full source rules expand
inline. Unreviewed summaries remain explicitly unverified. Targets use the
formation screen's canonical target scale, including variant-specific tier-one
zone overrides. The existing formation target hover/pin highlighting and the
12-seat eligibility crosswalk remain available.

The shared event heading displays the short event name prominently in both
collapsed and expanded states. The top bar retains the app logo and name.


### Keyboard navigation

On Eligibility, Up/Down cycles the selected event champion in both General
eligibility and Event Picks, wrapping at the ends. On Formations, Left/Right
cycles the squad tabs. Inputs, dropdowns, editable fields, open dialogs, modifier
shortcuts and already-handled keys keep their normal keyboard behavior. Browsing
does not change event decisions.

Event Picks sorts by marking: New Champ, Free picks 1-4, Flex, Platinum,
Future, Parked, Meh, Unplanned. Within a status, source order is retained.
Up/Down follows this displayed order; changing a marking reorders immediately.
