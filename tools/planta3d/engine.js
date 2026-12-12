/* Visor 3D de la planta maderera ficticia.
 * Geometría 100 % paramétrica (sin modelos externos): 1 unidad de escena = 1 m.
 * Modos: 'plant' (visor completo) y 'line' (línea de moldurado para la portada del informe de Operaciones).
 * Query (o window.ESSMOR_QUERY): hero=1, lang=es|en, tour=1, area=<sector>, m=<máquina>.
 * Parent → visor: essmor:visibility {visible:boolean}, essmor:focus {area}, essmor:theme {theme:'light'|'dark'}.
 * Sectores de foco: all, patio, aserradero, secado, reman, imp, despacho.
 * Visor → parent: essmor:ready / essmor:error / essmor:context-lost, con {mode, lang?}.
 */
(function () {
'use strict';
const MODE = window.PLANT_MODE || 'plant';
const KPI = window.PLANT_KPI || {};
const QS = new URLSearchParams(window.ESSMOR_QUERY || location.search);
const HERO = MODE === 'plant' && QS.get('hero') === '1';
// Recorrido del sitio: misma escena sin interfaz, la página elige el área con mensajes essmor:focus.
const SITE_TOUR = HERO && QS.get('tour') === '1';
// Inclinación de cámara desde la página (puntero o giroscopio), en [-1, 1], suavizada en cada cuadro.
let tiltTX = 0, tiltTY = 0, tiltX = 0, tiltY = 0;
const LANG = QS.get('lang') === 'en' ? 'en' : 'es';
const $ = id => document.getElementById(id);
const TAU = Math.PI * 2;
const nf = (x, d = 0) => x == null || !Number.isFinite(Number(x)) ? '—' : Number(x).toLocaleString(LANG === 'en' ? 'en-US' : 'es-CL', { minimumFractionDigits: d, maximumFractionDigits: d });
const pf = (x, d = 1) => x == null || !Number.isFinite(Number(x)) ? '—' : nf(x, d) + '%';
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
let reduceMotion = motionPreference.matches;
const t = (es, en) => LANG === 'en' ? en : es;
const EN = {
  'PLANTA 3D':'3D PLANT','Planta maderera · exploración interactiva':'Timber plant · interactive exploration','__COMPANY__ · Planta maderera · exploración interactiva':'__COMPANY__ · Timber plant · interactive exploration',
  'Demo · datos sintéticos':'Demo · synthetic data','Planta, máquinas y cifras ficticias':'Fictional plant, machines and figures',
  'Recorrido guiado':'Guided tour','Iniciar recorrido guiado':'Start guided tour','Cambiar la iluminación de la escena':'Change scene lighting','Día':'Daylight','Atardecer':'Dusk',
  'Solo modelo':'Model only','Ver únicamente el modelo':'View model only','Captura':'Snapshot','Guardar una captura de la escena':'Save a snapshot','Ayuda':'Help','Ayuda del visor':'Viewer help','Abrir ayuda del visor':'Open viewer help',
  'Explorar':'Explore','Sectores de la planta':'Plant areas','Planta completa':'Full plant','Patio de trozos':'Log yard','Aserradero':'Sawmill','Secado':'Drying','Remanufactura':'Remanufacturing','Impregnación':'Preservation','Bodega y despacho':'Warehouse & dispatch','Servicios':'Utilities',
  'Orientación de la cámara':'Camera orientation','Perspectiva':'Perspective','Vista en perspectiva':'Perspective view','Superior':'Top','Vista superior':'Top view','Frontal':'Front','Vista desde el sur':'View from the south','Lateral':'Side','Vista desde el oriente':'View from the east',
  'Ficha y capas':'Details & layers','Mostrar la ficha y las capas':'Show details and layers','Modelo tridimensional de la planta maderera':'Three-dimensional model of the timber plant',
  'ESSMOR · EXPERIENCIA 3D':'ESSMOR · 3D EXPERIENCE','Preparando la planta':'Preparing the plant','Un recorrido desde la materia prima hasta el despacho.':'A journey from raw materials to dispatch.',
  'Elementos del modelo':'Model elements','N ↑ · 1 unidad = 1 m':'N ↑ · 1 unit = 1 m','Escala visual de referencia':'Visual reference scale','Arrastrar: girar · Rueda: zoom':'Drag: orbit · Scroll: zoom','Botón derecho o Mayús: desplazar':'Right button or Shift: pan','Un dedo: girar':'One finger: orbit','Dos dedos: acercar y desplazar':'Two fingers: zoom and pan',
  'El recorrido de la madera':'The journey of timber','Cerrar recorrido':'Close tour','Etapas del recorrido':'Tour stages','Etapa anterior':'Previous stage','Etapa siguiente':'Next stage','Pausar recorrido':'Pause tour',
  'Ficha de selección y capas del modelo':'Selection details and model layers','Contexto operativo':'Operational context','Acercar':'Focus','Acercar a la selección':'Focus selection','Aislar':'Isolate','Aislar la selección':'Isolate selection','Capas del modelo':'Model layers',
  'Estructura':'Structure','Cubiertas':'Roofs','Etiquetas':'Labels','Grilla 5 m':'5 m grid','Flujo de madera':'Timber flow','Vehículos':'Vehicles','Distancias en planta':'Site distances','Medir distancia':'Measure distance','Borrar':'Clear','Borrar las mediciones':'Clear measurements',
  'Active la herramienta y marque dos puntos sobre el suelo.':'Activate the tool and mark two points on the ground.','Ubicación en planta':'Location on site','Mini mapa de la planta':'Plant mini map','Norte hacia arriba. Clic en un sector para ir.':'North is up. Select an area to explore.',
  'Estaciones de la máquina seleccionada':'Selected machine stations','ESTACIONES DEL PROCESO':'PROCESS STATIONS','Ver máquina completa':'View full machine','Seleccionar una estación':'Select a station','Pausar proceso':'Pause process','Reanudar proceso':'Resume process','Pausar o reanudar la animación':'Pause or resume the animation','Giro 360°':'360° orbit','Activar o detener el giro de la cámara':'Start or stop camera orbit','Velocidad':'Speed','Velocidad de la animación':'Animation speed',
  'Máquinas':'Machines','Filtrar máquinas por sector':'Filter machines by area','Todas':'All','Máquinas de la planta':'Plant machines','Escala 1:1 · metros':'Scale 1:1 · metres','Layout ilustrativo · planta ficticia':'Illustrative layout · fictional plant','Seleccione una máquina para explorar sus indicadores':'Select a machine to explore its indicators','Volver al visor':'Back to viewer',
  'ESSMOR · EXPLORADOR INDUSTRIAL':'ESSMOR · INDUSTRIAL EXPLORER','Recorra la planta a su ritmo.':'Explore the plant at your own pace.','Girar y acercar':'Orbit and zoom','Desplazar la vista':'Pan the view','Explorar una máquina':'Explore a machine','Medir en planta':'Measure on site','Entendido':'Got it',
  'Arrastre para girar; use la rueda para hacer zoom. En pantalla táctil, gire con un dedo y acerque con dos.':'Drag to orbit and scroll to zoom. On touch screens, orbit with one finger and zoom with two.',
  'Arrastre con el botón derecho o con Mayús presionada. En pantalla táctil, desplace con dos dedos.':'Drag with the right mouse button or hold Shift. On touch screens, pan with two fingers.',
  'Seleccione una etiqueta, una tarjeta inferior o la máquina en la escena. La ficha muestra producción, OEE y merma del año; las estaciones enfocan cada parte del proceso.':'Select a label, a card below or a machine in the scene. Details show production, OEE and waste for the displayed period. Stations focus each part of the process.',
  'Active Medir distancia y marque dos puntos sobre el suelo. Las mediciones se expresan en metros.':'Activate Measure distance and mark two points on the ground. Measurements are expressed in metres.',
  'El recorrido sigue a la madera: el trozo llega al patio, se descorteza y asierra, se seca en cámaras, se cepilla, moldura o lamina, y sale paquetizado a despacho. La capa':'Follow the timber: logs arrive at the yard, are debarked and sawn, dried in kilns, planed, moulded or laminated, then bundled for dispatch. The',
  'dibuja ese recorrido.':'layer traces this route.',
  'Planta, layout y cifras ficticias generadas para demostración. Los indicadores de cada máquina provienen del mismo dataset sintético que alimenta las demos de Operaciones y Almacén.':'The plant, layout and figures are fictional and created for demonstration. Machine indicators come from the same synthetic dataset used by the Operations and Warehouse demos.',
  'Trozo':'Log','Madera verde':'Green timber','Bruto seco':'Dry rough timber','Producto terminado':'Finished product','Impregnado':'Treated timber',
  'Cargador de trozos':'Log loader','Mesa de trozos':'Log infeed deck','Descortezador de anillo':'Ring debarker','Sierra principal (huincha doble)':'Twin-band headrig','Canteadora':'Edger','Sierra múltiple':'Gang saw','Despuntadora':'Trimmer','Mesa de clasificación':'Sorting line','Encastillador':'Stacker','Caldera de biomasa':'Biomass boiler','Cámaras de secado':'Drying kilns','Autoclave de impregnación':'Treatment autoclave','Polinera':'Post rounder',
  'Cepilladora 1':'Planer 1','Cepilladora 2':'Planer 2','Moldurera 1':'Moulder 1','Moldurera 2':'Moulder 2','Reaserradora 1':'Resaw 1','Finger-joint 1':'Finger-joint 1','Laminadora MLC':'Glulam press','Dimensionadora':'Cut-to-size saw','Andenes de despacho':'Loading bays',
  'Nave 1 · Cepillado':'Building 1 · Planing','Nave 2 · Moldurado':'Building 2 · Moulding','Nave 2 · Moldurado y finger-joint':'Building 2 · Moulding & finger-jointing','Nave 3 · MLC':'Building 3 · Glulam','Nave 3 · Laminado y dimensionado':'Building 3 · Glulam & cutting','Cancha de bruto seco':'Dry timber yard','Patio Cordillera':'Cordillera yard','Patio Humedal':'Humedal yard','Acopio mancha azul':'Blue-stain timber storage','Oficinas':'Offices','Romana':'Weighbridge',
  'Alimentación':'Infeed','Rotor':'Rotor','Salida':'Outfeed','Carro de alimentación':'Infeed carriage','Huinchas':'Bandsaws','Salida de basa':'Cant outfeed','Escáner':'Scanner','Sierras':'Saws','Eje de sierras':'Saw arbor','Silo de aserrín':'Sawdust silo','Hogar':'Furnace','Chimenea':'Chimney','Vacío inicial':'Initial vacuum','Presión':'Pressure','Escurrido':'Draining','Cabezal redondeador':'Rounding head',
};
function tx(text) {
  if (LANG !== 'en' || typeof text !== 'string') return text;
  if (EN[text]) return EN[text];
  return text.replace(/^Pila (\d+)$/, 'Stack $1').replace(/^Trozos clase /, 'Logs · diameter ')
    .replace(/^Cabezal lateral (\d+)$/, 'Side head $1').replace(/^Cabezal superior (\d+)$/, 'Top head $1')
    .replace(/^Cabezal (\d+)$/, 'Head $1').replace(/^Salida y paquetizado$/, 'Outfeed & bundling')
    .replace(/^cambio de producto /, 'product changeover ').replace(/ del tiempo detenido\)/, ' of downtime)');
}
function periodText(text) {
  if (LANG !== 'en') return text;
  const months = { ene: 'Jan', feb: 'Feb', mar: 'Mar', abr: 'Apr', may: 'May', jun: 'Jun', jul: 'Jul', ago: 'Aug', sep: 'Sep', oct: 'Oct', nov: 'Nov', dic: 'Dec' };
  return String(text || '').replace(/\b(ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic)\b/g, m => months[m]);
}
function localize(node) {
  if (LANG !== 'en' || !node) return;
  const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const n = walker.currentNode, value = n.nodeValue.trim();
    if (EN[value] && !n.parentElement?.closest('script,style')) n.nodeValue = n.nodeValue.replace(value, EN[value]);
  }
  node.querySelectorAll('[aria-label],[title]').forEach(el => ['aria-label', 'title'].forEach(attr => { const value = el.getAttribute(attr); if (EN[value]) el.setAttribute(attr, EN[value]); }));
}
function sendParent(type, payload = {}) {
  if (parent !== window) parent.postMessage({ type, ...payload }, location.origin === 'null' ? '*' : location.origin);
}
let embeddedVisible = true, contextLost = false, frameId = 0, lastDraw = 0, frameDirty = true, cameraDirty = true;
let overviewLocked = true, heroTime = 0, heroAngle = 0, heroView = null;
const HERO_TURN_S = 56, HERO_EASE_S = 1.6, HERO_BASE = 44, HERO_GRASS = 420, HERO_ZOOM = 2.6, HERO_ANGLES = [.72, .8];
const SITE_CENTER = [(-160 + 212) / 2, 0, 0];
const HERO_TARGET = [48, 0, -4]; // centro de giro de la portada: entre aserradero y naves
const isVisible = () => embeddedVisible && !document.hidden && !contextLost;
function syncMotionState() {
  const paused = !isVisible() || reduceMotion || !playing;
  document.documentElement.classList.toggle('motion-paused', paused);
  document.documentElement.dataset.motion = paused ? 'paused' : 'playing';
}
function requestFrame() { if (renderer && !frameId && isVisible()) frameId = requestAnimationFrame(loop); }
function invalidate() { frameDirty = true; shadowDirty = true; requestFrame(); }
function syncVisibility() {
  syncMotionState();
  if (renderQuality) { renderQuality.samples = 0; renderQuality.interval = 0; renderQuality.cost = 0; }
  if (!isVisible()) { cancelAnimationFrame(frameId); frameId = 0; lastDraw = 0; }
  else { lastDraw = 0; invalidate(); }
}
document.addEventListener('visibilitychange', syncVisibility);
addEventListener('message', e => {
  if (e.source !== parent || !e.data || typeof e.data !== 'object') return;
  if (location.origin !== 'null' && e.origin !== location.origin && e.origin !== 'null') return;
  if (e.data.type === 'essmor:visibility' && typeof e.data.visible === 'boolean') { embeddedVisible = e.data.visible; syncVisibility(); }
  if (e.data.type === 'essmor:tilt' && Number.isFinite(e.data.x) && Number.isFinite(e.data.y)) { tiltTX = Math.max(-1, Math.min(1, e.data.x)); tiltTY = Math.max(-1, Math.min(1, e.data.y)); }
  if (e.data.type === 'essmor:focus' && controls && ['all', 'patio', 'aserradero', 'secado', 'reman', 'imp', 'despacho'].includes(e.data.area)) goArea(e.data.area);
  if (e.data.type === 'essmor:theme' && scene && ['dark', 'light'].includes(e.data.theme)) {
    if (MODE === 'plant' && !HERO) setTheme(e.data.theme === 'dark');
    else if (MODE === 'line') { hemi.intensity = e.data.theme === 'dark' ? .85 : .62; invalidate(); }
  }
});

