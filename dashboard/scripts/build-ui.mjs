import fs from 'node:fs';
import {createHash} from 'node:crypto';
const upstream=process.env.IC_TELEMETRY_TEMPLATE;
if(upstream){
  const digest=file=>createHash('sha256').update(fs.readFileSync(file,'utf8').replaceAll('\r\n','\n').replace(/[ \t]+$/gm,'').trimEnd()).digest('hex');
  if(!fs.existsSync(upstream)||digest(upstream)!==digest(new URL('../src/telemetry.html',import.meta.url)))
    console.warn('Telemetry template missing or changed. Review the upstream template before replacing the bundled copy.');
}
import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';
await build({loader:{'.html':'text'},entryPoints:[fileURLToPath(new URL('../src/formation-workspace.jsx',import.meta.url))],outfile:fileURLToPath(new URL('../dist/formation-workspace.mjs',import.meta.url)),bundle:true,format:'esm',minify:true,external:['./domain.mjs'],define:{'process.env.NODE_ENV':'"production"'},legalComments:'eof',target:['es2022']});
console.log('Built React formation workspace.');
await build({loader:{'.html':'text'},entryPoints:[fileURLToPath(new URL('../src/formation-workspace.jsx',import.meta.url))],outfile:fileURLToPath(new URL('../dist/formation-workspace.global.js',import.meta.url)),bundle:true,format:'iife',globalName:'RosterWorkspace',minify:true,plugins:[{name:'domain',setup(build){build.onResolve({filter:/^\.\/domain\.mjs$/},()=>({path:fileURLToPath(new URL('../dist/domain.mjs',import.meta.url))}));}}],define:{'process.env.NODE_ENV':'"production"'},legalComments:'eof',target:['es2022']});
