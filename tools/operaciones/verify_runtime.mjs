/* Verify state transitions from the generated scripts with controlled browser
 * adapters. This checks storage and worker orchestration, not browser rendering
 * or a network-backed Pyodide execution. Run after build_hub.py. */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {dirname, resolve} from 'node:path';
import vm from 'node:vm';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const operations = readFileSync(resolve(root, 'public/demos/operaciones.html'), 'utf8');
const warehouse = readFileSync(resolve(root, 'public/demos/almacen.html'), 'utf8');
const canonical = JSON.parse(readFileSync(resolve(here, 'data/demo.json'), 'utf8'));
const checks = [];
const unescapeScript = value => value.replace(/<\\\/script/g, '</script').replace(/<\\!--/g, '<!--');
const scriptText = id => {
  const match = operations.match(new RegExp('<script[^>]*id="' + id + '"[^>]*>([\\s\\S]*?)<\\/script>'));
  assert(match, 'Missing embedded script: ' + id);
  return unescapeScript(match[1]);
};
const sliceBetween = (text, start, end) => {
  const a = text.indexOf(start), b = text.indexOf(end, a);
  assert(a >= 0 && b > a, 'Missing executable verification boundary');
  return text.slice(a, b);
};
const functionSource = (text, name) => {
  const start = text.lastIndexOf('function ' + name + '(');
  assert(start >= 0, 'Missing application function: ' + name);
  let end = text.indexOf('}', start);
  while (end >= 0) {
    const code = text.slice(start, end + 1);
    try {new vm.Script('(' + code + ')');return code;} catch {}
    end = text.indexOf('}', end + 1);
  }
  throw Error('Incomplete application function: ' + name);
};

const initialization = sliceBetween(operations, 'const IMPKEY=', 'const ORDER = META.order;');
const declarations = operations.match(/const PRG=DS\.PRG\|\|null;/)[0] + '\n' +
  operations.match(/const KG=DS\.KG[^\n]+;/)[0] + '\n' +
  operations.match(/const BDR_DEMO=[^\n]+;\nconst BDR=[^\n]+;/)[0];

function evaluateImport(stored) {
  const values = new Map(stored ? [['essmor-merma-import-v1', JSON.stringify(stored)]] : []);
  const context = {
    window: {},
    localStorage: {getItem: key => values.get(key) ?? null, removeItem: key => values.delete(key)},
  };
  vm.runInNewContext(initialization + '\n' + declarations + '\nglobalThis.result={date:META.fecha, imported:!!IMPORTED, kg:!!KG, history:!!PRG?.hist, bdr:!!BDR};', context);
  return context.result;
}
assert.equal(evaluateImport(null).imported, false);
assert.equal(evaluateImport(null).kg, true);
assert.equal(evaluateImport(null).bdr, true);
const historical = structuredClone(canonical);
historical.META.fecha = '01-01-2025';
delete historical.KG;
delete historical.PRG.hist;
const historicalResult = evaluateImport({data:historical, files:['historial.xlsx'], at:'test'});
assert.equal(historicalResult.imported, true);
assert.equal(historicalResult.date, '01-01-2025');
assert.equal(historicalResult.kg, false);
assert.equal(historicalResult.history, false);
assert.equal(historicalResult.bdr, false);
checks.push('Valid historical import remains selected; absent KG, program history and BDR are not borrowed from the demo.');

for (const [id, filename] of [['py-a','pipeline/bit_analysis.py'], ['py-k','pipeline/kanban.py'], ['py-g','pipeline/programa.py'], ['py-b','pipeline/build_report.py'], ['py-m','pipeline/kgml.py'], ['import-worker-source','import_worker.js']]) {
  assert.equal(scriptText(id), readFileSync(resolve(here, filename), 'utf8'), 'Embedded code changed: ' + filename);
}
checks.push('Embedded worker and all five embedded Python modules equal their editable sources byte for byte.');
assert.equal(scriptText('almsrc'), '');
assert.ok(operations.includes("f.src='almacen.html'"), 'The warehouse module loads the standalone document on demand.');
assert.equal(scriptText('t5src'), readFileSync(resolve(here, 'linea3d.html'), 'utf8'));
checks.push('The warehouse loads on demand from almacen.html and the embedded 3D line matches its standalone input document.');

