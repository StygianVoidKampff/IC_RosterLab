import './build-ui.mjs';
import {build} from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const files=['index.html','styles.css','party-snapshot.css','app.js','public-setup.mjs','credits-footer.mjs','formation-workspace.mjs','domain.mjs','oracle-context.mjs','oracle-ui.mjs','oracle-icon.svg','markdown-view.mjs','event-planner.mjs','variant-restrictions.mjs','variant-rules.mjs','event-mechanics.mjs','feature-state.mjs','vendor/marked.esm.js','data.json'];
const type=file=>file.endsWith('.html')?'text/html; charset=utf-8':file.endsWith('.css')?'text/css; charset=utf-8':file.endsWith('.json')?'application/json':file.endsWith('.svg')?'image/svg+xml':'text/javascript; charset=utf-8';
const assets=Object.fromEntries(files.map(file=>['/'+file,{body:read('dist/'+file),type:type(file)}]));
const dragonOrnament=fs.readFileSync(path.join(root,'dist/dragon-ornament.webp')).toString('base64');
const branding=['logo.png','icons-unframed.png','banner-scroll.png'].map(name=>({name,base64:fs.readFileSync(path.join(root,'dist/assets/branding',name)).toString('base64')}));
const data=JSON.parse(read('dist/data.json'));
const entry=`import {createWorker} from './worker/index.mjs';
const assets = ${JSON.stringify(assets)};
assets['/dragon-ornament.webp'] = {body:Uint8Array.from(atob('${dragonOrnament}'),character=>character.charCodeAt(0)),type:'image/webp'};
for(const asset of ${JSON.stringify(branding)})assets['/assets/branding/'+asset.name]={body:Uint8Array.from(atob(asset.base64),character=>character.charCodeAt(0)),type:'image/png'};
export default createWorker(assets,${JSON.stringify(data)});`;
const {outputFiles}=await build({
  stdin:{contents:entry,resolveDir:root},bundle:true,format:'esm',platform:'browser',
  target:'es2022',write:false
});
const source=outputFiles[0].text;
// Secrets are runtime bindings only, never bundled into this artifact.
if(/sk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{30,}/.test(source))throw Error('Possible credential in build input');
fs.mkdirSync(path.join(root,'dist/server'),{recursive:true});
fs.writeFileSync(path.join(root,'dist/server/index.js'),source);
const hostingManifest=path.join(root,'.openai/hosting.json');
if(fs.existsSync(hostingManifest)){
  fs.mkdirSync(path.join(root,'dist/.openai'),{recursive:true});
  fs.copyFileSync(hostingManifest,path.join(root,'dist/.openai/hosting.json'));
}
const artifact=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
if(typeof artifact.default?.fetch!=='function')throw Error('Invalid Worker build');
console.log('Built IC Roster Lab Worker; runtime secrets excluded.');