/* ------------------------------------------------------------------ texturas */
function canvasTex(w, h, draw, rep) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  if (rep) t.repeat.set(rep[0], rep[1]);
  return t;
}
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const TX = {};
function makeTextures() {
  TX.grain = canvasTex(256, 64, (g, w, h) => {
    g.fillStyle = '#d9b27c'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 46; i++) { g.strokeStyle = `rgba(${120 + rnd() * 40},${80 + rnd() * 30},${40},${.10 + rnd() * .18})`; g.lineWidth = .6 + rnd() * 1.6; g.beginPath(); const y = rnd() * h; g.moveTo(0, y); for (let x = 0; x <= w; x += 16) g.lineTo(x, y + Math.sin(x / 40 + i) * 2.2); g.stroke(); }
    for (let k = 0; k < 3; k++) { const x = rnd() * w, y = rnd() * h; g.fillStyle = 'rgba(110,70,35,.55)'; g.beginPath(); g.ellipse(x, y, 4 + rnd() * 3, 2.5, 0, 0, TAU); g.fill(); }
  });
  TX.bark = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#5c4029'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${30 + rnd() * 40},${20 + rnd() * 25},${10 + rnd() * 15},${.35 + rnd() * .4})`; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 3, 6 + rnd() * 22); }
    for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(150,110,70,${.15 + rnd() * .2})`; g.fillRect(rnd() * w, rnd() * h, 1, 4 + rnd() * 10); }
  });
  TX.logEnd = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#5c4029'; g.beginPath(); g.arc(64, 64, 63, 0, TAU); g.fill();
    g.fillStyle = '#e2c08a'; g.beginPath(); g.arc(64, 64, 56, 0, TAU); g.fill();
    for (let r = 4; r < 56; r += 3 + rnd() * 3) { g.strokeStyle = `rgba(170,120,65,${.35 + rnd() * .35})`; g.lineWidth = 1; g.beginPath(); g.arc(64 + rnd(), 64 + rnd(), r, 0, TAU); g.stroke(); }
    g.strokeStyle = 'rgba(120,80,40,.5)'; g.beginPath(); g.moveTo(64, 64); g.lineTo(110, 30); g.stroke();
  });
  const stackSide = (base, stick) => canvasTex(256, 128, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    const rows = 8, rh = h / rows;
    for (let r = 0; r < rows; r++) {
      g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(0, r * rh, w, 1.2);
      for (let i = 0; i < 6; i++) { g.strokeStyle = 'rgba(120,75,35,.12)'; g.beginPath(); const y = r * rh + rnd() * rh; g.moveTo(0, y); g.lineTo(w, y + rnd() * 2); g.stroke(); }
      if (stick) for (let s = 0; s < 6; s++) { g.fillStyle = stick; g.fillRect(8 + s * (w - 16) / 5 - 3, r * rh, 6, 3); }
    }
  });
  const stackEnd = (base, dark) => canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = dark; g.fillRect(0, 0, w, h);
    const rows = 8, cols = 5, rh = h / rows, cw = w / cols;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      g.fillStyle = base; g.fillRect(c * cw + 1, r * rh + (r % 1) + 1, cw - 2, rh - 3.5);
      g.strokeStyle = 'rgba(150,95,45,.4)'; g.beginPath(); g.arc(c * cw + cw * (rnd() < .5 ? 0 : 1), r * rh + rh, cw * .55, Math.PI * 1.1, Math.PI * 1.6); g.stroke();
    }
  });
  TX.stackDrySide = stackSide('#ddb985', '#5b4632'); TX.stackDryEnd = stackEnd('#e4c290', '#6b5138');
  TX.stackGreenSide = stackSide('#cfb487', '#4d3b2a'); TX.stackGreenEnd = stackEnd('#d7bd8f', '#5a4632');
  TX.stackImpSide = stackSide('#8fa06c', null); TX.stackImpEnd = stackEnd('#9aab76', '#4f5c3c');
  TX.stackBlueSide = stackSide('#9ea7a3', '#4b4f4d'); TX.stackBlueEnd = stackEnd('#a9b1ad', '#555b58');
  TX.wrapSide = canvasTex(128, 64, (g, w, h) => { g.fillStyle = '#e9ece6'; g.fillRect(0, 0, w, h); for (let i = 0; i < 40; i++) { g.strokeStyle = `rgba(255,255,255,${.2 + rnd() * .5})`; g.beginPath(); g.moveTo(rnd() * w, 0); g.lineTo(rnd() * w, h); g.stroke(); } g.fillStyle = '#2f6b4f'; g.fillRect(0, h * .42, w, h * .16); });
  TX.asphalt = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#7d817e'; g.fillRect(0, 0, w, h); for (let i = 0; i < 2600; i++) { const v = 100 + rnd() * 60; g.fillStyle = `rgba(${v},${v},${v},.22)`; g.fillRect(rnd() * w, rnd() * h, 1.4, 1.4); } }, [1, 1]);
  TX.grass = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#8fa96f'; g.fillRect(0, 0, w, h); for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(${70 + rnd() * 50},${110 + rnd() * 50},${50 + rnd() * 30},.35)`; g.fillRect(rnd() * w, rnd() * h, 1.5, 2.5); } });
  TX.gravel = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#ada08a'; g.fillRect(0, 0, w, h); for (let i = 0; i < 3500; i++) { const v = 120 + rnd() * 80; g.fillStyle = `rgba(${v},${v - 8},${v - 20},.35)`; g.fillRect(rnd() * w, rnd() * h, 1.6, 1.6); } for (let i = 0; i < 900; i++) { const v = 70 + fx() * 50; g.fillStyle = `rgba(${v},${v - 6},${v - 14},.22)`; g.fillRect(fx() * w, fx() * h, 1.2, 1.2); } });
  TX.concrete = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#cfccc3'; g.fillRect(0, 0, w, h); for (let i = 0; i < 1500; i++) { const v = 170 + rnd() * 50; g.fillStyle = `rgba(${v},${v},${v - 6},.25)`; g.fillRect(rnd() * w, rnd() * h, 1.5, 1.5); } g.strokeStyle = 'rgba(120,120,110,.25)'; g.lineWidth = 2; g.strokeRect(0, 0, w, h); });
  TX.cladding = canvasTex(64, 64, (g, w, h) => { g.fillStyle = '#e4e1d6'; g.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 8) { g.fillStyle = 'rgba(0,0,0,.07)'; g.fillRect(x, 0, 2, h); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(x + 3, 0, 1, h); } });
  TX.roof = canvasTex(64, 64, (g, w, h) => { g.fillStyle = '#8f9c90'; g.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 6) { g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(x, 0, 2, h); } });
  TX.kiln = canvasTex(64, 64, (g, w, h) => { g.fillStyle = '#c9cdc8'; g.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 16) { g.fillStyle = 'rgba(0,0,0,.1)'; g.fillRect(x, 0, 1.5, h); } for (let y = 0; y < h; y += 32) { g.fillStyle = 'rgba(0,0,0,.08)'; g.fillRect(0, y, w, 1.5); } });
  // Detalle de superficie: relieve trapezoidal de la chapa, persianas enrollables, humo y sombras de contacto.
  // Estas texturas usan un generador propio para no alterar la secuencia de rnd() que ubica la planta.
  TX.corrugated = normalTex(64, 8, x => Math.sin(x / 8 * TAU) * .55);
  TX.rollDoor = canvasTex(64, 64, (g, w, h) => { g.fillStyle = '#aeb6b2'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 4) { g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(0, y, w, 1); g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(0, y + 1, w, 1); } });
  TX.puff = canvasTex(128, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    for (let k = 0; k < 9; k++) {
      const x = 64 + (fx() - .5) * 44, y = 64 + (fx() - .5) * 44, r = 26 + fx() * 30, gr = g.createRadialGradient?.(x, y, 0, x, y, r);
      if (!gr) continue;
      gr.addColorStop(0, 'rgba(255,255,255,.42)'); gr.addColorStop(.55, 'rgba(255,255,255,.16)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    }
  });
  TX.puff.wrapS = TX.puff.wrapT = THREE.ClampToEdgeWrapping;
  // Sombra de contacto: rectángulo difuminado; su borde a media opacidad queda a ~19 % del plano.
  TX.contact = canvasTex(128, 128, (g, w, h) => { g.clearRect(0, 0, w, h); g.shadowColor = 'rgba(0,0,0,1)'; g.shadowBlur = 18; g.shadowOffsetX = 1000; g.fillStyle = '#000'; g.fillRect(24 - 1000, 24, 80, 80); });
  TX.contact.wrapS = TX.contact.wrapT = THREE.ClampToEdgeWrapping;
  TX.dash = canvasTex(64, 8, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#fff'; g.fillRect(0, 0, w / 2, h); });
}
// Generador independiente para el detalle visual (árboles, humo, suciedad): no consume rnd().
let fxSeed = 4242;
const fx = () => (fxSeed = (fxSeed * 16807) % 2147483647) / 2147483647;
// Mapa de normales a partir de un perfil de alturas en x (relieve de chapas).
function normalTex(w, h, slope) {
  const t = canvasTex(w, h, (g) => { for (let x = 0; x < w; x++) { const n = slope(x); g.fillStyle = `rgb(${Math.round((n * .5 + .5) * 255)},128,${Math.round(Math.sqrt(Math.max(0, 1 - n * n)) * 127 + 128)})`; g.fillRect(x, 0, 1, h); } });
  t.colorSpace = THREE.NoColorSpace; return t;
}

/* ---------------------------------------------------------------- materiales */
const M = {};
function makeMaterials(dark) {
  const S = (o) => new THREE.MeshStandardMaterial(Object.assign({ roughness: .85, metalness: .02, envMapIntensity: .8 }, o));
  const rep = (t, x, y) => { const c = t.clone(); c.needsUpdate = true; c.repeat.set(x, y); return c; };
  Object.assign(M, {
    ground: S({ map: rep(TX.gravel, 60, 40), color: 0xffffff }),
    grass: S({ map: rep(TX.grass, 30, 30), vertexColors: true }),
    heroGrass: S({ map: rep(TX.grass, 64, 54), vertexColors: true, roughness: 1, polygonOffset: true, polygonOffsetFactor: 4, polygonOffsetUnits: 4 }),
    asphalt: S({ map: rep(TX.asphalt, 40, 2), roughness: .95 }),
    concrete: S({ map: rep(TX.concrete, 8, 8) }),
    slab: S({ color: 0xd4d1c8, roughness: .9 }),
    cladding: S({ map: rep(TX.cladding, 12, 1), normalMap: rep(TX.corrugated, 12, 1), normalScale: new THREE.Vector2(.7, .7), roughness: .62, metalness: .18, side: THREE.DoubleSide }),
    claddingDark: S({ color: 0x5f6b62, side: THREE.DoubleSide }),
    roof: S({ map: rep(TX.roof, 30, 1), normalMap: rep(TX.corrugated, 40, 1), normalScale: new THREE.Vector2(.6, .6), roughness: .55, metalness: .25, side: THREE.DoubleSide, transparent: true, opacity: .92 }),
    steel: S({ color: 0x66746f, roughness: .45, metalness: .45 }),
    steelLight: S({ color: 0x9aa5a0, roughness: .38, metalness: .6, envMapIntensity: 1 }),
    machine: S({ color: 0x2f6b4f, roughness: .4, metalness: .25, envMapIntensity: 1 }),
    machineDark: S({ color: 0x24493a, roughness: .6, metalness: .15 }),
    guard: S({ color: 0xd9a441, roughness: .6 }),
    red: S({ color: 0xb4483c, roughness: .6 }),
    rubber: S({ color: 0x2a2c2b, roughness: .95 }),
    belt: S({ color: 0x3a3d3b, roughness: .9 }),
    blade: S({ color: 0xc8ced0, roughness: .22, metalness: .9, envMapIntensity: 1.2 }),
    wood: S({ map: TX.grain, color: 0xffffff }),
    woodImp: S({ map: TX.grain, color: 0xa9c08e }),
    woodGreen: S({ map: TX.grain, color: 0xe3d2b0 }),
    woodMLC: S({ map: TX.grain, color: 0xf1d7a8 }),
    bark: S({ map: TX.bark }),
    logEnd: S({ map: TX.logEnd }),
    stackDry: [S({ map: TX.stackDryEnd }), S({ map: TX.stackDryEnd }), S({ color: 0xdcb784 }), S({ color: 0x8a6a45 }), S({ map: TX.stackDrySide }), S({ map: TX.stackDrySide })],
    stackGreen: [S({ map: TX.stackGreenEnd }), S({ map: TX.stackGreenEnd }), S({ color: 0xcdb284 }), S({ color: 0x7a5d3e }), S({ map: TX.stackGreenSide }), S({ map: TX.stackGreenSide })],
    stackImp: [S({ map: TX.stackImpEnd }), S({ map: TX.stackImpEnd }), S({ color: 0x8c9d6a }), S({ color: 0x55613f }), S({ map: TX.stackImpSide }), S({ map: TX.stackImpSide })],
    stackBlue: [S({ map: TX.stackBlueEnd }), S({ map: TX.stackBlueEnd }), S({ color: 0x9aa39f }), S({ color: 0x5a605d }), S({ map: TX.stackBlueSide }), S({ map: TX.stackBlueSide })],
    stackWrap: [S({ map: TX.stackDryEnd }), S({ map: TX.stackDryEnd }), S({ color: 0xe8ebe5 }), S({ color: 0x8a6a45 }), S({ map: TX.wrapSide }), S({ map: TX.wrapSide })],
    kiln: S({ map: rep(TX.kiln, 4, 2) }),
    kilnDoor: S({ color: 0xb9bfbb, metalness: .3, roughness: .5 }),
    glass: S({ color: 0x8fb2b5, roughness: .08, metalness: .45, transparent: true, opacity: .62, envMapIntensity: 1.5 }),
    office: S({ color: 0xece6d8 }),
    truckCab: S({ color: 0x2f6b4f, roughness: .3, metalness: .4, envMapIntensity: 1.2 }),
    truckCab2: S({ color: 0xb4483c, roughness: .3, metalness: .4, envMapIntensity: 1.2 }),
    yellow: S({ color: 0xe0ac2f, roughness: .55 }),
    smoke: new THREE.MeshLambertMaterial({ color: 0xf2f2ef, transparent: true, opacity: .45, depthWrite: false }),
    chips: S({ color: 0xc9a46c, roughness: 1 }),
    sawdust: S({ color: 0xe0c696, roughness: 1 }),
    water: S({ color: 0x6f8f88, roughness: .2, metalness: .1 }),
    pine: S({ color: 0x3f5f3c, roughness: .9 }),
    pine2: S({ color: 0x4d6e46, roughness: .9 }),
    trunk: S({ color: 0x5b4330 }),
    line: new THREE.LineBasicMaterial({ color: 0x2f6b4f }),
    gridLine: new THREE.LineBasicMaterial({ color: 0x6b7d71, transparent: true, opacity: .25 }),
    hi: S({ color: 0xffd27a, emissive: 0x6b4a10, emissiveIntensity: .35 }),
    // Detalle: ventanales, aleros, pintura de piso, portones, luminarias, follaje y sombras de contacto.
    glassBand: S({ color: 0x5f7f8c, roughness: .06, metalness: .7, envMapIntensity: 1.6 }),
    trim: S({ color: 0x47534f, roughness: .45, metalness: .5 }),
    paint: S({ color: 0xe1b53c, roughness: .7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    paintWhite: S({ color: 0xf1eee4, roughness: .75, transparent: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    rollDoor: S({ map: TX.rollDoor, roughness: .45, metalness: .45 }),
    chrome: S({ color: 0xd9dee0, roughness: .18, metalness: 1, envMapIntensity: 1.4 }),
    lamp: S({ color: 0xf6f1e4, emissive: 0xffd9a0, emissiveIntensity: .15, roughness: .4 }),
    lightRed: S({ color: 0x8a1f1a, emissive: 0xff3b2e, emissiveIntensity: .6 }),
    foliage: S({ color: 0xffffff, roughness: .92, flatShading: true, envMapIntensity: .55 }),
    contact: new THREE.MeshBasicMaterial({ map: TX.contact, color: 0x000000, transparent: true, opacity: .44, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }),
  });
  windSway(M.foliage);
}

/* ------------------------------------------------------------------ escena */
let renderer, scene, camera, controls, clock, sun, hemi, fillLight, rimLight, ground;
const root = new THREE.Group();
const L = { walls: [], roofs: [], grid: null, flow: [], vehicles: [], labelsOn: true };
const anims = [];
const pickables = [];
const machines = [];
const areas = {};
const labels = [];
let playing = !reduceMotion, speed = HERO ? .55 : 1, autoRotate = false;
const geometryCache = new Map();
function boxGeometry(w, h, d) {
  const key = `box:${w}:${h}:${d}`;
  if (!geometryCache.has(key)) geometryCache.set(key, new THREE.BoxGeometry(w, h, d));
  return geometryCache.get(key);
}

function box(w, h, d, mat, x = 0, y = 0, z = 0, parent = root, o = {}) {
  const m = new THREE.Mesh(boxGeometry(w, h, d), mat);
  m.position.set(x, y + h / 2, z);
  if (o.ry) m.rotation.y = o.ry;
  m.castShadow = o.cast !== false; m.receiveShadow = true;
  parent.add(m); return m;
}
function cyl(rt, rb, h, mat, x = 0, y = 0, z = 0, parent = root, o = {}) {
  const key = `cyl:${rt}:${rb}:${h}:${o.seg || 20}:${!!o.open}`;
  if (!geometryCache.has(key)) geometryCache.set(key, new THREE.CylinderGeometry(rt, rb, h, o.seg || 20, 1, !!o.open));
  const m = new THREE.Mesh(geometryCache.get(key), mat);
  m.position.set(x, y + (o.horiz ? 0 : h / 2), z);
  if (o.horiz === 'x') m.rotation.z = Math.PI / 2;
  if (o.horiz === 'z') m.rotation.x = Math.PI / 2;
  m.castShadow = o.cast !== false; m.receiveShadow = true;
  parent.add(m); return m;
}
function plane(w, d, mat, x, y, z, parent = root) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
  m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; parent.add(m); return m;
}
function tagPick(obj, id) { obj.traverse(o => { if (o.isMesh) { o.userData.pick = id; pickables.push(o); } }); }

/* ------------------------------------------------------------ calidad visual */
// Viento: el follaje se mece apenas, según su altura y posición, dentro del vertex shader.
const WIND = { value: 0 };
function windSway(material) {
  material.onBeforeCompile = shader => {
    shader.uniforms.uWind = WIND;
    shader.vertexShader = 'uniform float uWind;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING
  float swayK = max(0.0, position.y - 2.2) * 0.026;
  vec3 swayP = vec3(instanceMatrix[3][0], 0.0, instanceMatrix[3][2]);
  transformed.x += sin(uWind * 1.35 + swayP.x * 0.09 + swayP.z * 0.05) * swayK;
  transformed.z += cos(uWind * 1.1 + swayP.z * 0.08) * swayK * 0.6;
#endif`);
  };
  material.customProgramCacheKey = () => 'essmor-wind';
}

// Sombras de contacto: una mancha suave bajo cada volumen asienta los objetos en el suelo
// (oclusión ambiental aproximada, sin posproceso). Las fijas se agrupan en una sola malla instanciada.
const CONTACT = [];
const CONTACT_GEO = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
function contactShadow(x, z, w, d, ry = 0, margin = null, parent = null, y = .045) {
  const m = margin ?? Math.max(.6, Math.min(3.2, Math.min(w, d) * .35));
  if (parent) {
    const mesh = new THREE.Mesh(CONTACT_GEO, M.contact); mesh.position.set(x, y, z); mesh.rotation.y = ry; mesh.scale.set(w + 2 * m, 1, d + 2 * m); mesh.renderOrder = 1; parent.add(mesh); return mesh;
  }
  CONTACT.push([x, z, w + 2 * m, d + 2 * m, ry, y]);
}
function buildContactShadows() {
  if (!CONTACT.length) return;
  const im = new THREE.InstancedMesh(CONTACT_GEO, M.contact, CONTACT.length), dm = new THREE.Object3D();
  CONTACT.forEach(([x, z, w, d, ry, y], i) => { dm.position.set(x, y, z); dm.rotation.set(0, ry, 0); dm.scale.set(w, 1, d); dm.updateMatrix(); im.setMatrixAt(i, dm.matrix); });
  im.renderOrder = 1; im.frustumCulled = false; root.add(im);
}
function shadowUnder(group, pad = .8, skip = 0) {
  group.updateMatrixWorld(true);
  const b = new THREE.Box3();
  group.traverse(o => { if (o.isMesh && !o.isSprite && o.castShadow && o.material !== M.contact) b.expandByObject(o); });
  if (b.isEmpty()) return;
  const c = b.getCenter(new THREE.Vector3()), sz = b.getSize(new THREE.Vector3());
  if (Math.max(sz.x, sz.z) > skip && skip) return;
  contactShadow(c.x, c.z, sz.x, sz.z, 0, pad);
}

// Une geometrías simples en una sola (para instanciar árboles con varios volúmenes).
function mergeGeometries(parts) {
  const geos = parts.map(([geometry, x, y, z, sy = 1, ry = 0]) => { const g = geometry.index ? geometry.toNonIndexed() : geometry.clone(); g.scale(1, sy, 1); g.rotateY(ry); g.translate(x, y, z); geometry.dispose(); return g; });
  const out = new THREE.BufferGeometry();
  for (const key of ['position', 'normal', 'uv']) {
    const arr = new Float32Array(geos.reduce((n, g) => n + g.attributes[key].array.length, 0)); let o = 0;
    for (const g of geos) { arr.set(g.attributes[key].array, o); o += g.attributes[key].array.length; }
    out.setAttribute(key, new THREE.BufferAttribute(arr, geos[0].attributes[key].itemSize));
  }
  geos.forEach(g => g.dispose()); out.computeBoundingSphere(); return out;
}
let TREE_KIT = null;
function treeKit() {
  if (TREE_KIT) return TREE_KIT;
  TREE_KIT = {
    pine: mergeGeometries([[new THREE.ConeGeometry(3.1, 5.6, 8), 0, 4.7, 0, 1, 0], [new THREE.ConeGeometry(2.45, 4.6, 8), 0, 7.2, 0, 1, .39], [new THREE.ConeGeometry(1.7, 3.8, 8), 0, 9.5, 0, 1, .78], [new THREE.ConeGeometry(.9, 2.2, 7), 0, 11.3, 0, 1, .2]]),
    broad: mergeGeometries([[new THREE.IcosahedronGeometry(2.9, 1), 0, 6.1, 0, .82], [new THREE.IcosahedronGeometry(2, 1), 1.4, 7.4, .7, .86, .5], [new THREE.IcosahedronGeometry(1.8, 1), -1.3, 7, -.9, .8, 1.1], [new THREE.IcosahedronGeometry(1.5, 1), .2, 8.6, -.3, .85, 2]]),
    shrub: mergeGeometries([[new THREE.IcosahedronGeometry(1.2, 1), 0, .85, 0, .72], [new THREE.IcosahedronGeometry(.9, 1), .8, .7, .3, .7, .7], [new THREE.IcosahedronGeometry(.85, 1), -.7, .65, -.2, .7, 1.4]]),
    trunk: new THREE.CylinderGeometry(.22, .38, 4.2, 7).translate(0, 2.1, 0),
  };
  return TREE_KIT;
}
const TREE_TONES = { pine: [0x2c4a31, 0x34553a, 0x3d5f3f, 0x2f5236, 0x46683f], broad: [0x55773d, 0x648542, 0x4c6d3a, 0x6f8c48, 0x5b7a3a], shrub: [0x5a7a40, 0x4f6f3b, 0x6b8648] };
// trees: [x, z, escala, tipo]; el tono, giro y leve inclinación salen del generador visual.
function forest(trees) {
  const kit = treeKit(), byKind = { pine: [], broad: [], shrub: [] };
  trees.forEach(t => byKind[t[3]].push(t));
  const dm = new THREE.Object3D(), color = new THREE.Color(), withTrunk = [...byKind.pine, ...byKind.broad];
  for (const kind of ['pine', 'broad', 'shrub']) {
    const list = byKind[kind]; if (!list.length) continue;
    const im = new THREE.InstancedMesh(kit[kind], M.foliage, list.length);
    list.forEach(([x, z, s], i) => {
      const lean = (fx() - .5) * .06;
      dm.position.set(x, kind === 'pine' ? 0 : kind === 'broad' ? .2 : 0, z); dm.rotation.set(lean, fx() * TAU, lean * .7);
      const sy = s * (kind === 'pine' ? .9 + fx() * .3 : .92 + fx() * .16); dm.scale.set(s, sy, s); dm.updateMatrix(); im.setMatrixAt(i, dm.matrix);
      const tones = TREE_TONES[kind]; color.setHex(tones[Math.floor(fx() * tones.length)]).offsetHSL((fx() - .5) * .02, (fx() - .5) * .08, (fx() - .5) * .06); im.setColorAt(i, color);
      contactShadow(x, z, s * (kind === 'shrub' ? 2.2 : 4.4), s * (kind === 'shrub' ? 2.2 : 4.4), 0, s * (kind === 'shrub' ? .5 : 1.2));
    });
    im.castShadow = true; im.receiveShadow = true; root.add(im);
  }
  if (withTrunk.length) {
    const trunks = new THREE.InstancedMesh(kit.trunk, M.trunk, withTrunk.length);
    withTrunk.forEach(([x, z, s, kind], i) => { dm.position.set(x, 0, z); dm.rotation.set(0, 0, 0); dm.scale.set(s, s * (kind === 'broad' ? 1.25 : 1), s); dm.updateMatrix(); trunks.setMatrixAt(i, dm.matrix); });
    trunks.castShadow = true; root.add(trunks);
  }
}

// Iluminación basada en imagen: un cielo procedural (cenit, horizonte, suelo y sol) filtrado con PMREM
// da reflejos creíbles al metal y al vidrio y una luz ambiental direccional en vez de un relleno plano.
let pmrem = null, envTarget = null;
function applyEnvironment(sky) {
  if (!renderer || typeof renderer.compile !== 'function') return; // renderer simulado en verificación
  try {
    pmrem ||= new THREE.PMREMGenerator(renderer);
    const skyScene = new THREE.Scene();
    const material = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      uniforms: { top: { value: new THREE.Color(sky.top) }, horizon: { value: new THREE.Color(sky.horizon) }, low: { value: new THREE.Color(sky.ground) }, sunDir: { value: new THREE.Vector3(...sky.sun).normalize() }, sunColor: { value: new THREE.Color(sky.sunColor) } },
      vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 top, horizon, low, sunDir, sunColor; varying vec3 vDir; void main(){ float h = vDir.y; vec3 c = h > 0.0 ? mix(horizon, top, pow(h, 0.6)) : mix(horizon, low, pow(-h, 0.4)); float s = max(dot(normalize(vDir), sunDir), 0.0); c += sunColor * (pow(s, 900.0) * 30.0 + pow(s, 16.0) * 0.45); gl_FragColor = vec4(c, 1.0); }',
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(100, 48, 24), material); skyScene.add(dome);
    const target = pmrem.fromScene(skyScene, .02, .1, 500);
    dome.geometry.dispose(); material.dispose();
    envTarget?.dispose(); envTarget = target; scene.environment = target.texture;
  } catch (e) { console.warn(e); }
}

// Partículas de humo y vapor: sprites suaves que suben, se ensanchan, giran y se desvanecen.
function smokeEmitter(parent, origin, o) {
  const puffs = [];
  for (let k = 0; k < o.n; k++) {
    const material = new THREE.SpriteMaterial({ map: TX.puff, color: o.color, transparent: true, depthWrite: false, opacity: 0, fog: true });
    const sprite = new THREE.Sprite(material); sprite.userData.t = k / o.n; sprite.userData.r = fx(); sprite.renderOrder = 3; parent.add(sprite); puffs.push(sprite);
  }
  anims.push(dt => {
    for (const p of puffs) {
      const u = p.userData; u.t = (u.t + dt * o.rate) % 1; const t = u.t, e = 1 - (1 - t) ** 2;
      p.position.set(origin[0] + e * o.drift[0] + Math.sin(t * 5 + u.r * 6) * o.wobble, origin[1] + t * o.rise + e * o.rise * .2, origin[2] + e * o.drift[1] + Math.cos(t * 4 + u.r * 5) * o.wobble);
      const size = o.size[0] + (o.size[1] - o.size[0]) * Math.sqrt(t) * (.85 + u.r * .3); p.scale.set(size, size, 1);
      p.material.rotation = u.r * 6 + t * (u.r - .5) * 2.4;
      p.material.opacity = o.alpha * Math.min(1, t * 7) * (1 - t) ** 1.5;
    }
  });
  return puffs;
}
// Viruta y aserrín: partículas balísticas cortas sobre una máquina en marcha.
function sawdust(origin, n, spread, color = M.sawdust) {
  const im = new THREE.InstancedMesh(new THREE.BoxGeometry(.07, .03, .07), color, n), dm = new THREE.Object3D();
  im.frustumCulled = false; root.add(im);
  const P = Array.from({ length: n }, () => [fx(), (fx() - .5) * 2, (fx() - .5) * 2, .6 + fx() * .8]);
  anims.push(dt => {
    P.forEach((q, i) => {
      q[0] = (q[0] + dt * q[3]) % 1; const t = q[0];
      dm.position.set(origin[0] + q[1] * spread * t * 2.2, origin[1] + t * 1.5 - t * t * 2.1, origin[2] + q[2] * spread * t * 2.2);
      dm.rotation.set(t * 11 + i, i, t * 7); const sc = 1 - t * .5; dm.scale.set(sc, sc, sc); dm.updateMatrix(); im.setMatrixAt(i, dm.matrix);
    });
    im.instanceMatrix.needsUpdate = true;
  });
  return im;
}

// Recorridos suaves para vehículos: curva Catmull-Rom centrípeta parametrizada por longitud de arco.
function smoothRoute(points, closed) {
  return new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, 0, z)), closed, 'centripetal', .4);
}
const routeP = new THREE.Vector3(), routeT = new THREE.Vector3();
function placeOnRoute(obj, curve, u, reverse = false) {
  curve.getPointAt(u, routeP); curve.getTangentAt(u, routeT);
  obj.position.x = routeP.x; obj.position.z = routeP.z;
  obj.rotation.y = Math.atan2(-routeT.z, routeT.x) + (reverse ? 0 : 0);
}

// Rueda con neumático y llanta metálica, sobre el eje z del vehículo.
function wheel(parent, x, y, z, r, w) {
  cyl(r, r, w, M.rubber, x, y, z, parent, { horiz: 'z', seg: 18 });
  cyl(r * .58, r * .58, w + .04, M.chrome, x, y, z, parent, { horiz: 'z', seg: 14, cast: false });
}
// Camión plano con cabina, parabrisas, espejos, estanque y luces.
function truckModel(cabMat, loaded = true) {
  const t = new THREE.Group();
  box(13.6, .32, 2.5, M.steel, -1.2, 1.15, 0, t); box(13.6, .5, .25, M.trim, -1.2, .65, .7, t); box(13.6, .5, .25, M.trim, -1.2, .65, -.7, t);
  for (const s of [-1, 1]) box(13.4, .22, .08, M.steelLight, -1.2, 1.47, s * 1.21, t, { cast: false });
  box(.25, 1.6, 2.4, M.steel, 5.5, 1.47, 0, t); // cabecera de carga
  box(2.7, 1.5, 2.5, cabMat, 7.4, .85, 0, t); box(2.3, 1.45, 2.42, cabMat, 7.2, 2.35, 0, t);
  box(.2, 1.15, 2.2, M.glass, 8.42, 2.5, 0, t, { cast: false }); for (const s of [-1, 1]) box(1.2, .8, .06, M.glass, 7.4, 2.75, s * 1.23, t, { cast: false });
  box(1.9, .5, 2.3, cabMat, 7, 3.8, 0, t).rotation.z = -.12; // deflector
  box(.25, .4, 2.6, M.trim, 8.85, .55, 0, t); for (const s of [-1, 1]) { box(.1, .18, .3, M.lamp, 8.85, .95, s * .95, t, { cast: false }); box(.3, .5, .08, M.trim, 8.3, 2.9, s * 1.42, t, { cast: false }); }
  cyl(.38, .38, 1.4, M.chrome, 5.9, .55, 1.18, t, { horiz: 'x', seg: 14 });
  cyl(.12, .12, 2.6, M.chrome, 6.15, 1.6, -1.08, t, { seg: 10 });
  for (const s of [-1, 1]) box(.12, .14, .1, M.lightRed, -8, 1.05, s * 1.05, t, { cast: false });
  for (const wx of [-6.2, -4.9, 4.4, 7.6]) for (const s of [-1, 1]) wheel(t, wx, .55, s * 1.08, .55, .42);
  if (loaded) for (let k = 0; k < 3; k++) pkg(4.1, 1.15, .9, 'stackWrap', -5.6 + k * 4.4, 1.3, 0, 0, t);
  contactShadow(0, 0, 15.4, 2.6, 0, .9, t, .05);
  return t;
}
// Grúa horquilla: chasis, contrapeso, techo protector, mástil y horquillas (animables).
function forkliftModel() {
  const f = new THREE.Group();
  box(2.3, .9, 1.25, M.yellow, -.1, .3, 0, f); box(.7, 1.1, 1.25, M.machineDark, -1.05, .3, 0, f);
  for (const [px, pz] of [[-.75, .5], [-.75, -.5], [.45, .5], [.45, -.5]]) box(.07, 1.35, .07, M.trim, px, 1.2, pz, f, { cast: false });
  box(1.4, .07, 1.15, M.trim, -.15, 2.55, 0, f); box(.5, .55, .5, M.rubber, -.35, 1.2, 0, f);
  const mast = new THREE.Group(); mast.position.set(1.25, 0, 0); f.add(mast);
  for (const s of [-1, 1]) box(.1, 2.8, .1, M.steel, 0, .2, s * .38, mast);
  const carriage = new THREE.Group(); mast.add(carriage);
  box(.12, .7, 1, M.steel, .08, .25, 0, carriage); for (const s of [-1, 1]) box(1.3, .06, .14, M.steel, .7, .22, s * .3, carriage);
  for (const [wx, r] of [[.75, .36], [-.85, .3]]) for (const s of [-1, 1]) wheel(f, wx, r, s * .6, r, .26);
  contactShadow(.1, 0, 2.9, 1.35, 0, .5, f, .05);
  f.userData.carriage = carriage;
  return f;
}
// Automóvil compacto para el estacionamiento.
function carModel(paint) {
  const c = new THREE.Group();
  box(4.2, .62, 1.78, paint, 0, .32, 0, c); box(2.3, .58, 1.6, M.glass, -.25, .94, 0, c); box(2.1, .06, 1.62, paint, -.25, 1.52, 0, c);
  for (const s of [-1, 1]) { box(.06, .12, .4, M.lamp, 2.1, .62, s * .6, c, { cast: false }); box(.06, .12, .4, M.lightRed, -2.1, .62, s * .6, c, { cast: false }); }
  for (const wx of [-1.35, 1.35]) for (const s of [-1, 1]) wheel(c, wx, .34, s * .82, .34, .24);
  contactShadow(0, 0, 4.2, 1.8, 0, .45, c, .05);
  return c;
}