const workerOrchestration = sliceBetween(operations, 'const PYO_CDN=', '/* ---------- actualizar desde Google Drive');
async function exerciseWorker(mode, reuse = false) {
  const nodes = Object.fromEntries(['busy-cancel','imp-go','imp-err','py-a','py-k','py-g','py-b','py-m','py-w','import-worker-source'].map(id => [id, {textContent:id.startsWith('py-') || id === 'import-worker-source' ? scriptText(id) : '', hidden:false, disabled:false}]));
  const storage = new Map([['essmor-merma-import-v1', 'previous-local-report']]);
  const calls = {terminated:0, revoked:0, reloads:0, task:null};
  const output = {D:{test:{prod:123}}, META:{fecha:'01-01-2025'}};
  class ControlledWorker {
    postMessage(task) {
      calls.task = task;
      queueMicrotask(() => {
        if (mode === 'cancel') nodes['busy-cancel'].onclick();
        else if (mode === 'worker-error') this.onmessage({data:{type:'error', message:'controlled failure'}});
        else this.onmessage({data:{type:'complete', result:output}});
      });
    }
    terminate() { calls.terminated++; }
  }
  const context = {
    window:{Worker:ControlledWorker}, Worker:ControlledWorker, DOMException, Blob,
    URL:{createObjectURL:()=>'blob:verification', revokeObjectURL:()=>calls.revoked++},
    setTimeout, clearTimeout,
    $id:id=>nodes[id],
    IMP:{prod:{name:'historical.xlsx', arrayBuffer:async()=>new ArrayBuffer(4)}, bit:null, kan:null, prg:null},
    IMPORTED:reuse ? {data:{}} : null,
    PRG:{source:'previous-program', seg:{doNotReuse:true}, rows:[1]},
    IMPKEY:'essmor-merma-import-v1',
    localStorage:{setItem:(key, value)=>{if(mode === 'quota') throw Error('quota');storage.set(key, value);}},
    busy:()=>{}, closeM:()=>{}, openM:()=>{}, tick:async()=>{},
    location:{reload:()=>calls.reloads++},
  };
  vm.runInNewContext(workerOrchestration + '\nglobalThis.executeImport=runImport;', context);
  await context.executeImport();
  assert.equal(calls.terminated, 1);
  assert.equal(calls.revoked, 1);
  assert.equal(nodes['busy-cancel'].hidden, true);
  if (mode === 'success') {
    assert.equal(calls.reloads, 1);
    assert.deepEqual(JSON.parse(storage.get('essmor-merma-import-v1')).data, output);
  } else {
    assert.equal(calls.reloads, 0);
    assert.equal(storage.get('essmor-merma-import-v1'), 'previous-local-report');
    assert(nodes['imp-err'].textContent.length > 0);
  }
  if (reuse) {
    const previous = JSON.parse(calls.task.previousProgram);
    assert.equal(previous.source, 'previous-program');
    assert.equal(previous.seg, undefined);
    assert(calls.task.arguments.includes('/w/programa_prev.json'));
  } else {
    assert.equal(calls.task.previousProgram, null);
    assert(!calls.task.arguments.includes('/w/programa_prev.json'));
  }
}
await exerciseWorker('success');
await exerciseWorker('success', true);
await exerciseWorker('cancel');
await exerciseWorker('worker-error');
await exerciseWorker('quota');
checks.push('Worker success commits the replacement; cancellation, computation failure and storage failure retain the prior local report and dispose the worker.');
checks.push('First import does not reuse the synthetic program; subsequent imports may reuse only the previous imported program without its old tracking segment.');

