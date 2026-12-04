# Event development journal

The new local journal is separate from the legacy Oracle journal. It needs no AI.
Each game account and annual event edition has one immutable baseline and an
append-only series of after-captures. Preview promotion keeps the same edition.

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
Missing gear has unknown average iLvl, not an invented zero. Individual gear cells
are stored so averages can be recomputed. Changes describe observed development,
not proof that all gains came from event rewards.

See `schema/event-journal.schema.json` and `dashboard/local/event-journal-store.mjs`.