// Señalética vial: eje discontinuo y bordes continuos, pintados sobre el asfalto.
function roadMarking(x0, z0, x1, z1, width = .18, dashed = true) {
  const len = Math.hypot(x1 - x0, z1 - z0), material = M.paintWhite.clone();
  if (dashed) { material.map = TX.dash.clone(); material.map.needsUpdate = true; material.map.repeat.set(len / 6, 1); }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(len, width), material);
  m.rotation.x = -Math.PI / 2; m.rotation.z = Math.atan2(-(z1 - z0), x1 - x0); m.position.set((x0 + x1) / 2, .028, (z0 + z1) / 2); m.receiveShadow = true; root.add(m);
  return m;
}
// Luminarias de patio: poste, brazo y cabezal (el cabezal se enciende al atardecer).
function streetLights(points) {
  const n = points.length, pole = new THREE.InstancedMesh(new THREE.CylinderGeometry(.09, .14, 8, 8).translate(0, 4, 0), M.steelLight, n);
  const arm = new THREE.InstancedMesh(new THREE.BoxGeometry(1.8, .1, .1).translate(.9, 7.9, 0), M.steelLight, n);
  const head = new THREE.InstancedMesh(new THREE.BoxGeometry(.8, .16, .36).translate(1.75, 7.8, 0), M.lamp, n), dm = new THREE.Object3D();
  points.forEach(([x, z, ry], i) => { dm.position.set(x, 0, z); dm.rotation.set(0, ry, 0); dm.updateMatrix(); pole.setMatrixAt(i, dm.matrix); arm.setMatrixAt(i, dm.matrix); head.setMatrixAt(i, dm.matrix); contactShadow(x, z, .5, .5, 0, .35); });
  pole.castShadow = arm.castShadow = true; root.add(pole, arm, head);
}
// Pradera: variación de tono a gran escala con color por vértice (ruido de valor suavizado), sin capas
// translúcidas adicionales; el pasto deja de leerse como una textura repetida.
function meadowPlane(w, d, mat, x, y, z) {
  const sx = 56, sz = Math.max(8, Math.round(56 * d / w)), geo = new THREE.PlaneGeometry(w, d, sx, sz), N = 9;
  const grid = Array.from({ length: (N + 1) * (N + 1) }, () => fx());
  const at = (u, v) => { const gx = u * N, gy = v * N, i0 = Math.min(N - 1, Math.floor(gx)), j0 = Math.min(N - 1, Math.floor(gy)), fu = gx - i0, fv = gy - j0, su = fu * fu * (3 - 2 * fu), sv = fv * fv * (3 - 2 * fv), q = (i, j) => grid[j * (N + 1) + i]; return (q(i0, j0) * (1 - su) + q(i0 + 1, j0) * su) * (1 - sv) + (q(i0, j0 + 1) * (1 - su) + q(i0 + 1, j0 + 1) * su) * sv; };
  const uv = geo.attributes.uv, colors = new Float32Array(uv.count * 3);
  for (let i = 0; i < uv.count; i++) { const n = at(uv.getX(i), uv.getY(i)), k = .8 + n * .3 + (fx() - .5) * .025; colors[i * 3] = k * (1.02 - n * .05); colors[i * 3 + 1] = k; colors[i * 3 + 2] = k * (.94 + n * .04); }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const m = new THREE.Mesh(geo, mat); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; root.add(m); return m;
}
// Desgaste del suelo: manchas, huellas de neumáticos y bordes más oscuros, en una capa translúcida.
function buildGroundDetail() {
  const w = SITE.x1 - SITE.x0, d = SITE.z1 - SITE.z0, W = 1024, H = Math.round(1024 * d / w), sx = W / w, sz = H / d;
  const P = (x, z) => [(x - SITE.x0) * sx, (z - SITE.z0) * sz];
  const tex = canvasTex(W, H, g => {
    g.clearRect(0, 0, W, H);
    const blot = (x, y, r, a, c = '0,0,0') => { const gr = g.createRadialGradient?.(x, y, 0, x, y, r); if (!gr) return; gr.addColorStop(0, `rgba(${c},${a})`); gr.addColorStop(1, `rgba(${c},0)`); g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r); };
    for (let k = 0; k < 140; k++) blot(fx() * W, fx() * H, 18 + fx() * 70, .05 + fx() * .07);
    for (let k = 0; k < 40; k++) blot(fx() * W, fx() * H, 20 + fx() * 50, .05, '255,246,225');
    // huellas del cargador en el patio de trozos y de las grúas en despacho
    g.lineCap = 'round';
    const track = (pts, a) => { for (const off of [-1.1, 1.1]) { g.strokeStyle = `rgba(40,32,22,${a})`; g.lineWidth = .45 * sx; g.beginPath(); pts.forEach(([x, z], i) => { const [px, pz] = P(x, z + off); i ? g.lineTo(px, pz) : g.moveTo(px, pz); }); g.stroke(); } };
    for (let k = 0; k < 3; k++) track([[-128, -45 + k * .8], [-100, -45 + k], [-92, -8], [-88, 0], [-100, 8], [-128, 15 - k]], .035);
    for (let k = 0; k < 3; k++) track([[114, 34 + k * 4], [134, 34 + k * 4], [150, 33 + k * 3], [158, 12 + k * 6]], .03);
    // borde perimetral más gastado
    const edge = g.createLinearGradient?.(0, 0, 0, 30); if (edge) { edge.addColorStop(0, 'rgba(0,0,0,.12)'); edge.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = edge; g.fillRect(0, 0, W, 30); }
  });
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
  m.rotation.x = -Math.PI / 2; m.position.set((SITE.x0 + SITE.x1) / 2, .036, (SITE.z0 + SITE.z1) / 2); m.renderOrder = 0; root.add(m);
}

/* paquete de madera (bloque con texturas de capas y palos) */
const PKG_GEO = new Map();
function pkg(len, w, h, kind, x, y, z, ry = 0, parent = root) {
  const key = [len, w, h].join('|');
  if (!PKG_GEO.has(key)) PKG_GEO.set(key, new THREE.BoxGeometry(len, h, w));
  const m = new THREE.Mesh(PKG_GEO.get(key), M[kind] || M.stackDry);
  m.position.set(x, y + h / 2, z); m.rotation.y = ry; m.castShadow = true; m.receiveShadow = true;
  parent.add(m);
  // palos de base
  for (const s of [-1, 0, 1]) { const b = new THREE.Mesh(boxGeometry(.1, .1, w), M.bark); b.position.set(s * len * .38, -h / 2 - .05, 0); m.add(b); }
  m.position.y += .1;
  if (parent === root && y < .05) contactShadow(x, z, len, w, ry, .55);
  return m;
}

/* ------------------------------------------------------------- flujos animados */
// Ítems que recorren una polilínea: tablas, trozos, vigas.
function flow(points, n, geo, mat, speedMps, o = {}) {
  const pts = points.map(p => new THREE.Vector3(p[0], p[1], p[2]));
  const segs = []; let total = 0;
  for (let i = 0; i < pts.length - 1; i++) { const l = pts[i].distanceTo(pts[i + 1]); segs.push([pts[i], pts[i + 1], total, l]); total += l; }
  const im = new THREE.InstancedMesh(geo, mat, n);
  im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false;
  (o.parent || root).add(im);
  const off = Array.from({ length: n }, (_, i) => i / n * total);
  const dummy = new THREE.Object3D(), position = new THREE.Vector3(), before = new THREE.Vector3(), after = new THREE.Vector3();
  const shortest = Math.min(...segs.map(s => s[3]).filter(l => l > 0));
  const anticipation = Math.min(.72, shortest * .2);
  // La posición sigue el transportador original. Sólo se suaviza la orientación
  // entre segmentos: sin cortar esquinas ni modificar la escala de las piezas.
  const at = (s, out) => {
    s = Math.max(0, Math.min(total, s));
    for (const [a, b, s0, l] of segs) if (l > 0 && s <= s0 + l) return out.copy(a).lerp(b, (s - s0) / l);
    return out.copy(pts[pts.length - 1]);
  };
  const F = { im, total, t: 0, geoBase: geo, update(dt) {
    F.t += dt * speedMps;
    for (let i = 0; i < n; i++) {
      const distance = ((off[i] + F.t) % total + total) % total;
      at(distance, position); at(distance - anticipation, before); at(distance + anticipation, after);
      dummy.position.copy(position); dummy.rotation.set(0, Math.atan2(before.z - after.z, after.x - before.x) + (o.rot || 0), o.roll || 0);
      if (o.spin) dummy.rotation.x = (F.t * o.spin + i) % TAU;
      dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix);
    }
    im.instanceMatrix.needsUpdate = true;
  } };
  F.update(0); anims.push(F.update);
  return F;
}

/* rodillos/cabezales que giran */
function spinner(obj, axis, rate) { anims.push(dt => { obj.rotation[axis] += dt * rate; }); return obj; }

/* -------------------------------------------------------------- etiquetas */
function label(text, pos, o = {}) {
  if (HERO) return null;
  const el = document.createElement('button');
  el.className = 'tl' + (o.area ? ' area' : '') + (o.b ? ' b' : '');
  el.type = 'button';
  el.innerHTML = o.area ? esc(tx(text)) : `<b>${esc(tx(o.code || text))}</b>${o.code ? `<span class="labeltext"> · ${esc(tx(text))}</span>` : ''}`;
  el.setAttribute('aria-label', o.code ? `${o.code} · ${tx(text)}` : tx(text));
  el.tabIndex = o.onClick ? 0 : -1;
  if (o.onClick) el.addEventListener('click', e => { e.stopPropagation(); o.onClick(); });
  $('labels').appendChild(el);
  const L_ = { el, text, interactive: !!o.onClick, pos: new THREE.Vector3(...pos), id: o.id, area: !!o.area, minDist: o.minDist || 0, maxDist: o.maxDist || 1e9 };
  labels.push(L_); return L_;
}

/* ------------------------------------------------------------------ sitio */
const SITE = { x0: -160, x1: 212, z0: -92, z1: 92 };
function buildSite() {
  const w = SITE.x1 - SITE.x0, d = SITE.z1 - SITE.z0, cx = (SITE.x0 + SITE.x1) / 2, cz = (SITE.z0 + SITE.z1) / 2;
  const landscape = meadowPlane(w + 260, d + 220, M.grass, cx, -.05, cz);
  landscape.visible = !HERO; // En portada, se conserva el recinto y se retira sólo el plano de contexto exterior.
  // Portada: base de pasto bajo el cinturón de pinos, como una maqueta; el recinto queda sobre ella.
  // El pasto se extiende mucho más allá del encuadre para que nunca asome el fondo al girar.
  if (HERO) { meadowPlane(w + 2 * HERO_GRASS, d + 2 * HERO_GRASS, M.heroGrass, cx, -.6, cz); heroForest(w, d, cx, cz); }

  ground = plane(w, d, M.ground, cx, 0, cz);
  // caminos interiores
  const road = (x0, z0, x1, z1, wd) => { const r = plane(Math.abs(x1 - x0) || wd, Math.abs(z1 - z0) || wd, M.asphalt, (x0 + x1) / 2, .02, (z0 + z1) / 2); return r; };
  road(SITE.x0, 76, SITE.x1 + (HERO ? 0 : 60), 76, 12);      // camino público sur (en portada no sale del recinto)
  plane(356, 9, M.asphalt, 25, .02, 33);         // eje oriente-poniente entre sectores
  plane(9, 150, M.asphalt, 54, .02, -5);         // eje norte-sur hacia remanufactura
  plane(9, 150, M.asphalt, 164, .02, -5);        // acceso a despacho
  plane(9, 70, M.asphalt, 204, .02, 40);         // portería y romana
  // cerco perimetral
  const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(.12, 2.2, .12), M.steel, 260);
  let i = 0; const dm = new THREE.Object3D();
  const fence = (x0, z0, x1, z1) => { const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 6); for (let k = 0; k <= n && i < 260; k++) { dm.position.set(x0 + (x1 - x0) * k / n, 1.1, z0 + (z1 - z0) * k / n); dm.updateMatrix(); posts.setMatrixAt(i++, dm.matrix); } };
  fence(SITE.x0, SITE.z0, SITE.x1, SITE.z0); fence(SITE.x0, SITE.z0, SITE.x0, 70); fence(SITE.x1, SITE.z0, SITE.x1, 30); fence(SITE.x0, 70, 196, 70);
  posts.count = i; root.add(posts);
  // bosque alrededor: mismas posiciones de siempre (rnd), ahora con pinos de cuatro pisos, latifoliadas y arbustos
  const trees = [];
  for (let k = 0; k < 140; k++) {
    let x, z; const side = k % 4;
    if (side === 0) { x = SITE.x0 - 8 - rnd() * 30; z = SITE.z0 + rnd() * (d + 20); }
    else if (side === 1) { x = SITE.x0 + rnd() * w; z = SITE.z0 - 6 - rnd() * 26; }
    else if (side === 2) { x = SITE.x1 + 10 + rnd() * 30; z = SITE.z0 + rnd() * 110; }
    else { x = SITE.x0 + rnd() * w * .9; z = 86 + rnd() * 30; }
    const s = .8 + rnd() * .6;
    trees.push([x, z, s, fx() < .22 ? 'broad' : 'pine']);
  }
  // jardín de oficinas y acceso: latifoliadas y arbustos
  for (const [x, z] of [[170, -70], [176, -71], [194, -71], [199, -68], [168, -50], [200, -48], [210, -30], [210, -14]]) trees.push([x + (fx() - .5) * 2, z + (fx() - .5) * 2, .7 + fx() * .3, 'broad']);
  for (let k = 0; k < 14; k++) trees.push([172 + k * 2.1, -51.5 + (fx() - .5) * .6, .6 + fx() * .35, 'shrub']);
  for (let k = 0; k < 10; k++) trees.push([SITE.x0 + 12 + k * 33 + fx() * 8, SITE.z1 - 2.2, .7 + fx() * .4, 'shrub']);
  forest(trees);
  dm.scale.set(1, 1, 1);
  // señalética vial y luminarias
  roadMarking(SITE.x0 + 2, 76, SITE.x1 + (HERO ? -2 : 58), 76, .2); for (const e of [-5.6, 5.6]) roadMarking(SITE.x0 + 2, 76 + e, SITE.x1 + (HERO ? -2 : 58), 76 + e, .14, false);
  roadMarking(-150, 33, 200, 33, .18); roadMarking(54, -76, 54, 26, .18); roadMarking(164, -76, 164, 26, .18); roadMarking(204, 8, 204, 72, .18);
  for (let k = 0; k < 4; k++) roadMarking(198.2 + k * 1.1, 70, 198.2 + k * 1.1, 74, .55, false); // paso peatonal en la portería
  const lights = [];
  for (let x = -146; x <= 196; x += 28) lights.push([x, 38.3, Math.PI / 2]);
  for (let z = -72; z <= 20; z += 26) lights.push([48.6, z, 0]);
  for (const z of [-72, -46, -20]) lights.push([169.6, z, Math.PI]);
  streetLights(lights);
  buildGroundDetail();
  // grilla 5 m
  const gg = new THREE.BufferGeometry(), v = [];
  for (let x = Math.ceil(SITE.x0 / 5) * 5; x <= SITE.x1; x += 5) v.push(x, .05, SITE.z0, x, .05, SITE.z1);
  for (let z = Math.ceil(SITE.z0 / 5) * 5; z <= SITE.z1; z += 5) v.push(SITE.x0, .05, z, SITE.x1, .05, z);
  gg.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  L.grid = new THREE.LineSegments(gg, M.gridLine); L.grid.visible = false; root.add(L.grid);
}

/* Portada: bosque disperso en el pasto exterior, en grupos. PRNG local para no alterar la secuencia de rnd()
   que ubica el resto de la planta. */
function heroForest(w, d, cx, cz) {
  let seed = 917; const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const n = 420, trees = [], hx = w / 2 + 38, hz = d / 2 + 34; let guard = 0;
  const groves = Array.from({ length: 34 }, () => { const a = rand() * TAU, r = 1.15 + rand() * .9; return [cx + Math.cos(a) * hx * r, cz + Math.sin(a) * hz * r * 1.15, 14 + rand() * 26]; });
  while (trees.length < n && guard++ < 6000) {
    const [gx, gz, gr] = groves[Math.floor(rand() * groves.length)], a = rand() * TAU, r = Math.sqrt(rand()) * gr;
    const x = gx + Math.cos(a) * r, z = gz + Math.sin(a) * r;
    if (Math.abs(x - cx) < hx && Math.abs(z - cz) < hz) continue; // fuera del recinto y del cinturón existente
    const s = .7 + rand() * .75;
    trees.push([x, z, s, rand() < .2 ? 'broad' : 'pine']);
  }
  // sotobosque: arbustos dispersos en el pasto de la maqueta
  for (let k = 0; k < 160; k++) { const a = rand() * TAU, r = 1.08 + rand() * 1.1; const x = cx + Math.cos(a) * hx * r, z = cz + Math.sin(a) * hz * r * 1.2; if (Math.abs(x - cx) > hx || Math.abs(z - cz) > hz) trees.push([x, z, .7 + rand() * .7, 'shrub']); }
  forest(trees);
}

/* edificio industrial: losa, pilares, cerchas, revestimiento y cubierta (capas) */
function building(b) {
  const { x0, z0, x1, z1, h, name } = b, w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const g = new THREE.Group(); g.name = name; root.add(g);
  const slab = plane(w + 1, d + 1, M.concrete.clone(), cx, .03, cz, g); slab.material.map = TX.concrete.clone(); slab.material.map.repeat.set(w / 12, d / 12); slab.material.map.needsUpdate = true;
  const walls = new THREE.Group(); g.add(walls); L.walls.push(walls);
  const span = 7.5, nx = Math.max(2, Math.round(w / span)), nz = Math.max(2, Math.round(d / span));
  const colGeo = new THREE.BoxGeometry(.35, h, .35);
  const cols = new THREE.InstancedMesh(colGeo, M.steel, (nx + 1) * 2 + (nz - 1) * 2); let i = 0; const dm = new THREE.Object3D();
  for (let k = 0; k <= nx; k++) for (const z of [z0, z1]) { dm.position.set(x0 + w * k / nx, h / 2, z); dm.updateMatrix(); cols.setMatrixAt(i++, dm.matrix); }
  for (let k = 1; k < nz; k++) for (const x of [x0, x1]) { dm.position.set(x, h / 2, z0 + d * k / nz); dm.updateMatrix(); cols.setMatrixAt(i++, dm.matrix); }
  cols.castShadow = true; walls.add(cols);
  // vigas y cerchas
  for (let k = 0; k <= nx; k++) { const x = x0 + w * k / nx; box(.25, .5, d, M.steelLight, x, h - .5, cz, walls); }
  box(w, .35, .25, M.steelLight, cx, h - .35, z0, walls); box(w, .35, .25, M.steelLight, cx, h - .35, z1, walls);
  // revestimiento: muros completos al norte y poniente, zócalo bajo al sur y oriente (corte para ver el interior)
  const north = box(w, h, .15, M.cladding, cx, 0, z0, walls, { cast: true });
  const west = box(.15, h, d, M.cladding, x0, 0, cz, walls); west.material = M.cladding;
  box(w, 1.6, .15, M.claddingDark, cx, 0, z1, walls); box(.15, 1.6, d, M.claddingDark, x1, 0, cz, walls);
  if (b.doors) b.doors.forEach(([dx, dz, dw]) => box(dw, h * .7, .3, M.kilnDoor, dx, 0, dz, walls));
  // ventanal corrido alto, alero y canaleta, portones enrollables y zócalo de hormigón
  box(w - 2, 1.25, .3, M.glassBand, cx, h - 2.9, z0, walls, { cast: false }); box(.3, 1.25, d - 2, M.glassBand, x0, h - 2.9, cz, walls, { cast: false });
  box(w + .5, .42, .5, M.trim, cx, h - .15, z0, walls); box(.5, .42, d + .5, M.trim, x0, h - .15, cz, walls);
  box(w + .3, .55, .32, M.slab, cx, 0, z0, walls, { cast: false }); box(.32, .55, d + .3, M.slab, x0, 0, cz, walls, { cast: false });
  for (const fx0 of [.3, .7]) { const dx = x0 + w * fx0; box(5, Math.min(5.6, h * .6), .36, M.rollDoor, dx, 0, z0, walls, { cast: false }); box(5.6, .4, .5, M.trim, dx, Math.min(5.6, h * .6), z0, walls, { cast: false }); }
  // demarcación de piso: pasillo peatonal perimetral
  const inset = 1.7, lw = .16;
  plane(w - 2 * inset, lw, M.paint, cx, .038, z0 + inset, g); plane(w - 2 * inset, lw, M.paint, cx, .038, z1 - inset, g);
  plane(lw, d - 2 * inset, M.paint, x0 + inset, .038, cz, g); plane(lw, d - 2 * inset, M.paint, x1 - inset, .038, cz, g);
  // oclusión al pie de los muros (interior y exterior)
  contactShadow(cx, z0, w, .2, 0, 2.6); contactShadow(x0, cz, .2, d, 0, 2.6); contactShadow(cx, z1, w, .2, 0, 1.1); contactShadow(x1, cz, .2, d, 0, 1.1);
  // cubierta a dos aguas (capa)
  const roof = new THREE.Group(); roof.visible = false; g.add(roof); L.roofs.push(roof);
  const rise = Math.min(3, d * .08), half = d / 2, sl = Math.hypot(half, rise), ang = Math.atan2(rise, half);
  for (const s of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w + .6, sl + .4), M.roof);
    p.rotation.x = -Math.PI / 2 + s * ang; p.position.set(cx, h + rise / 2 + .05, cz + s * half / 2);
    p.rotation.order = 'XYZ'; p.castShadow = true; p.receiveShadow = true; roof.add(p);
  }
  return g;
}

/* ------------------------------------------------------------- máquinas */
function machine(spec) {
  const g = new THREE.Group(); g.name = spec.code; root.add(g);
  g.position.set(spec.x, 0, spec.z); if (spec.ry) g.rotation.y = spec.ry;
  spec.group = g; spec.stations = spec.stations || [];
  machines.push(spec);
  return g;
}
function registerMachine(spec, g) { tagPick(g, spec.code); }

