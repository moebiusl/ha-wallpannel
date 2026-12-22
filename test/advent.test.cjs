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

const taps={...bundle,days:[{day:6,date:'2026-12-06',release:'00:00',type:'reveal',team:{hint:'geheim-d'},tasks:{
  kind1:task('',{input:'pick',answers:['a,c'],items:[{id:'a',label:'Eins',image:'sym'},{id:'b',label:'Zwei'},{id:'c',label:'Drei'}]}),
  kind2:task('8',{input:'words',answers:['w1','w2'],items:[{id:'w0',label:'a'},{id:'w1',label:'b'},{id:'w2',label:'b'}]}),
  kind3:task('',{input:'sort',answers:['q,p'],items:[{id:'p',label:'Blau'},{id:'q',label:'Gelb'}]}),
  eltern:task('5')}}],assets:{teil0:{type:'image/png',data:'AA=='},teil1:{type:'image/png',data:'AA=='},teil2:{type:'image/png',data:'AA=='},teil3:{type:'image/png',data:'AA=='},sym:{type:'image/svg+xml',data:'AA=='}}};
test('Antipp-Rätsel: Auswahl ohne, Reihenfolge mit Rangfolge',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'advent-'));let now=berlinTime('2026-12-05','23:59');
 const c=createAdvent(taps,path.join(dir,'s.json'),'geheim',()=>now);assert.equal(c.asset('sym'),null);
 now=berlinTime('2026-12-06','00:01');
 const shown=c.task('kind1',6,'t');assert.equal(shown.wanted,2);assert.doesNotMatch(JSON.stringify(shown),/answers|a,c/);assert(c.asset('sym'));
 assert.equal(c.answer('kind1',6,'a').correct,false);assert.equal(c.answer('kind1',6,'c,a').correct,true);
 assert.equal(c.answer('kind2',6,'w0').correct,false);assert.equal(c.answer('kind2',6,'w2').correct,true);
 assert.equal(c.answer('kind3',6,'p,q').correct,false);assert.equal(c.answer('kind3',6,'q,p').correct,true);
 assert.doesNotMatch(JSON.stringify(c.publicState('t')),/geheim-d/);assert.equal(c.answer('eltern',6,'5').dayDone,true);
 assert.equal(c.publicState('t').days[0].hint,'geheim-d');assert.match(JSON.stringify(c.overview().log),/Blau, Gelb/);
 fs.rmSync(dir,{recursive:true,force:true});
});

const spiele={...bundle,days:[{day:7,date:'2026-12-07',release:'00:00',type:'reveal',team:{question:'?',answers:['Ende'],input:'abc',hint:'geheim-e',symbol:'sym'},tasks:{
  kind1:task('',{input:'puzzle',answers:['0,1,2,3'],puzzle:{image:'teil',rows:2,cols:2,shuffle:[3,2,1,0]}}),
  kind2:task('',{input:'memory',answers:['a+c,b+d'],items:[]}),
  kind3:task('',{input:'abc',answers:['Eis']}),
  eltern:task('',{input:'nonogram',answers:['0110'],nonogram:{rows:[[1],[1]],cols:[[1],[1]]}})}}],
 chapters:[{id:'k1',day:7,date:'2026-12-07',release:'18:00',title:'Eins',requires:[7],intro:'i',outro:'geheim-schluss',outroImage:'ende',call:{caller:'wer',text:'geheim-anruf',ring:'ring',voice:'stimme'},
   steps:[{title:'a',text:'f1',input:'number',answers:['12']},{title:'b',text:'f2',input:'words',answers:['x1'],items:[{id:'x1',label:'X',image:'spaet'}]}]},
  {id:'k2',day:7,date:'2026-12-07',release:'18:00',title:'Zwei',requires:[],intro:'i',outro:'o',steps:[{title:'a',text:'f',input:'number',answers:['1']}]}],
 assets:Object.fromEntries(['card','sym','teil','spaet','ende','ring','stimme'].map(n=>[n,{type:'image/png',data:'AA=='}]))};
