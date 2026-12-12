/**
 * Social cards (1200×630) for each case page, in Spanish and English.
 * Writes public/img/og-<slug>[-en].jpg. Needs the site built first (npm run build) and Playwright
 * with Chromium; set ESSMOR_PLAYWRIGHT to the module path if it is not resolvable from here.
 * Usage: node tools/build_og.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {T} from '../src/content.mjs';
import {renderBrandSymbol} from '../src/brand-symbol.mjs';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const require = createRequire(import.meta.url);
const {chromium} = require(process.env.ESSMOR_PLAYWRIGHT || 'playwright');
const dist = p => path.join(root, 'dist', p.replace(/^\//, ''));
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const dataUri = p => `data:${p.endsWith('.svg') ? 'image/svg+xml' : 'image/jpeg'};base64,${fs.readFileSync(dist(p)).toString('base64')}`;
const fontCss = fs.readFileSync(dist('assets/fonts.css'), 'utf8').replace(/url\(\/fonts\/([^)]+)\)/g, (_, f) => `url(data:font/woff2;base64,${fs.readFileSync(dist('fonts/' + f)).toString('base64')})`);

const card = (t, p) => `<!doctype html><html><head><meta charset="utf-8"><style>${fontCss}
*{margin:0;box-sizing:border-box}body{width:1200px;height:630px;overflow:hidden;background:#0b1523;font-family:'DM Sans',sans-serif;color:#f2efe7}
.bg{position:absolute;inset:0;background:radial-gradient(ellipse at 85% 30%,#d8b87818,transparent 55%),linear-gradient(135deg,#0b1523,#16303f)}
.brand{position:absolute;left:72px;top:58px;display:flex;align-items:center;gap:14px;font:700 34px Manrope;letter-spacing:-1.4px;color:#ece5d6}
.brand svg{width:54px;height:54px;color:#ece5d6}.brand i{font-style:normal;color:#d8b878}
.copy{position:absolute;left:72px;top:190px;width:560px}
.kicker{font:600 15px 'DM Sans';letter-spacing:3px;text-transform:uppercase;color:#d8b878}
h1{font:700 62px/1.04 Manrope;letter-spacing:-2.4px;margin-top:20px;text-wrap:balance}
p{font-size:21px;line-height:1.5;color:#b9c7cf;margin-top:24px;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.shot{position:absolute;right:-40px;top:110px;width:560px;height:410px;border-radius:18px;overflow:hidden;border:1px solid #ffffff22;box-shadow:0 30px 70px #00000066}
.shot img{width:100%;height:100%;object-fit:cover;object-position:left top}
.foot{position:absolute;left:72px;bottom:46px;font-size:15px;letter-spacing:1px;color:#8ea3ae}
</style></head><body><div class="bg"></div>
<div class="brand">${renderBrandSymbol({className: 'm', size: 54})}<span>ESS</span></div>
<div class="copy"><div class="kicker">${esc(p.kicker || '')}</div><h1>${esc(p.title)}</h1><p>${esc(p.lead || '')}</p></div>
<div class="shot"><img src="${dataUri(p.img)}" alt=""></div>
<div class="foot">${t.lang === 'es' ? 'Caso interactivo · Gino Espinosa · essmor.com' : 'Interactive case · Gino Espinosa · essmor.com'}</div>
</body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage({viewport: {width: 1200, height: 630}});
for (const t of Object.values(T)) for (const p of t.projects) {
  await page.setContent(card(t, p), {waitUntil: 'load'});
  await page.evaluate(() => document.fonts.ready);
  const out = path.join(root, 'public/img', `og-${p.slug}${t.lang === 'en' ? '-en' : ''}.jpg`);
  await page.screenshot({path: out, type: 'jpeg', quality: 86});
  console.log('ESSMOR · ' + path.relative(root, out));
}
await browser.close();
