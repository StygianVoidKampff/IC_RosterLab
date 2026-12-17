# Sync archive storage

Raw sync responses are separate from the normalized account snapshots in
`private/project.json`, event journals, and chest redemption history. Archive
retention never removes those records. Old snapshots may still name a raw archive
ID that has expired; their saved gear and account data remain available.

The server creates `private/settings.json` on first launch. With the standard
container mount this is `runtime-data/settings.json` on the host:

```json
{
  "sync_archive": {
    "keep_syncs_per_account": 15,
    "encrypt": false,
    "code_operations_log_max_bytes": 5000000
  }
}
```

An example is checked in at `examples/settings.json`. The actual settings and
account archives stay in the ignored private data directory. Retention must be
an integer from 1 to 1000; encryption must be a boolean. Invalid settings fail
without pruning data. New archive writes read the settings file again; restart
the app to apply format changes and retention to existing archives immediately.

Default archives are ordinary `.tar.gz` files with one `sync.json` member. Extract
with a standard tar utility to inspect the data. Account login IDs/hashes, API
keys, tokens and similar credential fields are excluded; other account data can
still be personal and should remain private. The credential vault and optional
Oracle API key remain encrypted regardless of the archive setting.

Files are organized as:

```text
sync-archive/<local-account-UUID>/roster/<UTC-timestamp>-<sync-UUID>.tar.gz
sync-archive/<local-account-UUID>/code-operations.jsonl
```

Only the newest 15 roster archives **per account** are retained by default, ordered
by capture time. Chest operations use one plain JSON Lines log per account,
capped at 5,000,000 bytes (5 MB) by default. Each line contains a timestamp,
operation, code when applicable, status, rewards, and error when available.
Full server/account responses are omitted. The oldest complete entries are dropped
to stay within the byte cap; UTF-8 entries are never split. Oversized reward/error
details are shortened with an omission marker. The byte limit is configurable
from 1,024 to 50,000,000 bytes. These diagnostic logs cannot displace roster
archives. The separate redemption-history records and UI are never pruned.
Increasing the limit retains more future archives; it does not restore expired
files. No deletion/reset of the normalized account history is performed.

Setting `encrypt` to `true` produces `.tar.gz.enc` roster archives: compression happens
before encryption. Linux containers use the existing portable vault key; Windows
uses its existing local protection. Keep the vault key with encrypted backups.
The operations log remains a readable summary regardless of this setting.

At startup, old `.dpapi` files are decoded and converted to the configured format.
Each new file is reopened and compared with the expected record before replacing
the original. IDs and timestamps are preserved; credential fields are removed.
Older roster files beyond the configured count are then removed. Existing v2
archives also follow encryption-setting changes. Unreadable originals remain in
place, and an account with an incomplete migration is not pruned during that
maintenance run. The server logs conversion/pruning/failure counts without raw
responses. Retained legacy files remain readable on a compatible host.

Legacy chest-operation archives, including the temporary `code-operations/`
tar.gz layout, are summarized into the log and verified before their originals
are removed. Re-running migration does not duplicate entries. Empty legacy
operation directories are removed. Old operation IDs can be looked up while their
entries remain in the bounded log; the full raw response is no longer retained.
Existing settings files acquire the log-size default without changing their
roster limit or encryption setting.

Back up private data before deploying a retention change. This is intentional
pruning of raw diagnostics; expired raw responses are not recoverable through the
app. No raw-archive endpoint is exposed to the browser or Oracle.
