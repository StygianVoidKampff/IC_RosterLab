# Squad workspace

The selected account's squads appear alphabetically. Select a banner to show or
hide its lineup. Expand all, Collapse all and Focus change which lineups are open.
A check beside the name identifies the selected event champion in the displayed
lineup, including swaps and any edits in progress. Unused alternates do not count.
Version selectors and swaps are independent for each squad.

Edit squad makes the banner name editable. Save name renames all versions on
the selected account without adding a version. Lineup changes and version notes
use the normal version save. Names must be unique within the account, including
archived squads. Shared templates and historical evidence retain their names.

The banner menu opens editing, notes, benchmarks and Archive squad. Archiving
requires confirmation and marks all saved versions of that account's squad as
archived. The Archived view offers Restore squad. Neither action removes any
versions, notes, benchmarks or templates. Active lineup comparisons skip archived
squads. Each name remains reserved until restored.

Fresh demo accounts use
only Squad 1 and Squad 2. The + control creates an account-specific empty squad
and its reusable template; templates do not import another account's evidence.

Need for Speed is a regular speed squad. Its imported lineup and subsequent
versions are available like other saved squads. The Free remains in the saved workflow data and does not appear as a squad.

Right-click an occupied or empty seat to edit its champion. Edit squad also
opens the existing champion cards directly, including all twelve bench
seats and empty ones. There is no second editor grid. Use Core / Primary DPS to toggle the damage dealer. Add Alt lists available
champions and a Remove alternate group for existing choices. Primary and alternate selectors
show champion names for the selected seat, including known unowned champions. Existing
shared seats remain visibly flagged. Alternates are saved in each choice group;
they are not silently discarded when a primary changes. Positions in an adventure
formation and specializations are still outside this editor.

An empty, untested first version without evidence appears as Draft. Saving the
first lineup fills v1 in place. A stale draft save is rejected after v1 is filled.
Later saves append an untested version, preserving old squads, notes and benchmarks.
Benchmarks stay linked to their original version. User notes are editable per
version with a conflict timestamp, separate from imported recipe notes/evidence.
New versions inherit user notes. The overview combines performance, version and
actions in one compact wrapping row without a redundant champion count or
benchmark-status badge. Record Avg DPS, BUD Spike and Gems/Hour independently. Gems/Hour accepts
non-negative decimal rates and stores them without thousands separators under
`gems_per_hour`. For future telemetry, use gross gems earned over elapsed wall
time across the sample, including resets. Balance changes alone miss purchases.
Retain elapsed time and completed runs alongside the rate, and use zones/hour
to distinguish traversal speed from reward changes.

Fresh examples use reserved synthetic champion IDs and an optional `demo_seed`
manifest. On the first successful real-account sync the normalizer removes those
seeded identities and snapshots, clears their recipe references, and removes the
manifest. Default squad shells remain available. Player-created squads and user
notes are retained. Failed syncs do not alter the saved project. Existing projects
without this marker are unaffected. No live data is edited during tests.