// Exercise the latest-report authority from the delivered warehouse code. A
// genuinely newer report, including zeros, must prevail over seeded demo stock
// and over an older report already in the browser.
function exerciseWarehouseImport() {
  const priorRows = [
    {codigo:'WOOD-1',desc:'Pino cepillado 41x90x3200mm',maquina:'CP1',kg_stock:1200,un_stock:120,kg_kanban:2000,un_kanban:200,ultima_produccion:'2026-09-01'},
    {codigo:'WOOD-2',desc:'Viga laminada 90x180x6000mm',maquina:'LA1',kg_stock:6000,un_stock:60,kg_kanban:8000,un_kanban:80,ultima_produccion:'2026-09-01'},
    {codigo:'OLD-REMOVED',desc:'Tabla reaserrada',maquina:'RE1',kg_stock:10,un_stock:1,kg_kanban:0,un_kanban:0,ultima_produccion:'2026-09-01'},
  ];
  const layout = {counts:{'1C':6,'1H':6,'2C':10,'2H':10},dimensions:{},distributions:[
    {code:'WOOD-1',follow:true,allocations:[{slot:'1C1',kg:1200}]},
    {code:'WOOD-2',follow:false,allocations:[{slot:'3G',kg:6000}]},
  ],demoScenario:{id:'old-demo',version:1,edited:false},capacities:{},history:[]};
  const values = new Map();let saves=0;
  const context = {
    console, structuredClone, clone:value=>JSON.parse(JSON.stringify(value)),
    state:{rows:structuredClone(priorRows),sourceLabel:'Older stock.xlsx',fileDate:new Date('2026-09-01')},
    layout, basis:null, inventory:[], projection:null, inventorySource173:{kind:'included',label:'Old demo',dataKey:'old-demo'},inventoryReceipt173:null,
    demo:false,preDemo:null,undoStack:[{old:true}],focusedBundle:{old:true},kb:{page:3},
    INCLUDED_BASE_INFO:{sha256:'current-demo'},INCLUDED_WOOD_DEMO:{id:'current-demo',version:2},
    EPS:1e-6, NAVE_MAP:{CP1:'NAVE 1',LA1:'NAVE 3',RE1:'NAVE 2'},
    EXT:{OX:{key:'ox'},AM:{key:'am'}},GENERAL:{'1G':'Nave 1','2G':'Nave 2','3G':'Nave 3'},
    requireSession:()=>true,currentActor:()=>'DEMO',makeId:()=>'verification-import',
    log:()=>{},toast:()=>{},viewArea16:()=>{},
    snapshot:()=>({rows:structuredClone(context.state.rows),sourceLabel:context.state.sourceLabel,warehouse:structuredClone(context.layout)}),
    save:()=>{saves++;values.set('last-report',JSON.stringify({rows:context.state.rows,source:context.inventorySource173,layout:context.layout}));return true;},
    refresh:()=>{context.aggregate();context.projection=context.project();},
  };
  const names=['numberCL','fabDate','validateRows','readBasis','baseStats','sourceRow173','sourceKey173',
    'slots','patioSlot16','isOx','isGeneral','isExteriorSlot','allSlots','validSlot','distFor','aggregate','project','commitRows'];
  vm.runInNewContext(names.map(name=>functionSource(warehouse,name)).join('\n'),context);
  const next=[
    {...priorRows[0],kg_stock:0,un_stock:0,kg_kanban:500,un_kanban:50,ultima_produccion:'2026-10-09',never_out:'B2'},
    {...priorRows[1],kg_stock:3000,un_stock:30,kg_kanban:4000,un_kanban:40,ultima_produccion:'2026-10-08'},
    {codigo:'WOOD-NEW',desc:'Moldura guardapolvo 14x90x2440mm',maquina:'RE1',kg_stock:150,un_stock:15,kg_kanban:300,un_kanban:30,ultima_produccion:'2026-10-09'},
  ];
  assert.equal(context.commitRows(next,'fresh-stock.xlsx',new Date('2026-10-10T10:00:00Z'),null,{kind:'excel'}),true);
  assert.equal(context.state.rows.length,3);
  const loaded=Object.fromEntries(context.state.rows.map(row=>[row.codigo,row]));
  assert.equal(loaded['WOOD-1'].kg_stock,0);
  assert.equal(loaded['WOOD-1'].kg_kanban,500);
  assert.equal(loaded['WOOD-1'].never_out,'B2');
  assert.equal(loaded['WOOD-1'].ultima_produccion,'2026-10-09');
  assert.equal(loaded['OLD-REMOVED'],undefined);
  assert.equal(loaded['WOOD-NEW'].kg_stock,150);
  assert.equal(context.layout.distributions[0].allocations[0].kg,0);
  assert.equal(context.layout.distributions[1].allocations[0].kg,6000);
  assert.equal(context.projection.total,3150);
  assert.equal(context.projection.items.get('WOOD-2').review,true);
  assert.equal(context.projection.items.get('WOOD-2').kg,3000);
  assert.equal(context.inventorySource173.kind,'excel');
  assert.equal(context.inventorySource173.label,'fresh-stock.xlsx');
  assert.equal(context.inventorySource173.embeddedId,null);
  assert.equal(context.inventoryReceipt173.toZero,1);
  assert.equal(context.inventoryReceipt173.added,1);
  assert.equal(context.inventoryReceipt173.removed,1);
  assert.equal(context.inventoryReceipt173.review,1);
  assert(saves>=1 && values.has('last-report'));
  const saved=JSON.parse(values.get('last-report'));
  assert.equal(saved.source.kind,'excel');
  assert.equal(saved.rows.find(row=>row.codigo==='WOOD-1').kg_stock,0);
  return {context,saved};
}
exerciseWarehouseImport();
checks.push('A newer warehouse Excel replaces stock, targets, categories and dates including zeros; follows update, over-allocated fixed positions are retained for review, and the imported source is persisted.');

