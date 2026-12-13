/* Türchen 24, das Finale: Nachricht, Spurenwand, Spalten einsetzen, Schablone, gemeinsam lesen, Kartenflug, Film, Gutschein.
   Eine eigene Ebene über dem Panel (wie die Spielhalle), damit Aktualisierungen im Hintergrund nichts neu zeichnen. ES5 für alte iPads.
   Was gilt, entscheidet der Server (/api/advent/finale); hier steht nur die Darstellung. */
(function(root){'use strict';
var NAMES=['Europa','Deutschland','Sachsen','Erzgebirge','Schneeberg','Neustädtel','Am Filzteich','FUNDORA'];
var DECIMALS=[0,1,2,3,3,4,4,5];
var STEP_MS=3300,LAST_MS=3200,LEVELS=[{st:0,s:1},{st:1,s:1},{st:3,s:1},{st:3,s:1.7},{st:3,s:2.8}];
var NOTES=[262,294,330,392,440,523,587,659,784];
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
function comma(value,digits){return value.toFixed(digits).replace('.',',');}
function reduced(){return !!(root.matchMedia&&root.matchMedia('(prefers-reduced-motion: reduce)').matches);}
function ease(u){return u<0.5?2*u*u:1-Math.pow(-2*u+2,2)/2;}
function later(fn,ms){var id=setTimeout(fn,ms);if(S){S.timers.push(id);}return id;}
function clearTimers(){var i;if(!S){return;}for(i=0;i<S.timers.length;i++){clearTimeout(S.timers[i]);}S.timers=[];if(S.raf){cancelAnimationFrame(S.raf);S.raf=0;}}
function mine(){return layer&&layer.querySelector?layer.querySelector('.fin-body'):null;}
function el(id){return layer?layer.querySelector('#'+id):null;}

/* Töne: kurze, weiche Klänge ohne Datei; erst nach dem ersten Antippen erlaubt. */
function tone(freq,length,volume){
  try{var C=root.AudioContext||root.webkitAudioContext;if(!C){return;}if(!S.audio){S.audio=new C();}var a=S.audio;if(a.state==='suspended'&&a.resume){a.resume();}
    var o=a.createOscillator(),v=a.createGain();o.type='sine';o.frequency.value=freq;v.gain.value=volume||0.12;o.connect(v);v.connect(a.destination);o.start(0);v.gain.setTargetAtTime(0,a.currentTime+(length||0.25)*0.4,0.08);o.stop(a.currentTime+(length||0.25)+0.3);}catch(_e){}
}
function sound(name){if(S&&S.opts.playNow){S.opts.playNow('/api/advent/asset/'+name+'.mp3');}}

function people(){return S.f&&S.f.people||[];}
function numberAt(row,i){var p=people()[i];return p?(row===0?p.nord:p.ost):'';}

/* ── Bilder (Ansichten) ── */
function btn(name,label,cls,attrs){return '<button type="button" class="fin-btn'+(cls?' '+cls:'')+'" data-fin="'+name+'"'+(attrs||'')+'>'+label+'</button>';}

function viewMsg(){
  return '<div class="fin-msg"><p class="fin-from">Eine geheimnisvolle Nachricht</p><div class="fin-letter" id="fin-text" aria-live="polite"></div>'
    +'<div class="fin-words" id="fin-words" aria-hidden="true"><span class="fin-w1">SCHNEE</span><span class="fin-w2">BERG</span></div>'
    +'<div class="fin-actions" id="fin-actions" style="visibility:hidden">'+btn('to-wall','Weiter','is-main')+'</div></div>';
}
function viewWall(){
  var clues=S.f.clues||[],n=clues.length,i,html='<div class="fin-wall"><div class="fin-ring" id="fin-ring"><svg class="fin-threads" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline id="fin-thread" points="';
  var pts=[];
  for(i=0;i<n;i++){var a=-Math.PI/2+i*2*Math.PI/n;pts.push((50+39*Math.cos(a)).toFixed(1)+','+(50+37*Math.sin(a)).toFixed(1));}
  html+=pts.join(' ')+' '+pts[0]+'"/></svg>';
  for(i=0;i<n;i++){var b=pts[i].split(','),d=(0.3+i*0.28).toFixed(2)+'s';
    html+='<span class="fin-clue" style="left:'+b[0]+'%;top:'+b[1]+'%;-webkit-animation-delay:'+d+';animation-delay:'+d+'"><img alt="" src="'+url(clues[i].symbol)+'"><small>'+esc(clues[i].label)+'</small></span>';}
  html+='<p class="fin-ring-text" id="fin-ring-text">Alles, was ihr gefunden habt.<br>Wohin führt die Spur?</p></div>'
    +'<div class="fin-actions" id="fin-actions" style="visibility:hidden">'+btn('to-card','Weiter','is-main')+'</div></div>';
  return html;
}
function contig(){var list=people(),i=0;while(i<list.length&&list[i].done){i++;}return i;}
function pieces(row,count){var list=people(),out='',i;for(i=0;i<count&&i<list.length;i++){out+=(i===1?',':'')+(row?list[i].ost:list[i].nord);}return out;}
function coordsHtml(count){
  if(count<=0){return '<b>N</b> ? &nbsp; <b>O</b> ?';}
  var tail=count<4?'…':'';
  return '<b>N</b> '+esc(pieces(0,count))+tail+'° &nbsp; <b>O</b> '+esc(pieces(1,count))+tail+'°';
}
function chips(){
  var html='<div class="fin-people">',list=people(),next=contig(),i;
  for(i=0;i<list.length;i++){var wait=!list[i].done&&i!==next;
    html+='<button type="button" class="fin-chip'+(S.sel===list[i].id?' is-on':'')+(list[i].done?' is-done':'')+(wait?' is-wait':'')+'" data-fin="who" data-id="'+esc(list[i].id)+'"'+(list[i].done||wait?' disabled':'')+'><span>'+esc(list[i].done?'✓':list[i].name.charAt(0))+'</span>'+esc(list[i].name)+'</button>';}
  return html+'</div>';
}
function selIndex(){var list=people(),i;for(i=0;i<list.length;i++){if(list[i].id===S.sel){return i;}}return -1;}
function scratch(){
  var list=people(),p=list[selIndex()];if(!p){return '';}
  return '<div class="fin-scratch" id="fin-scratch"><div class="fin-sc-nums"><span><b>N</b> '+esc(p.nord)+'</span><span><b>O</b> '+esc(p.ost)+'</span></div><canvas id="fin-snow" class="fin-snow" aria-label="Schnee, mit dem Finger wegwischen"></canvas><p class="fin-sc-text" id="fin-sc-text">Wisch den Schnee weg</p></div>';
}
function wireSnow(){
  var box=el('fin-scratch'),cv=el('fin-snow');if(!box||!cv||!cv.getContext){return;}
  var w=box.offsetWidth||300,h=box.offsetHeight||110,ctx=cv.getContext('2d'),down=false,last=null,lastCheck=0,done=false,i;
  cv.width=w;cv.height=h;
  var g=ctx.createLinearGradient(0,0,0,h);g.addColorStop(0,'#ffffff');g.addColorStop(1,'#cfe3f2');
  ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
  for(i=0;i<70;i++){ctx.fillStyle='rgba(255,255,255,'+(0.5+Math.random()*0.5)+')';ctx.beginPath();ctx.arc(Math.random()*w,Math.random()*h,2+Math.random()*5,0,6.3);ctx.fill();}
  for(i=0;i<40;i++){ctx.fillStyle='rgba(150,185,215,.35)';ctx.beginPath();ctx.arc(Math.random()*w,Math.random()*h,1+Math.random()*2,0,6.3);ctx.fill();}
  function pos(ev){var t=ev.touches&&ev.touches[0]?ev.touches[0]:ev,r=cv.getBoundingClientRect();return {x:(t.clientX-r.left)*(w/(r.width||w)),y:(t.clientY-r.top)*(h/(r.height||h))};}
  function wipe(a,b){ctx.globalCompositeOperation='destination-out';ctx.lineWidth=46;ctx.lineCap='round';ctx.lineJoin='round';ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();ctx.globalCompositeOperation='source-over';}
  function cleared(){
    try{var d=ctx.getImageData(0,0,w,h).data,n=0,t=0,k;for(k=3;k<d.length;k+=64){t++;if(d[k]<40){n++;}}return t?n/t:0;}catch(_e){return 1;}
  }
  function finish(){
    if(done||!S){return;}done=true;
    cv.style.opacity='0';box.className='fin-scratch is-open';
    var t=el('fin-sc-text');if(t){t.textContent='Das sind deine Zahlen';}
    tone(523,0.3,0.08);later(function(){tone(659,0.3,0.08);},150);later(function(){tone(784,0.5,0.08);},300);
    later(sendPair,1100);
  }
  function check(){var now=Date.now();if(now-lastCheck<180){return;}lastCheck=now;if(cleared()>=0.55){finish();}}
  function start(ev){ev.preventDefault();if(done){return;}down=true;last=pos(ev);wipe(last,last);tone(300+Math.random()*200,0.04,0.015);}
  function move(ev){ev.preventDefault();if(!down||done){return;}var q=pos(ev);wipe(last,q);last=q;check();}
  function stop(ev){if(ev&&ev.preventDefault){ev.preventDefault();}down=false;if(!done){lastCheck=0;check();}}
  cv.addEventListener('touchstart',start,false);cv.addEventListener('touchmove',move,false);cv.addEventListener('touchend',stop,false);cv.addEventListener('touchcancel',stop,false);
  cv.addEventListener('mousedown',start,false);cv.addEventListener('mousemove',move,false);cv.addEventListener('mouseup',stop,false);cv.addEventListener('mouseleave',stop,false);
}
function sendPair(){
  var list=people(),p=list[selIndex()];if(!S||S.phase!=='locate'||!p){return;}
  S.opts.net.post('/api/advent/finale/column',{profile:p.id,nord:p.nord,ost:p.ost},function(err,d){
    if(!S){return;}
    if(err||!d||!d.finale){S.msg='Das hat nicht geklappt. Probier es noch einmal.';go('locate');return;}
    S.sel='';sound('successSound');S.f=d.finale;
    S.c0=S.c;S.c=contig();S.flying=S.c>S.c0;S.msg='';S.sig=JSON.stringify(people().map(function(q){return q.done;}));go('locate');
  });
}
function mapFrame(size){
  var big=Math.round(size/0.62),stages=S.f.stages||[],i,html='<div class="fin-frame" id="fin-frame" style="width:'+size+'px;height:'+size+'px">';
  for(i=0;i<stages.length;i++){html+='<img class="fin-map" id="fin-map'+i+'" alt="" src="'+url(stages[i].asset)+'" style="width:'+big+'px;height:'+big+'px;opacity:0">';}
  return html+'<span class="fin-pin" id="fin-pin"><i></i></span></div>';
}
function viewLocate(){
  var list=people(),next=contig(),idx=selIndex(),size=Math.max(220,Math.min(400,(root.innerHeight||700)-520,(root.innerWidth||900)-40));
  var hint=S.flying?'':idx>=0?'Wische den Schnee weg.':next<list.length?'Als Nächstes: '+list[next].name+'. Tippe auf deinen Namen.':'';
  return '<div class="fin-zoomview fin-locview"><h2>Wo liegt der Ort?</h2>'+mapFrame(size)+'<p class="fin-caption" id="fin-caption">&nbsp;</p><p class="fin-coords" id="fin-coords">'+coordsHtml(S.flying?S.c0:S.c)+'</p>'
    +(S.flying?'':'<p class="fin-hint" id="fin-hint" role="status">'+(S.msg?esc(S.msg):hint)+'</p>'+chips()+(idx>=0?scratch():''))+'</div>';
}
function viewHold(){
  return '<div class="fin-holdview"><h2>Gemeinsam lesen</h2><p class="fin-hint">Alle halten gleichzeitig. Mit mehreren iPads oder mit bis zu vier Fingern.</p>'
    +'<div class="fin-hold" id="fin-hold" data-fin="hold" role="button" aria-label="Gemeinsam lesen, gedrückt halten"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52" class="fin-ring-bg"/><circle cx="60" cy="60" r="52" class="fin-ring-fg" id="fin-ring-fg" transform="rotate(-90 60 60)"/></svg><span id="fin-hold-text">Halten</span></div>'
    +'<p class="fin-hold-info" id="fin-hold-info" role="status"></p></div>';
}
function viewZoom(){
  var size=Math.max(260,Math.min(640,(root.innerHeight||700)-210,(root.innerWidth||900)-40));
  return '<div class="fin-zoomview">'+mapFrame(size)+'<p class="fin-caption" id="fin-caption">&nbsp;</p><p class="fin-coords" id="fin-coords">&nbsp;</p>'
    +'<p class="fin-attr">Karte: © OpenStreetMap-Mitwirkende</p><div class="fin-actions" id="fin-actions" style="visibility:hidden">'+btn('to-film','Weiter','is-main')+'</div></div>';
}
function viewFilm(){
  var f=S.f;
  return '<div class="fin-filmview"><video id="fin-video" class="fin-video" playsinline webkit-playsinline controls preload="auto" poster="'+url(f.poster)+'" src="'+url(f.film)+'.mp4"></video>'
    +'<div class="fin-actions">'+btn('to-voucher','Weiter zum Gutschein','is-quiet')+'</div></div>';
}
function viewVoucher(){
  var v=S.f.voucher||{},i,stars='';
  for(i=0;i<8;i++){stars+='<span class="fin-star" style="left:'+(6+i*12)+'%;-webkit-animation-delay:'+(i*0.4)+'s;animation-delay:'+(i*0.4)+'s">✦</span>';}
  return '<div class="fin-voucherview"><div class="fin-voucher">'+stars+'<p class="fin-v-kicker">Für die ganze Familie</p><h2>'+esc(v.title||'')+'</h2><p class="fin-v-sub">'+esc(v.subtitle||'')+'</p><p class="fin-v-text">'+esc(v.text||'')+'</p>'
    +'<p class="fin-v-valid">'+esc(v.valid||'')+'</p>'+(v.note?'<p class="fin-v-note">'+esc(v.note)+'</p>':'')+'</div>'
    +'<div class="fin-actions">'+btn('again','Rückblick','is-quiet')+btn('games','Zu den Games','is-main')+btn('close','Schließen','is-quiet')+'</div></div>';
}

/* ── Ablauf ── */
function go(phase){
  if(phase==='voucher'){later(function(){var w=root.innerWidth||900,k;for(k=0;k<3;k++){(function(j){setTimeout(function(){burst(w*(0.25+j*0.25),(root.innerHeight||700)*0.3,26,true);},j*350);})(k);}tone(523,0.3,0.06);later(function(){tone(659,0.3,0.06);},180);later(function(){tone(784,0.5,0.06);},360);},500);}
  clearTimers();S.phase=phase;S.msg='';var body=mine();if(!body){return;}
  var view=phase==='msg'?viewMsg():phase==='wall'?viewWall():phase==='locate'?viewLocate():phase==='hold'?viewHold():phase==='zoom'?viewZoom():phase==='film'?viewFilm():viewVoucher();
  body.className='fin-body is-'+phase;body.innerHTML=view;after(phase);
}
function showActions(ms){later(function(){var a=el('fin-actions');if(a){a.style.visibility='visible';}},reduced()?0:ms);}
function typeText(node,lines,done){
  var li=0,ci=0,out='';
  if(reduced()){node.innerHTML='<p>'+lines.map(esc).join('</p><p>')+'</p>';done();return;}
  function step(){
    if(li>=lines.length){done();return;}
    var line=lines[li];ci++;
    node.innerHTML=out+'<p>'+esc(line.slice(0,ci))+'<i class="fin-cursor"></i></p>';
    if(ci%3===0){tone(660+ci*8,0.05,0.025);}
    if(ci>=line.length){out+='<p>'+esc(line)+'</p>';li++;ci=0;later(step,520);}else{later(step,40);}
  }
  step();
}
function after(phase){
  var i;
  if(phase==='msg'){
    typeText(el('fin-text'),S.f.message||[],function(){
      var w=el('fin-words');if(w){w.className='fin-words is-on';}
      later(function(){var x=el('fin-words');if(x){x.className='fin-words is-on is-joined';}tone(523,0.5,0.1);tone(784,0.7,0.08);},reduced()?0:2600);
      showActions(3600);
    });
  }else if(phase==='wall'){
    var n=(S.f.clues||[]).length,total=0.3+n*0.28+1.2;
    for(i=0;i<n;i++){(function(k){later(function(){tone(NOTES[k%NOTES.length],0.18,0.07);},reduced()?0:300+k*280);}(i));}
    later(function(){var r=el('fin-ring-text');if(r){r.className='fin-ring-text is-on';}},reduced()?0:total*1000);
    showActions(total*1000+800);
  }else if(phase==='locate'){
    runLocate();
  }else if(phase==='hold'){
    wireHold();paintHold();
  }else if(phase==='zoom'){
    runZoom();
  }else if(phase==='film'){
    var v=el('fin-video');
    if(v){v.addEventListener('ended',function(){if(S&&S.phase==='film'){go('voucher');}},false);try{var p=v.play();if(p&&p.catch){p.catch(function(){});}}catch(_e){}}
  }else if(phase==='voucher'){
    if(!S.shownVoucher){S.shownVoucher=true;sound('successSound');}
  }
}
function resultLines(){
  var list=people(),nord='',ost='',i;
  for(i=0;i<list.length;i++){nord+=(i===1?',':'')+list[i].nord;ost+=(i===1?',':'')+list[i].ost;}
  return {nord:nord,ost:ost};
}
function wireHold(){
  var node=el('fin-hold');if(!node){return;}
  function count(ev){if(ev.targetTouches){return Math.min(4,ev.targetTouches.length);}return 1;}
  function start(ev){ev.preventDefault();S.fingers=count(ev);press();}
  function move(ev){ev.preventDefault();if(S.fingers){S.fingers=count(ev);}}
  function stop(ev){if(ev.preventDefault){ev.preventDefault();}S.fingers=ev.targetTouches?Math.min(4,ev.targetTouches.length):0;if(!S.fingers){send(0);}}
  node.addEventListener('touchstart',start,false);node.addEventListener('touchmove',move,false);node.addEventListener('touchend',stop,false);node.addEventListener('touchcancel',stop,false);
  node.addEventListener('mousedown',start,false);node.addEventListener('mouseup',stop,false);node.addEventListener('mouseleave',stop,false);
}
function press(){send(S.fingers);}
function send(fingers){
  if(!S||S.phase!=='hold'){return;}
  S.opts.net.post('/api/advent/finale/hold',{tablet:S.opts.net.tablet(),fingers:fingers},function(err,d){if(err||!S){return;}accept(d.finale);});
}
function heldMs(){var h=S.f&&S.f.hold;if(!h||h.have<h.need){return 0;}return h.heldMs+(Date.now()-S.at);}
function paintHold(){
  var h=S.f&&S.f.hold,ring=el('fin-ring-fg'),text=el('fin-hold-text'),info=el('fin-hold-info'),hold=el('fin-hold');if(!h||!ring){return;}
  var done=Math.min(1,heldMs()/h.holdMs),len=2*Math.PI*52;
  ring.style.strokeDasharray=len;ring.style.strokeDashoffset=String(len*(1-done));
  var left=Math.max(0,Math.ceil((h.holdMs-heldMs())/1000));
  if(text){text.textContent=h.have>=h.need?String(left||1):S.fingers?'Weiter!':'Halten';}
  if(info){info.textContent=h.have+' von '+h.need+' Händen'+(h.have>=h.need?' – gleich geschafft':'');}
  if(hold){hold.className='fin-hold'+(h.have>0?' is-on':'')+(h.have>=h.need?' is-full':'');}
}
function accept(f){
  if(!f||!S){return;}
  S.f=f;S.at=Date.now();
  if(f.read&&!S.readSeen){S.readSeen=true;S.early=S.phase!=='hold';if(S.phase==='hold'){sound('teamSound');S.zoomFrom=LEVELS[4].st;S.zoomS=LEVELS[4].s;go('zoom');return;}}
  if(S.phase==='locate'&&!S.flying){
    var sig=JSON.stringify(f.people.map(function(p){return p.done;}));
    if(sig!==S.sig){S.sig=sig;S.c0=S.c;S.c=contig();S.flying=S.c>S.c0;go('locate');}
  }
  if(S.phase==='hold'){paintHold();}
}

/* ── Kartenflug ── */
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
/* Nur näher heranzoomen (gleiche Kartenstufe, größerer Maßstab). */
function tween(kit,k,s0,s1,ms,done){
  var t0=0,phase=S.phase;
  if(reduced()||s0===s1){showStage(kit,k,s1);done();return;}
  function frame(now){
    if(!S||S.phase!==phase){return;}
    if(!t0){t0=now;}
    var u=Math.min(1,(now-t0)/ms),cur=el('fin-map'+k);
    if(cur){kit.place(cur,kit.stages[k],s0+(s1-s0)*ease(u));}
    if(u>=1){tone(NOTES[5],0.4,0.08);done();return;}
    S.raf=requestAnimationFrame(frame);
  }
  S.raf=requestAnimationFrame(frame);
}
function caption(k){var c=el('fin-caption');if(c){c.textContent=NAMES[k]||'';c.className='fin-caption is-on';}}
/* Flug über die Kartenstufen from→to; Stufe für Stufe weicher Übergang. */
function flight(kit,from,to,stepMs,done,s0){
  var n=to-from,total=n*stepMs,t0=0,noted=-1,phase=S.phase;
  caption(from);
  if(n<=0||reduced()){showStage(kit,to);caption(to);done();return;}
  function frame(now){
    if(!S||S.phase!==phase){return;}
    if(!t0){t0=now;}
    var e=now-t0,i;
    if(e>=total){showStage(kit,to);caption(to);tone(NOTES[Math.min(8,to+1)],0.6,0.09);done();return;}
    var k=Math.floor(e/stepMs),a=from+k,u=(e-k*stepMs)/stepMs,dz=kit.stages[a+1].zoom-kit.stages[a].zoom,sc=(a===from&&s0?s0:1)*Math.pow(2,dz*ease(u)),cur=el('fin-map'+a),nxt=el('fin-map'+(a+1));
    for(i=0;i<kit.stages.length;i++){if(i!==a&&i!==a+1){var z=el('fin-map'+i);if(z){z.style.opacity='0';}}}
    if(cur){kit.place(cur,kit.stages[a],sc);cur.style.opacity=String(u>0.72?Math.max(0,1-(u-0.72)/0.28):1);}
    if(nxt){kit.place(nxt,kit.stages[a+1],1);nxt.style.opacity=String(u>0.72?Math.min(1,(u-0.72)/0.28):0);}
    if(noted!==a){noted=a;caption(a);tone(NOTES[Math.min(a,7)],0.3,0.08);}
    S.raf=requestAnimationFrame(frame);
  }
  S.raf=requestAnimationFrame(frame);
}
function levelTo(kit,a,b,done){
  var A=LEVELS[a],B=LEVELS[b];
  if(A.st===B.st){tween(kit,B.st,A.s,B.s,1500,done);}
  else{flight(kit,A.st,B.st,1600,function(){tween(kit,B.st,1,B.s,1200,done);});}
}
function runLocate(){
  var kit=mapKit();if(!kit){return;}
  var c=S.flying?S.c:contig();
  if(S.flying){
    showStage(kit,LEVELS[S.c0].st,LEVELS[S.c0].s);
    levelTo(kit,S.c0,S.c,function(){
      if(!S||S.phase!=='locate'){return;}
      var box=el('fin-coords');if(box){box.innerHTML=coordsHtml(S.c);}
      S.flying=false;S.c0=S.c;
      if(S.f.all){later(function(){if(S&&S.phase==='locate'){go(S.f.read?'zoom':'hold');}},reduced()?0:1400);}
      else{later(function(){if(S&&S.phase==='locate'){go('locate');}},reduced()?0:700);}
    });
    return;
  }
  showStage(kit,LEVELS[c].st,LEVELS[c].s);caption(Math.min(LEVELS[c].st,3));
  if(S.f.all){go(S.f.read?'zoom':'hold');return;}
  wireSnow();
}
function burstPin(){var f=el('fin-frame');if(!f||!f.getBoundingClientRect){return;}later(function(){var r=f.getBoundingClientRect();burst(r.left+r.width/2,r.top+r.height/2,22,true);tone(880,0.5,0.06);},700);}
function runZoom(){
  var kit=mapKit();if(!kit){return;}
  var last=kit.stages.length-1,from=S.zoomFrom!=null?S.zoomFrom:0,s0=S.zoomS||1,pin=el('fin-pin'),coords=el('fin-coords'),r=resultLines();
  S.zoomFrom=null;S.zoomS=1;
  if(coords){coords.innerHTML='<b>N</b> '+esc(r.nord)+'° &nbsp; <b>O</b> '+esc(r.ost)+'°';}
  showStage(kit,from,s0);
  flight(kit,from,last,STEP_MS,function(){
    if(!S||S.phase!=='zoom'){return;}
    if(pin){pin.className='fin-pin is-on';}
    tone(NOTES[8],0.8,0.1);tone(NOTES[5],1.1,0.08);showActions(400);burstPin();
  },s0);
}

/* ── Eingaben ── */
function paintHint(){var h=el('fin-hint');if(h){h.textContent=S.msg;}}


function click(ev){
  var node=ev.target,name='';
  while(node&&node!==layer){if(node.getAttribute&&node.getAttribute('data-fin')){name=node.getAttribute('data-fin');break;}node=node.parentNode;}
  if(!name&&S){
    var n2=ev.target,hit='';
    while(n2&&n2!==layer){if(n2.className&&String(n2.className).indexOf){
      var c=String(n2.className);
      if(c.indexOf('fin-clue')>-1){hit='clue';break;}
      if(c.indexOf('fin-voucher')>-1&&c.indexOf('fin-voucherview')<0){hit='voucher';break;}
      if(c.indexOf('fin-frame')>-1){hit='map';break;}
    }n2=n2.parentNode;}
    if(hit==='clue'){tone(520+Math.random()*400,0.25,0.06);n2.className='fin-clue is-tap';(function(x){setTimeout(function(){x.className='fin-clue';},700);})(n2);tapBurst(ev,8);}
    else if(hit==='voucher'){tone(660,0.2,0.06);tone(880,0.3,0.05);tapBurst(ev,24);}
    else if(hit==='map'){var pn=el('fin-pin');if(pn&&pn.className.indexOf('is-on')>-1){tone(784,0.35,0.06);pn.className='fin-pin is-on is-hop';setTimeout(function(){var q=el('fin-pin');if(q){q.className='fin-pin is-on';}},800);tapBurst(ev,14);}}
    return;
  }
  if(!name||!S){return;}
  if(name==='close'){close();}
  else if(name==='to-wall'){go('wall');}
  else if(name==='to-card'){S.c=contig();S.c0=S.c;S.flying=false;S.sig=JSON.stringify(people().map(function(p){return p.done;}));go('locate');}
  else if(name==='who'){S.sel=node.getAttribute('data-id');S.msg='';go('locate');}
  else if(name==='to-hold'){if(S.f.read){go('zoom');}else{go('hold');}}
  else if(name==='to-film'){go('film');}
  else if(name==='to-voucher'){var v=el('fin-video');if(v&&v.pause){try{v.pause();}catch(_e){}}go('voucher');}
  else if(name==='again'){S.sel='';go('msg');}
  else if(name==='games'){var cb=S.opts.games;close();if(cb){cb();}}
}

function close(){
  if(!layer){return;}
  clearTimers();if(S.poll){clearInterval(S.poll);}if(S.tick){clearInterval(S.tick);}
  var v=layer.querySelector('video');if(v&&v.pause){try{v.pause();}catch(_e){}}
  if(S.audio&&S.audio.close){try{S.audio.close();}catch(_e){}}
  var done=S.opts.closed;if(layer.parentNode){layer.parentNode.removeChild(layer);}layer=null;S=null;if(done){done();}
}
/* options: net{get,post,tablet}, playNow(src), games(), closed() */
function open(options){
  if(layer||!root.document){return false;}
  S={opts:options,f:null,phase:'',timers:[],raf:0,sel:'',msg:'',at:Date.now(),fingers:0,audio:null,poll:0,tick:0,readSeen:false,early:false,shownVoucher:false,sig:'',c:0,c0:0,flying:false,zoomFrom:null,zoomS:1};
  layer=document.createElement('div');layer.className='fin-layer';layer.setAttribute('data-advent-wipe','1');
  layer.innerHTML='<div class="fin-top"><strong>Türchen 24</strong><button type="button" class="fin-close" data-fin="close" aria-label="Schließen">✕</button></div><div class="fin-body"><p class="fin-loading" role="status">Einen Moment …</p></div>';
  document.body.appendChild(layer);layer.addEventListener('click',click,false);
  tone(1,0.01,0.0001); // Klangkontext im Antippen anlegen
  options.net.get('/api/advent/finale',function(err,d){
    if(!S){return;}
    if(err||!d||!d.finale||!d.finale.released){close();return;}
    S.f=d.finale;S.at=Date.now();
    if(S.f.read){S.readSeen=true;go('voucher');}else if(S.f.all){go('hold');}else{go('msg');}
    S.c=contig();S.c0=S.c;
    S.poll=setInterval(function(){
      if(!S){return;}
      options.net.get('/api/advent/finale',function(e,x){if(!e&&x&&x.finale){accept(x.finale);}});
    },800);
    S.tick=setInterval(function(){if(S&&S.phase==='hold'){if(S.fingers){send(S.fingers);}paintHold();}},350);
  });
  return true;
}
var api={open:open,close:close,isOpen:function(){return !!layer;},resultLines:resultLines};
if(typeof module!=='undefined'&&module.exports){module.exports=api;}else{root.WallpanelAdventFinale=api;}
}(this));
