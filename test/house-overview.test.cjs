const {test}=require('node:test');const assert=require('node:assert/strict');
const {buildHouseOverview,parseHouseTemperature,planHouseHeating}=require('../src/house-overview');
const areas=[{area_id:'k1',name:'Kinderzimmer 1'},{area_id:'bad',name:'Bad'},{area_id:'x',name:'#Technik'}];
const e=(entityId,state,areaId='k1',attributes={},deviceClass)=>({entityId,name:entityId,domain:entityId.split('.')[0],state,areaId,attributes,deviceClass});
const heat=(id,state,temperature,extra={})=>e('climate.'+id,state,'k1',{temperature,current_temperature:20,min_temp:5,max_temp:30,target_temp_step:0.5,...extra});

test('Übersicht zählt nur eingeschaltete Lampen sichtbarer Räume',()=>{
 const o=buildHouseOverview([e('light.a','on'),e('light.b','off','bad'),e('light.c','on','x'),e('light.d','on',null),e('light.e','unavailable'),
  e('media_player.m','playing','bad',{media_title:'Radio'}),e('media_player.n','idle'),
  e('binary_sensor.f','on','bad',{},'window'),e('binary_sensor.g','on','bad',{},'motion'),e('binary_sensor.h','off','bad',{},'door')],areas);
 assert.deepEqual(o.lights.map(x=>x.id),['light.a']);assert.equal(o.lightCount,3);
 assert.deepEqual(o.playing,[{id:'media_player.m',name:'media_player.m',room:'Bad',title:'Radio'}]);
 assert.deepEqual(o.openings,[{name:'binary_sensor.f',room:'Bad'}]);
});

test('Sammel-Temperatur stellt nur heizende Geräte um, passt Grenzen und Schritte an',()=>{
 const o=buildHouseOverview([heat('a','heat',21),heat('aus','off',21),heat('kuehl','cool',21),heat('b','auto',22,{min_temp:18}),heat('schon','heat',17),heat('grob','heat',21,{target_temp_step:1}),heat('weg','unavailable',21)],areas);
 const plan=planHouseHeating(o.climates,17);
 const target=id=>plan.find(p=>p.ids.includes('climate.'+id))?.temperature;
 assert.equal(target('a'),17);assert.equal(target('b'),18);assert.equal(target('grob'),17);
 for(const id of ['aus','kuehl','schon','weg'])assert.equal(target(id),undefined,id);
 assert.equal(planHouseHeating(o.climates,17.5).find(p=>p.ids.includes('climate.grob')).temperature,18);
});

test('„Wir gehen“ stellt keine Heizung höher',()=>{
 const o=buildHouseOverview([heat('warm','heat',21),heat('kuehl','heat',15),heat('min','heat',16,{min_temp:18})],areas);
 assert.deepEqual(planHouseHeating(o.climates,17,true),[{temperature:17,ids:['climate.warm']}]);
 assert.equal(planHouseHeating(o.climates,17).reduce((n,p)=>n+p.ids.length,0),3);
});

test('Temperatur vom Tablet wird geprüft',()=>{
 assert.equal(parseHouseTemperature(17.5),17.5);
 for(const bad of [4,26,NaN,Infinity,'17',null,undefined])assert.equal(parseHouseTemperature(bad),null);
});
