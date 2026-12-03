# IC Roster Lab dashboard

The formation workspace uses React, with source in `src/formation-workspace.jsx`. Run `npm install` and `npm run build:ui` from this directory after editing it. The surrounding account shell and event planner use native JavaScript and share the same account-scoped domain selectors. `npm run build` also rebuilds the workspace. The generated ESM and standalone browser bundles contain no account data or secrets. Run `python scripts/export_dashboard.py` from the parent project to export account data, then `npm run start:local` here. No credential or live Byteglow access is required for the demo.

For a portable local copy, run `python scripts/build_dashboard_standalone.py` and open `private/dashboard.html` in a browser. It embeds the validated non-secret account view and requires no server. Portraits still load from the verified Byteglow URLs. Run selector tests with `node --test dashboard/domain.test.mjs`.

`dist/data.json` is an ignored local build artifact, generated from the private normalized project. It is included only in the owner-private deployment archive. Public source contains the view logic and styles, not the personal account fixture. Deployments use the Site identity in `.openai/hosting.json`.

`domain.mjs` provides account-scoped selectors and the replaceable portrait resolver. Exact verified catalog URLs are used, without synthesizing champion image paths. Remote image failures fall back to initials. Byteglow attribution remains visible; asset hosting policy can be changed in one resolver before public release.

The current formations are historical choice pools, not known positional layouts. The latest saved formation version is displayed by default. Use Saved version to review an older lineup, then Edit lineup and save as vN to append a new version. Alternate swaps remain temporary previews until saved. Local saves persist in private/project.json, with a unique instance ID per version; prior benchmarks stay attached to the original version. Pool metrics update on swap, while the original benchmark is labeled historical and the changed pool is labeled unbenchmarked. No tests or conclusions are inferred. The Free is rendered as its original workflow rather than an invented formation. Epic never uses Steam state.

DM Oracle uses OpenRouter through the server and read-only tools for current roster, squads and synced event data. See [DM Oracle setup](../docs/dm-oracle.md). The owner-private Worker bundles its dependencies and embeds allowlisted assets and the normalized snapshot. Set `OPENROUTER_API_KEY` as a runtime secret and `LLM_MODEL` as an optional binding. The Worker uses the trusted Sites identity header, same-origin writes, and the `BUCKET` binding for event data.

Seat values come from the rendered Byteglow catalog when imported; missing values remain unknown. Formation roles use explicit DPS/role overrides, otherwise Core for default recipe choices and Flex for selected alternates. General champion roles are not invented. Theme control cycles System, Light and Dark. Tabs support left/right arrows, Home and End.

The legacy Event Journal editor remains paused. DM Oracle is available when OpenRouter is configured.

To import a safe cached-page extraction after syncing in Byteglow, use `scripts/import_byteglow_cached.py --account-id <local UUID>` from the workspace root, then regenerate exports. This app does not automatically share Byteglow browser storage; cached roster/Legendary page data must be imported. Imports append snapshots and preserve formation versions and tests.
