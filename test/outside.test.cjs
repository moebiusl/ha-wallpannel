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
