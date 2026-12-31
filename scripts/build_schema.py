"""Generate the canonical JSON Schema from explicit field definitions."""
import json
from pathlib import Path
S={'type':'string'}
N={'type':'integer','minimum':0}
B={'type':'boolean'}
def nullable(t): return {'anyOf':[t,{'type':'null'}]}
def arr(t): return {'type':'array','items':t}
def obj(**props): return {'type':'object','properties':props,'required':list(props),'additionalProperties':False}
def ref(name): return {'$ref':'#/$defs/'+name}
def enum(*values): return {'type':'string','enum':list(values)}
def scoped(**props): return obj(id=S,account_id=S,**props)
def main():
    defs={}
    defs['provenance']=obj(source_id=S,ownership_synced_at=nullable(S),gear_synced_at=nullable(S),legendaries_synced_at=nullable(S),imported_at=S,import_method=S)
    defs['provenance']['properties']['raw_sync_id']=S
    defs['legendary']=obj(legendary_level=N,effect=S,base_effect=S)
    defs['gear']=obj(slot={'type':'integer','minimum':1,'maximum':6},item_level=N,legendary=nullable(ref('legendary')))
    defs['gear']['properties'].update(
        rarity={'type':'integer','minimum':1,'maximum':4},
        gild={'type':'integer','minimum':0,'maximum':2},
        pigment={'type':'integer','minimum':0,'maximum':15},
        item_level_cap={'type':'integer','minimum':1})
    defs['choice']=obj(options=arr(S),optional=B)
    defs['role']=obj(champion=S,roles=arr(S))
    defs['recipe']=obj(choice_groups=arr(ref('choice')),dps=nullable(S),positions={'type':'null'},specializations={'type':'null'},role_overrides=arr(ref('role')),notes=arr(S),passive_counter_flex=arr(S))
    defs['profile']=obj(id=S,label=S)
    defs['account']=obj(id=S,profile_id=S,platform=enum('Steam','Epic','Other'),label=S,source_account_ref=nullable(S),last_synced_at=nullable(S),optimization_status=enum('historically_tested','not_started'))
    defs['source']=obj(id=S,name=S,website=S,credit=S)
    defs['champion']=obj(id=N,name=S,seat=nullable(N),roles=nullable(arr(S)),portrait_url=nullable(S),source_id=S)
    defs['state']=obj(id=N,owned=B,gear=arr(ref('gear')))
    defs['state']['properties']['lifetime_counters']=arr(obj(label=S,value=N))
    defs['state']['properties']['empty_slots']=arr({'type':'integer','minimum':1,'maximum':6})
    # Additive: older snapshots have no verified feat inventory.
    defs['state']['properties']['feats']=obj(slots=N,equipped_ids=arr(N),owned=arr(obj(id=N,name=S,stat_bonuses=arr(N),alignment=nullable(S))))
    defs['state']['properties']['feats']['properties']['legendary_ids']=arr(N)
    defs['snapshot']=scoped(provenance=ref('provenance'),champions=arr(ref('state')),resources=obj(scales=nullable(N),reforge_cost=nullable(N),source_id=S,observed_at=nullable(S)))
    defs['template']=obj(id=S,name=S,recipe=ref('recipe'))
    defs['instance']=scoped(template_id=S,name=S,recipe=ref('recipe'),status=enum('historical_pool','untested','tested','retired'))
    # Additive version metadata: legacy instances are implicitly version 1.
    defs['instance']['properties'].update(archived=B,version={'type':'integer','minimum':1},parent_instance_id=nullable(S),created_at=S,change_note=S,user_notes=S,notes_saved_at=S)
    defs['measurement']=obj(metric=S,value=nullable(S))
    defs['test']=scoped(formation_instance_id=nullable(S),snapshot_id=nullable(S),label=S,kind=enum('historical_report','controlled_test','manual_benchmark'),occurred_at=nullable(S),potions=nullable(B),adventure=nullable(S),measurements=arr(ref('measurement')),source_note=S)
    defs['conclusion']=scoped(statement=S,status=enum('observed','promising','established','needs_retest','contradicted','retired'),confidence=enum('low','medium','high'),test_ids=arr(S),source_note=S)
    defs['recommendation']=scoped(snapshot_id=S,statement=S,conclusion_ids=arr(S))
    defs['plan_item']=obj(champion=S,rank=nullable(N),status=enum('Core','Flex','Future','Parked'),action=nullable(enum('KEEP','REFORGE','LEVEL')))
    defs['plan']=scoped(name=S,status=S,items=arr(ref('plan_item')))
    defs['workflow']=scoped(name=S,steps=arr(S))
    schema=obj(schema_version={'type':'integer','enum':[2]},profiles=arr(ref('profile')),accounts=arr(ref('account')),data_sources=arr(ref('source')),champions=arr(ref('champion')),snapshots=arr(ref('snapshot')),formation_templates=arr(ref('template')),formation_instances=arr(ref('instance')),test_runs=arr(ref('test')),conclusions=arr(ref('conclusion')),recommendations=arr(ref('recommendation')),plans=arr(ref('plan')),workflows=arr(ref('workflow')))
    schema['properties']['demo_seed']=obj(champion_ids=arr(N),snapshot_ids=arr(S),account_ids=arr(S),formation_ids=arr(S),template_ids=arr(S))
    schema.update({'$schema':'https://json-schema.org/draft/2020-12/schema','$defs':defs,'title':'Idle Champions multi-account project v2'})
    Path('schema').mkdir(exist_ok=True)
    Path('schema/project.schema.json').write_text(json.dumps(schema,indent=2)+'\n',encoding='utf-8')
if __name__=='__main__': main()
