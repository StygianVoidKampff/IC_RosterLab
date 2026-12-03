// The legacy event journal editor remains paused.
export const FEATURE_STATE=Object.freeze({oraclePaused:false,eventJournalPaused:true});

export const SPOILERS_PREFERENCE_KEY='ic-roster-lab.preferences.spoilers';
export function getSpoilersPreference(){
  try{return localStorage.getItem(SPOILERS_PREFERENCE_KEY)!=='false';}catch{return true;}
}
export function setSpoilersPreference(enabled){
  localStorage.setItem(SPOILERS_PREFERENCE_KEY,String(Boolean(enabled)));
  window.dispatchEvent(new CustomEvent('roster:preferences-changed'));
}
export function subscribeSpoilersPreference(listener){
  const changed=()=>listener(getSpoilersPreference());
  const stored=event=>{if(event.key===SPOILERS_PREFERENCE_KEY||event.key===null)changed();};
  window.addEventListener('roster:preferences-changed',changed);
  window.addEventListener('storage',stored);
  return ()=>{window.removeEventListener('roster:preferences-changed',changed);window.removeEventListener('storage',stored);};
}