test('Kleine Spiele werden auf dem Server geprüft; Kapitel öffnen erst zur Uhrzeit, mit allen Tagen und der Reihe nach',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'advent-'));let now=berlinTime('2026-12-07','08:00');
 const c=createAdvent(spiele,path.join(dir,'s.json'),'geheim',()=>now);
 assert.deepEqual(c.task('kind3',7,'t').letters,[]);
 assert.equal(c.answer('kind1',7,'3,2,1,0').correct,false);assert.equal(c.answer('kind1',7,'0,1,2,3').correct,true);
 assert.equal(c.answer('kind2',7,'d+b,c+a').correct,true);assert.equal(c.answer('kind3',7,'EIS').correct,true);
 assert.equal(c.answer('eltern',7,'0100').correct,false);assert.equal(c.answer('eltern',7,'0110').correct,true);
 const day=c.publicState('t').days[0];assert.equal(day.teamInput,'abc');assert.equal(day.letters,undefined);assert.equal(c.asset('sym'),null);
 assert.throws(()=>c.chapter('k1'),/noch zu/);assert.equal(c.publicState('t').chapters[0].title,'');
 now=berlinTime('2026-12-07','18:00');
 assert.deepEqual(c.publicState('t').chapters[0].missing,[7]);assert.throws(()=>c.chapter('k1'),/fehlt/);
 assert.equal(c.teamAnswer(7,'ende').correct,true);assert(c.asset('sym'));assert.equal(c.publicState('t').hints[0].symbol,'sym');
 assert.throws(()=>c.chapter('k2'),/fehlt/);
 const first=c.chapter('k1');assert.doesNotMatch(JSON.stringify(first),/geheim|"12"|answers/);assert.equal(c.asset('spaet'),null);assert.equal(c.asset('stimme'),null);
 assert.equal(c.chapterAnswer('k1',0,'13').correct,false);assert.equal(c.chapterAnswer('k1',0,'12').chapter.step,1);assert(c.asset('spaet'));
 assert.equal(c.chapterAnswer('k1',0,'12').chapter.step,1,'ein zweites iPad springt nicht weiter');assert.equal(c.asset('ende'),null);
 const end=c.chapterAnswer('k1',1,'x1').chapter;assert.equal(end.done,true);assert.equal(end.call.text,'geheim-anruf');assert(c.asset('stimme'));assert(c.asset('ende'));
 assert.equal(c.publicState('t').chapters[1].ready,true);
 const token=c.adminLogin('geheim');c.requireAdmin(token);c.adminAction('chapter-reset',{chapter:'k1'});assert.equal(c.publicState('t').chapters[0].done,false);assert.equal(c.asset('stimme'),null);
 fs.rmSync(dir,{recursive:true,force:true});
});

test('Das Spielemodul ist für alte iPads geschrieben',()=>{
 const code=fs.readFileSync(path.join(__dirname,'../public/panel/advent-games.js'),'utf8');
 assert.doesNotMatch(code,/=>|\blet\b|\bconst\b|\.find\(|\.includes\(|\.closest\(/);
});

test('Quersummen-Animation: die Zahl kommt erst nach der richtigen Antwort',()=>{
 const b={...bundle,days:[{day:6,date:'2026-12-06',release:'00:00',type:'reveal',team:{hint:'h',note:'n'},tasks:four(()=>task('',{input:'number',answers:['1234'],digitSum:true}))}]};
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'advent-'));b.days[0].tasks.kind1.praise='erklaert';const c=createAdvent(b,path.join(dir,'s.json'),'p',()=>berlinTime('2026-12-06','10:00'));
 assert.equal(c.task('kind1',6,'t').praise,'');assert.equal(c.task('kind1',6,'t').digits,'');assert.equal(c.answer('kind1',6,'9').digits,'');const done=c.answer('kind1',6,'1234');assert.equal(done.digits,'1234');assert.equal(done.praise,'erklaert');
 for(const w of ['kind2','kind3','eltern']){c.answer(w,6,'1234');}assert.equal(c.publicState('t').days[0].note,'n');fs.rmSync(dir,{recursive:true,force:true});
});

test('Fundkarten ins Schloss: nur die richtigen in der richtigen Reihenfolge; Wischen meldet sich mit „frei“',()=>{
 const b={...bundle,days:[],chapters:[{id:'k',day:6,date:'2026-12-06',release:'00:00',title:'T',requires:[],intro:'i',outro:'o',
  steps:[{title:'a',text:'f',input:'wipe',answers:['frei'],items:[{id:'s',label:'',image:'card'}]},{title:'b',text:'f',input:'lock',answers:['x,y'],items:[{id:'x',label:'1',note:'3.12.'},{id:'y',label:'2'},{id:'z',label:'3'}]}]}]};
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'advent-'));const c=createAdvent(b,path.join(dir,'s.json'),'p',()=>berlinTime('2026-12-06','10:00'));
 assert.equal(c.chapterAnswer('k',0,'frei').correct,true);const view=c.chapter('k').task;assert.equal(view.wanted,2);assert.equal(view.items[0].note,'3.12.');assert.doesNotMatch(JSON.stringify(view),/x,y/);
 assert.equal(c.chapterAnswer('k',1,'y,x').correct,false);assert.equal(c.chapterAnswer('k',1,'x,y').chapter.done,true);fs.rmSync(dir,{recursive:true,force:true});
});

