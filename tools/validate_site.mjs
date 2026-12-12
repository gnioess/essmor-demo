/** Bundle-runtime contract tests in an isolated VM. No browser or network.
 * Receives the actual emitted runtime and archive on stdin from validate_site.py.
 * DOM stand-ins cover routing/hydration contracts only, not layout or rendering.
 */
import fs from 'node:fs';
import vm from 'node:vm';

const input = JSON.parse(fs.readFileSync(0, 'utf8'));
const archive = JSON.parse(input.archive);
const demoFiles = Object.entries(archive.files)
  .filter(([name, entry]) => /^\/demos\/[^/]+\.html$/.test(name) && entry.mime.startsWith('text/html'))
  .map(([name]) => name);
const findings = [];
let checks = 0;
const check = (ok, kind, detail, severity = 'error') => {
  checks++;
  if (!ok) findings.push({severity, check: kind, detail});
};
const decode = text => text.replace(/&(?:amp|lt|gt|quot|apos|#39|#\d+|#x[\da-f]+);/gi, entity => {
  const plain = {'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&apos;':"'",'&#39;':"'"};
  return plain[entity] ?? String.fromCodePoint(entity.startsWith('&#x') ? parseInt(entity.slice(3), 16) : parseInt(entity.slice(2), 10));
});

function environment(initialHash = '') {
  const blobs = new Map();
  let nextBlob = 0, currentNodes = [];
  const globalHandlers = new Map(), documentHandlers = new Map(), timers = [];
  const location = {};
  const updateLocation = value => {
    const url = new URL(value, location.href || 'file:///offline/essmor-completo-pro.html');
    for (const key of ['href','hash','pathname','search','protocol','origin']) location[key] = url[key];
  };
  updateLocation('file:///offline/essmor-completo-pro.html' + initialHash);
  class BundleURL extends URL {
    static createObjectURL(blob) {
      const url = 'blob:fixture/' + (++nextBlob);
      blobs.set(url, blob);
      return url;
    }
  }
  const matches = (element, selector) => {
    const tag = selector.match(/^[a-z][a-z0-9-]*/i)?.[0];
    if (tag && element.tagName.toLowerCase() !== tag.toLowerCase()) return false;
    const cls = selector.match(/\.([\w-]+)/)?.[1];
    if (cls && !element.classList.contains(cls)) return false;
    const id = selector.match(/^#([\w-]+)/)?.[1];
    if (id && element.id !== id) return false;
    for (const match of selector.matchAll(/\[([^\]^=~|*\s]+)(\^?=)?["']?([^\]"']*)["']?\]/g)) {
      const value = element.getAttribute(match[1]);
      if (value === null) return false;
      if (match[2] === '=' && value !== match[3]) return false;
      if (match[2] === '^=' && !value.startsWith(match[3])) return false;
    }
    return true;
  };
  class Element {
    constructor(tag, attrs = {}, text = '') {
      this.tagName = tag.toUpperCase(); this.nodeType = 1;
      this.attrs = {...attrs}; this.textContent = text;
      this.originalHref = attrs.href;
      this.classList = {contains: cls => (this.attrs.class || '').split(/\s+/).includes(cls)};
      this.dataset = new Proxy({}, {
        get: (_, name) => this.attrs['data-' + String(name).replace(/[A-Z]/g, c => '-' + c.toLowerCase())],
        set: (_, name, value) => { this.attrs['data-' + String(name).replace(/[A-Z]/g, c => '-' + c.toLowerCase())] = String(value); return true; },
      });
    }
    getAttribute(name) { return this.attrs[name] ?? null; }
    setAttribute(name, value) { this.attrs[name] = String(value); }
    hasAttribute(name) { return Object.hasOwn(this.attrs, name); }
    get id() { return this.attrs.id || ''; }
    get href() { return this.attrs.href || ''; }
    set href(value) { this.attrs.href = String(value); }
    get target() { return this.attrs.target || ''; }
    get innerHTML() { return this._innerHTML || ''; }
    set innerHTML(value) { this._innerHTML = value; this.value = decode(value); }
    closest(selector) { return matches(this, selector) ? this : null; }
    focus() { this.focused = true; }
    scrollIntoView() { this.scrolled = true; }
  }
  const nodesFor = route => input.pages[route].map(n => new Element(n.tag, n.attrs, n.text));
  currentNodes = nodesFor('/');
  const metadata = new Element('meta', {name:'description'});
  const document = {
    title: decode(archive.pages['/'].title), documentElement:{lang:'es'},
    body: {className: archive.pages['/'].bodyClass, replaceChildren(...nodes) {currentNodes = nodes;}},
    querySelectorAll(selector) {return currentNodes.filter(n => matches(n, selector));},
    querySelector(selector) {return selector === 'meta[name="description"]' ? metadata : this.querySelectorAll(selector)[0] || null;},
    getElementById(id) {return id === 'essmor-archive' ? {textContent:input.archive} : currentNodes.find(n => n.id === id) || null;},
    createElement(tag) {return new Element(tag);},
    addEventListener(event, callback) {documentHandlers.set(event, [...documentHandlers.get(event) || [], callback]);},
  };
  class Parser {
    parseFromString(text) {
      const entry = Object.entries(archive.pages).find(([, page]) => text === '<body>' + page.body + '</body>');
      if (!entry) throw new Error('Runtime parsed markup that does not belong to an archived page.');
      return {body:{childNodes:nodesFor(entry[0])}};
    }
  }
  const states = [{state:null,url:location.href}]; let stateIndex = 0;
  const history = {
    get state() {return states[stateIndex].state;},
    replaceState(state, _, url) {if (url) updateLocation(url); states[stateIndex] = {state,url:location.href};},
    pushState(state, _, url) {updateLocation(url); states.splice(stateIndex + 1); states.push({state,url:location.href}); stateIndex++;},
    back() {if (stateIndex > 0) {stateIndex--;updateLocation(states[stateIndex].url); for (const listener of globalHandlers.get('popstate') || []) listener({});}},
  };
  const context = {
    atob, Blob, Uint8Array, TextEncoder, TextDecoder, URL:BundleURL, DOMParser:Parser,
    document, location, history, matchMedia:() => ({matches:false}),
    addEventListener(event, handler) {globalHandlers.set(event, [...globalHandlers.get(event) || [], handler]);},
    setTimeout(callback) {timers.push(callback);return timers.length;},
    requestAnimationFrame(callback) {callback();return 1;},
    scrollTo() {}, initEssmor() {}, disposeEssmor() {},
  };
  context.window = context;
  vm.createContext(context);
  new vm.Script(input.runtime, {filename:'portable-runtime-from-deliverable.js'}).runInContext(context, {timeout:10000});
  for (const callback of timers.splice(0)) callback();
  return {context, blobs, document, history, api:context.ESSMOR_BUNDLE, nodes:() => currentNodes, click(element, overrides = {}) {
    const event = {target:element,defaultPrevented:false,preventDefault(){this.defaultPrevented=true;},...overrides};
    for (const listener of documentHandlers.get('click') || []) listener(event);
    return event;
  }};
}

