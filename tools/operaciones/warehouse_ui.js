(() => {
  const rail = document.querySelector('.w-rail');
  rail?.querySelectorAll('button').forEach(button => {
    if (!button.getAttribute('aria-label') && button.title) button.setAttribute('aria-label', button.title);
  });
  // Maintain native keyboard behavior in tables that expose an action only on click.
  document.querySelectorAll('button:not([type])').forEach(button => {
    if (!button.closest('form')) button.type = 'button';
  });
  // Repaint the existing renderer only after an embedded view becomes visible.
  addEventListener('essmor-visibility-change', event => {
    if (event.detail.visible) requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
  });
  // Open on the 3D map: the first time the map is visible, bring the stage into view
  // unless the visitor has already scrolled.
  let mapShown = false;
  const showMap = () => {
    if (mapShown) return;
    const stage = document.querySelector('#w-stage');
    if (!stage || !stage.offsetParent || !stage.getBoundingClientRect().height) return;
    mapShown = true;
    if (scrollY > 40) return;
    stage.scrollIntoView({block: 'end', behavior: 'auto'});
  };
  addEventListener('load', () => setTimeout(showMap, 350));
  addEventListener('essmor-visibility-change', event => { if (event.detail.visible) setTimeout(showMap, 120); });
  // Mark the active rail entry for assistive technology without changing navigation.
  if (rail) new MutationObserver(() => {
    rail.querySelectorAll('[data-page]').forEach(button => {
      const selected = button.classList.contains('active');
      const next = selected ? 'page' : 'false';
      if (button.getAttribute('aria-current') !== next) button.setAttribute('aria-current', next);
    });
  }).observe(rail, {subtree:true, attributes:true, attributeFilter:['class']});
})();
