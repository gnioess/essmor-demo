#!/usr/bin/env node
/** Export the static build as separate, file:-portable HTML documents.
 * No payload bundling, browser, server, fetch, or dependency installation.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';

export const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
export const GENERATOR = 'essmor-modular-html-v1';
export const URL_ATTRIBUTES = new Set(['href', 'src', 'data-src', 'poster', 'action', 'formaction', 'xlink:href', 'data-href', 'data-url', 'data-home', 'data-demo-url', 'data-site-root']);
const RAW_TEXT_TAGS = new Set(['script', 'style', 'textarea', 'title']);

export function decodeAttribute(value) {
  return value.replace(/&(?:amp|quot|apos|lt|gt|#\d+|#x[\da-f]+);/gi, entity => {
    const named = {'&amp;': '&', '&quot;': '"', '&apos;': "'", '&lt;': '<', '&gt;': '>'};
    if (named[entity.toLowerCase()] !== undefined) return named[entity.toLowerCase()];
    const codepoint = entity.toLowerCase().startsWith('&#x') ? Number.parseInt(entity.slice(3, -1), 16) : Number.parseInt(entity.slice(2, -1), 10);
    return codepoint > 0 && codepoint <= 0x10ffff ? String.fromCodePoint(codepoint) : '\uFFFD';
  });
}
export function encodeAttribute(value) { return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#39;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

/** A bounded HTML tag scanner. Script/style/raw text is never treated as markup. */
export function htmlTags(html) {
  const tags = [];
  let cursor = 0;
  while (cursor < html.length) {
    const start = html.indexOf('<', cursor);
    if (start < 0) break;
    if (html.startsWith('<!--', start)) { const end = html.indexOf('-->', start + 4); cursor = end < 0 ? html.length : end + 3; continue; }
    if (html.startsWith('<![CDATA[', start)) { const end = html.indexOf(']]>', start + 9); cursor = end < 0 ? html.length : end + 3; continue; }
    const match = html.slice(start).match(/^<(\/?)([a-z][\w:-]*)\b/i);
    if (!match) { cursor = start + 1; continue; }
    const name = match[2].toLowerCase();
    const closing = Boolean(match[1]);
    let quote = '', end = start + match[0].length;
    for (; end < html.length; end += 1) {
      const char = html[end];
      if (quote) { if (char === quote) quote = ''; }
      else if (char === '"' || char === "'") quote = char;
      else if (char === '>') { end += 1; break; }
    }
    const attrs = [];
    if (!closing) {
      let position = start + match[0].length;
      while (position < end - 1) {
        while (/\s/.test(html[position] || '')) position += 1;
        if (position >= end - 1 || html[position] === '>' || html.slice(position, position + 2) === '/>') break;
        const nameStart = position;
        while (position < end && !/[\s=/>]/.test(html[position])) position += 1;
        const attrName = html.slice(nameStart, position).toLowerCase();
        if (!attrName) { position += 1; continue; }
        while (/\s/.test(html[position] || '')) position += 1;
        if (html[position] !== '=') { attrs.push({name: attrName, value: null, start: nameStart, end: position}); continue; }
        position += 1;
        while (/\s/.test(html[position] || '')) position += 1;
        const delimiter = html[position] === '"' || html[position] === "'" ? html[position++] : '';
        const valueStart = position;
        if (delimiter) while (position < end && html[position] !== delimiter) position += 1;
        else while (position < end && !/[\s>]/.test(html[position])) position += 1;
        const valueEnd = position;
        if (delimiter && html[position] === delimiter) position += 1;
        attrs.push({name: attrName, value: decodeAttribute(html.slice(valueStart, valueEnd)), rawValue: html.slice(valueStart, valueEnd), valueStart, valueEnd, quote: delimiter, start: nameStart, end: position});
      }
    }
    const tag = {name, closing, start, end, attrs, raw: html.slice(start, end)};
    tags.push(tag);
    cursor = end;
    if (!closing && RAW_TEXT_TAGS.has(name)) {
      const close = new RegExp('</' + name + '\\b[^>]*>', 'ig');
      close.lastIndex = end;
      const closingTag = close.exec(html);
      tag.contentStart = end;
      tag.contentEnd = closingTag ? closingTag.index : html.length;
      cursor = tag.contentEnd;
    }
  }
  return tags;
}

