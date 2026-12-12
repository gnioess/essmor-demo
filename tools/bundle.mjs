/** Generates a genuinely portable edition: bilingual routes, demos, images and XLSX files. */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {T} from '../src/content.mjs';
const ROOT=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const DIST=path.join(ROOT,'dist');
const OUTPUT=path.resolve(process.argv[2] || path.join(ROOT,'essmor-completo-pro.html'));
const j=x=>JSON.stringify(x).replace(/</g,'\\u003c');
const read=f=>fs.readFileSync(path.join(DIST,f),'utf8');
const routeFiles={'/':'index.html','/en/':'en/index.html'};
for(const {slug} of T.es.projects){routeFiles[`/proyectos/${slug}/`]=`proyectos/${slug}/index.html`;routeFiles[`/en/projects/${slug}/`]=`en/projects/${slug}/index.html`;}
const portableMarkup=html=>html.replace(/\s(?:src|href)="(\/(?:img\/[^"?]+|favicon\.svg))"/g,(all,url)=>` data-bundle-asset="${url}"${all.includes('src=')?' data-bundle-attribute="src"':' data-bundle-attribute="href"'}`);
const pages={};
for(const [route,file] of Object.entries(routeFiles)){
 const html=read(file);
 pages[route]={lang:html.match(/<html lang="([^"]+)"/)[1],title:html.match(/<title>([\s\S]*?)<\/title>/)[1],description:html.match(/<meta name="description" content="([^"]*)"/)[1],bodyClass:html.match(/<body class="([^"]*)"/)[1],body:portableMarkup(html.match(/<body[^>]*>([\s\S]*)<\/body>/)[1].replace(/<script src="\/assets\/site\.js" defer><\/script>/,''))};
}
const files={};
const mime={'.html':'text/html;charset=utf-8','.jpg':'image/jpeg','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.xlsx':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'};
for(const name of [...T.es.projects.map(p=>p.demo.slice(1)),'favicon.svg',...fs.readdirSync(path.join(DIST,'img')).filter(x=>/\.(jpg|png|webp|svg)$/.test(x)).map(x=>'img/'+x),...fs.readdirSync(path.join(DIST,'demos/datos')).filter(x=>x.endsWith('.xlsx')).map(x=>'demos/datos/'+x)]){
 const bytes=fs.readFileSync(path.join(DIST,name));files['/'+name]={mime:mime[path.extname(name)]||'application/octet-stream',data:bytes.toString('base64'),bytes:bytes.length};
}
const archive={version:2,pages,files};
const runtime=String.raw`
(()=>{
 'use strict';
 const archive=JSON.parse(document.getElementById('essmor-archive').textContent);
 const cached=new Map();
 let current='/';
 const homeFile=location.href.split('#')[0];
 const normalise=value=>{
   const url=String(value);
   if(url.startsWith('/'))return url;
   try{const u=new URL(url,location.href);return u.pathname+u.search;}catch(_){return url;}
 };
 function bytes64(value){const raw=atob(value),arr=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)arr[i]=raw.charCodeAt(i);return arr;}
 function urlFor(input){
   const value=normalise(input),pathname=value.split(/[?#]/)[0],query=value.includes('?')?'?'+value.split('?')[1].split('#')[0]:'';
   const entry=archive.files[pathname];if(!entry)return input;
   const cacheKey=entry.mime.startsWith('text/html')?pathname+query:pathname;
   if(cached.has(cacheKey))return cached.get(cacheKey);
   let bytes=bytes64(entry.data);
   if(entry.mime.startsWith('text/html')){
     let html=new TextDecoder().decode(bytes);
     const queryScript='<script>window.ESSMOR_QUERY='+JSON.stringify(query).replace(/</g,'\\u003c')+';window.ESSMOR_HOME='+JSON.stringify(homeFile).replace(/</g,'\\u003c')+';<\/script>';
     html=html.replace(/<head(?:\s[^>]*)?>/i,m=>m+queryScript);
     // Existing query readers in retained applications also honour the portable route.
     html=html.replaceAll('new URLSearchParams(location.search)','new URLSearchParams(window.ESSMOR_QUERY || location.search)');
     const bridge='<script>document.addEventListener("click",function(e){var a=e.target.closest("a[href]");if(!a||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;var h=a.getAttribute("href")||"";var m=h.match(/(?:demos\\/|^)(operaciones|almacen|planta-3d|finanzas)\\.html/);if(m&&window.parent!==window){e.preventDefault();parent.postMessage({type:"essmor:open",demo:m[1]},"*")}else if((h.indexOf("index.html#trabajo")>=0||(h==="/#trabajo"||h==="/en/#trabajo"))&&window.parent!==window){e.preventDefault();parent.postMessage({type:"essmor:close"},"*")}else if(h.indexOf("index.html#trabajo")>=0||(h==="/#trabajo"||h==="/en/#trabajo")){a.href=window.ESSMOR_HOME+"#trabajo"}});<\/script>';
     const closing=html.toLowerCase().lastIndexOf('</body>');
     html=closing>=0?html.slice(0,closing)+bridge+html.slice(closing):html+bridge;
     bytes=new TextEncoder().encode(html);
   }
   const url=URL.createObjectURL(new Blob([bytes],{type:entry.mime}));cached.set(cacheKey,url);return url;
 }
 function hydrate(scope=document){
   scope.querySelectorAll('[data-bundle-asset]').forEach(el=>{el.setAttribute(el.dataset.bundleAttribute||'src',urlFor(el.dataset.bundleAsset));});
   scope.querySelectorAll('a.js-demo[href]').forEach(a=>{const original=a.dataset.bundleDemoUrl||a.getAttribute('href');a.dataset.bundleDemoUrl=original;a.href=urlFor(original);});
   scope.querySelectorAll('a[href]').forEach(a=>{
     if(a.hasAttribute('download')||a.classList.contains('js-demo'))return;
     const raw=a.dataset.bundleLogical||a.getAttribute('href');
     const [candidate,section='']=raw.startsWith('#')?[current,raw.slice(1)]:raw.split('#');
     if(!archive.pages[candidate])return;
     a.dataset.bundleLogical=raw;a.dataset.bundleRoute=candidate;a.dataset.bundleSection=section;
     a.href=homeFile+'#'+encodeURIComponent(candidate)+(section?'::'+encodeURIComponent(section):'');
   });
   scope.querySelectorAll('a[download][href^="/demos/datos/"]').forEach(a=>{const href=a.getAttribute('href');a.setAttribute('download',href.split('/').pop());a.href=urlFor(href);});
 }
 function decodeHtml(text){const t=document.createElement('textarea');t.innerHTML=text;return t.value;}
 function scrollToId(id){if(!id){window.scrollTo({top:0,behavior:'instant'});return;}const el=document.getElementById(id);if(el)el.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});}
 function parseHash(){
   const hash=location.hash.slice(1);
   if(hash.startsWith('%2F')||hash.startsWith('%2f')){const bits=hash.split('::');try{return{route:decodeURIComponent(bits[0]),section:decodeURIComponent(bits[1]||'')};}catch(_){return{route:'/',section:''};}}
   return{route:history.state?.essmorRoute||current,section:hash};
 }
 function navigate(route,section='',push=true){
   const page=archive.pages[route];if(!page)return false;
   const changed=route!==current;
   if(changed){
     window.disposeEssmor?.();
     document.documentElement.lang=page.lang;
     document.title=decodeHtml(page.title);
     document.querySelector('meta[name="description"]')?.setAttribute('content',decodeHtml(page.description));
     const parser=new DOMParser(),doc=parser.parseFromString('<body>'+page.body+'</body>','text/html');
     document.body.className=page.bodyClass;
     document.body.replaceChildren(...[...doc.body.childNodes].filter(el=>!(el.nodeType===1&&el.tagName==='SCRIPT'&&el.id!=='essmor-config')));
     current=route;hydrate();window.initEssmor?.();
   }
   if(push)history.pushState({essmorRoute:route,essmorSection:section},'', '#'+encodeURIComponent(route)+(section?'::'+encodeURIComponent(section):''));
   requestAnimationFrame(()=>{scrollToId(section);if(changed&&!section)document.getElementById('main')?.focus({preventScroll:true});});
   return true;
 }
 const api={urlFor,navigate,hydrate,version:archive.version};window.ESSMOR_BUNDLE=api;
 hydrate();
 document.addEventListener('click',e=>{
   const a=e.target.closest('a[href]');if(!a||e.defaultPrevented||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||a.target==='_blank'||a.hasAttribute('download')||a.classList.contains('js-demo'))return;
   if(a.dataset.bundleRoute){e.preventDefault();navigate(a.dataset.bundleRoute,a.dataset.bundleSection||'');return;}
   const raw=a.getAttribute('href');if(raw.startsWith('#')){e.preventDefault();navigate(current,raw.slice(1));return;}
   if(!raw.startsWith('/'))return;
   const [route,section='']=raw.split('#');if(archive.pages[route]){e.preventDefault();navigate(route,section);}
 });
 addEventListener('popstate',()=>{const state=parseHash();navigate(state.route,state.section,false);});
 const initial=parseHash();
 if(initial.route!=='/' || initial.section){setTimeout(()=>navigate(initial.route,initial.section,false),0);}else{history.replaceState({essmorRoute:'/',essmorSection:''},'',location.href);}
})();
`;
let html=portableMarkup(read('index.html'));
html=html.replace('<link rel="stylesheet" href="/assets/site.css">',`<style>${read('assets/site.css')}</style>`);
// Self-hosted fonts: inline as data URIs so the single file keeps its typography offline.
const fontsInline=read('assets/fonts.css').replace(/url\(\/fonts\/([^)]+)\)/g,(_,f)=>`url(data:font/woff2;base64,${fs.readFileSync(path.join(DIST,'fonts',f)).toString('base64')})`);
html=html.replace(/<link rel="preload" href="\/fonts\/[^"]+" as="font" type="font\/woff2" crossorigin>/g,'');
html=html.replace('<link rel="stylesheet" href="/assets/fonts.css">',`<style>${fontsInline}</style>`);
if(html.includes('href="/assets/brand.css"'))html=html.replace('<link rel="stylesheet" href="/assets/brand.css">',`<style>${read('assets/brand.css')}</style>`);
const boot=`<script id="essmor-archive" type="application/json">${j(archive)}</script><script>${runtime}</script><script>${read('assets/site.js').replace(/<\/script/gi,'<\\/script')}</script>`;
html=html.replace('<script src="/assets/site.js" defer></script>',boot);
html=html.replace('</head>','<meta name="essmor-edition" content="portable-integral-v2"></head>');
fs.mkdirSync(path.dirname(OUTPUT),{recursive:true});fs.writeFileSync(OUTPUT,html);
console.log(JSON.stringify({output:OUTPUT,bytes:Buffer.byteLength(html),routes:Object.keys(pages).length,files:Object.keys(files).length,embeddedXlsx:Object.keys(files).filter(x=>x.endsWith('.xlsx')).length}));
