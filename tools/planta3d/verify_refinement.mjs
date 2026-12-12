/* Verificación sin navegador del motor real y de Three r160 distribuido.
 * No mide GPU, FPS ni apariencia. El renderer sustituido sólo permite recorrer
 * inicialización, proyección, cámara, estado y lifecycle sin un contexto WebGL.
 * Uso: node tools/planta3d/verify_refinement.mjs [motor-anterior.js]
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const engine = fs.readFileSync(path.join(here, 'engine.js'), 'utf8');
const vendor = fs.readFileSync(path.join(here, '../vendor/three.min.js'), 'utf8');
const template = fs.readFileSync(path.join(here, 'template.html'), 'utf8');
let checks = 0;
const check = (value, message) => { assert.ok(value, message); checks++; };
const close = (a, b, epsilon = 1e-8) => Math.abs(a - b) <= epsilon;
const clean = value => JSON.parse(JSON.stringify(value));

function fixture(source = engine, { hero = false, line = false, reduced = false } = {}) {
  let now = 10000, rafId = 0;
  const nodes = new Map(), events = new Map(), rafs = new Map(), messages = [];
  class Node {
    constructor(name = '') {
      this.name = name; this.dataset = {}; this.style = {}; this.attrs = new Map(); this.events = new Map(); this.children = [];
      this.clientWidth = 1200; this.clientHeight = 680; this.tabIndex = -1;
      const set = new Set();
      this.classList = { add: (...items) => items.forEach(x => set.add(x)), remove: (...items) => items.forEach(x => set.delete(x)), contains: x => set.has(x), toggle: (x, value = !set.has(x)) => { value ? set.add(x) : set.delete(x); return value; } };
    }
    addEventListener(name, callback) { this.events.set(name, callback); }
    setAttribute(name, value) { this.attrs.set(name, String(value)); }
    getAttribute(name) { return this.attrs.get(name); }
    removeAttribute(name) { this.attrs.delete(name); }
    appendChild(child) { this.children.push(child); child.parentElement = this; return child; }
    querySelector(selector) { return node(this.name + ':' + selector); }
    querySelectorAll() { return []; }
    closest() { return null; }
    focus() {}
    setPointerCapture() {}
    getBoundingClientRect() { return { x: 0, y: 0, left: 0, top: 0, width: this.clientWidth, height: this.clientHeight }; }
    getContext() { return new Proxy({}, { get: (obj, key) => obj[key] || (() => {}), set: (obj, key, value) => { obj[key] = value; return true; } }); }
    animate() { return { cancel() {} }; }
    getAnimations() { return []; }
    toDataURL() { return 'data:image/png;base64,verification-stub'; }
    insertAdjacentHTML() {}
    click() { this.events.get('click')?.({ target: this }); this.onclick?.({ target: this }); }
  }
  function node(id) { if (!nodes.has(id)) nodes.set(id, new Node(id)); return nodes.get(id); }
  for (const match of template.matchAll(/\bid="([^"]+)"/g)) node(match[1]);
  const document = { hidden: false, readyState: 'loading', documentElement: node('html'), body: node('body'), getElementById: node, querySelector: node, querySelectorAll: () => [], createElement: name => new Node(name), addEventListener: (name, callback) => events.set('document:' + name, callback), createTreeWalker: () => ({ nextNode: () => false }) };
  const preference = { matches: reduced, addEventListener: (name, fn) => events.set('motion:' + name, fn) };
  const ctx = { console: { warn() {}, error: (...args) => { throw new Error(args.join(' ')); }, log() {} }, document, NodeFilter: { SHOW_TEXT: 4 }, URLSearchParams, location: { origin: 'https://essmor.test', search: hero ? '?hero=1&lang=es' : '' }, innerWidth: 1440, devicePixelRatio: 2, performance: { now: () => now }, matchMedia: () => preference, requestAnimationFrame: cb => { rafs.set(++rafId, cb); return rafId; }, cancelAnimationFrame: id => rafs.delete(id), addEventListener: (name, fn) => events.set(name, fn), setTimeout: () => 1, clearTimeout() {}, setInterval: () => 1, ResizeObserver: class { observe() {} }, PLANT_MODE: line ? 'line' : 'plant', PLANT_KPI: {}, parent: { postMessage: msg => messages.push(msg) } };
  ctx.window = ctx; ctx.self = ctx;
  vm.createContext(ctx); vm.runInContext(vendor, ctx, { filename: 'three.min.js' });
  const RealThree = ctx.THREE;
  class Renderer {
    constructor() { this.domElement = new Node('canvas'); this.shadowMap = {}; this.capabilities = { maxTextureSize: 4096, getMaxAnisotropy: () => 16 }; this.ratio = 1; this.renders = 0; }
    setPixelRatio(r) { this.ratio = r; }
    getPixelRatio() { return this.ratio; }
    setSize(w, h) { this.domElement.clientWidth = w; this.domElement.clientHeight = h; }
    render(scene, camera) { scene.updateMatrixWorld(); camera.updateMatrixWorld(); this.renders++; this.lastShadowUpdate = this.shadowMap.needsUpdate; this.shadowMap.needsUpdate = false; }
  }
  ctx.THREE = { ...RealThree, WebGLRenderer: Renderer };
  const api = `globalThis.engineAPI = {
    Orbit, flow, TOUR, initPlant, initLine, loop, goArea, startTour, stopTour, tourStep, syncVisibility, visibleInScene,
    get root(){return root}, get materials(){return M}, get areas(){return areas}, get machines(){return machines}, get anims(){return anims},
    get camera(){return camera}, get controls(){return controls}, get renderer(){return renderer}, get sun(){return sun}, get tour(){return tour}, get scene(){return scene}, get labels(){return labels},
    get renderQuality(){return typeof renderQuality === 'undefined' ? null : renderQuality},
    get playing(){return playing}, set playing(value){playing=value}, get autoRotate(){return autoRotate}, set autoRotate(value){autoRotate=value},
    get reduceMotion(){return reduceMotion}, set reduceMotion(value){reduceMotion=value},
    cameraCurve: typeof cameraCurve === 'undefined' ? null : cameraCurve,
    sampleCameraCurve: typeof sampleCameraCurve === 'undefined' ? null : sampleCameraCurve,
    desiredPixelRatio: typeof desiredPixelRatio === 'undefined' ? null : desiredPixelRatio,
    sampleRenderQuality: typeof sampleRenderQuality === 'undefined' ? null : sampleRenderQuality,
    applyRenderResolution: typeof applyRenderResolution === 'undefined' ? null : applyRenderResolution,
    fitShadowCamera: typeof fitShadowCamera === 'undefined' ? null : fitShadowCamera,
    captureScene: typeof captureScene === 'undefined' ? null : captureScene,
    setQuality(q){renderQuality=q},
    buildModel(){makeTextures();makeMaterials(false);buildSite();buildLogYard();buildSawmill();buildBoiler();buildKilns();buildImpregnation();buildReman();buildDispatch();buildFlow();for(const fn of anims)fn(0);root.updateMatrixWorld(true)},
  };`;
  const entry = "if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();";
  assert.ok(source.includes(entry), 'Punto de inyección de verificación reconocido.');
  vm.runInContext(source.replace(entry, api), ctx, { filename: 'engine.js' });
  return { ctx, api: ctx.engineAPI, events, nodes, node, document, messages, rafs, advance: ms => { now += ms; return now; } };
}

function modelSignature(f) {
  f.api.buildModel();
  const meshes = [];
  f.api.root.traverse(object => {
    if (!object.isMesh) return;
    const geometry = object.geometry;
    const hash = createHash('sha256');
    for (const [name, attr] of Object.entries(geometry.attributes)) hash.update(name).update(Buffer.from(attr.array.buffer, attr.array.byteOffset, attr.array.byteLength));
    if (geometry.index) hash.update(Buffer.from(geometry.index.array.buffer, geometry.index.array.byteOffset, geometry.index.array.byteLength));
    const materials = (Array.isArray(object.material) ? object.material : [object.material]).map(m => ({ type: m.type, color: m.color?.getHex(), roughness: m.roughness, metalness: m.metalness, opacity: m.opacity, transparent: m.transparent }));
    const positions = [];
    if (object.isInstancedMesh) for (let i = 0; i < object.count; i++) positions.push(Array.from(object.instanceMatrix.array.slice(i * 16 + 12, i * 16 + 15)));
    meshes.push({ geometry: hash.digest('hex'), type: geometry.type, matrix: object.matrixWorld.toArray(), materials, count: object.isInstancedMesh ? object.count : null, positions });
  });
  return { meshes, areas: clean(f.api.areas), machines: f.api.machines.map(m => ({ code: m.code, x: m.x, z: m.z, area: m.area, kpi: m.kpi, stations: clean(m.stations || []) })) };
}

const f = fixture(), api = f.api, T = f.ctx.THREE;
check(T.REVISION === '160', 'Se verifica la versión Three realmente distribuida.');
const camera = new T.PerspectiveCamera(38, 1.6, .5, 2400);
const orbit = new api.Orbit(camera, f.node('camera-test'));
orbit.set([24, 0, -8], 380, .85, .78, true);
orbit.set([-114, 0, -10], 105, .9, .62, false, { tour: true });
for (let i = 0; i < 35; i++) orbit.tick(1 / 60);
const velocity = Array.from(orbit.velocity), acceleration = Array.from(orbit.acceleration), before = [...orbit.target.toArray(), Math.log(orbit.r), orbit.theta, orbit.phi];
orbit.set([18, 0, -24], 78, .55, .65, false, { tour: true });
orbit.tick(0);
const after = [...orbit.target.toArray(), Math.log(orbit.r), orbit.theta, orbit.phi];
check(before.every((v, i) => close(v, after[i])), 'Reorientar no cambia la posición de cámara en el instante del cambio.');
check(velocity.every((v, i) => close(v, orbit.velocity[i])), 'La velocidad se conserva al interrumpir un viaje.');
check(acceleration.every((v, i) => close(v, orbit.acceleration[i])), 'La aceleración se conserva al interrumpir un viaje.');
const goal = orbit.goal;
goal.paused = true; const paused = [...orbit.target.toArray(), orbit.r, orbit.theta, orbit.phi, goal.elapsed];
orbit.tick(.5);
check(paused.every((v, i) => close(v, [...orbit.target.toArray(), orbit.r, orbit.theta, orbit.phi, goal.elapsed][i])), 'La pausa congela posición y reloj del viaje.');
goal.paused = false;
for (let i = 0; i < 300; i++) orbit.tick(1 / 60);
check(!orbit.goal && orbit.target.distanceTo(new T.Vector3(18, 0, -24)) === 0 && orbit.r === 78, 'El recorrido termina exactamente en el destino.');
check(orbit.velocity.every(v => v === 0) && orbit.acceleration.every(v => v === 0), 'El destino queda en reposo.');
orbit.set([0, 0, 0], 90, Math.PI - .02, .6, true); orbit.set([0, 0, 0], 90, -Math.PI + .02, .6);
check(Math.abs(orbit.goal.theta - orbit.theta) < .05, 'La cámara usa el giro corto al cruzar ±π.');
api.reduceMotion = true; orbit.set([12, 3, 8], 36, .4, .5);
check(orbit.goal === null && orbit.r === 36 && orbit.target.x === 12, 'Movimiento reducido resuelve el destino sin animación.');
api.reduceMotion = false; api.playing = false; api.autoRotate = true;
const heading = orbit.theta; orbit.tick(1);
check(orbit.theta === heading, 'El giro automático permanece detenido al pausar el proceso.');
api.playing = true; orbit.tick(.1);
check(orbit.theta > heading, 'La rotación puede reanudarse con el proceso.');
api.autoRotate = false;
const retargets = [[[-150, 0, -75], 9, Math.PI - .015, 1.5], [[208, 0, 72], 920, -Math.PI + .015, .08], [[85, 2, -35], 16, .62, 1.05], [[24, 0, -8], 340, .85, .78]];
let targetExcursion = 0;
for (let i = 0; i < 72; i++) {
  orbit.set(...retargets[i % retargets.length], false, { tour: true });
  for (let j = 0; j < 9; j++) {
    orbit.tick(1 / 60);
    const values = [...orbit.target.toArray(), orbit.r, orbit.theta, orbit.phi, ...orbit.velocity, ...orbit.acceleration];
    assert.ok(values.every(Number.isFinite), 'Reorientaciones rápidas finitas.');
    assert.ok(orbit.r >= orbit.minR && orbit.r <= orbit.maxR && orbit.phi >= .08 && orbit.phi <= 1.52, 'Límites de cámara conservados.');
    targetExcursion = Math.max(targetExcursion, Math.abs(orbit.target.x), Math.abs(orbit.target.z));
  }
}
check(targetExcursion < 440, 'Cambios rápidos repetidos no producen excursiones desproporcionadas del objetivo.');
orbit.set([24, 0, -8], 340, .85, .78);
for (let i = 0; i < 400; i++) orbit.tick(1 / 60);
check(orbit.goal === null && orbit.r === 340 && orbit.target.x === 24 && orbit.target.z === -8, 'La cámara llega exactamente tras alternar destinos y atravesar ±π.');

api.autoRotate = false;
const drag = new api.Orbit(new T.PerspectiveCamera(), f.node('drag'));
const down = f.node('drag').events.get('pointerdown'), move = f.node('drag').events.get('pointermove'), up = f.node('drag').events.get('pointerup');
down({ pointerId: 1, clientX: 200, clientY: 100, button: 0 });
move({ pointerId: 1, clientX: 235, clientY: 120 }); up({ pointerId: 1 });
check(!!drag.dragGoal, 'El arrastre dispone de amortiguación breve.');
const dragTarget = { theta: drag.dragGoal.theta, phi: drag.dragGoal.phi };
for (let i = 0; i < 80; i++) drag.tick(1 / 60);
check(!drag.dragGoal && drag.theta === dragTarget.theta && drag.phi === dragTarget.phi, 'El arrastre converge y deja de solicitar movimiento.');

const full = fixture(); full.api.initPlant();
check(full.messages.some(m => m.type === 'essmor:ready' && m.mode === 'plant'), 'La inicialización completa conserva el contrato ready.');
check(full.api.labels.every(l => l.el.tabIndex === -1 || !l.el.classList.contains('label-hidden')), 'Las etiquetas invisibles salen de la secuencia de foco.');
full.api.startTour(); full.api.controls.tick(.2); full.node('tour-play').click();
check(!full.api.tour.playing && full.api.controls.goal?.paused, 'El botón Pausar del tour congela también la cámara.');
full.node('tour-play').click();
check(full.api.tour.playing && !full.api.controls.goal?.paused, 'Reanudar recupera el mismo viaje.');
full.api.tourStep(1); check(full.node('tour-card').dataset.tourStep === '1', 'Las clases del tour se sincronizan con la etapa.');
full.api.stopTour(); check(!full.api.controls.goal && !full.api.tour.active, 'Cerrar el recorrido detiene el viaje pendiente.');
const wide = full.api.sun.shadow.camera.right - full.api.sun.shadow.camera.left;
full.api.controls.set([86, 1.5, -36], 18, .62, .78, true); full.api.fitShadowCamera();
const detail = full.api.sun.shadow.camera.right - full.api.sun.shadow.camera.left;
check(detail < wide * .4 && detail > 0, 'El mapa concentra su resolución al acercarse a una máquina.');
check(full.api.sun.shadow.normalBias <= .07 && full.api.sun.shadow.normalBias >= .018, 'La separación artificial de sombras se mantiene entre 1,8 y 7 cm.');
const sc = full.api.sun.shadow.camera;
check([sc.left, sc.right, sc.top, sc.bottom, sc.near, sc.far].every(Number.isFinite) && sc.near > 0 && sc.far > sc.near, 'La proyección de sombras queda finita y válida.');
check(full.api.renderer.shadowMap.autoUpdate === false, 'La sombra no se recalcula incondicionalmente.');
check(full.api.scene.children.filter(o => o.isDirectionalLight).length === 3, 'La escena incorpora principal, relleno y contraluz.');
check(full.api.scene.children.filter(o => o.isLight && o.castShadow).length === 1, 'Sólo una luz requiere mapa de sombras.');
check(api.desiredPixelRatio(1920, 1080, 2, false) <= Math.sqrt(4200000 / (1920 * 1080)) + 1e-8, 'La nitidez respeta el presupuesto de píxeles.');
check(api.desiredPixelRatio(390, 740, 3, true) <= 1.75, 'La densidad móvil se limita de manera explícita.');
const q = full.api.renderQuality; q.changedAt = 0;
for (let i = 0; i < 100; i++) full.api.sampleRenderQuality(40, 16, 20000 + i * 40);
check(q.scale < 1 && q.pending, 'Carga sostenida solicita una reducción efectiva de resolución.');
full.api.applyRenderResolution(); check(!q.pending, 'La resolución pendiente se aplica al renderer.');
const captureRatio = full.api.renderer.getPixelRatio(), captureScale = q.scale;
full.api.captureScene();
check(full.api.renderer.getPixelRatio() === captureRatio && q.scale === captureScale && full.api.renderer.lastShadowUpdate, 'La captura actualiza las sombras y restaura la resolución tras exportar.');
full.document.hidden = true; full.api.syncVisibility();
check(full.document.documentElement.classList.contains('motion-paused'), 'La visibilidad pausa la decoración de interfaz.');
full.document.hidden = false; full.api.syncVisibility();
check(!full.document.documentElement.classList.contains('motion-paused'), 'La decoración se recupera al volver a la escena visible.');

const hero = fixture(engine, { hero: true }); hero.api.initPlant();
check(hero.messages.some(m => m.type === 'essmor:ready' && m.mode === 'hero'), 'La portada conserva su modo y mensaje ready.');
hero.api.playing = false; const heroTheta = hero.api.controls.theta; hero.api.controls.tick(1);
check(hero.api.controls.theta === heroTheta, 'El hero no deriva con el proceso pausado.');
const line = fixture(engine, { line: true }); line.api.initLine(); line.node('playBtn').onclick();
check(!line.api.playing && line.document.documentElement.classList.contains('motion-paused'), 'La línea comparte la pausa de proceso y decoración.');
const lineTheta = line.api.controls.theta; line.api.controls.tick(.4);
check(line.api.controls.theta === lineTheta, 'La línea deja de orbitar al pausar.');
check(line.api.sun.shadow.camera.near > 0, 'La línea mantiene una proyección de sombras válida.');

let model;
if (process.argv[2]) {
  const previous = clean(modelSignature(fixture(fs.readFileSync(process.argv[2], 'utf8'))));
  const current = clean(modelSignature(fixture()));
  check(current.meshes.length === 1966, 'Se conservan 1.966 mallas de la planta.');
  check(JSON.stringify(current) === JSON.stringify(previous), 'Geometrías, transformaciones de objetos, posiciones de instancias, materiales, máquinas y sectores conservados.');
  model = { meshes: current.meshes.length, geometry_and_materials_equal: true, machine_and_area_metadata_equal: true };
}
console.log(JSON.stringify({ status: 'passed', checks, three_revision: T.REVISION, scope: 'Node VM, Three real, renderer simulado; no prueba visual, navegador ni GPU', shadow_projection: { overview_width_m: wide, detail_width_m: detail }, model }, null, 2));
