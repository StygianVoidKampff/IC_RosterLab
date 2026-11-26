"""Allowlisted view export; UI consumes the canonical model, never Byteglow internals."""
import json
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.model import validate

def export(project):
    validate(project)
    # Schema validation is strict: credentials cannot pass this boundary.
    fields = ('schema_version','accounts','data_sources','champions','snapshots','formation_templates','formation_instances','test_runs','conclusions','recommendations','plans','workflows')
    return {key:project[key] for key in fields}

if __name__ == '__main__':
    root=Path(__file__).resolve().parents[1]
    target=root/'dashboard/dist/data.json'
    target.parent.mkdir(parents=True,exist_ok=True)
    target.write_text(json.dumps(export(json.loads((root/'private/project.json').read_text(encoding='utf-8')))),encoding='utf-8')
    print('Exported validated dashboard data; no credentials included.')
