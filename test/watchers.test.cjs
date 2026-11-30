const {test}=require('node:test');const assert=require('node:assert/strict');
const fs=require('node:fs');const os=require('node:os');const path=require('node:path');
const {createApplianceWatch,createWaterWatch,toCubicMetresPerHour,isQuiet}=require('../src/watchers');
const {createHouseSettings,defaultHouseSettings,mergeHouseSettings}=require('../src/house-settings');
const {createDoorbellHistory,DOORBELL_KEEP_MS}=require('../src/doorbell-history');
const {addCosts,compareWeeks,buildUtilityGroups}=require('../src/energy-utilities');
const M=60000,device=(status,endsAt=null)=>({id:'gs',name:'Geschirrspüler',status,endsAt});

test('Fertig-Meldung: genau einmal je Durchlauf, nie beim Start und nicht bei Abbruch',()=>{
 let watch=createApplianceWatch();assert.deepEqual(watch([device('finished')],0),[]);
 watch([device('running',100*M)],1*M);watch([device('unavailable')],2*M);
 assert.equal(watch([device('finished')],99*M).length,1);assert.equal(watch([device('finished')],100*M).length,0);assert.equal(watch([device('ready')],101*M).length,0);
 watch([device('running',200*M)],110*M);assert.equal(watch([device('ready')],150*M).length,0,'Abbruch');
 watch([device('running',200*M)],160*M);assert.equal(watch([device('off')],199*M).length,1,'Ende ohne Fertig-Zustand');
 watch([device('running')],300*M);assert.equal(watch([device('off')],400*M).length,0,'ohne Endzeit nur mit Fertig-Zustand');
});

function run(watch,from,to,flow,total,limit=45){const alarms=[];for(let t=from;t<=to;t+=0.5){const r=watch.sample(t*M,typeof flow==='function'?flow(t):flow,typeof total==='function'?total(t):total,limit);if(r!==null)alarms.push([t,r]);}return alarms;}

test('Wasser-Wächter meldet langes Laufen einmal, kurze Pausen zählen mit, lange Pausen beginnen neu',()=>{
 assert.deepEqual(run(createWaterWatch(),0,120,0.4,100),[[45,45]]);
 assert.deepEqual(run(createWaterWatch(),0,60,t=>t%10<2?0:0.4,100),[[47,45]]);
 assert.deepEqual(run(createWaterWatch(),0,90,t=>t>=30&&t<36?0:0.4,100).map(a=>a[0]),[81]);
 assert.deepEqual(run(createWaterWatch(),0,50,0,t=>100+t*0.001).map(a=>a[1]),[45],'tropfendes Leck nur am Zähler sichtbar');
 assert.deepEqual(run(createWaterWatch(),0,60,null,null),[]);
});

test('Von Hand gesetzter Zählerstand löst nie einen Alarm aus',()=>{
 // Sprung am Zähler und unsinnige Durchfluss-Spitze, wie im echten Verlauf.
 assert.deepEqual(run(createWaterWatch(),0,60,0.4,t=>t<44?100:571587,45),[],'Sprung nach oben');
 assert.deepEqual(run(createWaterWatch(),0,60,t=>t===44?12.4:0.4,100,45),[],'Durchfluss-Spitze');
 const watch=createWaterWatch();run(watch,0,40,0.4,100);watch.manualChange(41*M);
 assert.deepEqual(run(watch,41,60,0.4,100),[]);assert.equal(watch.status(60*M).runningMinutes,null);
 assert.deepEqual(run(watch,61,120,0.4,100).map(a=>a[0]),[106],'danach wieder normal');
});

test('„Ich gieße gerade“ hält den Wächter still',()=>{
 const watch=createWaterWatch();watch.pause(120*M);assert.deepEqual(run(watch,0,100,0.4,100),[]);
 assert.equal(watch.status(50*M).pausedUntil,120*M);assert.equal(watch.status(121*M).pausedUntil,0);
 assert.equal(toCubicMetresPerHour(0.01,'m³/min'),0.6);assert.equal(toCubicMetresPerHour(10,'L/min').toFixed(1),'0.6');
 assert.equal(isQuiet({enabled:true,startHour:21,endHour:7},23),true);assert.equal(isQuiet({enabled:true,startHour:21,endHour:7},7),false);assert.equal(isQuiet({enabled:false,startHour:0,endHour:23},5),false);
});

