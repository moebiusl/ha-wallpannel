const {test}=require('node:test');const assert=require('node:assert/strict');
const dial=require('../public/mockup/thermostat');
const {validateEntityService}=require('../src/entity-service');
const {climateLimits}=require('../src/climate-limits');
const {mergeHouseSettings,defaultHouseSettings}=require('../src/house-settings');
const {buildHouseOverview}=require('../src/house-overview');
test('Rastpunkte ziehen nahe Werte an, sonst gilt das Raster',()=>{
 assert.equal(dial.snap(19.7,5,30,.5,[18,20]),20);assert.equal(dial.snap(18.3,5,30,.5,[18,20]),18);
 assert.equal(dial.snap(19.5,5,30,.5,[18,20]),19.5);assert.equal(dial.snap(21,5,30,.5,[18,20]),21);
 assert.equal(dial.snap(20.2,5,30,.5,[]),20);assert.equal(dial.snap(40,5,30,.5,[18]),30);
 assert.deepEqual(dial.parseSnaps('18,20,,x'),[18,20]);
});
test('Rastpunkte außerhalb der Gerätegrenzen werden ignoriert',()=>{assert.equal(dial.snap(10.2,12,30,.5,[10]),12);});
test('Grenzen werden auf 5 bis 30 Grad gekappt (Gerät meldet 300)',()=>{
 assert.deepEqual(dial.limits(5,300),{min:5,max:30});assert.deepEqual(dial.limits(0,undefined),{min:5,max:30});
 assert.deepEqual(dial.limits(7,28),{min:7,max:28});assert.deepEqual(dial.limits(35,10),{min:5,max:30});
 assert.deepEqual(climateLimits(5,300),{min:5,max:30});assert.deepEqual(climateLimits(null,NaN),{min:5,max:30});
});
test('Server lehnt unmögliche Solltemperaturen ab',()=>{
 assert.deepEqual(validateEntityService('climate.bad','set_temperature',{temperature:21.5}),{temperature:21.5});
 for(const t of [300,36,-1,3])assert.throws(()=>validateEntityService('climate.bad','set_temperature',{temperature:t}),/Solltemperatur/);
});
test('Hausübersicht kappt auch gemeldete Grenzen',()=>{
 const o=buildHouseOverview([{entityId:'climate.a',name:'A',domain:'climate',areaId:'r',state:'heat',attributes:{temperature:20,current_temperature:19,min_temp:5,max_temp:300}}],[{area_id:'r',name:'Raum'}]);
 assert.equal(o.climates[0].max,30);
});
test('Heizungseinstellungen werden geprüft und bereinigt',()=>{
 const base=defaultHouseSettings();assert.equal(base.heating.style,'dial');assert.deepEqual(base.heating.snaps,[18,20,22]);
 let h=mergeHouseSettings(base,{heating:{style:'slider',snaps:[22,18.2,18,300,'x',4,20,18.5,19,19.5,21,21.5]}}).heating;
 assert.equal(h.style,'slider');assert.deepEqual(h.snaps,[18,18.5,19,19.5,20,21]);
 assert.equal(mergeHouseSettings(base,{heating:{style:'kaputt'}}).heating.style,'dial');
 assert.deepEqual(mergeHouseSettings(base,{heating:{snaps:[]}}).heating.snaps,[]);
 assert.deepEqual(mergeHouseSettings(base,{prices:{grid:1}}).heating,base.heating);
});
