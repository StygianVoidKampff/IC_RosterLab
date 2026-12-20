# Event development journal

The new local journal is separate from the legacy Oracle journal. It needs no AI.
Each game account and annual event edition has one immutable baseline and an
one final end capture. Preview promotion keeps the same edition. Older journals
with multiple after-captures remain readable and count as ended.
Journal status appears only beside the event flag: a warning before starting,
a green check for a saved baseline, and a gold check once ended. Hovering the
indicator shows the status and roster timestamps. The journal heading and action
area do not repeat the indicator or status text.

A capture records its actual capture time, source roster snapshot ID and sync
timestamp, safe source provenance, item levels for the whole account, and the
saved event picks (including the automatically included new champion). It never
stores credentials or raw game responses. A baseline can use an existing account
snapshot so a genuine pre-event sync can be selected. Capturing today's data does
not backdate it to the start of an event. Each after-capture requires a newer sync.

Records live under ignored `private/event-journals/`, which is the persistent
container data mount. Revision checks protect concurrent writers; the original
baseline cannot be overwritten. Future event pick edits do not alter old captures.
The UI defaults to event champions and can compare the full captured account.
The expanded event flag shows one compact action directly under the flag:
Start Event, then End Event once started, then no action once ended. Both actions
open a confirmation dialog before saving. Ending also requires acknowledgement
that it is final and cannot be undone. Start Event
captures the immutable baseline (optionally from a historical saved sync); End
Event saves the final comparison from the latest saved sync. End Event requires a newer
sync than the last capture. These actions never sync automatically. Opening the
journal reveals the detailed comparison and filters. The server rejects further
captures once ended, while retaining all historical data. Changing events preserves
the event panel's expansion; only the flag button toggles it, not its name.
The compact table shows Champion, iLvl change, then pick changes. Item levels
appear as `10 → 254 (+244)`, with a styled arrow and highlighted gains; unchanged
pick labels appear once.
Missing gear has unknown average iLvl, not an invented zero. Individual gear cells
are stored so averages can be recomputed. Changes describe observed development,
not proof that all gains came from event rewards.

See `schema/event-journal.schema.json` and `dashboard/local/event-journal-store.mjs`.

### Item levels in the event selector

Selected champions show compact baseline-to-current average item levels in the top
selector, whether event planning is expanded or collapsed. Values are rounded up,
matching the journal. During the event the current value uses the selected account's
latest saved roster; after End Event it uses the final capture. Missing baseline
or gear values display a dash, never an assumed zero. Hover for the comparison
source. Gains reflect all development between these snapshots, not only rewards.