test('Haus-Einstellungen: anfangs aus, Eingaben werden begrenzt und bleiben gespeichert',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wallpanel-house-'));
 try{
  const file=path.join(dir,'house-settings.json'),store=createHouseSettings(file);
  assert.equal(store.get().appliances.enabled,false);assert.equal(store.get().water.enabled,false);
  store.update({water:{enabled:true,minutes:7,mode:'laut',tablets:['a','a',5]},prices:{grid:0.32,gas:-1,water:'3'}});
  const saved=createHouseSettings(file).get();
  assert.equal(saved.water.enabled,true);assert.equal(saved.water.minutes,45);assert.equal(saved.water.mode,'gong');assert.deepEqual(saved.water.tablets,['a']);
  assert.equal(saved.prices.grid,0.32);assert.equal(saved.prices.gas,0);assert.equal(saved.prices.water,0);
  assert.deepEqual(saved.appliances,defaultHouseSettings().appliances);
  assert.deepEqual(mergeHouseSettings(saved,null),saved);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('Klingel-Verlauf: Bild speichern, nach 7 Tagen löschen, keine fremden Pfade',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wallpanel-ring-'));let now=1800000000000;
 try{
  const history=createDoorbellHistory(path.join(dir,'doorbell'),()=>now);
  const first=history.add();assert.equal(history.setImage(first,Buffer.from('x'),'image/jpeg'),true);
  assert.equal(history.setImage(first,Buffer.from('<svg/>'),'image/svg+xml'),false);assert.equal(history.setImage('../1',Buffer.from('x'),'image/jpeg'),false);
  assert.equal(history.image('../../etc/passwd'),null);assert.equal(history.remove('..'),false);
  now+=1000;const second=history.add();assert.deepEqual(history.list().map(e=>[e.id,e.image]),[[second,false],[first,true]]);
  now+=DOORBELL_KEEP_MS-500;assert.deepEqual(history.list().map(e=>e.id),[second]);
  assert.equal(history.setImage(first,Buffer.from('x'),'image/jpeg'),false);assert.equal(history.clear(),1);assert.deepEqual(history.list(),[]);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('Kosten und Wochenvergleich; mit Messfehler kein Vergleich',()=>{
 const day=Date.UTC(2026,10,19),D=86400000,H=3600000;
 const buckets=Array.from({length:15},(_,i)=>({start:day-(14-i)*D-H,change:i<7?2:i<14?3:1}));
 assert.deepEqual(compareWeeks(buckets,[],day),{last:21,previous:14});
 assert.equal(compareWeeks(buckets,[{start:day-3*D-H,change:900}],day),null);assert.equal(compareWeeks(buckets.slice(8),[],day),null);
 const groups=buildUtilityGroups([{kind:'gas',statIds:['sensor.g']}],{'sensor.g':buckets},()=>({state:'10',attributes:{unit_of_measurement:'m³'}}),day);
 const [g]=addCosts(groups,{grid:0,gas:0.1,gasFactor:10,water:0});
 const by=Object.fromEntries(g.metrics.map(m=>[m.id.split(':').pop(),m]));
 assert.equal(by.yesterday.cost,'3,00 €');assert.equal(by.meter.cost,undefined);
 assert.equal(g.compare,'Die letzten 7 vollen Tage: 21,00 m³ (21,00 €) · 50 % mehr als in der Woche davor');
 const [free]=addCosts(groups,{grid:0,gas:0,gasFactor:10,water:0});assert.equal(free.metrics[0].cost,undefined);assert.doesNotMatch(free.compare,/€/);
});

test('Haus-Einstellungen: Timer-Personen werden geprüft und übernommen, ohne Angabe bleibt die Liste',()=>{
 const base=defaultHouseSettings();assert.deepEqual(base.timer.people,[]);
 const one=mergeHouseSettings(base,{timer:{people:[' Anna ','Ben','anna']}});assert.deepEqual(one.timer.people,['Anna','Ben']);
 assert.deepEqual(mergeHouseSettings(one,{prices:{grid:0.3}}).timer.people,['Anna','Ben'],'anderer Abschnitt lässt Personen unberührt');
 assert.deepEqual(mergeHouseSettings(one,{timer:{people:'x'}}).timer.people,['Anna','Ben']);
 assert.deepEqual(mergeHouseSettings(one,{timer:{people:[]}}).timer.people,[],'leere Liste ist erlaubt');
});
