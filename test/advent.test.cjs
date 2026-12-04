const {test}=require('node:test');const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createAdvent,encryptBundle,decryptBundle,berlinTime,normalizeAnswer}=require('../src/advent');
const front=require('../public/panel/advent.js');

// Eigene Beispielaufgaben: Die echten stehen nur verschlüsselt im Repository.
const task=(reveal,extra={})=>({title:'T',text:'F',answers:[reveal],reveal,input:'text',...extra});
const four=make=>({kind1:make('kind1'),kind2:make('kind2'),kind3:make('kind3'),eltern:make('eltern')});
const bundle={profiles:['kind1','kind2','kind3','eltern'].map(id=>({id,name:id})),until:'2026-12-26',
 days:[{day:3,date:'2026-12-03',release:'18:30',popup:true,type:'sum',tasks:four(()=>task('6')),team:{hint:'geheim-a'}},
  {day:4,date:'2026-12-04',release:'00:00',type:'association',tasks:four(()=>task('Heiß',{images:['bild']})),team:{question:'?',answers:['Garten'],hint:'geheim-b'}},
  {day:5,date:'2026-12-05',release:'00:00',type:'exclude',numbers:[4,21],tasks:{kind1:task('4',{input:'hold',answers:undefined}),kind2:task('9')},team:{hint:'geheim-c'}}],
 assets:{card:{type:'image/jpeg',data:'AA=='},bild:{type:'image/jpeg',data:'AA=='}}};
function setup(at){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'advent-'));let now=at;
 const calendar=createAdvent(bundle,path.join(dir,'state.json'),'geheim',()=>now);
 return {calendar,dir,set:v=>{now=v;},tick:ms=>{now+=ms;},done:()=>fs.rmSync(dir,{recursive:true,force:true})};
}
const admin=c=>c.adminLogin('geheim');
const solveAll=(c,day,answer)=>['kind1','kind2','kind3','eltern'].map(who=>c.answer(who,day,answer));

test('Verschlüsselung: nur mit dem richtigen Schlüssel, ohne Klartext',()=>{
 const box=encryptBundle(bundle,'richtig');assert.doesNotMatch(box,/geheim|Garten/);
 assert.equal(decryptBundle(box,'richtig').days.length,3);assert.throws(()=>decryptBundle(box,'falsch'));
});

test('Vor der Uhrzeit bleibt das Türchen zu, danach kommt einmal das Popup',()=>{
 const s=setup(berlinTime('2026-12-03','18:29'));
 s.calendar.adminAction('card',{tablet:'ipad1',on:true});
 let state=s.calendar.publicState('ipad1');assert.equal(state.days.length,0);assert.equal(state.popup,null);assert.equal(state.next.releaseAt,Date.parse('2026-12-03T17:30:00Z'));
 assert.throws(()=>s.calendar.task('kind2',3,'ipad1'),/noch zu/);
 s.tick(60000);state=s.calendar.publicState('ipad1');assert.equal(state.days[0].day,3);assert.match(state.popup.id,/^day3/);
 assert.doesNotMatch(JSON.stringify(state),/geheim|answers|"6"/);
 s.tick(5*3600000);assert.equal(s.calendar.publicState('ipad1').popup,null);s.done();
});

test('Ohne PIN: der Name genügt, unbekannte Namen werden abgewiesen',()=>{
 const s=setup(berlinTime('2026-12-03','19:00'));
 assert.equal(s.calendar.task('kind1',3,'ipad1').profile,'kind1');assert.throws(()=>s.calendar.task('__proto__',3,'ipad1'),/Unbekanntes/);assert.throws(()=>s.calendar.answer('niemand',3,'6'),/Unbekanntes/);
 assert.doesNotMatch(JSON.stringify(s.calendar.publicState('x')),/hasPin/);s.done();
});