// mesa de rodillos a lo largo de x
function rollerTable(g, x0, x1, z, w, h = .9) {
  box(x1 - x0, .12, w + .2, M.steel, (x0 + x1) / 2, h - .12, z, g);
  for (const s of [-1, 1]) box(x1 - x0, .25, .08, M.steel, (x0 + x1) / 2, h - .25, z + s * (w / 2 + .1), g);
  const n = Math.floor((x1 - x0) / .6);
  const rg = new THREE.InstancedMesh(new THREE.CylinderGeometry(.06, .06, w, 8), M.steelLight, n); const dm = new THREE.Object3D();
  for (let i = 0; i < n; i++) { dm.position.set(x0 + .3 + i * .6, h + .02, z); dm.rotation.set(Math.PI / 2, 0, 0); dm.updateMatrix(); rg.setMatrixAt(i, dm.matrix); }
  g.add(rg);
  for (let x = x0 + .4; x < x1; x += 2.4) for (const s of [-1, 1]) box(.12, h - .12, .12, M.steel, x, 0, z + s * w / 2, g);
}
// cuerpo de máquina con cabezales giratorios
function machineBody(g, x, z, len, w, h, o = {}) {
  const body = box(len, h, w, o.mat || M.machine, x, .25, z, g);
  box(len + .2, .25, w + .2, M.machineDark, x, 0, z, g);
  box(len * .55, .25, w + .05, M.guard, x, h + .25, z, g);
  if (o.heads) o.heads.forEach(([hx, hy, axis, r]) => {
    const hd = new THREE.Mesh(new THREE.CylinderGeometry(r, r, axis === 'y' ? .5 : w * .7, 14), M.blade);
    hd.position.set(x + hx, hy, z); if (axis === 'z') hd.rotation.x = Math.PI / 2;
    g.add(hd); spinner(hd, 'y', 30);
  });
  if (o.duct) { const top = o.ductTop || 8.6; cyl(.3, .3, top - h - .5, M.steelLight, x + len * .2, h + .5, z, g); cyl(.42, .42, len * 1.6, M.steelLight, x + len * .2, top, z, g, { horiz: 'x' }); }
  if (o.panel !== false) box(.6, 1.7, .4, M.steelLight, x + len / 2 + .6, 0, z + w / 2 + .9, g);
  return body;
}

/* ===================================================== PATIO DE TROZOS */
function buildLogYard() {
  areas.patio = { name: 'Patio de trozos', rect: [-150, -78, -78, 60], cam: [-114, -10, 105, .9, .62] };
  plane(70, 136, M.ground, -114, .01, -9);
  const logGeo = new THREE.CylinderGeometry(1, 1, 4.1, 12);
  const piles = [[-140, -60], [-140, -30], [-140, 0], [-140, 30], [-118, -60], [-118, -30]];
  // capacidad exacta para que las seis pilas queden completas (antes la última quedaba vacía)
  let n = 0; [.17, .2, .23, .27, .31, .36].forEach(r0 => { for (let row = 0; row < 9; row++) n += 2 * Math.max(0, Math.floor((24 - row * 1.4) / (2 * r0 * 1.05))); });
  const logs = new THREE.InstancedMesh(logGeo, [M.bark, M.logEnd, M.logEnd], n);
  const dm = new THREE.Object3D(); let i = 0;
  piles.forEach(([px, pz], pi) => {
    const r0 = [.17, .2, .23, .27, .31, .36][pi];
    const rows = 9, len = 24;
    for (const dx of [-2.15, 2.15]) for (let row = 0; row < rows && i < n; row++) {
      const count = Math.floor((len - row * 1.4) / (2 * r0 * 1.05));
      for (let c = 0; c < count && i < n; c++) {
        const r = r0 * (.9 + rnd() * .2);
        dm.position.set(px + dx + (rnd() - .5) * .25, r + row * r0 * 1.75, pz - len / 2 + row * .7 + c * 2 * r0 * 1.05 + r0);
        dm.rotation.set(0, 0, Math.PI / 2); dm.scale.set(r, 1, r); dm.updateMatrix(); logs.setMatrixAt(i++, dm.matrix);
      }
    }
    label(`Trozos clase ${['16–18', '18–22', '22–26', '26–30', '30–34', '34+'][pi]} cm`, [px, 4.5, pz], { b: true, code: `Pila ${pi + 1}`, minDist: 0, maxDist: 160 });
  });
  logs.count = i; logs.castShadow = true; logs.receiveShadow = true; root.add(logs);
  piles.forEach(([px, pz]) => contactShadow(px, pz, 8.6, 25, 0, 1.6));
  // cargador frontal de trozos (vehículo animado)
  const ld = new THREE.Group(); root.add(ld); L.vehicles.push(ld);
  box(5.5, 1.6, 2.6, M.yellow, 0, .8, 0, ld); box(2, 2, 2.4, M.yellow, -1.6, 2.4, 0, ld); box(1.7, 1.3, 2.2, M.glass, -1.6, 2.7, 0, ld);
  box(1.6, 1.2, 2.5, M.machineDark, -2.9, .9, 0, ld); box(2.2, .12, 2.6, M.trim, -1.6, 4.45, 0, ld); cyl(.12, .12, 1.6, M.chrome, -2.6, 2.4, .8, ld, { seg: 10 });
  for (const [wx, wz] of [[1.8, 1.4], [1.8, -1.4], [-1.8, 1.4], [-1.8, -1.4]]) wheel(ld, wx, .8, wz, .8, .6);
  contactShadow(0, 0, 6.4, 3, 0, .9, ld, .05);
  const arm = new THREE.Group(); arm.position.set(2.6, 2, 0); ld.add(arm);
  box(3, .35, .35, M.yellow, 1.4, 0, .9, arm); box(3, .35, .35, M.yellow, 1.4, 0, -.9, arm);
  const grab = new THREE.Group(); grab.position.set(3, 0, 0); arm.add(grab);
  for (let k = 0; k < 5; k++) { const lg = new THREE.Mesh(logGeo, [M.bark, M.logEnd, M.logEnd]); lg.scale.set(.24, 1, .24); lg.rotation.x = Math.PI / 2; lg.position.set(.2 + (k % 3) * .4, .3 + Math.floor(k / 3) * .4, 0); grab.add(lg); }
  const path = [[-128, -45], [-100, -45], [-92, -8], [-88, 0], [-100, 8], [-128, 15], [-128, -45]];
  // Recorrido suave (sin giros en seco): carga en las pilas, avanza con la garra alta y descarga en la mesa.
  const route = smoothRoute(path.slice(0, -1), true), tot = route.getLength();
  let s = 0, armAngle = -.1;
  anims.push(dt => {
    s = (s + dt * 5) % tot; const u = s / tot;
    placeOnRoute(ld, route, u);
    const carry = u < .42; grab.visible = carry;
    const target = carry ? .25 : -.1; armAngle += (target - armAngle) * (1 - Math.exp(-dt * 2.5)); arm.rotation.z = armAngle;
  });
  ld.userData.pick = 'GRU'; tagPick(ld, 'GRU');
  machines.push({ code: 'GRU', name: 'Cargador de trozos', area: 'aserradero', sector: 'Patio de trozos', group: ld, x: -110, z: -10, desc: 'Cargador frontal con garra: retira trozos de las pilas por clase diamétrica y abastece la mesa de alimentación del descortezador.', stations: [] });
  areas.patio.labelPos = [-114, 9, -78];
}

/* ===================================================== ASERRADERO */
function buildSawmill() {
  areas.aserradero = { name: 'Aserradero', rect: [-78, -24, -14, 22], cam: [-46, 0, 62, .75, .6] };
  building({ x0: -72, z0: -22, x1: -20, z1: 22, h: 10, name: 'Nave aserradero' });
  // mesa de trozos (exterior) y descortezador
  const z = 0;
  const deck = machine({ code: 'MES', name: 'Mesa de trozos', area: 'aserradero', sector: 'Aserradero', x: -82, z: 0, desc: 'Mesa de cadenas que separa y alinea los trozos antes del descortezado. Regula el ritmo de toda la línea.', stations: [] });
  box(12, .8, 8, M.steel, 0, 0, 0, deck); for (let k = -3; k <= 3; k++) box(12, .1, .12, M.belt, 0, .8, k * 1.1, deck);
  flow([[-88, 1.2, 0], [-76, 1.2, 0]], 6, new THREE.CylinderGeometry(.24, .24, 4.1, 10), [M.bark, M.logEnd, M.logEnd], 1.2, { rot: Math.PI / 2, roll: Math.PI / 2 });
  const des = machine({ code: 'DES', name: 'Descortezador de anillo', area: 'aserradero', sector: 'Aserradero', x: -68, z: 0, desc: 'Rotor de anillo con cuchillos que retira la corteza; la corteza va a la caldera de biomasa como combustible.', stations: [{ n: 'Alimentación', x: -4 }, { n: 'Rotor', x: 0 }, { n: 'Salida', x: 4 }] });
  box(4, 2.8, 3.4, M.machine, 0, .2, 0, des); const ring = cyl(1.3, 1.3, 1, M.blade, 0, 1.7, 0, des, { horiz: 'x', open: true }); spinner(ring, 'x', 6);
  rollerTable(des, -6, -2, 0, 1.2); rollerTable(des, 2, 7, 0, 1.2);
  // sierra principal: huincha doble con carro
  const sp = machine({ code: 'SP1', name: 'Sierra principal (huincha doble)', area: 'aserradero', sector: 'Aserradero', x: -56, z: 0, desc: 'Huinchas gemelas de 6" que abren el trozo en basa central y costaneras. Define el rendimiento de madera aserrada.', stations: [{ n: 'Carro de alimentación', x: -6 }, { n: 'Huinchas', x: 0 }, { n: 'Salida de basa', x: 6 }] });
  for (const s of [-1, 1]) {
    box(1.2, 5.6, .6, M.machine, 0, 0, s * 1.2, sp); box(1.6, .5, .8, M.guard, 0, 5.6, s * 1.2, sp);
    for (const wy of [1.1, 4.6]) { const wh = cyl(1, 1, .25, M.steelLight, 0, wy, s * 1.6, sp, { horiz: 'z' }); spinner(wh, 'y', 0); anims.push(dt => { wh.rotation.y += dt * 12; }); }
    box(.06, 3.4, .02, M.blade, 0, 1.1, s * 1.6, sp);
  }
  rollerTable(sp, -9, -1.5, 0, 1.4); rollerTable(sp, 1.5, 8, 0, 1.4);
  // canteadora y sierra múltiple
  const can = machine({ code: 'CAN', name: 'Canteadora', area: 'aserradero', sector: 'Aserradero', x: -44, z: 5, desc: 'Escanea las costaneras y define el ancho óptimo; el canto sobrante se astilla.', stations: [{ n: 'Escáner', x: -2 }, { n: 'Sierras', x: 0 }] });
  machineBody(can, 0, 0, 3.6, 2.6, 1.8, { heads: [[0, 1.4, 'z', .5]], duct: 3 });
  rollerTable(can, -6, -1.8, 0, 1.6); rollerTable(can, 1.8, 6, 0, 1.6);
  const gang = machine({ code: 'MUL', name: 'Sierra múltiple', area: 'aserradero', sector: 'Aserradero', x: -44, z: -5, desc: 'Divide la basa central en tablas de espesor comercial con un eje de sierras circulares.', stations: [{ n: 'Alimentación', x: -3 }, { n: 'Eje de sierras', x: 0 }] });
  machineBody(gang, 0, 0, 3.6, 2.6, 2, { heads: [[0, 1.5, 'z', .6]], duct: 3 });
  rollerTable(gang, -6, -1.8, 0, 1.6); rollerTable(gang, 1.8, 6, 0, 1.6);
  const trz = machine({ code: 'TRZ', name: 'Despuntadora', area: 'aserradero', sector: 'Aserradero', x: -33, z: 0, desc: 'Sierras múltiples transversales que despuntan cada tabla a largo comercial y eliminan defectos de punta.', stations: [] });
  box(3, 1, 12, M.machineDark, 0, 0, 0, trz); for (let k = -4; k <= 4; k += 2) { const sw = cyl(.45, .45, .06, M.blade, 0, 1.6, k, trz, { horiz: 'x' }); spinner(sw, 'x', 18); }
  const cla = machine({ code: 'CLA', name: 'Mesa de clasificación', area: 'aserradero', sector: 'Aserradero', x: -26, z: 0, desc: 'Cadena de clasificación por escuadría y calidad (verde): cada tabla cae a su casillero antes del encastillado.', stations: [] });
  box(8, .9, 14, M.steel, 0, 0, 0, cla); for (let k = -6; k <= 6; k += 1.5) box(1.6, 1.4, .1, M.guard, 3.4, .9, k, cla);
  // encastillador (exterior bajo alero)
  const enc = machine({ code: 'ENC', name: 'Encastillador', area: 'aserradero', sector: 'Aserradero', x: -14, z: 0, desc: 'Arma los castillos de secado: capas de tablas separadas por palos (stickers) para que el aire circule en la cámara.', stations: [] });
  box(4, 3, 6, M.machine, 0, 0, 0, enc); box(4.4, .3, 6.4, M.guard, 0, 3, 0, enc);
  pkg(4.1, 1.2, 1.2, 'stackGreen', -10, 0, -4); pkg(4.1, 1.2, 1.4, 'stackGreen', -10, 0, 4);
  // flujos: trozo -> basa -> tablas -> clasificación
  flow([[-74, 1.25, 0], [-48, 1.25, 0]], 4, new THREE.CylinderGeometry(.24, .24, 4.1, 10), [M.bark, M.logEnd, M.logEnd], 2.2, { rot: 0, roll: Math.PI / 2 });
  const belt = (ax, az, bx, bz) => { const l = Math.hypot(bx - ax, bz - az), b = box(l, .12, 1.1, M.belt, (ax + bx) / 2, .98, (az + bz) / 2, root); b.rotation.y = Math.atan2(-(bz - az), bx - ax); box(l, .9, .1, M.steel, (ax + bx) / 2, 0, (az + bz) / 2, root).rotation.y = b.rotation.y; };
  belt(-52, 0, -49, -5); belt(-52, .3, -49, 5); belt(-38, -5, -35, 0); belt(-38, 5, -35, .3); belt(-35, 0, -28, 0);
  flow([[-52, 1.15, 0], [-49, 1.15, -5], [-38, 1.15, -5], [-35, 1.15, 0], [-28, 1.15, 0]], 9, new THREE.BoxGeometry(4, .05, .2), M.woodGreen, 3, {});
  flow([[-52, 1.15, .3], [-49, 1.15, 5], [-38, 1.15, 5], [-35, 1.15, .3], [-28, 1.15, .3]], 6, new THREE.BoxGeometry(4, .05, .2), M.woodGreen, 3, {});
  for (const m of machines.filter(m => ['MES', 'DES', 'SP1', 'CAN', 'MUL', 'TRZ', 'CLA', 'ENC'].includes(m.code))) tagPick(m.group, m.code);
  // aserrín en las sierras principales
  sawdust([-56, 1.6, 0], 46, .55); sawdust([-44, 1.6, -5], 30, .45); sawdust([-44, 1.4, 5], 26, .45); sawdust([-33, 1.4, 0], 22, .5);
  // astillas y aserrín -> caldera
  const cv = new THREE.Group(); root.add(cv);
  const conv = box(26, .5, 1.2, M.steel, -50, 6, -32, cv); conv.rotation.z = .12;
  areas.aserradero.labelPos = [-46, 13, -22];
}

/* ===================================================== CALDERA */
function buildBoiler() {
  const g = machine({ code: 'CAL', name: 'Caldera de biomasa', area: 'servicios', sector: 'Servicios', x: -56, z: -56, desc: 'Quema corteza, aserrín y astilla para generar el vapor y agua caliente de las cámaras de secado. Cierra el ciclo energético del aserradero.', stations: [{ n: 'Silo de aserrín', x: 9, z: 4 }, { n: 'Hogar', x: 0 }, { n: 'Chimenea', x: -6 }] });
  box(16, 9, 12, M.cladding, 0, 0, 0, g); box(16.4, .4, 12.4, M.roof, 0, 9, 0, g);
  const ch = cyl(.9, 1.2, 26, M.steelLight, -6, 0, -2, g); for (let k = 6; k < 26; k += 6) cyl(1.25, 1.25, .3, M.red, -6, k, -2, g);
  cyl(3.2, 3.2, 12, M.steelLight, 10, 0, 4, g); const cone = new THREE.Mesh(new THREE.ConeGeometry(3.2, 2, 20), M.steelLight); cone.position.set(10, 13, 4); g.add(cone);
  // pila de astilla
  const pile = new THREE.Mesh(new THREE.ConeGeometry(6, 4, 24), M.chips); pile.position.set(4, 2, -12); pile.castShadow = true; g.add(pile);
  // humo: penacho de vapor y gases que asciende, se abre y deriva con el viento
  smokeEmitter(root, [-62, 26.4, -58], { n: 26, color: 0xe4e3de, rate: .07, rise: 24, drift: [16, 7], wobble: 1.2, size: [2.4, 13], alpha: .62 });
  cyl(1.3, 1.3, .5, M.trim, -6, 25.6, -2, g); // corona de la chimenea
  for (const [lx, lz] of [[-14, -4], [-14, 4]]) box(.6, 6, .6, M.steel, lx, 0, lz, g); // soportes del ducto
  cyl(.5, .5, 9, M.steelLight, -10, 5.8, 0, g, { horiz: 'x' });
  contactShadow(-56, -56, 16, 12, 0, 2.2); contactShadow(-46, -52, 6.4, 6.4, 0, 1.4);
  tagPick(g, 'CAL');
}

/* ===================================================== SECADO */
function buildKilns() {
  areas.secado = { name: 'Secado', rect: [-14, -70, 52, 24], cam: [18, -24, 78, .55, .65] };
  const g = machine({ code: 'KIL', name: 'Cámaras de secado', area: 'secado', sector: 'Secado', x: 18, z: -50, desc: 'Siete cámaras de secado convencional (vapor de la caldera de biomasa). Bajan la humedad del pino radiata desde ~110% a 12–14% en 3 a 5 días según escuadría.', stations: [] });
  const N = 7, kilnClock = { t: 0 };
  contactShadow(18, -50, 56, 26.4, 0, 2.6);
  for (let k = 0; k < N; k++) {
    const x = -24 + k * 8;
    const kg = new THREE.Group(); kg.position.set(x, 0, 0); g.add(kg);
    box(7.2, 8, 26, M.kiln, 0, 0, 0, kg); box(7.6, .4, 26.4, M.steelLight, 0, 8, 0, kg);
    // dos hojas abatibles; cada cámara abre por turno para cargar o descargar castillos
    box(6.4, 7, .1, M.machineDark, 0, 0, 12.98, kg, { cast: false });
    const leaves = [-1, 1].map(sd => { const pivot = new THREE.Group(); pivot.position.set(sd * 3.2, 0, 13.12); kg.add(pivot); box(3.2, 7, .22, M.kilnDoor, -sd * 1.6, 0, 0, pivot); for (const hy of [1.4, 5.4]) box(.12, .3, .3, M.steel, -sd * .1, hy, .1, pivot, { cast: false }); return [pivot, sd]; });
    const phase = (k * 3) % N / N;
    anims.push(dt => { kilnClock.t += dt / N; const c = ((kilnClock.t * .012 + phase) % 1), open = c < .14 ? Math.sin(Math.PI * c / .14) : 0, e = open * open * (3 - 2 * open); leaves.forEach(([pivot, sd]) => { pivot.rotation.y = sd * e * 1.45; }); });
    for (const fx of [-1.8, 1.8]) { box(1.2, 1, 1.2, M.steel, fx, 8.4, -6, kg); box(1.2, 1, 1.2, M.steel, fx, 8.4, 6, kg); }
    smokeEmitter(root, [18 + x + 1.8, 9.2, -44], { n: 4, color: 0xffffff, rate: .16 + k * .007, rise: 9, drift: [4, 3], wobble: .6, size: [1.6, 6], alpha: .3 });
    g.userData['k' + k] = leaves[0][0];
    machines.at(-1).stations.push({ n: `Cámara ${k + 1}`, x, z: 13 });
  }
  // rieles y carros con castillos
  const rail = new THREE.Group(); root.add(rail);
  box(60, .15, 6, M.concrete, 18, 0, -30, rail);
  for (const s of [-1.3, 1.3]) box(60, .12, .12, M.steel, 18, .15, -30 + s, rail);
  const carts = [];
  for (let k = 0; k < 3; k++) {
    const c = new THREE.Group(); root.add(c); L.vehicles.push(c);
    box(5, .5, 3, M.steel, 0, .2, 0, c);
    for (let r = 0; r < 2; r++) pkg(4.1, 1.2, 1.3, k === 1 ? 'stackDry' : 'stackGreen', 0, .7 + r * 1.45, 0, Math.PI / 2, c);
    for (const wx of [-1.8, 1.8]) for (const sd of [-1, 1]) wheel(c, wx, .3, sd * 1.3, .3, .16);
    contactShadow(0, 0, 5, 3, 0, .6, c, .07);
    c.userData.k = k; carts.push(c);
  }
  let tt = 0;
  anims.push(dt => { tt += dt * .05; carts.forEach((c, k) => { const u = (tt + k / 3) % 1; c.position.set(-12 + u * 60, .1, -30); }); });
  // cancha de bruto seco (amortiguación)
  plane(64, 34, M.ground, 18, .015, 2);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 9; c++) {
    const x = -10 + c * 6.6, z = -10 + r * 7.5, lv = 1 + ((r * 9 + c) * 7) % 3;
    for (let l = 0; l < lv; l++) pkg(4.1, 1.15, 1.05, (r + c) % 4 === 0 ? 'stackGreen' : 'stackDry', x, l * 1.2, z, (r % 2) * Math.PI / 2);
  }
  label('Cancha de bruto seco', [18, 6, 2], { area: true });
  tagPick(g, 'KIL');
  areas.secado.labelPos = [18, 14, -66];
}

/* ===================================================== IMPREGNACIÓN */
function buildImpregnation() {
  areas.imp = { name: 'Impregnación', rect: [-76, 39, -24, 69], cam: [-50, 50, 58, .5, .62] };
  plane(52, 30, M.concrete, -50, .03, 54); // losa al sur del eje oriente-poniente (z 28,5–37,5), sin pisarlo
  const g = machine({ code: 'AUT', name: 'Autoclave de impregnación', area: 'imp', sector: 'Impregnación', x: -52, z: 44, desc: 'Impregnación por vacío y presión con preservante CuAz (sales de cobre): protege polines y madera exterior contra hongos e insectos.', stations: [{ n: 'Vacío inicial', x: -6 }, { n: 'Presión', x: 0 }, { n: 'Escurrido', x: 10 }] });
  cyl(1.4, 1.4, 22, M.steelLight, 0, 1.8, 0, g, { horiz: 'x' }); const dome = new THREE.Mesh(new THREE.SphereGeometry(1.4, 18, 12, 0, TAU, 0, Math.PI / 2), M.steelLight); dome.rotation.z = -Math.PI / 2; dome.position.set(11, 1.8, 0); g.add(dome);
  for (let k = -9; k <= 9; k += 3) box(.3, 1.2, 2.2, M.steel, k, 0, 0, g);
  for (const [tx, tz, r, h] of [[-8, 7, 1.8, 7], [-3, 7, 1.8, 7], [3, 8, 1.2, 5]]) { cyl(r, r, h, M.water, tx, 0, tz, g); cyl(r + .05, r + .05, .2, M.steel, tx, h, tz, g); }
  // rieles con vagoneta
  box(34, .12, 2.2, M.steel, 4, 0, 0, g);
  const cart = new THREE.Group(); g.add(cart); L.vehicles.push(cart);
  box(5, .4, 1.8, M.steel, 0, .2, 0, cart); polesBundle(cart, 0, .6, 0, 5, .12, 1.5);
  let u = 0; anims.push(dt => { u = (u + dt * .04) % 1; const k = u < .5 ? u * 2 : 2 - u * 2; cart.position.x = -9 + k * 26; });
  tagPick(g, 'AUT');
  const po = machine({ code: 'PO1', name: 'Polinera', area: 'imp', sector: 'Impregnación', x: -40, z: 58, kpi: 'PO1', desc: 'Descorteza y redondea polines de 3" a 8" para uso agrícola y cercos; luego pasan a impregnación.', stations: [{ n: 'Alimentación', x: -3 }, { n: 'Cabezal redondeador', x: 0 }] });
  machineBody(po, 0, 0, 3, 2, 1.6, { heads: [[0, 1.2, 'x', .4]], duct: 2.5 });
  rollerTable(po, -8, -1.5, 0, .9); rollerTable(po, 1.5, 8, 0, .9);
  flow([[-48, 1.05, 58], [-32, 1.05, 58]], 4, new THREE.CylinderGeometry(.08, .08, 3, 10), M.wood, 1.6, { rot: 0, roll: Math.PI / 2 });
  tagPick(po, 'PO1');
  for (let k = 0; k < 6; k++) polesBundle(root, -70 + k * 5.5, 0, 63, 5, .1, 1.6, true);
  areas.imp.labelPos = [-50, 9, 36];
}
function polesBundle(parent, x, y, z, len, r, size, imp) {
  const n = Math.round(size / (2 * r)), geo = new THREE.CylinderGeometry(r, r, len, 10);
  const im = new THREE.InstancedMesh(geo, imp === false ? M.wood : M.woodImp, n * n); const dm = new THREE.Object3D(); let i = 0;
  for (let a = 0; a < n; a++) for (let b = 0; b < n - (a % 2); b++) { dm.position.set(x, y + r + a * r * 1.75, z - size / 2 + r + b * 2 * r + (a % 2) * r); dm.rotation.set(0, 0, Math.PI / 2); dm.updateMatrix(); im.setMatrixAt(i++, dm.matrix); }
  im.count = i; im.castShadow = true; parent.add(im); return im;
}

