/**
 * Still images of the plant (1600×1000) rendered by the same engine as the homepage hero.
 * Writes public/img/planta-3d.webp (hero poster, reduced-motion view and case cover),
 * planta-3d-recorrido.webp (tour still) and planta-3d-detalle.webp (case preview on the homepage).
 * Each frame is captured losslessly and encoded to WebP by Chromium itself, so no image library is needed.
 * Needs the demos built (python3 tools/planta3d/build.py) and Playwright with Chromium; set
 * ESSMOR_PLAYWRIGHT to the module path if it is not resolvable from here.
 * Usage: node tools/planta3d/build_still.mjs   (then npm run og to refresh the social cards)
 */
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath, pathToFileURL} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const require = createRequire(import.meta.url);
const {chromium} = require(process.env.ESSMOR_PLAYWRIGHT || 'playwright');
const base = pathToFileURL(path.join(root, 'public', 'demos', 'planta-3d.html')).href;
const QUALITY = .82;
// Tres tomas distintas: portada (planta completa), recorrido (toma general del recorrido) y vista previa del caso (remanufactura).
const shots = [
  ['planta-3d.webp', '?hero=1', null],
  ['planta-3d-recorrido.webp', '?hero=1&tour=1', 'all'],
  ['planta-3d-detalle.webp', '?hero=1&tour=1', 'reman'],
];

const browser = await chromium.launch({args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
const encoder = await browser.newPage();
const toWebp = png => encoder.evaluate(async ({data, quality}) => {
  const bitmap = await createImageBitmap(await (await fetch('data:image/png;base64,' + data)).blob());
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  canvas.getContext('2d').drawImage(bitmap, 0, 0);
  const blob = await canvas.convertToBlob({type: 'image/webp', quality});
  if (blob.type !== 'image/webp') throw new Error('This Chromium build cannot encode WebP.');
  return [...new Uint8Array(await blob.arrayBuffer())];
}, {data: png.toString('base64'), quality: QUALITY});

for (const [file, query, area] of shots) {
  const tab = await browser.newPage({viewport: {width: 1600, height: 1000}, reducedMotion: 'reduce'});
  tab.on('pageerror', error => { throw error; });
  await tab.goto(base + query);
  await tab.waitForFunction(() => document.body.classList.contains('scene-ready'), null, {timeout: 180000});
  if (area) await tab.evaluate(a => window.postMessage({type: 'essmor:focus', area: a}, '*'), area);
  await tab.waitForTimeout(4000);
  const out = path.join(root, 'public', 'img', file);
  fs.writeFileSync(out, Buffer.from(await toWebp(await tab.screenshot({type: 'png'}))));
  await tab.close();
  console.log('ESSMOR · ' + path.relative(root, out));
}
await browser.close();
