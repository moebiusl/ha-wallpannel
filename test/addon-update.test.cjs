const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('fs');const os=require('os');const path=require('path');
const {createAddonUpdater,SupervisorRejected,INSTALL_TIMEOUT_MS}=require('../src/addon-update');
function setup(over={}){
 const file=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'upd-')),'addon-update.json');let t=10000000000,info={version:'1.0.0',latest:'1.1.0',available:true,slug:'abc_wallpanel'},calls={install:[],store:0};
 const deps={file,now:()=>t,info:async()=>info,reloadStore:async()=>{calls.store++;},install:async(slug)=>{calls.install.push(slug);return new Promise(()=>{});},...over};
 return {file,deps,calls,get info(){return info},set info(v){info=v},tick:ms=>{t+=ms;},make:()=>createAddonUpdater(deps)};
}
test('Update verfügbar, Speicher wird höchstens alle 30 Minuten neu geladen',async()=>{
 const s=setup(),u=s.make();let st=await u.status();assert.equal(st.available,true);assert.equal(st.state,'idle');assert.equal(st.latest,'1.1.0');
 s.tick(60000);await u.status();assert.equal(s.calls.store,1);s.tick(31*60000);await u.status();assert.equal(s.calls.store,2);
});
test('Installieren: Zustand läuft, übersteht Neustart und wird fertig',async()=>{
 const s=setup(),u=s.make();assert.deepEqual(await u.install(),{ok:true});assert.deepEqual(s.calls.install,['abc_wallpanel']);
 let st=await u.status();assert.equal(st.state,'installing');assert.equal(st.available,false);assert.equal(st.to,'1.1.0');
 assert.deepEqual(await u.install(),{ok:true});assert.equal(s.calls.install.length,1);
 // neuer Prozess nach dem Update: gleiche Datei, neue Version
 s.info={version:'1.1.0',latest:'1.1.0',available:false,slug:'abc_wallpanel'};s.tick(60000);
 const u2=s.make();st=await u2.status();assert.equal(st.state,'done');assert.equal(st.version,'1.1.0');
 u2.dismiss();assert.equal((await u2.status()).state,'idle');assert.equal(fs.existsSync(s.file),false);
});
test('Kein Update oder Supervisor weg: nichts wird gestartet',async()=>{
 const s=setup(),u=s.make();s.info={version:'1.0.0',latest:'1.0.0',available:false,slug:'x'};assert.equal((await u.install()).ok,false);
 const s2=setup({info:async()=>{throw new Error('weg');}}),u2=s2.make();assert.equal((await u2.install()).ok,false);assert.equal((await u2.status()).available,false);
});
test('Abgelehnt durch den Supervisor: fehlgeschlagen; Verbindungsabbruch zählt nicht',async()=>{
 const s=setup({install:async()=>{throw new SupervisorRejected('Nicht erlaubt');}}),u=s.make();await u.install();await new Promise(r=>setImmediate(r));
 const st=await u.status();assert.equal(st.state,'failed');assert.equal(st.message,'Nicht erlaubt');
 const s2=setup({install:async()=>{throw new Error('socket hang up');}}),u2=s2.make();await u2.install();await new Promise(r=>setImmediate(r));assert.equal((await u2.status()).state,'installing');
});
test('Zeitüberschreitung: Installation gilt als fehlgeschlagen',async()=>{
 const s=setup(),u=s.make();await u.install();s.tick(INSTALL_TIMEOUT_MS+1000);const st=await u.status();assert.equal(st.state,'failed');assert.match(st.message,/zu lange/);
});
