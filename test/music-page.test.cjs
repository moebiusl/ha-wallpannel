const {test}=require('node:test');const assert=require('node:assert/strict');
const music=require('../public/panel/music-page.js');

const ui={esc:s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;'),icon:n=>'<svg data-i="'+n+'"></svg>',state:{view:'music'}};
const players=[
 {id:'media_player.kueche',name:'Küche',room:'kitchen',playing:false,title:'',subtitle:'',volume:20,artwork:''},
 {id:'media_player.wohn',name:'Wohnzimmer',room:'living',playing:true,title:'Titel <b>',subtitle:'Band',volume:35,artwork:'/api/media-artwork/media_player.wohn?v=abc'},
 {id:'media_player.weg',name:'Weg',room:'living',playing:true,unavailable:true,volume:0,artwork:''}
];

test('Anzeige: Laufender Player des eigenen iPads zuerst, nicht erreichbare nie',()=>{
 assert.equal(music.pick(players,['kitchen'],'').id,'media_player.wohn','laufend schlägt eigener Raum');
 assert.equal(music.pick([players[0],players[2]],['kitchen'],'').id,'media_player.kueche');
 assert.equal(music.pick(players,['kitchen'],'media_player.kueche').id,'media_player.kueche','gewählter bleibt');
 assert.equal(music.pick([players[2]],[],''),null);
});

test('Seite: Platte mit Cover, Drehung nur bei Wiedergabe, Text maskiert, Knöpfe nutzen die bekannten Aktionen',()=>{
 const page=music.create({ui,changed(){},players:()=>players,ownRooms:()=>['living']});
 const html=page.view();
 assert.match(html,/vinyl-wrap is-playing/);assert.match(html,/<img alt="" src="\/api\/media-artwork\/media_player\.wohn\?v=abc">/);
 assert.match(html,/Titel &lt;b>/);assert.doesNotMatch(html,/Titel <b>/);
 for(const a of ['music-previous','music-play','music-next'])assert.match(html,new RegExp('data-action="'+a+'" data-id="media_player.wohn"'));
 assert.match(html,/data-volume="media_player.wohn"/);
 assert.match(html,/data-action="music-pick"/,'zwei erreichbare Geräte: Auswahl');
 const idle=music.create({ui,changed(){},players:()=>[players[0]],ownRooms:()=>['kitchen']}).view();
 assert.doesNotMatch(idle,/is-playing/);assert.match(idle,/Keine Wiedergabe/);assert.doesNotMatch(idle,/music-pick/);
 assert.match(music.create({ui,changed(){},players:()=>[],ownRooms:()=>[]}).view(),/Kein Musikgerät/);
});

test('Auswahl merkt sich das Gerät und zeichnet neu',()=>{
 let n=0;const page=music.create({ui,changed(){n++;},players:()=>[players[0],players[1]],ownRooms:()=>[]});
 assert.equal(page.action('music-pick','media_player.kueche'),true);assert.equal(n,1);
 assert.match(page.view(),/data-action="music-play" data-id="media_player.kueche"/);
 assert.equal(page.action('x','y'),false);
});

test('Einstellung je iPad: Musikseite wird im Server und im Panel gespeichert, sonst fehlt der Schlüssel',()=>{
 const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),vm=require('node:vm');
 const env={module:{exports:{}}};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../public/panel/home.js'),'utf8'),env);const home=env.module.exports;
 assert.equal(home.settings({music:true}).music,true);assert.equal('music' in home.settings({}),false);assert.equal('music' in home.settings({music:'ja'}),false);
 const {createTabletRegistry}=require('../src/tablets');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wp-mus-')),reg=createTabletRegistry(path.join(dir,'t.json'),{});
 reg.sync('tablet0000001',{page:'',userAgent:'',ip:'',localConfig:{}});
 assert.equal(reg.updateConfig('tablet0000001',{home:{main:'rooms',tiles:[],music:true}}).config.home.music,true);
 assert.equal('music' in reg.updateConfig('tablet0000001',{home:{main:'rooms',tiles:[],music:'x'}}).config.home,false);
 fs.rmSync(dir,{recursive:true,force:true});
});

test('Die Seite ist im Panel eingebunden und in der Navigation bekannt',()=>{
 const fs=require('node:fs'),path=require('node:path'),root=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
 assert.match(root('public/panel/index.html'),/music-page\.js/);
 assert.equal(require('../public/navigation.js').parse('#music').view,'music');
 assert.match(root('public/panel/live.js'),/musicOn:function\(\)/);
});

