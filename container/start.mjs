import fs from 'node:fs';
fs.mkdirSync('/app/private',{recursive:true});
if(!fs.existsSync('/app/private/project.json'))fs.copyFileSync('/app/examples/project.json','/app/private/project.json');
await import('../dashboard/scripts/local-server.mjs');
