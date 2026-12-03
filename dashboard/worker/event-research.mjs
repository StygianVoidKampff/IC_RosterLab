// Public event discovery is separate from account state and saved player choices.
export const EVENT_SOURCE_URLS=['https://emmotes.github.io/ic_spoilers/','https://emmotes.github.io/ic_spoilers/event_roster.html'];
export const eventText=html=>String(html).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,'').replace(/<[^>]+>/g,' ').replace(/&amp;/g,'&').replace(/&#39;|&apos;/g,"'").replace(/&quot;/g,'"').replace(/&nbsp;/g,' ').replace(/\s+/g,' ').trim();
const normalize=name=>name.toLowerCase().replace(/[^a-z0-9]/g,'');
export function eventSection(html,name){
  const target=normalize(name.replace(/\b20\d\d\b/g,''));
  const heads=[...html.matchAll(/<h([12])\b[^>]*>([\s\S]*?)<\/h\1>/gi)];
  const index=heads.findIndex(h=>target.length>2&&normalize(eventText(h[2])).startsWith(target));
  if(index<0)return null;
  return html.slice(heads[index].index,(heads[index+1]?.index??html.length));
}
export function parseEventSources(preview,roster,name,catalog=[]){
  const section=eventSection(roster,name),upcoming=eventSection(preview,name);
  const options=[];
  for(const match of (section??'').matchAll(/<span\b[^>]*class="[^"]*\beventRosterChampion\b[^"]*"[^>]*>([\s\S]*?)(?=<span\b[^>]*class="[^"]*\beventRosterChampion\b|$)/g)){
    const header=eventText(match[1].split(/<span\b/i)[0]),seat=header.match(/\((\d+)\)$/),champion=header.replace(/\s*\(\d+\)$/,'').trim();
    const parts=match[1].split(/<strong>Event Reward Tiers:<\/strong>/i);
    options.push({name:champion,seat:seat?Number(seat[1]):null,buffs:eventText(parts[0]).replace(/^.*?Event Buff Tiers:/,''),historical_rewards:eventText(parts[1]??'Unknown'),origin:'recurring event roster; rewards/buffs are historical snapshots'});
  }
  for(const link of (upcoming??'').matchAll(/<a\b[^>]*href="([a-z0-9_-]+\.html)"[^>]*>([\s\S]*?)<\/a>/gi)){
    const label=link[2].match(/class="indexChampionTableChampion"[^>]*>([\s\S]*?)<\/span>/i);
    if(!label)continue;
    const name=eventText(label[1]),existing=options.find(o=>normalize(o.name)===normalize(name));
    const record=existing??{name,seat:null};record.preview_url=new URL(link[1],EVENT_SOURCE_URLS[0]).href;record.upcoming_change=/Rebalance/.test(eventText(link[2]))?'rebalance':/Rework/.test(eventText(link[2]))?'rework':'new';
    // A recurring roster may use a short name while the preview uses the full name.
    const samePage=options.find(o=>normalize(o.name)===link[1].replace('.html',''));
    if(!existing&&samePage)Object.assign(samePage,record,{name});else if(!existing)options.push(record);
  }
  for(const option of options)option.id=catalog.find(c=>normalize(c.name)===normalize(option.name))?.id??null;
  return {event:name,status:section?'roster_found':'roster_unavailable',coverage:'Full matching source section, not a guarantee of final live eligibility; new/reworked champions may follow different selection rules.',warning:'Spoilers are tentative. Recurring buffs/rewards are historical, not confirmed upcoming rewards. New/rebalanced champions must be checked for changes.',options,sources:EVENT_SOURCE_URLS};
}