test('Tonarm läuft mit dem Titel von außen nach innen und steht in Ruhe neben der Platte',()=>{
 const now=Date.parse('2026-12-24T12:00:00Z');
 const p={playing:true,duration:200,position:0,positionAt:'2026-12-24T12:00:00.123456+00:00'};
 assert.equal(music.position(p,now),0);
 assert.equal(music.position(p,now+100000),100,'läuft seit der Meldung weiter');
 assert.equal(music.position(p,now+999000),200,'nie über die Länge');
 assert.equal(music.armAngle(p,now),9);assert.equal(music.armAngle(p,now+200000),20);
 assert.ok(music.armAngle(p,now+100000)>9&&music.armAngle(p,now+100000)<20);
 assert.equal(music.armAngle({playing:false,duration:200},now),-4,'Pause: Arm hebt ab');
 const radio=music.armAngle({playing:true,duration:0},now);assert.ok(radio>9&&radio<20,'ohne Länge mittig');
 assert.equal(music.position({playing:false,duration:100,position:40,positionAt:'2026-01-01T00:00:00Z'},now),40,'Pause: Position bleibt');
});

test('Navigation: Musik steht links neben Wetter, Reihenfolge beim Wischen Musik, Wetter, Home',()=>{
 const fs=require('node:fs'),path=require('node:path'),js=fs.readFileSync(path.join(__dirname,'../public/mockup/mockup.js'),'utf8');
 assert.ok(js.indexOf("nav-music")>js.indexOf("nav-outside"),'Musik wird nach dem Wetterknopf vorangestellt, steht also links davon');
 assert.ok(js.indexOf("label: 'Musik'")>js.indexOf("label: 'Wetter'"));
 assert.match(fs.readFileSync(path.join(__dirname,'../src/panel-state.ts'),'utf8'),/media_position_updated_at/);
});

test('Raumauswahl: bis drei eine Reihe, ab vier zwei gleich lange Reihen (jede füllt die Breite)',()=>{
 const mk=n=>Array.from({length:n},(_,i)=>({id:'media_player.p'+i,name:'P'+i,room:'r'+i,playing:i===0,volume:10,artwork:''}));
 const rows=n=>(music.create({ui,changed(){},players:()=>mk(n),ownRooms:()=>[]}).view().match(/music-chip-row/g)||[]).length;
 assert.equal(rows(1),0);assert.equal(rows(2),1);assert.equal(rows(3),1);assert.equal(rows(4),2);assert.equal(rows(5),2);assert.equal(rows(6),2);
 const five=music.create({ui,changed(){},players:()=>mk(5),ownRooms:()=>[]}).view();
 assert.deepEqual(five.split('music-chip-row"').slice(1).map(r=>(r.split('</div>')[0].match(/data-action="music-pick"/g)||[]).length),[3,2]);
});

test('Hintergrund: Cover wird als weich verschwommenes Seitenbild gesetzt und beim Verlassen entfernt',()=>{
 const code=require('node:fs').readFileSync(require('node:path').join(__dirname,'../public/panel/music-page.js'),'utf8');
 assert.match(code,/\.main-shell/);assert.match(code,/drawImage\(img,0,0,16,12\)/);assert.match(code,/backdrop\(null\)/);
});

test('Die Platte wird beim Neuzeichnen nie aus dem Dokument genommen (sonst springt die Drehung auf 0)',()=>{
 const js=require('node:fs').readFileSync(require('node:path').join(__dirname,'../public/mockup/mockup.js'),'utf8');
 assert.match(js,/state\.view==='music'&&content\.querySelector\('\.vinyl-wrap'\)&&holder\.querySelector\('\.vinyl-wrap'\)/,'Musikseite wird an Ort und Stelle angeglichen (morph)');
 assert.doesNotMatch(js,/retainPart\([^)]*vinyl-wrap/);
});

test('Tonarm ziehen: Suchbefehl ist freigegeben und geprüft, Wischen ignoriert den Tonarm',()=>{
 const {validateEntityService}=require('../src/entity-service');
 assert.deepEqual(validateEntityService('media_player.wohn','media_seek',{seek_position:95,x:1}),{seek_position:95});
 assert.throws(()=>validateEntityService('media_player.wohn','media_seek',{seek_position:-1}));
 assert.throws(()=>validateEntityService('media_player.wohn','media_seek',{seek_position:'9'}));
 const swipe=require('../public/panel/swipe.js');
 const arm={nodeType:1,tagName:'SPAN',parentNode:null,getAttribute:()=>'vinyl-arm',hasAttribute:()=>false};
 assert.equal(swipe.blocked(arm,null),true);
});
