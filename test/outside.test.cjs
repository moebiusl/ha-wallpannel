const {test}=require('node:test');const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),vm=require('node:vm');
const {createTabletRegistry}=require('../src/tablets');
function homeApi(){const env={module:{exports:{}}};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../public/panel/home.js'),'utf8'),env);return env.module.exports;}

test('Wetterseite ist freiwillig; unbekannte und doppelte Abschnitte fallen weg',()=>{
 const home=homeApi();assert.equal('outside' in home.settings({}),false);
 assert.equal(JSON.stringify(home.settings({outside:['radar','x','radar','waste','indoor','station']}).outside),'["station"]');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wp-out-')),reg=createTabletRegistry(path.join(dir,'t.json'),{});
 reg.sync('tablet0000001',{page:'',userAgent:'',ip:'',localConfig:{}});
 assert.deepEqual(reg.updateConfig('tablet0000001',{home:{main:'rooms',tiles:[],outside:['energy','station','forecast','<b>','indoor']}}).config.home.outside,['forecast','station']);
 assert.equal('outside' in reg.updateConfig('tablet0000001',{home:{main:'rooms',tiles:[]}}).config.home,false);
 assert.deepEqual(reg.updateConfig('tablet0000001',{rooms:['c','a','b']}).config.rooms,['c','a','b'],'Reihenfolge bleibt');
 fs.rmSync(dir,{recursive:true,force:true});
});

test('Wetterseite zeigt nur Wetter: nichts von drinnen, kein Abfall',()=>{
 const code=fs.readFileSync(path.join(__dirname,'../public/panel/weather-page.js'),'utf8');
 assert.match(code,/Temperatur draußen/);assert.match(code,/outside-radar-frame/);assert.doesNotMatch(code,/Abfall|im Haus|climates|ctx\.waste/);
});

test('Wochentage der Vorhersage sind deutsch, auch ohne deutsche Sprachdaten im Image',()=>{
 const server=fs.readFileSync(path.join(__dirname,'../src/server.ts'),'utf8');
 assert.match(server,/Mon: "Mo", Tue: "Di"/);assert.doesNotMatch(server,/DateTimeFormat\("de-DE", \{\s*timeZone: "Europe\/Berlin",\s*weekday: "short"/);
});

test('Elbe-Pegel Riesa: Messwerte, Trend, Cache, Ausfall und Auswahl je iPad',async()=>{
 const {createElbePegel}=require('../src/elbe-pegel');let calls=0,fail=false,t=1000;
 const http={get:async(url)=>{calls++;if(fail)throw new Error('x');if(url.includes('W/measurements'))return {data:Array.from({length:16},(_,i)=>({timestamp:'t'+i,value:250+(i>=15?5:0)}))};if(url.includes('Q/currentmeasurement'))return {data:{timestamp:'t',value:297}};return {data:{currentMeasurement:{timestamp:'2026-12-26T12:45:00+01:00',value:255,stateMnwMhw:'normal'},characteristicValues:[{shortname:'MW',value:227}]}};}};
 const p=createElbePegel({http,userAgent:'t',now:()=>t});const r=await p.get();
 assert.equal(r.status,'ok');assert.equal(r.level,255);assert.equal(r.flow,297);assert.equal(r.state,'normal');assert.equal(r.mean,227);assert.equal(r.trend,'rising');
 await p.get();assert.equal(calls,3,'zweiter Abruf kommt aus dem Zwischenspeicher');
 t+=11*60000;fail=true;const e=await p.get();assert.equal(e.status,'unavailable');assert.match(e.message,/Elbe/);
 t+=61000;fail=false;assert.equal((await p.get()).status,'ok','nach Ausfall nach einer Minute neuer Versuch');
 const home=homeApi();assert.equal(JSON.stringify(home.settings({outside:['pegel','radar','station']}).outside),'["pegel","station"]');
 const code=fs.readFileSync(path.join(__dirname,'../public/panel/weather-page.js'),'utf8');assert.match(code,/\/api\/elbe-pegel/);assert.doesNotMatch(code,/=>|\blet\b|\bconst\b/,'ES5 für alte iPads');
});
