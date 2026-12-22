/* Türchen 24, das Finale „Der Schlüssel dreht sich“:
   1 Alle halten gemeinsam den Schlüssel · 2 Die Spuren fliegen auf die Karte · 3 Licht durch die Schablone liest die Koordinaten
   4 Schnee und Berg, die Karte zoomt zum Ort · 5 Der Schlüssel öffnet die Karte, dahinter läuft der Film, dann der Gutschein.
   Eine eigene Ebene über dem Panel (wie die Spielhalle), damit Aktualisierungen im Hintergrund nichts neu zeichnen. ES5 für alte iPads.
   Was gilt, entscheidet der Server (/api/advent/finale); hier steht nur die Darstellung. */
(function(root){'use strict';
var NAMES=['Europa','Deutschland','Sachsen','Erzgebirge','Schneeberg','Neustädtel','Am Filzteich','FUNDORA'];
var NOTES=[262,294,330,392,440,523,587,659,784];
/* Fünf Hände halten den Schlüssel. */
var HANDS=['Oscar','Lotte','Jannik','Mama','Papa'];
var layer=null,S=null;

function burst(x,y,count,big){
  if(!layer||reduced()){return;}
  var cols=['#ffd978','#ff8a65','#7fd6a4','#8ecbff','#f7a8d8','#ffffff'],i;
  for(i=0;i<count;i++){
    var d=document.createElement('span'),a=Math.random()*Math.PI*2,r=(big?90:50)+Math.random()*(big?220:110);
    d.className='fin-conf';
    d.style.left=x+'px';d.style.top=y+'px';d.style.background=cols[i%cols.length];
    layer.appendChild(d);
    (function(n,dx,dy,rot){
      n.getBoundingClientRect();
      var t='translate('+dx+'px,'+(dy+40)+'px) rotate('+rot+'deg)';
      n.style.webkitTransform=t;n.style.transform=t;n.style.opacity='0';
      setTimeout(function(){if(n.parentNode){n.parentNode.removeChild(n);}},1500);
    })(d,Math.cos(a)*r,Math.sin(a)*r-(big?60:20),Math.round(Math.random()*540-270));
  }
}
function tapBurst(ev,count){
  var t=ev.changedTouches&&ev.changedTouches[0]?ev.changedTouches[0]:ev;
  burst(t.clientX||0,t.clientY||0,count,count>14);
}
function esc(t){return String(t).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function url(name){return '/api/advent/asset/'+encodeURIComponent(name);}
function reduced(){return !!(root.matchMedia&&root.matchMedia('(prefers-reduced-motion: reduce)').matches);}
function ease(u){return u<0.5?2*u*u:1-Math.pow(-2*u+2,2)/2;}
function later(fn,ms){var id=setTimeout(function(){if(S){fn();}},ms);if(S){S.timers.push(id);}return id;}
function clearTimers(){var i;if(!S){return;}for(i=0;i<S.timers.length;i++){clearTimeout(S.timers[i]);}S.timers=[];if(S.raf){cancelAnimationFrame(S.raf);S.raf=0;}}
function mine(){return layer&&layer.querySelector?layer.querySelector('.fin-body'):null;}
function el(id){return layer?layer.querySelector('#'+id):null;}
function setT(node,value){if(node){node.style.webkitTransform=value;node.style.transform=value;}}
function addClass(node,name){if(node&&(' '+node.className+' ').indexOf(' '+name+' ')<0){node.className=(node.className?node.className+' ':'')+name;}}

/* Töne: kurze, weiche Klänge ohne Datei; erst nach dem ersten Antippen erlaubt. */
function audioCtx(){
  var C=root.AudioContext||root.webkitAudioContext;if(!C||!S){return null;}
  if(!S.audio){S.audio=new C();S.master=S.audio.createGain();S.master.gain.value=S.vol;S.master.connect(S.audio.destination);}
  var a=S.audio;if(a.state==='suspended'&&a.resume){var rp=a.resume();if(rp&&rp.catch){rp.catch(function(){});}}
  return a;
}
function tone(freq,length,volume){
  try{var a=audioCtx();if(!a){return;}
    var o=a.createOscillator(),v=a.createGain();o.type='sine';o.frequency.value=freq;v.gain.value=(volume||0.12)*(S.phase==='show'&&S.music?0.4:1);o.connect(v);v.connect(S.master);o.start(0);v.gain.setTargetAtTime(0,a.currentTime+(length||0.25)*0.4,0.08);o.stop(a.currentTime+(length||0.25)+0.3);}catch(_e){}
}
/* Fingertöne: pro Feld eine Note der Pentatonik, mit Oberton; beim Halten ein steigender Brummton. */
var PAD_NOTES=[330,392,440,523,659];
function padTone(i,on){
  var f=PAD_NOTES[i%PAD_NOTES.length];
  if(on){tone(f,0.5,0.07);tone(f*2,0.35,0.025);}
  else{tone(f*0.75,0.2,0.05);tone(f*0.5,0.3,0.04);}
}
function humSet(on,level){
  try{
    var C=root.AudioContext||root.webkitAudioContext;if(!C||!S){return;}
    if(!on){if(S.hum){var h=S.hum;S.hum=null;try{h.g.gain.setTargetAtTime(0,S.audio.currentTime,0.08);h.o.stop(S.audio.currentTime+0.5);h.o2.stop(S.audio.currentTime+0.5);}catch(_e0){}}return;}
    var a=audioCtx();if(!a){return;}
    if(!S.hum){var o=a.createOscillator(),o2=a.createOscillator(),g=a.createGain();o.type='sine';o2.type='triangle';o.connect(g);o2.connect(g);g.connect(S.master);g.gain.value=0;o.start(0);o2.start(0);S.hum={o:o,o2:o2,g:g};}
    var f=110+level*220;S.hum.o.frequency.value=f;S.hum.o2.frequency.value=f*1.5;S.hum.g.gain.value=0.02+level*0.07;
  }catch(_e){}
}
function slotTicks(){
  if(!S||!S.slot||S.phase!=='show'){return;}
  tone(1900+Math.random()*500,0.02,0.03);
  later(slotTicks,reduced()?200:80+Math.random()*30);
}
/* Musik: als Puffer über Web Audio, damit Ausblenden und Lautstärke auch auf alten iPads gehen. */
var BEAT=400; /* Hinweise-Musik: 150 BPM, Schläge bei Vielfachen von 400 ms */
function snap(t){return Math.ceil(t/BEAT)*BEAT;}
function loadBufs(names,done){
  var a=audioCtx(),left=names.length,over=false,i;
  var fin=function(){if(!over){over=true;done();}};
  if(!a||!a.decodeAudioData||!root.XMLHttpRequest){fin();return;}
  if(!S.buf){S.buf={};}
  var one=function(name){
    if(S.buf[name]){left--;if(left<=0){fin();}return;}
    var x=new XMLHttpRequest();x.open('GET','/api/advent/asset/'+name+'.mp3',true);x.responseType='arraybuffer';
    x.onload=function(){
      if(x.status!==200||!S){left--;if(left<=0){fin();}return;}
      try{a.decodeAudioData(x.response,function(b){if(S){S.buf[name]=b;}left--;if(left<=0){fin();}},function(){left--;if(left<=0){fin();}});}catch(_e){left--;if(left<=0){fin();}}
    };
    x.onerror=function(){left--;if(left<=0){fin();}};x.send();
  };
  for(i=0;i<names.length;i++){one(names[i]);}
  later(fin,7000);
}
function playBuf(name,volume){
  try{
    var a=audioCtx(),b=S&&S.buf&&S.buf[name];if(!a||!b){return null;}
    var src=a.createBufferSource(),g=a.createGain();src.buffer=b;g.gain.value=volume||1;src.connect(g);g.connect(S.master);src.start(0);
    return {src:src,g:g};
  }catch(_e){return null;}
}
function musicStart(name,volume){
  musicStop(0);
  var m=playBuf(name,volume||0.8);if(m){S.music=m;}
}
function musicStop(ms){
  var m=S&&S.music;if(!m){return;}S.music=null;
  try{
    var a=S.audio,t=a.currentTime;
    if(!ms){m.src.stop(0);return;}
    m.g.gain.cancelScheduledValues(t);m.g.gain.setValueAtTime(m.g.gain.value,t);m.g.gain.linearRampToValueAtTime(0,t+ms/1000);m.src.stop(t+ms/1000+0.1);
  }catch(_e){}
}
function setVolume(v){
  if(!S){return;}S.vol=Math.max(0,Math.min(1,v));
  if(S.master){S.master.gain.value=S.vol;}
  var vid=filmNode();if(vid){try{vid.volume=S.vol;}catch(_e){}}
  try{localStorage.setItem('haWallpanel.finaleVol',String(S.vol));}catch(_e2){}
}
function sound(name){if(S&&S.opts.playNow){S.opts.playNow('/api/advent/asset/'+name+'.mp3');}}

function people(){return S.f&&S.f.people||[];}
function btn(name,label,cls,attrs){return '<button type="button" class="fin-btn'+(cls?' '+cls:'')+'" data-fin="'+name+'"'+(attrs||'')+'>'+label+'</button>';}
function resultLines(){
  var list=people(),nord='',ost='',i;
  for(i=0;i<list.length;i++){nord+=(i===1?',':'')+list[i].nord;ost+=(i===1?',':'')+list[i].ost;}
  return {nord:nord,ost:ost};
}
/* Platz 0-3 gehört dem Profil mit gleichem Index (Nord), Platz 4-7 (Ost). */
function slotNumber(slot){var p=people()[slot%4];return p?(slot<4?p.nord:p.ost):'';}
function slotSymbol(slot){var s=S.f.symbols||{};return (slot<4?s.nord:s.ost||[])[slot%4]||'';}

/* ── 1 Zusammenkommen ── */
var PRINT='<svg viewBox="0 0 64 64" aria-hidden="true"><g fill="none" stroke-width="3" stroke-linecap="round"><path d="M14 26c2-10 10-16 18-16s16 6 18 16"/><path d="M10 34c0-4 1-8 2-10"/><path d="M20 30c1-6 6-10 12-10s11 4 12 10c1 8 1 14 4 22"/><path d="M26 34c0-4 3-7 6-7s6 3 6 7c0 8 1 14 3 20"/><path d="M32 36c0 8 0 14-2 20"/><path d="M14 38c0 6 0 12 3 18"/><path d="M20 40c0 6 1 11 3 16"/><path d="M50 36c0 6 1 12 3 16"/></g></svg>';
function viewGather(){
  var i,pads='';
  for(i=0;i<HANDS.length;i++){pads+='<div class="fin2-pad" id="fin2-pad'+i+'" data-pad="'+i+'" role="button" aria-label="'+esc(HANDS[i])+': gedrückt halten"><span class="fin2-scan"></span>'+PRINT+'<b>'+esc(HANDS[i])+'</b></div>';}
  return '<div class="fin2-gather"><div class="fin2-keywrap"><div class="fin-hold fin2-hold" id="fin-hold" aria-hidden="true">'
    +'<svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52" class="fin-ring-bg"/><circle cx="60" cy="60" r="52" class="fin-ring-fg" id="fin-ring-fg" transform="rotate(-90 60 60)"/></svg>'
    +'<img class="fin2-keyimg" alt="" src="'+url('s_schluessel')+'"></div></div>'
    +'<div class="fin2-pads" id="fin2-pads">'+pads+'</div><p class="fin-hold-info" id="fin-hold-info" role="status"></p></div>';
}

/* ── Die Show: alle Hinweise, Zahlen, Kommas, Nord und Ost, dann die Karte mit rollenden Koordinaten ── */
function layout(){
  var body=mine(),W=body.clientWidth||root.innerWidth||900,H=body.clientHeight||(root.innerHeight||700)-58;
  var t=Math.round(Math.max(38,Math.min(60,(W-40)/9.6))),listH=2*(t+10);
  var cw=Math.round(Math.max(70,Math.min(118,(W-110-30-40)/4))),ic=Math.round(Math.min(64,cw*0.62));
  var mapSize=Math.max(220,Math.min(W-40,H-196));
  return {W:W,H:H,t:t,listH:listH,listTop:12,listMid:Math.max(12,Math.round((H-listH)/2)-30),cw:cw,ic:ic,cellsTop:12+listH+26,rowH:ic+38,mapSize:mapSize,mapTop:58,font:Math.round(Math.max(24,Math.min(36,W/26)))};
}
function tileHtml(sym,i){return '<span class="fin2-tile" id="fin2-t-'+esc(sym)+'" style="width:'+S.L.t+'px;height:'+S.L.t+'px"><img alt="" src="'+url(sym)+'"></span>';}
function cellsHtml(row){
  var L=S.L,k,html='<span class="fin2-rlabel" id="fin2-rl'+row+'" style="width:'+Math.round(L.ic+52)+'px"><img class="fin2-rimg" id="fin2-rimg'+row+'" alt="" style="width:'+L.ic+'px;height:'+L.ic+'px"><b id="fin2-rtext'+row+'"></b></span>';
  for(k=0;k<4;k++){
    var slot=row*4+k;
    html+=(k===1?'<span class="fin2-csl" id="fin2-cs'+row+'" style="height:'+L.ic+'px;font-size:'+Math.round(L.ic*0.9)+'px">,</span>':'')
      +'<span class="fin2-cell" id="fin2-c'+slot+'" style="width:'+L.cw+'px"><img class="fin2-cimg" id="fin2-ci'+slot+'" alt="" src="'+url(slotSymbol(slot))+'" style="width:'+L.ic+'px;height:'+L.ic+'px"><b class="fin2-cnum" style="font-size:'+Math.round(L.ic*0.5)+'px">'+esc(slotNumber(slot))+'</b></span>';
  }
  return html;
}
function viewShow(){
  var L=S.L=layout(),clues=S.f.clues||[],i,tiles='';
  for(i=0;i<clues.length;i++){tiles+=tileHtml(clues[i].symbol,i);}
  var cf=L.font,cs=Math.round(cf*1.25);
  return '<div class="fin2-show" id="fin2">'
    +'<div class="fin2-snow" id="fin2-snow"></div>'
    +'<div class="fin2-list" id="fin2-list" style="top:'+L.listMid+'px;width:'+(9*(L.t+10))+'px">'+tiles+'</div>'
    +'<div class="fin2-rows" id="fin2-rows" style="top:'+L.cellsTop+'px"><div class="fin2-row" id="fin2-row0">'+cellsHtml(0)+'</div><div class="fin2-row" id="fin2-row1">'+cellsHtml(1)+'</div></div>'
    +'<div class="fin2-coords" id="fin2-coords" style="top:'+(L.cellsTop+20)+'px;font-size:'+cf+'px">'
    +'<div class="fin2-line" id="fin2-nline"><img class="fin2-compass" alt="" src="'+url('w_nordost')+'" style="width:'+cs+'px;height:'+cs+'px"><b>Nord</b> <span class="fin2-reels">'+reelsHtml(0)+'</span></div>'
    +'<div class="fin2-line" id="fin2-oline"><img class="fin2-compass" alt="" src="'+url('w_kompass')+'" style="width:'+cs+'px;height:'+cs+'px"><b>Ost</b> <span class="fin2-reels">'+reelsHtml(1)+'</span></div></div>'
    +'<div class="fin2-word" id="fin2-word" style="top:'+Math.round(L.mapTop+L.mapSize/2-34)+'px;left:'+Math.round((L.W-L.mapSize)/2)+'px;width:'+L.mapSize+'px;font-size:'+Math.round(Math.min(64,L.mapSize/9.5))+'px"></div>'
    +'<span class="fin2-glint" id="fin2-glint" style="top:'+L.mapTop+'px;left:'+Math.round((L.W-L.mapSize)/2)+'px;width:'+L.mapSize+'px;height:'+L.mapSize+'px"></span>'
    +'<div class="fin2-door" id="fin2-door" style="left:'+Math.round((L.W-L.mapSize)/2)+'px;top:'+L.mapTop+'px;width:'+L.mapSize+'px;height:'+L.mapSize+'px"><div class="fin2-leaf" id="fin2-leaf">'+mapFrame(L.mapSize)+'</div></div>'
    +'<p class="fin-caption fin2-caption" id="fin-caption" style="top:'+(L.mapTop+L.mapSize-54)+'px">&nbsp;</p>'
    +'<img class="fin2-key" id="fin2-key" alt="" src="'+url('s_schluessel')+'">'
    +'<div class="fin-actions fin2-after" id="fin-actions" style="visibility:hidden">'+btn('to-film','Weiter','is-main')+'</div>'
    +'<p class="fin-attr fin2-attr">Karte: © OpenStreetMap-Mitwirkende</p></div>';
}
function mapFrame(size){
  var big=Math.round(size/0.62),stages=S.f.stages||[],i,html='<div class="fin-frame" id="fin-frame" style="width:'+size+'px;height:'+size+'px">';
  for(i=0;i<stages.length;i++){html+='<img class="fin-map" id="fin-map'+i+'" alt="" src="'+url(stages[i].asset)+'" style="width:'+big+'px;height:'+big+'px;opacity:0">';}
  return html+'<span class="fin2-globe" id="fin2-globe"></span><span class="fin-pin" id="fin-pin"><i></i></span></div>';
}
/* Koordinaten wie am Spielautomaten: Die Ziffern drehen sich und bleiben nacheinander stehen. */
function reelsHtml(row){
  var digits='',k,i,html='',strip='';
  for(k=0;k<4;k++){digits+=slotNumber(row*4+k);}
  for(i=0;i<40;i++){strip+='<i>'+(i%10)+'</i>';}
  for(i=0;i<digits.length;i++){
    html+='<span class="fin2-reel" data-d="'+digits.charAt(i)+'"><span class="fin2-strip">'+strip+'</span></span>';
    if(i===1){html+='<span class="fin2-dot">,</span>';}
  }
  return html;
}
function settleReel(r,delay){
  later(function(){
    var st=r.firstChild,h=r.offsetHeight||40,d=Number(r.getAttribute('data-d'))||0;
    st.style.webkitAnimation='none';st.style.animation='none';setT(st,'translateY(0)');st.getBoundingClientRect();
    st.style.webkitTransition='-webkit-transform 1.1s cubic-bezier(.15,.75,.25,1)';st.style.transition='transform 1.1s cubic-bezier(.15,.75,.25,1)';
    setT(st,'translateY('+(-(20+d)*h)+'px)');
    later(function(){tone(520+d*40,0.18,0.07);addClass(r,'is-set');},900);
  },delay);
}
/* Die ersten n Ziffern beider Zeilen bleiben stehen. */
function settleUpTo(n){
  var base=S.settled||0,j,q,ids=['fin2-nline','fin2-oline'];
  for(j=base;j<n;j++){for(q=0;q<2;q++){var line=el(ids[q]),reels=line?line.querySelectorAll('.fin2-reel'):[];if(reels[j]){settleReel(reels[j],(j-base)*220+q*70);}}}
  S.settled=Math.max(base,n);
}
function settleNow(){
  var reels=layer.querySelectorAll('.fin2-reel'),i;
  for(i=0;i<reels.length;i++){var r=reels[i],st=r.firstChild,h=r.offsetHeight||40,d=Number(r.getAttribute('data-d'))||0;st.style.webkitAnimation='none';st.style.animation='none';setT(st,'translateY('+(-(20+d)*h)+'px)');addClass(r,'is-set');}
}

/* Hilfen: Zeichen aus der Hinweisliste „fliegen“ zu ihrem Platz. */
function rectIn(node){var s=el('fin2').getBoundingClientRect(),r=node.getBoundingClientRect();return {x:r.left-s.left,y:r.top-s.top,w:r.width,h:r.height};}
function fly(sym,destNode,ms,done){
  var stage=el('fin2'),tile=el('fin2-t-'+sym),img=tile?tile.firstChild:null;
  if(!stage||!destNode){if(done){done();}return;}
  var a=img?rectIn(img):{x:stage.offsetWidth/2,y:0,w:30,h:30},b=rectIn(destNode),c=document.createElement('img');
  c.className='fin2-clone';c.alt='';c.src=url(sym);
  c.style.left=a.x+'px';c.style.top=a.y+'px';c.style.width=a.w+'px';c.style.height=a.h+'px';
  stage.appendChild(c);c.getBoundingClientRect();
  c.style.webkitTransition='-webkit-transform '+ms+'ms cubic-bezier(.3,.8,.3,1)';c.style.transition='transform '+ms+'ms cubic-bezier(.3,.8,.3,1)';
  setT(c,'translate('+Math.round(b.x-a.x)+'px,'+Math.round(b.y-a.y)+'px) scale('+(b.w/Math.max(1,a.w)).toFixed(3)+','+(b.h/Math.max(1,a.h)).toFixed(3)+')');
  later(function(){if(c.parentNode){c.parentNode.removeChild(c);}if(done){done();}},ms+30);
}
function pick(sym){addClass(el('fin2-t-'+sym),'is-pick');}
function used(sym){var t=el('fin2-t-'+sym);if(t){t.className=t.className.replace(' is-pick','').replace('is-pick','');addClass(t,'is-used');}}

function runShow(){
  loadBufs(['finale_hints','finale_unlock','finale_rush'],function(){if(S&&S.phase==='show'){runShowGo();}});
}
function runShowGo(){
  var L=S.L,clues=S.f.clues||[],i,t=BEAT*3,kit=null,last=(S.f.stages||[]).length-1;
  var sy=S.f.symbols||{},order=[],k;
  for(k=0;k<8;k++){order.push(slotSymbol(k));}
  musicStart('finale_hints',0.8);
  /* A: Alle Hinweise erscheinen. */
  for(i=0;i<clues.length;i++){(function(n){later(function(){addClass(el('fin2-t-'+clues[n].symbol),'is-in');tone(NOTES[n%NOTES.length],0.14,0.05);},t+n*(BEAT/2));}(i));}
  t=snap(t+clues.length*(BEAT/2)+1000);
  /* B: Die Zahlen werden ausgewählt, in der Reihenfolge der Schablone. */
  later(function(){var l=el('fin2-list');if(l){l.style.top=L.listTop+'px';}addClass(el('fin2-rows'),'is-on');pick('w_schablone');tone(392,0.5,0.07);},t);
  later(function(){used('w_schablone');},t+1000);
  t=snap(t+1200);
  for(k=0;k<8;k++){(function(n){
    var at=t+n*(BEAT*2),sym=order[n];
    later(function(){pick(sym);tone(NOTES[(n+2)%NOTES.length],0.2,0.07);},at);
    later(function(){fly(sym,el('fin2-ci'+n),620,function(){
      addClass(el('fin2-c'+n),'is-set');used(sym);tone(NOTES[(n+4)%NOTES.length]*1.5,0.25,0.07);});},at+260);
  }(k));}
  t=snap(t+8*BEAT*2+400);
  /* C: Die Kommas. */
  later(function(){pick('w_komma');tone(523,0.3,0.06);},t);
  later(function(){addClass(el('fin2-cs0'),'is-on');addClass(el('fin2-cs1'),'is-on');},t+350);
  later(function(){
    fly('w_komma',el('fin2-cs0'),600,function(){addClass(el('fin2-cs0'),'is-set');tone(784,0.25,0.07);});
    fly('w_komma',el('fin2-cs1'),700,function(){addClass(el('fin2-cs1'),'is-set');tone(880,0.3,0.07);used('w_komma');});
  },t+500);
  t=snap(t+1900);
  /* D: Nord und Ost werden zugeordnet. */
  later(function(){pick('w_nordost');pick('w_kompass');tone(440,0.3,0.06);},t);
  later(function(){
    var a=el('fin2-rimg0'),b=el('fin2-rimg1');if(a){a.src=url('w_nordost');}if(b){b.src=url('w_kompass');}
    fly('w_nordost',a,650,function(){addClass(el('fin2-rl0'),'is-set');var x=el('fin2-rtext0');if(x){x.textContent='Nord';}tone(587,0.3,0.07);used('w_nordost');});
    fly('w_kompass',b,750,function(){addClass(el('fin2-rl1'),'is-set');var y=el('fin2-rtext1');if(y){y.textContent='Ost';}tone(659,0.3,0.07);used('w_kompass');});
  },t+400);
  t=snap(t+2000);
  /* E: Aus den Karten werden Koordinaten, die Ziffern drehen sich. */
  later(function(){addClass(el('fin2-rows'),'is-gone');var cc=el('fin2-coords');if(cc){cc.style.top=(L.mapTop+L.mapSize+4)+'px';addClass(cc,'is-small');}addClass(el('fin2-coords'),'is-on');tone(330,0.5,0.07);S.slot=true;slotTicks();},t);
  t=snap(t+2300);
  /* F: Die Karte. */
  later(function(){
    addClass(el('fin2-list'),'is-strip');var l=el('fin2-list');if(l){l.style.top='8px';l.style.width='100%';}
    var c=el('fin2-coords');if(c){c.style.top=(L.mapTop+L.mapSize+4)+'px';}
    addClass(el('fin2-coords'),'is-small');addClass(el('fin2-door'),'is-on');
  },t);
  later(function(){
    kit=mapKit();if(!kit||last<1){doorScene();return;}
    globeIn(kit,function(){
      S.settled=0;settleUpTo(2);
      zoomFlight(kit,0,Math.min(4,last),7500,function(a){settleUpTo([2,3,4,5,6,7,7,8][a]||8);},function(){
        if(!S||S.phase!=='show'){return;}
        schneeberg(function(){
          lightUp(function(){
            zoomFlight(kit,Math.min(4,last),last,6500,function(a){settleUpTo([2,3,4,5,6,7,7,8][a]||8);},function(){
              if(!S||S.phase!=='show'){return;}
              settleUpTo(8);later(function(){if(S){S.slot=false;}},1300);
              var pin=el('fin-pin');if(pin){pin.className='fin-pin is-on';}
              tone(NOTES[8],0.8,0.1);tone(NOTES[5],1.1,0.08);burstPin();
              later(doorScene,1500);
            });
          });
        });
      });
    });
  },t+1300);
}
/* In Schneeberg angekommen: Schnee und Berg zeigen den Ort. */
function schneeberg(done){
  var L=S.L,door=el('fin2-door'),word=el('fin2-word'),letters='SCHNEEBERG',li,html='';
  addClass(word,'is-on');
  for(li=0;li<letters.length;li++){html+='<span class="fin2-l'+(li>=6?' is-gold':'')+'" id="fin2-l'+li+'">'+letters.charAt(li)+'</span>';}
  if(word){word.innerHTML=html;}
  pick('s_schnee');pick('w_berg');tone(262,0.8,0.07);snow(el('fin2-snow'),L);
  later(function(){
    fly('s_schnee',el('fin2-l2'),700,function(){used('s_schnee');});
    fly('w_berg',el('fin2-l8'),800,function(){used('w_berg');});
  },500);
  for(li=0;li<letters.length;li++){(function(n){later(function(){addClass(el('fin2-l'+n),'is-in');tone(440+n*40,0.12,0.05);},1500+n*140+(n>=6?200:0));}(li));}
  later(function(){addClass(word,'is-joined');tone(523,0.6,0.1);tone(784,0.9,0.08);burst(L.W/2,L.mapTop+L.mapSize/2,22,true);},1500+10*140+200+300);
  later(function(){addClass(word,'is-gone');},1500+10*140+200+300+1900);
  later(done,1500+10*140+200+300+2700);
}
/* Laterne und Spiegel werfen Licht auf den Ort, bevor es die letzten Stufen hinein geht. */
function lightUp(done){
  var L=S.L,x0=Math.round((L.W-L.mapSize)/2);
  pick('w_laterne');pick('w_spiegel');tone(392,0.5,0.07);
  later(function(){
    var g=el('fin2-glint');addClass(g,'is-go');tone(659,0.6,0.06);
    used('w_laterne');used('w_spiegel');
  },700);
  later(function(){var g=el('fin2-glint');if(g){g.className='fin2-glint';}done();},2000);
}
function snow(box,L){
  if(!box||reduced()){return;}
  var i,html='';
  for(i=0;i<42;i++){var dur=5+Math.random()*5,delay=Math.random()*5,size=14+Math.round(Math.random()*18);
    html+='<span class="fin2-flake" style="left:'+Math.round(Math.random()*100)+'%;font-size:'+size+'px;-webkit-animation-duration:'+dur.toFixed(1)+'s;animation-duration:'+dur.toFixed(1)+'s;-webkit-animation-delay:'+delay.toFixed(1)+'s;animation-delay:'+delay.toFixed(1)+'s">❄</span>';}
  box.innerHTML=html;box.className='fin2-snow is-on';
}
/* Der Schlüssel fliegt aus der Liste in den Pin, die Karte klappt auf, dahinter läuft der Film. */
function doorScene(){
  if(!S||S.phase!=='show'){return;}
  var L=S.L,door=el('fin2-door'),key=el('fin2-key'),pinFrame=el('fin-frame'),left=door?door.offsetLeft:0,top=door?door.offsetTop:0;
  var cx=left+L.mapSize/2,cy=top+L.mapSize/2-10,size=72,tile=el('fin2-t-s_schluessel'),sr=tile?rectIn(tile.firstChild):{x:cx,y:0,w:30,h:30};
  pick('s_schluessel');
  if(key){
    key.style.width=size+'px';key.style.height=size+'px';key.style.left=Math.round(cx-size/2)+'px';key.style.top=Math.round(cy-size/2)+'px';
    setT(key,'translate('+Math.round(sr.x+sr.w/2-cx)+'px,'+Math.round(sr.y+sr.h/2-cy)+'px) scale('+(sr.w/size).toFixed(3)+') rotate(-40deg)');addClass(key,'is-on');
    key.getBoundingClientRect();addClass(key,'is-fly');setT(key,'translate(0,0) scale(1) rotate(0deg)');
  }
  used('s_schluessel');
  tone(523,0.4,0.08);
  later(function(){musicStop(1200);setT(key,'translate(0,0) scale(.9) rotate(360deg)');tone(659,0.4,0.08);tone(784,0.6,0.07);},1500);
  later(function(){addClass(el('fin2-leaf'),'is-open');addClass(key,'is-gone');if(pinFrame){burst(left+L.mapSize/2,top+L.mapSize/2+56,24,true);}},2400);
  later(function(){if(!playBuf('finale_unlock',1)){sound('finale_unlock');}},2000);
  later(function(){addClass(el('fin2-door'),'is-gone');addClass(el('fin2-snow'),'is-gone');playFilm();},3900);
}
/* Bei „Animationen reduzieren“: gleich das Endbild der Karte mit Weiter-Knopf. */
function runStatic(){
  var kit=mapKit(),last=(S.f.stages||[]).length-1;
  addClass(el('fin2-door'),'is-on');addClass(el('fin2-coords'),'is-on');addClass(el('fin2-coords'),'is-small');
  var c=el('fin2-coords');if(c){c.style.top=(S.L.mapTop+S.L.mapSize+4)+'px';}
  var l=el('fin2-list');if(l){addClass(l,'is-strip');l.style.top='8px';l.style.width='100%';}
  var tl=layer.querySelectorAll('.fin2-tile'),q;for(q=0;q<tl.length;q++){addClass(tl[q],'is-in');}
  settleNow();
  if(kit&&last>=0){showStage(kit,last,1);caption(last);}
  var pin=el('fin-pin');if(pin){pin.className='fin-pin is-on';}
  var a=el('fin-actions');if(a){a.style.visibility='visible';}
}

/* ── Voucher ── */
function viewVoucher(){
  var v=S.f.voucher||{},poster=S.f.poster?url(S.f.poster):'';
  return '<div class="fin-voucherview"><div class="fin3-ticket" id="fin3-ticket"><div class="fin3-inner">'
    +'<div class="fin3-banner"'+(poster?' style="background-image:url('+poster+')"':'')+'><span class="fin3-kicker">Weihnachten 2026</span></div>'
    +'<div class="fin3-main"><h2>'+esc(v.title||'')+'</h2><div class="fin3-orn" aria-hidden="true"><i></i><b>✦</b><i></i></div>'
    +'<p class="fin3-sub">'+esc(v.subtitle||'')+'</p><p class="fin3-text">'+esc(v.text||'')+'</p></div>'
    +'<div class="fin3-perf" aria-hidden="true"><span>✂</span></div>'
    +'<div class="fin3-foot"><p class="fin3-valid">'+esc(v.valid||'')+'</p>'+(v.note?'<p class="fin3-note">'+esc(v.note)+'</p>':'')+'<span class="fin3-seal" aria-hidden="true"><em>✦</em>FUNDORA<em>✦</em></span></div>'
    +'<span class="fin3-shine" aria-hidden="true"></span></div></div>'
    +'<p class="fin3-tap" id="fin3-tap">Antippen</p><div class="fin3-count" id="fin3-count" aria-live="polite"></div></div>';
}

/* ── Abschluss: Tippen, Countdown, Konfetti, Musik, zurück zum Start ── */
var MELODY_UNUSED=[[523,0],[659,0.35],[784,0.7],[1047,1.05],[784,1.6],[880,2.0],[988,2.4],[1175,2.8],[1047,3.5],[784,4.0],[880,4.4],[1047,4.8],[1319,5.4],[1047,5.9],[1568,6.4]];
function endShow(){
  if(!S||S.ending||S.phase!=='voucher'){return;}
  S.ending=true;addClass(layer,'is-ending');loadBufs(['finale_rush'],function(){});
  var t=el('fin3-ticket'),c=el('fin3-count'),tap=el('fin3-tap'),w=root.innerWidth||900,h=root.innerHeight||700,n=3,i;
  if(tap){tap.style.display='none';}
  addClass(t,'is-shake');
  var step=function(){
    if(!S||!S.ending){return;}
    if(n>0){if(c){c.className='fin3-count';c.textContent=String(n);void c.offsetWidth;c.className='fin3-count is-on';}tone(440+(3-n)*110,0.2,0.1);if(n===1){musicStart('finale_rush',0.9);}n--;later(step,n===0?1352:(reduced()?600:900));return;}
    if(c){c.className='fin3-count';}
    addClass(t,'is-boom');
    /* Rush: 88,75 BPM, Schlag alle 676 ms; der Knall sitzt auf dem zweiten Schlag der Musik. */
    for(i=0;i<14;i++){(function(j){later(function(){burst(w*(0.12+Math.random()*0.76),h*(0.15+Math.random()*0.55),j<5?(j%2?16:30):(j%2?8:12),true);},j*676);})(i);}
    later(function(){showStats();},3000);
    later(function(){var b=el('fin3-stats');removeClass(b,'is-on');},13800);
    later(function(){showBye();},14800);
    later(function(){musicStop(3500);},19000);
    later(function(){addClass(layer,'is-out');},22000);
    later(function(){var cb=S&&S.opts.home;close();if(cb){cb();}},23300);
  };
  later(step,500);
}

/* ── Nach dem Film: Die Attraktionen bauen sich als Liste auf. ── */
function afterFilm(){go(S.f&&S.f.attractions&&S.f.attractions.length?'attr':'voucher');}
function viewAttr(){
  var list=S.f.attractions||[],h='<div class="fin-attr"><h2 class="fin-attr-h">Das erwartet uns</h2><div class="fin-attr-list">',i;
  for(i=0;i<list.length;i++){h+='<div class="fin-acard" id="fin-ac'+i+'"><i style="background-image:url('+url(list[i].image)+')"></i><span>'+esc(list[i].title)+'</span></div>';}
  return h+'</div></div>';
}
function runAttr(){
  var list=S.f.attractions||[],i,step=reduced()?0:850;
  for(i=0;i<list.length;i++){(function(n){later(function(){addClass(el('fin-ac'+n),'is-in');tone(NOTES[n%NOTES.length],0.3,0.07);tone(NOTES[n%NOTES.length]*2,0.2,0.02);},600+n*step);}(i));}
  later(function(){go('voucher');},600+list.length*step+(reduced()?2500:2600));
}

/* ── Statistik nach dem Knall ── */
function showStats(){
  var st=S&&S.f&&S.f.stats,box,items=[],i;
  if(!st||!layer){return;}
  box=document.createElement('div');box.className='fin3-stats';box.id='fin3-stats';layer.appendChild(box);
  items.push([st.days,'Türchen geöffnet']);items.push([st.riddles,'Rätsel gelöst']);
  if(st.games>0){items.push([st.games,'neue Spiele']);}
  if(st.minutes>0){items.push([st.minutes,'Minuten gerätselt']);}
  if(st.team>0){items.push([st.team,'gemeinsam gelöst']);}
  if(st.fails>0){items.push([st.fails,'Mal danebengetippt']);}
  if(st.clues>0){items.push([st.clues,'Hinweise gesammelt']);}
  items.push([st.span,'Tage Adventszeit']);
  var h='<p class="fin3-stats-h">Unser Adventskalender</p><div class="fin3-stats-row">';
  for(i=0;i<items.length;i++){h+='<div class="fin3-stat" id="fin3-s'+i+'"><b id="fin3-sn'+i+'">0</b><span>'+items[i][1]+'</span></div>';}
  box.innerHTML=h+'</div>'+(st.top?'<p class="fin3-top" id="fin3-top">Die meisten Rätsel: <b>'+esc(st.top.name)+'</b> ('+st.top.count+')</p>':'');
  box.getBoundingClientRect();addClass(box,'is-on');
  var SCALE=[523,587,659,784,880,1047,1175,1319],GAP=650,COUNT=1300,begin=Date.now(),node=[],k;
  for(k=0;k<items.length;k++){node.push(el('fin3-sn'+k));}
  for(k=0;k<items.length;k++){(function(n){
    later(function(){addClass(el('fin3-s'+n),'is-in');tone(SCALE[n%SCALE.length],0.5,0.14);tone(SCALE[n%SCALE.length]*2,0.3,0.04);},n*GAP);
    later(function(){tone(SCALE[n%SCALE.length]*2,0.5,0.1);},n*GAP+COUNT+150);
  }(k));}
  /* Ein gemeinsamer Takt für alle Zahlen, damit nichts ruckelt. */
  var frame=function(){
    if(!S||!box.parentNode){return;}
    var now=Date.now()-begin,all=true,j,u;
    for(j=0;j<items.length;j++){
      u=Math.max(0,Math.min(1,(now-j*GAP-150)/COUNT));if(u<1){all=false;}
      var txt=String(Math.round(items[j][0]*(1-Math.pow(1-u,3))));if(node[j]&&node[j].textContent!==txt){node[j].textContent=txt;}
    }
    if(!all){S.raf=requestAnimationFrame(frame);}
  };
  S.raf=requestAnimationFrame(frame);
  if(st.top){later(function(){addClass(el('fin3-top'),'is-in');tone(1047,0.7,0.1);},items.length*GAP+COUNT);}
}
function showBye(){
  if(!S||!layer){return;}
  var b=document.createElement('div');b.className='fin3-bye';
  b.innerHTML='<p class="fin3-bye-a">Das war der Adventskalender</p><p class="fin3-bye-b">Bis zum nächsten Jahr <span aria-hidden="true">✦</span></p>';
  layer.appendChild(b);b.getBoundingClientRect();addClass(b,'is-on');
  tone(523,1.2,0.12);later(function(){tone(659,1.2,0.1);},300);later(function(){tone(784,1.6,0.1);},600);later(function(){tone(1047,2,0.08);},1000);
}

/* ── Ablauf ── */
function go(phase){
  clearTimers();S.slot=false;humSet(false);
  if(phase==='voucher'){later(function(){var w=root.innerWidth||900,k;for(k=0;k<3;k++){(function(j){setTimeout(function(){burst(w*(0.25+j*0.25),(root.innerHeight||700)*0.3,26,true);},j*350);})(k);}tone(523,0.3,0.06);later(function(){tone(659,0.3,0.06);},180);later(function(){tone(784,0.5,0.06);},360);},200);}
  leaveFilm();
  S.phase=phase;var body=mine();if(!body){return;}
  layer.className='fin-layer'+(phase==='show'&&!S.replay?' is-locked':'');
  body.className='fin-body is-'+phase;
  body.innerHTML=phase==='gather'?viewGather():phase==='show'?viewShow():phase==='attr'?viewAttr():viewVoucher();
  if(phase==='gather'){wireHold();paintHold();}
  else if(phase==='show'){if(reduced()){runStatic();}else{runShow();}}
  else if(phase==='attr'){runAttr();}
  else if(phase==='voucher'&&!S.shownVoucher){S.shownVoucher=true;sound('successSound');}
}

/* ── Gemeinsam halten ── */
function pressed(){var n=0,i;for(i=0;i<S.pads.length;i++){if(S.pads[i]){n++;}}return n;}
function setPad(i,on){
  if(!S||S.phase!=='gather'||S.pads[i]===on){return;}
  S.pads[i]=on;S.fingers=pressed();if(on){unlockFilm();}
  padTone(i,on);if(!on){humSet(false);}
  send(S.fingers);paintHold();
}
/* Fünf Abdruck-Felder: Jede Person legt einen Finger auf ihr Feld. Am Mac schaltet ein Klick das Feld um. */
function wireHold(){
  var i;S.pads=[false,false,false,false,false];
  for(i=0;i<HANDS.length;i++){(function(k){
    var node=el('fin2-pad'+k);if(!node){return;}
    function down(ev){ev.preventDefault();setPad(k,true);}
    function up(ev){if(ev.preventDefault){ev.preventDefault();}setPad(k,!!(ev.targetTouches&&ev.targetTouches.length));}
    node.addEventListener('touchstart',down,false);node.addEventListener('touchend',up,false);node.addEventListener('touchcancel',up,false);
    node.addEventListener('mousedown',function(ev){ev.preventDefault();setPad(k,!S.pads[k]);},false);
  }(i));}
}
function send(fingers){
  if(!S||S.phase!=='gather'){return;}
  S.opts.net.post('/api/advent/finale/hold',{tablet:S.opts.net.tablet(),fingers:fingers},function(err,d){if(err||!S){return;}accept(d.finale);});
}
function heldMs(){var h=S.f&&S.f.hold;if(!h||h.have<h.need){return 0;}return h.heldMs+(Date.now()-S.at);}
function paintHold(){
  var h=S.f&&S.f.hold,ring=el('fin-ring-fg'),info=el('fin-hold-info'),hold=el('fin-hold'),i;if(!h||!ring){return;}
  var done=Math.min(1,heldMs()/h.holdMs),len=2*Math.PI*52;
  ring.style.strokeDasharray=len;ring.style.strokeDashoffset=String(len*(1-done));
  for(i=0;i<HANDS.length;i++){var pad=el('fin2-pad'+i);if(pad){pad.className='fin2-pad'+(S.pads&&S.pads[i]?' is-on':'')+(h.have>=h.need?' is-full':'');}}
  if(h.have>=h.need){humSet(true,done);}else{humSet(false);}
  if(info){info.textContent=h.have+' von '+h.need;}
  if(hold){hold.className='fin-hold fin2-hold'+(h.have>0?' is-on':'')+(h.have>=h.need?' is-full':'');}
}
function accept(f){
  if(!f||!S){return;}
  S.f=f;S.at=Date.now();
  if(f.read&&!S.readSeen){S.readSeen=true;if(S.phase==='gather'){humSet(false);sound('teamSound');tone(523,0.8,0.08);tone(784,0.9,0.07);tone(1047,1.2,0.06);go('show');return;}}
  if(S.phase==='gather'){paintHold();}
}

/* ── Karte ── */
function mapKit(){
  var frameNode=el('fin-frame'),stages=S.f.stages||[];
  if(!frameNode||!stages.length){return null;}
  var F=frameNode.offsetWidth||400,D=Math.round(F/0.62);
  return {stages:stages,place:function(img,stage,s){
    var x=F/2-s*stage.x*D,y=F/2-s*stage.y*D,t='translate('+x+'px,'+y+'px) scale('+s+')';
    img.style.webkitTransformOrigin='0 0';img.style.transformOrigin='0 0';img.style.webkitTransform=t;img.style.transform=t;}};
}
function showStage(kit,k,sc){
  var i;for(i=0;i<kit.stages.length;i++){var m=el('fin-map'+i);if(m){m.style.opacity=i===k?'1':'0';}}
  var cur=el('fin-map'+k);if(cur){kit.place(cur,kit.stages[k],sc||1);}
}
function caption(k){var c=el('fin-caption');if(c){c.textContent=NAMES[k]||'';c.className='fin-caption fin2-caption is-on';}}
function easeSine(u){return 0.5-0.5*Math.cos(Math.PI*u);}
function smooth(u){u=Math.max(0,Math.min(1,u));return u*u*(3-2*u);}
/* Von weit weg: eine Erdkugel wächst im All heran, dann geht der Zoom ohne Halt bis zum Ort. */
function globeIn(kit,done){
  var frameNode=el('fin-frame'),g=el('fin2-globe'),st=kit.stages[0],phase=S.phase,t0=0,dur=3000;
  if(!frameNode||!g||reduced()){showStage(kit,0,1);caption(0);done();return;}
  var F=frameNode.offsetWidth||400,D=Math.round(F/0.62),sz0=D;
  g.style.backgroundImage='url('+url(st.asset)+')';g.style.display='block';caption(0);
  var m0=el('fin-map0');if(m0){m0.style.opacity='0';kit.place(m0,st,1);}
  tone(196,1.6,0.06);
  function frame(now){
    if(!S||S.phase!==phase){return;}
    if(!t0){t0=now;}
    var u=Math.min(1,(now-t0)/dur),e=1-Math.pow(1-u,3),d=F*(0.24+0.76*e),sz=sz0*(d/F);
    g.style.width=d+'px';g.style.height=d+'px';g.style.marginLeft=(-d/2)+'px';g.style.marginTop=(-d/2)+'px';
    g.style.backgroundSize=sz+'px '+sz+'px';
    g.style.backgroundPosition=(d/2-st.x*sz+(1-e)*60)+'px '+(d/2-st.y*sz)+'px';
    var fade=smooth((u-0.86)/0.14);
    if(m0){m0.style.opacity=String(fade);}
    g.style.opacity=String(1-fade*0.0);
    if(u>=1){showStage(kit,0,1);g.style.display='none';done();return;}
    S.raf=requestAnimationFrame(frame);
  }
  S.raf=requestAnimationFrame(frame);
}
/* Zoom von Stufe from bis to ohne Halt; bei jedem Wechsel der Kartenstufe meldet onStage(a). */
function zoomFlight(kit,from,to,total,onStage,done){
  var st=kit.stages,n=st.length,z0=st[from].zoom,z1=st[to].zoom,t0=0,phase=S.phase,cur=-1,i;
  if(to<=from||reduced()){showStage(kit,to,1);caption(to);if(onStage){onStage(to);}done();return;}
  function frame(now){
    if(!S||S.phase!==phase){return;}
    if(!t0){t0=now;}
    var u=Math.min(1,(now-t0)/total),z=z0+(z1-z0)*easeSine(u);
    if(u>=1){showStage(kit,to,1);caption(to);if(cur!==to&&onStage){onStage(to);}tone(NOTES[Math.min(8,to+1)],0.6,0.09);done();return;}
    var a=from;while(a<to-1&&st[a+1].zoom<=z){a++;}
    var dz=st[a+1].zoom-st[a].zoom,f=(z-st[a].zoom)/dz,A=el('fin-map'+a),B=el('fin-map'+(a+1));
    if(a!==cur){
      for(i=0;i<n;i++){var m=el('fin-map'+i);if(m&&i!==a&&i!==a+1){m.style.opacity='0';}}
      cur=a;caption(a);tone(NOTES[Math.min(a,7)],0.35,0.07);if(onStage){onStage(a);}
    }
    if(A){kit.place(A,st[a],Math.pow(2,z-st[a].zoom));A.style.opacity='1';}
    var alpha=smooth((f-0.7)/0.3);
    if(B){if(alpha>0){kit.place(B,st[a+1],Math.pow(2,z-st[a+1].zoom));B.style.opacity=String(alpha);}else{B.style.opacity='0';}}
    S.raf=requestAnimationFrame(frame);
  }
  S.raf=requestAnimationFrame(frame);
}
function burstPin(){var f=el('fin-frame');if(!f||!f.getBoundingClientRect){return;}later(function(){var r=f.getBoundingClientRect();burst(r.left+r.width/2,r.top+r.height/2,22,true);tone(880,0.5,0.06);},500);}

/* ── Eingaben ── */
function click(ev){
  var node=ev.target,name='';
  while(node&&node!==layer){if(node.getAttribute&&node.getAttribute('data-fin')){name=node.getAttribute('data-fin');break;}node=node.parentNode;}
  if(!name&&S){
    var n2=ev.target,hit='';
    while(n2&&n2!==layer){if(n2.className&&String(n2.className).indexOf){
      var c=String(n2.className);
      if(c.indexOf('fin3-ticket')>-1){hit='voucher';break;}
    }n2=n2.parentNode;}
    if(hit==='voucher'){if(S.phase==='voucher'){endShow();}else{tone(660,0.2,0.06);tapBurst(ev,24);}}
    return;
  }
  if(!name||!S){return;}
  if(name==='close'){if(!(S.phase==='show'&&!S.replay)){close();}}
  else if(name==='to-film'){startFilm();}
  else if(name==='to-voucher'){afterFilm();}
  else if(name==='film-play'){var fv=filmNode();if(fv){try{var pp=fv.play();if(pp&&pp.catch){pp.catch(function(){});}}catch(_e){}}var hh=el('fin2-filmhelp');if(hh){hh.style.display='none';}}
  else if(name==='again'){S.replay=true;go('show');}
  else if(name==='games'){var cb=S.opts.games;close();if(cb){cb();}}
}
function startFilm(){var a=el('fin-actions');if(a){a.style.visibility='hidden';}addClass(el('fin2-door'),'is-gone');addClass(el('fin2-snow'),'is-gone');playFilm();}

/* ── Film: ein Bildelement für die ganze Zeit; das erste Berühren der Felder schaltet es für Ton und Start frei. ── */
function filmNode(){return layer&&layer.querySelector('#fin-video');}
function unlockFilm(){
  var v=filmNode();if(!v||S.unlocked||!('playsInline' in v)){return;}S.unlocked=true;
  var done=function(){try{v.pause();}catch(_e){}v.muted=false;v.removeAttribute('src');try{v.load();}catch(_e2){}};
  try{
    v.muted=true;v.src=url('teamSound')+'.mp3';
    var p=v.play();
    if(p&&p.then){p.then(done,function(){S.unlocked=false;v.muted=false;});}else{done();}
  }catch(_e3){S.unlocked=false;}
}
function filmOffer(note){
  var box=el('fin2-filmhelp'),n=el('fin2-filmnote');if(box){box.style.display='block';}if(n){n.textContent=note||'';}
}
function playFilm(){
  var v=filmNode(),f=S.f;if(!v||!f||!f.film){afterFilm();return;}
  var film=el('fin2-filmlayer'),lock=!S.replay,started=false;
  addClass(film,'is-on');
  var skip=el('fin2-skip');if(skip){skip.style.display=lock?'none':'block';}
  var help=el('fin2-filmhelp');if(help){help.style.display='none';}
  v.muted=false;v.setAttribute('controls','controls');
  v.setAttribute('poster',url(f.poster));v.setAttribute('autoplay','autoplay');v.src=url(f.film)+'.mp4';try{v.load();}catch(_e0){}
  v.onended=function(){if(S&&S.phase==='show'){afterFilm();}};
  v.onplaying=function(){started=true;v.removeAttribute('controls');if(help){help.style.display='none';}};
  v.onerror=function(){filmOffer('Der Film lässt sich nicht laden'+(v.error?' (Fehler '+v.error.code+')':'')+'.');if(skip){skip.style.display='block';}};
  try{var p=v.play();if(p&&p.catch){p.catch(function(){filmOffer('Zum Starten einmal tippen.');});}}catch(_e){filmOffer('Zum Starten einmal tippen.');}
  /* Falls nichts anläuft, bleibt keiner hängen: Start-Knopf, später „Weiter“. */
  later(function(){if(!started){filmOffer('Zum Starten einmal tippen.');}},1200);
  later(function(){if(!started&&skip){skip.style.display='block';}},9000);
}
function leaveFilm(){
  var v=filmNode();if(v){try{v.pause();}catch(_e){}v.onended=null;v.onplaying=null;v.onerror=null;}
  removeClass(el('fin2-filmlayer'),'is-on');
}
function removeClass(node,name){if(node){node.className=(' '+node.className+' ').replace(' '+name+' ',' ').replace(/^\s+|\s+$/g,'');}}

function close(){
  if(!layer){return;}
  musicStop(0);humSet(false);clearTimers();if(S.poll){clearInterval(S.poll);}if(S.tick){clearInterval(S.tick);}
  var v=layer.querySelector('video');if(v&&v.pause){try{v.pause();}catch(_e){}}
  if(S.audio&&S.audio.close){try{S.audio.close();}catch(_e){}}
  var done=S.opts.closed;if(layer.parentNode){layer.parentNode.removeChild(layer);}layer=null;S=null;if(done){done();}
}
/* options: net{get,post,tablet}, playNow(src), games(), closed() */
function open(options){
  if(layer||!root.document){return false;}
  S={opts:options,f:null,phase:'',timers:[],raf:0,msg:'',at:Date.now(),fingers:0,pads:[false,false,false,false,false],audio:null,poll:0,tick:0,readSeen:false,shownVoucher:false,L:null,unlocked:false,replay:false,vol:0.8,music:null,master:null,buf:null};
  try{var sv=parseFloat(localStorage.getItem('haWallpanel.finaleVol'));if(sv>=0&&sv<=1){S.vol=sv;}}catch(_ev){}
  layer=document.createElement('div');layer.className='fin-layer';layer.setAttribute('data-advent-wipe','1');
  layer.innerHTML='<div class="fin-top"><span class="fin-vol" aria-label="Lautstärke"><i aria-hidden="true">♪</i><input type="range" id="fin-vol" min="0" max="100" step="5"></span><strong>Türchen 24</strong><button type="button" class="fin-close" data-fin="close" aria-label="Schließen">✕</button></div><div class="fin-body"><p class="fin-loading" role="status">Einen Moment …</p></div>'
    +'<div class="fin2-filmlayer" id="fin2-filmlayer"><video id="fin-video" class="fin2-video" playsinline webkit-playsinline preload="auto"></video>'
    +'<div class="fin2-filmhelp" id="fin2-filmhelp" style="display:none">'+btn('film-play','▶ Film starten','is-main')+'<p class="fin2-filmnote" id="fin2-filmnote"></p></div>'
    +'<div class="fin-actions fin2-skip" id="fin2-skip" style="display:none">'+btn('to-voucher','Weiter zum Gutschein','is-quiet')+'</div></div>';
  document.body.appendChild(layer);layer.addEventListener('click',click,false);
  var vs=layer.querySelector('#fin-vol');if(vs){vs.value=String(Math.round(S.vol*100));var onv=function(){setVolume(Number(vs.value)/100);};vs.addEventListener('input',onv,false);vs.addEventListener('change',onv,false);}
  tone(1,0.01,0.0001); // Klangkontext im Antippen anlegen
  options.net.get('/api/advent/finale',function(err,d){
    if(!S){return;}
    if(err||!d||!d.finale||!d.finale.released){close();return;}
    S.f=d.finale;S.at=Date.now();
    if(S.f.read){S.readSeen=true;go('voucher');}else{go('gather');}
    S.poll=setInterval(function(){
      if(!S||S.phase!=='gather'){return;}
      options.net.get('/api/advent/finale',function(e,x){if(!e&&x&&x.finale){accept(x.finale);}});
    },800);
    S.tick=setInterval(function(){if(S&&S.phase==='gather'){if(S.fingers){send(S.fingers);}paintHold();}},350);
  });
  return true;
}
var api={open:open,close:close,isOpen:function(){return !!layer;},isLocked:function(){return !!(layer&&S&&S.phase==='show'&&!S.replay);},resultLines:resultLines};
if(typeof module!=='undefined'&&module.exports){module.exports=api;}else{root.WallpanelAdventFinale=api;}
}(this));