const embeddedJSON=name=>{
  const line=warehouse.split('\n').find(value=>value.startsWith('const '+name+'='));
  assert(line,'Missing embedded scenario declaration: '+name);
  return JSON.parse(line.slice(('const '+name+'=').length).replace(/;\s*$/,''));
};
const includedWood=embeddedJSON('INCLUDED_WOOD_DEMO');
const includedInfo=embeddedJSON('INCLUDED_BASE_INFO');
const includedTable=embeddedJSON('BASE_TABLE');
const restoreFunction=functionSource(warehouse,'restoreLocalWorkspace');
const seedPredicate=functionSource(warehouse,'shouldSeedWoodDemo');
const startupBranch=warehouse.split('\n').find(line=>line.includes('if(!workspaceLoaded){const restored='));
assert(startupBranch);
function warehouseStartup(raw) {
  const calls={loadScenario:0,save:0};
  const context={
    KEY:'local-inventory',workspaceLoaded:false,state:{rows:[],sourceLabel:''},basis:null,
    inventorySource173:null,layout:{distributions:[]},selected:null,demo:false,
    INCLUDED_WOOD_DEMO:includedWood,INCLUDED_BASE_INFO:includedInfo,
    storageOK:true,localStorage:{getItem:()=>raw},
    validateRows:value=>value,validatedLayout:value=>value,
    applySnapshot:s=>{context.state.rows=s.rows;context.state.sourceLabel=s.sourceLabel||'';context.layout=s.warehouse;context.basis=s.baseDatos??null;context.inventorySource173=s.inventarioVigente??null;},
    loadWoodDemoScenario:()=>{calls.loadScenario++;context.state.rows=structuredClone(includedWood.rows);context.layout=structuredClone(includedWood.layout);context.layout.demoScenario={id:includedWood.id,version:includedWood.version,edited:false};context.inventorySource173={kind:'included',embeddedId:includedInfo.sha256};return true;},
    adoptReport173:()=>{context.inventorySource173={kind:'restored'};},
    save:()=>calls.save++,setTimeout:()=>0,toast:()=>{},
  };
  vm.runInNewContext(restoreFunction+'\n'+seedPredicate+'\n'+startupBranch,context);
  // Re-entering the same access branch must not load or reseed twice.
  vm.runInNewContext(startupBranch,context);
  return {calls,context};
}
const fresh=warehouseStartup(null);
assert.equal(fresh.calls.loadScenario,1);
assert.equal(fresh.context.state.rows.length,162);
assert.equal(fresh.context.layout.distributions.length,117);
assert.equal(warehouseStartup(JSON.stringify({rows:[],warehouse:{distributions:[]}})).calls.loadScenario,1);
for(const oldDemo of [
  {rows:includedWood.rows,warehouse:{distributions:[]},inventarioVigente:{kind:'included',label:'Inventario sintético de ESS',embeddedId:'older-base'}},
  {rows:includedWood.rows,warehouse:{distributions:[{code:includedWood.rows[0].codigo,allocations:[]}]},baseDatos:{source:{synthetic:true}},inventarioVigente:{kind:'included',label:'Demo antigua'}},
  {rows:includedWood.rows,warehouse:{distributions:[]},baseDatos:{source:{synthetic:true}},inventarioVigente:{kind:'restored',label:'Demo antigua'}},
])assert.equal(warehouseStartup(JSON.stringify(oldDemo)).calls.loadScenario,1);