test('Drei falsche Antworten machen Pause; der Hinweis erscheint erst bei allen vier',()=>{
 const s=setup(berlinTime('2026-12-03','19:00'));
 s.calendar.task('kind1',3,'ipad1');
 for(const wrong of ['1','2'])assert.deepEqual(s.calendar.answer('kind1',3,wrong).lockedFor,0);
 assert.equal(s.calendar.answer('kind1',3,'3').lockedFor,10);assert.equal(s.calendar.answer('kind1',3,'6').correct,false);
 s.tick(11000);assert.equal(s.calendar.answer('kind1',3,' 6 ').correct,true);
 assert.equal(s.calendar.publicState('x').days[0].hint,undefined);
 solveAll(s.calendar,3,'6');const day=s.calendar.publicState('x').days[0];assert.equal(day.hint,'geheim-a');
 assert.equal(s.calendar.publicState('x').hints.find(h=>h.day===3).hint,'geheim-a');
 assert.match(JSON.stringify(s.calendar.overview().log),/gemeinsames Ergebnis/);s.done();
});

test('Wortverbindung: Frage erst nach allen vier; Umlaute und Artikel zählen nicht',()=>{
 const s=setup(berlinTime('2026-12-04','07:00'));
 assert.throws(()=>s.calendar.teamAnswer(4,'Garten'),/alle vier/);
 solveAll(s.calendar,4,'heiss');assert.equal(s.calendar.publicState('x').days[1].hint,undefined);
 assert.equal(s.calendar.teamAnswer(4,'Regen').correct,false);assert.equal(s.calendar.teamAnswer(4,'der Garten').correct,true);
 assert.equal(s.calendar.publicState('x').days[1].hint,'geheim-b');
 assert.equal(normalizeAnswer('die Bälle!'),normalizeAnswer('Baelle'));s.done();
});

test('Teamknopf: zwei verschiedene Geräte, drei Sekunden ohne Unterbrechung',()=>{
 const s=setup(berlinTime('2026-12-05','09:00')),c=s.calendar;
 c.task('kind1',5,'ipadA');
 const run=(ids,ms)=>{let out;for(let t=0;t<ms;t+=400){for(const id of ids)out=c.press(id,true);s.tick(400);}return out;};
 assert.equal(run(['ipadA'],6000).done,false);
 run(['ipadA','ipadB'],2400);c.press('ipadB',false);assert.equal(c.press('ipadA',true).progress,0);
 assert.equal(run(['ipadB','ipadC'],6000).done,false,'ohne den Startknopf zählt es nicht');
 assert.equal(run(['ipadA','ipadB'],4000).done,true);assert.deepEqual(c.publicState('x').days[2].solved,['kind1']);
 assert.deepEqual(c.publicState('x').days[2].numbers,[{value:4,struck:true},{value:21,struck:false}]);s.done();
});

test('Medien erst nach Freischaltung, die Karte immer',()=>{
 const s=setup(berlinTime('2026-12-03','10:00'));
 assert.ok(s.calendar.asset('card'));assert.equal(s.calendar.asset('bild'),null);assert.equal(s.calendar.asset('__proto__'),null);
 s.set(berlinTime('2026-12-04','00:01'));assert.ok(s.calendar.asset('bild'));s.done();
});

test('Verwaltung: eigene PIN, gezielt öffnen, Übersicht ohne Lösungen',()=>{
 const s=setup(berlinTime('2026-12-03','10:00')),c=s.calendar;
 assert.throws(()=>c.adminLogin('1111'),/PIN/);assert.throws(()=>c.requireAdmin('x'),/Kalender-PIN/);c.requireAdmin(admin(c));
 c.adminAction('open',{day:3,popup:true,targets:['ipad1']});
 assert.equal(c.publicState('ipad1').popup.day,3);assert.equal(c.publicState('ipad2').days.length,1);
 assert.ok(!c.publicState('ipad2').popup||!c.publicState('ipad2').popup.id.startsWith('m'));
 assert.doesNotMatch(JSON.stringify(c.overview()),/geheim-a|answers/);assert.equal(c.preview(3).tasks[0].answers[0],'6');
 assert.throws(()=>c.adminAction('test-reset',{day:3}),/Unbekannt/,'Testfunktionen nur im Testmodus');
 assert.throws(()=>c.adminAction('time',{day:4,time:'25:00'}),/HH:MM/);s.done();
});

