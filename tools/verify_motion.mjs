/**
 * Behavioural motion checks for the actual site.js in an isolated Node VM.
 * A small DOM/WAAPI stand-in exercises interruption and lifecycle contracts.
 * This does not render CSS, run a browser, or assess visual quality or FPS.
 * Run `node build.mjs` first, then `node tools/verify_motion.mjs`.
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const script = fs.readFileSync(path.join(ROOT, 'src/assets/site.js'), 'utf8');
const parser = String.raw`
from html.parser import HTMLParser
import json, sys
class Parser(HTMLParser):
 def __init__(self):
  super().__init__(convert_charrefs=True); self.root={'tag':'document','attrs':{},'children':[],'text':''}; self.stack=[self.root]
 def handle_starttag(self, tag, attrs):
  node={'tag':tag,'attrs':dict((k,v or '') for k,v in attrs),'children':[],'text':''}; self.stack[-1]['children'].append(node)
  if tag not in ('area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr'): self.stack.append(node)
 def handle_endtag(self, tag):
  for i in range(len(self.stack)-1,0,-1):
   if self.stack[i]['tag']==tag: self.stack=self.stack[:i]; break
 def handle_data(self, data): self.stack[-1]['text']+=data
p=Parser(); p.feed(open(sys.argv[1],encoding='utf8').read()); print(json.dumps(p.root))
`;
const fixtures = new Map();
function fixtureFor(lang) {
  if (!fixtures.has(lang)) {
    const file = path.join(ROOT, lang === 'en' ? 'dist/en/index.html' : 'dist/index.html');
    fixtures.set(lang, JSON.parse(execFileSync('python3', ['-c', parser, file], {encoding:'utf8', maxBuffer:8*1024*1024})));
  }
  return fixtures.get(lang);
}
const results = [];
function check(condition, contract, detail = '') {
  results.push({contract, passed:Boolean(condition), ...(detail ? {detail} : {})});
}

function environment({reduced = false, animate = true, lang = 'es', width = 1280} = {}) {
  let now = 0, next = 0;
  const tasks = new Map(), rafs = new Map(), animations = [], observers = [];
  class Target {
    constructor() { this.handlers = new Map(); }
    addEventListener(type, fn, options = {}) {
      if (options.signal?.aborted) return;
      if (!this.handlers.has(type)) this.handlers.set(type, new Set());
      this.handlers.get(type).add(fn);
      options.signal?.addEventListener('abort', () => this.removeEventListener(type, fn));
    }
    removeEventListener(type, fn) { this.handlers.get(type)?.delete(fn); }
    dispatch(type, event = {}) {
      event.type=type;event.target??=this;event.defaultPrevented??=false;
      event.preventDefault??=function(){this.defaultPrevented=true;};
      event.stopPropagation??=function(){this.propagationStopped=true;};
      for (const fn of [...this.handlers.get(type) || []]) fn(event);
      return event;
    }
  }
  class Controller {
    constructor(){this.signal=new Target();this.signal.aborted=false;}
    abort(){this.signal.aborted=true;this.signal.dispatch('abort');}
  }
  const simpleMatch = (el, selector) => {
    if (selector === '*') return true;
    for (const m of selector.matchAll(/:not\(([^)]+)\)/g)) if (simpleMatch(el,m[1])) return false;
    selector=selector.replace(/:not\([^)]+\)/g,'');
    if (selector.includes(':first-child') && el.parentElement?.children[0] !== el) return false;
    selector=selector.replace(/:first-child/g,'');
    const tag=selector.match(/^[a-z][\w-]*/i)?.[0]; if(tag && el.tagName.toLowerCase()!==tag.toLowerCase()) return false;
    const id=selector.match(/#([\w-]+)/)?.[1]; if(id && el.id!==id) return false;
    for(const m of selector.matchAll(/\.([\w-]+)/g)) if(!el.classList.contains(m[1])) return false;
    for(const m of selector.matchAll(/\[([^\]^=~|*\s]+)(\^?=)?["']?([^\]"']*)["']?\]/g)) {
      const value=el.getAttribute(m[1]); if(value===null) return false;
      if(m[2]==='=' && value!==m[3]) return false;
      if(m[2]==='^=' && !value.startsWith(m[3])) return false;
    }
    return true;
  };
  const matches = (el, selector) => selector.split(',').some(part => {
    const bits=part.trim().replace(/\s*>\s*/g,' > ').split(/\s+/);
    let current=el;
    if(!simpleMatch(current,bits.pop())) return false;
    while(bits.length) {
      const bit=bits.pop();
      if(bit==='>'){current=current.parentElement;if(!current||!simpleMatch(current,bits.pop()))return false;}
      else {let p=current.parentElement;while(p&&!simpleMatch(p,bit))p=p.parentElement;if(!p)return false;current=p;}
    }
    return true;
  });
  const propertyName=name=>String(name).replace(/-([a-z])/g,(_,letter)=>letter.toUpperCase());
  const style = () => ({setProperty(name,value){this[propertyName(name)]=String(value);},getPropertyValue(name){return this[propertyName(name)]||'';},removeProperty(name){const key=propertyName(name),old=this[key];delete this[key];return old||'';}});
  class Element extends Target {
    constructor(node = {tag:'div',attrs:{},children:[],text:''}) {
      super();this.tagName=node.tag.toUpperCase();this.nodeType=1;this.attrs={...node.attrs};this.children=[];this.parentElement=null;this.style=style();this._text=node.text;this.isConnected=true;
      this.classList={contains:name=>(this.attrs.class||'').split(/\s+/).includes(name),add:(...names)=>{this.attrs.class=[...new Set([...(this.attrs.class||'').split(/\s+/).filter(Boolean),...names])].join(' ');},remove:(...names)=>{this.attrs.class=(this.attrs.class||'').split(/\s+/).filter(x=>!names.includes(x)).join(' ');},toggle:(name,force)=>{const add=force??!this.classList.contains(name);this.classList[add?'add':'remove'](name);return add;}};
      this.dataset=new Proxy({}, {get:(_,name)=>this.attrs['data-'+String(name).replace(/[A-Z]/g,c=>'-'+c.toLowerCase())],set:(_,name,value)=>{this.attrs['data-'+String(name).replace(/[A-Z]/g,c=>'-'+c.toLowerCase())]=String(value);return true;},deleteProperty:(_,name)=>delete this.attrs['data-'+String(name).replace(/[A-Z]/g,c=>'-'+c.toLowerCase())]});
      for(const child of node.children)this.append(new Element(child));
      if(!animate)this.animate=undefined;
      if(this.tagName==='IFRAME')this.contentWindow={messages:[],postMessage(payload,target){this.messages.push({payload,target});}};
    }
    get id(){return this.attrs.id||'';} set id(v){this.attrs.id=v;}
    get tabIndex(){return Number(this.attrs.tabindex ?? (['BUTTON','A'].includes(this.tagName)?0:-1));} set tabIndex(v){this.attrs.tabindex=String(v);}
    get className(){return this.attrs.class||'';} set className(v){this.attrs.class=String(v);}
    get hidden(){return this.hasAttribute('hidden');} set hidden(v){v?this.setAttribute('hidden',''):this.removeAttribute('hidden');}
    get open(){return this.hasAttribute('open');} set open(v){const old=this.open;v?this.setAttribute('open',''):this.removeAttribute('open');if(old!==Boolean(v)){const id=++next;tasks.set(id,{at:now,fn:()=>this.dispatch('toggle')});}}
    get textContent(){return this._text+this.children.map(c=>c.textContent).join('');} set textContent(v){this._text=String(v);this.children=[];}
    get innerHTML(){return this._html||'';} set innerHTML(v){this._html=String(v);}
    get firstElementChild(){return this.children[0]||null;}
    get childNodes(){return this.children;}
    get src(){return this.attrs.src||'';} set src(v){this.attrs.src=String(v);this._srcWrites=(this._srcWrites||0)+1;}
    get href(){return this.attrs.href||'';} set href(v){this.attrs.href=String(v);}
    get hash(){try{return new URL(this.href,'https://example.test').hash;}catch{return '';}}
    get clientWidth(){return this._width||660;}
    get offsetWidth(){return this.clientWidth;}
    get offsetTop(){return this._top||0;}
    get offsetHeight(){return this.getBoundingClientRect().height;}
    get clientHeight(){return this.offsetHeight;}
    get scrollHeight(){if(this.tagName==='HTML')return 2800;return this.naturalHeight();}
    naturalHeight(){
      if(this.hidden)return 0;
      if(this.tagName==='SUMMARY')return 90;
      if(this.classList.contains('step-description'))return 92+Math.ceil(this.textContent.length/85)*18;
      if(this.tagName==='DETAILS')return 90+(this.open?(this.querySelector('.step-description')?.naturalHeight()||0):0);
      if(this.classList.contains('experience-panel'))return {operaciones:560,almacen:470,'planta-3d':620,finanzas:590}[this.id.replace('panel-','')]||560;
      // Distinct intrinsic sizes expose stale-height bugs; these are fixture dimensions,
      // not measurements of rendered CSS or claims about real viewport layout.
      if(this.classList.contains('ai-process-panel'))return this._intrinsicHeight || {operaciones:640,finanzas:610,logistica:690,proyectos:665,comercial:730,personas:750,documentos:685}[this.id.replace('ai-panel-','')]||640;
      if(this.classList.contains('experience-panels')||this.classList.contains('ai-process-panels'))return Math.max(0,...this.children.filter(c=>!c.hidden&&c.style.position!=='absolute').map(c=>c.getBoundingClientRect().height));
      return 100;
    }
    getBoundingClientRect(){
      let height=this.style.height?parseFloat(this.style.height):this.naturalHeight();
      for(const animation of animations.filter(a=>a.element===this&&['running','paused','finished'].includes(a.playState))){
        const h0=animation.frames[0]?.height,h1=animation.frames.at(-1)?.height;
        if(h0!=null&&h1!=null){const p=Math.min(1,(animation.currentTime||0)/(animation.options.duration||1));height=parseFloat(h0)+(parseFloat(h1)-parseFloat(h0))*p;}
      }
      return {height,width:this.clientWidth,top:this._top||0,left:0,right:this.clientWidth,bottom:(this._top||0)+height};
    }
    getClientRects(){return this.hidden?[]:[this.getBoundingClientRect()];}
    setAttribute(name,value){this.attrs[name]=String(value);}
    getAttribute(name){return this.attrs[name]??null;}
    removeAttribute(name){delete this.attrs[name];}
    hasAttribute(name){return Object.hasOwn(this.attrs,name);}
    matches(selector){return matches(this,selector);}
    closest(selector){let p=this;while(p){if(matches(p,selector))return p;p=p.parentElement;}return null;}
    querySelectorAll(selector){const out=[];const visit=node=>{for(const c of node.children){if(matches(c,selector))out.push(c);visit(c);}};visit(this);return out;}
    querySelector(selector){return this.querySelectorAll(selector)[0]||null;}
    append(...nodes){for(const node of nodes){if(node.parentElement)node.remove();node.parentElement=this;node.isConnected=true;this.children.push(node);}}
    appendChild(node){this.append(node);return node;}
    remove(){if(this.parentElement)this.parentElement.children=this.parentElement.children.filter(c=>c!==this);this.parentElement=null;this.isConnected=false;}
    contains(node){while(node){if(node===this)return true;node=node.parentElement;}return false;}
    cloneNode(deep){const copy=new Element({tag:this.tagName,attrs:this.attrs,text:this._text,children:[]});if(deep)this.children.forEach(c=>copy.append(c.cloneNode(true)));return copy;}
    focus(){document.activeElement=this;}
    scrollIntoView(options){(this._scrollRequests??=[]).push(options);}
    scrollTo(){}
    animate(frames,options){const a=new Animation(this,frames,options);animations.push(a);return a;}
    getAnimations(){return animations.filter(a=>a.element===this&&['running','paused'].includes(a.playState));}
    showModal(){this.open=true;}
    close(){this.open=false;this.dispatch('close');}
  }
  class Animation {
    constructor(element,frames,options){this.element=element;this.frames=frames;this.options=typeof options==='number'?{duration:options}:options;this.playState='running';this.currentTime=0;this.effect={getTiming:()=>this.options,getComputedTiming:()=>({...this.options,progress:this.currentTime/(this.options.duration||1)})};}
    get finished(){if(!this._finished)this._finished=new Promise((resolve,reject)=>{this._resolve=resolve;this._reject=reject;});return this._finished;}
    cancel(){this.playState='idle';this._reject?.(new Error('Animation cancelled'));this.oncancel?.();}
    pause(){if(this.playState==='running')this.playState='paused';}
    play(){this.playState='running';}
    finish(){if(this.playState==='idle'||this.playState==='finished')return;this.currentTime=this.options.duration||1;this.playState='finished';this.onfinish?.();this._resolve?.(this);}
    commitStyles(){Object.assign(this.element.style,this.frames.at(-1));}
  }
  const tree=new Element(fixtureFor(lang)),document=new Target();
  Object.assign(document,{documentElement:tree.querySelector('html'),body:tree.querySelector('body'),hidden:false,activeElement:null,getElementById:id=>tree.querySelector('#'+id),querySelector:s=>tree.querySelector(s),querySelectorAll:s=>tree.querySelectorAll(s),createElement:tag=>new Element({tag,attrs:{},children:[],text:''}),getAnimations:()=>animations.filter(a=>['running','paused'].includes(a.playState))});
  document.body.parentElement=document.documentElement;
  document.activeElement=document.body;
  const media=new Target();media.matches=reduced;
  class Observer {constructor(fn){this.fn=fn;this.nodes=[];this.disconnected=false;observers.push(this);}observe(node){this.nodes.push(node);}unobserve(node){this.nodes=this.nodes.filter(n=>n!==node);}disconnect(){this.disconnected=true;this.nodes=[];}}
  const computedStyle=el=>{
    const value={opacity:'1',transform:'none',...el.style,height:el.getBoundingClientRect().height+'px',display:el.hidden?'none':'block'};
    for(const animation of animations.filter(a=>a.element===el&&['running','paused','finished'].includes(a.playState))){
      const p=Math.min(1,(animation.currentTime||0)/(animation.options.duration||1)),first=animation.frames[0],last=animation.frames.at(-1);
      if(first?.opacity!=null&&last?.opacity!=null)value.opacity=String(Number(first.opacity)+(Number(last.opacity)-Number(first.opacity))*p);
      if(first?.transform!=null&&last?.transform!=null){const start=parseFloat(first.transform.match(/[-\d.]+/)?.[0]||'0'),end=parseFloat(last.transform.match(/[-\d.]+/)?.[0]||'0');value.transform=`translateY(${start+(end-start)*p}px)`;}
    }
    return value;
  };
  const context=new Target();
  Object.assign(context,{document,console,AbortController:Controller,URL,performance:{now:()=>now},matchMedia:()=>media,innerWidth:width,innerHeight:900,scrollY:0,location:{href:'https://example.test/'+(lang==='en'?'en/':''),origin:'https://example.test',protocol:'https:'},localStorage:{getItem:()=>null,setItem(){}},navigator:{},IntersectionObserver:Observer,ResizeObserver:Observer,getComputedStyle:computedStyle,setTimeout(fn,delay=0){const id=++next;tasks.set(id,{at:now+delay,fn});return id;},clearTimeout:id=>tasks.delete(id),requestAnimationFrame(fn){const id=++next;rafs.set(id,fn);return id;},cancelAnimationFrame:id=>rafs.delete(id),requestIdleCallback(fn){const id=++next;tasks.set(id,{at:now+20,fn});return id;},cancelIdleCallback:id=>tasks.delete(id)});
  context.window=context;
  vm.createContext(context);
  new vm.Script(script,{filename:'actual-site.js'}).runInContext(context,{timeout:10000});
  const flush=()=>{for(let round=0;round<20;round++){const due=[...tasks].filter(([,task])=>task.at<=now);if(!due.length)break;for(const [id,task]of due){tasks.delete(id);task.fn();}}};
  const advance=ms=>{now+=ms;for(const animation of [...animations])if(animation.playState==='running'){animation.currentTime+=ms;if(animation.currentTime>=(animation.options.duration||0))animation.finish();}flush();const jobs=[...rafs.values()];rafs.clear();jobs.forEach(fn=>fn(now));flush();};
  const click=(el,properties={})=>{
    const e={target:el,defaultPrevented:false,preventDefault(){this.defaultPrevented=true;},stopPropagation(){this.propagationStopped=true;},...properties};
    let p=el;while(p&&!e.propagationStopped){p.dispatch('click',e);p=p.parentElement;}if(!e.propagationStopped)document.dispatch('click',e);
    const summary=el.closest('summary');if(summary&&!e.defaultPrevented){const details=summary.closest('details');details.open=!details.open;}
    flush();return e;
  };
  const keyboard=(el,key)=>{const e={target:el,key,defaultPrevented:false,preventDefault(){this.defaultPrevented=true;}};let p=el;while(p){p.dispatch('keydown',e);p=p.parentElement;}document.dispatch('keydown',e);if(!e.defaultPrevented&&['Enter',' '].includes(key))click(el);flush();return e;};
  const setReduced=value=>{media.matches=value;media.dispatch('change',{matches:value});flush();};
  const settle=()=>{for(let i=0;i<4;i++)advance(1000);};
  return {context,document,media,animations,observers,tasks,rafs,advance,settle,click,keyboard,setReduced,flush,q:s=>document.querySelector(s),qa:s=>document.querySelectorAll(s)};
}

