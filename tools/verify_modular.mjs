#!/usr/bin/env node
/** Verify the emitted multi-file edition using filesystem and real runtime VM checks.
 * No browser, preview server or network. Reads the current dist as the control.
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {ROOT, GENERATOR, URL_ATTRIBUTES, decodeAttribute, htmlTags, treeFiles, sha256, transformHtml} from './modular.mjs';

const DEMOS = ['operaciones', 'almacen', 'planta-3d', 'finanzas'];
const args = process.argv.slice(2);
let output = path.resolve(ROOT, '../modular'), dist = path.join(ROOT, 'dist'), bundle, reportFile;
for (let index = 0; index < args.length; index += 1) {
  const arg = args[index];
  if (['--out', '--dest', '--dist', '--bundle', '--report'].includes(arg)) {
    if (!args[index + 1]) throw new Error(`${arg} requires a path`);
    const value = path.resolve(args[++index]);
    if (arg === '--dist') dist = value;
    else if (arg === '--bundle') bundle = value;
    else if (arg === '--report') reportFile = value;
    else output = value;
  } else if (arg === '--json') {
    // --json prints the complete report and persists it at the conventional path.
    reportFile ||= path.join(ROOT, 'docs/verificacion-modular.json');
  } else if (arg === '--help') {
    console.log('node tools/verify_modular.mjs [output-folder] [--dist build-folder] [--bundle standalone.html] [--json] [--report report.json]');
    process.exit(0);
  } else if (arg.startsWith('-')) throw new Error(`Unknown argument: ${arg}`);
  else output = path.resolve(arg);
}

let checks = 0;
const findings = [], groups = [];
const stats = {htmlFiles: 0, demos: 0, localReferences: 0, externalReferences: 0, nativeLinks: 0, runtimeCases: 0, copiedResources: 0, preservedScriptBlocks: 0};
function check(ok, kind, detail) { checks += 1; if (!ok) findings.push({kind, detail}); }
function equal(actual, expected, kind, detail) { check(actual === expected, kind, detail + (actual === expected ? '' : ` (expected ${expected}; received ${actual})`)); }
function group(name, callback) {
  const before = checks, failures = findings.length;
  try { callback(); } catch (error) { findings.push({kind: name, detail: error.stack || error.message}); }
  groups.push({name, checks: checks - before, ok: findings.length === failures});
}
function attribute(tag, name) { return tag.attrs.find(attr => attr.name === name)?.value ?? null; }
function scriptById(html, id) { return htmlTags(html).find(tag => tag.name === 'script' && !tag.closing && attribute(tag, 'id') === id); }
function scriptContent(html, tag) { return html.slice(tag.contentStart, tag.contentEnd); }
function removeRuntime(html) { return html.replace(/<script\b[^>]*\bid="essmor-files"[^>]*>[\s\S]*?<\/script>/i, ''); }
function external(value) { return /^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(value); }
const textCache = new Map(), tagCache = new Map();
function read(relative, directory = output) { const filename = path.join(directory, relative); if (!textCache.has(filename)) textCache.set(filename, fs.readFileSync(filename, 'utf8')); return textCache.get(filename); }
function tagsFor(relative, directory = output) { const filename = path.join(directory, relative); if (!tagCache.has(filename)) tagCache.set(filename, htmlTags(read(relative, directory))); return tagCache.get(filename); }
function inside(parent, candidate) { const relative = path.relative(parent, candidate); return relative === '' || (relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative)); }
function parseSrcset(value) {
  return value.split(/,\s+/).map(candidate => candidate.trim().split(/\s+/)[0].replace(/,$/, '')).filter(Boolean);
}
function cssReferences(text) {
  const values = [];
  const pattern = /\/\*[\s\S]*?\*\/|\burl\(\s*(?:"([^"\r\n]*)"|'([^'\r\n]*)'|([^)]*))\s*\)|@import\s+(?:"([^"\r\n]*)"|'([^'\r\n]*)')/gi;
  for (const match of text.matchAll(pattern)) {
    if (match[0].startsWith('/*')) continue;
    const value = [match[1], match[2], match[3], match[4], match[5]].find(item => item !== undefined);
    if (value !== undefined) values.push(value.trim());
  }
  return values;
}

function checkReference(value, relative, kind) {
  if (!value) return;
  if (external(value)) { stats.externalReferences += 1; check(!value.startsWith('file:'), 'fixed-file-path', `${relative}: ${kind} hardcodes a local filesystem URL`); return; }
  stats.localReferences += 1;
  check(!value.startsWith('/'), 'root-relative-resource', `${relative}: ${kind} still points at host/filesystem root: ${value}`);
  const url = new URL(value, pathToFileURL(path.join(output, relative)));
  const target = fileURLToPath(url);
  check(inside(output, target), 'resource-outside-package', `${relative}: ${value} escapes the modular folder`);
  if (!inside(output, target)) return;
  check(fs.existsSync(target) && fs.statSync(target).isFile(), 'missing-local-file', `${relative}: ${kind} → ${value}`);
  if (!fs.existsSync(target) || !fs.statSync(target).isFile()) return;
  if (kind === 'a.href') stats.nativeLinks += 1;
  if (url.hash && /\.html$/i.test(target)) {
    const anchor = decodeURIComponent(url.hash.slice(1));
    const targetRelative = path.relative(output, target).split(path.sep).join('/');
    check(tagsFor(targetRelative).some(tag => attribute(tag, 'id') === anchor || attribute(tag, 'name') === anchor), 'missing-fragment', `${relative}: ${value} has no destination anchor`);
  }
}

let manifest, sourceFiles = [], outputFiles = [], htmlFiles = [];
group('Export inventory and independent file hashes', () => {
  manifest = JSON.parse(fs.readFileSync(path.join(output, 'manifest-modular.json'), 'utf8'));
  equal(manifest.generatedBy, GENERATOR, 'manifest', 'Generator identity');
  sourceFiles = treeFiles(dist); outputFiles = treeFiles(output);
  htmlFiles = sourceFiles.filter(name => name.endsWith('.html'));
  stats.htmlFiles = htmlFiles.length;
  equal(outputFiles.length, sourceFiles.length + 2, 'inventory', 'Source files plus guide and manifest');
  equal(manifest.files.length, sourceFiles.length, 'inventory', 'Every source file has one manifest record');
  for (const name of sourceFiles) {
    const original = fs.readFileSync(path.join(dist, name));
    const copyExists = fs.existsSync(path.join(output, name));
    check(copyExists, 'copied-file', `${name} is present`);
    if (!copyExists) continue;
    const copied = fs.readFileSync(path.join(output, name));
    const record = manifest.files.find(item => item.path === name);
    check(Boolean(record), 'manifest-entry', name);
    if (!record) continue;
    equal(sha256(original), record.sourceSha256, 'source-sha256', `${name}: manifest controls the current build`);
    equal(sha256(copied), record.sha256, 'export-sha256', `${name}: exported bytes match manifest`);
    equal(copied.length, record.bytes, 'export-size', name);
    if (record.mode === 'copied') { stats.copiedResources += 1; equal(sha256(copied), sha256(original), 'exact-resource-copy', name); }
  }
  check(fs.existsSync(path.join(output, 'LEEME_MODULAR.txt')), 'guide', 'Opening and hosting instructions are included');
  const requiredRoutes = ['index.html', 'en/index.html', ...DEMOS.flatMap(slug => [`proyectos/${slug}/index.html`, `en/projects/${slug}/index.html`, `demos/${slug}.html`])];
  for (const route of requiredRoutes) check(htmlFiles.includes(route), 'required-route', route);
  equal(manifest.demos.length, 4, 'demo-count', 'Four standalone demo files');
  stats.demos = manifest.demos.length;
});

group('All actual HTML attributes, native navigation, fragments and CSS resources', () => {
  for (const name of htmlFiles) {
    const html = read(name);
    const tags = tagsFor(name);
    for (const tag of tags) {
      if (tag.closing) continue;
      for (const attr of tag.attrs) {
        if (attr.value === null) continue;
        if (URL_ATTRIBUTES.has(attr.name)) checkReference(attr.value, name, `${tag.name}.${attr.name}`);
        else if (attr.name === 'srcset') for (const candidate of parseSrcset(attr.value)) checkReference(candidate, name, `${tag.name}.srcset`);
        else if (attr.name === 'style') for (const candidate of cssReferences(attr.value)) checkReference(candidate, name, `${tag.name}.style`);
      }
      if (tag.name === 'style') for (const candidate of cssReferences(scriptContent(html, tag))) checkReference(candidate, name, 'style.url');
    }
    const originalTags = tagsFor(name, dist);
    const canonical = collection => collection.filter(tag => tag.name === 'link' && /\b(?:canonical|alternate)\b/i.test(attribute(tag, 'rel') || '')).map(tag => attribute(tag, 'href'));
    equal(JSON.stringify(canonical(tags)), JSON.stringify(canonical(originalTags)), 'canonical-preserved', name);
    const openGraph = collection => collection.filter(tag => tag.name === 'meta' && /^(?:og:|twitter:)/.test(attribute(tag, 'property') || attribute(tag, 'name') || '')).map(tag => tag.raw);
    equal(JSON.stringify(openGraph(tags)), JSON.stringify(openGraph(originalTags)), 'open-graph-preserved', name);
    const charset = tags.find(tag => tag.name === 'meta' && tag.attrs.some(attr => attr.name === 'charset'));
    check(!charset || charset.start < 1024, 'charset-position', `${name}: encoding declaration remains early`);
  }
  for (const name of sourceFiles.filter(file => file.endsWith('.css'))) for (const candidate of cssReferences(read(name))) checkReference(candidate, name, 'css.url');
});

group('Runtime resolver under file, server root and hosted subfolders', () => {
  const roots = ['file:///Users/Demo/Portafolio%20ESSMOR/', 'https://example.test/', 'https://example.test/portfolio/essmor/'];
  for (const name of htmlFiles) {
    const html = read(name), runtimeTag = scriptById(html, 'essmor-files');
    check(Boolean(runtimeTag), 'runtime-present', name);
    if (!runtimeTag) continue;
    const source = scriptContent(html, runtimeTag);
    check(!/\b(?:fetch|XMLHttpRequest|Blob|atob)\s*\(|createObjectURL|ESSMOR_BUNDLE/.test(source), 'runtime-no-payloads', `${name}: file resolver does not fetch or build payload URLs`);
    const headEnd = tagsFor(name).find(tag => tag.name === 'head' && tag.closing);
    check(headEnd && runtimeTag.end < headEnd.start, 'runtime-order', `${name}: resolver is defined in the head before body/application initialization`);
    // Retained demos have an early theme-only script before their charset.
    // Preserve it and the encoding declaration; the resolver must precede its
    // consumers, not reorder unrelated legacy initialization.
    for (const consumer of tagsFor(name).filter(tag => tag.name === 'script' && !tag.closing && /(?:^|\/)site\.js(?:[?#]|$)/.test(attribute(tag, 'src') || ''))) check(runtimeTag.end < consumer.start, 'runtime-before-consumer', `${name}: resolver precedes site.js`);
    for (const root of roots) {
      const variants = [new URL(name, root).href];
      if (name.endsWith('index.html') && root.startsWith('https:')) variants.push(new URL(name.slice(0, -'index.html'.length), root).href);
      for (const base of variants) {
        const context = {URL, document: {baseURI: base}, location: new URL(base)}; context.window = context;
        vm.createContext(context); new vm.Script(source, {filename: `${name}:essmor-files`}).runInContext(context, {timeout: 1000});
        const api = context.ESSMOR_FILES;
        check(Boolean(api && typeof api.urlFor === 'function'), 'runtime-api', `${name}: ${base}`);
        if (!api) continue;
        equal(api.root, root, 'runtime-root', `${name}: movable folder/subfolder origin`);
        const samples = [
          ['/', 'index.html'], ['/en/', 'en/index.html'],
          ['/proyectos/finanzas/?theme=dark#main', 'proyectos/finanzas/index.html?theme=dark#main'],
          ['/en/projects/finanzas/?lang=en#main', 'en/projects/finanzas/index.html?lang=en#main'],
          ['/demos/planta-3d.html?hero=1&lang=en#machine', 'demos/planta-3d.html?hero=1&lang=en#machine'],
          ['/demos/finanzas.html?lang=en#investment', 'demos/finanzas.html?lang=en#investment'],
          ['/demos/datos/BD_REPORTE_OPERACIONES.xlsx?download=1#sample', 'demos/datos/BD_REPORTE_OPERACIONES.xlsx?download=1#sample']
        ];
        for (const [input, expected] of samples) { equal(api.urlFor(input), new URL(expected, root).href, 'runtime-resolution', `${name}: ${input}`); stats.runtimeCases += 1; }
        equal(api.urlFor('finanzas.html?lang=en#main'), new URL('finanzas.html?lang=en#main', base).href, 'relative-runtime', `${name}: document-relative files`);
        equal(api.urlFor('?lang=en#main'), new URL('?lang=en#main', base).href.replace(/\/(?=\?)/, '/index.html'), 'query-runtime', `${name}: query-only navigation`);
        for (const value of ['#main', 'https://external.test/a?x=1#b', 'mailto:user@example.test', '//cdn.example.test/font.css', 'blob:existing-application-resource', 'data:application/json,%7B%7D']) equal(api.urlFor(value), value, 'external-preserved', `${name}: ${value}`);
        const configTag = scriptById(html, 'essmor-config');
        if (configTag) {
          const config = JSON.parse(scriptContent(html, configTag));
          equal(Object.keys(config.demos).sort().join(','), DEMOS.slice().sort().join(','), 'configured-demos', name);
          for (const slug of DEMOS) {
            const query = config.lang === 'en' ? '?lang=en' : '';
            equal(api.urlFor(config.demos[slug].url + query), new URL(`demos/${slug}.html${query}`, root).href, 'configured-demo-resolution', `${name}: ${slug}`);
          }
          const home = config.lang === 'en' ? 'en/index.html#trabajo' : 'index.html#trabajo';
          equal(api.urlFor(config.home + '#trabajo'), new URL(home, root).href, 'configured-home-resolution', name);
        }
      }
    }
  }
  const siteJs = read('assets/site.js');
  check(/ESSMOR_FILES\?\.urlFor\(url\)/.test(siteJs), 'site-adapter-integration', 'Emitted site.js uses the modular resolver after the integral resolver');
});

group('Demo source, canonical datasets and downloadable workbook integrity', () => {
  for (const slug of DEMOS) {
    const name = `demos/${slug}.html`;
    const original = read(name, dist), copied = removeRuntime(read(name));
    const record = manifest.files.find(item => item.path === name);
    if (record.rewrites.length === 0) equal(sha256(Buffer.from(copied)), sha256(Buffer.from(original)), 'demo-exact-content', `${slug}: only the small file resolver was added`);
    const scripts = html => htmlTags(html).filter(tag => tag.name === 'script' && !tag.closing).map(tag => ({attrs: tag.raw, body: scriptContent(html, tag)}));
    const before = scripts(original), after = scripts(copied);
    equal(after.length, before.length, 'script-block-count', slug);
    for (let index = 0; index < before.length; index += 1) {
      if (!after[index]) continue;
      equal(sha256(Buffer.from(after[index].body)), sha256(Buffer.from(before[index].body)), 'demo-script-byte-integrity', `${slug}: script block ${index}`);
      stats.preservedScriptBlocks += 1;
    }
  }
  for (const name of sourceFiles.filter(file => file.endsWith('.xlsx'))) {
    const bytes = fs.readFileSync(path.join(output, name));
    const canonical = fs.readFileSync(path.join(ROOT, 'public', name));
    equal(sha256(bytes), sha256(canonical), 'canonical-workbook', name);
    check(bytes[0] === 0x50 && bytes[1] === 0x4b, 'xlsx-zip-signature', name);
  }
  equal(sourceFiles.filter(file => file.endsWith('.xlsx')).length, 4, 'workbook-count', 'Four original sample workbooks');
  equal(sha256(fs.readFileSync(path.join(output, 'data/showcase.json'))), sha256(fs.readFileSync(path.join(ROOT, 'public/data/showcase.json'))), 'canonical-showcase', 'Shared operational summary');
  const financialHtml = read('demos/finanzas.html'), dataTag = scriptById(financialHtml, 'finance-data');
  check(Boolean(dataTag), 'canonical-finance-data', 'Financial data remain embedded in their own module');
  if (dataTag) equal(JSON.stringify(JSON.parse(scriptContent(financialHtml, dataTag))), JSON.stringify(JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/finanzas/data.json'), 'utf8'))), 'canonical-finance-data', 'Financial JSON equals the canonical synthetic dataset');
  const financeLinks = tagsFor('demos/finanzas.html').filter(tag => tag.name === 'a' && tag.attrs.some(attr => attr.name === 'data-home-link'));
  check(financeLinks.length >= 2, 'finance-return-links', 'Financial brand and return control have native file targets');
  for (const link of financeLinks) equal(new URL(attribute(link, 'href'), pathToFileURL(path.join(output, 'demos/finanzas.html'))).href, pathToFileURL(path.join(output, 'index.html')).href + '#trabajo', 'finance-return-target', 'Financial return targets the local entry point');
  check(financialHtml.includes('../en/index.html#trabajo'), 'finance-english-return', 'Financial language switch retains an explicit English file target');
});

group('Small initial document and separation of applications', () => {
  const index = read('index.html');
  const tags = tagsFor('index.html');
  equal(Buffer.byteLength(index), manifest.entryBytes, 'entry-size', 'Initial document byte count');
  check(manifest.entryBytes < 150000, 'small-entry-file', 'Entry HTML stays below 150 kB');
  check(!/id=["']essmor-archive["']/.test(index), 'no-integral-archive', 'No combined HTML/data archive in index');
  check(!/data:[^\s"'<>]*;base64,/i.test(index), 'no-base64-entry', 'No base64 application payload in index');
  check(!tags.some(tag => tag.name === 'iframe' && (attribute(tag, 'srcdoc') !== null || /^(?:data|blob):/i.test(attribute(tag, 'src') || ''))), 'native-iframe-resources', 'No embedded HTML iframe payload at entry');
  const sourceScripts = tags.filter(tag => tag.name === 'script' && attribute(tag, 'src'));
  check(sourceScripts.some(tag => attribute(tag, 'src') === 'assets/site.js'), 'separate-site-logic', 'Site behavior stays in an ordinary JS asset');
  check(!index.includes('function exposeFinanceModel'), 'finance-separate', 'Financial model is loaded only with its separate demo');
  check(!index.includes('three.js') && !index.includes('THREE.REVISION'), 'three-separate', 'Three.js is not duplicated into entry HTML');
  if (bundle) {
    check(fs.existsSync(bundle), 'bundle-comparison', 'Comparison integral HTML exists');
    if (fs.existsSync(bundle)) {
      const bytes = fs.statSync(bundle).size;
      stats.integralHtmlBytes = bytes;
      stats.entryReductionVsIntegralPct = (1 - manifest.entryBytes / bytes) * 100;
      check(bytes > manifest.entryBytes, 'entry-reduction', 'Modular entry is smaller than the supplied integral file');
      const archived = scriptById(fs.readFileSync(bundle, 'utf8'), 'essmor-archive');
      check(Boolean(archived), 'integral-comparison-type', 'The comparison file is an integral edition');
    }
  }
});

group('Rewriter edge cases: raw scripts, query/hash and folder destinations', () => {
  const fixture = '<!doctype html><html><head><meta charset="utf-8"><link rel="canonical" href="https://example.test/a/"><style>.x{background:url(/img/og.png?x=1#p)}/* url(/leave-comment) */</style></head><body><a href="/#trabajo">Home</a><a href="/en/?lang=en&amp;x=1#main">EN</a><img src="/img/og.png?x=1&amp;y=2#p"><iframe data-src="/demos/finanzas.html?lang=en#investment"></iframe><script>const raw=\'<a href="/do-not-rewrite/">embedded source</a>\';</script></body></html>';
  const transformed = transformHtml(fixture, 'en/projects/finanzas/index.html', dist).html;
  const tags = htmlTags(transformed);
  equal(attribute(tags.find(tag => tag.name === 'a'), 'href'), '../../../index.html#trabajo', 'fixture-home', 'Deep route back to explicit root index');
  equal(attribute(tags.filter(tag => tag.name === 'a' && !tag.closing)[1], 'href'), '../../index.html?lang=en&x=1#main', 'fixture-query-hash', 'Preserve HTML-encoded query and fragment');
  equal(attribute(tags.find(tag => tag.name === 'img'), 'src'), '../../../img/og.png?x=1&y=2#p', 'fixture-image', 'Image query/hash');
  equal(attribute(tags.find(tag => tag.name === 'iframe'), 'data-src'), '../../../demos/finanzas.html?lang=en#investment', 'fixture-lazy-demo', 'Deferred demo URL');
  check(transformed.includes('const raw=\'<a href="/do-not-rewrite/">embedded source</a>\''), 'fixture-raw-script', 'HTML-looking code inside scripts is not rewritten');
  check(transformed.includes('url(../../../img/og.png?x=1#p)'), 'fixture-style-url', 'Only actual CSS resource URLs are rewritten');
  check(transformed.includes('/* url(/leave-comment) */'), 'fixture-style-comment', 'CSS comments remain unchanged');
  equal(attribute(tags.find(tag => tag.name === 'link'), 'href'), 'https://example.test/a/', 'fixture-canonical', 'Absolute canonical URL is preserved');
  equal(decodeAttribute('x?a=1&amp;b=2&#35;p'), 'x?a=1&b=2#p', 'fixture-html-entities', 'URL entity decoding');
  const responsive = '<html><head><meta charset="utf-8"></head><body><img srcset="/img/og.jpg, /img/og.png 2x"><img srcset="data:image/png;base64,AAAA 1x, /img/og.png 2x"></body></html>';
  const rewritten = htmlTags(transformHtml(responsive, 'proyectos/finanzas/index.html', dist).html).filter(tag => tag.name === 'img');
  equal(attribute(rewritten[0], 'srcset'), '../../img/og.jpg, ../../img/og.png 2x', 'fixture-srcset', 'Each responsive image candidate is rewritten');
  equal(attribute(rewritten[1], 'srcset'), 'data:image/png;base64,AAAA 1x, ../../img/og.png 2x', 'fixture-srcset-data', 'Existing data URL is preserved while the separate local candidate is rewritten');
});

const report = {
  ok: findings.length === 0, checks, groups, output,
  stats: {...stats, entryHtmlBytes: manifest?.entryBytes ?? null, sourceBuildBytes: manifest?.sourceTreeBytes ?? null, exportedResourceBytes: manifest?.exportedResourceBytes ?? null},
  findings,
  scope: 'Actual emitted HTML and resource files; file resolver executed in Node VM under file: and HTTP(S) paths, including nested hosting folders. No browser, preview server, network or visual/performance certification.',
  limitations: ['Initial HTML size is measured; rendering time, GPU load and frame rate are not measured.', 'Existing Pyodide/operational PDF CDN dependencies are preserved; no new dependency is introduced by modular navigation.']
};
if (reportFile) { fs.mkdirSync(path.dirname(reportFile), {recursive: true}); fs.writeFileSync(reportFile, JSON.stringify(report, null, 2) + '\n'); }
console.log(JSON.stringify(args.includes('--json') ? report : {ok: report.ok, checks, groups: groups.length, ...report.stats, failures: findings.length, findings: findings.slice(0, 12), ...(reportFile ? {report: reportFile} : {})}));
if (!report.ok) process.exitCode = 1;