test('Die Karte steht auf der gewählten Kachel, sonst statt Energie oder der letzten; Countdown lesbar',()=>{
 assert.equal(front.slot(['weather','energy','gate']),1);assert.equal(front.slot(['weather','gate','music']),2);assert.equal(front.slot(['advent','energy','gate']),0);
 assert.equal(front.countdown(3723000,0),'in 1:02:03 Std.');assert.equal(front.digits(3723000,0),'01:02:03');assert.equal(front.digits(0,5000),'00:00:00');
 assert.equal(front.countdown(65000,0),'in 1:05 Min.');
});

test('Das Klartext-Verzeichnis bleibt aus dem Repository',()=>{
 assert.match(fs.readFileSync(path.join(__dirname,'../.gitignore'),'utf8'),/^private\/$/m);
});

test('Töne lassen sich in Teilen laden (nötig für Safari auf alten iPads)',()=>{
 const {byteRange}=require('../src/advent-routes');
 assert.equal(byteRange(undefined,100),null);assert.deepEqual(byteRange('bytes=0-1',100),[0,1]);assert.deepEqual(byteRange('bytes=90-',100),[90,99]);
 assert.deepEqual(byteRange('bytes=-10',100),[90,99]);assert.deepEqual(byteRange('bytes=0-999',100),[0,99]);assert.equal(byteRange('bytes=100-',100),false);assert.equal(byteRange('bytes=a-b',100),null);
});

