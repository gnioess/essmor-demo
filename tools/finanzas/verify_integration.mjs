/** Financial delivery checks against the emitted HTML and its actual JavaScript.
 * No browser, visual layout, accessibility certification, or print-rendering claim.
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const FILE=path.resolve(process.argv[2]||path.join(ROOT,'public/demos/finanzas.html'));
const results=[];
const check=(condition,contract,detail='')=>results.push({contract,passed:Boolean(condition),...(detail?{detail}:{})});
const parser=String.raw`
from html.parser import HTMLParser
import json,sys
class Parser(HTMLParser):
 def __init__(self):
  super().__init__(convert_charrefs=True);self.root={'tag':'document','attrs':{},'children':[],'text':''};self.stack=[self.root]
 def handle_starttag(self,tag,attrs):
  node={'tag':tag,'attrs':dict((k,v or '') for k,v in attrs),'children':[],'text':''};self.stack[-1]['children'].append(node)
  if tag not in ('area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr'):self.stack.append(node)
 def handle_endtag(self,tag):
  for i in range(len(self.stack)-1,0,-1):
   if self.stack[i]['tag']==tag:self.stack=self.stack[:i];break
 def handle_data(self,text):self.stack[-1]['children'].append({'tag':'#text','attrs':{},'children':[],'text':text})
p=Parser();p.feed(open(sys.argv[1],encoding='utf8').read());print(json.dumps(p.root))
`;
const flatten=node=>[node,...node.children.flatMap(flatten)];
const nodeText=node=>node.text+node.children.map(nodeText).join('');

function environment(fixture,scripts,{search='',stored={},blockedStorage=false,reduced=false,animate=true,embedded=false}={}){
  let now=0,next=0;
  const timers=new Map(),rafs=new Map(),animations=[],errors=[],downloads=[],blobs=new Map(),store=new Map(Object.entries(stored)),calls={dashboard:0,project:0,sensitivity:0};
  const decode=text=>String(text).replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos|#39);/gi,(_,name)=>({amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",'#39':"'"}[name]??String.fromCodePoint(name.startsWith('#x')?parseInt(name.slice(2),16):parseInt(name.slice(1),10))));
  const escape=text=>String(text).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const voids=new Set('area base br col embed hr img input link meta param source track wbr'.split(' '));
  class Target{
    constructor(){this.handlers=new Map();}
    addEventListener(type,fn){if(!this.handlers.has(type))this.handlers.set(type,new Set());this.handlers.get(type).add(fn);}
    removeEventListener(type,fn){this.handlers.get(type)?.delete(fn);}
    dispatch(type,event={}){event.type=type;event.target??=this;event.defaultPrevented??=false;event.preventDefault??=function(){this.defaultPrevented=true;};for(const fn of this.handlers.get(type)||[])fn(event);return event;}
  }
  const simpleMatch=(element,selector)=>{
    if(element.tagName==='#TEXT')return false;
    const tag=selector.match(/^[a-z][\w-]*/i)?.[0];if(tag&&element.tagName.toLowerCase()!==tag.toLowerCase())return false;
    const id=selector.match(/#([\w-]+)/)?.[1];if(id&&element.id!==id)return false;
    for(const match of selector.matchAll(/\.([\w-]+)/g))if(!element.classList.contains(match[1]))return false;
    for(const match of selector.matchAll(/\[([^\]^=\s]+)(?:=["']?([^\]"']*)["']?)?\]/g)){
      const value=element.getAttribute(match[1]);if(value===null||(match[2]!==undefined&&value!==match[2]))return false;
    }
    return true;
  };
  const matches=(element,selector)=>selector.split(',').some(part=>{
    const tokens=part.trim().split(/\s+/);if(!simpleMatch(element,tokens.pop()))return false;
    let current=element;while(tokens.length){const token=tokens.pop();current=current.parentElement;while(current&&!simpleMatch(current,token))current=current.parentElement;if(!current)return false;}return true;
  });
  class Element extends Target{
    constructor(node={tag:'div',attrs:{},children:[],text:''}){
      super();this.tagName=node.tag.toUpperCase();this.attrs={...node.attrs};this._text=node.text;this.children=[];this.parentElement=null;this.style={setProperty(name,value){this[name]=String(value);},removeProperty(name){delete this[name];}};
      this.classList={contains:name=>(this.attrs.class||'').split(/\s+/).includes(name),add:(...names)=>{this.attrs.class=[...new Set([...(this.attrs.class||'').split(/\s+/).filter(Boolean),...names])].join(' ');},remove:(...names)=>{this.attrs.class=(this.attrs.class||'').split(/\s+/).filter(name=>!names.includes(name)).join(' ');},toggle:(name,force)=>{const value=force??!this.classList.contains(name);this.classList[value?'add':'remove'](name);return value;}};
      this.dataset=new Proxy({}, {get:(_,key)=>this.attrs['data-'+String(key).replace(/[A-Z]/g,char=>'-'+char.toLowerCase())],set:(_,key,value)=>{this.attrs['data-'+String(key).replace(/[A-Z]/g,char=>'-'+char.toLowerCase())]=String(value);return true;},deleteProperty:(_,key)=>delete this.attrs['data-'+String(key).replace(/[A-Z]/g,char=>'-'+char.toLowerCase())]});
      node.children.forEach(child=>this.append(new Element(child)));if(!animate)this.animate=undefined;
    }
    get id(){return this.attrs.id||'';}set id(value){this.attrs.id=String(value);}
    get className(){return this.attrs.class||'';}set className(value){this.attrs.class=String(value);}
    get textContent(){return this._text+this.children.map(child=>child.textContent).join('');}set textContent(value){this._text=String(value);this.children=[];}
    get innerHTML(){return escape(this._text)+this.children.map(serialize).join('');}set innerHTML(value){this._text='';this.children=[];parse(String(value)).forEach(child=>this.append(child));}
    get hidden(){return this.hasAttribute('hidden');}set hidden(value){value?this.setAttribute('hidden',''):this.removeAttribute('hidden');}
    get disabled(){return this.hasAttribute('disabled');}set disabled(value){value?this.setAttribute('disabled',''):this.removeAttribute('disabled');}
    get open(){return this.hasAttribute('open');}set open(value){value?this.setAttribute('open',''):this.removeAttribute('open');}
    get value(){return this._value??this.attrs.value??(this.tagName==='SELECT'?(this.options.find(option=>option.hasAttribute('selected'))||this.options[0])?.value||'':this.textContent);}set value(value){this._value=String(value);}
    get options(){return this.querySelectorAll('option');}
    get href(){return this.attrs.href||'';}set href(value){this.attrs.href=String(value);}
    get download(){return this.attrs.download||'';}set download(value){this.attrs.download=String(value);}
    get lang(){return this.attrs.lang||'';}set lang(value){this.attrs.lang=String(value);}
    get tabIndex(){return Number(this.attrs.tabindex||0);}set tabIndex(value){this.attrs.tabindex=String(value);}
    setAttribute(name,value){this.attrs[name]=String(value);}getAttribute(name){return this.attrs[name]??null;}hasAttribute(name){return Object.hasOwn(this.attrs,name);}removeAttribute(name){delete this.attrs[name];}
    append(...nodes){for(const node of nodes){node.remove();node.parentElement=this;this.children.push(node);}}
    remove(){if(this.parentElement)this.parentElement.children=this.parentElement.children.filter(child=>child!==this);this.parentElement=null;}
    querySelectorAll(selector){return this.children.flatMap(child=>[...(matches(child,selector)?[child]:[]),...child.querySelectorAll(selector)]);}
    querySelector(selector){return this.querySelectorAll(selector)[0]||null;}
    closest(selector){let current=this;while(current){if(matches(current,selector))return current;current=current.parentElement;}return null;}
    focus(){document.activeElement=this;}scrollIntoView(){}scrollTo(){}
    getBoundingClientRect(){let height=this.hidden?0:this.id==='analysis-panels'?Math.max(0,...this.children.filter(child=>!child.hidden).map(child=>child.getBoundingClientRect().height)):({vision:1080,rentabilidad:1220,caja:1540,inversion:2350}[this.id.replace('panel-','')]||100);for(const animation of animations.filter(item=>item.element===this&&item.playState==='running')){const start=animation.frames[0].height,end=animation.frames.at(-1).height;if(start&&end)height=parseFloat(start)+(parseFloat(end)-parseFloat(start))*Math.min(1,animation.currentTime/animation.options.duration);}return {height,width:1000,top:0,left:0,bottom:height,right:1000};}
    animate(frames,options){const animation={element:this,frames,options,playState:'running',currentTime:0,cancel(){this.playState='idle';},finish(){this.playState='finished';this.onfinish?.();}};animations.push(animation);return animation;}
    click(){return click(this);}
  }
  const serialize=node=>node.tagName==='#TEXT'?escape(node.textContent):`<${node.tagName.toLowerCase()}${Object.entries(node.attrs).map(([key,value])=>` ${key}="${escape(value)}"`).join('')}>${voids.has(node.tagName.toLowerCase())?'':node.innerHTML+`</${node.tagName.toLowerCase()}>`}`;
  function parse(markup){
    const root=new Element(),stack=[root];
    for(const token of markup.match(/<!--[\s\S]*?-->|<\/[a-z][^>]*>|<[a-z][^>]*>|[^<]+/gi)||[]){
      if(token.startsWith('<!--'))continue;
      if(token.startsWith('</')){const tag=token.match(/^<\/([\w-]+)/)[1].toUpperCase();for(let i=stack.length-1;i>0;i--)if(stack[i].tagName===tag){stack.length=i;break;}continue;}
      if(token.startsWith('<')){
        const tag=token.match(/^<([\w-]+)/)[1].toLowerCase();
        if(['td','th','tr','option'].includes(tag))for(let i=stack.length-1;i>0;i--){if((['td','th'].includes(tag)&&['TD','TH'].includes(stack[i].tagName))||stack[i].tagName===tag.toUpperCase()){stack.length=i;break;}if(stack[i].tagName==='TABLE'||stack[i].tagName==='SELECT')break;}
        const attrs={};const body=token.slice(tag.length+1).replace(/\/?>$/,'');for(const match of body.matchAll(/([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g))attrs[match[1].toLowerCase()]=decode(match[2]??match[3]??match[4]??'');
        const node=new Element({tag,attrs,children:[],text:''});stack.at(-1).append(node);if(!voids.has(tag)&&!token.endsWith('/>'))stack.push(node);
      }else stack.at(-1).append(new Element({tag:'#text',attrs:{},children:[],text:decode(token)}));
    }
    return [...root.children];
  }
  const document=new Element(fixture);document.documentElement=document.querySelector('html');document.body=document.querySelector('body');document.activeElement=document.body;document.hidden=false;document.title=document.querySelector('title')?.textContent||'';document.getElementById=id=>document.querySelector('#'+id);document.createElement=tag=>new Element({tag,attrs:{},children:[],text:''});
  const media=new Map();for(const [query,value] of [['(prefers-reduced-motion: reduce)',reduced],['(prefers-color-scheme: dark)',false],['(max-width: 760px)',false]]){const target=new Target();target.matches=value;media.set(query,target);}
  class BrowserURL extends URL{static createObjectURL(blob){const key='blob:fixture/'+(++next);blobs.set(key,blob);return key;}static revokeObjectURL(key){blobs.delete(key);}}
  const context=new Target(),location=new URL('https://example.test/demos/finanzas.html'+search),parentMessages=[];
  Object.assign(context,{document,location,URL:BrowserURL,URLSearchParams,Blob,Intl,Date,performance:{now:()=>now},console:{log(){},error(...values){errors.push(values.map(String).join(' '));},warn(){}},localStorage:{getItem(key){if(blockedStorage)throw new Error('Blocked storage');return store.get(key)??null;},setItem(key,value){if(blockedStorage)throw new Error('Blocked storage');store.set(key,value);}},matchMedia:query=>media.get(query),history:{replaceState(_state,_title,url){location.href=url;}},setTimeout(fn,delay=0){const id=++next;timers.set(id,{at:now+delay,fn});return id;},clearTimeout:id=>timers.delete(id),requestAnimationFrame(fn){const id=++next;rafs.set(id,fn);return id;},cancelAnimationFrame:id=>rafs.delete(id),print(){context.printCalls=(context.printCalls||0)+1;}});
  context.window=context;context.parent=embedded?{postMessage:(data,origin)=>parentMessages.push({data,origin})}:context;
  context.addEventListener=context.addEventListener.bind(context);context.removeEventListener=context.removeEventListener.bind(context);
  const flush=()=>{for(let i=0;i<30;i++){const ready=[...timers].filter(([,timer])=>timer.at<=now);if(!ready.length)break;for(const [id,timer]of ready){timers.delete(id);timer.fn();}}};
  const advance=milliseconds=>{now+=milliseconds;for(const animation of animations)if(animation.playState==='running'){animation.currentTime+=milliseconds;if(animation.currentTime>=animation.options.duration)animation.finish();}const ready=[...rafs];rafs.clear();ready.forEach(([,fn])=>fn(now));flush();};
  const emit=(element,type,properties={})=>{const event={target:element,button:0,defaultPrevented:false,preventDefault(){this.defaultPrevented=true;},stopPropagation(){this.propagationStopped=true;},...properties};let current=element;while(current&&!event.propagationStopped){current.dispatch(type,event);current=current.parentElement;}flush();return event;};
  const click=element=>{if(!element)throw new Error('Cannot click a missing fixture control');if(element.disabled)return null;const event=emit(element,'click');if(element.tagName==='A'&&element.download&&!event.defaultPrevented)downloads.push({href:element.href,filename:element.download,blob:blobs.get(element.href)});return event;};
  let observedModel=false;
  vm.createContext(context);scripts.forEach((script,index)=>{
    new vm.Script(script,{filename:`actual-finance-${index}.js`}).runInContext(context,{timeout:10000});
    if(context.FinanceModel&&!observedModel){const model=context.FinanceModel;context.FinanceModel=Object.freeze({...model,...Object.fromEntries(Object.keys(calls).map(key=>[key,(...args)=>{calls[key]++;return model[key](...args);}]))});observedModel=true;}
  });
  return {context,document,store,rafs,animations,errors,downloads,parentMessages,media,calls,advance,settle:()=>{advance(600);advance(600);advance(600);},click,emit,q:selector=>document.querySelector(selector),qa:selector=>document.querySelectorAll(selector),api:context.ESSMOR_FINANCE,input(key,value){const element=document.getElementById('param-'+key);element.value=String(value);emit(element,'input');},select(id,value){const element=document.getElementById(id);element.value=value;emit(element,'change');}};
}

async function interactionChecks(fixture,scripts,data){
  const env=environment(fixture,scripts);
  check(Boolean(env.api)&&env.errors.length===0,'The actual delivered financial application initializes in an isolated DOM fixture.',env.errors.join('\n'));
  if(!env.api)return;
  const numeric=(element,lang='es')=>{const match=element.textContent.match(/[-−+]?\d[\d.,\s]*/);if(!match)return null;let value=match[0].replace(/\s/g,'').replace('−','-');value=lang==='en'?value.replaceAll(',',''):value.replaceAll('.','').replace(',','.');return Number(value);};
  const near=(element,expected,lang='es',tolerance=.051)=>{const actual=numeric(element,lang);return actual!==null&&Math.abs(actual-expected)<=tolerance;};
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  const open=(test,key)=>{test.click(test.q(`#tab-${key}`));test.settle();};
  const visible=(test,key)=>test.qa('[role="tabpanel"]').every(panel=>panel.hidden===(panel.id!=='panel-'+key));
  const actual=env.api.getDashboard();
  check(near(env.q('#overview-revenue'),actual.actual.revenue)&&near(env.q('#overview-ebitda'),actual.actual.ebitda)&&near(env.q('#overview-cash'),actual.cash.closing),'Overview figures agree with the model after presentation rounding.');
  check(env.q('#trend-chart').querySelectorAll('circle.chart-dot').length===9,'The initial view renders all nine closed financial months.');
  check(env.calls.sensitivity===0&&env.q('#sensitivity-table').children.length===0&&env.q('#primary-inputs').children.length===0&&env.q('#cash-bridge').children.length===0,'The initial overview defers investment sensitivity, investment inputs and hidden cash charts.');
  env.emit(env.q('#tab-vision'),'keydown',{key:'End'});env.settle();
  check(env.api.getState().tab==='inversion'&&visible(env,'inversion')&&env.document.activeElement===env.q('#tab-inversion'),'End opens and focuses the investment view using the actual tab handler.');
  check(env.q('#period-select').disabled&&env.qa('[data-param]').length===9&&env.qa('[data-range]').length===9,'Investment has its own horizon and creates all nine paired controls on demand.');
  check(env.calls.sensitivity>0&&env.qa('[data-sensitive-rate]').length===25,'Opening investment computes and renders the 25-scenario sensitivity matrix.');
  check(env.q('#project-flows-table').querySelectorAll('tbody tr').length===data.projectDefault.years+1,'The cash-flow table includes t₀ and every project year.');
  const managementBefore=JSON.stringify(env.api.getDashboard());
  env.input('capex',520);env.settle();
  check(env.api.getState().params.capex===520&&near(env.q('#project-npv'),env.api.getProject().npv),'Editing a valid assumption updates the calculated and displayed NPV.');
  check(JSON.stringify(env.api.getDashboard())===managementBefore,'Investment edits do not rewrite the historical business results.');
  const validParams=env.api.getState().params;
  env.input('capex','');env.settle();
  check(!env.q('#project-errors').hidden&&env.q('#param-capex').getAttribute('aria-invalid')==='true'&&same(env.api.getState().params,validParams),'An empty assumption is marked invalid and preserves the last complete scenario.');
  env.input('savings',180);env.settle();
  check(same(env.api.getState().params,validParams),'A valid sibling edit does not publish a partially invalid scenario.');
  env.input('capex',420);env.settle();
  check(env.api.getState().params.capex===420&&env.api.getState().params.savings===180&&env.q('#project-errors').hidden,'Repairing the invalid field applies the complete set of current valid inputs.');
  for(const [field,value]of [['discountRate',45],['years',6.5]]){
    const before=env.api.getState().params;env.input(field,value);env.settle();
    check(same(env.api.getState().params,before)&&!env.q('#project-errors').hidden,'Invalid rate or fractional year leaves the validated project intact.',field);
    env.click(env.q('#reset-scenario'));env.settle();
  }
  check(same(env.api.getState().params,data.projectDefault),'Reset restores every baseline assumption.');
  env.click(env.q('[data-preset="prudente"]'));env.settle();
  check(same(env.api.getState().params,data.projectPresets.find(preset=>preset.id==='prudente').params)&&env.q('[data-preset="prudente"]').getAttribute('aria-pressed')==='true','A preset updates the complete scenario and its selection state.');
  env.click(env.q('#reset-scenario'));env.settle();
  const gridBefore=env.qa('[data-sensitive-rate]').map(button=>[button.dataset.sensitiveRate,button.dataset.sensitiveSavings]);
  const chosen=env.qa('[data-sensitive-rate]')[0],chosenRate=Number(chosen.dataset.sensitiveRate),chosenSavings=Number(chosen.dataset.sensitiveSavings);
  env.click(chosen);env.settle();
  check(env.api.getState().params.discountRate===chosenRate&&env.api.getState().params.savings===chosenSavings&&near(env.q('#project-npv'),env.api.getProject().npv),'Selecting a sensitivity cell applies its rate and savings to the complete project.');
  check(same(env.qa('[data-sensitive-rate]').map(button=>[button.dataset.sensitiveRate,button.dataset.sensitiveSavings]),gridBefore),'Selecting a cell preserves both sensitivity axes for stable comparison.');
  check(env.document.activeElement?.dataset.sensitiveRate===String(chosenRate)&&Number(env.document.activeElement?.dataset.sensitiveSavings)===chosenSavings,'Sensitivity restores focus to the selected cell after its contents update.');
  env.input('savings',0);env.input('residual',0);env.settle();
  check(env.api.getProject().npv<0&&env.api.getProject().irr===null&&env.api.getProject().payback===null,'The loss scenario has negative NPV and no fabricated IRR or payback.');
  check(env.q('#project-irr').textContent==='—'&&env.q('#project-payback').textContent==='No recupera'&&env.q('#project-npv').closest('.project-value-card').classList.contains('is-negative'),'Unavailable project measures and negative value have explicit presentation states.');
  env.click(env.q('#reset-scenario'));env.settle();
  env.input('capex',640);
  env.click(env.q('#download-scenario'));
  const report=JSON.parse(await env.downloads.at(-1).blob.text());
  check(report.synthetic===true&&report.unit==='MMCLP'&&report.investment.params.capex===640&&report.investment.cashflows[0]===-664,'Downloaded JSON preserves units, synthetic context and the latest valid initial outlay.');
  check(same(report.investment.cashflows,env.api.getProject().cashflows)&&Math.abs(report.investment.npv-env.api.getProject().npv)<1e-9,'The export carries exact project cash flows and NPV rather than rounded screen values.');
  open(env,'rentabilidad');
  check(env.q('#statement-table').querySelectorAll('tbody tr').length===11&&env.q('#product-table').querySelectorAll('tbody tr').length===3,'Profitability renders the complete income statement and all product families on demand.');
  open(env,'caja');env.select('period-select','2026-03');env.settle();
  const march=env.api.getDashboard();
  check(march.period.months.length===1&&near(env.q('#cash-opening'),march.cash.opening)&&near(env.q('#cash-change'),march.cash.netChange)&&near(env.q('#cash-closing'),march.cash.closing),'A monthly cash view uses the opening and closing balances of that selected month.');
  check(march.cash.netChange<0&&numeric(env.q('#cash-change'))<0,'A negative monthly cash movement remains negative in the presentation.');
  env.select('period-select','q3');env.advance(90);env.click(env.q('#motion-toggle'));
  const quarter3=env.api.getDashboard();
  check(near(env.q('#cash-opening'),quarter3.cash.opening)&&near(env.q('#cash-change'),quarter3.cash.netChange)&&near(env.q('#cash-closing'),quarter3.cash.closing),'Pausing motion settles all three cash counters at their exact targets.');
  env.click(env.q('#motion-toggle'));open(env,'vision');env.select('period-select','q1');env.advance(110);
  const displayed=numeric(env.q('#overview-revenue'));env.select('period-select','q2');env.advance(0);
  check(Math.abs(numeric(env.q('#overview-revenue'))-displayed)<=.11,'A rapidly retargeted counter resumes from its currently displayed value.');
  env.settle();env.click(env.q('#tab-caja'));env.advance(80);
  const reducedMedia=env.media.get('(prefers-reduced-motion: reduce)');reducedMedia.matches=true;reducedMedia.dispatch('change',{matches:true});
  check(env.animations.every(animation=>animation.playState!=='running')&&!env.q('#analysis-panels').style.overflow,'A reduced-motion change cancels active view animations and restores intrinsic layout.');
  const count=env.animations.length;env.click(env.q('#tab-inversion'));env.settle();
  check(env.animations.length===count&&visible(env,'inversion'),'Financial navigation remains available without starting motion after reduced motion is enabled.');
  env.click(env.q('[data-lang="en"]'));env.settle();
  check(env.document.documentElement.lang==='en'&&env.document.title==='ESSMOR · Industrial finance'&&env.q('#tab-caja').textContent==='Cash flow','Language changes update document metadata and navigation labels.');
  check(near(env.q('#project-npv'),env.api.getProject().npv,'en')&&env.q('#project-flows-table').textContent.includes('t₀'),'English project values retain the same numerical model and t₀ timing.');
  env.click(env.q('#tab-caja'));env.select('period-select','q2');env.settle();
  const savedState=env.api.getState(),restored=environment(fixture,scripts,{stored:Object.fromEntries(env.store)});
  check(restored.api?.getState().tab===savedState.tab&&restored.api.getState().period===savedState.period&&same(restored.api.getState().params,savedState.params),'A new document restores the selected period, view and validated investment assumptions.');
  const blocked=environment(fixture,scripts,{blockedStorage:true,reduced:true});open(blocked,'inversion');blocked.input('capex',480);blocked.settle();
  check(Boolean(blocked.api)&&blocked.api.getState().params.capex===480&&!blocked.q('#storage-note').hidden,'Blocked browser storage preserves the functional simulator with a visible storage status.');
  const print=environment(fixture,scripts);const detailsBefore=print.qa('details').map(element=>element.open);print.context.dispatch('beforeprint');
  check(['trend-chart','profit-bridge','cash-bridge','project-cash-chart','sensitivity-table'].every(id=>print.q('#'+id).children.length>0),'Printing prepares all four views, including previously deferred financial charts.');
  check(print.qa('details').every(element=>element.open)&&print.q('#print-stamp').textContent.includes('2026'),'Printing reveals source tables and includes a dated report context.');
  print.context.dispatch('afterprint');
  check(same(print.qa('details').map(element=>element.open),detailsBefore)&&print.api.getState().tab==='vision','After printing, disclosure states and the original analysis view are restored.');
  const embedded=environment(fixture,scripts,{embedded:true});embedded.click(embedded.q('[data-home-link]'));
  check(embedded.parentMessages.length===1&&embedded.parentMessages[0].data.type==='essmor:close','The hosted financial return link closes its parent suite instead of navigating a nested portfolio.');
  const beforeMessages=embedded.parentMessages.length;embedded.emit(embedded.q('[data-home-link]'),'click',{ctrlKey:true});
  check(embedded.parentMessages.length===beforeMessages,'Modified portfolio navigation preserves its native link behaviour.');
  const fallback=environment(fixture,scripts,{animate:false});open(fallback,'inversion');fallback.input('savings',200);fallback.settle();
  check(fallback.api.getState().params.savings===200&&visible(fallback,'inversion')&&fallback.animations.length===0,'The financial simulator remains functional without the Web Animations API.');
  const allNodes=print.qa('*'),ids=allNodes.filter(node=>node.id).map(node=>node.id);
  check(ids.length===new Set(ids).size,'Rendering all financial views does not introduce duplicate IDs.');
  for(const node of allNodes){
    for(const attribute of ['for','aria-controls','aria-labelledby','aria-describedby'])for(const id of (node.getAttribute(attribute)||'').split(/\s+/).filter(Boolean))check(Boolean(print.document.getElementById(id)),'Dynamically rendered accessible references resolve.',`${node.tagName} ${attribute}=${id}`);
    if(['BUTTON','A','INPUT','SELECT'].includes(node.tagName)){
      const named=node.getAttribute('aria-label')||node.getAttribute('aria-labelledby')||(['BUTTON','A'].includes(node.tagName)&&node.textContent.trim())||node.closest('label')||(node.id&&allNodes.some(label=>label.tagName==='LABEL'&&label.getAttribute('for')===node.id));
      check(Boolean(named),'Rendered financial controls have accessible names.',node.id||node.tagName);
    }
  }
  check([env,restored,blocked,print,embedded,fallback].every(test=>test.errors.length===0),'Interaction scenarios complete without financial application console errors.');
}

try{
  const html=fs.readFileSync(FILE,'utf8');
  const fixture=JSON.parse(execFileSync('python3',['-c',parser,FILE],{encoding:'utf8',maxBuffer:8*1024*1024}));
  const nodes=flatten(fixture),byId=new Map(nodes.filter(node=>node.attrs.id).map(node=>[node.attrs.id,node]));
  const scripts=nodes.filter(node=>node.tag==='script');
  const executable=scripts.filter(node=>!node.attrs.type||/^(text|application)\/javascript$/.test(node.attrs.type));
  const emittedData=JSON.parse(nodeText(byId.get('finance-data')));
  const sourceData=JSON.parse(fs.readFileSync(path.join(ROOT,'tools/finanzas/data.json'),'utf8'));
  check(!/__FINANCE_[A-Z]+__/.test(html),'All financial build placeholders are resolved.');
  check(JSON.stringify(emittedData)===JSON.stringify(sourceData),'The delivered data exactly matches the editable financial source.');
  check(emittedData.meta.synthetic===true&&emittedData.meta.company==='ESS'&&emittedData.meta.unit==='MMCLP'&&emittedData.meta.currency==='CLP','The delivered case explicitly identifies its fictional company, synthetic data and currency units.');
  check(nodes.filter(node=>node.attrs.id).length===byId.size,'The delivered financial document has unique element IDs.');
  check(nodes.filter(node=>node.tag==='h1').length===1&&nodes.filter(node=>node.tag==='main').length===1&&byId.get('finance-main')?.tag==='main','The financial document has a single main heading and main landmark.');
  check(nodes.some(node=>node.tag==='a'&&node.attrs.href==='#finance-main'),'The skip link targets the financial main landmark.');
  check(!nodes.some(node=>node.tag==='script'&&node.attrs.src),'The financial application does not require external JavaScript resources.');
  check(!nodes.some(node=>node.tag==='link'&&node.attrs.rel==='stylesheet'),'The financial application carries its styles in the document.');
  const sourceCss=fs.readFileSync(path.join(ROOT,'tools/finanzas/ui.css'),'utf8');
  check(nodes.some(node=>node.tag==='style'&&nodeText(node)===sourceCss),'The built document includes the current editable financial styles.');
  for(const node of nodes){
    for(const attribute of ['for','aria-controls','aria-labelledby','aria-describedby','aria-owns','aria-activedescendant']){
      for(const id of (node.attrs[attribute]||'').split(/\s+/).filter(Boolean))check(byId.has(id),'Accessible references resolve inside the financial document.',`${node.tag} ${attribute}=${id}`);
    }
  }
  const tabs=nodes.filter(node=>node.attrs.role==='tab'),panels=nodes.filter(node=>node.attrs.role==='tabpanel');
  check(tabs.length===4&&panels.length===4,'The application exposes four financial analysis views.');
  check(tabs.filter(node=>node.attrs['aria-selected']==='true').length===1&&panels.filter(node=>!Object.hasOwn(node.attrs,'hidden')).length===1,'Exactly one financial view is active in the initial HTML.');
  for(const tab of tabs)check(tab.attrs.tabindex===(tab.attrs['aria-selected']==='true'?'0':'-1'),'Initial financial tab selection and keyboard entry agree.',tab.attrs.id);
  for(const file of ['model.js','ui.js']){
    const source=fs.readFileSync(path.join(ROOT,'tools/finanzas',file),'utf8').replaceAll('</script','<\\/script');
    check(executable.some(node=>nodeText(node)===source),'The built document includes the current editable runtime.',file);
  }
  for(const [index,script] of executable.entries()){
    let error='';try{new vm.Script(nodeText(script),{filename:`emitted-finance-script-${index}.js`});}catch(problem){error=problem.stack;}
    check(!error,'The delivered financial JavaScript parses.',error);
  }
  await interactionChecks(fixture,executable.map(nodeText),emittedData);
}catch(error){check(false,'Financial integration checks complete without a runtime error.',error.stack);}
const failures=results.filter(result=>!result.passed);
console.log(JSON.stringify({scope:'Actual emitted financial HTML, source currency and financial UI behaviour in an isolated Node VM with DOM/WAAPI stand-ins; no browser, visual, real-download or print rendering.',file:path.relative(ROOT,FILE),checks:results.length,failures:failures.length,results},null,2));
process.exitCode=failures.length?1:0;
