"""Read-only migration of the local canonical reference into private v2 storage."""
import json
import sys
from pathlib import Path
from datetime import datetime, timezone
from uuid import uuid5, NAMESPACE_URL
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from app.model import validate

def uid(name): return str(uuid5(NAMESPACE_URL,'idle-champions/local/'+name))
def migrate(old):
    profile,steam,epic=map(uid,['profile','steam','epic'])
    snap_id=uid('steam/snapshot/2026-10-30')
    snapshot=old['snapshot']
    p={'schema_version':2,'profiles':[{'id':profile,'label':'Local player'}], 'accounts':[], 'data_sources':[{'id':'byteglow','name':'Byteglow','website':'https://ic.byteglow.com','credit':'Account data powered by Byteglow. Credit to its independent developer.'}], 'champions':[], 'snapshots':[], 'formation_templates':[], 'formation_instances':[], 'test_runs':[], 'conclusions':[], 'recommendations':[], 'plans':[], 'workflows':[]}
    for account,platform,status,synced in [(steam,'Steam','historically_tested',snapshot['ownership_synced_at']),(epic,'Epic','not_started',None)]:
        p['accounts'].append(dict(id=account,profile_id=profile,platform=platform,label=platform+' account',source_account_ref=None,last_synced_at=synced,optimization_status=status))
    states=[]
    for c in old['champions']:
        p['champions'].append(dict(id=c['id'],name=c['name'],seat=c['seat'],roles=c['roles'],portrait_url=c['image_url'],source_id='byteglow'))
        gear=[]
        for g in c['gear']:
            legend=g['legendary']
            gear.append(dict(slot=g['slot'],item_level=g['item_level'],legendary=None if legend is None else {k:legend[k] for k in ['legendary_level','effect','base_effect']}))
        states.append(dict(id=c['id'],owned=c['unlocked'],gear=gear))
    p['snapshots'].append(dict(id=snap_id,account_id=steam,provenance=dict(source_id='byteglow',ownership_synced_at=snapshot['ownership_synced_at'],gear_synced_at=snapshot['gear_synced_at'],legendaries_synced_at=snapshot['legendaries_synced_at'],imported_at=datetime.now(timezone.utc).isoformat(),import_method='local_canonical_export'),champions=states,resources=dict(scales=snapshot['scales'],reforge_cost=snapshot['reforge_cost'],source_id='user_report',observed_at=None)))
    for team in old['teams']:
        name=team['name']; template_id=uid('template/'+name); instance_id=uid('steam/formation/'+name)
        recipe=dict(choice_groups=team['choice_groups'],dps=team['dps'],positions=None,specializations=None,role_overrides=[dict(champion=k,roles=v) for k,v in team.get('role_overrides',{}).items()],notes=team.get('notes',[])+([team['status']] if 'status' in team else []),passive_counter_flex=team.get('passive_counter_flex',[]))
        p['formation_templates'].append(dict(id=template_id,name=name,recipe=recipe))
        p['formation_instances'].append(dict(id=instance_id,account_id=steam,template_id=template_id,name=name,recipe=recipe,status='historical_pool'))
        if name in old['benchmarks']:
            metrics=old['benchmarks'][name]
            p['test_runs'].append(dict(id=uid('steam/benchmark/'+name),account_id=steam,formation_instance_id=instance_id,snapshot_id=None,label=name,kind='historical_report',occurred_at=None,potions=True if name=='The Bloodline' else None,adventure=None,measurements=[dict(metric=k,value=v) for k,v in metrics.items()],source_note='Preserved canonical user-reported benchmark; exact tested roster and date unknown.'))
    for i,statement in enumerate(old['conclusions']):
        p['conclusions'].append(dict(id=uid('steam/conclusion/'+str(i)),account_id=steam,statement=statement,status='observed',confidence='low',test_ids=[],source_note='Canonical account conclusion; underlying controlled run details unavailable.'))
    board=old['feast_board']
    p['plans'].append(dict(id=uid('steam/feast'),account_id=steam,name='Feast board',status=board['status'],items=[dict(champion=name,rank=i+1 if group=='ranked' else None,status={'ranked':'Core','future':'Future','parked':'Parked'}[group],action=None) for group in ['ranked','future','parked'] for i,name in enumerate(board[group])]))
    p['workflows']=[dict(id=uid('steam/workflow/'+w['name']),account_id=steam,name=w['name'],steps=w['steps']) for w in old['workflows']]
    return validate(p)

if __name__=='__main__':
    target=Path('private/project.json')
    if target.exists(): raise SystemExit('Private v2 file already exists; left unchanged.')
    project=migrate(json.loads(Path('idle-champions-canonical.json').read_text(encoding='utf-8')))
    target.parent.mkdir(exist_ok=True)
    with target.open('x',encoding='utf-8') as f: json.dump(project,f,indent=2)
    print('Migrated Steam data; created separate empty Epic account.')
