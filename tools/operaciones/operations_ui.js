(() => {
  const repaint=()=>{if(typeof drawCharts==='function')drawCharts();if(typeof CUR==='function'&&typeof D!=='undefined'&&D[CUR()])drawBubbles(CUR());};
  addEventListener('essmor-theme-change',()=>requestAnimationFrame(repaint));
  requestAnimationFrame(repaint);
  const side = document.getElementById('side');
  const toggle = document.getElementById('sd-btn');
  const close = document.getElementById('sd-x');
  const updateSidebar = () => {
    const open = document.body.classList.contains('sd-on');
    toggle?.setAttribute('aria-expanded', String(open));
    toggle?.setAttribute('aria-controls', 'side');
    if (side && innerWidth < 1100) side.inert = !open;
    else if (side) side.inert = false;
  };
  updateSidebar();
  new MutationObserver(updateSidebar).observe(document.body, {attributes:true,attributeFilter:['class']});
  addEventListener('resize', updateSidebar, {passive:true});
  close?.addEventListener('click', () => toggle?.focus());
  // Tables and cards expose the same destination to keyboard and pointer users.
  const view = document.getElementById('view');
  const enhanceActions = () => {
    view?.querySelectorAll('[data-hgo]:not(button):not(a)').forEach(el => {
      el.tabIndex = 0; el.setAttribute('role','button');
      if (!el.hasAttribute('aria-label')) el.setAttribute('aria-label', el.textContent.trim().replace(/\s+/g, ' ').slice(0,180));
    });
  };
  if (view) {
    enhanceActions();
    new MutationObserver(enhanceActions).observe(view, {childList:true,subtree:true});
    view.addEventListener('keydown', event => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      const target = event.target.closest('[data-hgo][role=button]');
      if (target) {event.preventDefault(); target.click();}
    });
  }
  // Restore focus on modal close and trap it inside the currently active dialog.
  let previousFocus = null;
  document.querySelectorAll('.mdl').forEach(modal => {
    new MutationObserver(() => {
      if (!modal.hidden) previousFocus = document.activeElement;
      else if (previousFocus?.isConnected) {previousFocus.focus({preventScroll:true}); previousFocus = null;}
    }).observe(modal,{attributes:true,attributeFilter:['hidden']});
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Tab') return;
    const modal = [...document.querySelectorAll('.mdl:not([hidden])')].pop();
    if (!modal) return;
    const controls = [...modal.querySelectorAll('button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex="0"]')].filter(el => el.getClientRects().length);
    if (!controls.length) return;
    const first = controls[0], last = controls[controls.length - 1];
    if (event.shiftKey && (document.activeElement === first || !modal.contains(document.activeElement))) { event.preventDefault(); last.focus(); }
    if (!event.shiftKey && (document.activeElement === last || !modal.contains(document.activeElement))) { event.preventDefault(); first.focus(); }
  });
  const busy = document.getElementById('busy');
  if (busy) {busy.setAttribute('role','status');busy.setAttribute('aria-live','polite');busy.setAttribute('aria-atomic','true');}
})();