const currentLayout=structuredClone(includedWood.layout);
currentLayout.demoScenario={id:includedWood.id,version:includedWood.version,stockKey:'current-stock',edited:false};
const ownSnapshots=[
  {rows:[{codigo:'USER',kg_stock:123}],warehouse:{distributions:[{code:'USER',allocations:[{slot:'1G',kg:99}]}]}},
  {rows:[{codigo:'USER',kg_stock:0}],warehouse:{distributions:[]},inventarioVigente:{kind:'included',embeddedId:'unrecognized-base'}},
  {rows:[],warehouse:{distributions:[]},inventarioVigente:{kind:'excel',label:'own-empty.xlsx'}},
  {rows:[],warehouse:{distributions:[{code:'USER',allocations:[{slot:'1G',kg:0}]}]}},
  {rows:includedWood.rows,warehouse:currentLayout,inventarioVigente:{kind:'included',label:'ESS',embeddedId:includedInfo.sha256}},
  {rows:includedWood.rows,warehouse:{...structuredClone(currentLayout),demoScenario:{id:'older-demo',version:0,edited:true}},inventarioVigente:{kind:'included',label:'ESS'}},
  {rows:includedWood.rows,warehouse:{distributions:[],importedBackup:true},baseDatos:{source:{synthetic:true}},inventarioVigente:{kind:'included',label:'ESS'}},
];
for(const kind of ['excel','table','backup'])ownSnapshots.push({rows:[{codigo:'USER',kg_stock:0}],warehouse:{distributions:[]},baseDatos:{source:{synthetic:true}},inventarioVigente:{kind,label:'ESS · importación elegida'}});
for(const snapshot of ownSnapshots){
  const result=warehouseStartup(JSON.stringify(snapshot));
  assert.deepEqual(result.calls,{loadScenario:0,save:0});
  assert.deepEqual(JSON.parse(JSON.stringify(result.context.state.rows)),snapshot.rows);
  assert.deepEqual(JSON.parse(JSON.stringify(result.context.layout)),snapshot.warehouse);
}
const failedRestore=warehouseStartup('invalid json');
assert.deepEqual(failedRestore.calls,{loadScenario:0,save:0});
assert.equal(failedRestore.context.storageOK,false);
checks.push('First access and an unowned empty workspace load the full wood scenario; recognized older demos migrate. Current/edited scenarios, explicit Excel/table/JSON imports, intentional imported zeros, unknown saved data and corrupt storage are preserved, with no double seeding on re-entry.');

