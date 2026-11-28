const {test}=require('node:test');const assert=require('node:assert/strict');
const fs=require('node:fs');const os=require('node:os');const path=require('node:path');
const night=require('../public/panel/night.js');
const home=require('../public/panel/home.js');
const {createTabletRegistry}=require('../src/tablets');
const at=(h,m=0)=>h*60+m;

test('Abdunkeln: Nacht über Mitternacht, außerhalb und ausgeschaltet bleibt es hell',()=>{
 const config={enabled:true,startHour:22,startMinute:0,endHour:7,endMinute:0,brightness:15};
 assert.equal(night.brightness(config,at(21,59)),100);assert.equal(night.brightness(config,at(22)),15);
 assert.equal(night.brightness(config,at(3)),15);assert.equal(night.brightness(config,at(7)),100);
 assert.equal(night.brightness({...config,enabled:false},at(3)),100);assert.equal(night.brightness(undefined,at(3)),100);
});

test('Abendstufe gilt bis zur Nacht, auch wenn die Nacht erst nach Mitternacht beginnt',()=>{
 const config={enabled:true,startHour:23,startMinute:0,endHour:6,endMinute:30,brightness:10,evening:{enabled:true,startHour:20,startMinute:0,brightness:45}};
 assert.equal(night.brightness(config,at(19,59)),100);assert.equal(night.brightness(config,at(20)),45);
 assert.equal(night.brightness(config,at(22,59)),45);assert.equal(night.brightness(config,at(23)),10);assert.equal(night.brightness(config,at(12)),100);
 const late={...config,startHour:1,evening:{enabled:true,startHour:21,startMinute:0,brightness:45}};
 assert.equal(night.brightness(late,at(0,30)),45);assert.equal(night.brightness(late,at(1)),10);
});

test('Eine Abendstufe nach Beginn der Nacht wird ignoriert statt den ganzen Tag abzudunkeln',()=>{
 const config={enabled:true,startHour:22,startMinute:0,endHour:7,endMinute:0,brightness:15,evening:{enabled:true,startHour:23,startMinute:0,brightness:45}};
 assert.equal(night.brightness(config,at(12)),100);assert.equal(night.brightness(config,at(23,30)),15);
 assert.equal(night.eveningFits(at(23),at(22)),false);assert.equal(night.eveningFits(at(6),at(22)),false);assert.equal(night.eveningFits(at(20),at(22)),true);
});

test('Startseite: ohne Einstellung wie bisher, doppelte und unbekannte Kacheln werden ersetzt',()=>{
 assert.deepEqual(home.settings(undefined),{main:'camera',tiles:['weather','energy','gate'],side:'show'});
 assert.deepEqual(home.settings({main:'rooms',tiles:['music','music','x']}),{main:'rooms',tiles:['music','weather','energy'],side:'show'});
 assert.deepEqual(home.settings({main:'nix',tiles:['climate','waste','gate']}),{main:'camera',tiles:['climate','waste','gate'],side:'show'});
});

test('Server speichert Startseite und Abendstufe und begrenzt die Werte',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wallpanel-home-'));
 try{
  const file=path.join(dir,'tablets.json'),defaults={doorbellEntity:'',doorbellCamera:'',doorbellLights:[],doorbellSound:'gong',noticeSound:'ping',announcementPresets:[]};
  const registry=createTabletRegistry(file,defaults);
  registry.sync('tablet123456',{page:'panel/home',userAgent:'t',ip:'l',localConfig:{name:'Flur'}});
  registry.updateConfig('tablet123456',{home:{main:'rooms',tiles:['music','music','<script>','climate','gate','waste']},nightMode:{enabled:true,startHour:22,startMinute:0,endHour:7,endMinute:0,brightness:99,evening:{enabled:true,startHour:30,startMinute:15,brightness:1}}});
  const saved=createTabletRegistry(file,defaults).list()[0].config;
  assert.deepEqual(saved.home,{main:'rooms',tiles:['music','climate','gate'],side:'show'});
  assert.equal(saved.nightMode.brightness,80);
  assert.deepEqual(saved.nightMode.evening,{enabled:true,startHour:23,startMinute:15,brightness:10});
  registry.updateConfig('tablet123456',{name:'Flur oben'});
  assert.equal(createTabletRegistry(file,defaults).list()[0].config.home.main,'rooms');
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('Server merkt sich die ausgeblendete rechte Spalte und die Kachel „Hinweise“',()=>{
  const {createTabletRegistry}=require('../src/tablets');const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wp-side-')),registry=createTabletRegistry(path.join(dir,'t.json'),{});
  registry.sync('tablet0000001',{page:'',userAgent:'',ip:'',localConfig:{}});
  assert.deepEqual(registry.updateConfig('tablet0000001',{home:{main:'rooms',tiles:['notices'],side:'hide'}}).config.home,{main:'rooms',tiles:['notices'],side:'hide'});
  assert.equal(registry.updateConfig('tablet0000001',{home:{main:'rooms',tiles:[],side:'quatsch'}}).config.home.side,'show');
  fs.rmSync(dir,{recursive:true,force:true});
});