/* ===================================================== REMANUFACTURA */
const LINE_SPECS = {
  CP1: { name: 'Cepilladora 1', w: 1.8, len: 4.2, h: 1.7, heads: [[-1.2, 1.25, 'z', .32], [-.2, .55, 'z', .32], [.6, 1.25, 'y', .3], [1.4, 1.25, 'y', .3]], piece: [4, .05, .2], mat: 'wood', speed: 6, desc: 'Cepilladora de cuatro caras para pino seco dimensionado (1" a 4" de espesor). Alta velocidad y lotes largos: la mayor productora de la planta.' },
  CP2: { name: 'Cepilladora 2', w: 1.6, len: 3.8, h: 1.6, heads: [[-1, 1.2, 'z', .3], [0, .5, 'z', .3], [.8, 1.2, 'y', .28]], piece: [3.2, .06, .14], mat: 'woodImp', speed: 5, desc: 'Cepilla madera impregnada (CuAz) para uso exterior: tablas, escuadrías y piezas para terrazas.' },
  MO1: { name: 'Moldurera 1', w: 1.4, len: 5, h: 1.6, heads: [[-1.6, 1.15, 'z', .26], [-.6, .5, 'z', .26], [.3, 1.15, 'y', .24], [1.1, 1.15, 'y', .24], [1.9, 1.15, 'z', .3]], piece: [2.44, .02, .07], mat: 'wood', speed: 3, desc: 'Moldurera de cinco cabezales para molduras de interior: guardapolvos, pilastras, cornisas y junquillos. Cambios de perfil frecuentes.' },
  MO2: { name: 'Moldurera 2', w: 1.6, len: 5.4, h: 1.7, heads: [[-1.8, 1.2, 'z', .28], [-.8, .52, 'z', .28], [.2, 1.2, 'y', .26], [1, 1.2, 'y', .26], [2, 1.2, 'z', .3]], piece: [3.2, .02, .12], mat: 'wood', speed: 4, desc: 'Moldurera para revestimientos: machihembrado, tinglado, siding, piso y deck. Montaje de cuchillos largo por perfil.' },
  RE1: { name: 'Reaserradora 1', w: 1.8, len: 3.2, h: 2.4, heads: [[0, 1.6, 'y', .7]], piece: [2.44, .025, .15], mat: 'woodGreen', speed: 4, desc: 'Sierra huincha horizontal que reaserra tablones en tablas delgadas para embalaje y uso industrial.' },
  FJ1: { name: 'Finger-joint 1', w: 1.6, len: 3, h: 1.8, heads: [[-.6, 1.3, 'y', .35], [.6, 1.3, 'y', .35]], piece: [1.2, .03, .07], mat: 'wood', speed: 2.5, desc: 'Trozado de defectos, fresado de dedos, encolado PVAc y prensa de empalme: convierte trozos cortos libres de nudos en blanks largos.' },
  LA1: { name: 'Laminadora MLC', w: 3, len: 22, h: 2.2, heads: [], piece: [9, .45, .14], mat: 'woodMLC', speed: .8, desc: 'Línea de madera laminada encolada (MLC): encolado MUF de láminas finger-joint y prensado hidráulico de vigas de hasta 9 m.' },
  DI1: { name: 'Dimensionadora', w: 2, len: 3, h: 1.6, heads: [[0, 1.3, 'z', .45]], piece: [1.2, .025, .1], mat: 'woodGreen', speed: 3, desc: 'Trozado y partido de piezas para pallets y embalaje industrial a partir de madera de menor calidad.' },
};
function remanLine(code, x, z, len) {
  const S = LINE_SPECS[code];
  const g = machine({ code, name: S.name, area: 'reman', sector: S.nave, x, z, kpi: code, desc: S.desc, stations: [] });
  const half = len / 2;
  // alimentación
  rollerTable(g, -half, -S.len / 2 - .2, 0, S.w * .8);
  machineBody(g, 0, 0, S.len, S.w, S.h, { heads: S.heads, duct: 5, ductTop: code === 'LA1' ? 9.6 : 8.6 });
  for (const sd of [-1, 1]) { const zz = sd * (S.w / 2 + 1.2); box(len - 2, .06, .06, M.guard, 0, 1.1, zz, g, { cast: false }); box(len - 2, .06, .06, M.guard, 0, .55, zz, g, { cast: false }); for (let px = -half + 1; px <= half - 1; px += 2.5) box(.07, 1.1, .07, M.guard, px, 0, zz, g, { cast: false }); }
  box(1, 2, .6, M.steelLight, -half + 1.2, 0, -(S.w / 2 + 2), g); box(1.4, 1.1, 1, M.machineDark, half - 1.5, 0, -(S.w / 2 + 2.2), g);
  rollerTable(g, S.len / 2 + .2, half, 0, S.w * .8);
  // pulmón de entrada y paquete de salida
  pkg(Math.min(4.1, S.piece[0] + .3), 1.1, 1, S.mat === 'woodImp' ? 'stackImp' : S.mat === 'woodGreen' ? 'stackGreen' : 'stackDry', -half - 3, 0, 0, Math.PI / 2, g);
  pkg(Math.min(4.1, S.piece[0] + .3), 1.1, .8, code === 'CP2' ? 'stackImp' : 'stackWrap', half + 3, 0, 1.4, Math.PI / 2, g);
  const [pl, pt, pw] = S.piece;
  flow([[x - half, 1.0, z], [x + half, 1.0, z]], Math.max(3, Math.round(len / (pl + 1.2))), new THREE.BoxGeometry(pl, pt * 2, pw * 2), M[S.mat], S.speed, {});
  g.userData.spec = S;
  machines.at(-1).stations = [{ n: 'Alimentación', x: -half + 1.5 }, ...S.heads.map((h, i) => ({ n: (h[2] === 'y' ? 'Cabezal lateral ' : i === 0 ? 'Cabezal superior ' : 'Cabezal ') + (i + 1), x: h[0] })), { n: 'Salida y paquetizado', x: half - 1 }];
  tagPick(g, code);
  return g;
}
function buildReman() {
  areas.reman = { name: 'Remanufactura', rect: [56, -60, 166, 34], cam: [108, -12, 92, .62, .62] };
  building({ x0: 60, z0: -56, x1: 112, z1: -18, h: 10, name: 'Nave 1 · Cepillado' });
  building({ x0: 60, z0: -12, x1: 112, z1: 30, h: 10, name: 'Nave 2 · Moldurado y finger-joint' });
  building({ x0: 118, z0: -56, x1: 160, z1: -12, h: 11, name: 'Nave 3 · Laminado y dimensionado' });
  LINE_SPECS.CP1.nave = LINE_SPECS.CP2.nave = 'Nave 1 · Cepillado';
  LINE_SPECS.MO1.nave = LINE_SPECS.MO2.nave = LINE_SPECS.FJ1.nave = LINE_SPECS.RE1.nave = 'Nave 2 · Moldurado y finger-joint';
  LINE_SPECS.LA1.nave = LINE_SPECS.DI1.nave = 'Nave 3 · Laminado y dimensionado';
  remanLine('CP1', 86, -46, 34); remanLine('CP2', 86, -29, 30);
  remanLine('MO1', 78, -1, 20); remanLine('MO2', 78, 12, 22); remanLine('RE1', 98, 22, 14); remanLine('FJ1', 99, 1, 16);
  // laminadora MLC: prensa larga con vigas
  const la = remanLine('LA1', 139, -42, 34);
  for (let k = -9; k <= 9; k += 1.5) box(.25, 2.8, 3.6, M.machineDark, k, 0, 0, la);
  for (let b = 0; b < 3; b++) box(9, .45, .19, M.woodMLC, -3 + b * .01, 2.25, -1 + b * .25, la);
  remanLine('DI1', 139, -22, 16);
  // puentes grúa en naves
  for (const [x0, x1, z0, z1, h] of [[60, 112, -56, -18, 10], [60, 112, -12, 30, 10], [118, 160, -56, -12, 11]]) {
    const cr = new THREE.Group(); root.add(cr); L.vehicles.push(cr);
    box(.6, .8, z1 - z0 - 1, M.yellow, 0, h - 2, (z0 + z1) / 2, cr);
    let u = rnd(); anims.push(dt => { u = (u + dt * .015) % 1; const k = u < .5 ? u * 2 : 2 - u * 2; cr.position.x = x0 + 3 + k * (x1 - x0 - 6); });
  }
  label('Nave 1 · Cepillado', [86, 12, -56], { area: true });
  label('Nave 2 · Moldurado', [86, 12, -12], { area: true });
  label('Nave 3 · MLC', [139, 13, -56], { area: true });
  areas.reman.labelPos = [108, 18, -60];
}

/* ===================================================== BODEGA Y DESPACHO */
function buildDispatch() {
  areas.despacho = { name: 'Bodega y despacho', rect: [56, -6, 206, 72], cam: [138, 30, 92, .45, .6] };
  building({ x0: 118, z0: -6, x1: 160, z1: 30, h: 9, name: 'Bodega de producto terminado', doors: [[160, 4, 0], [160, 16, 0]] });
  // bodega: racks con paquetes envueltos
  for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) for (let l = 0; l < 3; l++) pkg(4.1, 1.1, .9, 'stackWrap', 124 + c * 5.6, l * 1.05, 0 + r * 7, Math.PI / 2);
  // patios de acopio exterior
  plane(52, 26, M.ground, 86, .015, 50); plane(42, 26, M.ground, 139, .015, 50);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 8; c++) for (let l = 0; l < 1 + (r + c) % 3; l++) pkg(4.1, 1.15, 1, 'stackDry', 64 + c * 6, l * 1.1, 42 + r * 7.5, 0);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 6; c++) for (let l = 0; l < 1 + (r * c) % 2; l++) pkg(4.1, 1.15, 1, 'stackImp', 122 + c * 6.2, l * 1.1, 42 + r * 7.5, 0);
  label('Patio Cordillera', [86, 5, 38], { area: true }); label('Patio Humedal', [139, 5, 38], { area: true });
  // acopio mancha azul
  plane(22, 18, M.ground, 182, .015, 56);
  for (let c = 0; c < 3; c++) for (let r = 0; r < 2; r++) pkg(4.1, 1.15, 1, 'stackBlue', 176 + c * 6, 0, 52 + r * 7, 0);
  label('Acopio mancha azul', [182, 5, 48], { area: true });
  // andenes y camiones
  box(4, 1.2, 34, M.concrete, 162, 0, 12, root);
  const trucks = [];
  for (const [tz, mat] of [[4, M.truckCab], [20, M.truckCab2]]) {
    const t = truckModel(mat); root.add(t); L.vehicles.push(t);
    t.position.set(173, 0, tz); trucks.push(t);
  }
  // grúas horquilla: avanzan cargadas hasta el andén, bajan el paquete y vuelven en reversa
  for (let k = 0; k < 3; k++) {
    const f = forkliftModel(); root.add(f); L.vehicles.push(f);
    const carriage = f.userData.carriage, load = pkg(2.4, 1, .8, 'stackWrap', .75, .3, 0, Math.PI / 2, carriage);
    const route = smoothRoute([[114, 34 + k * 4], [134, 34 + k * 4], [150, 33 + k * 3], [158, 12 + k * 6]], false), tot = route.getLength();
    let s = k * .37;
    anims.push(dt => {
      s = (s + dt * 4 / (2 * tot)) % 1;
      const out = s < .5, raw = out ? s * 2 : 2 - s * 2, u = raw * raw * (3 - 2 * raw); // acelera y frena en cada extremo
      placeOnRoute(f, route, Math.min(.9999, u));
      load.visible = out || raw > .985;
      carriage.position.y = out ? .9 * Math.min(1, (1 - raw) * 6) : 0; // horquilla alta en tránsito, baja al dejar la carga
    });
  }
  machines.push({ code: 'DSP', name: 'Andenes de despacho', area: 'servicios', sector: 'Bodega y despacho', x: 166, z: 12, group: trucks[0], desc: 'Dos andenes para camión plano: carga lateral con grúa horquilla y control de despacho contra guía y romana.', stations: [] });
  tagPick(trucks[0], 'DSP'); tagPick(trucks[1], 'DSP');
  // oficinas, estacionamiento y romana
  const of = new THREE.Group(); root.add(of);
  box(24, 4, 12, M.office, 184, 0, -60, of); box(24.4, .3, 12.4, M.roof, 184, 4, -60, of);
  for (let k = -10; k <= 10; k += 2.5) box(1.6, 1.4, .1, M.glass, 184 + k, 1.6, -53.95, of);
  label('Oficinas', [184, 16, -60], { area: true, b: true });
  // Identidad de la empresa ficticia: techo pintado (visible desde la portada) y letrero sobre la fachada.
  const COMPANY = '__COMPANY__';
  const essTex = canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = '#13263a'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#d8b878'; g.lineWidth = 9; g.strokeRect(16, 16, w - 32, h - 32);
    g.fillStyle = '#d8b878'; g.font = 'bold 150px Arial, Helvetica, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(COMPANY, w / 2, h / 2 + 8);
  });
  essTex.wrapS = essTex.wrapT = THREE.ClampToEdgeWrapping;
  const essMat = new THREE.MeshStandardMaterial({ map: essTex, roughness: .7, metalness: .02 });
  plane(22, 10, essMat, 184, 4.18, -60, of);
  const signGeo = new THREE.PlaneGeometry(16, 8);
  for (const [z, ry] of [[-53.75, 0], [-53.85, Math.PI]]) { const sg = new THREE.Mesh(signGeo, essMat); sg.position.set(184, 10.6, z); sg.rotation.y = ry; of.add(sg); }
  box(.3, 3.4, .3, M.steel, 178, 4.15, -53.8, of); box(.3, 3.4, .3, M.steel, 190, 4.15, -53.8, of);
  plane(30, 16, M.asphalt, 185, .03, -36);
  const paints = [M.truckCab, M.steelLight, M.red, M.office, M.trim, M.kilnDoor];
  for (let k = 0; k < 8; k++) { if (k === 5) continue; const c = carModel(paints[k % paints.length]); c.position.set(174 + k * 3.2, 0, -38 + (k % 2 ? .25 : -.15)); c.rotation.y = Math.PI / 2 + (k % 3 - 1) * .03; root.add(c); }
  for (let k = 0; k <= 8; k++) roadMarking(172.4 + k * 3.2, -40.6, 172.4 + k * 3.2, -35.6, .12, false); // estacionamientos
  // camión que circula por el camino público
  const road = new THREE.Group(), roadTruck = truckModel(M.truckCab2, true); road.add(roadTruck); root.add(road); L.vehicles.push(road);
  const rx0 = SITE.x0 + 4, rx1 = SITE.x1 + (HERO ? -4 : 54), span = rx1 - rx0; let rx = span * .35;
  anims.push(dt => { rx = (rx + dt * 7.5) % span; road.position.set(rx0 + rx, 0, 73.3); const edge = Math.min(rx, span - rx); roadTruck.scale.setScalar(Math.min(1, edge / 6)); roadTruck.visible = edge > .3; });
  contactShadow(184, -60, 24, 12, 0, 2); contactShadow(162, 12, 4, 34, 0, 1.2); contactShadow(209, 50, 3, 3, 0, .8);
  box(18, .35, 3.4, M.steel, 204, 0, 58, root); box(3, 3, 3, M.office, 209, 0, 50, root);
  label('Romana', [204, 4, 58], { b: true, code: 'Romana' });
  areas.despacho.labelPos = [150, 14, -6];
}

/* ===================================================== PORTADA: LOTE GUÍA */
// Un lote dorado recorre el flujo principal (trozo → aserradero → secado → remanufactura → despacho);
// en la portada la cámara lo sigue mientras gira, así el giro cuenta el proceso en vez de sólo mostrarlo.
const HERO_ROUTE = [[-128, 0], [-74, 0], [-10, 0], [-6, -30], [46, -30], [54, -30], [54, 5], [116, 9], [116, 12], [172, 12]];
const HERO_LOT_SPEED = 8.5, HERO_FOLLOW = .55, heroFocus = new THREE.Vector3();
let heroLot = null;
function buildHeroLot() {
  if (!HERO) return;
  const g = new THREE.Group(); root.add(g);
  box(4.6, 2.2, 2.2, M.hi, 0, .25, 0, g);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(.55, .55, 22, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: .32, side: THREE.DoubleSide, depthWrite: false }));
  beam.position.y = 11; g.add(beam);
  const ring = new THREE.Mesh(new THREE.RingGeometry(3.4, 4.4, 48), new THREE.MeshBasicMaterial({ color: 0xd8b878, transparent: true, opacity: .6, side: THREE.DoubleSide, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = .12; g.add(ring);
  const segs = []; let total = 0;
  for (let i = 1; i < HERO_ROUTE.length; i++) { const [x0, z0] = HERO_ROUTE[i - 1], [x1, z1] = HERO_ROUTE[i], l = Math.hypot(x1 - x0, z1 - z0); segs.push({ x0, z0, x1, z1, l, at: total }); total += l; }
  heroLot = { g, ring, segs, total, u: 0, t: 0 };
  const place = () => {
    const L = heroLot, s = L.segs.find(q => L.u <= q.at + q.l) || L.segs[L.segs.length - 1], k = (L.u - s.at) / s.l;
    g.position.set(s.x0 + (s.x1 - s.x0) * k, 0, s.z0 + (s.z1 - s.z0) * k);
    g.rotation.y = Math.atan2(-(s.z1 - s.z0), s.x1 - s.x0);
  };
  place();
  anims.push(dt => {
    const L = heroLot; L.u = (L.u + dt * HERO_LOT_SPEED) % L.total; L.t += dt; place();
    const p = (L.t % 2.2) / 2.2; L.ring.scale.setScalar(1 + p * 1.4); L.ring.material.opacity = .6 * (1 - p);
  });
}

/* ===================================================== FLUJO DE MADERA */
const FLOW_STAGES = [
  ['Trozo', '#8a6a45', [[-128, 0], [-90, 0], [-74, 0]]],
  ['Madera verde', '#c9a46c', [[-74, 0], [-20, 0], [-10, 0], [-6, -20], [-6, -30], [10, -30]]],
  ['Bruto seco', '#d9a441', [[46, -30], [54, -30], [54, -37], [62, -37]]],
  ['Bruto seco', '#d9a441', [[54, -30], [54, 5], [62, 5]]],
  ['Bruto seco', '#d9a441', [[54, -30], [54, -60], [139, -60], [139, -56]]],
  ['Producto terminado', '#2f6b4f', [[112, 9], [116, 9], [116, 12], [118, 12]]],
  ['Producto terminado', '#2f6b4f', [[139, -12], [139, -6]]],
  ['Producto terminado', '#2f6b4f', [[160, 12], [172, 12]]],
  ['Impregnado', '#7c9b5a', [[-20, 10], [-40, 30], [-50, 40]]],
];
function buildFlow() {
  const tex = canvasTex(64, 16, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(8, 2); g.lineTo(30, 8); g.lineTo(8, 14); g.lineTo(16, 8); g.closePath(); g.fill(); });
  tex.wrapS = THREE.RepeatWrapping;
  const seen = new Set(); const legend = [];
  for (const [name, col, pts] of FLOW_STAGES) {
    if (!seen.has(name)) { seen.add(name); legend.push(`<span><i style="background:${col}"></i>${tx(name)}</span>`); }
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1], len = Math.hypot(bx - ax, bz - az);
      const t = tex.clone(); t.needsUpdate = true; t.repeat.set(len / 2.2, 1);
      const mat = new THREE.MeshBasicMaterial({ map: t, color: col, transparent: true, depthWrite: false, opacity: .95 });
      const p = new THREE.Mesh(new THREE.PlaneGeometry(len, 1.1), mat);
      p.rotation.x = -Math.PI / 2; p.rotation.z = Math.atan2(-(bz - az), bx - ax); p.position.set((ax + bx) / 2, .12, (az + bz) / 2);
      root.add(p); L.flow.push(p);
      const base = new THREE.Mesh(new THREE.PlaneGeometry(len, 1.6), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: .18, depthWrite: false }));
      base.rotation.copy(p.rotation); base.position.set(p.position.x, .1, p.position.z); root.add(base); L.flow.push(base);
      anims.push(dt => { t.offset.x -= dt * 1.2; });
    }
  }
  $('flow-legend').innerHTML = legend.join('');
}