try {
  const env = environment();
  check(Boolean(env.api), 'bundle-runtime', 'Runtime did not expose its public bundle API.');
  env.api.navigate('/en/');
  check(env.document.documentElement.lang === 'en', 'bundle-history', 'Language switch did not update the document language.');
  env.api.navigate('/en/projects/almacen/');
  env.history.back();
  check(env.document.title === decode(archive.pages['/en/'].title), 'bundle-history', 'First history Back did not restore the English homepage.');
  env.history.back();
  check(env.document.documentElement.lang === 'es' && env.document.title === decode(archive.pages['/'].title), 'bundle-history', 'Back to the original unfragmented file did not restore the Spanish homepage.');
  let fallbackFailures = [];
  for (const [route, page] of Object.entries(archive.pages)) {
    env.api.navigate(route, '', false);
    check(env.document.documentElement.lang === page.lang && env.document.title === decode(page.title), 'bundle-routes', `Route ${route} did not restore its language and title.`);
    check(env.document.body.className === page.bodyClass, 'bundle-routes', `Route ${route} did not restore its body class.`);
    const configNode = env.document.getElementById('essmor-config');
    check(Boolean(configNode) && JSON.parse(configNode.textContent).lang === page.lang, 'bundle-routes', `Route ${route} did not retain its executable configuration.`);
    for (const node of env.nodes().filter(n => n.tagName === 'A' && n.originalHref)) {
      const original = node.originalHref;
      if (node.classList.contains('js-demo')) {
        if (!node.href.startsWith('blob:')) fallbackFailures.push(`${route}: demo ${original}`);
      } else if (original.startsWith('/') && archive.pages[original.split('#')[0]]) {
        const url = new URL(node.href, env.context.location.href);
        const expected = original.split('#')[0];
        if (url.protocol !== 'file:' || !url.hash.startsWith('#%2F') || decodeURIComponent(url.hash.slice(1).split('::')[0]) !== expected) fallbackFailures.push(`${route}: route ${original}`);
      }
    }
  }
  check(fallbackFailures.length === 0, 'bundle-native-navigation', `${fallbackFailures.length} anchors lack native portable targets for modifier/new-tab navigation: ${fallbackFailures.slice(0,5).join('; ')}`, 'warning');
  for (const route of Object.keys(archive.pages)) {
    const fresh = environment('#' + encodeURIComponent(route));
    check(fresh.document.documentElement.lang === archive.pages[route].lang && fresh.document.title === decode(archive.pages[route].title), 'bundle-deep-links', `Fresh encoded link ${route} did not load the intended page.`);
  }
  const demoUrls = ['/demos/planta-3d.html?hero=1', ...demoFiles.map(name => name + '?lang=en')];
  const bridgeLinks = demoFiles.flatMap(name => {
    const slug = name.split('/').pop().replace(/\.html$/, '');
    return [name, name.slice(1), slug + '.html'].map(href => [href, 'essmor:open', slug]);
  });
  bridgeLinks.push(['index.html#trabajo','essmor:close',undefined]);
  for (const inputUrl of demoUrls) {
    const blobUrl = env.api.urlFor(inputUrl), blob = env.blobs.get(blobUrl);
    check(Boolean(blob) && blob.type.startsWith('text/html'), 'bundle-blob', `Missing HTML Blob for ${inputUrl}.`);
    check(blobUrl === env.api.urlFor(inputUrl), 'bundle-cache', `Identical query did not reuse the existing Blob for ${inputUrl}.`);
    const html = await blob.text();
    const queryStart = html.indexOf('<script>window.ESSMOR_QUERY'), queryEnd = html.indexOf('</script>', queryStart);
    const bridgeStart = html.lastIndexOf('<script>document.addEventListener("click"'), bridgeEnd = html.indexOf('</script>', bridgeStart);
    check(queryStart >= 0 && queryEnd > queryStart, 'bundle-query', `Missing or malformed query injection in ${inputUrl}.`);
    const queryContext = {window:{}};
    vm.createContext(queryContext);
    new vm.Script(html.slice(queryStart + 8, queryEnd)).runInContext(queryContext);
    check(queryContext.window.ESSMOR_QUERY === inputUrl.slice(inputUrl.indexOf('?')), 'bundle-query', `The Blob lost its query in ${inputUrl}.`);
    check(queryContext.window.ESSMOR_HOME.startsWith('file:///offline/essmor-completo-pro.html'), 'bundle-query', 'Standalone home reference was not preserved.');
    check(bridgeStart > queryEnd && bridgeEnd > bridgeStart && html.slice(bridgeEnd + 9).trim().startsWith('</body>'), 'bundle-bridge', `Bridge is not immediately before the final body closure in ${inputUrl}.`);
    let handler; const messages = [];
    const bridgeContext = {document:{addEventListener(_,callback){handler=callback;}},parent:{postMessage(message){messages.push(message);}}};
    bridgeContext.window = bridgeContext;vm.createContext(bridgeContext);
    new vm.Script(html.slice(bridgeStart + 8, bridgeEnd)).runInContext(bridgeContext);
    for (const [href, type, demo] of bridgeLinks) {
      messages.length = 0; const a = {getAttribute(){return href;}};
      handler({target:{closest(){return a;}},preventDefault(){}});
      check(messages.length === 1 && messages[0].type === type && messages[0].demo === demo, 'bundle-bridge', `Emitted link bridge failed for ${href}.`);
    }
    messages.length = 0;
    const modifiedLink = {getAttribute(){return demoFiles.at(-1);}};
    let prevented = false;
    handler({target:{closest(){return modifiedLink;}},ctrlKey:true,preventDefault(){prevented=true;}});
    check(messages.length === 0 && !prevented, 'bundle-bridge', `The bridge must preserve modified/native navigation from ${inputUrl}.`);
  }
  for (const [name, entry] of Object.entries(archive.files).filter(([name]) => name.endsWith('.xlsx'))) {
    const blob = env.blobs.get(env.api.urlFor(name));
    const bytes = new Uint8Array(await blob.arrayBuffer());
    check(blob.type === entry.mime && bytes[0] === 0x50 && bytes[1] === 0x4b, 'bundle-download', `Download ${name} lost its XLSX MIME or ZIP header.`);
  }
} catch (error) {
  findings.push({severity:'error',check:'bundle-runtime',detail:error.stack});
}
console.log(JSON.stringify({checks,findings,scope:'Actual emitted bundle runtime in a DOM stand-in; no layout, browser or site.js interaction certification.'}));