// Scenarios are intentionally limited to motion-specific interaction contracts.
// The ordinary site/bundle validator covers markup, routing and assets separately.
const running = env => env.animations.filter(a=>['running','paused'].includes(a.playState));
const stateChecks = (env, index, label) => {
  const steps=env.qa('.method-steps details');
  check(steps.every((step,i)=>step.open===(i===index)),label+': only the requested native details is open.');
  check(steps.every((step,i)=>step.querySelector('summary').getAttribute('aria-expanded')===String(i===index)),label+': summary accessibility states agree.');
  check(steps.every((step,i)=>step.querySelector('.step-description').inert===(i!==index)),label+': closed process content is not interactive.');
  check(steps.every(step=>!step.style.height&&!step.style.overflow),label+': intrinsic height is restored after the transition.');
};
const panelChecks = (env, slug, label) => {
  const panels=env.qa('.experience-panel');
  check(panels.every(panel=>panel.hidden===(panel.id!=='panel-'+slug)),label+': one experience panel remains visible.');
  check(panels.every(panel=>panel.inert===(panel.id!=='panel-'+slug)),label+': inactive experiences cannot receive focus.');
  check(panels.every(panel=>!panel.style.position&&!panel.style.inset&&!panel.style.width&&!panel.style.pointerEvents),label+': temporary panel positioning is removed.');
  check(!env.q('.experience-panels').style.overflow,label+': normal document flow is restored.');
};
try {
  const env = environment();
  const initialHero=env.q('#hero-frame');
  check(!initialHero.src,'The hero renderer is deferred until the page idle callback.');
  const initialHeroObserver=env.observers.find(observer=>observer.nodes.includes(env.q('.hero')));
  initialHeroObserver.fn([{target:env.q('.hero'),isIntersecting:true}]);
  check(!initialHero.src,'An early visibility observation cannot bypass the hero idle gate.');
  env.advance(21);
  check(initialHero.src===initialHero.dataset.src,'The visible hero starts its declared model once the idle gate opens.');
  const steps = env.qa('.method-steps details');
  const summaries=steps.map(step=>step.querySelector('summary'));
  check(steps.length === 5, 'Fixture contains the five current process stages.');
  check(env.qa('[data-flow-node]').length===5,'The emitted connected-process graphic contains five stages.');
  stateChecks(env,0,'Initial process state');
  env.click(summaries[1]);
  check(running(env).filter(a=>a.element.tagName==='DETAILS').length===2,'Opening and closing process stages animate concurrently.');
  check(steps[0].querySelector('.step-description').inert&&steps[0].querySelector('summary').getAttribute('aria-expanded')==='false','The closing subtree becomes non-interactive before visual completion.');
  check(env.q('.method-flow-count').textContent==='02 / 05','Process count follows the selected stage immediately.');
  check(env.q('.method-stage-name').textContent===steps[1].querySelector('.step-title').textContent,'The connected-process caption matches the actual selected title.');
  env.advance(120);
  const obsolete=running(env).find(a=>a.element===steps[1]);
  env.click(summaries[2]);env.advance(70);env.click(summaries[2]);env.advance(35);env.click(summaries[4]);
  obsolete?.onfinish?.();
  env.settle();
  stateChecks(env,4,'Rapid changes with a superseded completion');
  check(env.q('[data-flow-node="4"]').classList.contains('is-active'),'Process graphic retains the latest request after rapid changes.');
  env.click(summaries[4]);env.advance(100);
  const heightBefore=steps[4].getBoundingClientRect().height;
  env.click(summaries[4]);
  const reverse=running(env).find(a=>a.element===steps[4]);
  check(Boolean(reverse)&&Math.abs(parseFloat(reverse.frames[0].height)-heightBefore)<.01,'Reversing an accordion transition begins at its currently displayed height.');
  env.settle();stateChecks(env,4,'Reversed process transition');
  env.click(summaries[4]);env.settle();stateChecks(env,-1,'Collapsing the last open stage');

  // External/native toggles must stay usable without conflicting with animation state.
  steps[2].open=true;env.flush();stateChecks(env,2,'Native details opening');
  check(env.q('.method-flow-count').textContent==='03 / 05','Native expansion updates the connected-process indicator.');
  env.keyboard(summaries[2],'End');check(env.document.activeElement===summaries[4],'End moves keyboard focus to the final process summary.');
  env.keyboard(summaries[4],'ArrowDown');check(env.document.activeElement===summaries[0],'ArrowDown wraps keyboard focus to the first process summary.');
  env.keyboard(summaries[0],' ');env.settle();stateChecks(env,0,'Keyboard activation');

  const tabs=env.qa('[data-experience]');
  const financialTab=tabs.find(tab=>tab.dataset.experience==='finanzas');
  const slugAt=i=>tabs[i].dataset.experience;
  check(tabs.length===4&&Boolean(financialTab),'The emitted home contains all four selectable experiences, including finance.');
  const firstPanel=env.q('#panel-'+slugAt(0));firstPanel.querySelector('a')?.focus();
  env.click(tabs[1]);
  check(env.document.activeElement===tabs[1],'Switching experience returns focus from outgoing content to the selected tab.');
  check(!firstPanel.hidden&&firstPanel.inert&&firstPanel.getAttribute('aria-hidden')==='true','Outgoing panel can fade while remaining inaccessible to interaction.');
  env.advance(80);
  const outgoing=env.q('#panel-'+slugAt(1)), priorOpacity=Number(env.context.getComputedStyle(outgoing).opacity),priorHeight=env.q('.experience-panels').getBoundingClientRect().height;
  const oldPanelCompletion=running(env).find(a=>a.element===env.q('.experience-panels'))?.onfinish;
  env.click(tabs[2]);
  const outgoingFade=running(env).find(a=>a.element===outgoing), newHeight=running(env).find(a=>a.element===env.q('.experience-panels'));
  check(Math.abs(Number(outgoingFade?.frames[0]?.opacity)-priorOpacity)<.01,'A rapidly replaced experience fades from its current opacity.');
  check(Math.abs(parseFloat(newHeight?.frames[0]?.height)-priorHeight)<.01,'A rapidly replaced experience preserves the current container height.');
  oldPanelCompletion?.();env.settle();panelChecks(env,slugAt(2),'Rapid experience changes');
  env.keyboard(tabs[2],'Home');env.settle();panelChecks(env,slugAt(0),'Keyboard experience selection');
  check(env.document.activeElement===tabs[0],'Home selects and focuses the first experience tab.');
  env.keyboard(tabs[0],'End');env.settle();panelChecks(env,'finanzas','Keyboard selection of the final financial experience');
  check(env.document.activeElement===financialTab,'End selects and focuses the financial tab.');
  env.keyboard(financialTab,'ArrowRight');env.settle();panelChecks(env,slugAt(0),'Keyboard wrap after the financial experience');
  check(env.document.activeElement===tabs[0],'ArrowRight wraps from finance to the first experience.');
  env.click(financialTab);env.advance(55);env.click(tabs[1]);env.advance(40);env.click(financialTab);env.settle();
  panelChecks(env,'finanzas','Interrupted financial experience transition');

  // Preference changes and lifecycle transitions must end animations safely.
  env.click(summaries[3]);env.click(tabs[1]);env.advance(90);env.setReduced(true);
  check(running(env).length===0,'Enabling reduced motion ends active layout animations immediately.');
  check(env.document.documentElement.dataset.motion==='paused','Reduced motion updates the shared decoration state.');
  stateChecks(env,3,'Reduced motion during a process transition');panelChecks(env,slugAt(1),'Reduced motion during an experience transition');
  const reducedCount=env.animations.length;env.click(summaries[1]);env.click(tabs[2]);
  check(env.animations.length===reducedCount,'Interactions remain immediate while reduced motion is enabled.');
  stateChecks(env,1,'Interaction with reduced motion');panelChecks(env,slugAt(2),'Experience with reduced motion');
  env.click(financialTab);
  check(env.animations.length===reducedCount,'The financial experience also respects reduced motion.');
  panelChecks(env,'finanzas','Financial experience with reduced motion');
  env.setReduced(false);env.click(summaries[0]);env.advance(65);env.click(env.q('#motion-toggle'));
  check(running(env).length===0&&env.context.ESSMOR_MOTION_PAUSED===true,'The explicit pause control settles movement and retains the user preference.');
  env.context.initEssmor();
  check(env.document.documentElement.dataset.motion==='paused','The explicit pause survives route-style reinitialization.');
  env.click(env.q('#motion-toggle'));env.click(summaries[2]);env.advance(65);env.document.hidden=true;env.document.dispatch('visibilitychange');
  check(running(env).length===0,'Hiding the document settles active layout motion.');
  stateChecks(env,2,'Document hidden during transition');
  env.document.hidden=false;env.document.dispatch('visibilitychange');
  check(env.document.documentElement.dataset.motion==='active','Visible document resumes the permitted decorative state.');
  env.click(summaries[4]);env.click(tabs[1]);env.advance(65);env.context.dispatch('resize');
  check(running(env).length===0,'Viewport resize clears stale animated heights.');
  stateChecks(env,4,'Resize during process transition');panelChecks(env,slugAt(1),'Resize during experience transition');
  env.click(tabs[2]);env.advance(60);
  const panelObserver=env.observers.findLast(observer=>observer.nodes.includes(env.q('#panel-'+slugAt(2))));
  panelObserver.fn([{target:env.q('#panel-'+slugAt(2)),contentRect:{height:680,width:660}}]);
  check(running(env).length===0,'Late intrinsic panel size changes release the fixed transition height.');
  panelChecks(env,slugAt(2),'Late experience content size change');
  env.click(summaries[0]);env.click(tabs[0]);env.advance(40);env.context.disposeEssmor();env.flush();
  check(running(env).length===0,'Disposal cancels every active layout animation.');
  check(env.observers.every(observer=>observer.disconnected),'Disposal disconnects all registered observers.');
  check(env.rafs.size===0,'Disposal cancels the pending page animation frame.');
  check(summaries.every(summary=>[...summary.handlers.values()].every(set=>set.size===0)),'Disposal removes process listeners before a body/route replacement.');

  const fallback=environment({animate:false});
  fallback.click(fallback.qa('.method-steps summary')[3]);stateChecks(fallback,3,'No Web Animations API fallback');
  fallback.click(fallback.qa('[data-experience]')[2]);panelChecks(fallback,fallback.qa('[data-experience]')[2].dataset.experience,'No Web Animations API experience fallback');
  fallback.click(fallback.q('[data-experience="finanzas"]'));panelChecks(fallback,'finanzas','Financial experience without the Web Animations API');
  check(fallback.animations.length===0,'All core interactions work without Element.animate.');
  fallback.context.disposeEssmor();
  const reducedAtStart=environment({reduced:true});
  reducedAtStart.click(reducedAtStart.qa('.method-steps summary')[4]);
  stateChecks(reducedAtStart,4,'Reduced motion present at initialization');
  check(reducedAtStart.animations.length===0,'Initial system preference prevents all layout motion.');
  reducedAtStart.context.disposeEssmor();

  // The newly added frame must participate in the existing stateful suite lifecycle.
  const suite=environment(), financeOpener=suite.q('a.js-demo[data-demo="finanzas"]');
  suite.click(financeOpener);
  const dialog=suite.q('#experience-dialog'), financeFrame=suite.q('#demo-frame-finanzas');
  const financeWindow=financeFrame.contentWindow, financeUrl=financeFrame.src, financeWrites=financeFrame._srcWrites;
  financeWindow.fixtureScenario={name:'review-scenario',capex:280};
  check(dialog.open&&!financeFrame.hidden&&financeUrl==='/demos/finanzas.html','The financial case opens the declared demo inside the suite.');
  check(suite.qa('.demo-frame').filter(frame=>!frame.hidden).length===1,'The suite exposes one active frame when finance opens.');
  financeFrame.dispatch('load');
  check(financeWindow.messages.some(({payload})=>payload.type==='essmor:theme'),'The financial frame receives the current interface theme after loading.');
  suite.click(suite.q('[data-demo-switch="operaciones"]'));
  const operationsFrame=suite.q('#demo-frame-operaciones');
  check(financeFrame.hidden&&financeWindow.messages.at(-1)?.payload.visible===false,'Leaving finance signals its lifecycle pause while preserving the loaded frame.');
  suite.context.dispatch('message',{source:operationsFrame.contentWindow,origin:'https://unrelated.test',data:{type:'essmor:open',demo:'finanzas'}});
  check(!operationsFrame.hidden,'Cross-origin messages cannot select the financial experience.');
  suite.context.dispatch('message',{source:{},origin:'https://example.test',data:{type:'essmor:open',demo:'finanzas'}});
  check(!operationsFrame.hidden,'Unknown senders cannot select the financial experience.');
  suite.context.dispatch('message',{source:operationsFrame.contentWindow,origin:'null',data:{type:'essmor:open',demo:'finanzas'}});
  check(!financeFrame.hidden&&financeFrame.contentWindow===financeWindow&&financeFrame._srcWrites===financeWrites,'A known portable demo can return to finance without reloading its state.');
  check(financeWindow.fixtureScenario.capex===280,'The suite retains the financial frame state across perspective changes.');
  suite.click(suite.q('[data-close-demo]'));suite.settle(); // the window folds back into its opener before closing
  check(!dialog.open&&suite.document.activeElement===financeOpener,'Closing finance restores focus to its original case link.');
  check(suite.qa('.demo-frame').filter(frame=>frame.src).every(frame=>frame.contentWindow.messages.at(-1)?.payload.visible===false),'Closing the suite pauses all loaded demo frames.');
  suite.click(financeOpener);
  check(financeFrame._srcWrites===financeWrites&&financeFrame.src===financeUrl,'Reopening finance preserves the existing loaded document.');
  suite.context.disposeEssmor();
} catch(error) {
  check(false,'Motion scenarios completed without runtime errors.',error.stack);
}