/* ===================================================== CÁMARA ORBITAL */
// Quintica con velocidad y aceleración iniciales: cambiar de etapa durante un
// viaje no reinicia el movimiento desde cero. El destino queda exacto y en reposo.
function cameraCurve(from, to, velocity, acceleration, duration) {
  const d = to - from, v = velocity * duration, a = acceleration * duration * duration;
  return [from, v, a / 2, 10 * d - 6 * v - 1.5 * a, -15 * d + 8 * v + 1.5 * a, 6 * d - 3 * v - .5 * a];
}
function sampleCameraCurve(c, u, duration) {
  return {
    value: c[0] + u * (c[1] + u * (c[2] + u * (c[3] + u * (c[4] + u * c[5])))),
    velocity: (c[1] + u * (2 * c[2] + u * (3 * c[3] + u * (4 * c[4] + u * 5 * c[5])))) / duration,
    acceleration: (2 * c[2] + u * (6 * c[3] + u * (12 * c[4] + u * 20 * c[5]))) / (duration * duration),
  };
}
class Orbit {
  constructor(cam, dom) {
    this.cam = cam; this.dom = dom; this.target = new THREE.Vector3(); this.r = 200; this.theta = .9; this.phi = .9;
    this.goal = null; this.zoomGoal = null; this.minR = 6; this.maxR = 950; this.onChange = () => {};
    this.dragGoal = null; this.velocity = Array(6).fill(0); this.acceleration = Array(6).fill(0);
    this.onInteract = () => {};
    if (HERO) return;
    const st = { mode: null, x: 0, y: 0, pts: new Map(), d0: 0, moved: 0 };
    dom.addEventListener('contextmenu', e => e.preventDefault());
    dom.addEventListener('pointerdown', e => {
      dom.setPointerCapture(e.pointerId); st.pts.set(e.pointerId, [e.clientX, e.clientY]); st.mode = (e.button === 2 || e.shiftKey) ? 'pan' : 'rot';
      st.x = e.clientX; st.y = e.clientY; st.moved = 0; this.lastMoved = 0;
      if (st.pts.size === 2) { const [a, b] = [...st.pts.values()]; st.d0 = Math.hypot(a[0] - b[0], a[1] - b[1]); st.c0 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; }
      this.cancelTravel(); this.onInteract();
    });
    dom.addEventListener('pointermove', e => {
      if (!st.pts.has(e.pointerId)) return;
      st.pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (st.pts.size === 2) {
        const [a, b] = [...st.pts.values()], d = Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1])), c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        this.zoom(st.d0 / d, true); this.pan(c[0] - st.c0[0], c[1] - st.c0[1], true); st.d0 = d; st.c0 = c; st.moved += 10; return;
      }
      const dx = e.clientX - st.x, dy = e.clientY - st.y; st.x = e.clientX; st.y = e.clientY; st.moved += Math.abs(dx) + Math.abs(dy);
      if (st.mode === 'pan') this.pan(dx, dy, true);
      else if (reduceMotion) { this.theta -= dx * .005; this.phi = Math.min(1.52, Math.max(.08, this.phi - dy * .0045)); this.update(); }
      else {
        const input = this.dragGoal || { t: this.target.clone(), theta: this.theta, phi: this.phi };
        input.theta -= dx * .005; input.phi = Math.min(1.52, Math.max(.08, input.phi - dy * .0045)); this.dragGoal = input; invalidate();
      }
    });
    const up = e => {
      st.pts.delete(e.pointerId); this.lastMoved = st.moved;
      if (!st.pts.size) st.mode = null;
      else { const [p] = st.pts.values(); st.x = p[0]; st.y = p[1]; }
    };
    dom.addEventListener('pointerup', up); dom.addEventListener('pointercancel', up);
    dom.addEventListener('wheel', e => { e.preventDefault(); this.cancelTravel(false); this.onInteract(); this.zoom(Math.exp(Math.max(-220, Math.min(220, e.deltaY)) * .0013), true); }, { passive: false });
  }
  cancelTravel(clearZoom = true) {
    this.goal = null; this.dragGoal = null; this.velocity.fill(0); this.acceleration.fill(0);
    if (clearZoom) this.zoomGoal = null;
  }
  zoom(f, smooth = false) {
    const next = Math.min(this.maxR, Math.max(this.minR, (this.zoomGoal || this.r) * f));
    if (smooth && !reduceMotion) { this.zoomGoal = next; invalidate(); }
    else { this.zoomGoal = null; this.r = next; this.update(); }
  }
  pan(dx, dy, smooth = false) {
    const k = this.r * .0016, f = new THREE.Vector3(Math.sin(this.theta), 0, Math.cos(this.theta)), rgt = new THREE.Vector3(f.z, 0, -f.x);
    if (smooth && !reduceMotion) {
      const input = this.dragGoal || { t: this.target.clone(), theta: this.theta, phi: this.phi };
      input.t.addScaledVector(rgt, -dx * k).addScaledVector(f, -dy * k); this.dragGoal = input; invalidate();
    } else { this.target.addScaledVector(rgt, -dx * k).addScaledVector(f, -dy * k); this.update(); }
  }
  set(target, radius, theta, phi, instant = false, options = {}) {
    const t = new THREE.Vector3(...target), r = Math.min(this.maxR, Math.max(this.minR, radius));
    const th = theta ?? this.theta, ph = Math.max(.08, Math.min(1.52, phi ?? this.phi));
    this.zoomGoal = null; this.dragGoal = null;
    if (instant || reduceMotion) { this.cancelTravel(); this.target.copy(t); this.r = r; this.theta = th; this.phi = ph; this.update(); return; }
    const dtheta = ((th - this.theta + Math.PI) % TAU + TAU) % TAU - Math.PI;
    const distance = this.target.distanceTo(t);
    const duration = options.tour ? Math.min(3.6, 2.15 + distance / 170) : Math.min(2.7, 1.32 + distance / 205 + Math.abs(Math.log(r / this.r)) * .22);
    const from = [this.target.x, this.target.y, this.target.z, Math.log(this.r), this.theta, this.phi];
    const to = [t.x, t.y, t.z, Math.log(r), this.theta + dtheta, ph];
    this.goal = { t, r, theta: this.theta + dtheta, phi: ph, elapsed: 0, duration, paused: false,
      // Un pequeño alejamiento conserva el contexto del recorrido entre sectores.
      lift: options.tour ? Math.min(.12, distance / 1300) : 0,
      curves: from.map((x, i) => cameraCurve(x, to[i], this.velocity[i], this.acceleration[i], duration)) };
    invalidate();
  }
  tick(dt) {
    if (Math.abs(tiltTX - tiltX) + Math.abs(tiltTY - tiltY) > .0005 && !reduceMotion) { const k = 1 - Math.exp(-dt * 3.2); tiltX += (tiltTX - tiltX) * k; tiltY += (tiltTY - tiltY) * k; this.update(); }
    if (this.goal) {
      const G = this.goal;
      if (G.paused) return;
      G.elapsed += dt;
      const u = Math.min(1, G.elapsed / G.duration), samples = G.curves.map(c => sampleCameraCurve(c, u, G.duration));
      if (G.lift) {
        const s = Math.sin(Math.PI * u), c = Math.cos(Math.PI * u);
        samples[3].value += G.lift * s ** 4;
        samples[3].velocity += G.lift * 4 * Math.PI * s ** 3 * c / G.duration;
        samples[3].acceleration += G.lift * 4 * Math.PI ** 2 * (3 * s * s * c * c - s ** 4) / (G.duration * G.duration);
      }
      this.target.set(samples[0].value, samples[1].value, samples[2].value);
      this.r = Math.max(this.minR, Math.min(this.maxR, Math.exp(samples[3].value)));
      this.theta = samples[4].value; this.phi = Math.max(.08, Math.min(1.52, samples[5].value));
      this.velocity = samples.map(s => s.velocity); this.acceleration = samples.map(s => s.acceleration);
      if (u === 1) {
        this.target.copy(G.t); this.r = G.r; this.theta = G.theta; this.phi = G.phi;
        this.goal = null; this.velocity.fill(0); this.acceleration.fill(0);
      }
      this.update();
      return;
    }
    if (this.dragGoal) {
      const G = this.dragGoal, k = 1 - Math.exp(-dt * 26);
      this.target.lerp(G.t, k); this.theta += (G.theta - this.theta) * k; this.phi += (G.phi - this.phi) * k;
      if (this.target.distanceTo(G.t) < .002 && Math.abs(G.theta - this.theta) + Math.abs(G.phi - this.phi) < .00012) {
        this.target.copy(G.t); this.theta = G.theta; this.phi = G.phi; this.dragGoal = null;
      }
      this.update();
    }
    if (this.zoomGoal != null) {
      this.r += (this.zoomGoal - this.r) * (1 - Math.exp(-dt * 14));
      if (Math.abs(this.zoomGoal - this.r) < .02) { this.r = this.zoomGoal; this.zoomGoal = null; }
      this.update();
    } else if (!this.dragGoal && SITE_TOUR && playing && !reduceMotion && !this.goal) {
      this.theta += dt * .022; this.update(); // recorrido: deriva lenta alrededor del área elegida
    } else if (!this.dragGoal && HERO && !SITE_TOUR && playing && !reduceMotion && heroView) {
      // Portada: giro continuo (una vuelta cada HERO_TURN_S) con arranque suave; radio y altura fijos
      // para que el encuadre y el mapa de sombras no oscilen.
      heroTime += dt;
      const ramp = Math.min(1, heroTime / HERO_EASE_S);
      heroAngle += dt * (2 * Math.PI / HERO_TURN_S) * ramp * ramp * (3 - 2 * ramp);
      this.theta = heroView.theta + heroAngle;
      this.phi = heroView.phi; this.r = heroView.r;
      if (heroLot) { // la cámara sigue al lote, a medio camino entre él y el centro de la planta
        const p = heroLot.g.position;
        heroFocus.set(HERO_TARGET[0] + (p.x - HERO_TARGET[0]) * HERO_FOLLOW, 0, HERO_TARGET[2] + (p.z - HERO_TARGET[2]) * HERO_FOLLOW);
        this.target.lerp(heroFocus, 1 - Math.exp(-dt * 1.1));
      }
      this.update();
    } else if (!this.dragGoal && autoRotate && playing) { this.theta += dt * .07; this.update(); }
  }
  update() {
    const th = this.theta + tiltX * .07, ph = Math.max(.08, Math.min(1.52, this.phi - tiltY * .045)), s = Math.sin(ph);
    this.cam.position.set(this.target.x + this.r * s * Math.sin(th), this.target.y + this.r * Math.cos(ph), this.target.z + this.r * s * Math.cos(th));
    this.cam.lookAt(this.target); cameraDirty = true; this.onChange();
  }
}

/* ===================================================== UI DEL VISOR */
let selected = null, isolated = false, measuring = false, meas = [], measObjs = [];
const raycaster = new THREE.Raycaster(), ndc = new THREE.Vector2();
const ORIENT = { iso: [.85, .78], top: [0, .08], front: [0, 1.0], end: [Math.PI / 2, 1.0] };
let orient = 'iso', currentArea = 'all';
const isolateStates = new Map();
const OVERVIEW_TARGET = [24, 0, -8];
// Vista de entrada del visor (planta completa, perspectiva): baja y cercana, mirando la línea desde el patio.
const START_VIEW = Object.assign({ target: [22, 0, 6], theta: 0, phi: 1.0, scale: .55 }, globalThis.ESSMOR_START_VIEW || {});
function overviewView(theta, phi) {
  if (!HERO && orient === 'iso') return [START_VIEW.target, overviewRadius(START_VIEW.theta, START_VIEW.phi) * START_VIEW.scale, START_VIEW.theta, START_VIEW.phi];
  // Recorrido del sitio: la toma general queda un 20 % más cerca que el encuadre completo.
  return [OVERVIEW_TARGET, overviewRadius(theta, phi) / (SITE_TOUR ? 1.2 : 1), theta, phi];
}

const MACHINE_DETAILS_EN = {
  GRU: 'A grapple loader moves logs from diameter-sorted stacks and supplies the debarker infeed deck.',
  MES: 'The chain deck separates and aligns logs before debarking and controls the feed rate of the line.',
  DES: 'The ring rotor removes bark. Bark is routed to the biomass boiler as fuel.',
  SP1: 'Twin bandsaws break logs into a central cant and sideboards. This stage determines sawn-timber recovery.',
  CAN: 'Sideboards are scanned and edged to the selected width. Edge offcuts are chipped.',
  MUL: 'A circular saw arbor divides the central cant into boards of commercial thickness.',
  TRZ: 'Crosscut saws trim boards to commercial lengths and remove end defects.',
  CLA: 'Green boards are sorted by dimensions and quality before stacking.',
  ENC: 'Boards are stacked in layers with spacers that allow air to circulate during kiln drying.',
  CAL: 'Bark, sawdust and chips supply the biomass boiler, which provides heat for the drying kilns.',
  KIL: 'Conventional drying kilns use heat from the biomass boiler to reduce timber moisture before further processing.',
  AUT: 'Vacuum-pressure treatment introduces a copper-based preservative for timber intended for exterior use.',
  PO1: 'Posts are debarked and rounded for agricultural and fencing applications before treatment.',
  CP1: 'A four-sided planer processes dimensioned dry radiata pine. It handles long production runs in the demonstration dataset.',
  CP2: 'This planer processes treated timber for exterior boards, structural sections and decking.',
  MO1: 'A multi-head moulder produces interior trim profiles. Profile changeovers affect the operating sequence.',
  MO2: 'A moulder produces cladding, tongue-and-groove boards, flooring and decking. Cutting tools are configured by profile.',
  RE1: 'A horizontal bandsaw resaws thicker timber into thinner boards for packaging and industrial uses.',
  FJ1: 'Defect cutting, finger milling, adhesive application and pressing join short clear lengths into longer blanks.',
  LA1: 'Laminations are glued and hydraulically pressed to produce laminated timber beams.',
  DI1: 'The cut-to-size line processes lower-grade timber for pallets and industrial packaging.',
  DSP: 'Flatbed loading bays use forklift handling and dispatch checks against shipping documents and the weighbridge.',
};
const TOUR = [
  { area: 'patio', title: ['Patio de trozos', 'Log yard'], copy: ['La materia prima se ordena por diámetro. El cargador abastece la línea y conecta el acopio con el aserradero.', 'Raw logs are sorted by diameter. The loader connects yard storage to the sawmill infeed.'] },
  { area: 'aserradero', title: ['Aserradero', 'Sawmill'], copy: ['Descortezado, aserrado y clasificación convierten el trozo en tablas. Las estaciones permiten observar cada paso de la línea.', 'Debarking, sawing and sorting turn logs into boards. Individual stations reveal each step of the line.'] },
  { area: 'secado', title: ['Cámaras de secado', 'Drying kilns'], copy: ['La madera encastillada recibe el calor de la caldera de biomasa. El secado prepara las piezas para su siguiente proceso.', 'Stacked boards receive heat from the biomass boiler. Drying prepares the timber for its next process.'] },
  { area: 'reman', title: ['Remanufactura', 'Remanufacturing'], copy: ['Cepillado, moldurado, finger-joint y laminado agregan valor. Seleccione una máquina para consultar sus indicadores de demostración.', 'Planing, moulding, finger-jointing and lamination add value. Select a machine to review its demonstration indicators.'] },
  { area: 'imp', title: ['Impregnación', 'Timber preservation'], copy: ['Una ruta complementaria de la planta protege madera para uso exterior. El autoclave aplica un ciclo de vacío y presión.', 'A complementary route protects timber for exterior use. The autoclave applies a vacuum-pressure cycle.'] },
  { area: 'despacho', title: ['Bodega y despacho', 'Warehouse & dispatch'], copy: ['Los paquetes terminados pasan al acopio y a los andenes. El recorrido conecta el proceso industrial con la salida del producto.', 'Finished bundles move to storage and loading bays, connecting the industrial process to product dispatch.'] },
];
const tour = { active: false, playing: false, index: 0, elapsed: 0, duration: 11 };
function syncPlayback() {
  syncMotionState();
  $('t-anim').setAttribute('aria-pressed', String(playing));
  $('anim-text').textContent = tx(playing ? 'Pausar proceso' : 'Reanudar proceso');
  $('play-icon').innerHTML = playing ? '<path d="M8 5v14M16 5v14"/>' : '<path d="M7 5l12 7-12 7z"/>';
  $('auto-rotate').setAttribute('aria-pressed', String(autoRotate));
}
function stopTour() {
  if (tour.active && controls?.goal) controls.cancelTravel();
  tour.active = false; tour.playing = false;
  $('tour-card').hidden = true; $('tour-start').setAttribute('aria-pressed', 'false');
  $('tour-card').classList.remove('tour-transitioning'); $('tour-card').dataset.playing = 'false';
  document.body.classList.remove('tour-open');
}
function syncTour() {
  const step = TOUR[tour.index];
  $('tour-card').hidden = !tour.active; document.body.classList.toggle('tour-open', tour.active);
  $('tour-card').dataset.tourStep = String(tour.index); $('tour-card').dataset.playing = String(tour.playing);
  $('tour-card').classList.toggle('tour-transitioning', !!controls?.goal && !controls.goal.paused);
  $('tour-start').setAttribute('aria-pressed', String(tour.active));
  $('tour-index').textContent = String(tour.index + 1).padStart(2, '0') + ' / 06';
  $('tour-name').textContent = step.title[LANG === 'en' ? 1 : 0];
  $('tour-copy').textContent = step.copy[LANG === 'en' ? 1 : 0];
  $('tour-prev').disabled = tour.index === 0; $('tour-next').disabled = tour.index === TOUR.length - 1;
  const playLabel = t(tour.playing ? 'Pausar recorrido' : 'Reanudar recorrido', tour.playing ? 'Pause tour' : 'Resume tour');
  $('tour-play').setAttribute('aria-label', playLabel); $('tour-play').title = playLabel;
  $('tour-play').setAttribute('aria-pressed', String(tour.playing));
  $('tour-play').innerHTML = tour.playing ? '<svg viewBox="0 0 24 24"><path d="M8 6v12M16 6v12"/></svg>' : '<svg viewBox="0 0 24 24"><path d="m8 5 12 7-12 7z"/></svg>';
  $('tour-dots').querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', String(i === tour.index)));
  $('tour-progress').style.transform = 'scaleX(' + Math.min(1, tour.elapsed / tour.duration) + ')';
}
function tourStep(index) {
  tour.index = Math.max(0, Math.min(TOUR.length - 1, index)); tour.elapsed = 0;
  goArea(TOUR[tour.index].area, { tour: true }); syncTour(); invalidate();
  const copy = $('tour-card').querySelector('.tour-copyblock');
  if (!reduceMotion && copy?.animate) {
    copy.getAnimations?.().forEach(a => a.cancel());
    copy.animate([{ opacity: .15, transform: 'translateY(6px)' }, { opacity: 1, transform: 'translateY(0)' }], { duration: 620, easing: 'cubic-bezier(.22,1,.36,1)' });
  }
}
function startTour() {
  if (tour.active) { stopTour(); return; }
  autoRotate = false; syncPlayback(); orient = 'iso';
  document.querySelectorAll('[data-orient]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.orient === 'iso')));
  if (measuring) { measuring = false; $('t-meas').setAttribute('aria-pressed', 'false'); $('cw').classList.remove('measuring'); }
  tour.active = true; tour.playing = !reduceMotion; tourStep(0);
}
function tickTour(dt) {
  if (!tour.active || !tour.playing) return;
  tour.elapsed += dt;
  $('tour-progress').style.transform = 'scaleX(' + Math.min(1, tour.elapsed / tour.duration) + ')';
  if (tour.elapsed >= tour.duration) {
    if (tour.index < TOUR.length - 1) tourStep(tour.index + 1);
    else { tour.playing = false; syncTour(); }
  }
}
function kpiHTML(m) {
  const k = KPI.maq && KPI.maq[m.kpi || m.code];
  const tile = (value, label, cls = '') => `<div class="${cls}"><b>${value}</b><span>${label}</span></div>`;
  if (!k) {
    if (['SP1', 'MUL', 'CAN', 'TRZ', 'CLA', 'DES', 'MES', 'ENC'].includes(m.code) && KPI.ase) {
      const a = KPI.ase;
      return `<div class="kpi-grid">${tile(nf(a.tonDia, 0) + ' t', t('Trozos por día', 'Logs per day'))}${tile(nf(a.trozosDia, 0), t('Trozos/día', 'Logs/day'))}${tile(pf(a.lamp, 1), t('Lampazo y canto', 'Slabs and edging'))}${tile(pf(a.rend, 1), t('Rendimiento aserrado', 'Sawmill recovery'))}</div><p class="note">${t('Indicadores del aserradero', 'Sawmill indicators')} ${esc(periodText(KPI.periodo || ''))}. ${t('Fuente: Aserrío de trozos (demo).', 'Source: log-sawing dataset (demo).')}</p>`;
    }
    return '';
  }
  const cls = (v, ref, inv) => v == null || ref == null ? '' : (inv ? v <= ref : v >= ref) ? 'ok' : 'bad';
  let h = `<div class="kpi-grid">${k.prod != null ? tile(nf(k.prod / 1000, 0) + ' t', `${t('Producción', 'Production')} ${esc(periodText(KPI.periodo || ''))}`) : ''}`;
  if (k.oee != null) h += tile(pf(k.oee * 100, 1), `OEE${k.meta != null ? ' · ' + t('meta', 'target') + ' ' + pf(k.meta * 100, 0) : ''}`, cls(k.oee, k.meta));
  else if (k.kgml != null) h += tile(nf(k.kgml, 2), 'kg/ml');
  if (k.merma != null) h += tile(pf(k.merma, 2), t('Merma', 'Waste') + (KPI.plant?.merma != null ? ' · ' + t('planta', 'plant') + ' ' + pf(KPI.plant.merma, 2) : ''), cls(k.merma, KPI.plant?.merma, true));
  if (k.det != null) h += tile(pf(k.det, 1), t('Turno detenido', 'Shift downtime'));
  h += '</div>';
  if (k.cause) h += `<p class="note"><b>${t('Principal detención:', 'Main downtime cause:')}</b> ${esc(tx(k.cause))}${k.mtbf ? ` · ${t('una falla cada', 'one failure every')} ${nf(k.mtbf, 1)} h ${t('de operación', 'of operation')}` : ''}.</p>`;
  const series = (k.serie || []).filter(x => x.oee != null && Number.isFinite(Number(x.oee)));
  if (series.length > 2) {
    const v = series.map(x => x.oee), mx = Math.max(...v, k.meta || 0) * 1.05, mn = Math.min(...v) * .92, span = mx - mn || 1, W = 240, H = 44;
    const pts = v.map((y, i) => `${(i / (v.length - 1) * W).toFixed(1)},${(H - (y - mn) / span * H).toFixed(1)}`).join(' ');
    const my = k.meta != null ? (H - (k.meta - mn) / span * H).toFixed(1) : null;
    h += `<div class="spark"><span class="section-title">${t('OEE mensual', 'Monthly OEE')} ${esc(periodText(series[0].mes))}–${esc(periodText(series.at(-1).mes))}</span><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${t('Tendencia mensual de OEE. Línea discontinua: meta.', 'Monthly OEE trend. Dashed line: target.')}">${my !== null ? `<line x1="0" x2="${W}" y1="${my}" y2="${my}" stroke="#b68259" stroke-dasharray="3 4" stroke-width="1"/>` : ''}<polyline points="${pts}" fill="none" stroke="#168d7d" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></svg></div>`;
  }
  return h;
}
function revealInfo() {
  if (!reduceMotion && $('info').animate) $('info').animate([{ opacity: .25, transform: 'translateY(7px)' }, { opacity: 1, transform: 'translateY(0)' }], { duration: 430, easing: 'cubic-bezier(.22,1,.36,1)' });
}
function showInfo(m) {
  const info = $('info');
  if (!m) {
    const P = KPI.plant || {};
    info.innerHTML = `<span class="tag">${t('Vista general', 'Plant overview')}</span><h2>${t('Del trozo<br>al paquete.', 'From log<br>to bundle.')}</h2>
      <p class="note">${t('Explore una planta ficticia de remanufactura de pino radiata. Seleccione una máquina o siga el recorrido guiado.', 'Explore a fictional radiata pine processing plant. Select a machine or follow the guided tour.')}</p>
      ${P.oee != null ? `<div class="kpi-grid"><div><b>${pf(P.oee * 100, 1)}</b><span>${t('OEE planta', 'Plant OEE')}</span></div><div><b>${pf(P.merma, 2)}</b><span>${t('Merma planta', 'Plant waste')}</span></div><div><b>${nf(P.prod / 1000, 0)} t</b><span>${t('Producción', 'Production')} ${esc(periodText(KPI.periodo || ''))}</span></div>${P.det != null ? `<div><b>${pf(P.det, 1)}</b><span>${t('Turno detenido', 'Shift downtime')}</span></div>` : ''}</div>` : ''}`;
    $('panel-index').textContent = '3D / 00'; revealInfo(); return;
  }
  info.innerHTML = `<span class="tag">${esc(tx(m.sector || areas[m.area]?.name || ''))}</span><h2>${esc(tx(m.name))}</h2>
    <dl><dt>${t('Código', 'Code')}</dt><dd>${esc(m.code)}</dd><dt>${t('Ubicación', 'Location')}</dt><dd>x ${nf(m.x, 0)} · z ${nf(m.z, 0)} m</dd></dl>
    <p class="note">${esc(LANG === 'en' ? (MACHINE_DETAILS_EN[m.code] || m.desc || '') : (m.desc || ''))}</p>${kpiHTML(m)}`;
  $('panel-index').textContent = '3D / ' + String(machines.indexOf(m) + 1).padStart(2, '0'); revealInfo();
}
function showAreaInfo(key) {
  const step = TOUR.find(s => s.area === key);
  if (!step) { showInfo(null); return; }
  $('info').innerHTML = `<span class="tag">${t('Exploración por sector', 'Area exploration')}</span><h2>${esc(step.title[LANG === 'en' ? 1 : 0])}</h2><p class="note">${esc(step.copy[LANG === 'en' ? 1 : 0])}</p><p class="note">${t('Seleccione una máquina para abrir su ficha de proceso.', 'Select a machine to open its process details.')}</p>`;
  $('panel-index').textContent = '3D / ' + String(TOUR.indexOf(step) + 1).padStart(2, '0'); revealInfo();
}
function select(code, opts = {}) {
  if (!opts.tour && !HERO) stopTour();
  const m = machines.find(x => x.code === code) || null;
  selected = m;
  document.querySelectorAll('#ml button').forEach(b => b.setAttribute('aria-pressed', String(!!m && b.dataset.code === code)));
  labels.forEach(l => l.el.classList.toggle('sel', !!m && l.id === code));
  showInfo(m);
  $('focus-selection').disabled = !m; $('isolate').disabled = !m;
  if (isolated) setIsolate(!!m);
  cameraDirty = true; invalidate();
  const sp = $('stations-panel');
  if (m && m.stations && m.stations.length) {
    sp.hidden = false; $('stations-title').textContent = `${m.code} · ${tx(m.name).toUpperCase()} · ${t('ESTACIONES', 'STATIONS')}`;
    $('station-chips').innerHTML = m.stations.map((s, i) => `<button data-st="${i}" aria-pressed="false">${esc(tx(s.n))}</button>`).join('');
    if (!reduceMotion && $('station-chips').animate) $('station-chips').animate([{ opacity: .3, transform: 'translateY(5px)' }, { opacity: 1, transform: 'translateY(0)' }], { duration: 460, easing: 'cubic-bezier(.22,1,.36,1)' });
  } else sp.hidden = true;
  if (m && opts.focus !== false) focusMachine(m);
}
function machineBox(m) { const b = new THREE.Box3().setFromObject(m.group); return b; }
function focusMachine(m, st) {
  overviewLocked = false;
  const b = machineBox(m), c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3());
  if (st) { const p = new THREE.Vector3(m.x + (st.x || 0), 1.2, m.z + (st.z || 0)); controls.set([p.x, p.y, p.z], 9, controls.theta, Math.min(controls.phi, 1.05)); return; }
  controls.set([c.x, Math.min(c.y, 2), c.z], Math.max(16, Math.max(s.x, s.z) * 1.5), controls.theta, Math.min(Math.max(controls.phi, .55), 1.05));
}
function applyLayers() {
  L.walls.forEach(w => w.visible = $('t-walls').getAttribute('aria-pressed') === 'true');
  L.roofs.forEach(r => r.visible = $('t-roof').getAttribute('aria-pressed') === 'true');
  if (L.grid) L.grid.visible = $('t-grid').getAttribute('aria-pressed') === 'true';
  L.flow.forEach(f => f.visible = $('t-flow').getAttribute('aria-pressed') === 'true');
  L.vehicles.forEach(v => v.visible = $('t-veh').getAttribute('aria-pressed') === 'true');
  invalidate();
}
function setIsolate(on) {
  on = !!on && !!selected;
  if (on && !isolated) root.children.forEach(o => isolateStates.set(o, o.visible));
  isolated = on; $('isolate').setAttribute('aria-pressed', String(on));
  if (on) {
    const keep = selected.group;
    root.children.forEach(o => {
      let ancestor = keep, contains = false;
      while (ancestor) { if (ancestor === o) { contains = true; break; } ancestor = ancestor.parent; }
      o.visible = o === ground || contains;
    });
  } else {
    isolateStates.forEach((visible, o) => o.visible = visible); isolateStates.clear(); applyLayers();
  }
  labels.forEach(l => l.hide = on && l.id !== selected?.code);
  cameraDirty = true; invalidate();
}
function overviewRadius(theta = ORIENT.iso[0], phi = ORIENT.iso[1]) {
  const aspect = camera?.aspect || 1.6, tanV = Math.tan(38 * Math.PI / 360), tanH = tanV * aspect;
  const margin = HERO ? HERO_BASE : 12;
  let radius = 200;
  for (const x of [SITE.x0 - margin, SITE.x1 + margin]) for (const z of [SITE.z0 - margin, SITE.z1 + margin]) for (const y of [0, 22]) {
    const T = HERO ? SITE_CENTER : OVERVIEW_TARGET, dx = x - T[0], dz = z - T[2];
    const horizontal = dx * Math.cos(theta) - dz * Math.sin(theta);
    const vertical = -dx * Math.cos(phi) * Math.sin(theta) + y * Math.sin(phi) - dz * Math.cos(phi) * Math.cos(theta);
    const depth = dx * Math.sin(phi) * Math.sin(theta) + y * Math.cos(phi) + dz * Math.sin(phi) * Math.cos(theta);
    radius = Math.max(radius, depth + Math.abs(horizontal) / tanH, depth + Math.abs(vertical) / tanV);
  }
  return radius * (HERO ? 1.015 : 1.06);
}
function rememberHeroView() {
  if (!HERO || SITE_TOUR) return;
  const g = controls.goal || controls;
  // El radio cubre la planta completa en cualquier ángulo del giro.
  let r = 0;
  for (let i = 0; i < 48; i++) r = Math.max(r, overviewRadius(g.theta + i * Math.PI / 24, g.phi));
  heroView = { r: r * 1.08 / HERO_ZOOM, // acercamiento sobre el encuadre completo: se lee el interior de las naves
    theta: g.theta, phi: g.phi };
  controls.set(HERO_TARGET, heroView.r, g.theta + heroAngle, g.phi, true);
}
function goArea(key, opts = {}) {
  if (key !== 'all' && !areas[key]) return;
  if (!opts.tour && !HERO) stopTour();
  currentArea = key; overviewLocked = key === 'all';
  if (!HERO) {
    if (isolated) setIsolate(false);
    select(null, { focus: false, tour: true });
    showAreaInfo(key);
    document.querySelectorAll('[data-cam]').forEach(b => {
      b.setAttribute('aria-pressed', String(b.dataset.cam === key));
      if (b.closest('#minimap')) b.classList.toggle('selected', b.dataset.cam === key);
    });
  }
  if (key === 'all') {
    const [theta, phi] = HERO ? HERO_ANGLES : ORIENT[orient];
    controls.set(...overviewView(theta, phi), false, opts);
  } else {
    const A = areas[key], radius = A.cam[2] * Math.max(1, 1.25 / (camera.aspect || 1.25)) * (SITE_TOUR ? 1.45 : 1);
    controls.set([A.cam[0], 0, A.cam[1]], radius, orient === 'iso' ? A.cam[3] : ORIENT[orient][0], orient === 'iso' ? A.cam[4] : ORIENT[orient][1], false, opts);
  }
  rememberHeroView();
}
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('visible'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('visible'), 2600); }