test('Alte iPads: kein Flexbox in Knöpfen und keine neueren Browserfunktionen',()=>{
 const code=fs.readFileSync(path.join(__dirname,'../public/panel/advent.js'),'utf8');
 assert.doesNotMatch(code,/\b(const|let)\s|=>|`|\.includes\(|\.closest\(|\.find\(|fetch\(|Promise|classList\.toggle/);
 const css=fs.readFileSync(path.join(__dirname,'../public/mockup/mockup.css'),'utf8').split('/* ── Adventskalender')[1];
 assert.doesNotMatch(css,/display: grid|gap:|var\(|object-fit|aspect-ratio|clamp\(/);
 for(const rule of css.split('}'))if(/\.advent-(button|key|hold|card)(?![a-z-])[^{]*\{/.test(rule))assert.doesNotMatch(rule,/display:\s*(-webkit-)?(inline-)?flex/,rule);
});

test('Hörproben: nur für vorgesehene Lieder, nur MP3, erst nach Freischaltung abrufbar',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'advent-m-'));let now=berlinTime('2026-12-03','10:00');
 const songs={profiles:[{id:'kind1',name:'kind1'}],until:'2026-12-26',assets:{},days:[{day:4,date:'2026-12-04',release:'00:00',type:'sum',tasks:{kind1:task('x',{audio:['song1']})},team:{hint:'h'}}]};
 const c=createAdvent(songs,path.join(dir,'s.json'),'p',()=>now),mp3=Buffer.concat([Buffer.from('ID3'),Buffer.alloc(200)]).toString('base64');
 assert.throws(()=>c.adminAction('media',{name:'../s',data:mp3}),/erwartet/);assert.throws(()=>c.adminAction('media',{name:'song2',data:mp3}),/erwartet/);
 assert.throws(()=>c.adminAction('media',{name:'song1',data:Buffer.alloc(300).toString('base64')}),/MP3/);
 c.adminAction('media',{name:'song1',data:mp3});assert.equal(c.asset('song1'),null);
 now=berlinTime('2026-12-04','08:00');assert.equal(c.asset('song1').type,'audio/mpeg');assert.equal(c.asset('song1_lang'),null);
 let view=c.task('kind1',4,'x');assert.deepEqual(view.audio,[{short:'song1',long:''}]);
 c.adminAction('media',{name:'song1_lang',data:mp3});view=c.task('kind1',4,'x');assert.deepEqual(view.audio,[{short:'song1',long:'song1_lang'}]);
 fs.rmSync(dir,{recursive:true,force:true});
});

test('Türchenwand: alle 24 genau einmal, nicht der Reihe nach',()=>{
 const code=fs.readFileSync(path.join(__dirname,'../public/panel/advent.js'),'utf8');
 const order=JSON.parse(/var ORDER=(\[[0-9,]+\])/.exec(code)[1]);
 assert.deepEqual([...order].sort((a,b)=>a-b),Array.from({length:24},(_,i)=>i+1));assert.notDeepEqual(order,[...order].sort((a,b)=>a-b));
});

test('Webportal nutzt nur relative Adressen, damit es auch über Home Assistant (Ingress) geht',()=>{
 const html=fs.readFileSync(path.join(__dirname,'../public/kalender.html'),'utf8');
 assert.doesNotMatch(html,/(url\(|href="|src="|open\('(GET|POST)',')\/(api|panel)/);
});

test('Nur eingeschaltete iPads klingeln, nur das erste Türchen von selbst, Schließen gilt überall',()=>{
 const s=setup(berlinTime('2026-12-03','18:31')),c=s.calendar;
 assert.equal(c.publicState('kueche').popup,null);assert.equal(c.publicState('kueche').card,false);
 c.adminAction('card',{tablet:'kueche',on:true});c.adminAction('card',{tablet:'flur',on:true});
 const popup=c.publicState('kueche').popup;assert.ok(popup);assert.equal(c.publicState('kinder').popup,null);
 c.dismiss('erfunden');assert.ok(c.publicState('flur').popup);c.dismiss(popup.id);
 assert.equal(c.publicState('flur').popup,null);assert.equal(c.publicState('kueche').popup,null);
 for(const when of [['2026-12-04','00:00'],['2026-12-04','18:30'],['2026-12-05','00:01']]){s.set(berlinTime(...when));assert.equal(c.publicState('kueche').popup,null,when.join(' '));}
 s.done();
});

test('Still öffnen klingelt nicht, auch nicht nachträglich zur geplanten Zeit',()=>{
 const s=setup(berlinTime('2026-12-03','10:00')),c=s.calendar;c.adminAction('card',{tablet:'kueche',on:true});
 c.adminAction('open',{day:3});assert.equal(c.publicState('kueche').popup,null);s.set(berlinTime('2026-12-03','18:31'));assert.equal(c.publicState('kueche').popup,null);
 c.adminAction('popup',{day:3});const popup=c.publicState('kueche').popup;assert.ok(popup);c.dismiss(popup.id);assert.equal(c.publicState('kueche').popup,null);s.done();
});

test('Zweiter Knopf: ausgewählte iPads mit Ton, ohne Auswahl alle anderen still',()=>{
 const s=setup(berlinTime('2026-12-05','09:00')),c=s.calendar;
 c.task('kind1',5,'kueche');const first=c.publicState('flur').hold;
 assert.deepEqual([first.invite,first.ring],[true,false]);assert.equal(c.publicState('kueche').hold.invite,false);
 c.adminAction('partner',{tablet:'flur',on:true});
 assert.deepEqual([c.publicState('flur').hold.invite,c.publicState('flur').hold.ring],[true,true]);assert.equal(c.publicState('bad').hold.invite,false);
 c.task('kind1',5,'flur');assert.ok(c.publicState('flur').hold.id>first.id);
 assert.deepEqual([c.publicState('flur').hold.invite,c.publicState('bad').hold.invite,c.publicState('bad').hold.ring],[false,true,false],'Start auf dem gewählten iPad: die anderen helfen still');
 s.done();
});

test('Offene Teamaufgabe: die iPads fragen häufiger nach, bis sie gelöst ist',()=>{
 const s=setup(berlinTime('2026-12-04','12:00')),c=s.calendar;assert.equal(c.publicState('x').teamOpen,false);
 s.set(berlinTime('2026-12-05','09:00'));assert.equal(c.publicState('x').teamOpen,true);
 c.adminAction('solve',{day:5,profile:'kind1'});assert.equal(c.publicState('x').teamOpen,false);s.done();
});

test('Eigene Zeichen eines Rätsels sind erst nach Freischaltung abrufbar',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'advent-z-'));let now=berlinTime('2026-12-03','10:00');
 const own={profiles:[{id:'kind1',name:'kind1'}],until:'2026-12-26',assets:{z:{type:'image/svg+xml',data:'AA=='}},days:[{day:3,date:'2026-12-03',release:'18:30',type:'sum',tasks:{kind1:task('x',{emoji:['@z']})},team:{hint:'h'}}]};
 const c=createAdvent(own,path.join(dir,'s.json'),'p',()=>now);assert.equal(c.asset('z'),null);now=berlinTime('2026-12-03','18:31');assert.equal(c.asset('z').type,'image/svg+xml');
 assert.equal(c.preview(3).tasks[0].images.length,1);fs.rmSync(dir,{recursive:true,force:true});
});

test('Öffentlicher Code enthält keine Rätselzeichnungen',()=>{
 for(const file of ['../public/panel/advent.js','../public/kalender.html'])assert.doesNotMatch(fs.readFileSync(path.join(__dirname,file),'utf8'),/<svg|viewBox/,file);
});

test('Buchstaben statt Tastatur: gemischt, vollständig, nie schon richtig; erst wenn gefragt',()=>{
 const {scramble}=require('../src/advent');
 for(const word of ['Garten','Lampe','Käfer','ab']){const mixed=scramble(word,'4:x');assert.deepEqual([...mixed].sort(),Array.from(word.toUpperCase()).sort());assert.notEqual(mixed.join(''),word.toUpperCase());assert.deepEqual(scramble(word,'4:x'),mixed);}
 const s=setup(berlinTime('2026-12-04','07:00')),c=s.calendar,view=c.task('kind1',4,'x');
 assert.equal(view.letters.join('').length,5,'ß wird zu SS');assert.equal(c.publicState('x').days[1].letters,undefined);
 solveAll(c,4,'heiß');assert.equal(c.publicState('x').days[1].letters.length,6);assert.deepEqual(c.task('kind1',4,'x').letters,[]);
 assert.equal(c.teamAnswer(4,'GARTEN').correct,true);assert.equal(c.publicState('x').days[1].letters,undefined);s.done();
});

test('Countdown: jede Ziffer gleich breit, Verwaltung mit weniger Reitern',()=>{
 assert.equal(front.steady('1:05'),'<i class="advent-n">1</i>:<i class="advent-n">0</i><i class="advent-n">5</i>');
 const read=file=>fs.readFileSync(path.join(__dirname,'../public/panel/'+file),'utf8');
 assert.match(read('admin.js'),/var TABS=\[\['klingel','Klingel & Töne'\],\['system','System'\]\];/);assert.match(read('admin.js'),/ctx\.addonCard/);
 assert.match(read('rules.js'),/var TABS=\[\['meldungen','Meldungen'\],\['energie','Heizung & Energie'\]\];/);
});

test('Hinweis-Popup richtet sich nach dem Serverstand: Zeitpunkt der Vollständigkeit wird gemeldet',()=>{
 const s=setup(berlinTime('2026-12-04','07:00')),c=s.calendar;
 for(const who of ['kind1','kind2','kind3','eltern'])c.adminAction('solve',{day:4,profile:who});
 let day=c.publicState('x').days[1];assert.equal(day.completeAt,berlinTime('2026-12-04','07:00'));assert.equal(day.doneAt,undefined);
 s.tick(60000);c.teamAnswer(4,'Garten');day=c.publicState('x').days[1];assert.equal(day.doneAt,berlinTime('2026-12-04','07:01'));s.done();
});

test('Ohne Auswahl bekommt nur das Küchen-iPad den Kalender; eine eigene Auswahl geht vor',()=>{
 const {kitchenTablets}=require('../src/advent-routes');
 const pads=[{id:'a',name:'Küche'},{id:'b',name:'Flur',room:'kuche'},{id:'c',name:'Kinderzimmer',room:'k1'},{id:'d',name:'Kueche alt'}];
 assert.deepEqual(kitchenTablets(pads),['a','b','d']);
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'advent-k-'));
 const c=createAdvent(bundle,path.join(dir,'s.json'),'p',()=>berlinTime('2026-12-03','18:31'),false,()=>['a']);
 assert.equal(c.publicState('a').card,true);assert.ok(c.publicState('a').popup);assert.equal(c.publicState('c').card,false);assert.equal(c.publicState('c').popup,null);
 c.adminAction('card',{tablet:'c',on:true});assert.equal(c.publicState('a').card,true);c.adminAction('card',{tablet:'a',on:false});c.adminAction('card',{tablet:'c',on:false});
 assert.equal(c.publicState('a').card,false,'ausgeschaltet bleibt ausgeschaltet');fs.rmSync(dir,{recursive:true,force:true});
});

test('Das gemeinsame Ergebnis nennt, wer was beigesteuert hat – erst wenn alle vier gelöst haben',()=>{
 const s=setup(berlinTime('2026-12-03','19:00')),c=s.calendar;c.answer('kind1',3,'6');assert.equal(c.publicState('x').days[0].parts,undefined);
 solveAll(c,3,'6');assert.deepEqual(c.publicState('x').days[0].parts[1],{name:'kind2',value:'6'});s.done();
});

test('Gesperrter Ton: Freigabe bleibt möglich, und der Tipp auf das Popup lässt es klingen',()=>{
 const live=fs.readFileSync(path.join(__dirname,'../public/panel/live.js'),'utf8'),front=fs.readFileSync(path.join(__dirname,'../public/panel/advent.js'),'utf8');
 assert.match(live,/if\(!audio\.paused\)\{finishAudioActivation\('busy'\)/);assert.match(live,/dialog\.type==='startup'/);
 assert.match(front,/!ctx\.soundReady\(\)&&data&&data\.sounds\.popup\)\{ctx\.gesturePlay/);
});

test('Testmodus: Uhr zurückstellen bringt das Popup auch auf demselben iPad wieder',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'advent-t-'));let now=berlinTime('2026-12-02','20:00');
 const c=createAdvent(bundle,path.join(dir,'s.json'),'p',()=>now,true,()=>['a']);
 c.adminAction('test-time',{time:'2026-12-03T18:31'});const first=c.publicState('a').popup.id;
 now+=5000;c.adminAction('test-time',{time:'2026-12-03T18:31'});assert.notEqual(c.publicState('a').popup.id,first);fs.rmSync(dir,{recursive:true,force:true});
});

test('Töne: Adresse mit .mp3 und ohne Zwischenspeicher',()=>{
 const front=fs.readFileSync(path.join(__dirname,'../public/panel/advent.js'),'utf8'),routes=fs.readFileSync(path.join(__dirname,'../src/advent-routes.ts'),'utf8');
 assert.doesNotMatch(front,/asset\/(popup|door|success|team)Sound'/);assert.match(front,/asset\/popupSound\.mp3/);assert.match(routes,/startsWith\("audio\/"\) \? "no-store"/);
});

test('Nach dem letzten geplanten Tag läuft der Countdown zum nächsten Datum weiter',()=>{
 const s=setup(berlinTime('2026-12-05','12:00')),c=s.calendar;
 assert.deepEqual(c.publicState('x').next,{day:6,releaseAt:berlinTime('2026-12-06','00:00')});
 s.set(berlinTime('2026-12-06','00:01'));assert.equal(c.publicState('x').next.day,7);
 s.set(berlinTime('2026-12-24','09:00'));assert.equal(c.publicState('x').next,null);s.done();
});

test('Adventskalender als Kachel: das iPad bekommt Karte und Popup, die Küche dann nicht mehr von selbst',()=>{
 const {kitchenTablets}=require('../src/advent-routes');const {createTabletRegistry}=require('../src/tablets');
 const pads=[{id:'a',name:'Küche'},{id:'b',name:'Flur',tile:true}];assert.deepEqual(kitchenTablets(pads),[]);
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'advent-kk-'));
 const c=createAdvent(bundle,path.join(dir,'s.json'),'p',()=>berlinTime('2026-12-03','18:31'),false,()=>kitchenTablets(pads),id=>id==='b');
 assert.equal(c.publicState('b').card,true);assert.ok(c.publicState('b').popup);assert.equal(c.publicState('a').card,false);
 const reg=createTabletRegistry(path.join(dir,'t.json'),{});reg.sync('tablet0000009',{page:'',userAgent:'',ip:'',localConfig:{}});
 assert.deepEqual(reg.updateConfig('tablet0000009',{home:{main:'rooms',tiles:['advent','energy','gate']}}).config.home.tiles,['advent','energy','gate']);
 fs.rmSync(dir,{recursive:true,force:true});
});

test('Der Teamknopf sagt deutlich, dass ein zweites iPad mitdrücken muss',()=>{
 const code=require('node:fs').readFileSync(require('node:path').join(__dirname,'../public/panel/advent.js'),'utf8');
 assert.match(code,/auf einem anderen iPad mitdrücken/);assert.match(code,/Der zweite Knopf fehlt noch/);
});
