const {test}=require('node:test');const assert=require('node:assert/strict');
const fs=require('node:fs');const vm=require('node:vm');
const thermostat=require('../public/mockup/thermostat.js');
/* „Meine Räume“: Lampen wie auf der Raumseite, Heizung nur nach langem Druck, optional ohne rechte Spalte. */
function home(rooms,{lights=[],side,notices=[]}={}){
  const opened=[],toasts=[];
  const model={tablets:[{room:rooms[0],rooms}],rooms:rooms.map(id=>({id,name:id})),lights,players:[],climates:[{id:'climate.a',room:'a',target:21,temperature:20.4,min:5,max:30,step:.5,mode:'heat'}],switches:[],cameras:[]};
  const ui={esc:String,icon:()=>'',state:{view:'home',dialog:null},openDialog:(title,html,type)=>{opened.push(type+':'+title);},toast:t=>toasts.push(t),lightTile:l=>'<button data-action="light" data-id="'+l.id+'">'+l.name+'</button>',climateCard:()=>''};
  const env={WallpanelThermostat:thermostat,document:{getElementById:()=>({})}};vm.runInNewContext(fs.readFileSync('public/panel/home.js','utf8'),env);
  const ctx={ui,model:()=>model,config:()=>({home:{main:'rooms',side}}),dashboard:()=>({}),display:String,notices:()=>notices};
  return {ui:env.WallpanelHome.create(ctx),opened,toasts};
}
test('Jede Lampe bekommt ihre Kachel, der Raumname fällt dort weg',()=>{
  const html=home(['a'],{lights:[{id:'light.1',name:'a Decke',room:'a'},{id:'light.2',name:'Stehlampe',room:'a'}]}).ui.main('rooms');
  assert.match(html,/data-id="light\.1">Decke</);assert.match(html,/data-id="light\.2">Stehlampe</);
});
test('Heizung lässt sich auf der Startseite nicht versehentlich verstellen',()=>{
  const e=home(['a']),html=e.ui.main('rooms');
  assert.match(html,/data-action="home-heat"/);assert.doesNotMatch(html,/data-thermostat|home-temp-button/);
  e.ui.action('home-heat','climate.a');assert.equal(e.opened.length,0);assert.equal(e.toasts.length,1);
  e.ui.action('home-heat-open','climate.a');assert.equal(e.opened.join(),'home-heat:Heizung · a');
});
test('Räume ohne Geräte werden schmal und sagen das',()=>{
  const html=home(['a','b']).ui.main('rooms');
  assert.equal(html.match(/is-bare/g).length,1);assert.match(html,/Noch keine Geräte/);
});
test('Rechte Spalte fällt nur auf Wunsch und erst ab vier Räumen weg',()=>{
  assert.equal(home(['a','b','c','d'],{side:'hide'}).ui.wide(),true);
  assert.equal(home(['a','b','c'],{side:'hide'}).ui.wide(),false);
  assert.equal(home(['a','b','c','d']).ui.wide(),false);
});
test('Kachel „Hinweise“ zeigt die neueste Meldung und öffnet den Posteingang',()=>{
  const html=home(['a'],{notices:[{title:'Fenster',message:'Offen'},{title:'Alt',message:'x'}]}).ui.tile('notices');
  assert.match(html,/data-action="inbox-open"/);assert.match(html,/HINWEISE · 2/);assert.match(html,/Fenster/);assert.doesNotMatch(html,/Alt/);
});
