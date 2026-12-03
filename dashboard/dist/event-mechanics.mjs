// Durable, source-backed event knowledge; this is independent of a player's plan.
export const EVENT_REFERENCE_SOURCES=Object.freeze([
  {id:'cne-boon-rules',url:'https://www.codenameentertainment.com/?page=idle_champions&post_id=1783',purpose:'Official Boon XP rules and cumulative level thresholds',reviewed_at:'2026-12-03'},
  {id:'emmotes-event-preview',url:'https://emmotes.github.io/ic_spoilers/',purpose:'Upcoming event/champion previews; tentative and not exhaustive'},
  {id:'emmotes-event-roster',url:'https://emmotes.github.io/ic_spoilers/event_roster.html',purpose:'Event roster reference, separate from personal picks and shop offers'},
  {id:'emmotes-champion-wiki',url:'https://emmotes.github.io/ic_wiki/',purpose:'Champion abilities and traits; not event-wide mechanics'},
]);
export const SUPPORTER_FLEX=Object.freeze({
  boon_level:1,total_boon_xp:10,cumulative:true,
  xp_source:'Eligible event pack/offer purchases that award Boon XP',
  buying_platinum_currency_alone_grants_boon_xp:false,
  adventure_or_champion_xp_grants_boon_xp:false,
  single_purchase_required:false,
  source_id:'cne-boon-rules',
  scope:'Standard Boon XP rules. Apply any explicitly sourced current-event override.',
});
export const SUPPORTER_FLEX_TOOLTIP=`Supporter Flex: Boon level ${SUPPORTER_FLEX.boon_level}, reached with ${SUPPORTER_FLEX.total_boon_xp} total Boon XP from eligible event purchases.`;
