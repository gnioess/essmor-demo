/**
 * What I do (four areas, each pointing to its evidence), real cases (SONAC captures with fictitious example
 * values, INDAMA described as architecture) and the data architecture walkthrough.
 */
const tx = (t, es, en) => t.lang === 'es' ? es : en;
const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const arrow = '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';

/* ── What I do ─────────────────────────────────────────────────────────────────────────────────── */
export function whatSection(t) {
  const L = (es, en) => tx(t, es, en);
  const ic = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const areas = [
    {i: ic('<path d="M4 4v16h16"/><path d="M8 15l3-4 3 2 5-7"/>'), n: L('Datos y BI', 'Data and BI'), s: L('ERP → Power BI → informe automático', 'ERP → Power BI → automated report'), v: 'BI', l: L('de planta sobre el ERP', 'plant reporting on the ERP'), href: '#caso-bi'},
    {i: ic('<rect x="7" y="2.5" width="10" height="19" rx="2.2"/><path d="M11 18.5h2"/>'), n: L('Productos digitales', 'Digital products'), s: L('Apps, portales y sitios en uso', 'Apps, portals and sites in use'), v: '3', l: L('productos en SONAC', 'products at SONAC'), href: '#caso-costos'},
    {i: ic('<ellipse cx="12" cy="5.5" rx="7" ry="2.8"/><path d="M5 5.5v13c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8v-13M5 12c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8"/>'), n: L('Modelo de datos', 'Data modelling'), s: L('Una cifra, una definición', 'One figure, one definition'), v: 'OEE', l: L('por máquina y SKU', 'by machine and SKU'), href: '#datos'},
    {i: ic('<path d="M3 21h18M5 21V10l7-5 7 5v11"/><path d="M9 21v-6h6v6"/>'), n: L('Proyectos y costos', 'Projects and costs'), s: L('De la licitación al cierre', 'From tender to close'), v: '25.000 UF', l: L('de portafolio anual', 'annual portfolio'), href: '#trayectoria'},
  ];
  return `<section class="what section-pad page-width" id="hago" aria-labelledby="what-h">
<header class="section-heading section-heading-solo reveal"><div><p class="eyebrow"><span class="sec-n">01</span>${L('Qué hago', 'What I do')}</p><h2 id="what-h">${L('Del dato de planta a la decisión.', 'From plant data to the decision.')}</h2></div></header>
<ol class="what-grid reveal">${areas.map(a => `<li><a href="${a.href}"><span class="what-ic">${a.i}</span><h3>${esc(a.n)}</h3><small>${esc(a.s)}</small><span class="what-kpi"><strong>${esc(a.v)}</strong><span>${esc(a.l)}</span></span><span class="what-go" aria-hidden="true">${arrow}</span></a></li>`).join('')}</ol>
</section>`;
}

/* ── Cases ─────────────────────────────────────────────────────────────────────────────────────── */
const frame = (url, img, alt, w, h, extra = '', note = '') => `<figure class="pc-frame"><div class="pc-bar" aria-hidden="true"><i></i><i></i><i></i><span>${esc(url)}</span></div><img src="/img/casos/${img}.webp" alt="${esc(alt)}" width="${w}" height="${h}" loading="lazy" decoding="async">${extra}${note ? `<figcaption>${esc(note)}</figcaption>` : ''}</figure>`;

