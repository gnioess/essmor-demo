// Servidor local opcional, sin paquetes externos. No se usa en producción.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))),'dist');
const port=Number(process.env.ESSMOR_PORT)||4321;
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.jpg':'image/jpeg','.png':'image/png','.svg':'image/svg+xml','.xml':'application/xml; charset=utf-8','.txt':'text/plain; charset=utf-8','.xlsx':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'};
http.createServer((request,response)=>{
 if(!['GET','HEAD'].includes(request.method)){response.writeHead(405,{Allow:'GET, HEAD'});response.end();return;}
 let file;
 try{const pathname=decodeURIComponent(new URL(request.url,'http://localhost').pathname);file=path.resolve(root,'.'+pathname);if(file!==root&&!file.startsWith(root+path.sep))throw new Error('path');}
 catch(_){response.writeHead(400);response.end('Solicitud inválida');return;}
 let code=200;
 try{if(fs.statSync(file).isDirectory())file=path.join(file,'index.html');if(!fs.statSync(file).isFile())throw new Error('not a file');}
 catch(_){file=path.join(root,'404.html');code=404;}
 if(!fs.existsSync(file)){response.writeHead(503);response.end('Ejecute npm run build antes de iniciar el servidor.');return;}
 response.writeHead(code,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Content-Length':fs.statSync(file).size,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
 if(request.method==='HEAD'){response.end();return;}
 fs.createReadStream(file).pipe(response);
}).listen(port,'127.0.0.1',()=>console.log(`ESSMOR disponible en http://127.0.0.1:${port}`));
