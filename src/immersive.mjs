/**
 * Immersive home sections: the scroll-driven plant tour, "Ask the plant" and the impact simulators.
 * Every figure comes from the case data (public/data/showcase.json) or from the same finance engine
 * the Finance demo uses (tools/finanzas/model.js), so the home page and the demos never disagree.
 */
// The finance engine is a plain script that registers globalThis.FinanceModel; importing it runs it
// identically on every Node version the build supports (no require of an ES-scoped .js file).
await import('../tools/finanzas/model.js');
const FinanceModel = globalThis.FinanceModel;

const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const tx = (t, es, en) => t.lang === 'es' ? es : en;
const nf = (t, v, d = 1) => Number(v).toLocaleString(t.lang === 'es' ? 'es-CL' : 'en-US', {minimumFractionDigits: d, maximumFractionDigits: d});

/** Facts derived once from the case data; shared by the tour, the answers and the simulators. */
export function caseFacts(S) {
  const ms = S.machines.map(m => ({...m, gap: m.oeePct - m.oeeTargetPct}));
  const by = (k, dir = 1) => [...ms].sort((a, b) => dir * (a[k] - b[k]))[0];
  const months = 9 + 9 / 31; // enero–septiembre completos y 9 días de octubre
  const project = FinanceModel.project({});
  return {
    productionT: S.metrics.productionKg / 1000,
    annualT: S.metrics.productionKg / 1000 * 12 / months,
    scrapPct: S.metrics.scrapPct,
    oeePct: S.metrics.oeePct,
    lastOee: S.metrics.lastMonthOeePct,
    firstOee: S.monthlyOee[0].oeePct,
    machines: ms,
    bestOee: by('oeePct', -1), worstOee: by('oeePct'), worstScrap: by('scrapPct', -1), worstGap: by('gap'),
    inv: S.inventory,
    project,
  };
}

const STOPS = [
  {area: 'all', es: ['La planta completa', 'Una operación de punta a punta.', 'Del trozo al paquete en un solo recinto: seis áreas conectadas por el flujo de la madera. El lote dorado marca el recorrido.'], en: ['The whole plant', 'One operation, end to end.', 'From log to package on a single site: six areas connected by the flow of timber. The golden lot traces the route.']},
  {area: 'patio', es: ['Patio de trozos', 'Aquí empieza el costo.', 'El trozo llega clasificado por diámetro y espera su turno. Cada hora de espera es inventario inmóvil.'], en: ['Log yard', 'Where cost begins.', 'Logs arrive sorted by diameter and wait their turn. Every hour of waiting is idle inventory.']},
  {area: 'aserradero', es: ['Aserradero', 'Del trozo a la tabla.', 'Descortezado, aserrío y clasificación. Lo que se pierde aquí ya no se recupera más adelante.'], en: ['Sawmill', 'From log to board.', 'Debarking, sawing and grading. What is lost here cannot be recovered downstream.']},
  {area: 'secado', es: ['Secado', 'El ritmo de toda la planta.', 'Las cámaras bajan la humedad antes de cepillar. Un retraso aquí detiene todo lo que viene después.'], en: ['Drying', 'The pace of the whole plant.', 'Kilns bring moisture down before planing. A delay here stops everything that follows.']},
  {area: 'reman', es: ['Remanufactura', 'Seis máquinas, seis historias.', 'Cepillado, moldurado, finger-joint y laminado. Cada máquina con su propio OEE, su meta y su merma.'], en: ['Remanufacturing', 'Six machines, six stories.', 'Planing, moulding, finger-joint and lamination. Each machine with its own OEE, target and scrap.']},
  {area: 'despacho', es: ['Bodega y despacho', 'Donde el cliente lo nota.', 'Paquetes listos, cobertura Kanban y quiebres. La operación se mide, al final, por lo que sale a tiempo.'], en: ['Warehouse and dispatch', 'Where the customer notices.', 'Packages ready, Kanban coverage and stock-outs. In the end, operations are judged by what ships on time.']},
];

