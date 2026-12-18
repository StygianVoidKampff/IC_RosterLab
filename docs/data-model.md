# Canonical model v2

Owned champions can have zero to six equipped items. Direct sync records `empty_slots` explicitly alongside sparse `gear`; equipped and empty slots must partition S1–S6 without overlap. Empty slots have no invented item level or Legendary. Older snapshots without `empty_slots` still require six gear records. A new sync rejects the unexpected disappearance of a previously equipped item, while accepting newly unlocked or partially geared champions.

ChampionState optionally contains `feats`: available `slots`, `equipped_ids`, and `owned` feat records with ID, name, six stat bonuses (STR/DEX/CON/INT/WIS/CHA), and nullable alignment override. This inventory belongs to its account snapshot; absence in an older snapshot means unverified, not an empty inventory. Direct sync normalizes these safe fields from `getuserdetails` and `hero_feat_defines`, without retaining raw user records or credentials.

Formation versions are immutable FormationInstance records. A family is identified by `(account_id, name)` and a saved version by its unique instance UUID and integer `version`. Legacy instances are implicitly v1. New saves append the next family version with `parent_instance_id`, `created_at`, a change note, and a copied recipe, initially `untested`. Templates and older recipes stay unchanged. A parent may be an older version in the same family; saving from v1 after v2 creates v3 based on v1. Version numbers never overwrite previous saves.

Tests keep their exact `formation_instance_id`; selecting v2 cannot inherit a v1 benchmark. New conclusions/recommendations should cite version-specific tests rather than treating a family name as evidence. The dashboard defaults to the latest version, offers older versions for review and editing, and labels any unsaved lineup separately. Local saves are validated and atomically persisted in `private/project.json`, rather than browser cache, with an expected-latest-version check to reject stale writes. Account-scoped recipes contain champion choices only; current gear remains in Byteglow-origin snapshots and is resolved separately when viewing a version.

UserProfile → GameAccount[] → AccountSnapshot[] → ChampionState → Gear → Legendary. Resources are snapshot-scoped with separate provenance. Champion catalog identity is reusable; ownership and development never are.

Every FormationInstance, TestRun, Conclusion, Recommendation, Plan and Workflow requires `account_id`. Every reference between these records must resolve within that account. Accounts belong to a profile; repository access verifies profile ownership before returning data. A future database must use composite foreign keys `(account_id, id)` and profile authorization on every query/write, plus equivalent row-level access rules. A UUID alone is not authorization.

Snapshots are immutable. Import appends a new snapshot with a unique ID. Ownership, gear and Legendary timestamps remain separate. Derived averages are calculated from gear. Missing seats, roles, positions, specialization, potions and unknown measurements remain null. Resources reported by the player do not acquire Byteglow provenance.

FormationTemplate is an account-independent recipe: champion choices, optional groups, intended DPS, role overrides and unknown layout. It contains no benchmark, account state, credentials or inference about another roster. FormationInstance pins a copy of the recipe and template ID, account ID and evaluation status. Pools may exceed a playable formation size and do not assert fixed positional layouts. Cloning creates an untested instance without copying tests, conclusions, recommendations, plans or benchmarks. Until a target snapshot exists, eligibility is unknown. Ownership checks alone do not establish development sufficiency or variant legality.

TestRun holds reported measurements and their context, snapshot and instance references. Migrated benchmarks retain exact wording and approximate exponents as strings to avoid precision loss. They are `historical_report`, with unknown date and potion context unless explicitly supplied. Conclusions reference tests and have confidence/status; unsupported migrated conclusions remain low confidence. Recommendations reference conclusions and a snapshot. Plans preserve Core/Flex/Future/Parked priorities and KEEP/REFORGE/LEVEL actions. No theoretical result overrides a tested winner automatically.

DataSource is a registry entry with website and mandatory credit. A SourceAdapter translates authorized safe input into a normalized snapshot; storage and analysis depend only on that normalized contract. Initial source is Byteglow. Snapshot and catalog provenance survive exports. A future UI must display the relevant source credit on account/sync screens and exported reports. Byteglow assets and code are not relicensed by this project.

The local Settings sync also supports direct game-server reads through the MIT-licensed Emmotes `ic_servercalls` protocol. Those snapshots and resources use `source_id: idle_champions_server` and `import_method: emmotes_ic_servercalls_readonly`; older Byteglow snapshots retain their original provenance. Existing catalog identities and verified Byteglow portrait URLs are preserved. New catalog identities discovered from game definitions carry the game-server source. Network responses are normalized into this same account-scoped model before saving, with all unrelated account/contact/credential fields discarded. No remote game-changing calls are exposed.

Migration is deterministic and repeatable, with stable local Steam/Epic UUIDs. It preserves the original canonical file and all `sources/` material. It creates a new private v2 file and does not overwrite an existing one. The Art, The Acquisition, The King, The Bloodline, The Miners, Need for Speed, The Small Farm and The Bufferman remain Steam instances; The Free remains a Steam workflow. King of Shadows remains DPS in The King and support/tank in The Bloodline; Kas remains Bloodline DPS.

Security boundary: only allowlisted fields are imported. Game login identifiers and hashes are never copied. `source_account_ref` is optional, non-secret and must never be a game userId, hash, token or authentication URL. Current migration leaves it null. Secrets live outside exports in an OS credential store partitioned by profile and account. JSON Schema checks shape; domain validation additionally checks IDs, ownership, account references and six-slot gear invariants. No hosted authentication or secret-store integration is claimed by this scaffold.

## Complete local sync archives

Each new direct sync retains all received account fields and the requested game definitions separately from the canonical model, encrypted with Windows DPAPI under `private/sync-archive/<account_id>/<sync_id>.dpapi`. Snapshot provenance optionally links `raw_sync_id`. Unknown fields stay available for later normalization without adding arbitrary records or secrets to the strict project schema. These archives are local, excluded from Git and portable exports, and never included in Oracle context. Existing account credentials continue to use the separate Connections vault. Previous discarded response fields cannot be recovered without a fresh sync.

### Legendary feats and fractional scales

Champion feat inventories optionally include `legendary_ids`, a subset of owned
feat IDs. `equipped_ids` includes all equipped feats, but only non-Legendary feats
consume regular `slots`. Older snapshots without `legendary_ids` keep the existing
regular-slot semantics. Game-server fractional Scales of Tiamat balances are
truncated to whole spendable scales during import; other integer fields remain strict.
