import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';
await build({entryPoints:[fileURLToPath(new URL('../src/formation-workspace.jsx',import.meta.url))],outfile:fileURLToPath(new URL('../dist/formation-workspace.mjs',import.meta.url)),bundle:true,format:'esm',minify:true,external:['./domain.mjs'],define:{'process.env.NODE_ENV':'"production"'},legalComments:'eof',target:['es2022']});
console.log('Built React formation workspace.');
await build({entryPoints:[fileURLToPath(new URL('../src/formation-workspace.jsx',import.meta.url))],outfile:fileURLToPath(new URL('../dist/formation-workspace.global.js',import.meta.url)),bundle:true,format:'iife',globalName:'RosterWorkspace',minify:true,plugins:[{name:'domain',setup(build){build.onResolve({filter:/^\.\/domain\.mjs$/},()=>({path:fileURLToPath(new URL('../dist/domain.mjs',import.meta.url))}));}}],define:{'process.env.NODE_ENV':'"production"'},legalComments:'eof',target:['es2022']});
