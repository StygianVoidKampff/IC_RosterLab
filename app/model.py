"""Normalized storage boundary; no adapter credentials enter this module."""
from copy import deepcopy
from uuid import uuid4
from typing import Protocol

class SourceAdapter(Protocol):
    source_id: str
    def normalize(self, account_id: str, safe_export: dict) -> dict: ...

COLLECTIONS = ('snapshots', 'formation_instances', 'test_runs', 'conclusions', 'recommendations', 'plans', 'workflows')

def validate(project):
    """Check schema plus cross-record invariants before any use or write."""
    from pathlib import Path
    import json
    schema = json.loads((Path(__file__).resolve().parents[1] / 'schema/project.schema.json').read_text())
    check_shape(project, schema, schema)
    def indexed(rows):
        result = {r['id']: r for r in rows}
        if len(result) != len(rows): raise ValueError('Duplicate ID')
        return result
    profiles = indexed(project['profiles'])
    accounts = indexed(project['accounts'])
    sources = indexed(project['data_sources'])
    catalog = indexed(project['champions'])
    templates = indexed(project['formation_templates'])
    tables = {k: indexed(project[k]) for k in COLLECTIONS}
    for account in accounts.values():
        if account['profile_id'] not in profiles: raise ValueError('Unknown profile')
    for kind, rows in tables.items():
        for row in rows.values():
            if row['account_id'] not in accounts: raise ValueError('Unknown account')
            for key, target in [('snapshot_id','snapshots'), ('formation_instance_id','formation_instances'), ('parent_instance_id','formation_instances')]:
                if row.get(key) is not None:
                    linked = tables[target].get(row[key])
                    if not linked or linked['account_id'] != row['account_id']: raise ValueError('Cross-account reference')
            for key, target in [('test_ids','test_runs'), ('conclusion_ids','conclusions')]:
                for ref in row.get(key, []):
                    linked = tables[target].get(ref)
                    if not linked or linked['account_id'] != row['account_id']: raise ValueError('Cross-account evidence')
            if kind == 'formation_instances' and row['template_id'] not in templates: raise ValueError('Unknown template')
    versions = set()
    for row in project['formation_instances']:
        version = row.get('version', 1)
        key = (row['account_id'], row['name'], version)
        if key in versions: raise ValueError('Duplicate formation version')
        versions.add(key)
        if row.get('parent_instance_id'):
            parent = tables['formation_instances'][row['parent_instance_id']]
            if parent['name'] != row['name'] or parent.get('version', 1) >= version: raise ValueError('Invalid formation version parent')
    for snap in project['snapshots']:
        if snap['provenance']['source_id'] not in sources: raise ValueError('Unknown data source')
        indexed(snap['champions'])
        for champion in snap['champions']:
            if champion['id'] not in catalog: raise ValueError('Unknown champion')
            slots = [g['slot'] for g in champion['gear']]
            if champion['owned'] and len(slots) != 6 and 'empty_slots' not in champion: raise ValueError('Missing gear slots need explicit empty slot data')
            if len(slots) != len(set(slots)): raise ValueError('Duplicate gear slot')
            if 'empty_slots' in champion:
                empty = champion['empty_slots']
                if not champion['owned'] or len(empty) != len(set(empty)) or sorted(slots + empty) != [1,2,3,4,5,6]: raise ValueError('Equipped and empty slots must partition six slots')
            if 'feats' in champion:
                feats = champion['feats']
                feat_ids = [f['id'] for f in feats['owned']]
                equipped = feats['equipped_ids']
                if len(feat_ids) != len(set(feat_ids)): raise ValueError('Duplicate owned feat')
                if len(equipped) != len(set(equipped)) or not set(equipped).issubset(feat_ids): raise ValueError('Invalid equipped feat')
                legendary = feats.get('legendary_ids', [])
                if len(legendary) != len(set(legendary)) or not set(legendary).issubset(feat_ids): raise ValueError('Invalid Legendary feat')
                if len(set(equipped) - set(legendary)) > feats['slots']: raise ValueError('Too many equipped feats')
                if any(len(f['stat_bonuses']) != 6 for f in feats['owned']): raise ValueError('Feat needs six stat bonuses')
    return project

def check_shape(value, spec, root):
    """Dependency-free validator for the JSON Schema subset used here."""
    if '$ref' in spec: return check_shape(value, root['$defs'][spec['$ref'].split('/')[-1]], root)
    if 'anyOf' in spec:
        for choice in spec['anyOf']:
            try: check_shape(value, choice, root); return
            except ValueError: pass
        raise ValueError('No schema alternative matches')
    kind = spec.get('type')
    match = {'object': isinstance(value,dict), 'array': isinstance(value,list), 'string': isinstance(value,str), 'integer': type(value) is int, 'boolean': type(value) is bool, 'null': value is None}
    if kind and not match[kind]: raise ValueError(f'Expected {kind}')
    if 'enum' in spec and value not in spec['enum']: raise ValueError('Invalid enum')
    if 'minimum' in spec and value < spec['minimum']: raise ValueError('Below minimum')
    if 'maximum' in spec and value > spec['maximum']: raise ValueError('Above maximum')
    if kind == 'object':
        if set(spec.get('required',[])) - value.keys(): raise ValueError('Missing required fields')
        if spec.get('additionalProperties') is False and value.keys() - spec['properties'].keys(): raise ValueError('Unexpected fields (potential secret)')
        for key, item in value.items():
            if key in spec['properties']: check_shape(item,spec['properties'][key],root)
    if kind == 'array':
        for item in value: check_shape(item,spec['items'],root)

class Repository:
    def __init__(self, project, profile_id):
        self._project = deepcopy(validate(project))
        self.profile_id = profile_id
    def account(self, account_id):
        account = next((a for a in self._project['accounts'] if a['id']==account_id and a['profile_id']==self.profile_id),None)
        if account is None: raise PermissionError('Account unavailable to this profile')
        return deepcopy(account)
    def records(self, kind, account_id):
        self.account(account_id)
        if kind not in COLLECTIONS: raise ValueError('Unknown collection')
        return deepcopy([r for r in self._project[kind] if r['account_id']==account_id])
    def clone_template(self, template_id, account_id):
        self.account(account_id)
        template = next(t for t in self._project['formation_templates'] if t['id']==template_id)
        instance = {'id':str(uuid4()), 'account_id':account_id, 'template_id':template_id, 'name':template['name'], 'recipe':deepcopy(template['recipe']), 'status':'untested'}
        self._project['formation_instances'].append(instance)
        return deepcopy(instance)
    def append_snapshot(self, snapshot):
        self.account(snapshot['account_id'])
        candidate = deepcopy(self._project)
        candidate['snapshots'].append(deepcopy(snapshot))
        validate(candidate)
        self._project = candidate