// The AI process map shares the site lifecycle but keeps its own selection state.
// Exercise the emitted ES and EN documents instead of manufacturing tab markup.
const aiSlugs = ['operaciones','finanzas','logistica','proyectos','comercial','personas','documentos'];
const aiDemoMap = {operaciones:'operaciones',finanzas:'finanzas',logistica:'almacen',proyectos:'planta-3d'};
function aiState(env, slug) {
  const tabs=env.qa('[data-ai-process]'),panels=env.qa('.ai-process-panel'),host=env.q('.ai-process-panels');
  return tabs.length===7 && panels.length===7 && tabs.every(tab=>{
    const active=tab.dataset.aiProcess===slug;
    return tab.getAttribute('aria-selected')===String(active) && tab.tabIndex===(active?0:-1);
  }) && panels.every(panel=>{
    const inactive=panel.id!=='ai-panel-'+slug;
    return panel.hidden===inactive && panel.inert===inactive && panel.getAttribute('aria-hidden')===String(inactive)
      && ['position','inset','width','pointerEvents'].every(property=>!panel.style[property]);
  }) && host && !host.style.overflow && !host.style.height;
}
function aiAnimations(env) {
  return running(env).filter(animation=>animation.element.classList.contains('ai-process-panel')||animation.element.classList.contains('ai-process-panels'));
}
check(fs.readFileSync(path.join(ROOT,'dist/assets/site.js'),'utf8')===script,
  'The actual site script executed in the VM is byte-identical to the emitted asset.');