function stopKpi(t, F, area) {
  const m = F.bestOee, w = F.worstOee;
  return {
    all: [nf(t, F.productionT, 0), 't', tx(t, 'producidas entre enero y octubre de 2026', 'produced from January to October 2026')],
    patio: ['6', tx(t, 'pilas', 'stacks'), tx(t, 'de trozos clasificados por diámetro', 'of logs sorted by diameter')],
    aserradero: [nf(t, F.scrapPct, 2), '%', tx(t, 'de merma en la planta, enero a octubre', 'plant scrap, January to October')],
    secado: [nf(t, F.oeePct), '%', tx(t, 'OEE promedio de la planta', 'average plant OEE')],
    reman: [`${nf(t, w.oeePct)}–${nf(t, m.oeePct)}`, '%', tx(t, `OEE por máquina, de ${w.code} a ${m.code}`, `OEE by machine, from ${w.code} to ${m.code}`)],
    despacho: [nf(t, F.inv.coveragePct), '%', tx(t, `de cobertura Kanban · ${F.inv.zeroStockSkuCount} SKU sin stock`, `Kanban coverage · ${F.inv.zeroStockSkuCount} SKUs out of stock`)],
  }[area];
}

/** Prepared answers for "Ask the plant": keyword intents resolved in the browser, no language model involved. */
export function askAnswers(t, F) {
  const p = F.project, w = F.worstScrap, g = F.worstGap, b = F.bestOee;
  const A = (k, area, value, unit, text) => ({k, area, value, unit, text});
  return [
    A(['pierde', 'peor', 'merma', 'scrap', 'desperdicio', 'loses', 'worst', 'waste'], 'reman', nf(t, w.scrapPct, 2), '%',
      tx(t, `${w.name} (${w.code}) tiene la mayor merma: ${nf(t, w.scrapPct, 2)} % frente al ${nf(t, F.scrapPct, 2)} % de la planta. Es el primer lugar donde mirar.`, `${w.name} (${w.code}) has the highest scrap: ${nf(t, w.scrapPct, 2)}% against ${nf(t, F.scrapPct, 2)}% for the plant. It is the first place to look.`)),
    A(['meta', 'brecha', 'atras', 'atrás', 'target', 'gap', 'behind'], 'reman', nf(t, g.gap), 'p.p.',
      tx(t, `${g.name} (${g.code}) está ${nf(t, Math.abs(g.gap))} p.p. bajo su meta de OEE (${nf(t, g.oeePct)} % frente a ${nf(t, g.oeeTargetPct)} %). Es la mayor brecha de la planta.`, `${g.name} (${g.code}) is ${nf(t, Math.abs(g.gap))} pp below its OEE target (${nf(t, g.oeePct)}% against ${nf(t, g.oeeTargetPct)}%). It is the largest gap in the plant.`)),
    A(['mejor', 'best', 'top', 'lider', 'líder'], 'reman', nf(t, b.oeePct), '%',
      tx(t, `${b.name} (${b.code}) lidera con ${nf(t, b.oeePct)} % de OEE.`, `${b.name} (${b.code}) leads with ${nf(t, b.oeePct)}% OEE.`)),
    A(['oee', 'eficiencia', 'tendencia', 'mejorando', 'efficiency', 'trend', 'improving'], 'all', nf(t, F.lastOee), '%',
      tx(t, `El OEE pasó de ${nf(t, F.firstOee)} % en enero a ${nf(t, F.lastOee)} % en octubre: ${nf(t, F.lastOee - F.firstOee)} p.p. de mejora en el año.`, `OEE moved from ${nf(t, F.firstOee)}% in January to ${nf(t, F.lastOee)}% in October: ${nf(t, F.lastOee - F.firstOee)} pp better this year.`)),
    A(['stock', 'inventario', 'quiebre', 'kanban', 'cobertura', 'inventory', 'coverage', 'stockout'], 'despacho', String(F.inv.zeroStockSkuCount), 'SKU',
      tx(t, `${F.inv.zeroStockSkuCount} SKU están sin stock y ${F.inv.belowTargetSkuCount} bajo su objetivo Kanban. La cobertura total es ${nf(t, F.inv.coveragePct)} %.`, `${F.inv.zeroStockSkuCount} SKUs are out of stock and ${F.inv.belowTargetSkuCount} are below their Kanban target. Overall coverage is ${nf(t, F.inv.coveragePct)}%.`)),
    A(['produc', 'toneladas', 'volumen', 'tons', 'volume', 'output'], 'all', nf(t, F.productionT, 0), 't',
      tx(t, `Entre enero y el 9 de octubre se produjeron ${nf(t, F.productionT, 0)} t, unas ${nf(t, F.annualT, 0)} t en un año completo al ritmo actual.`, `From January to 9 October the plant produced ${nf(t, F.productionT, 0)} t, about ${nf(t, F.annualT, 0)} t over a full year at the current pace.`)),
    A(['invers', 'van', 'tir', 'proyecto', 'capex', 'invest', 'npv', 'irr', 'project'], 'reman', nf(t, p.npv), 'MM CLP',
      tx(t, `El proyecto de automatización evaluado tiene VAN de ${nf(t, p.npv)} MM CLP, TIR de ${nf(t, p.irr * 100)} % y se recupera en ${nf(t, p.payback)} años. Pruébalo en el simulador.`, `The automation project under review has an NPV of ${nf(t, p.npv)} MM CLP, an IRR of ${nf(t, p.irr * 100)}% and pays back in ${nf(t, p.payback)} years. Try it in the simulator.`)),
    A(['seca', 'humedad', 'camara', 'cámara', 'dry', 'kiln', 'moisture'], 'secado', nf(t, F.oeePct), '%',
      tx(t, 'El secado marca el ritmo: las cámaras bajan la humedad antes de cepillar, y cualquier retraso aquí se transmite a remanufactura y despacho.', 'Drying sets the pace: kilns bring moisture down before planing, and any delay here travels on to remanufacturing and dispatch.')),
    A(['trozo', 'patio', 'madera', 'log', 'yard', 'timber'], 'patio', '6', tx(t, 'pilas', 'stacks'),
      tx(t, 'El trozo de pino radiata llega al patio clasificado por diámetro en seis pilas; un cargador alimenta la mesa del aserradero.', 'Radiata pine logs reach the yard sorted by diameter into six stacks; a loader feeds the sawmill infeed deck.')),
    A(['quien', 'quién', 'gino', 'contacto', 'who', 'contact', 'hablar', 'talk'], 'all', 'ESS', '',
      tx(t, 'ESS es una empresa ficticia. Este caso lo construyó Gino Espinosa para mostrar cómo datos e IA ordenan una operación. Puedes escribirle en la sección de contacto.', 'ESS is a fictional company. Gino Espinosa built this case to show how data and AI organise an operation. You can reach him in the contact section.')),
  ];
}

