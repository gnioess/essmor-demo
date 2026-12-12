(() => {
  let theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  try { const saved = localStorage.getItem('essmor-theme'); if (saved === 'dark' || saved === 'light') theme = saved; } catch (_) {}
  const root = document.documentElement;
  root.dataset.theme = theme;
  const embedded = window.parent !== window;
  root.classList.add(embedded ? 'essmor-embed-context' : 'essmor-hosted-context');
  if (embedded) root.style.setProperty('--essmor-nav-height', '0px');
})();
