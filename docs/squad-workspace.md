# Squad workspace

Squad tabs come from the selected account's saved squads and workflows. Legacy
names and ordering remain intact for existing accounts. Fresh demo accounts use
only Squad 1 and Squad 2. The + control creates an account-specific empty squad
and its reusable template; templates do not import another account's evidence.

Edit squad edits the existing champion cards directly, including all twelve bench
seats and empty ones. There is no second editor grid. Primary selection, DPS
selection and alternate add/remove controls live inside each card. Every selector
offers the canonical champion catalog, including known unowned champions. A
cross-seat selection moves to the champion's actual bench seat, and incompatible
shared seats remain visibly flagged. Alternates are saved in each choice group;
they are not silently discarded when a primary changes. Positions in an adventure
formation and specializations are still outside this editor.

Saves append a new untested version, preserving old squads, notes and benchmarks.
Benchmarks stay linked to their original version. User notes are editable per
version with a conflict timestamp, separate from imported recipe notes/evidence.
New versions inherit user notes. The overview combines performance, version and
actions in one compact wrapping row without a redundant champion count or
benchmark-status badge. DPS and BUD retain their prominent size.

Fresh examples use reserved synthetic champion IDs and an optional `demo_seed`
manifest. On the first successful real-account sync the normalizer removes those
seeded identities and snapshots, clears their recipe references, and removes the
manifest. Default squad shells remain available. Player-created squads and user
notes are retained. Failed syncs do not alter the saved project. Existing projects
without this marker are unaffected. No live data is edited during tests.
