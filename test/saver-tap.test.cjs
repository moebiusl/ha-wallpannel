const {test}=require('node:test');const assert=require('node:assert/strict');
const night=require('../public/panel/night.js');

test('Tipp auf Schoner oder Nachtschicht weckt erst beim Loslassen und kommt nicht darunter an',()=>{
 const handlers={};let woken=0,prevented=[];
 night.guard({addEventListener:(type,handler)=>{handlers[type]=handler;}},()=>{woken++;});
 const fire=type=>handlers[type]({type,cancelable:true,preventDefault:()=>prevented.push(type)});
 fire('touchstart');assert.equal(woken,0,'Die Abdeckung bleibt liegen, solange der Finger aufliegt');
 fire('touchend');assert.equal(woken,1);assert.deepEqual(prevented,['touchstart','touchend']);
 fire('click');assert.equal(woken,2,'Maus: der Klick selbst weckt');
});

test('Die Nachtschicht fängt Tipps nur ab, solange wirklich abgedunkelt ist, nicht in der Vorschau',()=>{
 const layer={style:{}},always={enabled:true,startHour:0,startMinute:0,endHour:23,endMinute:59,brightness:15,evening:{enabled:false}};
 let bright=false;
 const real=Date.now,at=new Date(2026,0,1,12,0).getTime();Date.now=()=>at;
 const timers=global.setTimeout;global.setTimeout=()=>0;
 try{
  const shade=night.create({layer:()=>layer,config:()=>({nightMode:always}),alwaysBright:()=>bright});
  shade.apply();assert.equal(layer.style.display,'block');assert.equal(layer.style.pointerEvents,'auto');
  bright=true;shade.apply();assert.equal(layer.style.pointerEvents,'none');bright=false;
  shade.touch();assert.equal(layer.style.display,'none');assert.equal(layer.style.pointerEvents,'none');
  shade.input({id:'nightBrightness',value:'20',getAttribute:()=>'1',nodeName:'INPUT',parentNode:null});
  assert.equal(layer.style.display,'block');assert.equal(layer.style.pointerEvents,'none');
 }finally{Date.now=real;global.setTimeout=timers;}
});

test('Das Panel weckt beim Aufsetzen nur, wenn weder Schoner noch Nachtschicht berührt wird',()=>{
 const live=require('node:fs').readFileSync(require('node:path').join(__dirname,'../public/panel/live.js'),'utf8');
 assert.match(live,/guard\(saver,waking\)/);assert.match(live,/guard\(shade,waking\)/);
 assert.match(live,/if\(e\.target!==shade&&!saver\.contains\(e\.target\)\)\{waking\(\);\}/);
});
