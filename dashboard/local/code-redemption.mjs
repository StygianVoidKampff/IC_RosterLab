// Dedicated mutation adapter based on Emmotes/ic_servercalls (MIT).
// No purchase, chest-opening or other game mutation is exposed here.
import {normalizeChestCode} from '../dist/chest-codes.mjs';
function gameServer(value){
  let url;try{url=new URL(value);}catch{throw Error('Invalid game server address.');}
  if(url.protocol==='http:')url.protocol='https:';
  if(url.protocol!=='https:'||!/(?:^master|^ps[a-z0-9-]+)\.idlechampions\.com$/i.test(url.hostname)||url.pathname!=='/~idledragons/'||url.port||url.username||url.password||url.search||url.hash)throw Error('Invalid game server address.');
  return url.href;
}
export function redemptionResult(raw){
  const reason=String(raw?.failure_reason??'');
  const statuses={you_already_redeemed_combination:'already_redeemed',someone_already_redeemed_combination:'unavailable',offer_has_expired:'expired',not_valid_combination:'invalid',can_not_redeem_combination:'unavailable'};
  if(statuses[reason])return {status:statuses[reason],rewards:[]};
  if(raw?.success!==true||raw?.okay!==true)return {status:'unknown',rewards:[],message:'The game did not confirm a final result. Review before retrying.'};
  const rewards=(Array.isArray(raw.loot_details)?raw.loot_details:[]).slice(0,100).flatMap(item=>{
    const count=Number(item.count??1);if(!Number.isSafeInteger(count)||count<1)return [];
    if(item.loot_item==='generic_chest'&&Number.isSafeInteger(Number(item.chest_type_id)))return [{kind:'chest',id:Number(item.chest_type_id),count}];
    if(item.loot_item==='unlock_hero'&&Number.isSafeInteger(Number(item.hero_id)))return [{kind:'champion',id:Number(item.hero_id),count:1}];
    if(Number.isSafeInteger(Number(item.unlock_hero_skin))&&Number(item.unlock_hero_skin)>0)return [{kind:'skin',id:Number(item.unlock_hero_skin),count:1}];
    return [];
  });
  return {status:'redeemed',rewards};
}
export async function createRedemptionSession(credentials,{fetchPublic=fetch,archive=async()=>{}}={}){
  if(!credentials?.user_id||!credentials?.hash)throw Error('Save this account’s credentials in Connections first.');
  credentials={user_id:String(credentials.user_id),hash:String(credentials.hash)};
  let server='https://master.idlechampions.com/~idledragons/',instance,lastArchiveId;
  const boiler={language_id:'1',timestamp:'0',request_id:'0',mobile_client_version:'99999',include_free_play_objectives:'true',instance_key:'1',offline_v2_build:'1',localization_aware:'true'};
  async function call(name,params={}){
    if(!['getPlayServerForDefinitions','getuserdetails','redeemcoupon'].includes(name))throw Error('Unsupported code operation.');
    for(let attempt=0;attempt<4;attempt++){
      let raw;
      try{const response=await fetchPublic(server+'post.php',{method:'POST',body:new URLSearchParams({...boiler,call:name,...params}),redirect:'error',signal:AbortSignal.timeout(20000)});if(!response.ok)throw Error();raw=await response.json();}
      catch{throw Error('Game connection interrupted. The result may be unknown.');}
      const archived=await archive({operation:name,...(params.code?{code:params.code}:{}),response:raw});lastArchiveId=archived?.sync_id;
      if(raw.switch_play_server){server=gameServer(raw.switch_play_server);continue;}
      return raw;
    }
    throw Error('The game kept redirecting. Try again later.');
  }
  const discovery=await call('getPlayServerForDefinitions');if(!discovery.success)throw Error('Could not discover the game server.');server=gameServer(discovery.play_server);
  async function refresh(){
    const user=await call('getuserdetails',credentials);
    if(!user.success||user.details?.instance_id==null)throw Error('The account connection could not be verified. Check Connections.');
    instance=String(user.details.instance_id);
  }
  await refresh();
  return {async redeem(code){
    const normalized=normalizeChestCode(code);if(!normalized)throw Error('Invalid chest code format.');
    let raw=await call('redeemcoupon',{...credentials,instance_id:instance,code:normalized});
    if(raw.failure_reason==='Outdated instance id'){await refresh();raw=await call('redeemcoupon',{...credentials,instance_id:instance,code:normalized});}
    return {...redemptionResult(raw),...(lastArchiveId?{raw_sync_id:lastArchiveId}:{})};
  }};
}