export function tourSection(t, F) {
  const steps = STOPS.map((s, i) => {
    const [kicker, title, copy] = s[t.lang], [v, u, l] = stopKpi(t, F, s.area);
    return `<li class="tour-step" data-area="${s.area}" tabindex="0" aria-label="${esc(kicker)}"><span class="tour-index">${String(i + 1).padStart(2, '0')}</span><p class="tour-kicker">${esc(kicker)}</p><h3>${esc(title)}</h3><p class="tour-copy">${esc(copy)}</p><p class="tour-kpi"><strong>${esc(v)}</strong><span>${esc(u)}</span><small>${esc(l)}</small></p></li>`;
  }).join('');
  const chips = STOPS.slice(1).map(s => `<button type="button" class="tour-chip" data-go="${s.area}">${esc(s[t.lang][0])}</button>`).join('');
  const suggest = tx(t, ['¿Qué máquina pierde más?', '¿Quién está más lejos de su meta?', '¿Cómo va el OEE?', '¿Hay quiebres de stock?', '¿Conviene la inversión?'], ['Which machine loses most?', 'Who is furthest from target?', 'How is OEE trending?', 'Any stock-outs?', 'Is the investment worth it?']);
  const answers = askAnswers(t, F);
  return `<section class="tour" id="recorrido" aria-labelledby="tour-h">
<div class="tour-head page-width reveal"><p class="eyebrow"><span class="ess-tag">ESS</span> ${tx(t, 'Recorrido guiado', 'Guided tour')}</p><h2 id="tour-h">${tx(t, 'Recorre la planta.<br>Cada parada, un dato.', 'Walk the plant.<br>Every stop, a fact.')}</h2></div>
<div class="tour-grid page-width">
<div class="tour-stage"><div class="tour-frame glow"><img class="tour-still" src="/img/planta-3d-recorrido.webp" alt="${tx(t, 'Vista general del recorrido por la planta ficticia de ESS', 'Overview of the tour through the fictional ESS plant')}" width="1600" height="1000" loading="lazy"><iframe class="tour-3d" title="${tx(t, 'Planta 3D del recorrido', 'Tour 3D plant')}" data-src="/demos/planta-3d.html?hero=1&amp;tour=1${t.lang === 'en' ? '&amp;lang=en' : ''}" tabindex="-1" aria-hidden="true"></iframe><div class="tour-chips" role="group" aria-label="${tx(t, 'Ir a una parada del recorrido', 'Go to a tour stop')}">${chips}</div><div class="tour-progress" aria-hidden="true"><i></i></div></div></div>
<ol class="tour-steps">${steps}
<li class="tour-step tour-ask" data-area="all"><p class="tour-kicker">${tx(t, 'Pregúntale a la planta', 'Ask the plant')}</p><h3>${tx(t, 'Haz tu pregunta.', 'Ask your question.')}</h3>
<form class="ask" data-ask novalidate><label class="sr-only" for="ask-q">${tx(t, 'Pregunta', 'Question')}</label><input id="ask-q" name="q" type="text" autocomplete="off" maxlength="120" placeholder="${tx(t, 'Ej.: ¿qué máquina pierde más?', 'E.g. which machine loses most?')}"><button type="submit" aria-label="${tx(t, 'Preguntar', 'Ask')}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></button></form>
<div class="ask-suggest">${suggest.map(q => `<button type="button" class="ask-chip">${esc(q)}</button>`).join('')}</div>
<div class="ask-answer" aria-live="polite" hidden><p class="ask-value"><strong></strong><span></span></p><p class="ask-text"></p></div>
<p class="ask-note">${tx(t, 'Respuestas preparadas a partir de los datos sintéticos del caso; no hay un modelo de lenguaje conectado.', 'Answers prepared from the synthetic case data; no language model is connected.')}</p>
<script type="application/json" class="ask-data">${JSON.stringify({answers, fallback: tx(t, 'Aún no tengo esa respuesta. Prueba con merma, metas, OEE, stock, producción, secado o inversión.', 'I do not have that answer yet. Try scrap, targets, OEE, stock, output, drying or investment.')}).replace(/</g, '\\u003c')}</script></li>
</ol></div></section>`;
}