test('Schattenplätze: Lücken bleiben leer, die Ordnung erscheint erst nach dem Kapitel',()=>{
 const step={title:'a',text:'f',input:'match',answers:['x,y'],items:[{id:'y',label:'2'},{id:'x',label:'1'}],shadows:[{image:'card',want:'x'},{image:'card'},{image:'card',want:'y'}]};
 const b={...bundle,days:[],chapters:[{id:'k',day:13,date:'2026-12-13',release:'00:00',title:'T',requires:[],intro:'i',outro:'o',steps:[step]}]};
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'advent-'));const c=createAdvent(b,path.join(dir,'s.json'),'p',()=>berlinTime('2026-12-13','10:00'));
 assert.deepEqual(c.chapter('k').rows,[]);assert.equal(c.chapterAnswer('k',0,'y,x').correct,false);
 assert.deepEqual(c.chapterAnswer('k',0,'x,y').chapter.rows.map(r=>r.label),['1','','2']);fs.rmSync(dir,{recursive:true,force:true});
});

test('Neue Bretter: Leitung, Wichtel-Weg, Wortpaare und Symbolcode prüft der Server',()=>{
 const {circuitLit,mazeSolved,codeFeedback}=require('../src/advent');
 const circuit={cols:2,tiles:[{shape:'straight',rotation:1},{shape:'corner',rotation:0},{shape:'corner',rotation:0},{shape:'straight',rotation:0}]};
 assert.equal(circuitLit({cols:2,tiles:circuit.tiles.slice(0,2)},[0,0]),false);
 assert.equal(circuitLit({cols:2,tiles:[{shape:'straight',rotation:0},{shape:'straight',rotation:0}]},[0,0]),true);
 assert.equal(circuitLit({cols:2,tiles:[{shape:'straight',rotation:0},{shape:'straight',rotation:0}]},[1,0]),false);
 const maze=['S.#','#..','##Z'];
 assert.equal(mazeSolved(maze,'RDRD'),true);assert.equal(mazeSolved(maze,'RR'),false);assert.equal(mazeSolved(maze,'RDR'),false);assert.equal(mazeSolved(maze,'XX'),false);
 assert.deepEqual(codeFeedback({answers:['a,b,c']},'a,c,d'),{symbols:2,places:1});
 assert.deepEqual(codeFeedback({answers:['a,b,c']},'a,a,a'),{symbols:0,places:0});
 const days=[{day:3,date:'2026-12-03',release:'00:00',type:'reveal',team:{hint:'x'},tasks:{
  kind1:task('',{input:'pairs',answers:['a+b,c+d']}),kind2:task('',{input:'code',answers:['a,b,c']}),
  kind3:task('',{input:'maze',maze,answers:undefined}),eltern:task('',{input:'spots',answers:['p,q'],spots:[{id:'p',x:1,y:1,r:3},{id:'q',x:9,y:9,r:3}]})}}];
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'advent-'));const c=createAdvent({...bundle,days},path.join(dir,'state.json'),'geheim',()=>berlinTime('2026-12-03','10:00'));
 assert.equal(c.answer('kind1',3,'b+a,c+d').correct,false);assert.equal(c.answer('kind1',3,'c+d,a+b').correct,true);
 for(let i=0;i<5;i++){const wrong=c.answer('kind2',3,'a,c,d');assert.equal(wrong.lockedFor,0);assert.deepEqual(wrong.feedback,{symbols:2,places:1});}
 assert.equal(c.answer('kind2',3,'a,b,c').correct,true);
 assert.equal(c.answer('kind3',3,'RDRD').correct,true);assert.equal(c.answer('eltern',3,'q,p').correct,true);
 fs.rmSync(dir,{recursive:true,force:true});
});

