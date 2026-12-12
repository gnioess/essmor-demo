/* Shared navigation, parent visibility and theme protocol. No data mutation. */
(() => {
  const root = document.documentElement;
  const body = document.body;
  const embedded = window.parent !== window;
  body.classList.add(embedded ? 'essmor-embedded' : 'essmor-standalone');
  if (embedded) root.style.setProperty('--essmor-nav-height', '0px');
  const page = body.dataset.essmorDemo;
  const themeButton = document.querySelector('.essmor-theme');
  const themeQuery = matchMedia('(prefers-color-scheme: dark)');
  function themeValue() { return root.dataset.theme || (themeQuery.matches ? 'dark' : 'light'); }
  function setTheme(theme, remember = false) {
    if (!['light', 'dark'].includes(theme)) return;
    root.dataset.theme = theme;
    if (themeButton) {
      themeButton.setAttribute('aria-pressed', String(theme === 'dark'));
      themeButton.setAttribute('aria-label', theme === 'dark' ? 'Usar tema claro' : 'Usar tema oscuro');
    }
    if (remember) try { localStorage.setItem('essmor-theme', theme); } catch (_) {}
    document.querySelectorAll('iframe').forEach(frame => {
      try { frame.contentWindow?.postMessage({type:'essmor:theme', theme}, '*'); } catch (_) {}
    });
    window.dispatchEvent(new Event('essmor-theme-change'));
  }
  let savedTheme; try { savedTheme = localStorage.getItem('essmor-theme'); } catch (_) {}
  setTheme(savedTheme || themeValue());
  themeButton?.addEventListener('click', () => setTheme(themeValue() === 'dark' ? 'light' : 'dark', true));
  document.querySelectorAll('.essmor-suite [data-demo-link]').forEach(link => {
    if (link.dataset.demoLink === page) link.setAttribute('aria-current', 'page');
  });
  function relayVisibility(visible) {
    body.classList.toggle('essmor-suspended', !visible);
    document.querySelectorAll('iframe').forEach(frame => {
      try { frame.contentWindow?.postMessage({type:'essmor:visibility', visible}, '*'); } catch (_) {}
    });
    window.dispatchEvent(new CustomEvent('essmor-visibility-change', {detail:{visible}}));
  }
  addEventListener('message', event => {
    if (event.source !== window.parent || !event.data) return;
    if (event.data.type === 'essmor:theme') setTheme(event.data.theme);
    if (event.data.type === 'essmor:visibility') relayVisibility(event.data.visible !== false);
  });
  document.addEventListener('visibilitychange', () => relayVisibility(!document.hidden));
  document.querySelectorAll('iframe').forEach(frame => frame.addEventListener('load', () => {
    try { frame.contentWindow?.postMessage({type:'essmor:theme', theme:themeValue()}, '*'); } catch (_) {}
  }));
  // Large HTML exports remain navigable when opened from disk or as Blob URLs.
  if (location.protocol === 'blob:') document.querySelectorAll('.essmor-suite a').forEach(a => {
    const raw = a.getAttribute('href');
    if (raw?.startsWith('../')) a.href = 'https://essmor.com/#trabajo';
    else if (raw?.endsWith('.html')) a.href = 'https://essmor.com/demos/' + raw;
  });
  const source = document.getElementById('essmor-data-source');
  if (source && typeof META !== 'undefined') {
    const imported = typeof IMPORTED !== 'undefined' && !!IMPORTED;
    source.classList.toggle('imported', imported);
    const label = document.createElement('span');
    const dot = document.createElement('i'); dot.className = 'source-dot'; label.append(dot);
    const strong = document.createElement('b'); strong.textContent = imported ? 'Datos importados' : 'Demostración · datos sintéticos'; label.append(strong);
    const detail = document.createElement('span'); detail.textContent = `${META.periodo} · corte ${META.fecha}${META.parcial ? ' · último mes parcial' : ''}`;
    source.replaceChildren(label, detail);
    if (imported) source.title = 'Las secciones sin información importada se omiten. El presupuesto, aserrío y costo del caso de demostración no se mezclan con la importación.';
  }
})();
