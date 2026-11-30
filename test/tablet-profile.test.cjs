const {test}=require('node:test');const assert=require('node:assert/strict');
const fs=require('node:fs');const os=require('node:os');const path=require('node:path');
const {createTabletRegistry}=require('../src/tablets');
test('Tablet-Räume bleiben nach zentraler Änderung und Neustart erhalten',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wallpanel-profile-'));
 try{
  const file=path.join(dir,'tablets.json'),defaults={doorbellEntity:'',doorbellCamera:'',doorbellLights:[],doorbellSound:'gong',noticeSound:'ping',announcementPresets:[]};
  let registry=createTabletRegistry(file,defaults);
  registry.sync('tablet123456',{page:'panel/home',userAgent:'test',ip:'local',localConfig:{name:'iPad',room:'living',sounds:false}});
  registry.updateConfig('tablet123456',{rooms:['living','kitchen','living',null],large:true});
  registry=createTabletRegistry(file,defaults);
  const result=registry.list()[0];
  assert.equal(result.config.room,'living');assert.equal(result.config.sounds,false);assert.equal(result.config.large,true);
  assert.deepEqual(result.config.rooms,['living','kitchen']);assert.equal(result.config.quickLights,undefined);
  registry.updateConfig('tablet123456',{rooms:[]});
  const empty=createTabletRegistry(file,defaults).list()[0];assert.deepEqual(empty.config.rooms,[]);assert.equal(empty.config.room,'living');
 registry.updateConfig('tablet123456',{room:'',rooms:[],large:true,doorbellWake:false,nightMode:{enabled:true,startHour:21,startMinute:30,endHour:6,endMinute:45,brightness:12}});
 const remote=createTabletRegistry(file,defaults).list()[0];assert.equal(remote.config.room,'');assert.deepEqual(remote.config.rooms,[]);assert.equal(remote.config.large,true);assert.equal(remote.config.doorbellWake,false);assert.deepEqual(remote.config.nightMode,{enabled:true,startHour:21,startMinute:30,endHour:6,endMinute:45,brightness:12});
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('Alte Designs (classic, home, apartment) werden als panel gelesen, auch aus bestehenden Dateien',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wallpanel-theme-'));
 try{
  const file=path.join(dir,'tablets.json'),defaults={doorbellEntity:'',doorbellCamera:'',doorbellLights:[],doorbellSound:'gong',noticeSound:'ping',announcementPresets:[]};
  let registry=createTabletRegistry(file,defaults);
  for(const old of ['classic','home','apartment']){
   registry.sync('tablet-'+old+'-1234',{page:'index',userAgent:'t',ip:'l',localConfig:{name:old,theme:old}});
   assert.equal(registry.list().find(t=>t.id==='tablet-'+old+'-1234').config.theme,'panel');
  }
  registry.updateConfig('tablet-classic-1234',{theme:'home'});
  assert.equal(createTabletRegistry(file,defaults).list().find(t=>t.id==='tablet-classic-1234').config.theme,'panel');
  // Eine Datei aus früheren Versionen mit „classic“ und Design-Revision liest sich ebenfalls als panel.
  const saved=JSON.parse(fs.readFileSync(file,'utf8'));const first=Array.isArray(saved)?saved[0]:Object.values(saved.tablets||saved)[0];
  first.config.theme='classic';first.config.themeRevision=123;fs.writeFileSync(file,JSON.stringify(saved));
  const reread=createTabletRegistry(file,defaults).list()[0];
  assert.equal(reread.config.theme,'panel');assert.equal(reread.config.themeRevision,undefined);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('Der Hauptraum gehört immer zu den zugeordneten Räumen, auch bei bestehenden Einträgen',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wallpanel-main-'));
 try{
  const file=path.join(dir,'tablets.json'),defaults={doorbellEntity:'',doorbellCamera:'',doorbellLights:[],doorbellSound:'gong',noticeSound:'ping',announcementPresets:[]};
  let registry=createTabletRegistry(file,defaults);
  registry.sync('tablet123456',{page:'panel/home',userAgent:'t',ip:'l',localConfig:{name:'iPad',room:'garage'}});
  registry.updateConfig('tablet123456',{rooms:['keller','wohnen','treppe']});
  assert.equal(registry.list()[0].config.room,'keller');
  registry.updateConfig('tablet123456',{room:'wohnen'});assert.equal(registry.list()[0].config.room,'wohnen');
  registry.updateConfig('tablet123456',{room:'garage'});assert.equal(registry.list()[0].config.room,'keller');
  const saved=JSON.parse(fs.readFileSync(file,'utf8'));saved.tablets.tablet123456.config.room='garage';fs.writeFileSync(file,JSON.stringify(saved));
  assert.equal(createTabletRegistry(file,defaults).list()[0].config.room,'keller');
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('Verbrauchs-Timer: Schalter je Tablet bleibt erhalten, nur echte Wahrheitswerte zählen, Standard ist aus',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wallpanel-timer-'));
 try{
  const file=path.join(dir,'tablets.json'),defaults={doorbellEntity:'',doorbellCamera:'',doorbellLights:[],doorbellSound:'gong',noticeSound:'ping',announcementPresets:[]};
  let registry=createTabletRegistry(file,defaults);
  registry.sync('tablet123456',{page:'panel/home',userAgent:'test',ip:'local',localConfig:{name:'iPad',room:'living'}});
  assert.equal(registry.list()[0].config.usageTimer,undefined);
  registry.updateConfig('tablet123456',{usageTimer:true});
  assert.equal(createTabletRegistry(file,defaults).list()[0].config.usageTimer,true);
  registry.updateConfig('tablet123456',{usageTimer:'ja'});
  assert.equal(createTabletRegistry(file,defaults).list()[0].config.usageTimer,true,'Text statt true/false ändert nichts');
  registry.updateConfig('tablet123456',{usageTimer:false});
  assert.equal(createTabletRegistry(file,defaults).list()[0].config.usageTimer,false);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