test('Bretter und Panel sind für alte iPads geschrieben und werden geladen',()=>{
 for(const file of ['advent-boards.js','advent-games.js','advent-arcade.js','advent-finale.js']){const code=fs.readFileSync(path.join(__dirname,'../public/panel/'+file),'utf8');assert.doesNotMatch(code,/=>|\bconst\b|\blet\b|\.find\(|\.includes\(|\.closest\(|\.replaceAll\(|`/);
  /* Alte Safari-Versionen lehnen im Strict-Modus Funktionsdeklarationen in Blöcken ab und laden dann die ganze Datei nicht. */
  const acorn=require('acorn'),walk=require('acorn-walk'),ast=acorn.parse(code,{ecmaVersion:5}),bad=[];
  walk.ancestor(ast,{FunctionDeclaration(n,st,anc){const p=anc[anc.length-2],g=anc[anc.length-3];if(p.type==='BlockStatement'&&!(g&&/Function/.test(g.type))){bad.push(n.id.name);}}});
  assert.deepEqual(bad,[],file+': Funktion in einem Block (alte iPads): '+bad.join(', '));}
 assert.match(fs.readFileSync(path.join(__dirname,'../public/panel/index.html'),'utf8'),/"advent-boards\.js","advent-games\.js", "advent-arcade\.js", "advent-finale\.js", "advent\.js"/);
});

test('Spielhalle: Spielregeln, leichteres Ziel nach drei Runden und ein lösbares Schiebe-Level',()=>{
 const arcade=require('../public/panel/advent-arcade.js');
 assert.deepEqual(arcade.slide([2,2,2,0]),[4,2,0,0]);assert.equal(arcade.line([1,1,1,0,0,0,0,0,0],3,3,3),1);assert.equal(arcade.line([1,0,0,2,0,0,0,0,1],3,3,3),0);
 assert.equal(arcade.relaxed('flyer',6,2),6);assert.equal(arcade.relaxed('flyer',6,3),4);assert.equal(arcade.relaxed('merge',128,3),64);assert.equal(arcade.relaxed('four',1,9),1);
 assert.ok(arcade.levels>=5);
 for(let level=0;level<arcade.levels;level++){
 const key=s=>s.me+'|'+s.boxes.map(String).sort();const seen=new Set();let queue=[arcade.sokobanStart(level)],solved=false;
 while(queue.length&&!solved){const s=queue.shift();for(const [r,c] of [[0,1],[0,-1],[1,0],[-1,0]]){const n={walls:s.walls,goals:s.goals,me:s.me.slice(),boxes:s.boxes.map(b=>b.slice())};if(!arcade.sokobanMove(n,r,c)||seen.has(key(n)))continue;seen.add(key(n));if(arcade.sokobanDone(n)){solved=true;break;}queue.push(n);}}
 assert.ok(solved,'Level '+level+' lösbar');
 }
});

test('Spielhalle: ein Spiel wird erst durch sein Türchen frei, nach dem Kalender sind alle frei',()=>{
 const days=[{day:3,date:'2026-12-03',release:'00:00',type:'reveal',team:{hint:'x'},tasks:{kind1:task('',{input:'arcade',answers:['geschafft'],arcade:{game:'flyer',goal:6}})}},
  {day:9,date:'2026-12-09',release:'00:00',type:'reveal',team:{hint:'y'},tasks:{kind1:task('',{input:'arcade',answers:['geschafft'],arcade:{game:'snake',goal:8}})}}];
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'advent-'));let now=berlinTime('2026-12-03','10:00');const c=createAdvent({...bundle,days},path.join(dir,'state.json'),'geheim',()=>now);
 assert.deepEqual(c.publicState('x').games,[{game:'',day:3,unlocked:false},{game:'',day:9,unlocked:false}]);
 assert.equal(c.answer('kind1',3,'6').correct,false);assert.equal(c.answer('kind1',3,'geschafft').correct,true);
 assert.equal(c.publicState('x').games[0].unlocked,true);
 now=berlinTime('2027-01-05','10:00');assert.ok(c.publicState('x').games.every(g=>g.unlocked&&g.game));
 fs.rmSync(dir,{recursive:true,force:true});
});

test('Spielhalle: jedes Spiel läuft mit wahllosen Eingaben ohne Fehler',()=>{
 const arcade=require('../public/panel/advent-arcade.js');
 const paint=new Proxy({},{get:(t,k)=>k==='createLinearGradient'?()=>({addColorStop(){}}):k in t?t[k]:()=>{},set:(t,k,v)=>{t[k]=v;return true;}});
 let seed=7;const real=Math.random;Math.random=()=>(seed=(seed*16807)%2147483647)/2147483647;
 try{for(const name of Object.keys(arcade.info)){assert.ok(arcade.games[name],name);
  for(let round=0;round<3;round++){let over=false,score=0;const game=arcade.games[name]({easy:round===2,local:round===1,shared:{},score:v=>{score=v;},lose:()=>{over=true;}});
   for(let i=0;i<3000&&!over;i++){game.step(0.033);if(i%7===0){const x=Math.random()*640,y=Math.random()*420;if(game.tap)game.tap(x,y);if(game.drag)game.drag(x,y);if(game.swipe)game.swipe(['left','right','up','down'][i%4]);}if(i%50===0)game.draw(paint);}
   game.draw(paint);assert.ok(Number.isFinite(score),name);}
 }}finally{Math.random=real;}
});

test('Brief: erst ein Wisch quer durch den Umschlag schneidet ihn auf',()=>{
 const {crosses}=require('../public/panel/advent-arcade.js'),box={x:100,y:100,w:400,h:250};
 assert.equal(crosses([{x:50,y:200},{x:180,y:210}],box),false);assert.equal(crosses([{x:80,y:40},{x:560,y:40}],box),false);
 assert.equal(crosses([{x:90,y:200},{x:130,y:205},{x:300,y:220},{x:420,y:230}],box),true);assert.equal(crosses([],box),false);
});

test('Weihnachts-Ninja: ein Wisch durch ein Geschenk zählt, ein bloßer Tipp nicht',()=>{
 const arcade=require('../public/panel/advent-arcade.js');const real=Math.random;Math.random=()=>0.5;
 try{let score=0;const game=arcade.games.ninja({easy:false,shared:{},score:v=>{score=v;},lose:()=>{}});
  for(let i=0;i<30;i++)game.step(0.033);game.tap(320,210);assert.equal(score,0);
  for(let y=60;y<=440&&!score;y+=20){game.tap(0,y);game.drag(640,y);}assert.ok(score>=1);
 }finally{Math.random=real;}
});

test('Im Panel überschreibt keine Funktion eine andere gleichen Namens im selben Bereich',()=>{
 const ts=require('typescript'),found=[];
 for(const file of fs.readdirSync(path.join(__dirname,'../public/panel')).filter(name=>name.endsWith('.js'))){
  const source=ts.createSourceFile(file,fs.readFileSync(path.join(__dirname,'../public/panel/'+file),'utf8'),ts.ScriptTarget.ES5,true,ts.ScriptKind.JS);
  const visit=node=>{if(node.statements){const names=node.statements.filter(ts.isFunctionDeclaration).map(f=>f.name&&f.name.text);for(const name of new Set(names.filter((n,i)=>names.indexOf(n)!==i)))found.push(file+': '+name);}ts.forEachChild(node,visit);};visit(source);
 }
 assert.deepEqual(found,[]);
});

test('Zwei iPads: die gewählten Namen stehen bei beiden, ohne Markup',()=>{
 const {createMatches}=require('../src/arcade-match');const m=createMatches(()=>1000);
 const made=m.create('four','a','b','Küche','<i>Anna</i>');assert.deepEqual(made.names,['iAnna/i','']);
 assert.equal(m.invitation('b').from,'iAnna/i (Küche)');
 assert.deepEqual(m.join(made.id,'b','Ben').names,['iAnna/i','Ben']);assert.deepEqual(m.state(made.id,'a').names,['iAnna/i','Ben']);
});

test('Bestenliste: bestes Ergebnis je Name, Top 3, nur gültige Eingaben',()=>{
 const {createScores}=require('../src/arcade-scores');const dir=fs.mkdtempSync(path.join(os.tmpdir(),'scores-')),file=path.join(dir,'s.json');const s=createScores(file);
 s.add('snake','Anna',4);s.add('snake','anna',2);s.add('snake','Ben',9);s.add('snake','<b>Cleo</b>',1);s.add('snake','Dora',7);
 assert.deepEqual(s.top('snake'),[{name:'Ben',score:9},{name:'Dora',score:7},{name:'Anna',score:4}]);
 assert.deepEqual(createScores(file).all(),{snake:s.top('snake')});
 for(const bad of [['four','A',1],['__proto__','A',1],['snake','  ',1],['snake','A',0],['snake','A',1.5],['snake','A','9'],['snake','A',1e9]])assert.throws(()=>s.add(...bad));
 assert.ok(!JSON.stringify(createScores(file).all()).includes('<'));
 fs.rmSync(dir,{recursive:true,force:true});
});

test('Zwei iPads: nur wer dran ist, darf legen; Steine fallen nach unten; Fremde sehen nichts',()=>{
 const {createMatches}=require('../src/arcade-match');let now=1000;const m=createMatches(()=>now);
 assert.throws(()=>m.create('four','a','a','A'),/anderes iPad/);assert.throws(()=>m.create('snake','a','b','A'),/anderes iPad/);
 const id=m.create('four','a','b','Küche').id;assert.deepEqual(m.invitation('b'),{id,game:'four',from:'Küche'});assert.equal(m.invitation('c'),null);assert.throws(()=>m.state(id,'c'),/nicht mehr/);
 assert.equal(m.move(id,'a',35).cells[35],0,'vor dem Beitritt');m.join(id,'b');assert.equal(m.invitation('b'),null);
 assert.equal(m.move(id,'a',0).cells[0],0,'schwebend');assert.equal(m.move(id,'b',35).cells[35],0,'nicht dran');assert.equal(m.move(id,'a',35).turn,2);
 for(const [who,at] of [['b',36],['a',28],['b',37],['a',21],['b',38],['a',14]])m.move(id,who,at);
 const end=m.state(id,'b');assert.equal(end.winner,1);assert.equal(end.over,true);assert.equal(end.me,2);
 now+=11*60000;assert.throws(()=>m.state(id,'a'),/nicht mehr/);
});

test('Zwei iPads: das Brett folgt dem Server und meldet nur eigene Züge',()=>{
 const arcade=require('../public/panel/advent-arcade.js');
 let match={me:2,turn:1,cells:Array(42).fill(0),winner:0,over:false},sent=[],score=0;
 const game=arcade.games.four({net:{me:2,state:()=>match,move:at=>sent.push(at)},local:false,easy:false,shared:{},score:v=>{score=v;},lose(){}});
 game.step(0.1);game.tap(320,100);assert.deepEqual(sent,[]);
 match={...match,turn:2,cells:match.cells.map((v,i)=>i===38?1:0)};game.step(0.1);game.tap(320,100);assert.deepEqual(sent,[31]);
 match={...match,over:true,winner:1};for(let i=0;i<30;i++)game.step(0.1);assert.equal(score,1);
});

test('Wichtel-Weg in den Games: immer neue, lösbare Labyrinthe und Spielablauf per Tippen',()=>{
 const arcade=require('../public/panel/advent-arcade.js');
 const realRandom=Math.random,seeded=n=>{let s=n;Math.random=()=>{s=(s*16807)%2147483647;return s/2147483647;};};
 try{
  const seen=new Set();
  for(let n=1;n<=20;n++){seeded(n*977);const g=arcade.mazeMake();const len=arcade.mazeLength(g,g.length,g[0].length);assert.ok(len>=10&&len<=60,'Länge '+len);seen.add(g.map(r=>r.join('')).join('/'));}
  assert.ok(seen.size>=15,'Labyrinthe unterscheiden sich');
  // Dasselbe Labyrinth zweimal erzeugen: einmal zum Planen des Wegs, einmal im Spiel.
  seeded(4242);const g=arcade.mazeMake();
  const R=g.length,C=g[0].length,prev={},queue=[[1,1]];prev['1,1']='';
  for(let i=0;i<queue.length;i++){const [r,c]=queue[i];for(const [d,dr,dc] of [['U',-1,0],['D',1,0],['L',0,-1],['R',0,1]]){const k=(r+dr)+','+(c+dc);if(!g[r+dr][c+dc]&&prev[k]===undefined){prev[k]=prev[r+','+c]+d;queue.push([r+dr,c+dc]);}}}
  const way=prev[(R-2)+','+(C-2)],pads={U:[555,92],L:[503,148],R:[607,148],D:[555,204]};
  let scored=0;const api={easy:false,free:true,shared:{},score:()=>{scored++;},lose:()=>{}};
  seeded(4242);const run=arcade.games.labyrinth(api);
  run.tap(599,284);for(let i=0;i<10;i++){run.step(0.2);}assert.equal(scored,0,'ohne Schritte kein Start');
  run.tap(pads.U[0],pads.U[1]);run.tap(599,284);for(let i=0;i<10;i++){run.step(0.2);}assert.equal(scored,0,'Wand oder falsches Ziel gewinnt nicht');
  run.tap(523,284);
  for(const m of way){run.tap(pads[m][0],pads[m][1]);}
  run.tap(599,284);for(let i=0;i<way.length+5;i++){run.step(0.2);}
  assert.equal(scored,1,'richtiger Weg gewinnt');
 }finally{Math.random=realRandom;}
});

const finale={date:'2026-12-24',release:'00:00',
 columns:{kind1:{nord:'50',ost:'12'},kind2:{nord:'57',ost:'61'},kind3:{nord:'41',ost:'38'},eltern:{nord:'82',ost:'66'}},
 symbols:{nord:['a','b','c','d'],ost:['e','f','g','h']},clues:[{symbol:'a',label:'A'}],message:['Hallo'],
 result:{lat:'50,574182',lon:'12,613866',pin:{lat:50.57411,lon:12.61388}},
 stages:[{asset:'k1',zoom:4,x:0.5,y:0.5},{asset:'k2',zoom:6,x:0.5,y:0.5}],film:'film',poster:'poster',
 voucher:{title:'GUTSCHEIN',subtitle:'s',text:'t',valid:'v'}};
const fbundle={...bundle,days:[bundle.days[1]],finale,assets:{...bundle.assets,a:{type:'image/svg+xml',data:'AA=='},k1:{type:'image/jpeg',data:'AA=='},film:{type:'video/mp4',data:'AA=='},poster:{type:'image/jpeg',data:'AA=='}}};
function fsetup(at){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'advent-'));let now=at,real=at;
 const calendar=createAdvent(fbundle,path.join(dir,'state.json'),'geheim',()=>real);
 return {calendar,dir,set:v=>{real=v;},done:()=>fs.rmSync(dir,{recursive:true,force:true})};
}
test('Finale: vor 00:00 zu, danach Spalten nur mit den richtigen Zahlen, Ziel erst nach dem gemeinsamen Lesen',()=>{
 const s=fsetup(berlinTime('2026-12-23','12:00'));
 assert.equal(s.calendar.finaleView().released,false);assert.equal(s.calendar.finaleView().people,undefined);
 assert.equal(s.calendar.publicState('').next.day,24);
 assert.throws(()=>s.calendar.finaleColumn('kind1','50','12'),/noch zu/);
 s.set(berlinTime('2026-12-24','00:00'));
 let view=s.calendar.finaleView();assert.equal(view.released,true);assert.equal(view.result,undefined);assert.equal(view.stages.length,1);
 assert.ok(s.calendar.asset('k1'));assert.equal(s.calendar.asset('k2'),null);assert.equal(s.calendar.asset('film'),null);assert.ok(s.calendar.asset('a'));
 assert.throws(()=>s.calendar.finaleColumn('kind1','57','12'),/passt noch nicht/);
 assert.doesNotThrow(()=>s.calendar.finalePress('t1',1),'Halten geht auch ohne eingesetzte Spalten');s.calendar.finalePress('t1',0);
 ['kind1','kind2','kind3'].forEach(id=>s.calendar.finaleColumn(id,finale.columns[id].nord,finale.columns[id].ost));
 assert.equal(s.calendar.finaleView().all,false);
 view=s.calendar.finaleColumn('eltern','82','66');assert.equal(view.all,true);assert.equal(view.read,0);
 s.done();
});
test('Finale: gemeinsam halten zählt Finger aller iPads und bricht beim Loslassen ab',()=>{
 const s=fsetup(berlinTime('2026-12-24','00:00'));
 ['kind1','kind2','kind3','eltern'].forEach(id=>s.calendar.finaleColumn(id,finale.columns[id].nord,finale.columns[id].ost));
 const t0=berlinTime('2026-12-24','00:00');
 let view=s.calendar.finalePress('a',2);assert.equal(view.hold.have,2);assert.equal(view.hold.need,5);assert.equal(view.hold.heldMs,0);
 s.set(t0+1000);view=s.calendar.finalePress('b',3);assert.equal(view.hold.have,5);
 s.set(t0+2000);view=s.calendar.finalePress('a',0);assert.equal(view.hold.have,3);assert.equal(view.read,0);
 s.set(t0+2500);view=s.calendar.finalePress('a',2);assert.equal(view.hold.have,5);
 s.set(t0+5200);view=s.calendar.finalePress('a',2);view=s.calendar.finalePress('b',3);assert.equal(view.read,0,'Die Zeit zählt erst ab dem Moment, an dem wieder alle halten');
 s.set(t0+5600);view=s.calendar.finalePress('b',3);view=s.calendar.finalePress('a',2);
 s.set(t0+8200);view=s.calendar.finalePress('a',5);assert.ok(view.read>0,'nach drei Sekunden gemeinsam gelesen');
 assert.equal(view.result.lat,'50,574182');assert.equal(view.stages.length,2);assert.ok(s.calendar.asset('k1'));assert.ok(s.calendar.asset('film'));
 s.done();
});
test('Finale: Statistik zählt echte Werte (gelöst, falsch, Minuten, Spiele)',()=>{
 const sb={...fbundle,days:[bundle.days[0]]};
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'advent-'));let now=berlinTime('2026-12-03','19:00');
 const c=createAdvent(sb,path.join(dir,'state.json'),'geheim',()=>now);
 c.task('kind1',3,'ipad1');c.answer('kind1',3,'1');c.answer('kind1',3,'2');
 now+=180000;c.answer('kind1',3,'6');
 ['kind2','kind3','eltern'].forEach(w=>{c.task(w,3,'ipad1');now+=60000;c.answer(w,3,'6');});
 now=berlinTime('2026-12-24','00:00');
 ['kind1','kind2','kind3','eltern'].forEach(id=>c.finaleColumn(id,finale.columns[id].nord,finale.columns[id].ost));
 c.finalePress('a',5);now+=3500;c.finalePress('a',5);now+=100;const view=c.finalePress('a',5);
 assert.ok(view.read>0);const st=view.stats;
 assert.equal(st.fails,2,'zwei Fehlversuche');assert.equal(st.minutes,3+1+1+1);assert.equal(st.top.name.length>0,true);assert.equal(st.top.count,1);
 assert.equal(st.riddles>=4,true);assert.equal(st.clues,1);assert.equal(st.span,22);
 fs.rmSync(dir,{recursive:true,force:true});
});
test('Finale: Verwaltung kann öffnen, Uhrzeit ändern, Zeile für den Gutschein setzen und zurücksetzen',()=>{
 const s=fsetup(berlinTime('2026-12-23','12:00'));const token=admin(s.calendar);
 s.calendar.requireAdmin(token);
 let view=s.calendar.adminAction('finale-open',{});assert.equal(view.finale.released,true);
 view=s.calendar.adminAction('finale-time',{time:'17:00'});assert.equal(view.finale.released,false);
 assert.throws(()=>s.calendar.adminAction('finale-time',{time:'25:00'}),/HH:MM/);
 s.calendar.adminAction('finale-open',{});s.calendar.adminAction('finale-read',{});
 view=s.calendar.adminAction('finale-note',{note:'Im Mai 2027 <b>'});assert.equal(s.calendar.finaleView().voucher.note,'Im Mai 2027 b');
 view=s.calendar.adminAction('finale-reset',{});assert.equal(view.finale.released,false);
 s.done();
});
