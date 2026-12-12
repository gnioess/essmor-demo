import {execFileSync} from 'node:child_process';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
let python=process.env.ESSMOR_PYTHON;
if(!python){for(const candidate of ['python3','python','py']){try{execFileSync(candidate,['--version'],{stdio:'ignore'});python=candidate;break;}catch(_){}}}
if(!python)throw new Error('Python 3.10 o posterior es necesario para reconstruir las demos. El sitio existente se compila con npm run build.');
for(const command of [[process.execPath,'tools/build_brand.mjs'],[python,'tools/planta3d/build.py'],[python,'tools/operaciones/build_hub.py'],[python,'tools/finanzas/build.py'],[process.execPath,'build.mjs']]){
 console.log('ESSMOR · '+command.slice(1).join(' '));execFileSync(command[0],command.slice(1),{cwd:root,stdio:'inherit'});
}