export function casesSection(t) {
  const L = (es, en) => tx(t, es, en);
  const fict = L('Valores ficticios de ejemplo.', 'Fictitious example values.');
  const cases = [
    {id: 'caso-bi', org: 'INDAMA', period: '2025 – 2026', title: L('BI de planta y reportería con IA', 'Plant BI and AI-assisted reporting'),
      did: L('Función de BI creada desde cero: Power BI sobre SAP, KPIs de planta e informe automático con IA.', 'A BI function built from scratch: Power BI on SAP, plant KPIs and an AI-assisted automated report.'),
      kpis: [],
      stack: ['SAP B1 (HANA)', 'SQL', 'Power BI', 'Python', 'Claude API'],
      media: `<div class="pc-flow"><p class="pc-conf">${L('Confidencial: se muestra el flujo, no los datos', 'Confidential: the flow is shown, not the data')}</p><ol>${[['SAP Business One', 'HANA · SQL'], ['Python', L('KPIs, OEE y SARIMA', 'KPIs, OEE and SARIMA')], ['Power BI', L('modelo y dashboards', 'model and dashboards')], ['Claude API', L('redacta sobre cifras calculadas', 'writes on computed figures')], [L('Gerencia', 'Management'), L('informe listo en segundos', 'report ready in seconds')]].map(([a, b]) => `<li><b>${esc(a)}</b><small>${esc(b)}</small></li>`).join('')}</ol></div>`},
    {id: 'caso-costos', org: 'SONAC', period: '2025 – 2026', title: L('Control de costos de proyectos', 'Project cost control'),
      did: L('Presupuesto versus real y margen proyectado mientras el proyecto avanza. Funciona sin conexión.', 'Budget versus actual and projected margin while the project runs. Works offline.'),
      kpis: [[L('Al día', 'Live'), L('margen mientras avanza el proyecto', 'margin while the project runs')]],
      stack: ['PWA', 'JavaScript', 'Firestore', 'Cloudflare'],
      media: frame('sonac.cl/interno', 'sonac-costos', L('Control de costos: proyecto Insonorización moldurera, OC de $84.356.370, con presupuesto, gasto real y margen proyectado', 'Cost control: moulder soundproofing project, CLP 84,356,370 PO, with budget, actual spend and projected margin'), 1600, 1000,
        `<img class="pc-phone" src="/img/casos/sonac-costos-movil.webp" alt="" width="520" height="1125" loading="lazy" decoding="async">`, fict)},
    {id: 'caso-portal', org: 'SONAC', period: '2026', title: L('Portal privado de clientes', 'Private client portal'),
      did: L('Cada cliente ve solo sus proyectos: etapas, planos e informes.', 'Each client sees only their projects: stages, drawings and reports.'),
      kpis: [['1', L('lugar para todo el proyecto, en vez del correo', 'place for the whole project, instead of email')]],
      stack: ['Cloudflare Workers', 'Python', 'Three.js'],
      media: frame('sonac.cl/proyectos', 'sonac-portal', L('Portal de clientes: silenciador, encierro acústico para compresores e insonorización de moldurera de una planta de ejemplo', 'Client portal: silencer, compressor enclosure and moulder soundproofing for an example plant'), 1440, 615, '', fict)},
    {id: 'caso-web', org: 'SONAC', period: '2026', title: L('Sitio comercial con SEO técnico', 'Commercial website with technical SEO'),
      did: L('Visualización 3D, SEO técnico y cotizador integrado.', '3D visualisation, technical SEO and a built-in quote form.'),
      kpis: [['0 → 5', L('cotizaciones al mes en los primeros 3 meses', 'quote requests a month in the first 3 months')]],
      stack: ['Next.js', 'Three.js', 'Apps Script'],
      media: frame('sonac.cl', 'sonac-web', L('Portada de sonac.cl', 'sonac.cl home page'), 1440, 900)},
  ];
  const caseHtml = c => `<article class="pcase reveal" id="${c.id}" aria-labelledby="${c.id}-h">${c.id === 'caso-bi' ? '<span id="produccion" class="anchor-alias" aria-hidden="true"></span>' : ''}
 <div class="pc-media">${c.media}</div>
 <div class="pc-body"><p class="pc-meta"><b>${esc(c.org)}</b><span>${esc(c.period)}</span></p><h3 id="${c.id}-h">${esc(c.title)}</h3><p class="pc-sum">${esc(c.did)}</p>
  ${c.kpis.length ? `<ul class="pc-kpis">${c.kpis.map(([v, l]) => `<li><strong>${esc(v)}</strong><span>${esc(l)}</span></li>`).join('')}</ul>` : ''}
  <ul class="pc-stack" aria-label="Stack">${c.stack.map(s => `<li>${esc(s)}</li>`).join('')}</ul></div>
</article>`;
  return `<section class="pcases section-pad page-width" id="casos" aria-labelledby="pcases-h">
<header class="section-heading section-heading-solo reveal"><div><p class="eyebrow"><span class="sec-n">02</span>${L('Casos', 'Cases')}</p><h2 id="pcases-h">${L('Herramientas reales, en uso.', 'Real tools, in use.')}</h2></div></header>
${cases.map(caseHtml).join('\n')}
</section>`;
}

