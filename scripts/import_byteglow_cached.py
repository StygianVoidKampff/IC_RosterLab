"""Import a safe rendered-page extraction; never read Byteglow credentials or fetch game APIs."""
import argparse
import json
from datetime import datetime, timezone
from pathlib import Path
from uuid import uuid5, NAMESPACE_URL
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from app.model import validate

def import_cached(project, payload, account_id):
    account=next(a for a in project['accounts'] if a['id']==account_id)
    if set(payload)!={'source','source_synced_at','roster','legendaries','resources'} or payload['source']!='byteglow': raise ValueError('Expected a safe Byteglow page extraction')
    observed=payload['source_synced_at']
    datetime.fromisoformat(observed.replace('Z','+00:00'))
    roster=payload['roster']; catalog={c['id']:c for c in project['champions']}
    if not roster or len({c['id'] for c in roster})!=len(roster): raise ValueError('Empty or duplicate roster')
    legends={}
    for item in payload['legendaries']:
        if set(item)!={'id','slot','legendary_level','effect','base_effect'}: raise ValueError('Unexpected Legendary field')
        key=(item['id'],item['slot'])
        if key in legends: raise ValueError('Duplicate Legendary slot')
        legends[key]={k:item[k] for k in ['legendary_level','effect','base_effect']}
    states=[]; attached=set()
    for c in roster:
        if set(c)!={'id','name','seat','portrait_url','gear'} or not c['name'] or not 1<=c['seat']<=12: raise ValueError('Invalid champion identity')
        if c['portrait_url']!=f"https://ic-img.byteglow.com/img/champions/{c['id']}.png": raise ValueError('Unexpected portrait source')
        if c['id'] not in catalog:
            entry=dict(id=c['id'],name=c['name'],seat=c['seat'],roles=None,portrait_url=c['portrait_url'],source_id='byteglow')
            project['champions'].append(entry);catalog[c['id']]=entry
        else:
            if catalog[c['id']]['name']!=c['name']: raise ValueError('Catalog identity changed; review before importing')
            catalog[c['id']].update(seat=c['seat'],portrait_url=c['portrait_url'])
        if len(c['gear']) not in [0,6]: raise ValueError('Incomplete champion gear')
        gear=[]
        for g in c['gear']:
            if set(g)!={'slot','item_level'}: raise ValueError('Unexpected gear field')
            key=(c['id'],g['slot']);legend=legends.get(key)
            if legend: attached.add(key)
            gear.append(dict(slot=g['slot'],item_level=g['item_level'],legendary=legend))
        states.append(dict(id=c['id'],owned=len(gear)==6,gear=gear))
    if attached!=set(legends): raise ValueError('A Legendary item has no matching owned gear slot')
    snapshot_id=str(uuid5(NAMESPACE_URL,account_id+'/byteglow-cache/'+observed))
    if not any(s['id']==snapshot_id for s in project['snapshots']):
        resources=payload['resources']
        project['snapshots'].append(dict(id=snapshot_id,account_id=account_id,
            provenance=dict(source_id='byteglow',ownership_synced_at=observed,gear_synced_at=observed,legendaries_synced_at=observed,imported_at=datetime.now(timezone.utc).isoformat(),import_method='byteglow_rendered_page_extract_cached'),
            champions=states,resources=dict(scales=int(resources['Scales owned'].replace(',','')),reforge_cost=int(resources['Current reforge cost'].replace(',','')),source_id='byteglow',observed_at=observed)))
    account['last_synced_at']=observed
    return validate(project)

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--account-id',required=True);parser.add_argument('--input',default='private/byteglow-cached-import.json');args=parser.parse_args()
    file=Path('private/project.json');project=json.loads(file.read_text(encoding='utf-8'))
    result=import_cached(project,json.loads(Path(args.input).read_text(encoding='utf-8')),args.account_id)
    temporary=file.with_suffix('.import.tmp');temporary.write_text(json.dumps(result,indent=2,ensure_ascii=False)+'\n',encoding='utf-8');temporary.replace(file)
    latest=next(s for s in reversed(result['snapshots']) if s['account_id']==args.account_id)
    print(json.dumps(dict(imported_snapshot=latest['id'],owned=sum(c['owned'] for c in latest['champions']),catalog=len(result['champions']),legendaries=sum(bool(g['legendary']) for c in latest['champions'] for g in c['gear']))))
