import unittest
from copy import deepcopy
from app.model import Repository, validate

def fixture():
    recipe=dict(choice_groups=[],dps=None,positions=None,specializations=None,role_overrides=[],notes=[],passive_counter_flex=[])
    return dict(schema_version=2,profiles=[dict(id='player',label='Test')],accounts=[dict(id=a,profile_id='player',platform=p,label=p,source_account_ref=None,last_synced_at=None,optimization_status='not_started') for a,p in [('steam','Steam'),('epic','Epic')]],data_sources=[dict(id='byteglow',name='Byteglow',website='https://ic.byteglow.com',credit='Account data powered by Byteglow')],champions=[],snapshots=[],formation_templates=[dict(id='template',name='Test team',recipe=recipe)],formation_instances=[dict(id='formation',account_id='steam',template_id='template',name='Test team',recipe=recipe,status='historical_pool')],test_runs=[dict(id='test',account_id='steam',formation_instance_id='formation',snapshot_id=None,label='Historical',kind='historical_report',occurred_at=None,potions=None,adventure=None,measurements=[],source_note='Synthetic fixture')],conclusions=[],recommendations=[],plans=[],workflows=[])

class IsolationTests(unittest.TestCase):
    def test_empty_epic_and_clone_does_not_inherit_results(self):
        repo=Repository(fixture(),'player')
        self.assertEqual(repo.records('test_runs','epic'),[])
        clone=repo.clone_template('template','epic')
        self.assertEqual(clone['status'],'untested')
        self.assertEqual(repo.records('test_runs','epic'),[])
        clone['recipe']['notes'].append('mutation')
        self.assertEqual(repo.records('formation_instances','epic')[0]['recipe']['notes'],[])
    def test_profile_access(self):
        with self.assertRaises(PermissionError): Repository(fixture(),'stranger').records('test_runs','steam')
    def test_cross_account_formation(self):
        p=fixture(); p['test_runs'][0]['account_id']='epic'
        with self.assertRaises(ValueError): validate(p)
    def test_cross_account_evidence(self):
        p=fixture(); p['conclusions']=[dict(id='c',account_id='epic',statement='No',status='observed',confidence='low',test_ids=['test'],source_note='Test')]
        with self.assertRaises(ValueError): validate(p)
    def test_credentials_rejected(self):
        p=fixture(); p['accounts'][0]['hash']='secret'
        with self.assertRaises(ValueError): validate(p)
    def test_duplicate_ids_rejected(self):
        p=fixture(); p['accounts'].append(deepcopy(p['accounts'][0]))
        with self.assertRaises(ValueError): validate(p)
    def test_snapshot_immutability(self):
        repo=Repository(fixture(),'player')
        snapshot=dict(id='s',account_id='steam',provenance=dict(source_id='byteglow',ownership_synced_at=None,gear_synced_at=None,legendaries_synced_at=None,imported_at='2026-10-30T00:00:00Z',import_method='test'),champions=[],resources=dict(scales=None,reforge_cost=None,source_id='user_report',observed_at=None))
        repo.append_snapshot(snapshot)
        snapshot['resources']['scales']=999
        self.assertIsNone(repo.records('snapshots','steam')[0]['resources']['scales'])
        with self.assertRaises(ValueError): repo.append_snapshot(snapshot)

if __name__=='__main__': unittest.main()