export function localUrl(value) {
  return Boolean(value) && !value.startsWith('#') && !value.startsWith('?') && !value.startsWith('//') && !/^[a-z][a-z\d+.-]*:/i.test(value);
}

/** Make site-root URLs relative to this file and explicit directory targets. */
export function relativeUrl(value, relativeName, distRoot) {
  if (!localUrl(value)) return value;
  const split = value.search(/[?#]/);
  const pathname = split < 0 ? value : value.slice(0, split);
  const suffix = split < 0 ? '' : value.slice(split);
  const directory = path.posix.dirname(relativeName);
  const rooted = pathname.startsWith('/');
  let target = path.posix.normalize(rooted ? pathname.slice(1) : path.posix.join(directory, pathname));
  const targetOnDisk = path.resolve(distRoot, target);
  const inside = path.relative(path.resolve(distRoot), targetOnDisk);
  const isDirectory = inside !== '..' && !inside.startsWith('..' + path.sep) && fs.existsSync(targetOnDisk) && fs.statSync(targetOnDisk).isDirectory();
  const directoryUrl = pathname.endsWith('/') || pathname === '.' || pathname === '..' || isDirectory;
  if (directoryUrl) target = path.posix.join(target, 'index.html');
  if (!rooted && !directoryUrl) return value;
  const relative = path.posix.relative(directory, target) || 'index.html';
  return relative + suffix;
}

export function rewriteCss(css, relativeName, distRoot, rewrites = []) {
  return css.replace(/\/\*[\s\S]*?\*\/|\burl\(\s*("[^"\r\n]*"|'[^'\r\n]*'|[^)]*)\s*\)|@import\s+("[^"\r\n]*"|'[^'\r\n]*')/gi, (match, urlToken, importToken) => {
    if (match.startsWith('/*')) return match;
    const token = urlToken === undefined ? importToken : urlToken;
    if (token === undefined) return match;
    const trimmed = token.trim();
    const quote = trimmed[0] === '"' || trimmed[0] === "'" ? trimmed[0] : '';
    const url = quote ? trimmed.slice(1, -1) : trimmed;
    const target = relativeUrl(url, relativeName, distRoot);
    if (target === url) return match;
    rewrites.push({attribute: urlToken === undefined ? '@import' : 'css-url', from: url, to: target});
    return match.replace(trimmed, quote + target + quote);
  });
}

function rewriteSrcset(value, relativeName, distRoot, rewrites) {
  // Follow candidate boundaries instead of splitting every comma: data URLs
  // contain commas, and descriptor-less candidates may end in a comma.
  let cursor = 0;
  const replacements = [];
  while (cursor < value.length) {
    while (cursor < value.length && /[\s,]/.test(value[cursor])) cursor += 1;
    const start = cursor;
    while (cursor < value.length && !/\s/.test(value[cursor])) cursor += 1;
    let end = cursor;
    while (end > start && value[end - 1] === ',') end -= 1;
    const url = value.slice(start, end);
    if (url) {
      const target = relativeUrl(url, relativeName, distRoot);
      if (target !== url) { rewrites.push({attribute: 'srcset', from: url, to: target}); replacements.push({start, end, target}); }
    }
    if (end < cursor) continue;
    let parentheses = 0;
    while (cursor < value.length) {
      const char = value[cursor++];
      if (char === '(') parentheses += 1;
      else if (char === ')') parentheses = Math.max(0, parentheses - 1);
      else if (char === ',' && parentheses === 0) break;
    }
  }
  let output = value;
  replacements.reverse().forEach(change => { output = output.slice(0, change.start) + change.target + output.slice(change.end); });
  return output;
}

export function fileRuntime(relativeName) {
  const directory = path.posix.dirname(relativeName);
  const prefix = (path.posix.relative(directory, '.') || '.') + '/';
  const prefixLiteral = JSON.stringify(prefix).replace(/</g, '\\u003c');
  return '<script id="essmor-files" data-edition="' + GENERATOR + '">(()=>{"use strict";const base=document.baseURI||location.href,root=new URL(' + prefixLiteral + ',base);function urlFor(input){const value=String(input??"");if(!value||value[0]==="#"||value.startsWith("//")||/^[a-z][a-z\\d+.-]*:/i.test(value))return value;try{const rooted=value[0]==="/",url=new URL(rooted?value.slice(1):value,rooted?root:base);if(url.pathname.endsWith("/"))url.pathname+="index.html";return url.href}catch(_){return value}}window.ESSMOR_FILES=Object.freeze({version:1,root:root.href,urlFor})})();</script>';
}

export function transformHtml(html, relativeName, distRoot) {
  const tags = htmlTags(html);
  if (tags.some(tag => tag.name === 'script' && tag.attrs.some(attr => attr.name === 'id' && attr.value === 'essmor-files'))) throw new Error(`${relativeName}: input already contains the modular runtime; build from dist, not a prior export.`);
  const changes = [], rewrites = [];
  for (const tag of tags) {
    if (tag.closing) continue;
    const rel = tag.attrs.find(attr => attr.name === 'rel')?.value || '';
    for (const attr of tag.attrs) {
      if (attr.value === null) continue;
      let target = attr.value;
      if (URL_ATTRIBUTES.has(attr.name)) {
        if (tag.name === 'link' && /\b(?:canonical|alternate)\b/i.test(rel)) continue;
        target = relativeUrl(attr.value, relativeName, distRoot);
        if (target !== attr.value) rewrites.push({tag: tag.name, attribute: attr.name, from: attr.value, to: target});
      } else if (attr.name === 'srcset') target = rewriteSrcset(attr.value, relativeName, distRoot, rewrites);
      else if (attr.name === 'style') target = rewriteCss(attr.value, relativeName, distRoot, rewrites);
      if (target !== attr.value) changes.push({start: attr.valueStart, end: attr.valueEnd, value: encodeAttribute(target)});
    }
    if (tag.name === 'style' && tag.contentEnd !== undefined) {
      const source = html.slice(tag.contentStart, tag.contentEnd);
      const target = rewriteCss(source, relativeName, distRoot, rewrites);
      if (source !== target) changes.push({start: tag.contentStart, end: tag.contentEnd, value: target});
    }
  }
  const head = tags.find(tag => tag.name === 'head' && !tag.closing);
  if (!head) throw new Error(`${relativeName}: no head element available for the file resolver.`);
  const headClose = tags.find(tag => tag.name === 'head' && tag.closing);
  const charset = tags.find(tag => tag.name === 'meta' && tag.start >= head.end && (!headClose || tag.start < headClose.start) && tag.attrs.some(attr => attr.name === 'charset'));
  const insertAt = charset ? charset.end : head.end;
  changes.push({start: insertAt, end: insertAt, value: fileRuntime(relativeName)});
  let output = html;
  changes.sort((a, b) => b.start - a.start || b.end - a.end).forEach(change => { output = output.slice(0, change.start) + change.value + output.slice(change.end); });
  return {html: output, rewrites};
}

export function treeFiles(directory) {
  const files = [];
  function walk(current, prefix) {
    for (const item of fs.readdirSync(current, {withFileTypes: true}).sort((a, b) => a.name.localeCompare(b.name))) {
      const relative = prefix ? prefix + '/' + item.name : item.name;
      if (item.isSymbolicLink()) throw new Error(`Symbolic links are not exported: ${relative}`);
      if (item.isDirectory()) walk(path.join(current, item.name), relative);
      else if (item.isFile()) files.push(relative);
    }
  }
  walk(directory, '');
  return files;
}
export function sha256(bytes) { return crypto.createHash('sha256').update(bytes).digest('hex'); }

function guide(manifest) {
  return `ESSMOR · EDICIÓN MODULAR\n\nABRIR LA EXPERIENCIA\n1. Extraiga la carpeta completa del ZIP, si recibió un archivo comprimido.\n2. Abra index.html con doble clic en un navegador moderno.\n3. Explore los cuatro módulos desde el portafolio o abra directamente su HTML.\n\nARCHIVOS PRINCIPALES\nindex.html                         Portafolio en español\nen/index.html                      Portafolio en inglés\ndemos/operaciones.html             Analítica de producción\ndemos/almacen.html                 Inventario y almacén\ndemos/planta-3d.html                Planta industrial 3D\ndemos/finanzas.html                 Gestión financiera y evaluación de proyectos\nproyectos/<caso>/index.html         Casos en español\nen/projects/<caso>/index.html       Casos en inglés\ndemos/datos/                       Cuatro libros Excel de demostración\nassets/ e img/                     Estilos, lógica compartida e imágenes\n\nCONSERVAR LA CARPETA\nPuede mover o cambiar el nombre de la carpeta principal. Mantenga sus subcarpetas y archivos juntos; index.html utiliza recursos externos de esa misma carpeta. Cada demostración conserva sus datos base y su lógica. Esta edición separa los módulos y evita incrustar todas las aplicaciones dentro del archivo de entrada.\n\nIDIOMA Y NAVEGACIÓN\nLos enlaces llevan a archivos index.html explícitos y conservan secciones y parámetros. Finanzas acepta ?lang=en. Puede abrir las demostraciones en otra pestaña o volver al portafolio. La configuración conserva la carga diferida de módulos desde la interfaz.\n\nALOJAMIENTO ESTÁTICO\nPara alojarla en un servidor estático, copie el contenido completo de esta carpeta, sin cambiar su estructura. También funciona bajo una subcarpeta del dominio. No requiere un servidor para resolver rutas internas, ni una API de navegación. Los metadatos canonical y Open Graph conservan el dominio del build original; para otro dominio, cambie SITE_URL al compilar la fuente.\n\nRECURSOS CON CONEXIÓN\nLos datos de demostración están incluidos. Las fuentes web son opcionales y tienen alternativas del sistema. La primera importación de Excel descarga Pyodide y sus paquetes desde CDN; la exportación PDF de las demos operacionales conserva sus dependencias externas. Estas funciones requieren conexión cuando sus recursos no están en caché.\n\nALCANCE DE LA MEJORA\nEl archivo inicial pesa ${manifest.entryBytes.toLocaleString('es-CL')} bytes. Las cuatro aplicaciones están separadas y se solicitan mediante archivos ordinarios. Este peso no equivale a una medición de tiempos de carga, consumo de GPU o fotogramas por segundo.\n\nDATOS\nESS es una planta ficticia. Las cifras financieras son sintéticas, en millones de pesos chilenos; sus impuestos y tasas son supuestos ilustrativos. Los supuestos del simulador no alteran los datos históricos de la demostración.\n`;
}

export function exportModular({dist = path.join(ROOT, 'dist'), output = path.resolve(ROOT, '../modular')} = {}) {
  dist = path.resolve(dist); output = path.resolve(output);
  if (!fs.existsSync(path.join(dist, 'index.html'))) throw new Error(`Build missing: ${path.join(dist, 'index.html')}. Run the site build first.`);
  const inside = (parent, candidate) => { const relative = path.relative(parent, candidate); return relative === '' || (relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative)); };
  if (inside(output, ROOT) || inside(dist, output) || inside(output, dist)) throw new Error('Refusing to replace the source, build, or an ancestor with an export. Choose a separate output folder.');
  if (fs.existsSync(output) && fs.readdirSync(output).length) {
    let existing;
    try { existing = JSON.parse(fs.readFileSync(path.join(output, 'manifest-modular.json'), 'utf8')); } catch (_) {}
    if (existing?.generatedBy !== GENERATOR) throw new Error('The destination contains files not identified as a previous modular export. Choose an empty output folder.');
  }
  const parent = path.dirname(output);
  fs.mkdirSync(parent, {recursive: true});
  const staging = fs.mkdtempSync(path.join(parent, '.essmor-modular-'));
  let backup;
  try {
    const entries = [];
    for (const name of treeFiles(dist)) {
      const source = fs.readFileSync(path.join(dist, name));
      let bytes = source, rewrites = [];
      if (/\.html$/i.test(name)) { const transformed = transformHtml(source.toString('utf8'), name, dist); bytes = Buffer.from(transformed.html); rewrites = transformed.rewrites; }
      else if (/\.css$/i.test(name)) bytes = Buffer.from(rewriteCss(source.toString('utf8'), name, dist, rewrites));
      const destination = path.join(staging, name);
      fs.mkdirSync(path.dirname(destination), {recursive: true});
      fs.writeFileSync(destination, bytes);
      entries.push({path: name, sourceBytes: source.length, bytes: bytes.length, sourceSha256: sha256(source), sha256: sha256(bytes), mode: /\.html$/i.test(name) ? 'html-relative' : rewrites.length ? 'css-relative' : 'copied', rewrites});
    }
    const htmlFiles = entries.filter(entry => entry.path.endsWith('.html')).map(entry => entry.path);
    const manifest = {generatedBy: GENERATOR, version: 1, entry: 'index.html', entryBytes: entries.find(entry => entry.path === 'index.html').bytes, sourceEntryBytes: entries.find(entry => entry.path === 'index.html').sourceBytes, sourceTreeBytes: entries.reduce((total, entry) => total + entry.sourceBytes, 0), exportedResourceBytes: entries.reduce((total, entry) => total + entry.bytes, 0), htmlFiles, demos: htmlFiles.filter(name => /^demos\/[^/]+\.html$/.test(name)), files: entries};
    fs.writeFileSync(path.join(staging, 'manifest-modular.json'), JSON.stringify(manifest, null, 2) + '\n');
    fs.writeFileSync(path.join(staging, 'LEEME_MODULAR.txt'), guide(manifest));
    if (fs.existsSync(output)) { backup = output + '.previous-' + process.pid + '-' + Date.now(); fs.renameSync(output, backup); }
    try { fs.renameSync(staging, output); } catch (error) { if (backup) fs.renameSync(backup, output); throw error; }
    if (backup) fs.rmSync(backup, {recursive: true, force: true});
    return {ok: true, output, htmlFiles: manifest.htmlFiles.length, demos: manifest.demos.length, copiedResources: manifest.files.filter(entry => entry.mode === 'copied').length, files: manifest.files.length + 2, entryBytes: manifest.entryBytes, sourceTreeBytes: manifest.sourceTreeBytes, exportedResourceBytes: manifest.exportedResourceBytes};
  } finally {
    if (fs.existsSync(staging)) fs.rmSync(staging, {recursive: true, force: true});
  }
}

function main() {
  const args = process.argv.slice(2);
  let output, dist;
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === '--out' || arg === '--dest') { if (!args[index + 1]) throw new Error(`${arg} requires a path`); output = args[++index]; }
    else if (arg === '--dist') { if (!args[index + 1]) throw new Error('--dist requires a path'); dist = args[++index]; }
    else if (arg === '--json') continue;
    else if (arg === '--help') { console.log('node tools/modular.mjs [output-folder] [--dist build-folder]\nDefault output: ../modular relative to the source repository.'); return; }
    else if (arg.startsWith('-') || output) throw new Error(`Unknown argument: ${arg}`);
    else output = arg;
  }
  console.log(JSON.stringify(exportModular({...(output ? {output} : {}), ...(dist ? {dist} : {})})));
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main(); } catch (error) { console.error(JSON.stringify({ok: false, error: error.message})); process.exitCode = 1; }
}