function buildMachineList() {
  const ml = $('ml'), f = $('machine-filter').value;
  const list = machines.filter(m => f === 'all' || m.area === f);
  ml.innerHTML = list.map(m => {
    const k = KPI.maq && KPI.maq[m.kpi || m.code];
    const sub = k && k.oee != null ? `OEE ${pf(k.oee * 100, 0)}${k.merma != null ? ' · ' + t('merma', 'waste') + ' ' + pf(k.merma, 1) : ''}` : k?.prod != null ? `${nf(k.prod / 1000, 0)} t · ${t('período', 'period')}` : tx(m.sector || '');
    return `<button data-code="${m.code}" title="${esc(tx(m.name))}" aria-pressed="${selected === m}" style="--machine-color:${m.color || '#2db5a2'}"><b><i></i>${esc(m.code)}</b><span>${esc(tx(m.name))}</span><small>${esc(sub)}</small></button>`;
  }).join('');
}
function minimap() {
  const W = 280, H = 100, sx = W / (SITE.x1 - SITE.x0), sz = H / (SITE.z1 - SITE.z0), X = x => (x - SITE.x0) * sx, Z = z => (z - SITE.z0) * sz;
  let s = `<svg viewBox="0 0 ${W} ${H}" aria-label="${t('Mapa de sectores', 'Map of plant areas')}"><rect width="${W}" height="${H}" fill="#f0f4f5"/>`;
  for (const [k, a] of Object.entries(areas)) {
    const [x0, z0, x1, z1] = a.rect;
    s += `<rect data-cam="${k}" tabindex="0" role="button" aria-label="${esc(tx(a.name))}" x="${X(x0)}" y="${Z(z0)}" width="${(x1 - x0) * sx}" height="${(z1 - z0) * sz}" rx="2" fill="#dfe8e9" stroke="#a2b9bd"/><text x="${X((x0 + x1) / 2)}" y="${Z((z0 + z1) / 2) + 3}" text-anchor="middle" font-size="7" fill="#415f6b">${esc(tx(a.name))}</text>`;
  }
  for (const m of machines) s += `<circle data-id="${m.code}" cx="${X(m.x)}" cy="${Z(m.z)}" r="1.6" fill="#167f73"/>`;
  s += `<g id="mm-cam"><circle r="3" fill="#cf9565" stroke="#875b38"/><line id="mm-dir" x1="0" y1="0" x2="0" y2="-9" stroke="#875b38" stroke-width="1.4"/></g></svg>`;
  $('minimap').innerHTML = s;
  $('minimap').onclick = e => { const a = e.target.closest('[data-cam]'), i = e.target.closest('[data-id]'); if (i) select(i.dataset.id); else if (a) goArea(a.dataset.cam); };
  $('minimap').onkeydown = e => { const a = e.target.closest('[data-cam]'); if (a && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); goArea(a.dataset.cam); } };
  minimap.X = X; minimap.Z = Z;
}
function updateMinimap() {
  const g = document.getElementById('mm-cam'); if (!g) return;
  g.setAttribute('transform', `translate(${minimap.X(controls.target.x)},${minimap.Z(controls.target.z)}) rotate(${-controls.theta * 180 / Math.PI + 180})`);
}
function groundPoint(e) {
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const p = new THREE.Vector3(); return raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), p) ? p : null;
}
function addMeasurePoint(p) {
  meas.push(p.clone());
  const dot = new THREE.Mesh(new THREE.SphereGeometry(.5, 12, 10), M.red); dot.position.copy(p); root.add(dot); measObjs.push(dot);
  if (meas.length % 2 === 0) {
    const a = meas.at(-2), b = meas.at(-1), g = new THREE.BufferGeometry().setFromPoints([a.clone().setY(.4), b.clone().setY(.4)]);
    const ln = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xb4483c })); root.add(ln); measObjs.push(ln);
    const d = a.distanceTo(b);
    $('measlist').insertAdjacentHTML('beforeend', `${meas.length === 2 ? '<div class="lbl">' + t('Mediciones', 'Measurements') + '</div>' : ''}<div>${meas.length / 2}. ${nf(d, 1)} m</div>`);
    toast(`${t('Distancia', 'Distance')}: ${nf(d, 1)} m`);
  }
  invalidate();
}
function clearMeasures() { measObjs.forEach(o => { root.remove(o); o.geometry?.dispose(); if (o.isLine) o.material.dispose(); }); measObjs = []; meas = []; $('measlist').innerHTML = ''; invalidate(); }

let lightTransition = null;
function setTheme(dark, instant = false) {
  document.body.classList.toggle('render-dark', dark || HERO);
  $('theme').setAttribute('aria-pressed', String(dark)); $('theme').querySelector('.buttontext').textContent = tx(dark ? 'Atardecer' : 'Día');
  // El cielo (IBL) aporta la luz ambiental; el hemisferio queda como apoyo y el sol, más bajo, alarga las sombras.
  const target = HERO ? { bg: 0x0b1523, hi: .5, hc: 0xf4f8ff, hg: 0x566052, si: 2.85, sc: 0xfff0dc, sp: [150, 172, 118], fi: .3, ri: .5, lamp: .2, sky: { top: 0x7c9fc6, horizon: 0xe2e8e4, ground: 0x5f6454, sunColor: 0xfff1dc } }
    : dark ? { bg: 0x0b1523, hi: .42, hc: 0xdce6ec, hg: 0x34434a, si: 2.1, sc: 0xffd2b0, sp: [-130, 92, 96], fi: .26, ri: .6, lamp: 2.2, sky: { top: 0x1a2b44, horizon: 0xd99f78, ground: 0x2b302f, sunColor: 0xffb47a } }
    : { bg: 0xe9eee6, hi: .52, hc: 0xffffff, hg: 0x9a9e91, si: 2.7, sc: 0xfff3e2, sp: [165, 168, 122], fi: .3, ri: .34, lamp: .15, sky: { top: 0x8eafd3, horizon: 0xeef1ec, ground: 0x8a8878, sunColor: 0xfff2de } };
  applyEnvironment(Object.assign({ sun: target.sp }, target.sky));
  if (!scene.background) scene.background = new THREE.Color(target.bg);
  if (!scene.fog) scene.fog = new THREE.Fog(scene.background, HERO ? 420 : 380, HERO ? 1100 : 1000);
  const from = { bg: scene.background.clone(), hi: hemi.intensity, hc: hemi.color.clone(), hg: hemi.groundColor.clone(), si: sun.intensity, sc: sun.color.clone(), sp: sun.position.clone(), fi: fillLight.intensity, ri: rimLight.intensity, lamp: M.lamp.emissiveIntensity };
  const to = { bg: new THREE.Color(target.bg), hi: target.hi, hc: new THREE.Color(target.hc), hg: new THREE.Color(target.hg), si: target.si, sc: new THREE.Color(target.sc), sp: new THREE.Vector3(...target.sp), fi: target.fi, ri: target.ri, lamp: target.lamp };
  lightTransition = { from, to, elapsed: 0, duration: 1.2 };
  if (instant || reduceMotion) tickLighting(2);
  invalidate();
}
function tickLighting(dt) {
  if (!lightTransition) return;
  const L = lightTransition; L.elapsed += dt;
  const u = Math.min(1, L.elapsed / L.duration), k = u * u * (3 - 2 * u);
  scene.background.copy(L.from.bg).lerp(L.to.bg, k); scene.fog.color.copy(scene.background);
  hemi.intensity = L.from.hi + (L.to.hi - L.from.hi) * k; hemi.color.copy(L.from.hc).lerp(L.to.hc, k); hemi.groundColor.copy(L.from.hg).lerp(L.to.hg, k);
  sun.intensity = L.from.si + (L.to.si - L.from.si) * k; sun.color.copy(L.from.sc).lerp(L.to.sc, k); sun.position.copy(L.from.sp).lerp(L.to.sp, k);
  fillLight.intensity = L.from.fi + (L.to.fi - L.from.fi) * k; rimLight.intensity = L.from.ri + (L.to.ri - L.from.ri) * k;
  M.lamp.emissiveIntensity = L.from.lamp + (L.to.lamp - L.from.lamp) * k;
  if (u === 1) lightTransition = null;
  frameDirty = true; shadowDirty = true;
}
function visibleInScene(object) {
  while (object) { if (!object.visible) return false; object = object.parent; }
  return true;
}
function wireUI() {
  document.querySelectorAll('.location-nav [data-cam]').forEach(b => b.addEventListener('click', () => goArea(b.dataset.cam)));
  document.querySelectorAll('[data-orient]').forEach(b => b.addEventListener('click', () => {
    stopTour(); orient = b.dataset.orient; autoRotate = false; syncPlayback();
    document.querySelectorAll('[data-orient]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    const [th, ph] = ORIENT[orient];
    if (overviewLocked) goArea('all'); else controls.set([controls.target.x, 0, controls.target.z], controls.r, th, ph);
  }));
  const tg = (id, fn) => $(id).addEventListener('click', () => {
    const on = $(id).getAttribute('aria-pressed') !== 'true'; $(id).setAttribute('aria-pressed', String(on)); fn(on);
    if (isolated) setIsolate(true); cameraDirty = true; invalidate();
  });
  tg('t-walls', on => L.walls.forEach(w => w.visible = on));
  tg('t-roof', on => L.roofs.forEach(r => r.visible = on));
  tg('t-lab', on => { L.labelsOn = on; $('labels').style.display = on ? '' : 'none'; });
  tg('t-grid', on => L.grid.visible = on);
  tg('t-flow', on => L.flow.forEach(f => f.visible = on));
  tg('t-veh', on => L.vehicles.forEach(v => v.visible = on));
  $('t-anim').addEventListener('click', () => { playing = !playing; syncPlayback(); invalidate(); });
  $('auto-rotate').addEventListener('click', () => { stopTour(); autoRotate = !autoRotate; overviewLocked = false; syncPlayback(); invalidate(); });
  $('speed').addEventListener('input', e => { speed = +e.target.value; $('speed-out').textContent = nf(speed, Number.isInteger(speed) ? 0 : 2).replace(/0$/, '') + '×'; });
  $('theme').addEventListener('click', () => setTheme(!document.body.classList.contains('render-dark')));
  $('solo').addEventListener('click', () => { stopTour(); document.body.classList.add('solo'); resize(); $('restore-ui').focus({ preventScroll: true }); });
  $('restore-ui').addEventListener('click', () => { document.body.classList.remove('solo'); resize(); $('solo').focus({ preventScroll: true }); });
  $('capture').addEventListener('click', () => {
    try { const a = document.createElement('a'); a.href = captureScene(); a.download = 'essmor-planta-3d.png'; a.click(); toast(t('Captura guardada.', 'Snapshot saved.')); }
    catch (_) { toast(t('No fue posible guardar la captura.', 'The snapshot could not be saved.')); }
  });
  $('help-open').addEventListener('click', () => $('help-dialog').showModal());
  $('details-toggle').addEventListener('click', () => { const on = !document.body.classList.contains('details-open'); document.body.classList.toggle('details-open', on); $('details-toggle').setAttribute('aria-expanded', String(on)); });
  $('focus-selection').addEventListener('click', () => selected && focusMachine(selected));
  $('isolate').addEventListener('click', () => setIsolate(!isolated));
  $('t-meas').addEventListener('click', () => {
    stopTour(); measuring = !measuring; $('t-meas').setAttribute('aria-pressed', String(measuring)); $('cw').classList.toggle('measuring', measuring);
    if (measuring) toast(t('Marque dos puntos sobre el suelo.', 'Mark two points on the ground.'));
  });
  $('clr').addEventListener('click', clearMeasures);
  $('machine-filter').addEventListener('change', buildMachineList);
  $('ml').addEventListener('click', e => { const b = e.target.closest('[data-code]'); if (b) select(b.dataset.code); });
  $('station-chips').addEventListener('click', e => { const b = e.target.closest('[data-st]'); if (!b || !selected) return; document.querySelectorAll('#station-chips button').forEach(x => x.setAttribute('aria-pressed', String(x === b))); focusMachine(selected, selected.stations[+b.dataset.st]); });
  $('line-overview').addEventListener('click', () => selected && focusMachine(selected));
  $('tour-dots').innerHTML = TOUR.map((step, i) => `<button data-tour-step="${i}" aria-label="${i + 1}. ${esc(step.title[LANG === 'en' ? 1 : 0])}" aria-pressed="false"></button>`).join('');
  $('tour-start').addEventListener('click', startTour);
  $('tour-close').addEventListener('click', () => { stopTour(); $('tour-start').focus({ preventScroll: true }); });
  $('tour-prev').addEventListener('click', () => tourStep(tour.index - 1));
  $('tour-next').addEventListener('click', () => tourStep(tour.index + 1));
  $('tour-dots').addEventListener('click', e => { const b = e.target.closest('[data-tour-step]'); if (b) tourStep(+b.dataset.tourStep); });
  $('tour-play').addEventListener('click', () => {
    if (tour.index === TOUR.length - 1 && !tour.playing && tour.elapsed >= tour.duration) tourStep(0);
    tour.playing = !tour.playing;
    if (controls.goal) controls.goal.paused = !tour.playing;
    syncTour(); invalidate();
  });
  const cv = renderer.domElement;
  cv.tabIndex = 0;
  cv.setAttribute('aria-label', t('Modelo 3D interactivo. Flechas para girar, más y menos para zoom, Inicio para ver toda la planta.', 'Interactive 3D model. Arrow keys orbit, plus and minus zoom, Home shows the full plant.'));
  controls.onInteract = () => { stopTour(); overviewLocked = false; autoRotate = false; syncPlayback(); };
  cv.addEventListener('pointermove', e => { const p = groundPoint(e); $('hud').textContent = p ? `x ${nf(p.x, 1)} · z ${nf(p.z, 1)} m` : 'x — · z — m'; });
  cv.addEventListener('click', e => {
    if (controls.lastMoved > 6) return;
    if (measuring) { const p = groundPoint(e); if (p) addMeasurePoint(p); return; }
    const r = cv.getBoundingClientRect(); ndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hit = raycaster.intersectObjects(pickables.filter(visibleInScene), false)[0];
    if (hit) select(hit.object.userData.pick); else select(null, { focus: false });
  });
  cv.addEventListener('keydown', e => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', '+', '=', '-', '_', 'Home'].includes(e.key)) return;
    e.preventDefault(); controls.onInteract();
    if (e.key === 'Home') { goArea('all'); return; }
    if (['+', '=', '-', '_'].includes(e.key)) { controls.zoom(['+', '='].includes(e.key) ? .85 : 1.18, true); return; }
    const theta = controls.theta + (e.key === 'ArrowLeft' ? .14 : e.key === 'ArrowRight' ? -.14 : 0);
    const phi = Math.max(.08, Math.min(1.52, controls.phi + (e.key === 'ArrowUp' ? -.1 : e.key === 'ArrowDown' ? .1 : 0)));
    controls.set(controls.target.toArray(), controls.r, theta, phi);
  });
  addEventListener('keydown', e => {
    if (e.key !== 'Escape' || $('help-dialog').open) return;
    if (document.body.classList.contains('solo')) $('restore-ui').click();
    else if (document.body.classList.contains('details-open')) { $('details-toggle').click(); $('details-toggle').focus({ preventScroll: true }); }
    else if (tour.active) { stopTour(); $('tour-start').focus({ preventScroll: true }); }
    else select(null, { focus: false });
  });
  syncPlayback();
}

/* ===================================================== KPI -> máquinas */
function applyColors() {
  const C = { CP1: '#c8a274', CP2: '#7f9a6a', MO1: '#d6b17f', MO2: '#b07b4f', FJ1: '#e0c08c', RE1: '#9c6b45', LA1: '#c58d55', PO1: '#6f8f63', DI1: '#a88a63' };
  machines.forEach(m => m.color = C[m.code] || '#2f6b4f');
}

