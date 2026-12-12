/**
 * Analítica predictiva de ESS: proyección de ventas con SARIMA y riesgo de falla por máquina (Weibull).
 * Los modelos se ajustan con tools/predictiva/build.py (statsmodels y scipy) y quedan en
 * src/data/predictiva.json; aquí sólo se dibuja el gráfico base y se entregan los datos al navegador.
 */
import fs from 'node:fs';

const D = JSON.parse(fs.readFileSync(new URL('./data/predictiva.json', import.meta.url), 'utf8'));
const tx = (t, es, en) => t.lang === 'es' ? es : en;
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const nf = (t, v, d = 0) => new Intl.NumberFormat(t.lang === 'es' ? 'es-CL' : 'en-US', {minimumFractionDigits: d, maximumFractionDigits: d}).format(v);
const MES = {es: ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'], en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']};
const label = (t, ym) => { const [y, m] = ym.split('-').map(Number); return `${MES[t.lang][m - 1]} ${String(y).slice(2)}`; };

// Geometría del gráfico: últimos 24 meses reales + 12 proyectados.
const W = 640, H = 250, L = 46, R = 14, T = 16, B = 30;
export function forecastGeometry() {
  const hist = D.ventas.history.slice(-24), fc = D.ventas.forecast;
  const all = [...hist.map(h => h[1]), ...fc.flatMap(f => [f[4], f[5]])];
  const lo = Math.floor(Math.min(...all) / 100) * 100, hi = Math.ceil(Math.max(...all) / 100) * 100;
  const n = hist.length + fc.length;
  const x = i => L + (W - L - R) * i / (n - 1), y = v => T + (H - T - B) * (1 - (v - lo) / (hi - lo));
  return {hist, fc, n, lo, hi, x, y};
}

