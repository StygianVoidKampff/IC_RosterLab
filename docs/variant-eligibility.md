# Event variant eligibility

Eligibility is the general workspace, with twelve bench rows crossed against V1/V2/V3 columns. Event focus is optional: turning it off shows the selected account's complete roster without applying variant restrictions. Search accepts champion names, roles and alignment; owned/status filters and saved-squad highlighting support comparisons without changing a plan. Unknown upcoming seats remain visible in an additional row when included.

The Squad comparison view retains the Event desk matrix and per-variant inline inspector. Shared event planning controls stay above both views. General eligibility does not depend on successfully loading an event plan and remains available when there are no saved squads. Merely browsing the crosswalk does not write decisions or nominate a squad.

Eligibility mode combines saved public event rules with Emmotes Wiki champion traits. Emmotes' [roster tables](https://github.com/Emmotes/ic_rosters) are linked as an additional roster/patron reference; event restrictions come from the saved event source rather than patron availability tables.

The evaluator checks entry restrictions only. Results are `pass` (passes checked rules), `blocked` (fails a checked rule), or `review` (missing/unsupported information or a possible stat feat). The UI defaults to the selected account's owned champions, grouped into twelve bench seats, with the selected squad highlighted. Choosing another account never copies its roster or test evidence.

Event sync with spoilers enabled fills missing recurring variant sets from public game definitions when spoiler archive pages have expired. It matches champion IDs, event unlock requirements and parent adventure IDs, and accepts only complete three-variant sets with tier-one targets 75/125/175. This credential-free fallback records its game-server provenance, preserves existing saved rules and leaves unpublished or incomplete sets unavailable. Passing candidate explanations appear on hover; blocked and review reasons stay visible.

Supported rules include strictly parsed ability-score thresholds with AND/OR, reviewed alignment and role restrictions, Tanis' species-or-affiliation alternatives, explicit event champion exceptions, and a reserved bench seat when the event champion is required. Unrecognized compound clauses are not partially interpreted. All missing variant records remain review cases. Account data is read-only, and passing a check never creates a benchmark or conclusion.

Alignment/role alternatives include Warduke's Yield! (Evil OR Chaotic OR Gold Find). Gold/Gold Find and Tank/Tanking labels are normalized. Stat parsing accepts full ability names, `of`, shared thresholds such as `INT and WIS of 11 or higher`, and plus notation. Reviewed mixed rules cover Karlach, Paultin, Imoen, Thellora, Kent and Dhadius; these require the expected champion, variant number/name and rule text. Required champions described as joining or beginning in the formation also reserve their bench seat.

Wiki base stats and possible stat-feat maxima remain separate. New direct-sync snapshots retain owned feats, equipped IDs and available slots, with stat bonuses and alignment effects normalized from public game feat definitions. Eligibility checks complete owned loadouts against the full rule, including slot limits, combined thresholds and upper limits. A passing champion who needs a feat or a feat change keeps a visible note naming it, even when already equipped. Owned feasible loadouts count toward squad percentages; no feats are changed in the game. Older snapshots without feat inventory retain review status where ownership is uncertain.

Conditional eligibility bypasses (champion links and special abilities), feat effects other than stat bonuses/alignment, patron overlays, damage-only clauses and formation placement are outside this evaluator. Damage rules are surfaced as a formation-review note, not mistaken for a prohibition on fielding support champions. The source text and limitations are accessible beside each variant.

Reviewed rules are keyed to verified champion/variant name and number combinations. Upcoming Tanis rules have an explicit champion alias. Expand coverage by adding reviewed rule expressions and meaningful positive/negative tests in `dashboard/dist/variant-eligibility.mjs` and `dashboard/variant-eligibility.test.mjs`.


### Shared interpretation

`dashboard/dist/variant-rules.mjs` is the single interpretation layer for event
requirements. It returns the rule expression, required-champion/movement state,
formation notes, unresolved restrictions and a compact summary. Both the main
variant target table and React requirements table consume that summary through
the compatibility view adapter `variant-restrictions.mjs`. Eligibility imports the
same rule result and evaluates it against account champions and owned feats.
The view adapter contains no rule catalog or parser. Legacy reviewed annotations
are retained inside the engine for supported semantic exceptions.

Missing source text remains Unverified. Unsupported entry or formation-wide rules
retain a Needs review explanation with full source rules available. Explicit
Good/Evil-axis alignment and Lark's mixed affiliation/species/alignment/class/stat
alternatives are supported by both summary and eligibility evaluation. Required
champion detection is scoped to the event champion, including curly apostrophes
and the phrase "can not be removed"; unrelated NPCs do not reserve its bench seat.
Damage permissions and occupied formation slots are descriptive formation
conditions, rather than blanket entry bans on support champions.