/* ── Data architecture ─────────────────────────────────────────────────────────────────────────── */
export function dataSection(t) {
  const L = (es, en) => tx(t, es, en);
  const stages = [
    {id: 'fuentes', n: L('Fuentes', 'Sources'), s: L('ERP, apps y planillas', 'ERP, apps and spreadsheets'),
      h: L('Todo empieza en el sistema que ya usa la empresa.', 'It all starts in the system the company already uses.'),
      p: L('Leo directo del ERP y de las apps de captura, no de exportaciones manuales. Lo que hoy vive en planillas se migra a un formulario con validación.', 'I read straight from the ERP and capture apps, not manual exports. What lives in spreadsheets today moves to a validated form.'),
      list: [L('SAP Business One (HANA): producción, ventas, costos', 'SAP Business One (HANA): output, sales, costs'), L('Apps de registro en terreno (PWA → PostgreSQL)', 'Field capture apps (PWA → PostgreSQL)'), L('Planillas maestras con dueño y fecha de corte', 'Master spreadsheets with an owner and cut-off date')]},
    {id: 'ingesta', n: L('Ingesta', 'Ingestion'), s: L('SQL, Power Query, Python', 'SQL, Power Query, Python'),
      h: L('Extracción programada y repetible.', 'Scheduled, repeatable extraction.'),
      p: L('Consultas versionadas y cargas incrementales: el mismo proceso corre igual cada día y deja registro de qué leyó.', 'Versioned queries and incremental loads: the same process runs the same way every day and logs what it read.'),
      list: [L('Consultas SQL sobre HANA', 'SQL queries on HANA'), L('Power Query para transformaciones de negocio', 'Power Query for business transformations'), L('Python para limpieza, OEE y pronósticos', 'Python for cleaning, OEE and forecasts')]},
    {id: 'modelo', n: L('Modelo', 'Model'), s: L('Estrella y capa semántica', 'Star schema and semantic layer'),
      h: L('Un modelo estrella: hechos al centro, dimensiones alrededor.', 'A star schema: facts in the middle, dimensions around them.'),
      p: L('Las métricas se definen una vez en la capa semántica (DAX). Producción, merma y OEE significan lo mismo en el dashboard, en el informe y en la reunión.', 'Metrics are defined once in the semantic layer (DAX). Output, scrap and OEE mean the same in the dashboard, the report and the meeting.'),
      list: [L('Hechos: producción, detenciones, costos', 'Facts: output, downtime, costs'), L('Dimensiones: fecha, turno, máquina, SKU, centro de costo', 'Dimensions: date, shift, machine, SKU, cost centre'), L('Medidas documentadas y versionadas', 'Documented, versioned measures')], schema: true},
    {id: 'calidad', n: L('Calidad', 'Quality'), s: L('Reglas y conciliación', 'Rules and reconciliation'),
      h: L('Un dato que no cuadra no llega a gerencia.', 'Data that does not reconcile never reaches management.'),
      p: L('Reglas automáticas antes de publicar: si algo falla, el informe lo marca en vez de mostrar una cifra equivocada.', 'Automatic rules before publishing: if something fails, the report flags it instead of showing a wrong figure.'),
      list: [L('Conciliación contra el ERP (totales y conteos)', 'Reconciliation against the ERP (totals and counts)'), L('Rangos válidos, duplicados y nulos', 'Valid ranges, duplicates and nulls'), L('Seguridad por fila: cada usuario ve lo suyo', 'Row-level security: each user sees their own')]},
    {id: 'consumo', n: L('Consumo', 'Consumption'), s: L('Dashboards, apps e IA', 'Dashboards, apps and AI'),
      h: L('El dato llega a la decisión.', 'The data reaches the decision.'),
      p: L('Dashboards por rol, informes automáticos y proyecciones. La IA redacta sobre cifras ya calculadas: explica los números, no los inventa.', 'Role-based dashboards, automated reports and forecasts. AI writes on figures already computed: it explains the numbers, it does not invent them.'),
      list: [L('Power BI por rol: gerencia, planta, finanzas', 'Power BI by role: management, plant, finance'), L('Informe de gestión listo en segundos', 'Management report ready in seconds'), L('Pronósticos SARIMA y alertas', 'SARIMA forecasts and alerts')]},
  ];
  const schema = `<svg class="star" viewBox="0 0 360 220" role="img" aria-label="${L('Modelo estrella: tabla de hechos de producción al centro, conectada a fecha, turno, máquina, SKU y centro de costo', 'Star schema: production fact table in the middle, linked to date, shift, machine, SKU and cost centre')}">
${[[180, 22, L('Fecha', 'Date')], [320, 80, L('Turno', 'Shift')], [292, 192, L('Máquina', 'Machine')], [68, 192, 'SKU'], [40, 80, L('C. costo', 'Cost ctr')]].map(([x, y, l]) => `<line x1="180" y1="110" x2="${x}" y2="${y}"/><g transform="translate(${x} ${y})"><rect x="-38" y="-14" width="76" height="28" rx="7"/><text y="4">${esc(l)}</text></g>`).join('')}
<g class="fact" transform="translate(180 110)"><rect x="-58" y="-26" width="116" height="52" rx="10"/><text y="-3">${L('Hechos', 'Facts')}</text><text y="14" class="sub">${L('producción · OEE', 'output · OEE')}</text></g></svg>`;
  return `<section class="data-arch section-pad" id="datos" aria-labelledby="data-h"><div class="page-width">
<header class="section-heading section-heading-solo reveal"><div><p class="eyebrow"><span class="sec-n">03</span>${L('Arquitectura de datos', 'Data architecture')}</p><h2 id="data-h">${L('Del ERP a la decisión.', 'From the ERP to the decision.')}</h2></div></header>
<div class="arch reveal" data-arch>
 <div class="arch-steps" role="tablist" aria-label="${L('Etapas', 'Stages')}">${stages.map((s, i) => `<button type="button" role="tab" id="arch-tab-${s.id}" aria-controls="arch-${s.id}" aria-selected="${s.id === 'modelo'}" tabindex="${s.id === 'modelo' ? 0 : -1}"><span class="arch-n">${i + 1}</span><b>${esc(s.n)}</b><small>${esc(s.s)}</small></button>`).join('')}</div>
 <div class="arch-panels">${stages.map(s => `<div class="arch-panel${s.id === 'modelo' ? ' on' : ''}" role="tabpanel" id="arch-${s.id}" aria-labelledby="arch-tab-${s.id}" tabindex="0"><div><h3>${esc(s.h)}</h3><ul>${s.list.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>${s.schema ? schema : ''}</div>`).join('')}</div>
</div>
</div></section>`;
}
