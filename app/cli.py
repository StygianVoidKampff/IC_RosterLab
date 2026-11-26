import json
import sys
from pathlib import Path
from app.model import Repository

def main():
    path = Path('private/project.json')
    if not path.exists(): raise SystemExit('Run python scripts/migrate.py first.')
    project = json.loads(path.read_text(encoding='utf-8'))
    repo = Repository(project, project['profiles'][0]['id'])
    selected = sys.argv[1] if len(sys.argv)>1 else project['accounts'][0]['id']
    account = repo.account(selected)
    print('Account data powered by Byteglow — https://ic.byteglow.com')
    print(account['label'], '('+account['platform']+')', account['id'])
    snapshots = repo.records('snapshots', selected)
    print(f'{len(snapshots)} snapshots; {len(repo.records("formation_instances",selected))} formation pools')
    if not snapshots: print('No roster imported; ownership and performance are unknown.')
    for run in repo.records('test_runs',selected): print(run['label'], json.dumps(run['measurements']))

if __name__ == '__main__': main()
