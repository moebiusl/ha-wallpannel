const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const vm=require('node:vm');
function list(tablets,extra={}){
  const env={window:{WallpanelSlider:{html:()=>''}},Date};vm.runInNewContext(fs.readFileSync('public/panel/tablets.js','utf8'),env);
  const ctx={ui:{esc:v=>String(v).replace(/</g,'&lt;')},tablets:()=>tablets,admin:true,loaded:()=>true,failed:()=>false,roomName:id=>({a:'Küche',b:'Flur'})[id]||'',...extra};
  return env.window.createWallpanelTablets(ctx).list();
}
const own={id:'this',name:'Dieses iPad',online:true,rooms:[]};
test('Verwaltung zählt das eigene Gerät nicht und stellt den Hauptraum nach vorn',()=>{
  const html=list([own,{id:'t1',name:'<Flur>',online:true,room:'b',rooms:['a','b'],soundState:'ready',device:'iPad'}]);
  assert.match(html,/1 von 1 online/);assert.match(html,/Flur · Küche/);assert.match(html,/&lt;Flur>/);assert.doesNotMatch(html,/Dieses iPad/);
});
test('Offline-iPads bieten weder Identifizieren noch Neu laden',()=>{
  const html=list([own,{id:'t2',name:'Alt',online:false,rooms:[],seenText:'zuletzt vor 3 Tagen'}]);
  assert.doesNotMatch(html,/data-action="identify"|data-action="reload-tablet"/);assert.match(html,/data-action="tablet-remove"/);
});
test('Verwaltung meldet sich nicht als Wand-iPad an',()=>{
  const js=fs.readFileSync('public/panel/live.js','utf8');
  const start=js.indexOf('function startAdmin(){'),body=js.slice(start,js.indexOf('function attach(api){',start));
  assert.ok(start>0);assert.doesNotMatch(body,/sync\(|tablet\/sync|loadDashboard|panelSaver/);
  assert.ok(js.indexOf('if(adminMode){startAdmin();return;}')<js.indexOf("saver.id='panelSaver'"));
});
/* Wechseln zwischen iPads: ungespeicherte Eingaben bleiben je iPad erhalten. */
function editor(){
  let node=null;const values={t1:'Flur',t2:'Küche'};
  const document={querySelector:q=>q==='form[data-pad-form]'?node:null,activeElement:null};
  const env={window:{},document};vm.runInNewContext(fs.readFileSync('public/panel/pads.js','utf8'),env);
  const ui={state:{settingsTab:'all'},esc:String,tabletFields:p=>'[name='+p.name+']',render(){pads.menu();const html=pads.view();const id=/data-tablet-id="(t\d)"/.exec(html);
    if(id){const shown=/\[name=([^\]]*)\]/.exec(html)[1];node={value:shown,getAttribute:()=>id[1],querySelector:()=>null};}else{node=null;}pads.rendered();}};
  const pads=env.window.createWallpanelPads({ui,tablets:()=>[{id:'t1',name:'Flur',online:true},{id:'t2',name:'Küche',online:false}],loaded:()=>true,ready:()=>true,
    config:id=>({name:values[id]}),profile:c=>({name:c.name}),collect:form=>({name:form.value})});
  return {pads,ui,values,type:v=>{node.value=v;},shown:()=>node.value};
}
test('Beim Wechseln bleibt die Eingabe je iPad erhalten',()=>{
  const e=editor();e.pads.open('t1');e.type('Flur oben');e.pads.open('t2');assert.equal(e.shown(),'Küche');
  assert.match(e.pads.menu(),/data-pad="t1"[^]*?geändert/);e.pads.open('t1');assert.equal(e.shown(),'Flur oben');
});
test('Verwerfen und Speichern zeigen wieder den gespeicherten Stand',()=>{
  const e=editor();e.pads.open('t1');e.type('Falsch');e.pads.discard();assert.equal(e.shown(),'Flur');
  e.type('Neu');e.values.t1='Neu';e.pads.saved('t1');e.ui.render();assert.equal(e.shown(),'Neu');assert.doesNotMatch(e.pads.menu(),/geändert/);
});
