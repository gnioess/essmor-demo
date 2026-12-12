/* Verify the delivered wood-stock scenario using the actual generated data,
 * geometry, placement and transfer functions. No browser, canvas, WebGL or
 * performance measurement is claimed by this controlled execution. */
import assert from 'node:assert/strict';
import {readFileSync, writeFileSync} from 'node:fs';
import {dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import vm from 'node:vm';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const warehouse = readFileSync(resolve(root, 'public/demos/almacen.html'), 'utf8');
const canonical = JSON.parse(readFileSync(resolve(here, 'data/demo.json'), 'utf8'));
const checks = [];
let assertions = 0;
function check(condition, message) {assertions++;assert(condition, message);}
function close(actual, expected, message, tolerance = 1e-6) {
  assertions++;
  assert(Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance,
    `${message}: ${actual} != ${expected}`);
}
function jsonDeclaration(name) {
  const line = warehouse.split('\n').find(value => value.startsWith(`const ${name}=`));
  check(!!line, `Missing embedded declaration ${name}`);
  return JSON.parse(line.slice(`const ${name}=`.length).replace(/;\s*$/, ''));
}
// Let the JS parser identify a complete function; braces inside strings,
// templates and regular expressions must not terminate a source slice.
function functionSource(name) {
  const start = warehouse.lastIndexOf(`function ${name}(`);
  check(start >= 0, `Missing application function ${name}`);
  let end = warehouse.indexOf('}', start);
  while (end >= 0) {
    const candidate = warehouse.slice(start, end + 1);
    try {new vm.Script(`(${candidate})`);return candidate;} catch {}
    end = warehouse.indexOf('}', end + 1);
  }
  throw Error(`Incomplete application function ${name}`);
}
function loadFunctions(context, names) {
  vm.runInContext("'use strict';\n"+names.map(functionSource).join('\n'), context);
}
function classSource(name) {
  const start = warehouse.indexOf(`class ${name} {`);
  check(start >= 0, `Missing application geometry class ${name}`);
  let end = warehouse.indexOf('}', start);
  while (end >= 0) {
    const candidate = warehouse.slice(start,end+1);
    try {new vm.Script(`(${candidate})`);return candidate;} catch {}
    end = warehouse.indexOf('}',end+1);
  }
  throw Error(`Incomplete geometry class ${name}`);
}
const clone = value => JSON.parse(JSON.stringify(value));
const scenario = jsonDeclaration('INCLUDED_WOOD_DEMO');
const base = jsonDeclaration('BASE_TABLE');
const info = jsonDeclaration('INCLUDED_BASE_INFO');
const naveMap=JSON.parse(warehouse.match(/const NAVE_MAP\s*=\s*(\{[^\n]*\});/)[1]);
check(scenario.synthetic === true, 'The physical stock scenario must be labelled synthetic.');
check(typeof scenario.id === 'string' && scenario.id.length > 0, 'Scenario identity required.');
check(scenario.version != null, 'Scenario version required.');
check(Array.isArray(scenario.assumptions) && scenario.assumptions.length > 0,
  'The layout assumptions must accompany the demonstration.');

const derived = spawnSync('python3', ['-c', 'import json; from derive_warehouse import derive_demo; print(json.dumps(derive_demo(), ensure_ascii=False, separators=(",", ":")))'],
  {cwd:here, encoding:'utf8', maxBuffer:10 * 1024 * 1024});
check(derived.status === 0, `Scenario source failed: ${derived.stderr}`);
assert.deepEqual(scenario, JSON.parse(derived.stdout));assertions++;
checks.push('The embedded scenario equals its reproducible Python source and explicitly identifies synthetic data and layout assumptions.');

const columns = Object.fromEntries(base[0].map((name, index) => [name, index]));
const inventory = new Map(base.slice(1).map(row => [String(row[columns.CODIGO]), {
  code:String(row[columns.CODIGO]), desc:String(row[columns.DESCRIPCION]),
  kg:row[columns['KG STOCK']], un:row[columns['Total stock']],
  factor:row[columns.FACTOR], machine:row[columns.MAQUINA],
  quality:row[columns.CALIDAD], family:row[columns['Clasificación Prod.3']],
}]));
const canonicalRows = new Map(canonical.KAN.rows.map(row => {
  const item = Object.fromEntries(canonical.KAN.cols.map((name, index) => [name, row[index]]));
  return [String(item.c), item];
}));
check(inventory.size === 162 && inventory.size === canonicalRows.size, 'Exactly 162 canonical wood SKU are retained.');
let totalKg = 0, totalUnits = 0, positive = 0, zero = 0;
for (const [code, item] of inventory) {
  const original = canonicalRows.get(code);
  check(!!original, `${code}: not present in canonical inventory`);
  check(item.desc === original.d && item.machine === original.m, `${code}: wood description or production machine changed`);
  close(item.factor, original.fx, `${code}: original kg/unit factor`);
  close(item.kg, original.su * original.fx, `${code}: stock kg reconciles with units`);
  close(item.un, original.su, `${code}: unit stock`);
  close(original.b03 + original.b66 + original.bot, original.su, `${code}: source stock channels`);
  check(!/acero|aluminio|galvaniz|perfil tubular|tubo metal/i.test(item.desc), `${code}: unexpected non-wood material`);
  totalKg += item.kg;totalUnits += item.un;
  if (item.kg > 1e-6) positive++;else zero++;
}
close(totalKg, 817989.43, 'Canonical total stock kg');
close(totalUnits, 92619, 'Canonical total units');
check(positive === 117 && zero === 45, '117 SKU with stock and 45 zero-stock SKU');
check(info.sourceRows === 162, 'Embedded provenance count');
checks.push('All 162 wood descriptions, machines, factors, stock channels and stock quantities reconcile with canonical operations data: 117 positive-stock SKU and 45 zero-stock SKU.');

const context = vm.createContext({
  console, structuredClone, clone, Number, Math, Date, Map, Set, Intl,
  layout:clone(scenario.layout), EPS:1e-6, MAX_SLOTS:60,
  INCLUDED_WOOD_DEMO:clone(scenario), INCLUDED_BASE_INFO:clone(info),
  document:{querySelectorAll:()=>[]},
});
loadFunctions(context, ['defaultPatioPlan', 'emptyLayout', 'getPatioPlan',
  'validatePatioPlan', 'patioZones', 'patioAisle', 'patioMetrics', 'geometryAreas', 'patioPlacement',
  'isExtKey', 'profileInfo', 'roundRectPoints', 'makeSection']);

const plan = context.validatePatioPlan(clone(scenario.layout.patioPlan), scenario.layout.dimensions.patio);
check(plan.version === 2 && plan.splitAxis === 'x', 'The demo patio has two lateral storage areas and an intervening transverse aisle.');
const areas = clone(context.geometryAreas());
const expected = {
  n1:{x:86,z:-37,l:52,d:38}, n2:{x:86,z:9,l:52,d:42},
  n3:{x:139,z:-34,l:42,d:44}, am:{x:139,z:12,l:42,d:36},
  patio:{x:110,z:50,l:100,d:26}, ox:{x:182,z:56,l:22,d:18},
};
function rectangle(area) {return {x0:area.x-area.l/2,x1:area.x+area.l/2,z0:area.z-area.d/2,z1:area.z+area.d/2};}
function overlaps(a,b) {return Math.min(a.x1,b.x1)-Math.max(a.x0,b.x0)>1e-6 && Math.min(a.z1,b.z1)-Math.max(a.z0,b.z0)>1e-6;}
for (const [key, values] of Object.entries(expected)) {
  check(!!areas[key], `Missing plant area ${key}`);
  for (const field of ['x','z','l','d']) close(areas[key][field], values[field], `${key}: plant ${field}`);
  check(areas[key].l > 0 && areas[key].d > 0, `${key}: positive dimensions`);
}
for (const [i,a] of Object.keys(expected).entries()) for (const b of Object.keys(expected).slice(i+1)) {
  check(!overlaps(rectangle(areas[a]), rectangle(areas[b])), `${a}/${b}: physical areas overlap`);
}
close(rectangle(areas.n2).z0-rectangle(areas.n1).z1, 6, 'Nave 1 to Nave 2 circulation width');
close(rectangle(areas.am).z0-rectangle(areas.n3).z1, 6, 'Nave 3 to despacho circulation width');
close(rectangle(areas.patio).z0-Math.max(rectangle(areas.am).z1,rectangle(areas.n2).z1), 7, 'South circulation width');
const zones = clone(context.patioZones(scenario.layout.dimensions.patio, plan));
check(zones.length === 2, 'Exactly two patio storage zones');
const zoneRectangles = zones.map(z => ({x0:z.x,x1:z.x+z.l,z0:z.z,z1:z.z+z.d}));
check(!overlaps(zoneRectangles[0],zoneRectangles[1]), 'PC and PH storage areas are separate.');
const actualAisle=clone(context.patioAisle(scenario.layout.dimensions.patio,plan));
assert.deepEqual(actualAisle,{x:52,z:0,l:6,d:26});assertions++;
const aisle = {x0:actualAisle.x,x1:actualAisle.x+actualAisle.l,z0:actualAisle.z,z1:actualAisle.z+actualAisle.d};
close(aisle.x1-aisle.x0, 6, 'Patio transverse circulation width');
for (const [i,rect] of zoneRectangles.entries()) {
  check(!overlaps(rect,aisle), `Patio ${zones[i].id}: storage invades aisle`);
  check(rect.x0>=0 && rect.z0>=0 && rect.x1<=100 && rect.z1<=26, `Patio ${zones[i].id}: storage leaves boundary`);
}
const badPlan = clone(plan);badPlan.upper.largo = plan.aisle.start + .5;
assert.throws(()=>context.validatePatioPlan(badPlan, scenario.layout.dimensions.patio));assertions++;
const legacyPlan = {version:1,upper:{x:17.76,largo:23.04,fondo:7.26},lower:{x:2.4,largo:43.2,fondo:7.26},aisle:{start:7.26,width:7.48}};
const restoredLegacyPlan = context.validatePatioPlan(legacyPlan,{largo:48,ancho:22});
check(restoredLegacyPlan.version === 1, 'Existing horizontal patio plans remain supported.');
checks.push('The six demo footprints match the operations plant, do not overlap, retain the 6 m and 7 m circulation strips, and support both the new lateral patio and legacy horizontal plans.');

const allocations = scenario.layout.distributions;
check(Array.isArray(allocations) && allocations.length === positive, 'Every positive-stock SKU has a physical allocation.');
check(Object.keys(scenario.layout.capacities).length === 0, 'No engineering storage load capacity is inferred from drawing dimensions.');
const codes = new Set(), bySlot = new Map();
let allocatedKg=0;
for (const distribution of allocations) {
  const item = inventory.get(String(distribution.code));
  check(!!item && item.kg>0 && !codes.has(item.code), 'One distribution per positive-stock SKU');codes.add(item.code);
  check(Array.isArray(distribution.allocations) && distribution.allocations.length>0, `${item.code}: missing allocation`);
  const usedSlots = new Set();let sum=0;
  for (const allocation of distribution.allocations) {
    const match = /^([12][CH])([1-9]\d*)$/.exec(allocation.slot);
    check((match && +match[2]<=scenario.layout.counts[match[1]]) || ['1G','2G','3G','PC','PH','OX','AM'].includes(allocation.slot), `${item.code}: invalid slot`);
    check(!usedSlots.has(allocation.slot) && allocation.kg>0 && Number.isFinite(allocation.kg), `${item.code}: invalid or duplicate allocation`);
    usedSlots.add(allocation.slot);
    if(item.machine==='LA1') check(['3G','AM'].includes(allocation.slot),`${item.code}: laminated beams remain under cover`);
    if(allocation.slot==='PH') check(/impregnad/i.test(item.desc),`${item.code}: PH contains impregnated wood`);
    if(/^1[CH]/.test(allocation.slot)) check(['CP1','CP2'].includes(item.machine),`${item.code}: Nave 1 follows the cepillado process`);
    if(/^2[CH]/.test(allocation.slot)) check(['MO1','MO2','FJ1','RE1'].includes(item.machine),`${item.code}: Nave 2 follows the remanufacture process`);
    close(allocation.kg/item.factor, Math.round(allocation.kg/item.factor), `${item.code}: physical units must remain whole pieces`, 1e-5);
    const list = bySlot.get(allocation.slot)||[];list.push({...item,amount:allocation.kg,physicalSlot:allocation.slot});bySlot.set(allocation.slot,list);
    sum+=allocation.kg;
  }
  close(sum,item.kg,`${item.code}: locations conserve SKU stock`);allocatedKg+=sum;
}
close(allocatedKg,totalKg,'All assigned kg reconcile with system stock');
check(!bySlot.has('OX'), 'The quality hold area remains empty without a wood condition diagnosis.');
check(!bySlot.has('PATIO'), 'No demonstration stock remains in a patio with unknown side.');
for (const slot of ['PC','PH','3G','AM']) check((bySlot.get(slot)||[]).length>0, `${slot}: operational area has demo stock`);
const detailMap=new Map(scenario.allocationUnits.map(item=>[String(item.code),item]));
check(detailMap.size===162,'The piece-allocation audit includes zero-stock SKU.');
for(const item of inventory.values()){
  const detail=detailMap.get(item.code);check(!!detail,`${item.code}: missing piece-allocation audit`);
  close(detail.totalUnits,item.un,`${item.code}: audited stock units`);
  close(detail.factorKgPerUnit,item.factor,`${item.code}: audited kg/piece factor`);
  close(detail.allocations.reduce((sum,part)=>sum+part.units,0),item.un,`${item.code}: audited unit balance`);
  close(detail.allocations.reduce((sum,part)=>sum+part.kg,0),item.kg,`${item.code}: audited kg balance`);
  if(item.kg===0)check(detail.allocations.length===0,`${item.code}: zero-stock SKU has no positive allocation`);
}
close(scenario.summary.totalKg,totalKg,'Visible scenario total kg');
close(scenario.summary.totalUnits,totalUnits,'Visible scenario total units');
checks.push('Every positive-stock SKU is assigned exactly once by whole pieces, all kilogram balances reconcile, and the quality-hold area remains empty without an invented condition diagnosis.');

const patioItems = [...(bySlot.get('PC')||[]),...(bySlot.get('PH')||[])];
const placements = clone(context.patioPlacement(patioItems,scenario.layout.dimensions.patio,plan));
check(placements.length===patioItems.length,'Each patio SKU is represented in its own confirmed area.');
const renderedRectangles=[];
for (const item of placements) {
  const zoneIndex=item.slot==='PC'?0:1,zone=zoneRectangles[zoneIndex];
  check(item.zone===zones[zoneIndex].id, `${item.item.code}: rendered in wrong patio side`);
  const rect={x0:item.cx-item.long/2,x1:item.cx+item.long/2,z0:item.cz-item.cross/2,z1:item.cz+item.cross/2};
  check(rect.x0>=zone.x0-1e-6 && rect.x1<=zone.x1+1e-6 && rect.z0>=zone.z0-1e-6 && rect.z1<=zone.z1+1e-6, `${item.item.code}: wood package exceeds storage zone`);
  check(!overlaps(rect,aisle), `${item.item.code}: wood package invades circulation aisle`);
  for (const before of renderedRectangles) check(!overlaps(before,rect), `${item.item.code}: wood package overlaps another SKU`);
  renderedRectangles.push(rect);
}
for (const item of inventory.values()) {
  const profile=context.profileInfo(item),section=context.makeSection(profile,1,.5);
  check(['round','beam','tongue','moulding','board'].includes(profile.kind), `${item.code}: unknown wood profile`);
  check(Array.isArray(section.out) && section.out.length>=4 && !section.inside, `${item.code}: wood solid section`);
  check(section.out.every(point=>point.every(Number.isFinite)), `${item.code}: invalid profile vertex`);
}
checks.push('Actual patio placement keeps every drawn package within its assigned zone and clear of the aisle; all canonical products use solid wood profiles.');

// Build the actual numeric mesh scene with a renderer adapter that records its
// output. This executes the application geometry but does not rasterize pixels.
Object.assign(context,{
  NAVE_MAP:naveMap,
  EXT:{OX:{key:'ox',name:'Control de calidad'},AM:{key:'am',name:'Bodega y despacho'}},
  GENERAL:{'1G':'Nave 1','2G':'Nave 2','3G':'Nave 3'},
  MACHINES:['PO1','CP2','CP1','MO1','MO2','FJ1','RE1','LA1','DI1'],
  COUNT_AREAS:['n1','n2','pc','ph','ox','am','n3','legacy'],
  state:{rows:[...inventory.values()].map(item=>({codigo:item.code,desc:item.desc,maquina:item.machine,kg_stock:item.kg,un_stock:item.un,factor:item.factor}))},
  inventory:[],projection:null,selected:'1C1',bundleIndex:new Map(),focusedBundle:null,sceneBuilds:0,
  colorMode:'machine',colors:Object.fromEntries([...new Set([...inventory.values()].map(item=>item.machine))].map(machine=>[machine,'#c8a274'])),
  n:value=>new Intl.NumberFormat('es-CL',{maximumFractionDigits:1}).format(value),matches:()=>true,
});
const headerStart=warehouse.indexOf('const HEADER_ALIASES = {'),headerEnd=warehouse.indexOf('\n\nfunction normHeader',headerStart);
check(headerStart>=0 && headerEnd>headerStart,'Actual table-header parser definitions present.');
vm.runInContext(warehouse.slice(headerStart,headerEnd),context);
loadFunctions(context,['normHeader','numberCL','fabDate','baseStats','splitDatabase','parseTable','validateRows','sourceRow173','sourceKey173',
  'slots','patioSlot16','isOx','isGeneral','isExteriorSlot','extSlot','allSlots',
  'validSlot','distFor','aggregate','project','slotTotal','reviewCount','getColor',
  'validDate','safeActor','safeId','validPhysCount','validatedPlantModel','validatedLayout',
  'patioItems16','exposedHorizontalEdges','coveredPlacement','rebuildScene']);
const importedLayout=clone(scenario.layout);
importedLayout.demoScenario={id:scenario.id,version:scenario.version,stockKey:'qa-stock',edited:true};
importedLayout.importedBackup=true;
const validated=context.validatedLayout(importedLayout);
assert.deepEqual(clone(validated.plantModel),scenario.layout.plantModel);assertions++;
assert.deepEqual(clone(validated.demoScenario),importedLayout.demoScenario);assertions++;
check(validated.importedBackup===true,'Explicit backup ownership survives actual layout validation.');
assert.deepEqual(clone(validated.distributions),scenario.layout.distributions);assertions++;
const overlapping=clone(importedLayout);overlapping.plantModel.positions.n1.x=139;overlapping.plantModel.positions.n1.z=-34;
assert.throws(()=>context.validatedLayout(overlapping));assertions++;
const invading=clone(importedLayout);invading.plantModel.positions.n1.x+=1;
assert.throws(()=>context.validatedLayout(invading));assertions++;
const oversized=clone(importedLayout);oversized.plantModel.interiorAisleWidth=100;
assert.throws(()=>context.validatedLayout(oversized));assertions++;
const legacyLayout=clone(importedLayout);delete legacyLayout.plantModel;delete legacyLayout.demoScenario;
legacyLayout.dimensions.patio={largo:48,ancho:22};legacyLayout.patioPlan=legacyPlan;
const validatedLegacy=context.validatedLayout(legacyLayout);
check(!validatedLegacy.plantModel && validatedLegacy.patioPlan.version===1,'A prior imported layout retains its legacy geometry.');
context.layout=validatedLegacy;
check(context.isExteriorSlot('3G') && context.isExteriorSlot('AM'),'Legacy stock locations retain their earlier exterior classification.');
context.layout=clone(scenario.layout);
const parsed=context.parseTable(base,{date1904:info.date1904});
check(parsed.rows.length===162 && parsed.omitted===0,'The real import parser keeps all 162 canonical SKU.');
const seeded=context.validateRows(scenario.rows);
check(context.sourceKey173(parsed.rows)===context.sourceKey173(seeded),'Direct demo rows and the real included-table parser give the same inventory.');
context.state.rows=seeded;
context.aggregate();context.projection=context.project();
close(context.projection.total,totalKg,'Projection stock total');
close(context.projection.pending,0,'No stock pending an assigned demo location');
check(context.projection.review===0,'No seeded allocation requires review.');
const outdoorKg=(bySlot.get('PC')||[]).concat(bySlot.get('PH')||[],bySlot.get('OX')||[]).reduce((sum,item)=>sum+item.amount,0);
close(context.projection.patio,outdoorKg,'Only patio and quality-hold allocations count as outdoors');
close(context.projection.placed,totalKg-outdoorKg,'Nave 3 and bodega/despacho count as covered stock');
let builtScene=null;
context.renderer={setScene:(meshes,targets,labels,bounds,stats)=>{builtScene={meshes,targets,labels,bounds,stats};}};
vm.runInContext(classSource('MdMesh'),context);
context.rebuildScene();
check(!!builtScene,'The actual warehouse mesh builder produced a scene.');
check(context.sceneBuilds===1,'One deterministic mesh build');
check(builtScene.stats.boundsErrors.length===0,'No mesh leaves its assigned slot bounds.');
check(builtScene.stats.supportErrors.length===0,'Wood pieces remain supported.');
assert.deepEqual(clone(builtScene.stats.patio.aisle),actualAisle);assertions++;
check(builtScene.stats.bundles===allocations.reduce((sum,item)=>sum+item.allocations.length,0),'Every actual allocation has a numeric 3D bundle.');
for(const mesh of builtScene.meshes){
  check(mesh.bounds.every(Number.isFinite),`${mesh.key}: finite mesh bounds`);
  check(mesh.data.length>0 && mesh.data.every(Number.isFinite),`${mesh.key}: finite mesh vertices`);
}
for(const entry of context.bundleIndex.values()){
  const area=rectangle(areas[entry.area]),rect={x0:entry.bounds[0],x1:entry.bounds[3],z0:entry.bounds[2],z1:entry.bounds[5]};
  check(rect.x0>=area.x0-.01 && rect.x1<=area.x1+.01 && rect.z0>=area.z0-.01 && rect.z1<=area.z1+.01,`${entry.code}: bundle leaves its plant area`);
  check(entry.bounds[1]>=0,`${entry.code}: bundle below warehouse ground plane`);
  if(['n1','n2','n3','am'].includes(entry.area)){
    const a=areas[entry.area],interior={x0:a.x-a.l/2,x1:a.x+a.l/2,z0:a.z-scenario.layout.plantModel.interiorAisleWidth/2,z1:a.z+scenario.layout.plantModel.interiorAisleWidth/2};
    check(!overlaps(rect,interior),`${entry.code}: wood mesh invades the 6 m covered circulation aisle`);
  }
  for(const road of scenario.layout.plantModel.aisles)check(!overlaps(rect,rectangle(road)),`${entry.code}: wood mesh invades the ${road.id} circulation route`);
}
checks.push('The actual numeric 3D scene builds with finite vertices and supported wood bundles inside their slots and clear of every circulation route; backup geometry/ownership survives validation, and covered/exterior totals preserve both modern and legacy semantics.');

// The seven-area interface must expose one control for each destination. In
// particular, Nave 3 must not occur once in the main cards and again in extras.
const areaStart=warehouse.indexOf('const AREA16={'),areaEnd=warehouse.indexOf('let area16Selected=',areaStart);
check(areaStart>=0 && areaEnd>areaStart,'The seven-area interface declarations are present.');
vm.runInContext(warehouse.slice(areaStart,areaEnd),context);
Object.assign(context,{
  requireSession:()=>true,accessSession:{id:'seven-area-ui'},demo:false,transferUnit:'un',transferUnitWeight:1,
  h:value=>String(value??''),ico:()=>'',error:message=>{throw Error(message);},toast:()=>{},
});
loadFunctions(context,['generalFor','area16Key','area16Amounts','area16Units','area16Place','area16Description','area16Context',
  'stockUnitWeight','bulkAssignmentPlan17','bulkFingerprint17','openBulkAssignment17','openDistribution']);
const bulk=context.bulkAssignmentPlan17([...context.projection.items.values()],'in','origin');
check(bulk.unknown===0 && bulk.positive===117,'By-process bulk assignment recognizes every positive-stock wood SKU.');
close(bulk.total,totalKg,'By-process bulk assignment conserves total stock');
const byBulkCode=new Map(bulk.distributions.map(item=>[item.code,item]));
for(const item of inventory.values())if(item.machine==='PO1'&&item.kg>0){
  const assigned=byBulkCode.get(item.code);check(assigned.allocations.length===1 && assigned.allocations[0].slot==='PH',`${item.code}: polines go to Patio Humedal in by-process assignment`);
  close(assigned.allocations[0].kg,item.kg,`${item.code}: all polin stock is conserved`);
}
let capturedModal=null;const modalStop={captured:true};
context.openModal=(title,body,footer)=>{capturedModal={title,body,footer};throw modalStop;};
try{context.openDistribution([...context.projection.items.values()].find(item=>item.kg>0).code);}catch(error){if(error!==modalStop)throw error;}
check(!!capturedModal,'Actual product allocation markup is emitted.');
const ids=[...`${capturedModal.body}${capturedModal.footer}`.matchAll(/\bid="([^"]+)"/g)].map(match=>match[1]);
check(new Set(ids).size===ids.length,'Product allocation form IDs are unique.');
for(const key of ['n1','n2','n3','am','pc','ph','ox']){
  check(ids.filter(id=>id==='ar-card-'+key).length===1,`${key}: one physical-area card`);
  check(ids.filter(id=>id==='ar-amount-'+key).length===1,`${key}: one amount control`);
}
const destinationOptions=[...capturedModal.body.match(/<select id="ar-to">([\s\S]*?)<\/select>/)[1].matchAll(/value="([^"]+)"/g)].map(match=>match[1]);
check(new Set(destinationOptions).size===destinationOptions.length && destinationOptions.filter(value=>value==='n3').length===1,'Move destination options include Nave 3 exactly once.');
const bulkNodes=new Map();context.$=id=>{if(!bulkNodes.has(id))bulkNodes.set(id,{value:id==='as17-bulk-dest'?'origin':'',checked:false,innerHTML:'',textContent:'',disabled:false,classList:{add:()=>{}},addEventListener:()=>{}});return bulkNodes.get(id);};
context.openModal=(title,body,footer)=>{capturedModal={title,body,footer};};
context.openBulkAssignment17('in');
const bulkLabels=[...bulkNodes.get('as17-bulk-rows').innerHTML.matchAll(/<th>([\s\S]*?)<\/th>/g)].map(match=>match[1].replace(/<small>[\s\S]*?<\/small>/g,''));
check(new Set(bulkLabels).size===bulkLabels.length && bulkLabels.length===8,'Bulk preview shows the seven areas and unassigned stock without repeated rows.');
check(bulkLabels.filter(label=>label===context.area16Place('n3')).length===1,'Bulk preview includes Nave 3 exactly once.');
checks.push('Actual product and bulk-allocation markup gives seven unique physical-area controls, one Nave 3 destination and no repeated preview rows; by-process assignment sends all polines to PH without losing stock.');

// Drive the real move dialog handlers through lightweight controls. This
// specifically guards its tonnes-to-kg conversion, which previously depended
// on a stale per-product unit factor.
const moving=[...context.projection.items.values()].find(item=>item.allocations.some(part=>part.kg>2500));
check(!!moving,'A representative stock allocation is available for the transfer contract.');
const from=moving.allocations.find(part=>part.kg>2500).slot;
const to=context.allSlots().find(slot=>/^[12][CH]/.test(slot)&&!moving.allocations.some(part=>part.slot===slot));
const beforeFrom=moving.allocations.find(part=>part.slot===from).kg;
const beforeTo=moving.allocations.find(part=>part.slot===to)?.kg||0;
const controls=new Map();const calls={amount:null,saved:0,checkpoint:0,errors:[]};
const control=id=>{if(!controls.has(id))controls.set(id,{value:'',textContent:'',disabled:false});return controls.get(id);};
Object.assign(context,{
  $:control,requireSession:()=>true,editing:true,accessSession:{id:'wood-move-contract'},
  area16Selected:null,focusArea:'all',nave:1,
  TR_PENDING:'SIN_ASIGNAR',transferUnit:'un',transferUnitWeight:17.3,
  h:value=>String(value),transferPlace:value=>String(value),transferFmt:value=>String(value),
  openModal:(title,body)=>{const match=body.match(/id="ar-exact-qty"[^>]*value="([^"]*)"/);check(!!match,'Tonnes control exists in actual move dialog.');control('ar-exact-qty').value=match[1];},
  closeModal:()=>{},toast:()=>{},error:value=>calls.errors.push(value),
  area16Warnings:()=>[],confirm:()=>true,
  checkpoint:()=>calls.checkpoint++,
  changed:()=>{calls.saved++;context.aggregate();context.projection=context.project();},
  openDistributionAdvanced:()=>{throw Error('The valid seeded stock should not require advanced review.');},
});
loadFunctions(context,['transferRead','area16Input','area16Read','calculateTransfer','setDist','move']);
const realCalculate=context.calculateTransfer;
context.calculateTransfer=args=>{calls.amount=args.amount;return realCalculate(args);};
context.move(moving.code,from,to);
close(calls.amount,beforeFrom,'Initial displayed tonnes convert back to the full source kg');
const snapshotBefore=JSON.stringify(context.layout.distributions);
control('ar-exact-qty').value='1,2,3';control('ar-exact-qty').oninput();
check(control('ar-exact-save').disabled===true,'Malformed tonnes input blocks saving.');
check(JSON.stringify(context.layout.distributions)===snapshotBefore,'Malformed input does not mutate allocations.');
control('ar-exact-qty').value='1,25';control('ar-exact-qty').oninput();
close(calls.amount,1250,'1.25 tonnes means 1250 kg independently of the previous unit factor');
check(control('ar-exact-save').disabled===false,'A valid partial transfer can be confirmed.');
control('ar-exact-save').onclick();
const afterMove=context.projection.items.get(moving.code);
close(afterMove.allocations.find(part=>part.slot===from)?.kg||0,beforeFrom-1250,'Partial transfer debits the exact source');
close(afterMove.allocations.find(part=>part.slot===to)?.kg||0,beforeTo+1250,'Partial transfer credits the exact destination');
close(afterMove.kg,moving.kg,'A physical transfer does not change inventory stock');
close(afterMove.allocations.reduce((sum,part)=>sum+part.kg,0),moving.kg,'A physical transfer conserves all allocated mass');
check(calls.saved===1 && calls.checkpoint===1 && calls.errors.length===0,'One valid transfer records one reversible change.');
checks.push('The actual move-dialog handlers reject malformed input, convert 1.25 tonnes to 1250 kg independently of stale unit settings, and preserve total stock while transferring between exact locations.');

const report = {
  status:'passed', assertions, checks,
  scenario:{id:scenario.id,version:scenario.version,synthetic:true},
  inventory:{skuCount:inventory.size,positiveStockSku:positive,zeroStockSku:zero,totalKg:Number(totalKg.toFixed(6)),totalUnits,assignedKg:Number(allocatedKg.toFixed(6))},
  geometry:{areas:expected,patioZones:zones,patioAisle:aisle,placedPatioSku:placements.length,
    meshes:builtScene.meshes.length,bundles:builtScene.stats.bundles,profiles:builtScene.stats.profiles,
    meshBoundsErrors:builtScene.stats.boundsErrors.length,supportErrors:builtScene.stats.supportErrors.length},
  limitations:['Controlled execution of generated functions; no real browser, canvas, WebGL rendering, touch interaction or FPS measurement.','Dimensions and stock distribution are a demonstration derived from the existing operations model, not a surveyed or certified storage layout.'],
};
const reportIndex=process.argv.indexOf('--report');
if(reportIndex>=0){assert(process.argv[reportIndex+1],'Missing report path');writeFileSync(resolve(process.argv[reportIndex+1]),JSON.stringify(report,null,2)+'\n');}
console.log(JSON.stringify(report,null,2));
