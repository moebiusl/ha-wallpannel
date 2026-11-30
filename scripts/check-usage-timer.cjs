/* Verbrauchs-Timer: Kachel nur mit Schalter, Personenkacheln, automatische Nummer, Stopp, Verlauf mit Filter, Person ändern, Löschen, Fehlerzustand.
 * Alle API-Antworten sind Testdaten. Aufruf: WALLPANEL_BASE=http://127.0.0.1:3000 node scripts/check-usage-timer.cjs */
const assert=require('node:assert/strict');const {chromium,webkit}=require(process.env.WALLPANEL_PLAYWRIGHT_MODULE||'playwright');const {confirmPanelStartup}=require('./panel-test-helpers.cjs');
const BASE=process.env.WALLPANEL_BASE||'http://127.0.0.1:3000';
(async()=>{for(const [name,engine] of Object.entries({chromium,webkit})){
 let browser;try{browser=await engine.launch();}catch(e){console.log(name+': nicht verfügbar, übersprungen');continue;}
 try{
 for(const enabled of [false,true]){
  const page=await browser.newPage({viewport:{width:1024,height:768}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  const now=Date.now(),people=['Kind 1','Kind 2','Eltern'];let running=null,counter=7,fail=false,posts=[],seq=10;
  let history=[{id:'aaaaaa111111',startedAt:now-86400000,endedAt:now-86400000+540000,seconds:540,water:62.5,power:0.4,gas:null,gasUnit:'m³',label:'Kind 1'},{id:'cccccc333333',startedAt:now-90000000,endedAt:now-90000000+300000,seconds:300,water:30,power:0.2,gas:null,gasUnit:'m³',label:'Kind 1'}];
  const snap=()=>({ok:true,now:Date.now(),available:{water:true,power:true,gas:false},gasUnit:'m³',people,nextNumber:counter+1,running:running?{startedAt:running.startedAt,label:running.label,seconds:Math.round((Date.now()-running.startedAt)/1000),water:12.3,power:0.05,gas:null,gasUnit:'m³'}:null,history});
  await page.route('**/api/**',async route=>{const req=route.request(),path=new URL(req.url()).pathname;let data={ok:true};
   if(path==='/api/tablet/sync')data={ok:true,config:{name:'Test-iPad',room:'living',rooms:['living'],sounds:false,usageTimer:enabled,screensaver:{enabled:false,minutes:5}},commands:[],assetVersion:'test'};
   else if(path==='/api/tablets')data={tablets:[]};
   else if(path==='/api/panel/state')data={areas:[{area_id:'living',name:'Wohnzimmer'}],inbox:[],entities:[]};
   else if(path==='/api/dashboard')data={weather:{},energy:{summary:{}},torVisualMode:'closed',cameras:[]};
   else if(path==='/api/panel/usage-timer'){if(fail){await route.fulfill({status:502,json:{ok:false,message:'Die Zählerstände sind gerade nicht lesbar.'}});return;}data=snap();}
   else if(path.indexOf('/api/panel/usage-timer/')===0){const action=path.split('/').pop(),body=JSON.parse(req.postData()||'{}');posts.push([action,body]);
     if(action==='start'){let label=people.indexOf(body.label)>=0?body.label:'';if(!label){counter++;label='Timer '+counter;}running={startedAt:Date.now(),label};}
     else if(action==='stop'){history=[{id:'bbbb'+(++seq)+'22222',startedAt:running.startedAt,endedAt:Date.now(),seconds:41,water:38.2,power:0.21,gas:null,gasUnit:'m³',label:running.label}].concat(history);running=null;}
     else if(action==='label')history=history.map(e=>e.id===body.id?Object.assign({},e,{label:body.label}):e);
     else if(action==='delete')history=history.filter(e=>e.id!==body.id);
     data=snap();}
   await route.fulfill({json:data});});
  await page.goto(BASE+'/panel/');await confirmPanelStartup(page);await page.getByRole('button',{name:'Apps',exact:true}).click();
  const tile=page.getByRole('button',{name:'Verbrauchs-Timer',exact:true});
  if(!enabled){assert.equal(await tile.count(),0,'ohne Schalter keine Kachel');await page.close();continue;}
  await tile.click();await page.locator('.ut-main').waitFor();
  assert.match(await page.locator('.ut-state').innerText(),/Bereit/);assert.match(await page.locator('.ut-last').innerText(),/Kind 1/);
  assert.equal(await page.locator('.ut-metric').count(),2,'Gas ist nicht verfügbar und bleibt ausgeblendet');
  assert.equal(await page.locator('.ut-person').count(),4,'drei Personen und „Timer 8“');assert.match(await page.locator('.ut-anon').innerText(),/Timer 8/);
  await page.screenshot({path:'/tmp/ut-idle-'+name+'.png'});
  await page.locator('.ut-person',{hasText:'Kind 2'}).click();await page.locator('.ut-stop').waitFor();
  assert.deepEqual(posts[0],['start',{label:'Kind 2'}]);assert.match(await page.locator('.ut-state').innerText(),/Läuft · Kind 2/);
  assert.match(await page.locator('.ut-metric.ut-water strong').innerText(),/12,3 L/);
  const t1=await page.locator('#utClock').innerText();await page.waitForTimeout(2300);const t2=await page.locator('#utClock').innerText();assert.notEqual(t1,t2,'Uhr läuft weiter');
  await page.screenshot({path:'/tmp/ut-run-'+name+'.png'});
  await page.locator('.ut-stop').click();await page.locator('.ut-person').first().waitFor();
  assert.equal(await page.locator('.ut-entry').count(),3);assert.match(await page.locator('.ut-entry').first().innerText(),/Kind 2[\s\S]*38,2 L/);
  await page.locator('.ut-anon').click();await page.locator('.ut-stop').waitFor();assert.match(await page.locator('.ut-state').innerText(),/Läuft · Timer 8/);assert.deepEqual(posts[posts.length-1],['start',{label:''}]);
  await page.locator('.ut-stop').click();await page.locator('.ut-person').first().waitFor();assert.match(await page.locator('.ut-entry').first().innerText(),/Timer 8/);assert.match(await page.locator('.ut-anon').innerText(),/Timer 9/,'Nummer zählt hoch');
  await page.locator('.ut-filter .ut-chip',{hasText:'Kind 1'}).click();assert.equal(await page.locator('.ut-entry').count(),2);assert.match(await page.locator('.ut-summary').innerText(),/2 Messungen · Ø 7 Min\. · Ø 46,3 L/);
  await page.locator('.ut-filter .ut-chip',{hasText:'Kind 1'}).click();assert.equal(await page.locator('.ut-entry').count(),4,'Filter lässt sich wieder aufheben');
  await page.locator('.ut-tag').first().click();await page.waitForTimeout(400);
  assert.equal(posts[posts.length-1][0],'label');assert.equal(posts[posts.length-1][1].label,'Kind 1','ein Timer ohne Person wird zur ersten Person');assert.match(await page.locator('.ut-entry').first().innerText(),/Kind 1/);
  page.once('dialog',d=>d.accept());await page.locator('.ut-delete').first().click();await page.waitForFunction(()=>document.querySelectorAll('.ut-entry').length===3);
  fail=true;await page.getByRole('button',{name:'Aktualisieren',exact:true}).click();await page.locator('.app-error').waitFor();assert.match(await page.locator('.app-error').innerText(),/Letzter bekannter Stand/);
  for(const size of [{width:1024,height:768},{width:768,height:1024},{width:640,height:480},{width:1280,height:800}]){await page.setViewportSize(size);const wide=await page.locator('#content').evaluate(n=>n.scrollWidth>n.clientWidth+2?[n.scrollWidth,n.clientWidth]:null);assert.equal(JSON.stringify(wide),'null','Seitwärts-Scrollen bei '+size.width);}
  await page.setViewportSize({width:768,height:1024});await page.screenshot({path:'/tmp/ut-portrait-'+name+'.png'});
  await page.setViewportSize({width:1280,height:800});await page.screenshot({path:'/tmp/ut-wide-'+name+'.png'});
  assert.deepEqual(errors,[]);await page.close();
 }
 console.log(name+': Kachel nur mit Schalter, Personenkacheln, Timer N, Stopp, Uhr, Verlauf, Filter, Person ändern, Löschen, Fehlerzustand und Layout geprüft.');
 }finally{await browser.close();}
}})().catch(e=>{console.error(e);process.exitCode=1;});
