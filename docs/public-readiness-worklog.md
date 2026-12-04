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

## Feature 3: Account archive storage (next branch, confirm before starting)

- Measure duplicated definitions and chest-operation responses before redesign.
- Compress archives; consider shared content-addressed reference definitions and
  small operation records rather than repeated full payloads.
- Keep credentials encrypted. Offer accessible account data without secrets.
- Raw upstream responses can contain credentials or personal fields, so plain
  exports must remove those fields rather than silently exposing them.
- Read old encrypted archives and provide a verified migration; do not discard
  existing history or change capture counts before a separate review.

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