function exerciseTemporaryWoodDemo() {
  const ownRow={codigo:'OWN-1',desc:'Pino cepillado propio',maquina:'CP1',kg_stock:160,un_stock:40,kg_kanban:200,un_kanban:50,ultima_produccion:'2026-10-08',factor:4};
  const ownLayout={...structuredClone(includedWood.layout),distributions:[{code:'OWN-1',follow:true,allocations:[{slot:'1C1',kg:160}]}],notes:{'1C1':'Ubicación propia'},importedBackup:true};
  const source={kind:'excel',label:'own-stock.xlsx',dataKey:'own-stock',id:'own-source',at:'2026-10-10T12:00:00Z',by:'DEMO',fileModifiedAt:'2026-10-10T12:00:00Z',embeddedId:null};
  const values=new Map([['local-inventory','original raw user workspace']]);
  const nodes=new Map();const $=id=>{if(!nodes.has(id))nodes.set(id,{textContent:'',innerHTML:'',style:{}});return nodes.get(id);};
  const context={
    structuredClone,clone:value=>JSON.parse(JSON.stringify(value)),console,
    KEY:'local-inventory',state:{rows:[ownRow],sourceLabel:'own-stock.xlsx',fileDate:new Date('2026-10-10T12:00:00Z'),capacityOverrides:{mine:12},patioOverride:0,locationState:{mine:'1C1'},naveTransferState:{mine:'n1'},manualOrder:{mine:[1]},userInitial:'DEMO'},
    layout:ownLayout,basis:null,inventorySource173:source,inventoryReceipt173:null,
    trace:{schema:1,workspaceId:'own-trace',lastExport:null,importedFrom:null,lastChange:null},
    accessSession:{user:'DEMO',id:'temporary-wood-demo'},ACCESS_USERS:[{user:'DEMO',name:'Visitante demo'}],TRACE_ZONE:'America/Santiago',
    demo:false,preDemo:null,undoStack:[],focusedBundle:null,area16Selected:null,
    q:'own query',machine:'CP1',invQ:'own query',invFilter:'all',selected:'1C1',nave:1,focusArea:'all',view:'3d',dirty:false,storageOK:true,
    INCLUDED_WOOD_DEMO:includedWood,INCLUDED_BASE_INFO:includedInfo,BASE_TABLE:includedTable,
    $,requireSession:()=>true,makeId:()=>'temporary-verification',
    parseTable:()=>({basis:{archive:[],archiveColumns:[],total:{count:162,kg:817989.43,un:92619},active:{count:162,kg:817989.43,un:92619},reasons:{}}}),
    validatedLayout:value=>structuredClone(value),
    localStorage:{getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)},
    renderTrace:()=>{},refresh:()=>{},toast:()=>{},setPage:value=>context.page=value,setView:value=>context.view=value,
    requestAnimationFrame:()=>0,resize:()=>{},document:{querySelectorAll:()=>[]},
  };
  const names=['numberCL','fabDate','validateRows','readBasis','readSource173','readReceipt173','sourceRow173','sourceKey173',
    'validDate','traceTime','safeActor','safeId','cleanExport','newTrace','readTrace','actorName','currentActor',
    'snapshot','applySnapshot','save','log','loadWoodDemoScenario','startDemo','exitDemo'];
  vm.runInNewContext(names.map(name=>functionSource(warehouse,name)).join('\n'),context);
  const before=JSON.parse(JSON.stringify(context.snapshot()));
  context.startDemo();
  assert.equal(context.demo,true);
  assert.equal(context.state.rows.length,162);
  assert.equal(context.layout.distributions.length,117);
  assert.equal(context.layout.demoScenario.id,includedWood.id);
  assert.equal(context.page,'map');assert.equal(context.view,'3d');
  assert.equal(values.get('local-inventory'),'original raw user workspace');
  assert.deepEqual(JSON.parse(JSON.stringify(context.preDemo.rows)),before.rows);
  context.state.rows[0].kg_stock=999999;
  context.layout.notes['1C1']='Temporary demo edit';
  context.startDemo();
  assert.equal(context.preDemo.rows[0].codigo,'OWN-1');
  context.exitDemo();
  assert.equal(context.demo,false);assert.equal(context.preDemo,null);
  assert.deepEqual(JSON.parse(JSON.stringify(context.state.rows)),before.rows);
  assert.deepEqual(JSON.parse(JSON.stringify(context.layout)),before.warehouse);
  assert.equal(context.inventorySource173.kind,'excel');
  assert.equal(context.state.capacityOverrides.mine,12);
  assert.equal(context.state.sourceLabel,'own-stock.xlsx');
  assert.equal(values.get('local-inventory'),'original raw user workspace');
  // The same loader used by first access really persists its full scenario.
  // Temporary exploration above leaves the old raw bytes untouched even when
  // those bytes could not themselves be parsed as a saved workspace.
  values.clear();context.state.rows=[];context.state.sourceLabel='';context.basis=null;context.inventorySource173=null;
  assert.equal(context.loadWoodDemoScenario(),true);
  const seeded=JSON.parse(values.get('local-inventory'));
  assert.equal(seeded.rows.length,162);assert.equal(seeded.warehouse.distributions.length,117);
  assert.equal(seeded.warehouse.demoScenario.id,includedWood.id);
  assert.equal(seeded.inventarioVigente.kind,'included');
  assert.equal(seeded._demo,false);
  assert.equal(warehouseStartup(JSON.stringify(seeded)).calls.loadScenario,0);
  return context;
}
exerciseTemporaryWoodDemo();
checks.push('The explicit demo opens the same 162-SKU scenario in an isolated 3D map, preserves the prior workspace and raw saved bytes on exit; first-access loading persists the full scenario, which reopens without reseeding.');

console.log(JSON.stringify({status:'passed', checks, scope:'VM execution of extracted application branches with controlled adapters. Does not constitute visual/browser QA or live Pyodide/CDN validation.'}, null, 2));