export function predictiveSection(t) {
  const G = forecastGeometry(), {hist, fc, x, y} = G, h0 = hist.length - 1;
  const pt = (i, v) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`;
  const histPath = 'M' + hist.map((h, i) => pt(i, h[1])).join('L');
  const fcPath = 'M' + [pt(h0, hist[h0][1]), ...fc.map((f, i) => pt(h0 + 1 + i, f[1]))].join('L');
  const band = (a, b) => 'M' + [pt(h0, hist[h0][1]), ...fc.map((f, i) => pt(h0 + 1 + i, f[a]))].join('L') + 'L' + [...fc.map((f, i) => pt(h0 + 1 + i, f[b])).reverse(), pt(h0, hist[h0][1])].join('L') + 'Z';
  const bt = D.ventas.backtest, btStart = hist.length - bt.points.length;
  const btPath = 'M' + bt.points.map((p, i) => pt(btStart + i, p[1])).join('L');
  const ticks = [];
  for (let v = G.lo; v <= G.hi; v += (G.hi - G.lo) / 4) ticks.push(`<line x1="${L}" x2="${W - R}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"/><text x="${L - 8}" y="${(y(v) + 3.5).toFixed(1)}" text-anchor="end">${nf(t, v)}</text>`);
  const months = [...hist.map(h => h[0]), ...fc.map(f => f[0])];
  const xl = months.map((m, i) => i % 3 === 0 ? `<text${i % 6 ? ' class="minor"' : ''} x="${x(i).toFixed(1)}" y="${H - 8}" text-anchor="middle">${label(t, m)}</text>` : '').join('');
  const sum12 = fc.reduce((s, f) => s + f[1], 0), last12 = D.ventas.history.slice(-12).reduce((s, h) => s + h[1], 0);
  const machines = D.mantencion.machines;
  const data = {months: months.map(m => label(t, m)), hist: hist.map(h => h[1]), fc: fc.map(f => f.slice(1)), geo: {L, R, T, B, W, H, lo: G.lo, hi: G.hi, n: G.n, h0},
    last12, machines: machines.map(({code, name, beta, eta, since}) => ({code, name, beta, eta, since})), lang: t.lang};
  const range = (id, lab, min, max, step, value, hint) => `<label class="sim-field"><span class="sim-label">${esc(lab)}<output for="${id}" data-out="${id}"></output></span><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${value}">${hint ? `<small>${esc(hint)}</small>` : ''}</label>`;
  return `<section class="pred section-pad page-width" id="predictiva" aria-labelledby="pred-h">
<header class="section-heading reveal"><div><p class="eyebrow">${tx(t, 'Laboratorio · analítica predictiva', 'Lab · predictive analytics')}</p><h2 id="pred-h">${tx(t, 'Anticipar<br>en vez de reaccionar.', 'Anticipate<br>instead of reacting.')}</h2></div><p>${tx(t, 'Dos modelos ajustados sobre los datos de ESS: cuánto se venderá en los próximos meses y qué máquina tiene más probabilidad de fallar antes de la próxima mantención. La proyección SARIMA es la misma técnica que usa el sistema en producción descrito arriba, aquí con datos sintéticos.', 'Two models fitted on ESS data: how much will sell in the coming months and which machine is most likely to fail before its next maintenance. The SARIMA forecast is the same technique used by the production system described above, here with synthetic data.')}</p></header>
<div class="sim-grid pred-grid reveal" data-pred='${JSON.stringify(data).replace(/'/g, '&#39;')}'>
<article class="sim-card glow pred-card" data-pred-sales aria-labelledby="pred-s-h"><div class="sim-top"><p class="eyebrow">${tx(t, 'Pronóstico de ventas (SARIMA)', 'Sales forecast (SARIMA)')}</p><h3 id="pred-s-h">${tx(t, '¿Cuánto venderemos?', 'How much will we sell?')}</h3><p class="sim-def">${tx(t, `SARIMA modela tendencia y estacionalidad mensual. Modelo ${D.ventas.model}; bandas de confianza de 80 % y 95 %.`, `SARIMA models trend and monthly seasonality. Model ${D.ventas.model}; 80% and 95% confidence bands.`)}</p></div>
<figure class="pred-chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(tx(t, `Ventas mensuales de los últimos 24 meses y proyección de 12 meses; total proyectado ${nf(t, sum12)} t.`, `Monthly sales for the last 24 months and a 12-month forecast; projected total ${nf(t, sum12)} t.`))}"><defs><clipPath id="pred-clip"><rect class="pred-clip" x="0" y="0" width="${W}" height="${H}"/></clipPath></defs><g class="pred-grid-lines">${ticks.join('')}</g><g class="pred-x">${xl}</g><line class="pred-now" x1="${x(h0).toFixed(1)}" x2="${x(h0).toFixed(1)}" y1="${T}" y2="${H - B}"/><g clip-path="url(#pred-clip)"><path class="pred-b95" d="${band(3, 4)}"/><path class="pred-b80" d="${band(1, 2)}"/><path class="pred-fc" d="${fcPath}"/></g><path class="pred-bt" d="${btPath}"/><path class="pred-hist" d="${histPath}"/><line class="pred-cursor" x1="0" x2="0" y1="${T}" y2="${H - B}"/><circle class="pred-dot" r="4" cx="-10" cy="-10"/></svg><figcaption class="pred-read" aria-live="polite"></figcaption></figure>
<div class="sim-fields">${range('p-h', tx(t, 'Horizonte de proyección', 'Forecast horizon'), 3, 12, 1, 12, tx(t, 'Meses hacia adelante desde septiembre de 2026.', 'Months ahead from September 2026.'))}</div>
<dl class="sim-out"><div class="sim-hero"><dt>${tx(t, 'Venta proyectada', 'Projected sales')}</dt><dd data-p="sum">—</dd></div><div><dt>${tx(t, 'Vs. mismo período', 'Vs. same period')}</dt><dd data-p="yoy">—</dd></div><div><dt>${tx(t, 'Error de backtest', 'Backtest error')}</dt><dd>${nf(t, bt.mape, 1)} %</dd></div></dl>
<p class="sim-note">${tx(t, `Backtest: el modelo se ajustó sin los últimos ${bt.months} meses y se comparó con lo real (línea punteada); MAPE ${nf(t, bt.mape, 1)} %.`, `Backtest: the model was fitted without the last ${bt.months} months and compared with actuals (dotted line); MAPE ${nf(t, bt.mape, 1)}%.`)}</p></article>
<article class="sim-card glow pred-card" data-pred-maint aria-labelledby="pred-m-h"><div class="sim-top"><p class="eyebrow">${tx(t, 'Riesgo de falla (Weibull)', 'Failure risk (Weibull)')}</p><h3 id="pred-m-h">${tx(t, '¿Qué máquina fallará primero?', 'Which machine will fail first?')}</h3><p class="sim-def">${tx(t, 'Probabilidad de falla mayor en el horizonte elegido, dadas las horas que cada máquina lleva operando desde su última intervención. β > 1 indica desgaste: ahí la preventiva por tiempo sí reduce el riesgo.', 'Probability of a major failure within the chosen horizon, given the hours each machine has run since its last intervention. β > 1 indicates wear-out: that is where time-based preventive maintenance reduces risk.')}</p></div>
<ol class="risk-list">${machines.map(m => `<li data-code="${esc(m.code)}"><span class="risk-name"><b>${esc(m.code)}</b> ${esc(tx(t, m.name, m.name.replace('Cepilladora', 'Planer').replace('Moldurera', 'Moulder').replace('Reaserradora', 'Resaw').replace('Laminadora MLC', 'Glulam line')))}</span><span class="risk-bar"><i></i></span><span class="risk-val">—</span><small class="risk-meta">β ${nf(t, m.beta, 2)} · ${nf(t, m.since)} h ${tx(t, 'operando', 'running')} · MTBF ${nf(t, m.mtbf)} h</small></li>`).join('')}</ol>
<div class="sim-fields">${range('p-m', tx(t, 'Horizonte', 'Horizon'), 8, 160, 8, 40, tx(t, 'Horas de operación hacia adelante (8 h = un turno).', 'Operating hours ahead (8 h = one shift).'))}</div>
<p class="sim-verdict" data-p="advice"></p>
<p class="sim-note">${tx(t, `Weibull ajustado por máxima verosimilitud sobre ${machines[0].failures} fallas sintéticas por máquina. Datos sintéticos de ESS.`, `Weibull fitted by maximum likelihood on ${machines[0].failures} synthetic failures per machine. Synthetic ESS data.`)}</p></article>
</div></section>`;
}