for (const lang of ['es','en']) {
  const label = text => `AI processes (${lang}): ${text}`;
  try {
    const env=environment({lang}),tabs=env.qa('[data-ai-process]'),host=env.q('.ai-process-panels');
    const tab=slug=>env.q(`[data-ai-process="${slug}"]`),panel=slug=>env.q('#ai-panel-'+slug);
    check(tabs.map(button=>button.dataset.aiProcess).join('|')===aiSlugs.join('|'),label('the emitted document exposes the seven specified areas in order.'));
    check(aiState(env,'operaciones'),label('initial selection, roving focus, visibility and inert states agree.'));
    check(env.q('.ai-process-tabs').getAttribute('aria-orientation')==='vertical',label('desktop navigation announces its vertical orientation.'));

    for(const slug of aiSlugs){
      env.click(tab(slug));env.settle();
      check(aiState(env,slug),label(`selecting ${slug} reaches its own panel and restores intrinsic layout.`));
    }
    const beforeSame=env.animations.length;
    env.click(tab('documentos'));
    check(env.animations.length===beforeSame&&aiState(env,'documentos'),label('selecting the current area does not start a redundant transition.'));

    panel('documentos').querySelector('a').focus();
    env.click(tab('finanzas'));
    check(env.document.activeElement===tab('finanzas'),label('selection moves focus out of an outgoing panel to the new tab.'));
    check(!panel('documentos').hidden&&panel('documentos').inert&&panel('documentos').getAttribute('aria-hidden')==='true'&&panel('documentos').style.pointerEvents==='none',label('the outgoing panel may fade but cannot remain interactive.'));
    check(aiAnimations(env).length===3&&aiAnimations(env).every(animation=>animation.options.duration>0&&animation.options.duration<=600),label('height and both panel fades run concurrently with bounded durations.'));
    env.advance(65);
    const priorHeight=host.getBoundingClientRect().height;
    const priorStyle=env.context.getComputedStyle(panel('finanzas'));
    const obsolete=aiAnimations(env).find(animation=>animation.element===host)?.onfinish;
    env.click(tab('logistica'));
    const replacement=aiAnimations(env).find(animation=>animation.element===host);
    const replacementFade=aiAnimations(env).find(animation=>animation.element===panel('finanzas'));
    check(Math.abs(parseFloat(replacement?.frames[0]?.height)-priorHeight)<.01,label('an interrupted transition starts at the current visual height.'));
    check(Math.abs(Number(replacementFade?.frames[0]?.opacity)-Number(priorStyle.opacity))<.01&&replacementFade?.frames[0]?.transform===priorStyle.transform,label('the replaced panel fades from its current opacity and transform.'));
    obsolete?.();
    check(aiAnimations(env).includes(replacement)&&tab('logistica').getAttribute('aria-selected')==='true',label('an obsolete completion callback cannot cancel the latest transition.'));
    env.settle();check(aiState(env,'logistica'),label('rapid changes finish on the most recently requested area.'));

    env.click(tab('operaciones'));env.settle();env.click(tab('finanzas'));env.advance(55);
    const reappearingOpacity=Number(env.context.getComputedStyle(panel('operaciones')).opacity);
    env.click(tab('operaciones'));
    const reappearing=aiAnimations(env).find(animation=>animation.element===panel('operaciones')&&Number(animation.frames.at(-1)?.opacity)===1);
    check(Math.abs(Number(reappearing?.frames[0]?.opacity)-reappearingOpacity)<.01,label('returning to a still-visible outgoing area retains its current opacity.'));
    env.settle();

    for(const [from,key,to] of [['operaciones','End','documentos'],['documentos','ArrowDown','operaciones'],['operaciones','ArrowUp','documentos'],['documentos','Home','operaciones'],['operaciones','ArrowRight','finanzas'],['finanzas','ArrowLeft','operaciones']]){
      const event=env.keyboard(tab(from),key);env.settle();
      check(event.defaultPrevented&&env.document.activeElement===tab(to)&&aiState(env,to),label(`${key} selects and focuses ${to}, with wrapping when needed.`));
    }
    const nativeTab=env.keyboard(tab('operaciones'),'Tab');
    check(!nativeTab.defaultPrevented&&aiState(env,'operaciones'),label('Tab remains available for native focus traversal.'));
    env.keyboard(tab('comercial'),'Enter');env.settle();
    check(aiState(env,'comercial'),label('native Enter activation works without arrow keys.'));
    env.click(tab('personas').querySelector('strong'));env.settle();
    check(aiState(env,'personas'),label('a click on the nested tab label selects its process.'));

    env.click(tab('documentos'));env.advance(80);env.setReduced(true);
    check(aiAnimations(env).length===0&&aiState(env,'documentos'),label('enabling reduced motion cancels layout animations and keeps the latest selection.'));
    let count=env.animations.length;env.click(tab('finanzas'));
    check(env.animations.length===count&&aiState(env,'finanzas'),label('reduced motion keeps subsequent selections immediate.'));
    env.setReduced(false);env.click(tab('logistica'));env.advance(50);env.click(env.q('#motion-toggle'));
    check(aiAnimations(env).length===0&&env.context.ESSMOR_MOTION_PAUSED===true&&aiState(env,'logistica'),label('manual pause settles the process transition and remembers the preference.'));
    env.context.initEssmor();count=env.animations.length;env.click(tab('proyectos'));
    check(env.context.ESSMOR_MOTION_PAUSED===true&&env.animations.length===count&&aiState(env,'proyectos'),label('manual pause survives reinitialization and keeps the map usable.'));
    env.click(env.q('#motion-toggle'));env.click(tab('comercial'));env.advance(45);
    env.document.hidden=true;env.document.dispatch('visibilitychange');
    count=env.animations.length;env.click(tab('personas'));
    check(aiAnimations(env).length===0&&env.animations.length===count&&aiState(env,'personas'),label('a hidden document releases layout effects and suppresses new ones.'));
    env.document.hidden=false;env.document.dispatch('visibilitychange');

    env.click(tab('documentos'));env.advance(60);env.context.innerWidth=600;env.context.dispatch('resize');
    check(aiAnimations(env).length===0&&aiState(env,'documentos')&&env.q('.ai-process-tabs').getAttribute('aria-orientation')==='horizontal',label('a mobile resize clears fixed heights and updates the announced orientation.'));
    env.keyboard(tab('documentos'),'Home');env.settle();
    const mobileRequest=tab('operaciones')._scrollRequests?.at(-1);
    check(mobileRequest?.block==='nearest'&&mobileRequest?.inline==='nearest'&&mobileRequest?.behavior==='smooth',label('mobile keyboard selection requests nearest-tab visibility with permitted motion.'));
    env.setReduced(true);env.keyboard(tab('operaciones'),'End');
    check(tab('documentos')._scrollRequests?.at(-1)?.behavior==='auto'&&aiState(env,'documentos'),label('mobile reduced motion requests immediate tab visibility.'));
    env.setReduced(false);env.context.innerWidth=1280;env.context.dispatch('resize');env.click(tab('finanzas'));env.advance(50);
    const sizing=env.observers.findLast(observer=>observer.nodes.includes(panel('finanzas')));
    sizing.fn([{target:panel('comercial'),contentRect:{height:800,width:660}}]);
    check(aiAnimations(env).length===3,label('a size notification for an inactive area cannot cancel the active transition.'));
    panel('finanzas')._intrinsicHeight=705;
    sizing.fn([{target:panel('finanzas'),contentRect:{height:705,width:660}}]);
    check(aiAnimations(env).length===0&&aiState(env,'finanzas')&&host.getBoundingClientRect().height===705,label('a late active-panel size change restores the new intrinsic height.'));

    // Follow the actual CTA in each process, including the language-aware demo URL.
    for(const [slug,demo] of Object.entries(aiDemoMap)){
      env.click(tab(slug));env.settle();
      const opener=panel(slug).querySelector('a'),event=env.click(opener),dialog=env.q('#experience-dialog');
      const frame=env.q('#demo-frame-'+demo),expected='/demos/'+demo+'.html'+(lang==='en'?'?lang=en':'');
      check(event.defaultPrevented&&dialog.open&&!frame.hidden&&frame.src===expected&&env.qa('.demo-frame').filter(item=>!item.hidden).length===1,label(`${slug} opens the declared ${demo} demo in the correct language.`));
      env.click(env.q('[data-close-demo]'));env.settle();
      check(!dialog.open&&env.document.activeElement===opener&&aiState(env,slug),label(`closing ${demo} returns to its process CTA without changing the area.`));
    }
    for(const slug of ['comercial','personas','documentos']){
      env.click(tab(slug));env.settle();
      const opener=panel(slug).querySelector('a'),event=env.click(opener);
      check(opener.getAttribute('href')==='#contacto'&&Boolean(env.q('#contacto'))&&!event.defaultPrevented&&!env.q('#experience-dialog').open,label(`${slug} retains an ordinary contact anchor for its proposed pilot.`));
    }
    env.click(tab('operaciones'));env.settle();
    const modifier=env.click(panel('operaciones').querySelector('a'),{ctrlKey:true});
    check(!modifier.defaultPrevented&&!env.q('#experience-dialog').open,label('a modified demo click preserves ordinary browser navigation.'));
    env.click(tab('finanzas'));env.advance(35);env.context.disposeEssmor();
    check(aiAnimations(env).length===0&&aiState(env,'finanzas')&&env.observers.every(observer=>observer.disconnected)&&env.rafs.size===0,label('disposal cancels active effects and disconnects observers and animation frames.'));
    check([...tabs,env.q('.ai-process-tabs')].every(element=>[...element.handlers.values()].every(handlers=>handlers.size===0)),label('disposal removes both process click and keyboard listeners.'));
    env.click(tab('documentos'));env.keyboard(tab('finanzas'),'End');
    check(aiState(env,'finanzas'),label('disposed process controls cannot mutate the selected area.'));
    env.context.initEssmor();env.click(tab('documentos'));
    check(aiAnimations(env).length===3,label('reinitialization installs one transition handler without duplicate animation effects.'));
    env.settle();check(aiState(env,'documentos'),label('the reinitialized map remains fully selectable.'));env.context.disposeEssmor();

    const fallback=environment({lang,animate:false});
    const fallbackStates=aiSlugs.map(slug=>{fallback.click(fallback.q(`[data-ai-process="${slug}"]`));return aiState(fallback,slug);});
    check(fallbackStates.every(Boolean)&&fallback.animations.length===0,label('all seven areas work without the Web Animations API.'));fallback.context.disposeEssmor();
    const initialReduced=environment({lang,reduced:true,width:600});
    const reducedStates=aiSlugs.map(slug=>{initialReduced.click(initialReduced.q(`[data-ai-process="${slug}"]`));return aiState(initialReduced,slug);});
    check(reducedStates.every(Boolean)&&initialReduced.animations.length===0&&initialReduced.qa('[data-ai-process]').every(button=>(button._scrollRequests||[]).every(request=>request.behavior==='auto')),label('an initial reduced-motion preference prevents layout and smooth-scroll requests in every area.'));initialReduced.context.disposeEssmor();
  } catch(error) {
    check(false,label('all process scenarios complete without a runtime error.'),error.stack);
  }
}
const failures=results.filter(r=>!r.passed);
console.log(JSON.stringify({scope:'Isolated Node VM with DOM/WAAPI stand-ins; no browser or visual rendering.',checks:results.length,failures:failures.length,results},null,2));
process.exitCode=failures.length?1:0;
