# Public readiness worklog

Confirmed branch: `feature/public-readiness`, based on `origin/main`.
Carry forward the pending journal polish, baseline indicators and memory limits.
Do not push or merge remote main without explicit permission.

## Feature 1: Public setup and settings (implemented)

- Generative-AI disclosure and author's intent in README and Credits.
- First-run Demo / Set up accounts dialog; demo points to Settings.
- Settings dialog with expanded panels, encrypted saves and optional Oracle.
- Theme name: Trials & Tribulations (and Trolls), retaining its stored `dnd` key.
- Variant planner directly after, outside the event panel.
- Main navigation calls formations Squads.

## Feature 2: Squad workspace (implemented: feature/squad-workspace)

- Synthetic default data uses Squad 1 / Squad 2 rather than personal squad names.
- Add squad button; edit champion choices and alternates in all seats.
- Editable squad notes.
- Merge command bar and overview into a squad overview, keeping versions/actions
  together and removing the redundant champion count.
- Keep existing users' squads, versions, benchmarks and event evidence intact.

## Feature 3: Account archive storage (feature/sync-archive-retention)

- Measure duplicated definitions and chest-operation responses before redesign.
- Compress archives; consider shared content-addressed reference definitions and
  small operation records rather than repeated full payloads.
- Keep credentials encrypted. Offer accessible account data without secrets.
- Raw upstream responses can contain credentials or personal fields, so plain
  exports must remove those fields rather than silently exposing them.
- The user approved migration and a 15-sync roster archive limit per account.
  Default output is standard unencrypted tar.gz; encryption is optional in the
  persistent settings file. Redemption-history records have no retention limit;
  diagnostic operation logs have a separate configurable 5 MB cap per account.
- Legacy records are verified before replacement. Normalized roster snapshots,
  event journals and redemption history remain unchanged. Shared definition
  deduplication is deferred; compression and retention address this feature.

Initial archive validation: all 94 dashboard tests passed, including plaintext/encrypted archive
round-trips, credential-field removal, account isolation, per-account retention,
separate chest operations, migration failure preservation and settings edits.
Python's standard tarfile reader and Linux tar both read the archives. An isolated
Linux container with networking disabled verified migration and credential vault
operation. The live migration converted 292 files, expired 3 old roster archives,
and reported zero failures. Storage fell from 226.8 MiB to 21.9 MiB. All 260 code
operation archives remained; the two accounts retained 15 and 14 roster archives.
Hashes of all 13 checked project/journal/plan/redemption/credential files were
unchanged. The persistent settings file contains the 15-sync, unencrypted default.

Operation-log refinement: the user approved replacing per-operation archives with
one compact JSON Lines log per account, capped at 5,000,000 bytes. Oldest complete
UTF-8 entries expire; the full redemption history and roster backups do not.
All 100 dashboard tests pass. Isolated Linux validation covered legacy encrypted
migration and bounded logs without networking. Live migration converted all 260
operation files into two logs totaling 67,755 bytes, retaining all 260 entries,
with zero failures. Hashes of all 42 checked files, including every roster backup,
were unchanged. The persistent settings file gained the log cap while preserving
the existing roster retention and encryption values.

## GitHub container setup reviewed

`.github/workflows/container.yml` builds pull requests without publishing. Main
pushes, `v*` tags and manual workflow runs can publish images to GHCR using
GITHUB_TOKEN. Tags include branch, version tag, commit SHA and latest on main.
The build uses GitHub Actions cache and the existing multi-stage runtime image.
Personal runtime data is excluded by the Docker context allowlist. Published
images currently target the runner's architecture; multi-platform publishing is
not configured. Local Compose still builds `ic-rosterlab:local`.

Validation: all 82 dashboard tests passed. Headless UI checks covered both onboarding paths, modal settings, theme changes, mocked saves, credits and panel placement. An isolated Linux container with networking disabled verified onboarding persistence and encrypted synthetic credentials. Existing live accounts were checked read-only after deployment.

Squad validation: 88 Node tests and 7 model tests pass. Headless tests used temporary project files for creation, all-seat editing, alternates, version history, notes and account isolation. Isolated Linux API tests verified schema-valid saves and first-real-sync demo cleanup without external network access. Existing account data is not marked as demo and remains untouched.

Squad editor refinement: removed the separate editing grid. Existing champion
articles now hold primary, DPS and alternate controls, including editable empty
seats. The overview uses a compact wrapping row with prominent benchmark values.
Eight focused model tests and a headless temporary-data interaction check passed;
the latter covered all twelve editable seats, alternate add/remove, cross-seat
selection and an immutable version save. No live account writes or Oracle calls
were made by these checks.

Event panel controls: switching events now preserves expansion, and the event
name is a passive label beside the flag toggle. A single action under the flag
advances Start Event to End Event, then disappears after ending. Both actions
require confirmation; End Event also requires explicit acknowledgement that it
is final. The server rejects subsequent endings, preserving legacy comparisons.
The journal uses three compact columns, with iLvl changes before pick changes.
Three journal storage tests passed; mocked headless interactions covered flag
placement, cancelling and confirming both actions, ending acknowledgement, newer
sync requirements, ended state after reopening, event isolation, and the compact
`10 → 254 (+244)` display. All capture writes in validation used temporary storage,
with no Oracle calls.

Journal status cleanup: one indicator beside the flag replaces the duplicated
journal heading check and lifecycle status text. Ended journals use a gold check;
the tooltip retains baseline/final roster timestamps. The compact status endpoint
now returns ended state so the indicator restores even while collapsed. Four
journal tests and mocked browser checks for all three states passed.

Credits navigation: the Settings gear dropdown now offers Settings & connections
and Credits & licenses, replacing the footer trigger. The creator disclosure is
followed by the project's MIT summary and GitHub link. Game/Codename attribution
is consolidated; third-party licenses remain expanded. Mocked browser checks
passed for both menu actions, content order, license visibility and Escape
dismissal. No account writes or external service calls were used in validation.
