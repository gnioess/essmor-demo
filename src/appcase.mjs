/**
 * App case on the homepage: the shift-log app (phone → Supabase → automatic report), told by a looping
 * animation and four short blocks. The public demo link opens the app in local mode with fictional data.
 */
const tx = (t, es, en) => t.lang === 'es' ? es : en;
const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

export function appCaseSection(t) {
  const fields = [
    [tx(t, 'Máquina', 'Machine'), 'Cepilladora 2', 1],
    [tx(t, 'Producción', 'Output'), '1.840 kg', 2],
    [tx(t, 'Merma', 'Scrap'), '46 kg', 3],
    [tx(t, 'Detención', 'Downtime'), tx(t, '20 min · Mantención', '20 min · Maintenance'), 4],
    [tx(t, 'Observación', 'Note'), tx(t, 'Cambio de cuchillos', 'Knife change'), 4],
  ];
  const blocks = [
    [tx(t, 'Problema y solución', 'Problem and solution'), tx(t, 'Los datos de turno se anotaban en papel o Excel y el análisis llegaba días tarde. Ahora el supervisor registra en 30 segundos desde el celular y el informe de producción, merma y detenciones se actualiza solo.', 'Shift data was written on paper or in Excel and the analysis arrived days late. Now the supervisor logs a shift in 30 seconds from the phone and the output, scrap and downtime report updates itself.')],
    [tx(t, 'Desarrollo web y hosting', 'Web development and hosting'), tx(t, 'App web instalable (PWA) que se agrega a la pantalla de inicio del celular como una app nativa. Publicada en Cloudflare Pages con HTTPS y despliegue automático desde GitHub.', 'Installable web app (PWA) that sits on the phone’s home screen like a native app. Hosted on Cloudflare Pages with HTTPS and automatic deploys from GitHub.')],
    [tx(t, 'Base de datos y seguridad', 'Database and security'), tx(t, 'PostgreSQL en Supabase con inicio de sesión y seguridad por fila (RLS): cada usuario lee y escribe solo sus registros. Sin acceso anónimo y con permisos mínimos por rol.', 'PostgreSQL on Supabase with sign-in and row-level security (RLS): each user reads and writes only their records. No anonymous access and least-privilege roles.')],
    [tx(t, 'Validación', 'Validation'), tx(t, 'Doble control del dato: el formulario valida campos obligatorios y rangos, y la base rechaza lo que no cumple (producción y merma ≥ 0, detención entre 0 y 1.440 min). Políticas probadas con el asesor de seguridad de Supabase.', 'Two checks on every record: the form validates required fields and ranges, and the database rejects anything outside them (output and scrap ≥ 0, downtime 0–1,440 min). Policies checked with Supabase’s security advisor.')],
  ];
  const stack = ['HTML · CSS · JavaScript', 'PWA', 'Supabase', 'PostgreSQL · RLS', 'Cloudflare Pages', 'GitHub'];
  return `<section class="appcase section-pad page-width" id="app-registro" aria-labelledby="appcase-h">
<header class="section-heading reveal"><div><p class="eyebrow">${tx(t, 'Laboratorio · app de registro', 'Lab · shift-log app')}</p><h2 id="appcase-h">${tx(t, 'Del celular al informe,<br>sin digitar dos veces.', 'From the phone to the report,<br>without typing twice.')}</h2></div><p>${tx(t, 'Una app de registro de turno que diseñé y desarrollé de punta a punta: captura en planta, base de datos en la nube y análisis automático. Los datos de la demo son ficticios (planta ESS).', 'A shift-log app I designed and built end to end: capture on the floor, a cloud database and automatic analysis. The demo data is fictional (ESS plant).')}</p></header>
<div class="appcase-stage reveal" data-appcase role="img" aria-label="${tx(t, 'Animación: un supervisor registra un turno en el celular, el dato se guarda en Supabase y aparece un informe automático con producción, merma y detenciones.', 'Animation: a supervisor logs a shift on the phone, the record is saved in Supabase and an automatic report appears with output, scrap and downtime.')}">
 <div class="ac-phone" aria-hidden="true"><div class="ac-notch"></div><div class="ac-app"><div class="ac-bar"><b>${tx(t, 'Registro de turno', 'Shift log')}</b><span>${tx(t, 'Turno B', 'Shift B')}</span></div>
  ${fields.map(([label, value, at]) => `<div class="ac-field" data-at="${at}"><span>${esc(label)}</span><i data-type="${esc(value)}">${esc(value)}</i></div>`).join('')}
  <div class="ac-save" data-at="5">${tx(t, 'Guardar registro', 'Save record')}</div><div class="ac-ok" data-at="6">✓ ${tx(t, 'Guardado', 'Saved')}</div></div></div>
 <div class="ac-flow" aria-hidden="true"><div class="ac-line"><i class="ac-packet" data-at="6"></i></div><div class="ac-db" data-at="7"><svg viewBox="0 0 24 24"><ellipse cx="12" cy="5.5" rx="7" ry="2.8"/><path d="M5 5.5v13c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8v-13M5 12c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8"/></svg><b>Supabase</b><small>PostgreSQL · RLS</small></div><div class="ac-line"><i class="ac-packet" data-at="8"></i></div></div>
 <div class="ac-report" aria-hidden="true" data-at="8"><div class="ac-report-head"><b>${tx(t, 'Informe de turno', 'Shift report')}</b><span class="ac-live">${tx(t, 'automático', 'automatic')}</span></div>
  <div class="ac-kpis"><div><strong data-count="1840">1.840</strong><span>kg</span></div><div><strong data-count="2.4" data-dec="1">2,4</strong><span>% ${tx(t, 'merma', 'scrap')}</span></div><div><strong data-count="20">20</strong><span>min ${tx(t, 'det.', 'down')}</span></div></div>
  <div class="ac-chart">${[46, 62, 55, 71, 58, 66, 84].map((h, i) => `<i style="--h:${h}%" class="${i === 6 ? 'new' : ''}"></i>`).join('')}</div>
  <div class="ac-pareto"><span>${tx(t, 'Mantención', 'Maintenance')}</span><i style="--w:72%"></i><span>${tx(t, 'Cambio de formato', 'Changeover')}</span><i style="--w:48%"></i></div></div>
</div>
<div class="appcase-grid reveal">${blocks.map(([h, p]) => `<article><h3>${esc(h)}</h3><p>${esc(p)}</p></article>`).join('')}</div>
<div class="appcase-foot reveal"><ul class="appcase-stack" aria-label="Stack">${stack.map(s => `<li>${esc(s)}</li>`).join('')}</ul><a class="btn btn-primary" href="/demos/registro.html?demo=1" target="_blank" rel="noopener">${tx(t, 'Probar la app', 'Try the app')}<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 18 18 6M6 6h12v12"/></svg></a><small>${tx(t, 'Abre en tu celular, con datos ficticios y sin cuenta.', 'Opens on your phone, with fictional data and no account.')}</small></div>
</section>`;
}
