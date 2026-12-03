# DM Oracle

DM Oracle answers questions about Idle Champions squads, upgrades and events. Select the floating **DM Oracle** eye at the bottom right to open the docked chat. Use **Minimize** to keep a compact bar while you work. Press Enter to send or Shift+Enter for a line break. The local server shares one conversation across tabs and workspace selections. It keeps up to 60 completed exchanges in memory until restart, and uses the six most recent messages for follow-ups. Each request uses the current dashboard selection.

## Configure OpenRouter

In the Windows dashboard, open **Settings → Connections → DM Oracle · OpenRouter connection** and save an OpenRouter API key. You can also set the key in the shell that launches the server or add it to the ignored root `.env.local` file.

```dotenv
OPENROUTER_API_KEY=your-openrouter-key
LLM_MODEL=openrouter/free
```

`LLM_MODEL` is optional. The default is `openrouter/free`. A different OpenRouter model must support streaming chat completions and can have its own pricing. Shell environment values take precedence over `.env.local`. The local server reads that file per request. Reopen the Oracle panel after saving a key, or reload the dashboard if it was already connected. Shell changes require restarting the server with the new environment.

For the owner-private hosted Worker, set `OPENROUTER_API_KEY` as a runtime secret and optionally set `LLM_MODEL` as a runtime binding. Event data comes from the event library and champion reference in the `BUCKET` binding when available. The standalone HTML export is offline.

## Planning the selected event

Ask **Plan the current event** or use the shortcut in the chat. Oracle receives the selected event's candidates, cached champion stats and abilities, account ownership and gear, and the Event Picks markings. It reviews the assigned picks, suggests swaps to test in saved squads, and compares known strict eligibility coverage. With no picks assigned, it suggests who to choose and explains the tradeoffs. **Legendary Development** and **Blacksmithing** prepare investment questions with owned gear and saved squad context. The latest local draft markings can be used before autosave finishes.

The question, recent chat, selected squad and account summary are sent in one streaming request. Replies appear as OpenRouter generates them. The app asks for concise answers and prefers low-latency routing, though timing still varies by model and upstream provider. Refresh the dashboard's data sources for up-to-date roster and champion reference facts. The legacy journal editor remains paused.


## Event knowledge and planner semantics

Reviewed mechanics in `dashboard/dist/event-mechanics.mjs` are supplied on every
request, even in a new chat or without an event library. The supporter Flex slot
requires Boon level 1: 10 cumulative Boon XP from eligible event purchases under
the standard Boon XP rules. Buying or holding Platinum currency alone does not
award Boon XP; existing Platinum can fund an eligible purchase. Multiple eligible
purchases can reach the threshold. Explicit current-event overrides take priority.
The fact record includes its official source and review date; Flex planner labels
and tooltips use this same record.

`event.candidates` contains the cached event roster and champion facts.
`event.planner_choices` contains user-authored markings, assignments, notes and
selection state. These choices are not official shop categories, exclusivity,
purchases, slot unlocks or proof that a champion requires payment. Bench seats
are not event-selection slots. Legacy marking/event_slot/selected fields in older
chat turns have the same planner-only meaning.

The Oracle gets current-event augments extracted from the published announcement,
including source and cache timestamps. Champion abilities and stat arrays remain
individual champion facts and must not be promoted into event-wide mechanics.
The supplied reference registry includes Codename's Boon rules, Emmotes' spoiler
preview and event roster, and the champion wiki. Preview material is tentative.
These are cached/reviewed references: a URL does not grant the model live browsing.
No extra model calls or live research calls are added per question.

Shop offers, prices, Platinum balance, Boon progress and actual paid-slot unlock
state remain explicitly unknown until a verified source supplies them. A spending
answer should compare the best no-purchase plan with the extra Flex pick and pack
benefits, then give a grounded conditional recommendation. It must not infer a
mandatory or worthwhile purchase from a personal Platinum marking. The latest
structured facts override erroneous earlier assistant explanations.

These rules apply to every event, including future events and new conversations.
Platinum purchases are real-money decisions: compare actual cash cost, regional
and platform pricing when known, the opportunity cost of an existing balance,
alternative uses, and the best no-purchase plan. A useful champion upgrade or a
Platinum Buy marking alone is never sufficient evidence that spending is worth it.
