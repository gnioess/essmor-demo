/* ESSMOR — progressive enhancement, native scrolling and stateful demo suite. */
(() => {
  'use strict';
  let disposeCurrent = () => {};
  window.initEssmor = function initEssmor() {
    disposeCurrent();
    const configEl = document.getElementById('essmor-config');
    if (!configEl) return;
    const config = JSON.parse(configEl.textContent);
    const root = document.documentElement;
    const abort = new AbortController();
    const cleanups = [];
    const on = (el, event, handler, options = {}) => el?.addEventListener(event, handler, {...options, signal: abort.signal});
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let reducedMotion = reduced.matches;
    let userPaused = window.ESSMOR_MOTION_PAUSED === true;
    let frameRequest = 0;
    root.classList.add('js');
    const getFile = url => window.ESSMOR_BUNDLE?.urlFor(url) || window.ESSMOR_FILES?.urlFor(url) || url;
const qs = (s, root = document) => root.querySelector(s);
const qsa = (s, root = document) => [...root.querySelectorAll(s)];

    // Appearance belongs to the interface; materials in the industrial models keep their colours.
    const themeButton = qs('.theme');
    function updateThemeButton() {
      const dark = root.dataset.theme === 'dark';
      themeButton?.setAttribute('aria-label', dark ? config.messages.light : config.messages.dark);
      themeButton?.setAttribute('title', dark ? config.messages.light : config.messages.dark);
      themeButton?.setAttribute('aria-pressed', String(dark));
    }
    on(themeButton, 'click', () => {
      root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem('essmor-theme', root.dataset.theme); } catch (_) {}
      updateThemeButton();
      qsa('.demo-frame').forEach(f => sendFrame(f,{type:'essmor:theme',theme:root.dataset.theme}));
    });
    updateThemeButton();

    // Mobile navigation retains a usable list if this script cannot run.
    const top = qs('.top'), menuButton = qs('.menu-toggle'), nav = qs('.nav');
    function setMenu(open, returnFocus = false) {
      top?.classList.toggle('menu-open', open);
      menuButton?.setAttribute('aria-expanded', String(open));
      menuButton?.setAttribute('aria-label', open ? config.messages.menuClose : config.messages.menuOpen);
      if (returnFocus) menuButton?.focus({preventScroll:true});
    }
    on(menuButton, 'click', () => setMenu(menuButton.getAttribute('aria-expanded') !== 'true'));
    on(nav, 'click', e => { if (e.target.closest('a')) setMenu(false); });
    on(document, 'pointerdown', e => {if (top && !top.contains(e.target)) setMenu(false);});
    on(document, 'keydown', e => {
      if (e.key === 'Escape' && menuButton?.getAttribute('aria-expanded') === 'true') {setMenu(false, true);e.preventDefault();}
    });
    on(window, 'resize', () => {if(innerWidth > 960) setMenu(false);},{passive:true});

    // Native tabs support arrows, Home and End; their panels have ordinary links as fallbacks.
    const experienceButtons = qsa('[data-experience]');
    const experiencePanels = qsa('.experience-panel');
    const experienceHost = qs('.experience-panels');
    let panelTransition = null;
    const mayAnimate = () => !reducedMotion && !userPaused && !document.hidden;
    function finishPanelTransition() {
      if (!panelTransition) return;
      const current = panelTransition;
      panelTransition = null;
      current.animations.forEach(animation => animation.cancel());
      experiencePanels.forEach(panel => {
        panel.hidden = panel !== current.active;
        ['position','inset','width','pointer-events'].forEach(property => panel.style.removeProperty(property));
      });
      experienceHost?.style.removeProperty('overflow');
    }
    function selectExperience(slug, focus = false) {
      const selected = experienceButtons.find(b => b.dataset.experience === slug);
      if (!selected) return;
      const active = experiencePanels.find(panel => panel.id === 'panel-' + slug);
      const previous = experiencePanels.find(panel => !panel.hidden && panel.getAttribute('aria-hidden') !== 'true');
      const previousStyle = previous ? getComputedStyle(previous) : null;
      const previousOpacity = Number.parseFloat(previousStyle?.opacity || '1');
      const previousTransform = previousStyle?.transform || 'none';
      const startHeight = experienceHost?.getBoundingClientRect().height || 0;
      finishPanelTransition();
      experienceButtons.forEach(b => {const active=b===selected;b.setAttribute('aria-selected',String(active));b.tabIndex=active?0:-1;});
      experiencePanels.forEach(panel => {
        const isActive = panel === active;
        panel.hidden = !isActive; panel.inert = !isActive;
        panel.setAttribute('aria-hidden', String(!isActive));
        panel.classList.remove('activated');
      });
      if (focus || (previous && previous !== active && previous.contains(document.activeElement))) selected.focus({preventScroll:true});
      if (!active || !previous || active === previous || !mayAnimate() || !experienceHost?.animate) return;
      const endHeight = active.getBoundingClientRect().height;
      previous.hidden = false;
      previous.style.position = 'absolute'; previous.style.inset = '0'; previous.style.width = '100%';
      previous.style.pointerEvents = 'none';
      experienceHost.style.overflow = 'hidden';
      const transition = {active, targetHeight:endHeight, animations:[]};
      panelTransition = transition;
      const options = {duration:340, easing:'cubic-bezier(.23,1,.32,1)', fill:'both'};
      const resize = experienceHost.animate([{height:startHeight+'px'},{height:endHeight+'px'}], options);
      transition.animations.push(resize,
        previous.animate([{opacity:previousOpacity,transform:previousTransform},{opacity:0,transform:'translateY(-3px)'}], {duration:150, easing:'ease-out', fill:'both'}),
        active.animate([{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'translateY(0)'}], options));
      resize.onfinish = () => {if (panelTransition === transition) finishPanelTransition();};
    }
    function tabKeys(e, buttons, action) {
      let i=buttons.indexOf(e.target.closest('button'));
      if(i<0)return;
      if(['ArrowRight','ArrowDown'].includes(e.key))i=(i+1)%buttons.length;
      else if(['ArrowLeft','ArrowUp'].includes(e.key))i=(i-1+buttons.length)%buttons.length;
      else if(e.key==='Home')i=0;
      else if(e.key==='End')i=buttons.length-1;
      else return;
      e.preventDefault();action(buttons[i]);
    }
    experienceButtons.forEach(b=>on(b,'click',()=>selectExperience(b.dataset.experience)));
    on(qs('.experience-tabs'),'keydown',e=>tabKeys(e,experienceButtons,b=>selectExperience(b.dataset.experience,true)));
    qsa('[data-select-experience]').forEach(a=>on(a,'click',()=>selectExperience(a.dataset.selectExperience)));
    const orientation=()=>qs('.experience-tabs')?.setAttribute('aria-orientation',innerWidth<=960?'horizontal':'vertical');
    orientation();on(window,'resize',orientation,{passive:true});

    // Proposed AI applications: one focused process, with an ordinary HTML fallback.
    const aiProcessButtons = qsa('[data-ai-process]');
    const aiProcessPanels = qsa('.ai-process-panel');
    const aiProcessHost = qs('.ai-process-panels');
    let aiProcessTransition = null;
    function finishAiProcessTransition() {
      if (!aiProcessTransition) return;
      const current = aiProcessTransition;
      aiProcessTransition = null;
      current.animations.forEach(animation => animation.cancel());
      aiProcessPanels.forEach(panel => {
        panel.hidden = panel !== current.active;
        ['position','inset','width','pointer-events'].forEach(property => panel.style.removeProperty(property));
      });
      aiProcessHost?.style.removeProperty('overflow');
    }
    function selectAiProcess(slug, focus = false) {
      const selected = aiProcessButtons.find(button => button.dataset.aiProcess === slug);
      const active = aiProcessPanels.find(panel => panel.id === 'ai-panel-' + slug);
      if (!selected || !active) return;
      const previous = aiProcessPanels.find(panel => !panel.hidden && panel.getAttribute('aria-hidden') !== 'true');
      const previousStyle = previous ? getComputedStyle(previous) : null;
      const opacity = Number.parseFloat(previousStyle?.opacity || '1');
      const transform = previousStyle?.transform || 'none';
      const incomingStyle = !active.hidden ? getComputedStyle(active) : null;
      const incomingOpacity = incomingStyle ? Number.parseFloat(incomingStyle.opacity || '1') : 0;
      const incomingTransform = incomingStyle?.transform || 'translateY(8px)';
      // Sample the current visual height before cancelling an interrupted transition.
      const startHeight = aiProcessHost?.getBoundingClientRect().height || 0;
      finishAiProcessTransition();
      aiProcessButtons.forEach(button => {const isActive=button===selected;button.setAttribute('aria-selected',String(isActive));button.tabIndex=isActive?0:-1;});
      aiProcessPanels.forEach(panel => {const isActive=panel===active;panel.hidden=!isActive;panel.inert=!isActive;panel.setAttribute('aria-hidden',String(!isActive));});
      if (focus || (previous && previous !== active && previous.contains(document.activeElement))) selected.focus({preventScroll:true});
      if (innerWidth <= 760 && (focus || previous !== active)) selected.scrollIntoView?.({block:'nearest',inline:'nearest',behavior:mayAnimate()?'smooth':'auto'});
      if (!previous || previous === active || !mayAnimate() || !aiProcessHost?.animate) return;
      const endHeight = aiProcessHost.getBoundingClientRect().height;
      previous.hidden = false;
      previous.style.position = 'absolute';previous.style.inset = '0';previous.style.width = '100%';previous.style.pointerEvents = 'none';
      aiProcessHost.style.overflow = 'hidden';
      const transition = {active,targetHeight:active.getBoundingClientRect().height,animations:[]};
      aiProcessTransition = transition;
      const options = {duration:340,easing:'cubic-bezier(.23,1,.32,1)',fill:'both'};
      const resize = aiProcessHost.animate([{height:startHeight+'px'},{height:endHeight+'px'}],options);
      transition.animations.push(resize,
        previous.animate([{opacity,transform},{opacity:0,transform:'translateY(-3px)'}],{duration:150,easing:'ease-out',fill:'both'}),
        active.animate([{opacity:incomingOpacity,transform:incomingTransform},{opacity:1,transform:'translateY(0)'}],options));
      resize.onfinish = () => {if(aiProcessTransition===transition)finishAiProcessTransition();};
    }
    aiProcessButtons.forEach(button=>on(button,'click',()=>selectAiProcess(button.dataset.aiProcess)));
    on(qs('.ai-process-tabs'),'keydown',event=>tabKeys(event,aiProcessButtons,button=>selectAiProcess(button.dataset.aiProcess,true)));
    const aiOrientation=()=>qs('.ai-process-tabs')?.setAttribute('aria-orientation',innerWidth<=760?'horizontal':'vertical');
    aiOrientation();on(window,'resize',aiOrientation,{passive:true});
    if(aiProcessButtons.length)selectAiProcess(aiProcessButtons.find(button=>button.getAttribute('aria-selected')==='true')?.dataset.aiProcess || aiProcessButtons[0].dataset.aiProcess);

    // Scrolling is entirely native. We only observe position for navigation and subtle reveals.
    const observedSections=qsa('main > section[id]');
    const navigationLinks=qsa('.nav a');
    function updateScroll() {
      frameRequest=0;
      const scroll=window.scrollY || 0;
      top?.classList.toggle('scrolled',scroll>26);
      const progress=qs('.scroll-progress');
      if(progress){const range=root.scrollHeight-innerHeight;progress.style.transform=`scaleX(${range>0?Math.max(0,Math.min(1,scroll/range)):0})`;}
      let active='';
      for(const section of observedSections) if(section.getBoundingClientRect().top<=170)active=section.id;
      navigationLinks.forEach(a=>{const yes=!!active && (a.dataset.bundleSection ? '#'+a.dataset.bundleSection : a.hash)==='#'+active;a.classList.toggle('active',yes);if(yes)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current');});
    }
    function requestScroll(){if(!frameRequest)frameRequest=requestAnimationFrame(updateScroll);}
    on(window,'scroll',requestScroll,{passive:true});on(window,'resize',requestScroll,{passive:true});updateScroll();
    if('IntersectionObserver' in window && !reducedMotion){
      const reveal=new IntersectionObserver(entries=>entries.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');reveal.unobserve(e.target);}}),{threshold:.07,rootMargin:'0px 0px -25px 0px'});
      qsa('.reveal').forEach(el=>reveal.observe(el));cleanups.push(()=>reveal.disconnect());
    } else qsa('.reveal').forEach(el=>el.classList.add('in'));

    // Model lifecycle: at most one visible spatial scene is animated at a time.
    const hero=qs('#hero-frame'), heroSection=qs('.hero'), motionButton=qs('#motion-toggle');
    const dialog=qs('#experience-dialog');
    let heroInView=true, heroStarted=false, heroReady=false, heroLaunchAllowed=false;
    function sendFrame(frame,payload){
      if(!frame?.contentWindow || !frame.getAttribute('src'))return;
      let target=location.origin;
      if(location.protocol==='file:' || frame.src.startsWith('blob:') || target==='null')target='*';
      frame.contentWindow.postMessage(payload,target);
    }
    function heroVisible(){return heroInView && !document.hidden && !reducedMotion && !userPaused && !dialog?.open && innerWidth>760;}
    function updateHero() {
      syncMotionState();
      if(!hero)return;
      if(heroLaunchAllowed && heroVisible() && !heroStarted){
        heroStarted=true;
        hero.src=getFile(hero.dataset.src);
      }
      sendFrame(hero,{type:'essmor:visibility',visible:heroVisible()});
      if(motionButton){
        motionButton.disabled=reducedMotion;
        motionButton.title=reducedMotion?(config.lang==='es'?'Movimiento reducido según la preferencia del sistema':'Reduced motion follows your system preference'):'';
        motionButton.setAttribute('aria-pressed',String(userPaused || reducedMotion));
        motionButton.setAttribute('aria-label',userPaused || reducedMotion?config.messages.play:config.messages.pause);
        const svg=motionButton.querySelector('svg');
        if(svg)svg.innerHTML=userPaused || reducedMotion?'<path d="m9 5 11 7-11 7V5Z"/>':'<path d="M9 5v14M15 5v14"/>';
      }
    }
    on(motionButton,'click',()=>{userPaused=!userPaused;window.ESSMOR_MOTION_PAUSED=userPaused;updateHero();});
    on(reduced,'change',e=>{reducedMotion=e.matches;updateHero();});
    on(hero,'load',()=>updateHero());
    if(heroSection && 'IntersectionObserver' in window){const observer=new IntersectionObserver(entries=>{heroInView=entries[0].isIntersecting;updateHero();},{threshold:0});observer.observe(heroSection);cleanups.push(()=>observer.disconnect());}
    const startHero=()=>{heroLaunchAllowed=true;updateHero();};
    if('requestIdleCallback' in window){const idle=requestIdleCallback(startHero,{timeout:1700});cleanups.push(()=>cancelIdleCallback(idle));}
    else {const timer=setTimeout(startHero,350);cleanups.push(()=>clearTimeout(timer));}
    on(window,'resize',updateHero,{passive:true});

    // The suite retains loaded frames and their imported data when changing perspective.
    const demoFrames=qsa('.demo-frame');
    const demoTabs=qsa('[data-demo-switch]');
    const loaded=new Set();
    let activeDemo='', lastOpener=null, slowTimer=0;
    cleanups.push(()=>clearTimeout(slowTimer));
    function demoTrouble(kind){
      const text=qs('.demo-loading-text'),open=qs('.demo-loading-open');
      loading?.classList.remove('ready');loading?.classList.add(kind);
      if(text&&text.dataset[kind])text.textContent=text.dataset[kind];
      if(open)open.hidden=false;
    }
    on(window,'message',e=>{
      const frame=demoFrames.find(f=>f.contentWindow===e.source);
      if(frame&&frame.dataset.frame===activeDemo&&['essmor:error','essmor:context-lost'].includes(e.data?.type))demoTrouble('failed');
    });
    const loading=qs('.demo-loading');
    function syncDemoVisibility(){
      demoFrames.forEach(f=>sendFrame(f,{type:'essmor:visibility',visible:dialog?.open && !document.hidden && f.dataset.frame===activeDemo}));
      updateHero();
    }
    function selectDemo(slug,focus=false){
      const data=config.demos[slug];
      if(!data)return;
      activeDemo=slug;
      const url=getFile(data.url+(config.lang==='en'?'?lang=en':''));
      const link=qs('#demo-external');if(link)link.href=url;
      const title=qs('#dialog-title');if(title)title.textContent=data.title;
      const active=demoFrames.find(f=>f.dataset.frame===slug);
      loading?.classList.toggle('ready',loaded.has(slug));
      // Respaldo: la imagen del caso acompaña la carga y, si tarda o falla, se ofrece abrirla aparte.
      const img=qs('.demo-loading-img'),text=qs('.demo-loading-text'),open=qs('.demo-loading-open');
      if(img&&data.img)img.src=getFile(data.img);
      if(text){text.dataset.idle||=text.textContent;text.textContent=text.dataset.idle;}
      if(open){open.hidden=true;open.href=url;}
      loading?.classList.remove('slow','failed');
      clearTimeout(slowTimer);
      if(!loaded.has(slug))slowTimer=setTimeout(()=>{if(activeDemo===slug&&!loaded.has(slug))demoTrouble('slow');},9000);
      demoTabs.forEach(b=>{const yes=b.dataset.demoSwitch===slug;b.setAttribute('aria-selected',String(yes));b.tabIndex=yes?0:-1;if(yes&&focus)b.focus();});
      demoFrames.forEach(f=>{f.hidden=f!==active;});
      if(active && !active.getAttribute('src'))active.src=url;
      syncDemoVisibility();
    }
    demoFrames.forEach(f=>on(f,'load',()=>{
      if(!f.getAttribute('src'))return;
      loaded.add(f.dataset.frame);
      if(activeDemo===f.dataset.frame)loading?.classList.add('ready');
      sendFrame(f,{type:'essmor:theme',theme:root.dataset.theme==='dark'?'dark':'light'});
      syncDemoVisibility();
    }));
    // The launch control grows into the experience window and, on close, the window folds back into it,
    // so the next scene is introduced by the object the visitor touched (clip-path only; no layout work).
    const MORPH_EASE='cubic-bezier(.77,0,.175,1)';
    let morphAnim=null;
    const canMorph=el=>Boolean(el && el.isConnected && typeof dialog?.animate==='function' && mayAnimate() && el.getBoundingClientRect().width>0);
    const insetOf=el=>{const a=el.getBoundingClientRect(),d=dialog.getBoundingClientRect();return `inset(${Math.max(0,a.top-d.top)}px ${Math.max(0,d.right-a.right)}px ${Math.max(0,d.bottom-a.bottom)}px ${Math.max(0,a.left-d.left)}px round ${Math.min(a.height/2,32)}px)`;};
    const fadeKids=(from,to,o)=>[...dialog.children].forEach(k=>k.animate?.([{opacity:from},{opacity:to}],o));
    function morphFrom(opener){
      if(!canMorph(opener))return;
      morphAnim?.cancel();dialog.classList.add('morph');
      morphAnim=dialog.animate([{clipPath:insetOf(opener)},{clipPath:'inset(0px 0px 0px 0px round 16px)'}],{duration:480,easing:MORPH_EASE});
      fadeKids(0,1,{duration:220,delay:260,easing:'ease-out',fill:'backwards'});
      morphAnim.onfinish=()=>dialog.classList.remove('morph');
    }
    function closeDemo(){
      if(!dialog?.open)return;
      if(!canMorph(lastOpener)){dialog.close();return;}
      morphAnim?.cancel();dialog.classList.add('morph');
      fadeKids(1,0,{duration:120,easing:'ease-out',fill:'forwards'});
      const anim=morphAnim=dialog.animate([{clipPath:'inset(0px 0px 0px 0px round 16px)'},{clipPath:insetOf(lastOpener)}],{duration:360,easing:MORPH_EASE,fill:'forwards'});
      const done=()=>{if(morphAnim!==anim)return;dialog.close();anim.cancel();[...dialog.children].forEach(k=>k.getAnimations?.().forEach(a=>a.cancel()));dialog.classList.remove('morph');};
      anim.onfinish=done;
    }
    function openDemo(slug,opener){
      if(!config.demos[slug])return;
      if(!dialog?.showModal){location.href=getFile(config.demos[slug].url);return;}
      if(!dialog.open){lastOpener=opener || document.activeElement;dialog.showModal();document.body.classList.add('dialog-open');morphFrom(opener);}
      selectDemo(slug);
      qs('[data-close-demo]')?.focus({preventScroll:true});
    }
    on(document,'click',e=>{
      const a=e.target.closest('a.js-demo');
      if(!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)return;
      e.preventDefault();openDemo(a.dataset.demo,a);
    });
    demoTabs.forEach(b=>on(b,'click',()=>selectDemo(b.dataset.demoSwitch)));
    on(qs('.dialog-tabs'),'keydown',e=>tabKeys(e,demoTabs,b=>selectDemo(b.dataset.demoSwitch,true)));
    on(qs('[data-close-demo]'),'click',()=>closeDemo());
    on(dialog,'cancel',e=>{if(canMorph(lastOpener)){e.preventDefault();closeDemo();}});
    on(dialog,'click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom)closeDemo();}});
    on(dialog,'close',()=>{document.body.classList.remove('dialog-open');syncDemoVisibility();lastOpener?.focus?.({preventScroll:true});});
    on(document,'visibilitychange',()=>{syncDemoVisibility();});
    on(window,'message',e=>{
      const isHero=hero?.contentWindow===e.source;
      const fromDemo=demoFrames.some(f=>f.contentWindow===e.source);
      if(!isHero && !fromDemo)return;
      if(e.origin!=='null' && e.origin!==location.origin)return;
      if(e.data?.type==='essmor:ready' && isHero){heroReady=true;hero.closest('.hero-scene')?.classList.add('scene-ready');updateHero();}
      if(['essmor:error','essmor:context-lost'].includes(e.data?.type) && isHero){heroReady=false;hero.closest('.hero-scene')?.classList.remove('scene-ready');}
      if(e.data?.type==='essmor:open' && fromDemo && config.demos[e.data.demo])selectDemo(e.data.demo);
      if(e.data?.type==='essmor:close' && fromDemo)closeDemo();
    });

    // Enquiry form: validates inline, posts to the form relay that forwards to Gino's inbox,
    // and falls back to a prefilled email if the relay cannot be reached.
    const contactForm=qs('[data-contact-form]');
    if(contactForm && config.contact){
      const C=config.contact, L=C.labels, phoneField=qs('.phone-field',contactForm), status=qs('.form-status',contactForm), submit=qs('button[type=submit]',contactForm), submitLabel=qs('[data-submit-label]',contactForm);
      const field=name=>contactForm.querySelector(`[name="${name}"]`)||{value:'',setAttribute(){},removeAttribute(){},getAttribute(){},closest(){return null}};
      const replyValue=()=>(qs('input[name=reply]:checked',contactForm)||{}).value||'email';
      const syncPhone=()=>{const need=replyValue()!=='email';if(phoneField)phoneField.hidden=!need;field('phone').required=need;};
      qsa('input[name=reply]',contactForm).forEach(r=>on(r,'change',syncPhone));syncPhone();
      const rules={name:v=>v.trim().length>=2,email:v=>/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()),topic:v=>!!v,message:v=>v.trim().length>=10,phone:v=>replyValue()==='email'||v.replace(/[^\d]/g,'').length>=8};
      const check=name=>{const el=field(name),ok=rules[name](el.value),err=el.closest('.field')?.querySelector('.field-error');el.setAttribute('aria-invalid',String(!ok));if(err)err.hidden=ok;return ok;};
      Object.keys(rules).forEach(name=>on(field(name),'blur',()=>{if(field(name).value)check(name);}));
      Object.keys(rules).forEach(name=>on(field(name),'input',()=>{if(field(name).getAttribute('aria-invalid')==='true')check(name);}));
      const data=()=>{const reply=replyValue();return {name:field('name').value.trim(),company:field('company').value.trim(),email:field('email').value.trim(),topic:field('topic').value,message:field('message').value.trim(),reply:L[reply+'_r'],phone:reply==='email'?'':field('phone').value.trim()};};
      const mailFallback=d=>{const body=[L.greet,'',d.message,'',`${L.name}: ${d.name}`,d.company?`${L.company}: ${d.company}`:'',`${L.email}: ${d.email}`,`${L.topic}: ${d.topic}`,`${L.reply}: ${d.reply}`,d.phone?`${L.phone}: ${d.phone}`:''].filter(x=>x!=='').join('\n');location.href=`mailto:${C.email}?subject=${encodeURIComponent(`${C.subject} · ${d.topic} · ${d.name}`)}&body=${encodeURIComponent(body)}`;};
      on(contactForm,'submit',async e=>{
        e.preventDefault();
        if(field('_honey').value)return;
        const ok=Object.keys(rules).map(check).every(Boolean);
        if(!ok){status.textContent=L.fix;status.dataset.state='error';contactForm.querySelector('[aria-invalid=true]')?.focus();return;}
        const d=data(),label=submitLabel.textContent;
        submit.disabled=true;submitLabel.textContent=L.sending;status.textContent='';delete status.dataset.state;
        try{
          const payload={_subject:`${C.subject} · ${d.topic} · ${d.name}`,_template:'table',_captcha:'false',_replyto:d.email,[L.name]:d.name,[L.company]:d.company||'—',[L.email]:d.email,[L.topic]:d.topic,[L.reply]:d.reply,[L.phone]:d.phone||'—',message:d.message,page:location.href};
          const res=await fetch(C.endpoint,{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(payload)});
          const out=await res.json().catch(()=>({}));
          if(!res.ok||String(out.success)==='false')throw new Error(out.message||res.status);
          contactForm.reset();syncPhone();Object.keys(rules).forEach(n=>field(n).removeAttribute('aria-invalid'));
          status.textContent=L.sent;status.dataset.state='ok';contactForm.classList.add('is-sent');
        }catch(_){
          status.textContent=L.failed;status.dataset.state='error';setTimeout(()=>mailFallback(d),900);
        }finally{submit.disabled=false;submitLabel.textContent=label;}
      });
    }

    // Service cards preselect the matching topic in the enquiry form and move focus to the message.
    qsa('[data-topic]').forEach(link=>on(link,'click',()=>{
      const select=qs('[data-contact-form] select[name="topic"]');if(!select)return;
      const option=[...select.options].find(o=>o.textContent.trim()===link.dataset.topic);
      if(option){select.value=option.value||option.textContent;select.dispatchEvent(new Event('change'));}
      const message=qs('[data-contact-form] textarea[name="message"]');
      if(link.dataset.message&&message&&!message.value.trim())message.value=link.dataset.message;
      setTimeout(()=>qs('[data-contact-form] input[name="name"]')?.focus({preventScroll:true}),450);
    }));

    // Hero OEE: the year draws itself from January to October while the figure follows the line head;
    // afterwards every month can be explored with pointer, touch or arrow keys. The final state is in the
    // markup, so reduced motion, a paused page and no-JS all read the real October value.
    const oee=qs('.oee-live');
    if(oee){
      const d=JSON.parse(oee.dataset.oee), last=d.v.length-1, loc=config.lang==='es'?'es-CL':'en-US';
      const fig=qs('.oee-figure',oee), svg=qs('.oee-figure svg',oee), line=qs('.oee-line',oee), area=qs('.oee-area',oee), head=qs('.oee-head',oee);
      const num=qs('.oee-num',oee), cap=qs('.oee-cap',oee), cursor=qs('.oee-cursor',oee), dots=qsa('.oee-dots circle',oee), months=qsa('.oee-month',oee);
      const fmt=v=>v.toLocaleString(loc,{minimumFractionDigits:1,maximumFractionDigits:1}), restCap=cap.textContent;
      const W=d.w;
      let active=-1, intro=null, frame=0;
      const at=x=>{const span=d.x[last]-d.x[0], f=Math.min(last,Math.max(0,(x-d.x[0])/span*last)), i=Math.min(last-1,Math.floor(f)), k=f-i;return {y:d.y[i]+(d.y[i+1]-d.y[i])*k, v:d.v[i]+(d.v[i+1]-d.v[i])*k};};
      const show=i=>{
        if(i===active)return;active=i;
        dots.forEach((c,j)=>c.classList.toggle('on',j===i));months.forEach((m,j)=>m.classList.toggle('on',j===i));
        if(i<0){oee.classList.remove('is-scrub');num.textContent=fmt(d.v[last]);cap.textContent=restCap;return;}
        const diff=d.v[i]-d.t[i];
        oee.classList.add('is-scrub');cursor.style.transform=`translateX(${d.x[i]}px)`;
        num.textContent=fmt(d.v[i]);cap.textContent=`${d.m[i]} · ${diff>=0?'+':'−'}${fmt(Math.abs(diff))} pp ${d.vs}`;
      };
      const finishIntro=()=>{if(!intro)return;cancelAnimationFrame(frame);intro.forEach(a=>a.finish());};
      const indexAt=e=>{const r=svg.getBoundingClientRect();const x=(e.clientX-r.left)/r.width*W;let best=0;d.x.forEach((v,i)=>{if(Math.abs(v-x)<Math.abs(d.x[best]-x))best=i});return best;};
      on(fig,'pointermove',e=>{finishIntro();show(indexAt(e));});
      on(fig,'pointerdown',e=>{finishIntro();show(indexAt(e));});
      on(fig,'pointerleave',e=>{if(e.pointerType==='mouse'&&document.activeElement!==fig)show(-1);});
      on(fig,'focus',()=>{finishIntro();show(active<0?last:active);});
      on(fig,'blur',()=>show(-1));
      on(fig,'keydown',e=>{const k={ArrowLeft:-1,ArrowDown:-1,ArrowRight:1,ArrowUp:1}[e.key];
        if(k){e.preventDefault();show(Math.min(last,Math.max(0,(active<0?last:active)+k)));}
        else if(e.key==='Home'||e.key==='End'){e.preventDefault();show(e.key==='Home'?0:last);}
        else if(e.key==='Escape'){show(-1);fig.blur();}});
      on(document,'pointerdown',e=>{if(!fig.contains(e.target)&&active>=0&&document.activeElement!==fig)show(-1);});
      const play=(delay=0)=>{
        root.classList.remove('oee-intro');
        if(reducedMotion||!mayAnimate()||typeof line.animate!=="function"||typeof line.getTotalLength!=="function"){oee.classList.add('landed');return;}
        finishIntro();show(-1);
        const len=line.getTotalLength(), dur=2100, easing='cubic-bezier(.77,0,.175,1)', timing={duration:dur,delay,easing,fill:'backwards'};
        oee.classList.remove('landed');oee.classList.add('drawing');dots.forEach(c=>c.classList.remove('passed'));
        line.style.strokeDasharray=`${len} ${len}`;
        intro=[line.animate([{strokeDashoffset:len},{strokeDashoffset:0}],timing),
               area.animate([{clipPath:'inset(0 100% 0 0)'},{clipPath:'inset(0 0% 0 0)'}],timing),
               head.animate([{opacity:0},{opacity:1}],{duration:240,delay,easing:'ease-out',fill:'backwards'})];
        const tick=()=>{
          const p=intro[0].effect.getComputedTiming().progress;
          if(p!==null){const x=d.x[0]+(d.x[last]-d.x[0])*p, h=at(x);head.setAttribute('transform',`translate(${x.toFixed(2)} ${h.y.toFixed(2)})`);num.textContent=fmt(h.v);dots.forEach((c,i)=>{if(d.x[i]<=x+.5)c.classList.add('passed')});}
          frame=requestAnimationFrame(tick);
        };
        num.textContent=fmt(d.v[0]);frame=requestAnimationFrame(tick);
        const run=intro;
        intro[0].finished.then(()=>{
          if(intro!==run)return;
          cancelAnimationFrame(frame);intro=null;line.style.strokeDasharray='';
          head.setAttribute('transform',`translate(${d.x[last]} ${d.y[last]})`);if(active<0)num.textContent=fmt(d.v[last]);
          oee.classList.remove('drawing');oee.classList.add('landed');
        }).catch(()=>{});
      };
      on(qs('.oee-replay',oee),'click',()=>play(0));
      play(1100); // after the hero title, lead and plant have landed
      cleanups.push(()=>{cancelAnimationFrame(frame);intro?.forEach(a=>a.cancel());});
    }

    // ===== Immersive layer: tour, ask, simulators, light, tilt, live preview and ambient sound. =====
    const fineHover=matchMedia('(hover: hover) and (pointer: fine)');
    const liteDevice=Boolean(navigator.connection?.saveData) || (innerWidth<=760 && (navigator.deviceMemory||4)<4);

    // Scroll-driven tour: the step in the middle of the viewport chooses the area the 3D camera visits;
    // hovering or focusing a step previews it, and the chips over the plant jump to their step.
    const tour=qs('.tour');
    let tourFrame=null;
    if(tour){
      const steps=qsa('.tour-step',tour), chips=qsa('.tour-chip',tour), frame=tourFrame=qs('.tour-3d',tour), stage=qs('.tour-frame',tour), bar=qs('.tour-progress i',tour);
      let current=-1, inView=false, loaded=false;
      const areaOf=i=>steps[i]?.dataset.area||'all';
      const focus=area=>{sendFrame(frame,{type:'essmor:focus',area});chips.forEach(c=>c.classList.toggle('on',c.dataset.go===area));};
      const activate=i=>{
        if(i===current||i<0)return;current=i;
        steps.forEach((s,j)=>s.classList.toggle('active',j===i));
        bar?.style.setProperty('transform',`scaleX(${(i+1)/steps.length})`);
        focus(areaOf(i));
      };
      const visibility=()=>sendFrame(frame,{type:'essmor:visibility',visible:inView&&!document.hidden&&!dialog?.open});
      const load=()=>{
        if(loaded||liteDevice||!frame)return;loaded=true;
        frame.src=getFile(frame.dataset.src);
        on(frame,'load',()=>{visibility();if(current>=0)focus(areaOf(current));});
      };
      if('IntersectionObserver' in window){
        const near=new IntersectionObserver(e=>{if(e[0].isIntersecting){load();near.disconnect();}},{rootMargin:'900px 0px'});near.observe(tour);
        const seen=new IntersectionObserver(e=>{inView=e[0].isIntersecting;visibility();},{threshold:0});seen.observe(tour);
        const io=new IntersectionObserver(entries=>entries.forEach(e=>{if(e.isIntersecting)activate(steps.indexOf(e.target));}),{rootMargin:'-45% 0px -45% 0px',threshold:0});
        steps.forEach(st=>io.observe(st));
        cleanups.push(()=>{near.disconnect();seen.disconnect();io.disconnect();});
      }else{load();activate(0);}
      steps.forEach((st,i)=>{on(st,'pointerenter',()=>{if(fineHover.matches)focus(areaOf(i));});on(st,'pointerleave',()=>{if(fineHover.matches&&current>=0)focus(areaOf(current));});on(st,'focusin',()=>activate(i));});
      chips.forEach(c=>on(c,'click',()=>{const i=steps.findIndex(st=>st.dataset.area===c.dataset.go);if(i<0)return;steps[i].scrollIntoView({behavior:reducedMotion?'auto':'smooth',block:'center'});activate(i);}));
      on(frame,'load',()=>{if(frame.getAttribute('src'))stage?.classList.add('ready');});
      on(document,'visibilitychange',visibility);

      // Ask the plant: prepared answers from the case data, matched by keywords; the camera flies to the answer.
      const askForm=qs('[data-ask]',tour), askData=JSON.parse(qs('.ask-data',tour)?.textContent||'{"answers":[]}');
      const answerBox=qs('.ask-answer',tour), input=qs('#ask-q',tour);
      const norm=v=>v.normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
      const ask=q=>{
        const text=norm(q);let best=null,score=0;
        for(const a of askData.answers){const sc=a.k.reduce((n,k)=>n+(text.includes(norm(k))?1:0),0);if(sc>score){score=sc;best=a;}}
        const strong=qs('.ask-value strong',answerBox), unit=qs('.ask-value span',answerBox), para=qs('.ask-text',answerBox);
        answerBox.hidden=false;answerBox.classList.remove('show');void answerBox.offsetWidth;
        if(best){strong.textContent=best.value;unit.textContent=best.unit;para.textContent=best.text;focus(best.area);}
        else{strong.textContent='';unit.textContent='';para.textContent=askData.fallback;}
        answerBox.classList.add('show');
      };
      on(askForm,'submit',e=>{e.preventDefault();if(input.value.trim())ask(input.value);});
      qsa('.ask-chip',tour).forEach(c=>on(c,'click',()=>{input.value=c.textContent;ask(c.textContent);}));
    }

    // Simulators: OEE value and investment appraisal; the investment uses the Finance demo's own engine.
    const sim=qs('.sim');
    if(sim){
      const loc=config.lang==='es'?'es-CL':'en-US', base=JSON.parse(sim.dataset.sim);
      const f=(v,d=1)=>Number(v).toLocaleString(loc,{minimumFractionDigits:d,maximumFractionDigits:d});
      const val=id=>Number(qs('#'+id,sim)?.value||0);
      const out=(scope,k,v)=>{const el=qs(`[data-o="${k}"]`,scope);if(el&&el.textContent!==v)el.textContent=v;};
      const tween=new Map();
      const roll=(scope,k,to,fmt)=>{ // numbers glide to their new value instead of jumping
        const el=qs(`[data-o="${k}"]`,scope);if(!el)return;
        const from=tween.get(el)?.v??to;cancelAnimationFrame(tween.get(el)?.raf);
        if(reducedMotion||!mayAnimate()){el.textContent=fmt(to);tween.set(el,{v:to});return;}
        const t0=performance.now(),dur=420;
        const step=now=>{const k2=Math.min(1,(now-t0)/dur),e=1-Math.pow(1-k2,3),v=from+(to-from)*e;el.textContent=fmt(v);tween.set(el,{v,raf:k2<1?requestAnimationFrame(step):0});};
        tween.set(el,{v:from,raf:requestAnimationFrame(step)});
      };
      const labels=()=>qsa('input[type=range]',sim).forEach(r=>{const u=r.dataset.unit,v=Number(r.value);out(sim,r.id,u==='%'?f(v)+' %':u==='mm'?f(v,0)+' MM':u==='y'?f(v,0)+(config.lang==='es'?' años':' yrs'):u==='k'?f(v,0)+(config.lang==='es'?' mil':'k'):String(v));qs(`output[for="${r.id}"]`,sim).textContent=qs(`[data-o="${r.id}"]`,sim)?.textContent||'';r.style.setProperty('--fill',`${(v-r.min)/(r.max-r.min)*100}%`);});
      qsa('input[type=range]',sim).forEach(r=>{const o=qs(`output[for="${r.id}"]`,sim);if(o)o.dataset.o=r.id;});
      const oeeCard=qs('[data-sim-oee]',sim), invCard=qs('[data-sim-inv]',sim);
      const def=id=>Number(qs('#'+id,sim)?.defaultValue||0), baseOee=def('s-a')*def('s-p')*def('s-q')/10000; // defaults reproduce today's OEE
      const signed=(v,unit,d=1)=>Math.abs(v)<.5*Math.pow(10,-d)?f(0,d)+unit:(v>0?'+':'−')+f(Math.abs(v),d)+unit;
      const runOee=()=>{
        const a=val('s-a'),p=val('s-p'),q=val('s-q'),m=val('s-m');
        const oee=a*p*q/10000, d=oee-baseOee, prod=base.annualT*oee/baseOee, extra=prod-base.annualT;
        [['r-a',a],['r-p',p],['r-q',q]].forEach(([c,v])=>qs('.'+c,oeeCard)?.style.setProperty('stroke-dasharray',`${v} 100`));
        roll(oeeCard,'oee',base.oee+d,v=>f(v)+' %');
        roll(oeeCard,'doee',d,v=>signed(v,' p.p.'));
        roll(oeeCard,'prod',prod,v=>f(v,0)+' t');
        roll(oeeCard,'value',extra*m/1000,v=>signed(v,' MM CLP'));
        oeeCard.classList.toggle('up',d>.05);oeeCard.classList.toggle('down',d<-.05);
      };
      const svg=qs('.inv-chart svg',invCard);
      const runInv=()=>{
        if(!window.FinanceModel)return;
        let r;try{r=window.FinanceModel.project({capex:val('s-capex'),savings:val('s-sav'),years:val('s-yrs'),discountRate:val('s-rate')/100});}catch(e){return;}
        roll(invCard,'npv',r.npv,v=>(v<0?'−':'')+f(Math.abs(v))+' MM');
        out(invCard,'irr',Number.isFinite(r.irr)?(r.irr<0?'−':'')+f(Math.abs(r.irr*100))+' %':'—');
        out(invCard,'pay',Number.isFinite(r.payback)?f(r.payback)+(config.lang==='es'?' años':' yrs'):(config.lang==='es'?'No recupera':'No payback'));
        const good=r.npv>=0, v=qs('[data-o="verdict"]',invCard);
        v.textContent=good?(config.lang==='es'?'Crea valor: el VAN es positivo a la tasa elegida.':'Creates value: NPV is positive at the chosen rate.'):(config.lang==='es'?'No crea valor a esta tasa: revisa ahorro, inversión o plazo.':'Does not create value at this rate: revisit savings, investment or horizon.');
        invCard.classList.toggle('good',good);invCard.classList.toggle('bad',!good);
        const cum=r.rows.map(x=>x.cumulativeDiscounted), lo=Math.min(0,...cum), hi=Math.max(1,...cum), W=320,H=120,pad=8;
        const X=i=>i/(cum.length-1)*W, Y=v=>pad+(hi-v)/(hi-lo)*(H-2*pad), zero=Y(0);
        const line=cum.map((v,i)=>(i?'L':'M')+X(i).toFixed(1)+','+Y(v).toFixed(1)).join('');
        qs('.inv-line',svg).setAttribute('d',line);qs('.inv-area',svg).setAttribute('d',`${line}L${W},${zero.toFixed(1)}L0,${zero.toFixed(1)}Z`);
        const z=qs('.inv-zero',svg);z.setAttribute('y1',zero);z.setAttribute('y2',zero);
        const pay=qs('.inv-pay',svg),pb=r.discountedPayback;
        if(Number.isFinite(pb)){pay.style.opacity=1;pay.setAttribute('cx',X(Math.min(cum.length-1,pb)));pay.setAttribute('cy',zero);}else pay.style.opacity=0;
      };
      const run=()=>{labels();runOee();runInv();};
      qsa('input[type=range]',sim).forEach(r=>on(r,'input',run));
      run();if(!window.FinanceModel)on(window,'load',run);
    }

    // Predictive analytics: SARIMA forecast horizon with a pointer readout, and Weibull failure risk by machine.
    const predRoot=qs('[data-pred]');
    if(predRoot){
      const P=JSON.parse(predRoot.dataset.pred),g=P.geo,es=P.lang==='es';
      const fmt=(v,d=0)=>new Intl.NumberFormat(es?'es-CL':'en-US',{minimumFractionDigits:d,maximumFractionDigits:d}).format(v);
      const xOf=i=>g.L+(g.W-g.L-g.R)*i/(g.n-1),yOf=v=>g.T+(g.H-g.T-g.B)*(1-(v-g.lo)/(g.hi-g.lo));
      const out=(id,v)=>{const o=qs(`[data-out="${id}"]`,predRoot);if(o)o.textContent=v;const r=qs('#'+id,predRoot);if(r)r.style.setProperty('--fill',`${(r.value-r.min)/(r.max-r.min)*100}%`);};
      const sales=qs('[data-pred-sales]',predRoot),clip=qs('.pred-clip',sales),hIn=qs('#p-h',sales),svg=qs('.pred-chart svg',sales);
      const cursor=qs('.pred-cursor',sales),dot=qs('.pred-dot',sales),read=qs('.pred-read',sales);
      const horizon=()=>Math.max(1,Math.min(P.fc.length,Math.round(+hIn?.value)||P.fc.length));
      const valueAt=i=>i<=g.h0?P.hist[i]:P.fc[i-g.h0-1][0];
      function point(i){
        const v=valueAt(i),x=xOf(i).toFixed(1);
        cursor?.setAttribute('x1',x);cursor?.setAttribute('x2',x);dot?.setAttribute('cx',x);dot?.setAttribute('cy',yOf(v).toFixed(1));
        sales.classList.toggle('pred-future',i>g.h0);
        if(read)read.textContent=i<=g.h0?`${P.months[i]} · ${fmt(v)} t · ${es?'real':'actual'}`:`${P.months[i]} · ${fmt(v)} t · ${es?'banda 80 %':'80% band'} ${fmt(P.fc[i-g.h0-1][1])}–${fmt(P.fc[i-g.h0-1][2])} t`;
      }
      function upSales(){
        const h=horizon();clip?.setAttribute('width',(xOf(g.h0+h)+3).toFixed(1));
        const sum=P.fc.slice(0,h).reduce((a,f)=>a+f[0],0),prev=P.hist.slice(g.h0+1-12,g.h0+1-12+h).reduce((a,v)=>a+v,0);
        out('p-h',`${h} ${es?'meses':'months'}`);
        const sumEl=qs('[data-p="sum"]',sales),yoyEl=qs('[data-p="yoy"]',sales);
        if(sumEl)sumEl.textContent=`${fmt(sum)} t`;
        if(yoyEl){const d=(sum/prev-1)*100;yoyEl.textContent=`${d>=0?'+':'−'}${fmt(Math.abs(d),1)} %`;}
        point(g.h0+h);
      }
      on(hIn,'input',upSales);
      on(svg,'pointermove',e=>{const r=svg.getBoundingClientRect(),x=(e.clientX-r.left)/r.width*g.W,i=Math.round((x-g.L)/(g.W-g.L-g.R)*(g.n-1));point(Math.max(0,Math.min(g.h0+horizon(),i)));});
      on(svg,'pointerleave',()=>point(g.h0+horizon()));
      upSales();
      const maint=qs('[data-pred-maint]',predRoot),mIn=qs('#p-m',maint),rows=qsa('.risk-list li',maint);
      const risk=(m,h)=>1-Math.exp(Math.pow(m.since/m.eta,m.beta)-Math.pow((m.since+h)/m.eta,m.beta));
      function upMaint(){
        const h=Math.max(8,Math.round(+mIn?.value)||40);out('p-m',`${h} h · ${fmt(h/8,h%8?1:0)} ${es?(h===8?'turno':'turnos'):(h===8?'shift':'shifts')}`);
        const ranked=P.machines.map(m=>({m,p:risk(m,h)})).sort((a,b)=>b.p-a.p);
        ranked.forEach(({m,p},k)=>{const li=rows.find(r=>r.dataset.code===m.code);if(!li)return;li.style.order=k;li.classList.toggle('risk-high',p>=.4);li.classList.toggle('risk-mid',p>=.2&&p<.4);
          const bar=qs('.risk-bar i',li);if(bar)bar.style.transform=`scaleX(${Math.max(.02,p).toFixed(3)})`;const v=qs('.risk-val',li);if(v)v.textContent=`${fmt(p*100)} %`;});
        const top=ranked[0],advice=qs('[data-p="advice"]',maint),random=ranked.slice(0,3).find(r=>r.m.beta<1.15);
        maint.classList.toggle('bad',top.p>=.4);
        if(advice)advice.textContent=(top.m.beta>=1.15
          ?(es?`Programar preventiva en ${top.m.code}: ${fmt(top.p*100)}\u00a0% de riesgo en las próximas ${h}\u00a0h.`:`Schedule preventive work on ${top.m.code}: ${fmt(top.p*100)}% risk in the next ${h}\u00a0h.`)
          :(es?`${top.m.code} falla de forma aleatoria (β ≈ 1): conviene monitoreo por condición, no preventiva por tiempo.`:`${top.m.code} fails at random (β ≈ 1): condition monitoring fits better than time-based maintenance.`))
          +(random&&random!==top?(es?` ${random.m.code} falla al azar: monitoreo por condición.`:` ${random.m.code} fails at random: condition monitoring.`):'');
      }
      on(mIn,'input',upMaint);upMaint();
    }

    // Light that follows the pointer on dark surfaces. Cards with controls stay still so sliders never move under the hand.
    if(fineHover.matches && !reducedMotion){
      qsa('.glow, .panel-launch, .role-bar, .hero').forEach(el=>{
        let raf=0;
        on(el,'pointermove',e=>{if(raf)return;raf=requestAnimationFrame(()=>{raf=0;const r=el.getBoundingClientRect();el.style.setProperty('--mx',`${e.clientX-r.left}px`);el.style.setProperty('--my',`${e.clientY-r.top}px`);el.classList.add('lit');});});
        on(el,'pointerleave',()=>el.classList.remove('lit'));
      });
    }

    // Camera tilt for the 3D scenes: pointer position on desktop, device orientation on phones.
    const tiltTargets=()=>[hero,tourFrame].filter(fr=>fr?.getAttribute('src'));
    const sendTilt=(x,y)=>tiltTargets().forEach(fr=>sendFrame(fr,{type:'essmor:tilt',x,y}));
    if(!reducedMotion){
      [qs('.hero-scene'),qs('.tour-frame')].forEach(el=>{if(!el)return;
        on(el,'pointermove',e=>{if(e.pointerType!=='mouse')return;const r=el.getBoundingClientRect();sendTilt(((e.clientX-r.left)/r.width-.5)*2,((e.clientY-r.top)/r.height-.5)*2);});
        on(el,'pointerleave',()=>sendTilt(0,0));
      });
      let beta0=null,traf=0;
      const orient=e=>{if(e.gamma==null||traf)return;traf=requestAnimationFrame(()=>{traf=0;if(beta0==null)beta0=e.beta;sendTilt(Math.max(-1,Math.min(1,e.gamma/30)),Math.max(-1,Math.min(1,(e.beta-beta0)/30)));});};
      if(typeof DeviceOrientationEvent!=='undefined'){
        if(typeof DeviceOrientationEvent.requestPermission==='function')on(qs('.tour-frame'),'click',()=>DeviceOrientationEvent.requestPermission().then(s=>{if(s==='granted')on(window,'deviceorientation',orient);}).catch(()=>{}),{once:true});
        else if(matchMedia('(pointer: coarse)').matches)on(window,'deviceorientation',orient);
      }
    }

    // Live preview: on desktop, the plant case swaps its still for the running scene while hovered.
    const plantPreview=qs('#panel-planta-3d .plant-preview');
    if(plantPreview && fineHover.matches && !reducedMotion && !liteDevice){
      let live=null,timer=0;
      const show=v=>{if(live)sendFrame(live,{type:'essmor:visibility',visible:v&&!document.hidden});plantPreview.classList.toggle('live',v&&Boolean(live?.dataset.ready));};
      on(plantPreview,'pointerenter',()=>{timer=setTimeout(()=>{
        if(!live){live=document.createElement('iframe');live.className='preview-3d';live.title=config.lang==='es'?'Planta 3D en vivo':'Live 3D plant';live.setAttribute('tabindex','-1');live.setAttribute('aria-hidden','true');
          on(live,'load',()=>{live.dataset.ready='1';show(plantPreview.matches(':hover'));});live.src=getFile('/demos/planta-3d.html?hero=1'+(config.lang==='en'?'&lang=en':''));const still=plantPreview.querySelector(':scope > img');still?still.after(live):plantPreview.prepend(live);}
        else show(true);
      },260);});
      on(plantPreview,'pointerleave',()=>{clearTimeout(timer);show(false);});
    }

    // Ambient sound, off by default: room tone, a distant motor and the soft rhythm of a conveyor, all synthesised.
    const soundBtn=qs('.sound');
    if(soundBtn){
      const AC=window.AudioContext||window.webkitAudioContext;
      if(!AC)soundBtn.hidden=true;
      let ctx=null,master=null,ticker=0,on_=false;
      const build=()=>{
        ctx=new AC();master=ctx.createGain();master.gain.value=0;master.connect(ctx.destination);
        const len=ctx.sampleRate*2,buf=ctx.createBuffer(1,len,ctx.sampleRate),d=buf.getChannelData(0);let last=0;
        for(let i=0;i<len;i++){const w=Math.random()*2-1;last=(last+.02*w)/1.02;d[i]=last*3.2;} // brown noise
        const room=ctx.createBufferSource();room.buffer=buf;room.loop=true;const lp=ctx.createBiquadFilter();lp.type='lowpass';lp.frequency.value=380;const rg=ctx.createGain();rg.gain.value=.55;room.connect(lp).connect(rg).connect(master);room.start();
        const hum=ctx.createOscillator();hum.type='sawtooth';hum.frequency.value=58;const hf=ctx.createBiquadFilter();hf.type='lowpass';hf.frequency.value=180;const hg=ctx.createGain();hg.gain.value=.05;
        const lfo=ctx.createOscillator();lfo.frequency.value=.13;const lg=ctx.createGain();lg.gain.value=.025;lfo.connect(lg).connect(hg.gain);hum.connect(hf).connect(hg).connect(master);hum.start();lfo.start();
        const tick=()=>{if(!ctx||ctx.state!=='running')return;const s=ctx.createBufferSource();s.buffer=buf;const bp=ctx.createBiquadFilter();bp.type='bandpass';bp.frequency.value=900+Math.random()*500;bp.Q.value=4;const g=ctx.createGain();const t0=ctx.currentTime;g.gain.setValueAtTime(0,t0);g.gain.linearRampToValueAtTime(.18,t0+.01);g.gain.exponentialRampToValueAtTime(.001,t0+.16);s.connect(bp).connect(g).connect(master);s.start(t0,Math.random()*1.5,.2);};
        ticker=setInterval(tick,620);
      };
      const set=v=>{
        on_=v;soundBtn.setAttribute('aria-pressed',String(v));soundBtn.setAttribute('aria-label',v?soundBtn.dataset.on:soundBtn.dataset.off);soundBtn.classList.toggle('on',v);
        if(v&&!ctx)build();
        if(!ctx)return;
        const t0=ctx.currentTime;master.gain.cancelScheduledValues(t0);master.gain.setValueAtTime(master.gain.value,t0);
        if(v){ctx.resume();master.gain.linearRampToValueAtTime(.32,t0+1.6);}else{master.gain.linearRampToValueAtTime(0,t0+.5);setTimeout(()=>{if(!on_)ctx.suspend();},600);}
      };
      on(soundBtn,'click',()=>set(!on_));
      on(document,'visibilitychange',()=>{if(!ctx||!on_)return;document.hidden?ctx.suspend():ctx.resume();});
      cleanups.push(()=>{if(ticker)clearInterval(ticker);ctx?.close();});
    }

    // Career figures count up once when they first scroll into view; the final value is already in the
    // markup, so no-JS, reduced motion and crawlers read the real number.
    const stats=qsa('.proof-stat strong');
    if(stats.length && 'IntersectionObserver' in window && !reducedMotion){
      const loc=config.lang==='es'?'es-CL':'en-US';
      const countUp=el=>{
        const node=[...el.childNodes].find(n=>n.nodeType===3&&/\d/.test(n.nodeValue));if(!node)return;
        const raw=node.nodeValue, m=raw.match(/^([^\d]*)([\d.,]+)(.*)$/);if(!m)return;
        const num=m[2].replace(config.lang==='es'?/\.(?=\d{3}\b)/g:/,(?=\d{3}\b)/g,''), dec=(num.split(/[.,]/)[1]||'').length, target=parseFloat(num.replace(',','.'));if(!isFinite(target))return;
        const t0=performance.now(), dur=1100, fmt=v=>m[1]+v.toLocaleString(loc,{minimumFractionDigits:dec,maximumFractionDigits:dec})+m[3];
        const step=now=>{const k=Math.min(1,Math.max(0,(now-t0)/dur)),e=1-Math.pow(1-k,3);node.nodeValue=k<1?fmt(target*e):raw;if(k<1)requestAnimationFrame(step);};
        node.nodeValue=fmt(0);requestAnimationFrame(step);
      };
      const io=new IntersectionObserver(entries=>entries.forEach(e=>{if(e.isIntersecting){countUp(e.target);io.unobserve(e.target);}}),{threshold:.6});
      stats.forEach(el=>io.observe(el));cleanups.push(()=>io.disconnect());
    }

    // App case: a looping story (type the shift, save, packet to Supabase, report builds). It only runs while
    // the stage is on screen and motion is allowed; otherwise the markup's final state stays put.
    const appStage=qs('[data-appcase]');
    if(appStage && 'IntersectionObserver' in window && !reducedMotion && typeof setTimeout==='function'){
      const steps=qsa('[data-at]',appStage), typed=qsa('[data-type]',appStage), counts=qsa('[data-count]',appStage);
      const loc=config.lang==='es'?'es-CL':'en-US';
      let timer=null, running=false, inView=false;
      const wait=ms=>new Promise(r=>{timer=setTimeout(r,ms);});
      const mark=n=>steps.forEach(el=>el.classList.toggle('on',+el.dataset.at<=n));
      const finalState=()=>{typed.forEach(el=>{el.textContent=el.dataset.type;});mark(99);qsa('.typing',appStage).forEach(el=>el.classList.remove('typing'));};
      const count=el=>{const to=+el.dataset.count,dec=+(el.dataset.dec||0),t0=performance.now();const f=now=>{const k=Math.min(1,(now-t0)/900),e=1-Math.pow(1-k,3);el.textContent=(to*e).toLocaleString(loc,{minimumFractionDigits:dec,maximumFractionDigits:dec});if(k<1&&running)requestAnimationFrame(f);};requestAnimationFrame(f);};
      async function play(){
        if(running)return;running=true;appStage.classList.add('is-anim');
        while(running){
          typed.forEach(el=>{el.textContent='';});mark(0);counts.forEach(el=>{el.textContent='0';});
          await wait(700);
          for(const el of typed){if(!running)return;const field=el.closest('.ac-field');field.classList.add('on','typing');for(const ch of el.dataset.type){el.textContent+=ch;await wait(55);if(!running)return;}field.classList.remove('typing');await wait(240);}
          if(!running)return;const save=qs('.ac-save',appStage);mark(5);save.classList.add('press');await wait(160);save.classList.remove('press');
          await wait(200);mark(6);await wait(750);mark(7);await wait(500);mark(8);await wait(700);if(!running)return;counts.forEach(count);
          await wait(4200);
        }
      }
      const stop=()=>{running=false;clearTimeout(timer);finalState();};
      const sync=()=>{if(inView&&mayAnimate())play();else if(running)stop();};
      const io=new IntersectionObserver(e=>{inView=e[0].isIntersecting;sync();},{threshold:.35});io.observe(appStage);
      on(document,'visibilitychange',sync);
      if(motionButton)on(motionButton,'click',()=>setTimeout(sync,0));
      cleanups.push(()=>{io.disconnect();stop();});
    }

    // Role tracks and data-architecture stages: accessible tabs (click, arrows, Home/End). Without JS every
    // panel is visible in order.
    qsa('[data-roles],[data-arch]').forEach(root=>{
      const tabs=qsa('[role="tab"]',root), panels=qsa('[role="tabpanel"]',root);
      const select=(i,focus)=>{tabs.forEach((b,j)=>{const on=j===i;b.setAttribute('aria-selected',String(on));b.tabIndex=on?0:-1;panels[j]?.classList.toggle('on',on);});if(focus)tabs[i].focus();};
      tabs.forEach((b,i)=>{
        on(b,'click',()=>select(i,false));
        on(b,'keydown',e=>{const k=e.key,n=tabs.length;let j=-1;
          if(k==='ArrowDown'||k==='ArrowRight')j=(i+1)%n;else if(k==='ArrowUp'||k==='ArrowLeft')j=(i-1+n)%n;else if(k==='Home')j=0;else if(k==='End')j=n-1;
          if(j>=0){e.preventDefault();select(j,true);}});
      });
    });

    // The process map and implementation method stay folded behind a summary; opening it, or following a
    // link into it, reveals both sections.
    const applyToggle = qs('.apply-toggle'), applyDetail = qs('#aplicacion-detalle');
    if (applyToggle && applyDetail) {
      const setApply = open => {
        applyDetail.classList.toggle('open', open);
        applyToggle.setAttribute('aria-expanded', String(open));
        const label = applyToggle.querySelector('span'); if (label) label.textContent = open ? applyToggle.dataset.open : applyToggle.dataset.closed;
      };
      const inside = hash => {try {return !!hash && hash.length > 1 && !!applyDetail.querySelector(hash);} catch (_) {return false;}};
      on(applyToggle, 'click', () => {
        const open = applyToggle.getAttribute('aria-expanded') !== 'true';
        setApply(open);
        if (open) qs('#procesos')?.scrollIntoView({block: 'start'});
      });
      on(document, 'click', e => {const link = e.target.closest?.('a[href*="#"]'); if (link && inside(link.hash)) setApply(true);}, true);
      if (inside(location.hash)) setApply(true);
    }

    // Private "Desarrollo" section. The payload is AES-256-GCM ciphertext; the key is derived from the
    // password with PBKDF2 in the browser, and the decrypted markup only lives while the panel is open.
    const devLogin = qs('#desarrollo'), devPanel = qs('#dev-panel'), devForm = qs('[data-dev-form]');
    if (devLogin && devPanel && devForm && typeof devLogin.showModal === 'function') {
      const es = config.lang !== 'en', devError = qs('.dev-error', devLogin), devInput = qs('input[name="password"]', devForm);
      const devSubmit = qs('button[type="submit"]', devForm), devLabel = qs('[data-dev-label]', devForm), devContent = qs('[data-dev-content]', devPanel);
      const T = es ? {enter: 'Entrar', checking: 'Verificando…', wrong: 'Clave incorrecta.', wait: s => `Demasiados intentos. Espera ${s} s.`, empty: 'Escribe la clave.', fail: 'No se pudo abrir la sección. Revisa tu conexión.'}
                   : {enter: 'Enter', checking: 'Checking…', wrong: 'Incorrect password.', wait: s => `Too many attempts. Wait ${s} s.`, empty: 'Enter the password.', fail: 'The section could not be opened. Check your connection.'};
      let failures = 0, lockedUntil = 0, devKey = '';
      const fromB64 = b => Uint8Array.from(atob(b), c => c.charCodeAt(0));
      const showError = text => {devError.textContent = text; devError.hidden = !text;};
      const openLogin = () => {showError(''); devInput.value = ''; devLogin.showModal(); devInput.focus();};
      const lock = () => {devContent.innerHTML = ''; devKey = ''; if (devPanel.open) devPanel.close();};
      const decrypt = async password => {
        const payload = await fetch('/data/desarrollo.enc.json?t=' + Date.now(), {cache: 'no-store'}).then(r => {if (!r.ok) throw new Error('fetch'); return r.json();});
        const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
        const key = await crypto.subtle.deriveKey({name: 'PBKDF2', hash: 'SHA-256', salt: fromB64(payload.salt), iterations: payload.iterations}, material, {name: 'AES-GCM', length: 256}, false, ['decrypt']);
        return new TextDecoder().decode(await crypto.subtle.decrypt({name: 'AES-GCM', iv: fromB64(payload.iv)}, key, fromB64(payload.ct)));
      };
      // The entrance is private: essmor.com/#desarrollo opens the password dialog; no visible button.
      const fromHash = () => {if (location.hash === '#desarrollo') {history.replaceState(null, '', location.pathname + location.search); openLogin();}};
      on(window, 'hashchange', fromHash); fromHash();
      qsa('[data-dev-close]').forEach(button => on(button, 'click', () => {const d = button.closest('dialog'); if (d === devPanel) lock(); else d?.close();}));
      on(devPanel, 'close', () => {devContent.innerHTML = ''; devKey = '';});
      on(devForm, 'submit', async e => {
        e.preventDefault();
        const wait = Math.ceil((lockedUntil - Date.now()) / 1000);
        if (wait > 0) return showError(T.wait(wait));
        const password = devInput.value;
        if (!password) return showError(T.empty);
        if (!window.crypto?.subtle) return showError(T.fail);
        devSubmit.disabled = true; devLabel.textContent = T.checking; showError('');
        try {
          const html = await decrypt(password);
          failures = 0; devKey = password; devInput.value = ''; devLogin.close();
          devContent.innerHTML = html; devPanel.showModal(); devPanel.scrollTop = 0;
        } catch (err) {
          if (err?.message === 'fetch' || err instanceof TypeError) {showError(T.fail);}
          else {failures += 1; if (failures >= 5) {lockedUntil = Date.now() + 30000; failures = 0;} showError(T.wrong); devInput.select();}
        } finally {devSubmit.disabled = false; devLabel.textContent = T.enter;}
      });
    }

    // Helpful, reversible actions with an explicit success state.
    let toastTimer;
    function toast(message){const el=qs('.toast');if(!el)return;el.textContent=message;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),2600);}
    qsa('[data-copy]').forEach(button=>on(button,'click',async()=>{
      let ok=false;
      try{if(navigator.clipboard && window.isSecureContext){await navigator.clipboard.writeText(button.dataset.copy);ok=true;}}catch(_){}
      if(!ok){const field=document.createElement('textarea');field.value=button.dataset.copy;field.setAttribute('readonly','');field.style.cssText='position:fixed;opacity:0;left:0;top:0;width:1px;height:1px';document.body.append(field);field.select();try{ok=document.execCommand('copy');}catch(_){}field.remove();button.focus({preventScroll:true});}
      toast(ok?config.messages.copied:config.messages.copyFailed);
    }));
    // Details retain their native fallback. During a transition the visual height is
    // independent of the target state, so quick reversals start at the current frame.
    const methodSteps = qsa('.method-steps details');
    const methodStates = new Map();
    const flowNodes = qsa('[data-flow-node]');
    const flowProgress = qs('.method-flow-progress');
    function finishMethodStep(details) {
      const state = methodStates.get(details);
      if (!state) return;
      if (state.animation) {state.animation.cancel();state.animation = null;}
      details.open = state.expanded;
      details.style.removeProperty('overflow');
      details.style.removeProperty('height');
    }
    function syncMethodFlow(index) {
      flowNodes.forEach((node, i) => {node.classList.toggle('is-active',i === index);node.classList.toggle('is-past',i < index);});
      if (flowProgress) flowProgress.style.strokeDashoffset = String(100 - index * 100 / Math.max(1, methodSteps.length - 1));
      const counter = qs('.method-flow-count'), title = qs('.method-stage-name');
      if (counter) counter.textContent = String(index+1).padStart(2,'0')+' / '+String(methodSteps.length).padStart(2,'0');
      if (title) title.textContent = methodSteps[index]?.querySelector('.step-title')?.textContent || '';
    }
    function setMethodStep(details, expanded, animate = true) {
      const state = methodStates.get(details);
      if (!state) return;
      const startHeight = details.getBoundingClientRect().height;
      if (state.animation) {state.animation.cancel();state.animation = null;}
      state.expanded = expanded;
      details.dataset.expanded = String(expanded);
      state.summary.setAttribute('aria-expanded', String(expanded));
      state.content.setAttribute('aria-hidden', String(!expanded));
      state.content.inert = !expanded;
      details.parentElement.classList.toggle('is-current', expanded);
      if (!animate || !mayAnimate() || !details.animate || (!details.open && !expanded)) {finishMethodStep(details);return;}
      // Keep the subtree rendered until a closing animation has completed.
      details.open = true;
      const endHeight = state.summary.offsetHeight + (expanded ? state.content.offsetHeight : 0);
      if (Math.abs(endHeight - startHeight) < .5) {finishMethodStep(details);return;}
      details.style.overflow = 'hidden';
      const animation = details.animate([{height:startHeight+'px'},{height:endHeight+'px'}], {
        duration:Math.min(420,260 + Math.abs(endHeight-startHeight)*.6),
        easing:'cubic-bezier(.23,1,.32,1)',fill:'both',
      });
      state.animation = animation;
      animation.onfinish = () => {if (state.animation === animation) finishMethodStep(details);};
    }
    methodSteps.forEach((details,index) => {
      const summary = details.querySelector('summary'), content = details.querySelector('.step-description');
      if (!summary || !content) return;
      methodStates.set(details,{expanded:details.open,animation:null,summary,content});
      setMethodStep(details,details.open,false);
      on(summary,'click',event => {
        event.preventDefault();
        const expanded = !methodStates.get(details).expanded;
        if (expanded) {
          methodSteps.forEach(other => {if (other !== details && methodStates.get(other)?.expanded) setMethodStep(other,false);});
          syncMethodFlow(index);
        }
        setMethodStep(details,expanded);
      });
      on(summary,'keydown',event => {
        let next = index;
        if (event.key === 'ArrowDown') next = (index+1)%methodSteps.length;
        else if (event.key === 'ArrowUp') next = (index-1+methodSteps.length)%methodSteps.length;
        else if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = methodSteps.length-1;
        else return;
        event.preventDefault();methodStates.get(methodSteps[next])?.summary.focus({preventScroll:true});
      });
      // Also reconcile native/scripted changes, including a browser's find-in-page.
      on(details,'toggle',() => {
        const state = methodStates.get(details);
        if (state.animation || details.open === state.expanded) return;
        if (details.open) {
          methodSteps.forEach(other => {if (other !== details && methodStates.get(other)?.expanded) setMethodStep(other,false,false);});
          syncMethodFlow(index);
        }
        setMethodStep(details,details.open,false);
      });
    });
    function settleLayoutMotion() {finishPanelTransition();finishAiProcessTransition();methodSteps.forEach(finishMethodStep);}
    function syncMotionState() {
      root.dataset.motion = mayAnimate() ? 'active' : 'paused';
      if (!mayAnimate()) settleLayoutMotion();
    }
    on(window,'resize',settleLayoutMotion,{passive:true});
    if ('ResizeObserver' in window) {
      let lastWidth = qs('.method-steps')?.getBoundingClientRect().width || 0;
      const sizing = new ResizeObserver(entries => {
        const width = entries[0]?.contentRect.width || 0;
        if (Math.abs(width-lastWidth) > 1) {lastWidth=width;methodSteps.forEach(finishMethodStep);}
      });
      const methodList = qs('.method-steps');
      if (methodList) sizing.observe(methodList);
      cleanups.push(()=>sizing.disconnect());
      const panelSizing = new ResizeObserver(entries => {
        if (!panelTransition) return;
        const entry = entries.find(item => item.target === panelTransition.active);
        if (entry && Math.abs(entry.contentRect.height-panelTransition.targetHeight) > 1) finishPanelTransition();
      });
      experiencePanels.forEach(panel => panelSizing.observe(panel));
      cleanups.push(()=>panelSizing.disconnect());
      const aiSizing = new ResizeObserver(entries => {
        if(!aiProcessTransition)return;
        const entry=entries.find(item=>item.target===aiProcessTransition.active);
        if(entry && Math.abs(entry.contentRect.height-aiProcessTransition.targetHeight)>1)finishAiProcessTransition();
      });
      aiProcessPanels.forEach(panel=>aiSizing.observe(panel));
      cleanups.push(()=>aiSizing.disconnect());
    }
    cleanups.push(settleLayoutMotion);
    syncMotionState();

    // Fallback anchors and downloads also work in the all-in-one local edition.
    if(window.ESSMOR_BUNDLE){
      qsa('a[href^="/demos/"]').forEach(a=>{if(!a.classList.contains('js-demo'))a.href=getFile(a.getAttribute('href'));});
    }
    window.essmorExperience={open:openDemo,select:selectExperience};
    disposeCurrent=()=>{
      abort.abort();cleanups.forEach(fn=>fn());cancelAnimationFrame(frameRequest);clearTimeout(toastTimer);
      if(dialog?.open)dialog.close();document.body.classList.remove('dialog-open');
      sendFrame(hero,{type:'essmor:visibility',visible:false});demoFrames.forEach(f=>sendFrame(f,{type:'essmor:visibility',visible:false}));
    };
    window.disposeEssmor=disposeCurrent;
  };
  window.initEssmor();
})();