export function simulatorSection(t, F) {
  const p = F.project.params;
  const range = (id, label, min, max, step, value, unit, hint = '') => `<label class="sim-field"><span class="sim-label">${esc(label)}<output for="${id}" data-out="${id}"></output></span><input type="range" id="${id}" name="${id}" min="${min}" max="${max}" step="${step}" value="${value}" data-unit="${unit}">${hint ? `<small>${esc(hint)}</small>` : ''}</label>`;
  return `<section class="sim section-pad page-width" id="simulador" aria-labelledby="sim-h" data-sim='${JSON.stringify({annualT: F.annualT, oee: F.oeePct}).replace(/'/g, '&#39;')}'>
<header class="section-heading reveal"><div><p class="eyebrow">${tx(t, 'Simuladores', 'Simulators')}</p><h2 id="sim-h">${tx(t, 'Mueve una palanca.<br>Mira el resultado.', 'Move a lever.<br>See the result.')}</h2></div><p>${tx(t, 'Dos simuladores con los datos de ESS: cuánto vale mejorar la eficiencia y si una inversión crea valor. Cambia los supuestos y observa cómo responde el modelo.', 'Two simulators on ESS data: what better efficiency is worth and whether an investment creates value. Change the assumptions and watch the model respond.')}</p></header>
<div class="sim-grid reveal">
<article class="sim-card glow" data-sim-oee aria-labelledby="sim-oee-h"><div class="sim-top"><p class="eyebrow">${tx(t, 'Eficiencia', 'Efficiency')}</p><h3 id="sim-oee-h">${tx(t, '¿Cuánto vale un punto de OEE?', 'What is one point of OEE worth?')}</h3><p class="sim-def">${tx(t, 'OEE (Overall Equipment Effectiveness, eficiencia global de los equipos) = disponibilidad × rendimiento × calidad.', 'OEE (Overall Equipment Effectiveness) = availability × performance × quality.')}</p></div>
<div class="sim-body"><figure class="oee-rings" aria-hidden="true"><svg viewBox="0 0 200 200"><circle class="ring-bg" cx="100" cy="100" r="86"/><circle class="ring r-a" cx="100" cy="100" r="86" pathLength="100"/><circle class="ring-bg" cx="100" cy="100" r="70"/><circle class="ring r-p" cx="100" cy="100" r="70" pathLength="100"/><circle class="ring-bg" cx="100" cy="100" r="54"/><circle class="ring r-q" cx="100" cy="100" r="54" pathLength="100"/></svg><figcaption><strong data-o="oee"></strong><span>OEE</span></figcaption></figure>
<div class="sim-fields">${range('s-a', tx(t, 'Disponibilidad', 'Availability'), 60, 95, .5, 78, '%')}${range('s-p', tx(t, 'Rendimiento', 'Performance'), 60, 98, .5, 82, '%')}${range('s-q', tx(t, 'Calidad', 'Quality'), 80, 99.5, .1, 90.4, '%')}${range('s-m', tx(t, 'Margen por tonelada', 'Margin per tonne'), 20, 200, 5, 90, 'k', tx(t, 'miles de CLP por t; supuesto editable', 'thousand CLP per t; editable assumption'))}</div></div>
<dl class="sim-out"><div><dt>${tx(t, 'Cambio de OEE', 'OEE change')}</dt><dd data-o="doee"></dd></div><div><dt>${tx(t, 'Producción anual', 'Annual output')}</dt><dd data-o="prod"></dd></div><div class="sim-hero"><dt>${tx(t, 'Valor adicional por año', 'Extra value per year')}</dt><dd data-o="value"></dd></div></dl>
<p class="sim-note">${tx(t, `Base: OEE ${nf(t, F.oeePct)} % y ${nf(t, F.annualT, 0)} t/año al ritmo actual. La división en disponibilidad, rendimiento y calidad es ilustrativa; la producción se escala con el OEE.`, `Base: ${nf(t, F.oeePct)}% OEE and ${nf(t, F.annualT, 0)} t/year at the current pace. The split into availability, performance and quality is illustrative; output scales with OEE.`)}</p></article>
<article class="sim-card glow" data-sim-inv aria-labelledby="sim-inv-h"><div class="sim-top"><p class="eyebrow">${tx(t, 'Inversión', 'Investment')}</p><h3 id="sim-inv-h">${tx(t, '¿Este proyecto crea valor?', 'Does this project create value?')}</h3></div>
<div class="sim-fields">${range('s-capex', tx(t, 'Inversión inicial', 'Initial investment'), 150, 900, 10, p.capex, 'mm')}${range('s-sav', tx(t, 'Ahorro anual', 'Annual savings'), 40, 320, 2, p.savings, 'mm')}${range('s-yrs', tx(t, 'Horizonte', 'Horizon'), 3, 12, 1, p.years, 'y')}${range('s-rate', tx(t, 'Tasa de descuento', 'Discount rate'), 6, 20, .5, p.discountRate * 100, '%')}</div>
<figure class="inv-chart" aria-hidden="true"><svg viewBox="0 0 320 120" preserveAspectRatio="none"><line class="inv-zero" x1="0" x2="320"/><path class="inv-area"/><path class="inv-line"/><circle class="inv-pay" r="4"/></svg><figcaption>${tx(t, 'Flujo acumulado descontado por año; el punto dorado marca la recuperación descontada.', 'Cumulative discounted cash flow by year; the gold dot marks the discounted payback.')}</figcaption></figure>
<dl class="sim-out"><div class="sim-hero"><dt>${tx(t, 'VAN', 'NPV')}</dt><dd data-o="npv"></dd></div><div><dt>${tx(t, 'TIR', 'IRR')}</dt><dd data-o="irr"></dd></div><div><dt>${tx(t, 'Recuperación', 'Payback')}</dt><dd data-o="pay"></dd></div></dl>
<p class="sim-verdict" data-o="verdict" aria-live="polite"></p>
<p class="sim-note">${tx(t, `Mismo motor que la demo de Finanzas: MM CLP reales, impuesto ${nf(t, p.taxRate * 100, 0)} %, OPEX incremental ${nf(t, p.incrementalOpex, 0)}, capital de trabajo ${nf(t, p.workingCapital, 0)} y valor residual ${nf(t, p.residual, 0)}.`, `Same engine as the Finance demo: real MM CLP, ${nf(t, p.taxRate * 100, 0)}% tax, incremental OPEX ${nf(t, p.incrementalOpex, 0)}, working capital ${nf(t, p.workingCapital, 0)} and residual value ${nf(t, p.residual, 0)}.`)}</p></article>
</div></section>`;
}
