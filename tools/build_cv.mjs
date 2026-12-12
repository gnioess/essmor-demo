/**
 * One-page CV (A4) in Spanish and English, built only from the site content in src/content.mjs.
 * Writes cv/gino-espinosa-cv.pdf and cv/gino-espinosa-cv-en.pdf at the repository root (git-ignored):
 * the CV is shared privately on request and is never published with the site.
 * Needs the site built first (npm run build) for the self-hosted fonts, and Playwright with Chromium;
 * set ESSMOR_PLAYWRIGHT to the module path if it is not resolvable from here.
 * Usage: node tools/build_cv.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {T, PERSON} from '../src/content.mjs';
import {renderBrandSymbol} from '../src/brand-symbol.mjs';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const require = createRequire(import.meta.url);
const {chromium} = require(process.env.ESSMOR_PLAYWRIGHT || 'playwright');
const dist = p => path.join(root, 'dist', p);
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const fontCss = fs.readFileSync(dist('assets/fonts.css'), 'utf8').replace(/url\(\/fonts\/([^)]+)\)/g, (_, f) => `url(data:font/woff2;base64,${fs.readFileSync(dist('fonts/' + f)).toString('base64')})`);

const COPY = {
  es: {
    role: 'Ingeniero Civil Industrial · BI, datos e IA aplicada',
    profileH: 'Perfil',
    profile: 'Ingeniero civil industrial con experiencia en operaciones de manufactura, control financiero de proyectos y analítica. Construyo soluciones de BI, automatización e IA que parten del proceso y se miden por su impacto: integración ERP–Power BI, definición de KPIs y OEE, modelos financieros y modelación 3D de plantas.',
    resultsH: 'Resultados', expH: 'Experiencia', eduH: 'Formación', skillsH: 'Herramientas', interestH: 'Intereses de rol',
    interest: 'Liderazgo de BI y analítica · Analytics / Data & IA · Mejora continua y excelencia operacional · Control de gestión y finanzas.',
    mode: 'Concepción, híbrido o remoto; abierto a reubicación.',
    portfolio: 'Casos interactivos con datos sintéticos en essmor.com',
  },
  en: {
    role: 'Industrial Engineer · BI, data and applied AI',
    profileH: 'Profile',
    profile: 'Industrial engineer with experience in manufacturing operations, project financial control and analytics. I build BI, automation and AI solutions that start with the process and are measured by their impact: ERP–Power BI integration, KPI and OEE definitions, financial models and 3D plant modelling.',
    resultsH: 'Results', expH: 'Experience', eduH: 'Education', skillsH: 'Tools', interestH: 'Role interests',
    interest: 'BI and analytics leadership · Analytics / Data & AI · Continuous improvement and operational excellence · Management control and finance.',
    mode: 'Concepción, hybrid or remote; open to relocation.',
    portfolio: 'Interactive cases with synthetic data at essmor.com',
  },
};

const page = t => {
  const c = COPY[t.lang], jobs = t.timeline.slice(0, 4), edu = t.timeline.slice(4);
  return `<!doctype html><html lang="${t.lang}"><head><meta charset="utf-8"><style>${fontCss}
@page{size:A4;margin:0}*{margin:0;padding:0;box-sizing:border-box}
body{width:210mm;height:297mm;font:9.4pt/1.5 'DM Sans',sans-serif;color:#1d2b38;display:grid;grid-template-columns:64mm 1fr}
aside{background:#0f2230;color:#d9e1e4;padding:15mm 8mm 12mm 11mm;display:flex;flex-direction:column;gap:7mm}
main{padding:13mm 13mm 11mm 11mm;display:flex;flex-direction:column;gap:3.4mm}
.brand{display:flex;align-items:center;gap:8px;color:#ece5d6;font:700 15pt Manrope;letter-spacing:-.6px}.brand svg{width:30px;height:30px}.brand i{font-style:normal;color:#d8b878}
h1{font:700 21pt/1.08 Manrope;letter-spacing:-.6px;color:#13263a}.role{color:#76591f;font-weight:600;margin-top:2mm;font-size:10.5pt}
h2{font:600 7.4pt 'DM Sans';letter-spacing:.16em;text-transform:uppercase;color:#76591f;margin-bottom:2mm}
aside h2{color:#d8b878}aside p,aside li{font-size:8.6pt;color:#c4d0d6}aside a{color:#ece5d6;text-decoration:none}
ul{list-style:none}aside li{margin-bottom:1.2mm}
.kpi{display:grid;grid-template-columns:auto 1fr;gap:1.2mm 3mm;align-items:baseline}.kpi b{font:700 13pt Manrope;color:#ece5d6;white-space:nowrap}.kpi span{font-size:8.2pt;color:#aebdc5;line-height:1.35}
.job{display:grid;grid-template-columns:24mm 1fr;gap:4mm;padding:2.2mm 0;border-top:1px solid #e3e6e3}.job:first-of-type{border-top:0;padding-top:0}
.job time{font-size:8.2pt;color:#76591f;font-weight:600}.job h3{font:650 10pt Manrope;color:#13263a}.job small{display:block;font-size:8.2pt;color:#5a6b78;margin:.4mm 0 1mm}.job p{font-size:8.3pt;line-height:1.38;color:#33434f}
.chips{display:flex;flex-wrap:wrap;gap:1.6mm}.chips span{font-size:8pt;padding:.8mm 2.2mm;border:1px solid #d9dfdc;border-radius:99px;color:#33434f}
.edu div{margin-bottom:2mm}.edu b{font-size:9.2pt;color:#13263a}.edu span{display:block;font-size:8.4pt;color:#5a6b78}
.note{margin-top:auto;font-size:7.6pt;color:#8095a1}
</style></head><body>
<aside>
 <div class="brand">${renderBrandSymbol({className: 'm', size: 30})}<span>ESS</span></div>
 <div><h2>${t.lang === 'es' ? 'Contacto' : 'Contact'}</h2><ul>
  <li><a href="mailto:${PERSON.email}">${esc(PERSON.email)}</a></li>
  <li><a href="tel:${PERSON.phone}">${esc(PERSON.phoneLabel)}</a></li>
  <li><a href="${PERSON.linkedin}">${esc(PERSON.linkedin.replace(/^https:\/\/(www\.)?/, ""))}</a></li>
  <li><a href="https://essmor.com${t.home}">essmor.com</a></li>
  <li>${esc(PERSON.city)}</li></ul></div>
 <div><h2>${c.resultsH}</h2><div class="kpi">${t.kpis.map(([v, u, l]) => `<b>${esc(v)}${u ? ' ' + esc(u) : ''}</b><span>${esc(l)}</span>`).join('')}</div></div>
 <div><h2>${c.interestH}</h2><p>${esc(c.interest)}</p><p style="margin-top:1.6mm">${esc(c.mode)}</p></div>
 <p class="note">${esc(c.portfolio)}</p>
</aside>
<main>
 <header><h1>${esc(PERSON.name)}</h1><p class="role">${esc(c.role)}</p></header>
 <section><h2>${c.profileH}</h2><p>${esc(c.profile)}</p></section>
 <section><h2>${c.expH}</h2>${jobs.map(([date, role, company, org, url, desc]) => `<div class="job"><time>${esc(date)}</time><div><h3>${esc(role)}</h3><small><b>${esc(company)}</b> · ${esc(org)}</small><p>${esc(desc)}</p></div></div>`).join('')}</section>
 <section class="edu"><h2>${c.eduH}</h2>${edu.map(([date, role, org, desc]) => `<div><b>${esc(role)}</b><span>${esc(org)} · ${esc(date)} · ${esc(desc)}</span></div>`).join('')}</section>
 <section><h2>${c.skillsH}</h2><div class="chips">${t.stack.skills.map(s => `<span>${esc(s)}</span>`).join('')}</div></section>
</main></body></html>`;
};

fs.mkdirSync(path.join(root, 'cv'), {recursive: true});
const browser = await chromium.launch();
const tab = await browser.newPage();
for (const t of Object.values(T)) {
  await tab.setContent(page(t), {waitUntil: 'load'});
  await tab.evaluate(() => document.fonts.ready);
  const out = path.join(root, 'cv', `gino-espinosa-cv${t.lang === 'en' ? '-en' : ''}.pdf`);
  await tab.pdf({path: out, format: 'A4', printBackground: true, preferCSSPageSize: true});
  console.log('ESSMOR · ' + path.relative(root, out));
}
await browser.close();
