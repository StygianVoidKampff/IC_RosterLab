"""Create a portable private dashboard without a server or embedded secrets."""
from pathlib import Path
import base64
from datetime import datetime, timedelta, timezone
import hashlib
import json
import sys
import re
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from scripts.export_dashboard import export

def main():
    root=Path(__file__).resolve().parents[1]
    dist=root/'dashboard/dist'
    project=export(json.loads((root/'private/project.json').read_text(encoding='utf-8')))
    payload=json.dumps(project).replace('<','\\u003c')
    html=(dist/'index.html').read_text(encoding='utf-8')
    css=(dist/'styles.css').read_text(encoding='utf-8')
    ornament=base64.b64encode((dist/'dragon-ornament.webp').read_bytes()).decode('ascii')
    css=css.replace('url("dragon-ornament.webp")',f'url("data:image/webp;base64,{ornament}")')
    for name in ['logo.png','icons-unframed.png','banner-scroll.png']:
        asset='assets/branding/'+name
        encoded=base64.b64encode((dist/asset).read_bytes()).decode('ascii')
        uri='data:image/png;base64,'+encoded
        css=css.replace('url("'+asset+'")','url("'+uri+'")')
        html=html.replace('src="'+asset+'"','src="'+uri+'"').replace('href="'+asset+'"','href="'+uri+'"')
    def strip(source):
        return re.sub(r'^import .*?;\s*$','',source,flags=re.M).replace('export ','')
    vendor=(dist/'vendor/marked.esm.js').read_text(encoding='utf-8')
    lexer_name=re.search(r'(\w+)\s+as\s+lexer\b',vendor).group(1)
    vendor=re.sub(r'export\s*\{[^}]+\}\s*;?',f'return {lexer_name};',vendor)
    domain='const lexer=(()=>{'+vendor+'\n})();\n'+'\n'.join(strip((dist/name).read_text(encoding='utf-8')) for name in ['feature-state.mjs','domain.mjs'])
    domain+='\nconst {variantRuleSet}=(()=>{'+strip((dist/'variant-rules.mjs').read_text(encoding='utf-8'))+'\nreturn {variantRuleSet};})();\n'
    domain+='\n'.join(strip((dist/name).read_text(encoding='utf-8')) for name in ['variant-restrictions.mjs','event-planner.mjs'])
    workspace=(dist/'formation-workspace.global.js').read_text(encoding='utf-8')
    domain+='\n'+workspace+'\nconst {renderFormationWorkspace,renderChestCodes,renderEventPlan,renderAccountRoster,clearFormationWorkspace,renderChampionReference}=RosterWorkspace;'
    domain+='\n'+(dist/'credits-footer.mjs').read_text(encoding='utf-8')
    app=strip((dist/'app.js').read_text(encoding='utf-8'))
    app=re.sub(r'^  mountOracle\([\s\S]*?\);\s*$', '', app, flags=re.M)
    app=app.replace("const response=await fetch('./data.json');if(!response.ok)throw new Error('data unavailable');data=await response.json();", "data=JSON.parse(document.querySelector('#project-data').textContent);")
    html=html.replace('<link rel="stylesheet" href="styles.css">',f'<style>{css}</style>')
    library_key=hashlib.sha256(b'public-event-library/v1').hexdigest()+'.json'
    library_file=root/'private/local-store'/library_key
    library=json.loads(json.loads(library_file.read_text(encoding='utf-8'))['text']) if library_file.exists() else {'events':[]}
    now=datetime.now(timezone.utc)
    library['currentId']=next((event['id'] for event in library['events']
        if now-timedelta(days=21) < datetime.fromisoformat(event['start'].replace('Z','+00:00')) <= now),None)
    library_payload=json.dumps(library).replace('<','\\u003c')
    html=html.replace('<script type="module" src="app.js"></script>',f'<script id="project-data" type="application/json">{payload}</script><script id="event-library-data" type="application/json">{library_payload}</script><script type="module">{domain}\n{app}</script>')
    assert "fetch('./data.json')" not in html
    assert 'src="app.js"' not in html
    assert 'href="styles.css"' not in html
    assert json.loads(payload)['schema_version'] == 2
    target=root/'private/dashboard.html'
    target.write_text(html,encoding='utf-8')
    print('Built private/dashboard.html; open it directly in a browser.')

if __name__=='__main__': main()
