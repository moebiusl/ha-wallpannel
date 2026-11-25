const {test}=require('node:test');
const assert=require('node:assert/strict');
const {findScenePairs,isSceneActive,parseSceneTargets}=require('../src/scene-pairs.ts');
const {findMeterActions,parseMeterValue}=require('../src/meters.ts');
const {findWaterMeter,findFlowSensor}=require('../src/energy-utilities.ts');
const {latestTime}=require('../src/boiler.ts');

const s=(entity_id,state,name,attributes={})=>({entity_id,state,attributes:{friendly_name:name,...attributes}});

test('Szenen-Paare: „X“ und „X ENDE“, aber kein Wort, das nur auf „ende“ endet',()=>{
  const pairs=findScenePairs([s('scene.hof','','Hof Kompl.'),s('scene.hof_ende','','Hof Kompl. ENDE'),s('scene.kino','','Kino'),s('scene.kinoende','','KinoENDE'),s('scene.woch','','Woch'),s('scene.we','','Wochenende'),s('scene.allein_ende','','Allein ENDE')]);
  assert.deepEqual(pairs.map(p=>p.base).sort(),['scene.hof','scene.kino']);
});

test('Szene gilt nach den echten Zuständen als aktiv oder beendet',()=>{
  const pair={base:'scene.a',end:'scene.b'};
  const base=parseSceneTargets({entities:{'light.1':{state:'on'},'light.2':'on'}}),end=parseSceneTargets({entities:{'light.1':false,'light.2':{state:'off'}}});
  const states=(one,two,startedLast=true)=>new Map([s('scene.a',startedLast?'2026-11-25T10:00:00Z':'2026-11-25T08:00:00Z'),s('scene.b','2026-11-25T09:00:00Z'),s('light.1',one),s('light.2',two)].map(x=>[x.entity_id,x]));
  assert.equal(isSceneActive(pair,states('on','on',false),base,end),true,'von Hand genauso geschaltet');
  assert.equal(isSceneActive(pair,states('off','off'),base,end),false,'anders beendet');
  assert.equal(isSceneActive(pair,states('on','off'),base,end),true,'gestartet, noch teilweise an');
  assert.equal(isSceneActive(pair,states('on','off',false),base,end),false,'beendet, nur eine Lampe von Hand an');
  const noConfig=new Map([s('scene.a','2026-11-25T10:00:00Z','',{entity_id:['light.1']}),s('scene.b','unknown'),s('light.1','on')].map(x=>[x.entity_id,x]));
  assert.equal(isSceneActive(pair,noConfig,null,null),true);
});

test('Zähler-Aktionen werden in den HA-Diensten gefunden',()=>{
  const found=findMeterActions([{domain:'esphome',services:{keller_luftung_set_gaszaehlerstand:{fields:{zaehlerstand_m3:{}}},keller_luftung_set_wasserzaehlerstand:{fields:{zaehlerstand_m3:{}}},keller_restart:{fields:{}}}}]);
  assert.deepEqual(found.gas,{domain:'esphome',service:'keller_luftung_set_gaszaehlerstand',field:'zaehlerstand_m3'});
  assert.equal(found.water.service,'keller_luftung_set_wasserzaehlerstand');
  assert.deepEqual(findMeterActions([]),{});
  assert.equal(parseMeterValue(21811.17),21811.17);
  for(const bad of [-1,NaN,Infinity,'12',null,1e9]){assert.equal(parseMeterValue(bad),null);}
});

test('Wasserzähler und Durchfluss werden auch ohne Energie-Einstellung erkannt',()=>{
  const states=[s('sensor.keller_wasser_gesamtverbrauch','0.057','Keller Wasser Gesamtverbrauch',{unit_of_measurement:'m³'}),s('sensor.wasser_durchfluss','0','Wasser Durchfluss',{unit_of_measurement:'m³/h'}),s('sensor.gas_durchfluss','0','Gas Durchfluss',{unit_of_measurement:'m³/min'}),s('sensor.wassertank_fuellstand','50','Wassertank',{unit_of_measurement:'%'})];
  assert.equal(findWaterMeter(states),'sensor.keller_wasser_gesamtverbrauch');
  assert.equal(findFlowSensor(states,'water').entity_id,'sensor.wasser_durchfluss');
  assert.equal(findFlowSensor(states,'gas').entity_id,'sensor.gas_durchfluss');
});

test('„Zuletzt an“ nimmt den neuesten Zeitpunkt',()=>{
  assert.equal(latestTime(null,'2026-11-24T08:00:00.000Z','2026-11-25T07:00:00.000Z'),'2026-11-25T07:00:00.000Z');
  assert.equal(latestTime(null,null),null);
});