/* ===================================================== RENDER */
let renderWidth = 0, renderHeight = 0, renderQuality = null, shadowDirty = true, lastShadowDraw = 0;
const shadowPoint = new THREE.Vector3();
function desiredPixelRatio(w, h, dpr = devicePixelRatio || 1, compact = innerWidth < 761) {
  const pixelBudget = HERO ? 2700000 : compact ? 2300000 : 4200000;
  return Math.max(.65, Math.min(dpr, compact ? 1.75 : 2, Math.sqrt(pixelBudget / Math.max(1, w * h))));
}
function applyRenderResolution() {
  if (!renderer || !renderQuality || !renderWidth || !renderHeight) return;
  const max = desiredPixelRatio(renderWidth, renderHeight);
  const ratio = Math.max(Math.min(.75, max), Math.round(max * renderQuality.scale * 40) / 40);
  if (Math.abs(ratio - renderer.getPixelRatio()) > .01) renderer.setPixelRatio(ratio);
  renderer.setSize(renderWidth, renderHeight, false); resizeTiltShift();
  renderQuality.pending = false; frameDirty = true;
}
function sampleRenderQuality(interval, cost, now) {
  const q = renderQuality;
  if (!q || interval <= 0 || interval > 200) return;
  q.samples++;
  q.interval = q.interval ? q.interval * .94 + interval * .06 : interval;
  q.cost = q.cost ? q.cost * .94 + cost * .06 : cost;
  // Se descarta el calentamiento y se exige una carga sostenida; la resolución
  // no cambia por un gesto, una compilación inicial ni un frame aislado.
  if (q.samples < 90 || now - q.changedAt < 6000) return;
  const budget = 1000 / 60;
  const slow = q.interval > budget * 1.55 || q.cost > budget * .82;
  const spare = q.interval < budget * 1.08 && q.cost < budget * .34;
  const scale = slow ? Math.max(.65, q.scale - .1) : spare ? Math.min(1, q.scale + .05) : q.scale;
  if (Math.abs(scale - q.scale) > .001) {
    q.scale = scale; q.pending = true; q.changedAt = now; q.samples = 0; frameDirty = true;
  }
}
function refineTextureSampling() {
  const aniso = Math.min(innerWidth < 761 ? 4 : 8, renderer.capabilities.getMaxAnisotropy() || 1);
  const visited = new Set();
  root.traverse(obj => {
    const materials = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
    for (const material of materials) for (const key of ['map', 'roughnessMap', 'metalnessMap', 'normalMap']) {
      const texture = material[key];
      if (texture && !visited.has(texture)) {
        visited.add(texture); texture.anisotropy = aniso; texture.needsUpdate = true;
      }
    }
  });
}
function fitShadowCamera() {
  if (!sun || !controls) return;
  const sc = sun.shadow.camera;
  sc.position.copy(sun.position); sc.lookAt(sun.target.position); sc.updateMatrixWorld();
  const isLine = MODE === 'line';
  const bounds = isLine ? { x0: -22, x1: 22, z0: -12, z1: 12 } : { x0: SITE.x0 - 15, x1: SITE.x1 + 15, z0: SITE.z0 - 15, z1: SITE.z1 + 15 };
  // Portada y recorrido: encuadre de sombra fijo sobre todo el recinto. Si siguiera a la cámara en
  // movimiento, el mapa se reajustaría a cada paso y las sombras lejanas titilarían.
  const viewHalf = HERO ? Math.max(SITE.x1 - SITE.x0, SITE.z1 - SITE.z0) / 2 + 30 : controls.r * Math.tan(camera.fov * Math.PI / 360) * Math.max(1, camera.aspect) / Math.max(.42, Math.cos(controls.phi));
  // Escalas discretas y centro alineado a texels para evitar que la sombra
  // oscile sobre la superficie al mover suavemente la cámara.
  const half = Math.pow(Math.SQRT2, Math.ceil(Math.log(Math.max(24, viewHalf + 20)) / Math.log(Math.SQRT2)));
  const cx = HERO ? (SITE.x0 + SITE.x1) / 2 : Math.max(bounds.x0, Math.min(bounds.x1, controls.target.x));
  const cz = HERO ? (SITE.z0 + SITE.z1) / 2 : Math.max(bounds.z0, Math.min(bounds.z1, controls.target.z));
  const minX = Math.max(bounds.x0, cx - half), maxX = Math.min(bounds.x1, cx + half);
  const minZ = Math.max(bounds.z0, cz - half), maxZ = Math.min(bounds.z1, cz + half);
  let left = Infinity, right = -Infinity, bottom = Infinity, top = -Infinity, near = Infinity, far = -Infinity;
  for (const x of [minX, maxX]) for (const z of [minZ, maxZ]) for (const y of [0, isLine ? 7 : 32]) {
    shadowPoint.set(x, y, z).applyMatrix4(sc.matrixWorldInverse);
    left = Math.min(left, shadowPoint.x); right = Math.max(right, shadowPoint.x);
    bottom = Math.min(bottom, shadowPoint.y); top = Math.max(top, shadowPoint.y);
    near = Math.min(near, -shadowPoint.z); far = Math.max(far, -shadowPoint.z);
  }
  const w = Math.ceil((right - left + 6) / 2) * 2, h = Math.ceil((top - bottom + 6) / 2) * 2;
  const tx = w / sun.shadow.mapSize.x, ty = h / sun.shadow.mapSize.y;
  const x = Math.round((left + right) / (2 * tx)) * tx, y = Math.round((bottom + top) / (2 * ty)) * ty;
  const next = [x - w / 2, x + w / 2, y - h / 2, y + h / 2, Math.max(1, near - 35), Math.max(2, far + 45)];
  const previous = [sc.left, sc.right, sc.bottom, sc.top, sc.near, sc.far];
  if (next.some((v, i) => Math.abs(v - previous[i]) > .001)) {
    [sc.left, sc.right, sc.bottom, sc.top, sc.near, sc.far] = next; sc.updateProjectionMatrix(); shadowDirty = true;
  }
  const texel = Math.max(tx, ty);
  sun.shadow.normalBias = Math.max(.018, Math.min(.07, texel * .45));
  sun.shadow.bias = -Math.max(.00001, texel * .025 / (sc.far - sc.near));
}
function resize() {
  if (!renderer || !camera) return;
  const host = MODE === 'line' ? $('line-stage') : $('cw');
  const w = host.clientWidth, h = host.clientHeight;
  if (!w || !h) return;
  if (renderWidth === w && renderHeight === h) { if (renderQuality?.pending) { applyRenderResolution(); invalidate(); } return; }
  renderWidth = w; renderHeight = h;
  applyRenderResolution(); camera.aspect = w / h; camera.updateProjectionMatrix();
  if (controls && MODE === 'plant' && overviewLocked) {
    const [theta, phi] = HERO ? HERO_ANGLES : ORIENT[orient];
    controls.set(...overviewView(theta, phi), HERO || !document.body.classList.contains('scene-ready'));
    rememberHeroView();
  }
  cameraDirty = true; invalidate();
}
const labelPoint = new THREE.Vector3();
function updateLabels() {
  if (!L.labelsOn || MODE === 'line' || HERO) return;
  const W = renderWidth, H = renderHeight;
  if (!W || !H) return;
  const occupied = [];
  const ordered = labels.slice().sort((a, b) => {
    const priority = l => selected?.code === l.id ? 3 : l.area ? 2 : l.id ? 1 : 0;
    return priority(b) - priority(a);
  });
  for (const l of ordered) {
    labelPoint.copy(l.pos).project(camera);
    const d = camera.position.distanceTo(l.pos), isSelected = !!selected && l.id === selected.code;
    let visible = !l.hide && labelPoint.z < 1 && labelPoint.z > -1 && Math.abs(labelPoint.x) < 1 && Math.abs(labelPoint.y) < 1 && d >= l.minDist && (d <= l.maxDist || isSelected);
    const x = (labelPoint.x + 1) / 2 * W, y = (1 - labelPoint.y) / 2 * H;
    const chars = isSelected ? (tx(l.text).length + (l.id || '').length + 3) : l.area ? tx(l.text).length : (l.id || tx(l.text)).length;
    const width = Math.min(275, Math.max(36, chars * (l.area ? 5.6 : 5.8) + 19));
    const rect = { x0: x - width / 2 - 5, y0: y - 27, x1: x + width / 2 + 5, y1: y + 3 };
    if (visible && !isSelected && occupied.some(r => rect.x0 < r.x1 && rect.x1 > r.x0 && rect.y0 < r.y1 && rect.y1 > r.y0)) visible = false;
    l.el.classList.toggle('label-hidden', !visible);
    l.el.setAttribute('aria-hidden', String(!visible));
    l.el.tabIndex = visible && l.interactive ? 0 : -1;
    if (visible) {
      occupied.push(rect);
      l.el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) translate(-50%,-100%)`;
      l.el.style.zIndex = String(isSelected ? 1100 : 1000 - Math.round(d));
    }
  }
  const mpp = 2 * Math.tan(camera.fov * Math.PI / 360) * controls.r / H;
  const nice = [1, 2, 5, 10, 20, 50, 100, 200].find(n => n / mpp >= 50) || 200;
  $('scale-bar').style.width = (nice / mpp) + 'px'; $('scale-text').textContent = nice + ' m';
}
function initRenderer(host, alpha) {
  const compact = innerWidth < 761;
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: !!alpha, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
  renderQuality = { scale: 1, samples: 0, interval: 0, cost: 0, changedAt: performance.now(), pending: false };
  renderer.setPixelRatio(desiredPixelRatio(host.clientWidth || 1, host.clientHeight || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .94;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true;
  host.appendChild(renderer.domElement);
  scene = new THREE.Scene(); scene.add(root);
  camera = new THREE.PerspectiveCamera(38, 1, .5, 2400);
  hemi = new THREE.HemisphereLight(0xffffff, 0x9a9e91, .96); scene.add(hemi);
  sun = new THREE.DirectionalLight(0xfff5e9, 2.25); sun.position.set(140, 220, 110); sun.castShadow = true;
  // Relleno y contraluz sin mapas adicionales: separan volúmenes y revelan metal
  // y madera, manteniendo los colores y materiales propios de cada objeto.
  fillLight = new THREE.DirectionalLight(0xf2f6ff, .48); fillLight.position.set(-170, 100, -80); scene.add(fillLight);
  rimLight = new THREE.DirectionalLight(0xffffff, .36); rimLight.position.set(80, 120, -170); scene.add(rimLight);
  const shadowSize = Math.min(renderer.capabilities.maxTextureSize, HERO ? 2048 : compact ? 1024 : 3072);
  sun.shadow.mapSize.set(shadowSize, shadowSize); const sc = sun.shadow.camera; sc.left = -230; sc.right = 230; sc.top = 150; sc.bottom = -150; sc.near = 10; sc.far = 700; sun.shadow.bias = -.00003; sun.shadow.normalBias = .06;
  sun.target.position.set(25, 0, 0); scene.add(sun); scene.add(sun.target);
  renderer.domElement.addEventListener('webglcontextlost', e => {
    e.preventDefault(); contextLost = true; syncVisibility();
    if (!HERO && MODE === 'plant') { $('loading').hidden = false; $('loading').innerHTML = `<strong>${t('Recuperando la escena', 'Restoring the scene')}</strong><p>${t('El visor continuará cuando el dispositivo libere recursos gráficos.', 'The viewer will continue when graphics resources become available.')}</p>`; }
    sendParent('essmor:context-lost', { mode: HERO ? 'hero' : MODE });
  });
  renderer.domElement.addEventListener('webglcontextrestored', () => { contextLost = false; $('loading').hidden = true; cameraDirty = true; syncVisibility(); sendParent('essmor:ready', { mode: HERO ? 'hero' : MODE, lang: LANG }); });
  clock = new THREE.Clock();
}
// Portada (escritorio): desenfoque de miniatura (tilt-shift) en los bordes superior e inferior, en dos
// pasadas separables sobre la escena en HDR; el mapeo tonal y el sRGB se aplican en la pasada final.
let tilt = null;
function initTiltShift() {
  // El hero vive en un iframe angosto: se decide por el dispositivo (pantalla y puntero), no por el iframe.
  const desktop = (globalThis.screen?.width || innerWidth) >= 900 && !matchMedia('(pointer: coarse)').matches;
  if (!HERO || !desktop || typeof renderer.setRenderTarget !== 'function' || !renderer.capabilities.isWebGL2) return;
  const opts = { type: THREE.HalfFloatType, depthBuffer: true };
  const sceneTarget = new THREE.WebGLRenderTarget(2, 2, Object.assign({ samples: 4 }, opts)), blurTarget = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: false });
  const material = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: { tSource: { value: null }, uDir: { value: new THREE.Vector2(1, 0) }, uTexel: { value: new THREE.Vector2(1, 1) }, uRadius: { value: 3.2 }, uFocus: { value: .54 }, uBand: { value: new THREE.Vector2(.2, .52) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform sampler2D tSource; uniform vec2 uDir, uTexel, uBand; uniform float uRadius, uFocus; varying vec2 vUv;
      void main(){
        float r = uRadius * smoothstep(uBand.x, uBand.y, abs(vUv.y - uFocus));
        vec2 stepUv = uDir * uTexel * r * 0.5;
        vec4 c = texture2D(tSource, vUv) * 0.2270270270;
        c += (texture2D(tSource, vUv + stepUv * 1.3846153846) + texture2D(tSource, vUv - stepUv * 1.3846153846)) * 0.3162162162;
        c += (texture2D(tSource, vUv + stepUv * 3.2307692308) + texture2D(tSource, vUv - stepUv * 3.2307692308)) * 0.0702702703;
        gl_FragColor = c;
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material); quad.frustumCulled = false;
  const post = new THREE.Scene(); post.add(quad);
  tilt = { sceneTarget, blurTarget, material, post, camera: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1) };
  resizeTiltShift();
}
function resizeTiltShift() {
  if (!tilt) return;
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  tilt.sceneTarget.setSize(size.x, size.y); tilt.blurTarget.setSize(size.x, size.y);
  tilt.material.uniforms.uTexel.value.set(1 / size.x, 1 / size.y);
  tilt.material.uniforms.uRadius.value = 3.2 * renderer.getPixelRatio();
}
function renderScene(now = performance.now(), forceShadow = false) {
  fitShadowCamera();
  const updateShadow = forceShadow || (shadowDirty && (!lastShadowDraw || !playing || now - lastShadowDraw >= 1000 / 30));
  renderer.shadowMap.needsUpdate = updateShadow;
  if (tilt) {
    const u = tilt.material.uniforms;
    renderer.setRenderTarget(tilt.sceneTarget); renderer.render(scene, camera);
    u.tSource.value = tilt.sceneTarget.texture; u.uDir.value.set(1, 0); renderer.setRenderTarget(tilt.blurTarget); renderer.render(tilt.post, tilt.camera);
    u.tSource.value = tilt.blurTarget.texture; u.uDir.value.set(0, 1); renderer.setRenderTarget(null); renderer.render(tilt.post, tilt.camera);
  } else renderer.render(scene, camera);
  if (updateShadow) { shadowDirty = false; lastShadowDraw = now; }
}
function captureScene() {
  const scale = renderQuality.scale;
  try {
    renderQuality.scale = 1; applyRenderResolution();
    renderScene(performance.now(), true);
    return renderer.domElement.toDataURL('image/png');
  } finally {
    renderQuality.scale = scale; applyRenderResolution();
    renderScene(performance.now(), true);
  }
}
function loop(now = performance.now()) {
  frameId = 0;
  if (!isVisible() || !controls) return;
  const interval = lastDraw ? now - lastDraw : 0;
  const dt = Math.min(.05, interval / 1000);
  lastDraw = now;
  if (renderQuality?.pending) applyRenderResolution();
  if (playing && dt > 0) { const d = dt * speed; for (const a of anims) a(d); frameDirty = true; shadowDirty = true; }
  controls.tick(dt); tickLighting(dt);
  if (MODE === 'plant' && !HERO) {
    tickTour(dt);
    if (tour.active) $('tour-card').classList.toggle('tour-transitioning', !!controls.goal && !controls.goal.paused);
  }
  if (frameDirty || cameraDirty || shadowDirty) {
    if (scene.fog) { scene.fog.near = Math.max(HERO ? 420 : 380, controls.r * .82); scene.fog.far = Math.max(HERO ? 1100 : 1000, controls.r * 2.1); }
    // Plano cercano proporcional a la distancia: conserva la precisión de profundidad en tomas lejanas,
    // donde las capas del suelo (caminos, demarcación, sombras de contacto) están a centímetros.
    const near = Math.max(.5, Math.min(60, controls.r * .04));
    if (Math.abs(near - camera.near) > camera.near * .05) { camera.near = near; camera.updateProjectionMatrix(); }
    const start = performance.now();
    renderScene(now);
    const cost = performance.now() - start;
    if (cameraDirty && MODE === 'plant' && !HERO) { updateLabels(); updateMinimap(); }
    frameDirty = false; cameraDirty = false;
    sampleRenderQuality(interval, cost, now);
  }
  if (playing || (controls.goal && !controls.goal.paused) || controls.dragGoal || controls.zoomGoal != null || lightTransition || tour.playing || shadowDirty || renderQuality?.pending) requestFrame();
}

/* ===================================================== MODO PLANTA */
function initPlant() {
  if (HERO) { document.body.classList.add('hero-mode'); L.labelsOn = false; }
  makeTextures(); makeMaterials(false);
  initRenderer($('cw'));
  controls = new Orbit(camera, renderer.domElement); controls.onChange = invalidate;
  initTiltShift();
  resize();
  buildSite(); buildLogYard(); buildSawmill(); buildBoiler(); buildKilns(); buildImpregnation(); buildReman(); buildDispatch(); buildFlow(); buildHeroLot();
  anims.push(dt => { WIND.value += dt; });
  for (const m of machines) if (!['KIL', 'CAL', 'DSP', 'GRU'].includes(m.code)) shadowUnder(m.group, .9, 60);
  buildContactShadows();
  applyColors();
  if (HERO) {
    L.roofs.forEach(r => r.visible = false); // portada: naves abiertas para ver máquinas y líneas
    renderer.domElement.setAttribute('aria-hidden', 'true'); renderer.domElement.tabIndex = -1;
  } else {
    for (const [k, a] of Object.entries(areas)) label(a.name, a.labelPos || [(a.rect[0] + a.rect[2]) / 2, 10, a.rect[1]], { area: true, onClick: () => goArea(k) });
    for (const m of machines) { const b = new THREE.Box3().setFromObject(m.group), c = b.getCenter(new THREE.Vector3()); label(m.name, [c.x, b.max.y + 1.2, c.z], { id: m.code, code: m.code, onClick: () => select(m.code), maxDist: 260 }); }
    wireUI(); buildMachineList(); minimap(); showInfo(null);
  }
  setTheme(false, true);
  const [theta, phi] = HERO ? HERO_ANGLES : ORIENT.iso;
  controls.set(...overviewView(theta, phi), true); rememberHeroView();
  // Entrada cinematográfica del visor: la cámara desciende y gira hasta la vista general (no en portada,
  // ni con un destino pedido por URL, ni con movimiento reducido).
  const intro = !HERO && !reduceMotion && !QS.get('m') && !QS.get('area') && QS.get('tour') !== '1';
  if (intro) { const [t, r, th, ph] = overviewView(theta, phi); controls.set(t, r * 1.5, th - .6, Math.max(.3, ph - .42), true); setTimeout(() => { if (!controls.goal && !controls.dragGoal && overviewLocked) controls.set(t, r, th, ph); }, 240); }
  addEventListener('resize', resize); new ResizeObserver(resize).observe($('cw'));
  for (const animate of anims) animate(0); // Pose inicial coherente incluso con movimiento reducido.
  refineTextureSampling(); syncMotionState(); renderScene(performance.now(), true);
  if (!HERO) { updateLabels(); updateMinimap(); }
  $('loading').hidden = true; document.body.classList.add('scene-ready');
  if (!HERO && QS.get('m')) select(QS.get('m'));
  else if (QS.get('area')) goArea(QS.get('area'));
  if (!HERO && QS.get('tour') === '1') startTour();
  sendParent('essmor:ready', { mode: HERO ? 'hero' : MODE, lang: LANG });
  invalidate();
}

/* ===================================================== MODO LÍNEA (portada del informe) */
function initLine() {
  document.body.classList.add('line-mode');
  makeTextures(); makeMaterials(false);
  initRenderer($('line-stage'), true);
  scene.background = null;
  controls = new Orbit(camera, renderer.domElement); controls.minR = 4; controls.maxR = 40;
  applyEnvironment({ top: 0x8eafd3, horizon: 0xeef1ec, ground: 0x8a8878, sunColor: 0xfff2de, sun: [20, 40, 25] });
  hemi.intensity = .62; sun.intensity = 2.5; sun.position.set(20, 40, 25); fillLight.position.set(-20, 18, -12); rimLight.position.set(10, 25, -20); sun.shadow.camera.left = -20; sun.shadow.camera.right = 20; sun.shadow.camera.top = 12; sun.shadow.camera.bottom = -12; sun.shadow.mapSize.set(Math.min(2048, renderer.capabilities.maxTextureSize), Math.min(2048, renderer.capabilities.maxTextureSize)); sun.target.position.set(0, 0, 0);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(18, 48), new THREE.ShadowMaterial({ opacity: .18 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; root.add(floor);
  const S = LINE_SPECS.MO2, g = new THREE.Group(); root.add(g);
  rollerTable(g, -11, -2.9, 0, 1.3); rollerTable(g, 2.9, 11, 0, 1.3);
  machineBody(g, 0, 0, 5.4, 1.7, 1.7, { heads: S.heads, duct: 3, ductTop: 4.4 });
  contactShadow(0, 0, 5.6, 1.9, 0, 1.1, root, .01); contactShadow(-7, 0, 8, 1.4, 0, .6, root, .01); contactShadow(7, 0, 8, 1.4, 0, .6, root, .01);
  for (const sd of [-1, 1]) { box(20, .06, .06, M.guard, 0, 1.1, sd * 2.1, g, { cast: false }); for (let px = -10; px <= 10; px += 2.5) box(.07, 1.1, .07, M.guard, px, 0, sd * 2.1, g, { cast: false }); }
  pkg(3.4, 1.2, 1.1, 'stackDry', -13.5, 0, 0, Math.PI / 2, g); pkg(3.4, 1.2, .8, 'stackWrap', 13.6, 0, 1.6, Math.PI / 2, g);
  const geos = { rect: new THREE.BoxGeometry(3.2, .045, .24), square: new THREE.BoxGeometry(3.2, .14, .14), round: new THREE.CylinderGeometry(.07, .07, 3.2, 14).rotateZ(Math.PI / 2) };
  const F = flow([[-11, 1.0, 0], [11, 1.0, 0]], 6, geos.rect, M.wood, 2.2, {});
  // virutas
  const chips = new THREE.InstancedMesh(new THREE.BoxGeometry(.05, .02, .05), M.sawdust, 60); root.add(chips); const dm = new THREE.Object3D(); const cs = Array.from({ length: 60 }, () => [rnd(), rnd() * 2 - 1, rnd() * 2 - 1]);
  anims.push(dt => { cs.forEach((c, i) => { c[0] = (c[0] + dt * .9) % 1; const t = c[0]; dm.position.set(-1.8 + (i % 4) * 1.1 + c[1] * .3, 1.3 + t * 1.2, c[2] * .6 * t); dm.rotation.set(t * 9, i, t * 5); dm.updateMatrix(); chips.setMatrixAt(i, dm.matrix); }); chips.instanceMatrix.needsUpdate = true; });
  const reset = () => controls.set([0, 1, 0], 25, .42, 1.12);
  reset(); controls.update(); controls.goal && (controls.target.copy(controls.goal.t), controls.r = 25, controls.theta = .42, controls.phi = 1.12, controls.goal = null, controls.update());
  autoRotate = !reduceMotion;
  controls.onChange = invalidate;
  const state = () => { try { parent.postMessage({ t5s: { play: playing, auto: autoRotate, prof: document.querySelector('[data-profile].active')?.dataset.profile || '', solo: false } }, '*'); } catch (e) {} };
  const setProf = p => { F.im.geometry = geos[p] || geos.rect; document.querySelectorAll('[data-profile]').forEach(b => b.classList.toggle('active', b.dataset.profile === p)); invalidate(); };
  controls.onInteract = () => { autoRotate = false; $('autoBtn').classList.remove('active'); state(); };
  $('playBtn').onclick = () => { playing = !playing; syncMotionState(); $('playText').textContent = playing ? 'Pausar' : 'Reproducir'; state(); invalidate(); };
  $('autoBtn').onclick = () => { autoRotate = !autoRotate; $('autoBtn').classList.toggle('active', autoRotate); state(); invalidate(); };
  $('resetView').onclick = () => { reset(); state(); };
  document.querySelectorAll('[data-profile]').forEach(b => b.onclick = () => { setProf(b.dataset.profile); state(); });
  addEventListener('message', e => { const d = e.data; if (!d || typeof d.t5 !== 'string') return; const c = d.t5; if (c === 'play') $('playBtn').click(); else if (c === 'auto') $('autoBtn').click(); else if (c === 'reset') $('resetView').click(); else if (c.startsWith('p:')) setProf(c.slice(2)); state(); });
  setInterval(state, 1200); setTimeout(state, 600);
  resize(); addEventListener('resize', resize); new ResizeObserver(resize).observe($('line-stage'));
  for (const animate of anims) animate(0);
  refineTextureSampling(); syncMotionState();
  loop();
}

function boot() {
  document.documentElement.lang = LANG;
  document.title = t('ESSMOR · Explorador de planta 3D', 'ESSMOR · 3D plant explorer');
  localize(document.querySelector('.app')); localize($('help-dialog')); localize($('restore-ui'));
  if (typeof THREE === 'undefined') { const l = $('loading'); if (l) l.innerHTML = '<strong>No se pudo iniciar el visor 3D</strong><p>El navegador no permite WebGL.</p>'; return; }
  try { (MODE === 'line' ? initLine : initPlant)(); }
  catch (e) { console.error(e); contextLost = true; syncVisibility(); const l = $('loading'); if (l) { l.hidden = false; l.innerHTML = '<strong>' + t('No se pudo iniciar el visor 3D', 'The 3D viewer could not start') + '</strong><p>' + t('Revise que la aceleración gráfica esté disponible e intente abrir el visor nuevamente.', 'Check that graphics acceleration is available and reopen the viewer.') + '</p>'; } sendParent('essmor:error', { mode: HERO ? 'hero' : MODE }); }
}
motionPreference.addEventListener('change', e => {
  reduceMotion = e.matches;
  if (reduceMotion) {
    playing = false; autoRotate = false; tour.playing = false;
    if (controls?.goal) { const g = controls.goal; controls.set(g.t.toArray(), g.r, g.theta, g.phi, true); }
    else if (controls) {
      const drag = controls.dragGoal, zoom = controls.zoomGoal;
      if (drag) { controls.target.copy(drag.t); controls.theta = drag.theta; controls.phi = drag.phi; }
      if (zoom != null) controls.r = zoom;
      controls.cancelTravel(); controls.update();
    }
    if (lightTransition) tickLighting(2);
  } else if (HERO) playing = true;
  if (MODE === 'plant' && !HERO) { syncPlayback(); if (tour.active) syncTour(); }
  syncMotionState();
  invalidate();
});
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
