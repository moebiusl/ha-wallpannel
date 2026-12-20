const {test}=require('node:test'),assert=require('node:assert/strict');
require('ts-node/register');
const {buildPrinters,buildCars}=require('../src/geraete'),{discoverHaCameras}=require('../src/ha-discovery');
const entities=[],states=[];
function add(platform,id,key,state,attributes={},device='p',unique=key){entities.push({entity_id:id,platform,translation_key:key,device_id:device,unique_id:unique});states.push({entity_id:id,state,attributes});}
add('bambu_lab','sensor.status','print_status','running',{},'p','SER_print_status');
add('bambu_lab','sensor.rest','remaining_time','0.9',{unit_of_measurement:'h'});
add('bambu_lab','camera.kamera','camera','streaming');
add('bambu_lab','switch.kamera','camera','on');
add('bambu_lab','sensor.slot2','tray','PETG',{slot:2,color:'#C52E79FF',active:true},'ams','P1S_SER_AMS_1_tray_2');
add('bambu_lab','sensor.slot1','tray','x',{slot:1,empty:true},'ams','P1S_SER_AMS_1_tray_1');
add('skoda','binary_sensor.schloss',null,'on',{device_class:'lock'},'c');
add('skoda','sensor.tank','fuel_level','100',{},'c');
add('skoda','binary_sensor.fenster','windows','unknown',{},'c');
const devices=[{id:'p',name:'P1S_01P00D682203654'},{id:'c',name:'Octavia'}];
test('Drucker: Restzeit in Stunden, AMS-Fächer sortiert, nur die echte Kamera',()=>{
  const [p]=buildPrinters(states,devices,entities,1000);
  assert.equal(p.name,'3D-Drucker');assert.equal(p.active,true);assert.equal(p.remainingMin,54);assert.equal(p.endsAt,1000+54*60000);
  assert.equal(p.cameraEntityId,'camera.kamera');
  assert.deepEqual(p.spools.map(s=>[s.slot,s.name,s.color,s.active]),[[1,'Leer','',false],[2,'PETG','#C52E79',true]]);
});
test('Auto: Schloss „on“ heißt nicht verriegelt, unbekannt bleibt unbekannt',()=>{
  const [c]=buildCars(states,devices,entities);
  assert.equal(c.locked,false);assert.equal(c.windowsOpen,null);assert.equal(c.fuel,100);assert.equal(c.range,null);
});
test('Die Druckerkamera steht nicht bei den Kameras ums Haus',()=>{
  const list=discoverHaCameras([{entity_id:'camera.kamera',state:'streaming',attributes:{}}],{floors:[],areas:[],devices:[],entities});
  assert.equal(list.length,0);
});
