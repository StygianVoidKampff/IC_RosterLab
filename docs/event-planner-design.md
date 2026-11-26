# Event planner design proposal

Status: design only, 2026-11-26. Do not implement until the design is agreed.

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
