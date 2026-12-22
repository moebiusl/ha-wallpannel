/* Spielhalle: kleine Winterspiele auf einer Zeichenfläche. Sie liegen als eigene Ebene über dem Panel,
   damit Aktualisierungen im Hintergrund das laufende Spiel nicht neu zeichnen. ES5 für alte iPads. */
(function(root){'use strict';
var W=640,H=420;
var INFO={
  flyer:{name:'Fliegendes Rentier',how:'Tippen lässt das Rentier steigen. Flieg zwischen den Bäumen hindurch!',unit:'Bäume',goal:6},
  catcher:{name:'Geschenkefänger',how:'Schiebe den Korb mit dem Finger und fang die Geschenke.',unit:'Geschenke',goal:12},
  flakes:{name:'Schneeflockenjagd',how:'Tippe die Flocken an. Goldene Sterne zählen dreifach.',unit:'Punkte',goal:20},
  snowman:{name:'Schneemann-Alarm',how:'Tippe nur die Schneemänner an – keine Geschenke!',unit:'Treffer',goal:10},
  stacker:{name:'Stapelmeister',how:'Tippe im richtigen Moment, um das Geschenk abzusetzen.',unit:'Etagen',goal:8},
  rhythm:{name:'Jingle Bells',how:'Tippe auf die Spur, wenn die Note die goldene Linie erreicht.',unit:'Treffer',goal:0},
  rhythm_stille:{name:'Stille Nacht',how:'Tippe auf die Spur, wenn die Note die goldene Linie erreicht.',unit:'Treffer',goal:0},
  rhythm_weihnachtsmann:{name:'Morgen kommt der Weihnachtsmann',how:'Tippe auf die Spur, wenn die Note die goldene Linie erreicht.',unit:'Treffer',goal:0},
  rhythm_merry:{name:'We Wish You a Merry Christmas',how:'Tippe auf die Spur, wenn die Note die goldene Linie erreicht.',unit:'Treffer',goal:0},
  rhythm_joy:{name:'Joy to the World',how:'Tippe auf die Spur, wenn die Note die goldene Linie erreicht.',unit:'Treffer',goal:0},
  tictactoe:{name:'Drei in einer Reihe',how:'Wer zuerst drei in einer Reihe hat, gewinnt. Spiel eine Partie zu Ende.',unit:'Partie',goal:1,table:true},
  four:{name:'Vier gewinnt',how:'Wirf deine Steine in die Spalten. Spiel eine Partie zu Ende.',unit:'Partie',goal:1,table:true},
  merge:{name:'Winter-Merge',how:'Du schiebst immer das ganze Feld: Wische oder tippe einen Pfeil, und alle Kacheln rutschen gleichzeitig in diese Richtung. Treffen zwei gleiche aufeinander, werden sie eine: 2+2=4, 4+4=8 …',unit:'höchste Zahl',goal:64},
  snake:{name:'Geschenke-Schlange',how:'Wische in die Richtung, in die die Schlange laufen soll.',unit:'Geschenke',goal:8},
  blocks:{name:'Geschenkeblöcke',how:'Verschiebe und drehe die Formen und fülle ganze Reihen.',unit:'Reihen',goal:3},
  breakout:{name:'Päckchen-Brecher',how:'Halte den Schneeball im Spiel und triff den Schlüsselblock.',unit:'Schlüssel',goal:1},
  sled:{name:'Schlittenrennen',how:'Tippe links oder rechts, um die Spur zu wechseln. Weich allem aus – es wird immer schneller!',unit:'Meter',goal:30},
  pong:{name:'Schneeball-Pong',how:'Schiebe deinen Schläger und spiel den Schneeball zurück.',unit:'Ballwechsel',goal:10},
  ninja:{name:'Weihnachts-Ninja',how:'Wische quer durch alles, was hochfliegt. Aber Vorsicht: Kohle nicht treffen! Du hast drei Leben und eine Minute.',unit:'Treffer',goal:20},
  labyrinth:{name:'Wichtel-Weg',how:'Plane den Weg mit den Pfeilen und drück auf Los. Jedes Mal ein neues Labyrinth.',unit:'Level',goal:1},
  sokoban:{name:'Geschenkeschieber',how:'Wische, um den Wichtel zu bewegen. Schiebe alle Geschenke auf die Sterne.',unit:'Level',goal:1}
};
/* Nach drei verlorenen Runden wird das Ziel leichter. */
function relaxed(game,goal,fails){if(fails<3||INFO[game].table||game==='breakout'||game==='sokoban'||game==='labyrinth'){return goal;}return game==='merge'?Math.max(32,goal/2):Math.max(3,Math.ceil(goal*0.6));}
/* Wichtel, Kisten, Ziele: # Wand, $ Geschenk, . Stern, @ Wichtel */
/* Level 1 ist das feste aus dem Kalender; in den Games kommt ein zufälliges dran. */
var LEVELS=[
  ['#######','#.    #','# $## #','#  $  #','# #@ .#','#######'],
  ['#######','#  .  #','# $ $ #','#  @  #','#  .  #','#######'],
  ['#######','#.    #','#  $  #','# #$# #','#.  @ #','#######'],
  ['#######','#.  # #','# $ $ #','#  .  #','#  @  #','#######'],
  ['#######','#.#   #','# $ $ #','#   #.#','# @   #','#######'],
  ['#######','#.  . #','# $ $ #','#  #  #','# @ $.#','#######'],
  ['#######','# . . #','#  $  #','# $@$ #','#  .  #','#######']
];
function sokobanStart(n){var level=LEVELS[n||0]||LEVELS[0],walls={},boxes=[],goals=[],me=null,r,c;for(r=0;r<level.length;r++){for(c=0;c<level[r].length;c++){var v=level[r].charAt(c);if(v==='#'){walls[r+','+c]=true;}if(v==='$'){boxes.push([r,c]);}if(v==='.'){goals.push([r,c]);}if(v==='@'){me=[r,c];}}}return {walls:walls,boxes:boxes,goals:goals,me:me,rows:level.length,n:n||0};}
function sokobanMove(s,dr,dc){
  var r=s.me[0]+dr,c=s.me[1]+dc,i,j;if(s.walls[r+','+c]){return false;}
  for(i=0;i<s.boxes.length;i++){if(s.boxes[i][0]===r&&s.boxes[i][1]===c){var nr=r+dr,nc=c+dc;if(s.walls[nr+','+nc]){return false;}for(j=0;j<s.boxes.length;j++){if(s.boxes[j][0]===nr&&s.boxes[j][1]===nc){return false;}}s.boxes[i]=[nr,nc];break;}}
  s.me=[r,c];return true;
}
function sokobanDone(s){var i,j;for(i=0;i<s.goals.length;i++){var on=false;for(j=0;j<s.boxes.length;j++){if(s.boxes[j][0]===s.goals[i][0]&&s.boxes[j][1]===s.goals[i][1]){on=true;}}if(!on){return false;}}return true;}
/* Reihe aus n gleichen Steinen auf einem Brett. */
function line(board,cols,rows,n){
  var r,c,k,d,dirs=[[0,1],[1,0],[1,1],[1,-1]];
  for(r=0;r<rows;r++){for(c=0;c<cols;c++){var v=board[r*cols+c];if(!v){continue;}for(d=0;d<4;d++){for(k=1;k<n;k++){var y=r+dirs[d][0]*k,x=c+dirs[d][1]*k;if(y<0||y>=rows||x<0||x>=cols||board[y*cols+x]!==v){break;}}if(k===n){return v;}}}}
  return 0;
}
/* Eine Reihe im 2048-Brett nach vorn schieben. */
function slide(row){var a=[],out=[],i;for(i=0;i<row.length;i++){if(row[i]){a.push(row[i]);}}for(i=0;i<a.length;i++){if(a[i]===a[i+1]){out.push(a[i]*2);i++;}else{out.push(a[i]);}}while(out.length<row.length){out.push(0);}return out;}

function rect(g,x,y,w,h,r,color){g.fillStyle=color;g.beginPath();g.moveTo(x+r,y);g.arcTo(x+w,y,x+w,y+h,r);g.arcTo(x+w,y+h,x,y+h,r);g.arcTo(x,y+h,x,y,r);g.arcTo(x,y,x+w,y,r);g.closePath();g.fill();}
function dot(g,x,y,r,color){g.fillStyle=color;g.beginPath();g.arc(x,y,r,0,Math.PI*2,false);g.fill();}
function text(g,t,x,y,size,color){g.fillStyle=color||'#fff6e6';g.font='bold '+size+'px -apple-system, Helvetica, sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText(t,x,y);}
function gift(g,x,y,w,h,color){rect(g,x,y,w,h,6,color||'#b24b4b');g.fillStyle='#efce8b';g.fillRect(x+w/2-Math.max(3,w*0.08),y,Math.max(6,w*0.16),h);g.fillRect(x,y+h*0.28,w,Math.max(4,h*0.12));}
function tree(g,x,top,bottom,w,down){g.fillStyle='#2f7a50';var y;g.fillRect(x,top,w,bottom-top);g.fillStyle='#8fd3a5';for(y=top+14;y<bottom-6;y+=26){g.beginPath();g.moveTo(x-8,y+10);g.lineTo(x+w/2,y-8);g.lineTo(x+w+8,y+10);g.closePath();g.fill();}dot(g,x+w/2,down?bottom:top,9,'#efce8b');}
function snowman(g,x,y,r){dot(g,x,y+r*0.5,r,'#f4f8f6');dot(g,x,y-r*0.7,r*0.66,'#fff');dot(g,x-r*0.22,y-r*0.82,r*0.09,'#14241c');dot(g,x+r*0.22,y-r*0.82,r*0.09,'#14241c');g.fillStyle='#e08a45';g.beginPath();g.moveTo(x,y-r*0.66);g.lineTo(x+r*0.55,y-r*0.55);g.lineTo(x,y-r*0.48);g.fill();g.fillStyle='#24332d';g.fillRect(x-r*0.5,y-r*1.35,r,r*0.14);g.fillRect(x-r*0.3,y-r*1.75,r*0.6,r*0.45);}
function deer(g,x,y,tilt){g.save();g.translate(x,y);g.rotate(tilt);dot(g,0,0,17,'#9b6b45');dot(g,15,-9,11,'#a8764e');dot(g,26,-8,5,'#e2574c');dot(g,17,-12,2,'#14241c');g.strokeStyle='#efce8b';g.lineWidth=3;g.beginPath();g.moveTo(10,-18);g.lineTo(6,-31);g.moveTo(8,-25);g.lineTo(0,-28);g.moveTo(17,-19);g.lineTo(21,-32);g.moveTo(19,-26);g.lineTo(27,-28);g.stroke();g.restore();}
function sky(g){var b=g.createLinearGradient(0,0,0,H),i;b.addColorStop(0,'#0d2538');b.addColorStop(1,'#1e5145');g.fillStyle=b;g.fillRect(0,0,W,H);for(i=0;i<40;i++){dot(g,(i*131+i*i*47)%W,(i*83+i*i*29)%H,1+(i%3)*0.6,'rgba(255,255,255,.35)');}}
function rnd(a,b){return a+Math.random()*(b-a);}

/* Jedes Spiel: step(Sekunden), draw(g), und je nach Bedarf tap, drag, swipe. api.score / api.win / api.lose. */
/* Lieder für die Rhythmusspiele: Ton (A–G, ' = höher, , = tiefer) und Länge in Schlägen. */
var SONGS={
  rhythm:"E1 E1 E2 E1 E1 E2 E1 G1 C1.5 D.5 E4 F1 F1 F1.5 F.5 F1 E1 E1 E.5 E.5 G1 G1 F1 D1 C3",
  rhythm_stille:"G1.5 A.5 G1 E3 G1.5 A.5 G1 E3 D'2 D'1 B3 C'2 C'1 G3 A2 A1 C'1.5 B.5 A1 G1.5 A.5 G1 E3",
  rhythm_weihnachtsmann:"C1 C1 G1 G1 A1 A1 G2 F1 F1 E1 E1 D1 D1 C2 G1 G1 F1 F1 E1 E1 D2",
  rhythm_merry:"G,1 C1 C.5 D.5 C.5 B,.5 A,1 A,1 A,1 D1 D.5 E.5 D.5 C.5 B,1 G,1 G,1 E1 E.5 F.5 E.5 D.5 C1 A,1",
  rhythm_joy:"C'1.5 B.5 A1.5 G.5 F1 E1 D1 C2 G1 A1.5 A.5 B1.5 B.5 C'3"
};
var HERTZ={C:262,D:294,E:330,F:349,G:392,A:440,B:494};
/* Aus der Notenschrift werden Töne mit Spur (tief, mittel, hoch) und Einsatzzeit. */
function parseSong(text){
  var parts=text.split(' '),notes=[],at=0,i,freqs=[],lanes;
  for(i=0;i<parts.length;i++){var m=/^([A-G])(['\,]?)([\d.]+)$/.exec(parts[i]);if(!m){continue;}
    var f=HERTZ[m[1]]*(m[2]==="'"?2:m[2]===','?0.5:1);notes.push({f:f,at:at});at+=Number(m[3])*0.55;if(freqs.indexOf(f)<0){freqs.push(f);}}
  freqs.sort(function(a,b){return a-b;});
  for(i=0;i<notes.length;i++){notes[i].lane=Math.min(2,Math.floor(freqs.indexOf(notes[i].f)*3/freqs.length));}
  return notes;
}
/* Ziel: etwa drei von vier Noten. */
function songGoal(game){return Math.ceil(parseSong(SONGS[game]).length*0.72);}
(function(){var k;for(k in SONGS){if(SONGS.hasOwnProperty(k)){INFO[k].goal=songGoal(k);}}}());
function song(api,game){var tune=parseSong(SONGS[game]),notes=[],t=0,next=0,hits=0,done=0,flash=[0,0,0],pitch=[0,0,0],LINE=H-80,i;
  for(i=tune.length-1;i>=0;i--){pitch[tune[i].lane]=tune[i].f;}
  function beep(f){try{var C=root.AudioContext||root.webkitAudioContext;if(!C){return;}if(!api.shared.audio){api.shared.audio=new C();}var a=api.shared.audio,o=a.createOscillator(),v=a.createGain();o.type='sine';o.frequency.value=f;v.gain.value=0.18;o.connect(v);v.connect(a.destination);o.start(0);v.gain.setTargetAtTime(0,a.currentTime+0.1,0.07);o.stop(a.currentTime+0.4);}catch(_e){}}
  return {tap:function(px){var lane=Math.max(0,Math.min(2,Math.floor(px/(W/3)))),k;flash[lane]=0.18;for(k=0;k<notes.length;k++){var n=notes[k];if(n.lane===lane&&!n.over&&Math.abs(n.y-LINE)<(api.easy?72:52)){n.over=true;n.hit=true;done++;beep(n.f);api.score(++hits);return;}}beep(pitch[lane]*0.5);},
    step:function(dt){t+=dt;while(next<tune.length&&t>tune[next].at+0.5){notes.push({lane:tune[next].lane,f:tune[next].f,y:-20});next++;}var k;for(k=0;k<3;k++){flash[k]-=dt;}for(k=0;k<notes.length;k++){var n=notes[k];n.y+=170*dt;if(!n.over&&n.y>LINE+76){n.over=true;done++;}}if(done>=tune.length){api.lose();}},
    draw:function(g){sky(g);var k;for(k=0;k<3;k++){g.fillStyle=flash[k]>0?'rgba(246,211,145,.3)':k%2?'rgba(255,255,255,.04)':'rgba(255,255,255,.08)';g.fillRect(k*W/3+4,0,W/3-8,H);text(g,['♪','♫','♪'][k],k*W/3+W/6,H-32,34,'#efce8b');}g.fillStyle='#efce8b';g.fillRect(0,LINE-3,W,6);for(k=0;k<notes.length;k++){var n=notes[k];if(!n.hit&&n.y<H+20){dot(g,n.lane*W/3+W/6,n.y,26,['#e2574c','#8fd3a5','#7fb4f0'][n.lane]);}}}};}
/* Zufälliges Labyrinth aus Blöcken (# Wand): 11 × 9, Start oben links, Ziel unten rechts, nur ein Weg. */
function mazeMake(){
  var R=9,C=11,tries,best=null;
  for(tries=0;tries<30;tries++){
    var g=[],r,c,stack=[[1,1]],D=[[0,2],[2,0],[0,-2],[-2,0]];
    for(r=0;r<R;r++){g.push([]);for(c=0;c<C;c++){g[r].push(1);}}g[1][1]=0;
    while(stack.length){var cur=stack[stack.length-1],opts=[],k;
      for(k=0;k<4;k++){var nr=cur[0]+D[k][0],nc=cur[1]+D[k][1];if(nr>0&&nc>0&&nr<R-1&&nc<C-1&&g[nr][nc]===1){opts.push(D[k]);}}
      if(!opts.length){stack.pop();continue;}
      var o=opts[Math.floor(rnd(0,opts.length))];g[cur[0]+o[0]/2][cur[1]+o[1]/2]=0;g[cur[0]+o[0]][cur[1]+o[1]]=0;stack.push([cur[0]+o[0],cur[1]+o[1]]);}
    var len=mazeLength(g,R,C);best=best&&Math.abs(best.len-22)<Math.abs(len-22)?best:{g:g,len:len};if(len>=18&&len<=34){break;}
  }
  return best.g;
}
function mazeLength(g,R,C){var seen={},q=[[1,1,0]],i;seen['1,1']=1;for(i=0;i<q.length;i++){var a=q[i],k,V=[[0,1],[1,0],[0,-1],[-1,0]];if(a[0]===R-2&&a[1]===C-2){return a[2];}for(k=0;k<4;k++){var nr=a[0]+V[k][0],nc=a[1]+V[k][1];if(!g[nr][nc]&&!seen[nr+','+nc]){seen[nr+','+nc]=1;q.push([nr,nc,a[2]+1]);}}}return 0;}
var GAMES={
  flyer:function(api){var y=H/2,v=0,trees=[],wait=0,passed=0,gap=api.easy?175:150,flying=false;
    return {tap:function(){flying=true;v=-250;},step:function(dt){if(!flying){return;}v+=620*dt;y+=v*dt;wait-=dt;if(wait<=0){wait=2.15;trees.push({x:W,mid:rnd(gap/2+30,H-gap/2-30),done:false});}
      var i;for(i=trees.length-1;i>=0;i--){var t=trees[i];t.x-=150*dt;if(!t.done&&t.x+46<110){t.done=true;api.score(++passed);}if(t.x<124&&t.x+46>96&&(y-12<t.mid-gap/2||y+12>t.mid+gap/2)){api.lose();return;}if(t.x<-60){trees.splice(i,1);}}if(y>H-8||y<0){api.lose();}},
      draw:function(g){sky(g);var i;for(i=0;i<trees.length;i++){var t=trees[i];tree(g,t.x,0,t.mid-gap/2,46,true);tree(g,t.x,t.mid+gap/2,H,46,false);}deer(g,110,y,Math.max(-0.4,Math.min(0.6,v/600)));if(!flying){text(g,'Tippen zum Losfliegen',W/2,H-60,26,'#efce8b');}}};},
  catcher:function(api){var x=W/2,drops=[],wait=0,got=0,lost=0;
    function move(px){x=Math.max(55,Math.min(W-55,px));}
    return {tap:move,drag:move,step:function(dt){wait-=dt;if(wait<=0){wait=0.95;drops.push({x:rnd(40,W-40),y:-30,v:rnd(120,175),c:['#b24b4b','#2f8f6a','#4a6fb0'][Math.floor(rnd(0,3))]});}
      var i;for(i=drops.length-1;i>=0;i--){var d=drops[i];d.y+=d.v*dt;if(d.y>H-80&&d.y<H-40&&Math.abs(d.x-x)<66){drops.splice(i,1);api.score(++got);}else if(d.y>H){drops.splice(i,1);lost++;if(lost>=(api.easy?10:6)){api.lose();return;}}}},
      draw:function(g){sky(g);var i;for(i=0;i<drops.length;i++){gift(g,drops[i].x-17,drops[i].y-17,34,34,drops[i].c);}rect(g,x-58,H-58,116,40,12,'#c79a5b');rect(g,x-66,H-66,132,14,6,'#e5bd7c');text(g,'Daneben: '+lost+' von '+(api.easy?10:6),W-110,22,16,'#cfe0d8');}};},
  flakes:function(api){var list=[],wait=0,points=0,left=45;
    return {tap:function(px,py){var i;for(i=list.length-1;i>=0;i--){var f=list[i];if(Math.abs(f.x-px)<44&&Math.abs(f.y-py)<44){points+=f.star?3:1;list.splice(i,1);api.score(points);return;}}},
      step:function(dt){left-=dt;wait-=dt;if(wait<=0){wait=0.55;list.push({x:rnd(40,W-40),y:-30,v:rnd(55,105),s:rnd(0,6),star:Math.random()<0.14});}var i;for(i=list.length-1;i>=0;i--){var f=list[i];f.y+=f.v*dt;f.x+=Math.sin(f.y/40+f.s)*28*dt;if(f.y>H+30){list.splice(i,1);}}if(left<=0){api.lose();}},
      draw:function(g){sky(g);var i;for(i=0;i<list.length;i++){var f=list[i];dot(g,f.x,f.y,26,f.star?'rgba(246,211,145,.35)':'rgba(255,255,255,.16)');text(g,f.star?'★':'❄',f.x,f.y,38,f.star?'#ffd66b':'#eaf6ff');}text(g,Math.max(0,Math.ceil(left))+' s',W-50,24,22);}};},
  snowman:function(api){var holes=[],i,wait=0.4,hits=0,left=45;for(i=0;i<9;i++){holes.push({x:150+(i%3)*170,y:90+Math.floor(i/3)*130,t:0,good:true});}
    return {tap:function(px,py){var i;for(i=0;i<9;i++){var h=holes[i];if(h.t>0&&Math.abs(h.x-px)<62&&Math.abs(h.y-py)<58){h.t=0;hits=Math.max(0,hits+(h.good?1:-1));api.score(hits);return;}}},
      step:function(dt){left-=dt;wait-=dt;var i;for(i=0;i<9;i++){holes[i].t-=dt;}if(wait<=0){wait=0.75;var h=holes[Math.floor(rnd(0,9))];if(h.t<=0){h.t=api.easy?1.9:1.45;h.good=Math.random()<0.72;}}if(left<=0){api.lose();}},
      draw:function(g){sky(g);var i;for(i=0;i<9;i++){var h=holes[i];rect(g,h.x-62,h.y+30,124,22,11,'#dbe8e6');if(h.t>0){if(h.good){snowman(g,h.x,h.y,27);}else{gift(g,h.x-26,h.y-22,52,52);}}}text(g,Math.max(0,Math.ceil(left))+' s',W-50,24,22);}};},
  stacker:function(api){var floors=[{x:W/2-100,w:200}],cur={x:0,w:200,d:1},n=0,colors=['#b24b4b','#2f8f6a','#4a6fb0','#8a5aa8'];
    return {tap:function(){var base=floors[floors.length-1],from=Math.max(base.x,cur.x),to=Math.min(base.x+base.w,cur.x+cur.w),w=to-from;if(w<10){api.lose();return;}if(api.easy&&w>cur.w-14){w=cur.w;from=base.x;}floors.push({x:from,w:w});api.score(++n);cur={x:cur.d>0?0:W-w,w:w,d:-cur.d};},
      step:function(dt){cur.x+=cur.d*(170+n*12)*dt*(api.easy?0.75:1);if(cur.x<0){cur.x=0;cur.d=1;}if(cur.x+cur.w>W){cur.x=W-cur.w;cur.d=-1;}},
      draw:function(g){sky(g);var shift=Math.max(0,floors.length-7)*40,i;for(i=0;i<floors.length;i++){var y=H-44-i*40+shift;if(y<H){gift(g,floors[i].x,y,floors[i].w,38,colors[i%4]);}}gift(g,cur.x,H-44-floors.length*40+shift,cur.w,38,colors[floors.length%4]);}};},
  rhythm:function(api){return song(api,'rhythm');},
  rhythm_stille:function(api){return song(api,'rhythm_stille');},
  rhythm_weihnachtsmann:function(api){return song(api,'rhythm_weihnachtsmann');},
  rhythm_merry:function(api){return song(api,'rhythm_merry');},
  rhythm_joy:function(api){return song(api,'rhythm_joy');},
  tictactoe:function(api){return board(api,3,3,3,false);},
  ninja:function(api){var things=[],halves=[],trail=[],wait=0.4,time=0,lives=3,hits=0,last=null,colors=['#e2574c','#8fd3a5','#7fb4f0','#c58ae0','#efce8b'];
    function toss(){var coal=Math.random()<(api.easy?0.12:0.18),x=rnd(80,W-80);things.push({x:x,y:H+30,vx:(W/2-x)*rnd(0.15,0.55),vy:-rnd(430,520),r:34,coal:coal,kind:Math.floor(rnd(0,3)),c:colors[Math.floor(rnd(0,colors.length))]});}
    function paint(g,o){if(o.coal){dot(g,o.x,o.y,o.r,'#26211f');dot(g,o.x-9,o.y-8,9,'#4a403b');text(g,'✖',o.x,o.y+3,28,'#ff6a5c');}else if(o.kind===0){gift(g,o.x-30,o.y-28,60,56,o.c);}else if(o.kind===1){dot(g,o.x,o.y,o.r,o.c);rect(g,o.x-8,o.y-o.r-10,16,12,3,'#efce8b');dot(g,o.x-11,o.y-11,8,'rgba(255,255,255,.55)');}else{dot(g,o.x,o.y,o.r,'#c98d4f');dot(g,o.x-12,o.y-8,5,'#6d4326');dot(g,o.x+11,o.y-3,5,'#6d4326');dot(g,o.x-2,o.y+14,5,'#6d4326');}}
    function near(o,a,b){var dx=b.x-a.x,dy=b.y-a.y,l=dx*dx+dy*dy,t=l?Math.max(0,Math.min(1,((o.x-a.x)*dx+(o.y-a.y)*dy)/l)):0,ex=a.x+t*dx-o.x,ey=a.y+t*dy-o.y;return ex*ex+ey*ey<=o.r*o.r;}
    function blade(x,y){var p={x:x,y:y,at:time},i;if(last){trail.push({a:last,b:p,at:time});for(i=things.length-1;i>=0;i--){var o=things[i];if(near(o,last,p)){things.splice(i,1);if(o.coal){lives--;if(lives<=0){last=p;api.lose();return;}}else{halves.push({x:o.x,y:o.y,vx:o.vx-110,vy:-90,side:0,c:o.c},{x:o.x,y:o.y,vx:o.vx+110,vy:-90,side:1,c:o.c});api.score(++hits);}}}}last=p;}
    return {tap:function(x,y){last={x:x,y:y,at:time};},drag:blade,
      step:function(dt){time+=dt;wait-=dt;if(wait<=0&&time<60){wait=api.easy?1.0:0.78;toss();if(time>15&&Math.random()<0.4){toss();}}var i;for(i=things.length-1;i>=0;i--){var o=things[i];o.x+=o.vx*dt;o.y+=o.vy*dt;o.vy+=(api.easy?330:390)*dt;if(o.y>H+60&&o.vy>0){things.splice(i,1);}}for(i=halves.length-1;i>=0;i--){var h=halves[i];h.x+=h.vx*dt;h.y+=h.vy*dt;h.vy+=520*dt;if(h.y>H+60){halves.splice(i,1);}}while(trail.length&&time-trail[0].at>0.18){trail.shift();}if(time>=60&&!things.length){api.lose();}},
      draw:function(g){sky(g);var i;for(i=0;i<things.length;i++){paint(g,things[i]);}for(i=0;i<halves.length;i++){var h=halves[i];g.fillStyle=h.c;g.beginPath();g.arc(h.x,h.y,30,h.side?-Math.PI/2:Math.PI/2,h.side?Math.PI/2:Math.PI*1.5,false);g.fill();}for(i=0;i<trail.length;i++){g.strokeStyle='rgba(255,250,225,'+Math.max(0,1-(time-trail[i].at)/0.18)+')';g.lineWidth=7;g.lineCap='round';g.beginPath();g.moveTo(trail[i].a.x,trail[i].a.y);g.lineTo(trail[i].b.x,trail[i].b.y);g.stroke();}text(g,'Leben: '+lives,70,24,20,'#efce8b');text(g,'Zeit: '+Math.max(0,Math.ceil(60-time)),W-70,24,20,'#efce8b');}};},
  four:function(api){return board(api,7,6,4,true);},
  merge:function(api){
    var cells=[],i,moving=null,time=1,fresh=-1,joined={},S=96,X=14,Y=22,arrows=[{d:'up',x:487,y:92},{d:'left',x:414,y:165},{d:'right',x:560,y:165},{d:'down',x:487,y:238}];
    for(i=0;i<16;i++){cells.push(0);}
    function add(){var free=[],i;for(i=0;i<16;i++){if(!cells[i]){free.push(i);}}if(free.length){fresh=free[Math.floor(rnd(0,free.length))];cells[fresh]=2;}}
    function top(){var m=0,i;for(i=0;i<16;i++){m=Math.max(m,cells[i]);}return m;}
    function stuck(){var i;for(i=0;i<16;i++){if(!cells[i]||i%4<3&&cells[i]===cells[i+1]||i<12&&cells[i]===cells[i+4]){return false;}}return true;}
    add();add();
    /* Jede Kachel merkt sich, wohin sie rutscht: So sieht man, was passiert. */
    function go(dir){
      if(time<0.16){return;}var changed=false,r,k,paths=[],merged={},next=cells.slice();
      for(r=0;r<4;r++){var at=[],row=[],to=0,last=0,joinable=false;for(k=0;k<4;k++){var i=dir==='left'?r*4+k:dir==='right'?r*4+3-k:dir==='up'?k*4+r:(3-k)*4+r;at.push(i);row.push(cells[i]);}
        var out=slide(row);for(k=0;k<4;k++){if(!row[k]){continue;}var goal;if(joinable&&row[k]===last){goal=to-1;merged[at[goal]]=true;joinable=false;}else{goal=to++;last=row[k];joinable=true;}paths.push({from:at[k],to:at[goal],v:row[k]});}
        for(k=0;k<4;k++){if(next[at[k]]!==out[k]){changed=true;}next[at[k]]=out[k];}}
      if(!changed){return;}cells=next;moving=paths;joined=merged;time=0;add();api.score(top());if(stuck()){api.lose();}
    }
    function tile(g,x,y,v,scale){var shade=Math.min(9,Math.round(Math.log(v)/Math.LN2)),size=90*scale,o=(90-size)/2;rect(g,x+o,y+o,size,size,12,['#e9e1cd','#f4eedd','#e6d3a4','#efc77f','#eaa968','#e2874f','#d9664a','#c94f55','#8a5aa8','#4a6fb0'][shade]);text(g,String(v),x+45,y+46,v>99?30:40,shade>4?'#fff':'#173a28');}
    function px(i){return X+8+(i%4)*S;}function py(i){return Y+Math.floor(i/4)*S;}
    return {swipe:go,tap:function(x,y){var i;for(i=0;i<arrows.length;i++){if(x>arrows[i].x&&x<arrows[i].x+68&&y>arrows[i].y&&y<arrows[i].y+68){go(arrows[i].d);}}},
      step:function(dt){time+=dt;},
      draw:function(g){sky(g);var i;rect(g,X,Y-8,392,392,16,'#0a2318');for(i=0;i<16;i++){rect(g,px(i),py(i),90,90,12,'#17402e');}
        if(time<0.15&&moving){var f=time/0.15;for(i=0;i<moving.length;i++){var m=moving[i];tile(g,px(m.from)+(px(m.to)-px(m.from))*f,py(m.from)+(py(m.to)-py(m.from))*f,m.v,1);}}
        else{for(i=0;i<16;i++){if(cells[i]){var pop=joined[i]&&time<0.3?1+0.16*Math.sin(Math.max(0,time-0.15)/0.15*Math.PI):i===fresh&&time<0.3?0.5+Math.max(0,time-0.15)/0.15*0.5:1;tile(g,px(i),py(i),cells[i],pop);if(i===fresh){text(g,'neu',px(i)+45,py(i)+76,13,'#2f6b4d');}}}}
        for(i=0;i<arrows.length;i++){rect(g,arrows[i].x,arrows[i].y,68,68,16,'#1d5138');arrow(g,arrows[i].d,arrows[i].x+34,arrows[i].y+34,16);}
        text(g,'Größte: '+top(),521,46,24,'#efce8b');text(g,'Alle Kacheln',521,346,19,'#cfe0d8');text(g,'rutschen mit.',521,372,19,'#cfe0d8');}};},
  snake:function(api){var C=16,R=10,S=40,body=[[5,5],[4,5],[3,5]],dir=[1,0],want=[1,0],food=[10,5],wait=0.5,got=0,moving=false;
    function place(){var x,y,i,free;do{x=Math.floor(rnd(0,C));y=Math.floor(rnd(0,R));free=true;for(i=0;i<body.length;i++){if(body[i][0]===x&&body[i][1]===y){free=false;}}}while(!free);food=[x,y];}
    function turn(d){var v={left:[-1,0],right:[1,0],up:[0,-1],down:[0,1]}[d];if(v&&!(v[0]===-dir[0]&&v[1]===-dir[1])){want=v;moving=true;}}
    return {swipe:turn,tap:function(px,py){moving=true;var h=body[0],dx=px-(h[0]*S+20),dy=py-(h[1]*S+30);turn(dir[0]?(dy<0?'up':'down'):(dx<0?'left':'right'));},
      step:function(dt){if(!moving){return;}wait-=dt;if(wait>0){return;}wait=api.easy?0.34:0.26;dir=want;var h=[(body[0][0]+dir[0]+C)%C,(body[0][1]+dir[1]+R)%R],eat=h[0]===food[0]&&h[1]===food[1],i;for(i=0;i<body.length-(eat?0:1);i++){if(body[i][0]===h[0]&&body[i][1]===h[1]){api.lose();return;}}body.unshift(h);if(eat){api.score(++got);place();}else{body.pop();}},
      draw:function(g){sky(g);var i;rect(g,0,10,W,R*S,8,'#0c2a1f');gift(g,food[0]*S+6,food[1]*S+16,28,28);for(i=body.length-1;i>=0;i--){rect(g,body[i][0]*S+2,body[i][1]*S+12,36,36,12,i?'#8fd3a5':'#efce8b');}if(!moving){text(g,'Wische, um loszulaufen',W/2,70,24,'#efce8b');}}};},
  blocks:function(api){var C=8,R=13,S=31,X=60,Y=8,grid=[],i,piece=null,wait=0,lines=0,shapes=[[[0,0],[1,0],[2,0],[3,0]],[[0,0],[1,0],[0,1],[1,1]],[[0,0],[1,0],[2,0],[1,1]],[[0,0],[0,1],[1,1],[2,1]],[[0,0],[1,0],[2,0]],[[0,0],[1,0],[1,1]]],colors=['#7fb4f0','#efce8b','#c58ae0','#e2874f','#8fd3a5','#e2574c'];
    for(i=0;i<C*R;i++){grid.push('');}
    function fits(p,x,y,cells){var i;for(i=0;i<cells.length;i++){var c=cells[i][0]+x,r=cells[i][1]+y;if(c<0||c>=C||r>=R||r>=0&&grid[r*C+c]){return false;}}return true;}
    function spawn(){var n=Math.floor(rnd(0,shapes.length));piece={cells:shapes[n],x:2,y:0,color:colors[n]};if(!fits(piece,2,0,piece.cells)){api.lose();}}
    function fix(){var i,r,c;for(i=0;i<piece.cells.length;i++){grid[(piece.cells[i][1]+piece.y)*C+piece.cells[i][0]+piece.x]=piece.color;}for(r=R-1;r>=0;r--){var full=true;for(c=0;c<C;c++){if(!grid[r*C+c]){full=false;}}if(full){grid.splice(r*C,C);for(c=0;c<C;c++){grid.unshift('');}api.score(++lines);r++;}}spawn();}
    function shift(d){if(piece&&fits(piece,piece.x+d,piece.y,piece.cells)){piece.x+=d;}}
    function spin(){var max=0,i;for(i=0;i<piece.cells.length;i++){max=Math.max(max,piece.cells[i][1]);}var next=[];for(i=0;i<piece.cells.length;i++){next.push([max-piece.cells[i][1],piece.cells[i][0]]);}var tries=[0,-1,1,-2];for(i=0;i<4;i++){if(fits(piece,piece.x+tries[i],piece.y,next)){piece.cells=next;piece.x+=tries[i];return;}}}
    function drop(){while(fits(piece,piece.x,piece.y+1,piece.cells)){piece.y++;}fix();}
    var keys=[{d:'left',x:380,y:200,f:function(){shift(-1);}},{d:'right',x:510,y:200,f:function(){shift(1);}},{d:'spin',x:445,y:90,f:spin},{d:'drop',x:445,y:310,f:drop}];
    spawn();
    return {tap:function(px,py){var i;for(i=0;i<keys.length;i++){if(px>keys[i].x&&px<keys[i].x+110&&py>keys[i].y&&py<keys[i].y+90){keys[i].f();return;}}},
      step:function(dt){wait+=dt;if(wait>(api.easy?0.95:0.75)){wait=0;if(fits(piece,piece.x,piece.y+1,piece.cells)){piece.y++;}else{fix();}}},
      draw:function(g){sky(g);rect(g,X-4,Y-4,C*S+8,R*S+8,8,'#0a2318');var i;for(i=0;i<C*R;i++){if(grid[i]){rect(g,X+(i%C)*S+1,Y+Math.floor(i/C)*S+1,S-2,S-2,6,grid[i]);}}for(i=0;i<piece.cells.length;i++){rect(g,X+(piece.cells[i][0]+piece.x)*S+1,Y+(piece.cells[i][1]+piece.y)*S+1,S-2,S-2,6,piece.color);}for(i=0;i<keys.length;i++){rect(g,keys[i].x,keys[i].y,110,90,16,'#1d5138');arrow(g,keys[i].d,keys[i].x+55,keys[i].y+45,20);}}};},
  breakout:function(api){var x=W/2,ball={x:W/2,y:H-60,vx:150,vy:-230},bricks=[],r,c,balls=api.easy?6:4,going=false,wide=api.easy?150:120;
    for(r=0;r<3;r++){for(c=0;c<8;c++){bricks.push({x:12+c*78,y:36+r*34,key:r===0&&c===5,tone:['#b24b4b','#2f8f6a','#4a6fb0'][(r*8+c)%3]});}}
    function move(px){x=Math.max(wide/2,Math.min(W-wide/2,px));}
    return {tap:function(px){going=true;move(px);},drag:move,step:function(dt){if(!going){ball.x=x;ball.y=H-52;return;}ball.x+=ball.vx*dt;ball.y+=ball.vy*dt;if(ball.x<10){ball.x=10;ball.vx=Math.abs(ball.vx);}if(ball.x>W-10){ball.x=W-10;ball.vx=-Math.abs(ball.vx);}if(ball.y<10){ball.y=10;ball.vy=Math.abs(ball.vy);}
        if(ball.vy>0&&ball.y>H-48&&ball.y<H-24&&Math.abs(ball.x-x)<wide/2+10){ball.vy=-Math.abs(ball.vy);ball.vx=(ball.x-x)*4.2;}
        var i;for(i=0;i<bricks.length;i++){var b=bricks[i];if(ball.x>b.x-8&&ball.x<b.x+80&&ball.y>b.y-8&&ball.y<b.y+36){bricks.splice(i,1);ball.vy=-ball.vy;if(b.key){api.score(1);}return;}}
        if(ball.y>H+20){balls--;going=false;ball={x:x,y:H-52,vx:150,vy:-230};if(balls<=0){api.lose();}}},
      draw:function(g){sky(g);var i;for(i=0;i<bricks.length;i++){var b=bricks[i];if(b.key){rect(g,b.x,b.y,70,28,6,'#efce8b');text(g,'🔑',b.x+35,b.y+15,20,'#173a28');}else{gift(g,b.x,b.y,70,28,b.tone);}}rect(g,x-wide/2,H-36,wide,16,8,'#c79a5b');dot(g,ball.x,ball.y,10,'#fff');text(g,'Bälle: '+balls,60,H-10,16,'#cfe0d8');if(!going){text(g,'Tippen zum Abschlagen',W/2,H-110,24,'#efce8b');}}};},
  sled:function(api){var lane=1,items=[],wait=0.6,meters=0,hits=0,safe=0,level=1;
    function lx(i){return W/2+(i-1)*150;}
    return {tap:function(px){lane=Math.max(0,Math.min(2,lane+(px<lx(lane)?-1:1)));},swipe:function(d){if(d==='left'){lane=Math.max(0,lane-1);}if(d==='right'){lane=Math.min(2,lane+1);}},
      step:function(dt){meters+=dt*(1.5+0.1*(level-1));safe-=dt;api.score(Math.floor(meters));level=Math.min(8,1+Math.floor(meters/20));
        /* Je weiter, desto schneller und dichter; ab Stufe 3 sperren manchmal zwei Spuren, eine bleibt immer frei. */
        var speed=(api.easy?170:215)*(1+0.1*(level-1)),gap=Math.max(api.easy?0.8:0.62,(api.easy?1.35:1.05)*(1-0.08*(level-1)));
        wait-=dt;if(wait<=0){wait=gap;var free=Math.floor(rnd(0,3)),two=level>=3&&Math.random()<Math.min(0.5,0.12*(level-2)),k,block=[];for(k=0;k<3;k++){if(k!==free){block.push(k);}}if(!two){block=[block[Math.floor(rnd(0,2))]];}for(k=0;k<block.length;k++){items.push({lane:block[k],y:-40,man:Math.random()<0.5});}}
        var i;for(i=items.length-1;i>=0;i--){var o=items[i];o.y+=speed*dt;if(safe<=0&&o.lane===lane&&o.y>H-110&&o.y<H-40){items.splice(i,1);hits++;safe=1;if(hits>=3){api.lose();return;}}else if(o.y>H+50){items.splice(i,1);}}},
      draw:function(g){g.fillStyle='#dfeceb';g.fillRect(0,0,W,H);g.fillStyle='#c4d8da';g.fillRect(lx(0)-78,0,3,H);g.fillRect(lx(0)+72,0,3,H);g.fillRect(lx(1)+72,0,3,H);g.fillRect(lx(2)+72,0,3,H);var i;for(i=0;i<items.length;i++){var o=items[i];if(o.man){snowman(g,lx(o.lane),o.y,22);}else{tree(g,lx(o.lane)-16,o.y-22,o.y+24,32,false);}}var x=lx(lane);if(safe<=0||Math.floor(safe*8)%2){rect(g,x-30,H-92,60,46,12,'#b24b4b');rect(g,x-38,H-46,76,8,4,'#7a5230');dot(g,x,H-102,15,'#f4cfa8');g.fillStyle='#2f8f6a';g.beginPath();g.moveTo(x-16,H-108);g.lineTo(x,H-134);g.lineTo(x+16,H-108);g.fill();}text(g,'Rempler: '+hits+' von 3',92,22,18,'#173a28');text(g,'Stufe '+level,W-60,22,18,'#173a28');}};},
  pong:function(api){var me=W/2,bot=W/2,ball={x:W/2,y:H/2,vx:130,vy:210},n=0,miss=0,going=false,wide=api.easy?160:125;
    function move(px){me=Math.max(wide/2,Math.min(W-wide/2,px));}
    return {tap:function(px){going=true;move(px);},drag:move,step:function(dt){if(!going){return;}ball.x+=ball.vx*dt;ball.y+=ball.vy*dt;if(ball.x<10){ball.x=10;ball.vx=Math.abs(ball.vx);}if(ball.x>W-10){ball.x=W-10;ball.vx=-Math.abs(ball.vx);}bot+=Math.max(-260*dt,Math.min(260*dt,ball.x-bot));
        if(ball.vy<0&&ball.y<40){ball.vy=Math.abs(ball.vy);ball.vx+=rnd(-60,60);}
        if(ball.vy>0&&ball.y>H-46&&ball.y<H-22&&Math.abs(ball.x-me)<wide/2+10){ball.vy=-Math.abs(ball.vy)*1.02;ball.vx=(ball.x-me)*3.6;api.score(++n);}
        if(ball.y>H+20){miss++;going=false;ball={x:W/2,y:H/2,vx:130,vy:210};if(miss>=3){api.lose();}}},
      draw:function(g){sky(g);g.fillStyle='rgba(255,255,255,.14)';g.fillRect(0,H/2-2,W,4);rect(g,bot-62,18,124,16,8,'#7fb4f0');rect(g,me-wide/2,H-34,wide,16,8,'#c79a5b');dot(g,ball.x,ball.y,12,'#fff');text(g,'Verpasst: '+miss+' von 3',100,H/2-24,16,'#cfe0d8');if(!going){text(g,'Tippen zum Aufschlag',W/2,H/2+34,24,'#efce8b');}}};},
  labyrinth:function(api){var g0=mazeMake(),R=g0.length,C=g0[0].length,CELL=40,OX=8,OY=Math.floor((H-R*CELL)/2),pos=[1,1],moves='',running=false,at=0,acc=0,note='',noteT=0,PADS=[['U',555,92,'up'],['L',503,148,'left'],['R',607,148,'right'],['D',555,204,'down']],VEC={U:[-1,0],D:[1,0],L:[0,-1],R:[0,1]};
    function say(t){note=t;noteT=2;}
    return {tap:function(px,py){if(running||px<470){return;}var i;
        for(i=0;i<4;i++){if(Math.abs(px-PADS[i][1])<28&&Math.abs(py-PADS[i][2])<28){if(moves.length<60){moves+=PADS[i][0];}note='';return;}}
        if(py>255&&py<315){if(px<548){moves=moves.slice(0,-1);note='';}else if(moves.length){running=true;at=0;acc=0;pos=[1,1];note='';}}},
      step:function(dt){if(noteT>0){noteT-=dt;if(noteT<=0){note='';}}if(!running){return;}acc+=dt;
        while(running&&acc>=0.2){acc-=0.2;if(at>=moves.length){running=false;if(pos[0]===R-2&&pos[1]===C-2){api.score(1);}else{say('Noch nicht beim Geschenk.');pos=[1,1];}return;}
          var v=VEC[moves.charAt(at)],nr=pos[0]+v[0],nc=pos[1]+v[1];if(g0[nr][nc]){running=false;say('Da ist eine Wand!');pos=[1,1];return;}pos=[nr,nc];at++;}},
      draw:function(g){sky(g);var r,c,i;for(r=0;r<R;r++){for(c=0;c<C;c++){rect(g,OX+c*CELL+1,OY+r*CELL+1,CELL-2,CELL-2,6,g0[r][c]?'#cfdde0':'#0f2e22');}}
        gift(g,OX+(C-2)*CELL+6,OY+(R-2)*CELL+6,CELL-12,CELL-12);var x=OX+pos[1]*CELL+CELL/2,y=OY+pos[0]*CELL+CELL/2;dot(g,x,y+3,11,'#f4cfa8');g.fillStyle='#c0463f';g.beginPath();g.moveTo(x-12,y-1);g.lineTo(x,y-17);g.lineTo(x+12,y-1);g.fill();
        for(i=0;i<4;i++){rect(g,PADS[i][1]-27,PADS[i][2]-27,54,54,12,running?'#173d2c':'#1d5138');arrow(g,PADS[i][3],PADS[i][1],PADS[i][2],10);}
        rect(g,488,258,70,50,12,'#1d4a35');text(g,'⌫',523,284,26,'#efce8b');rect(g,566,258,66,50,12,moves.length&&!running?'#2e6b49':'#173d2c');text(g,'Los!',599,284,22,'#fff6e6');
        text(g,moves.length?moves.length+' Schritte':'Plane den Weg',552,338,16,'#cfe0d8');
        var shown=moves.slice(-9),k,names={U:'up',D:'down',L:'left',R:'right'};for(k=0;k<shown.length;k++){arrow(g,names[shown.charAt(k)],484+k*18,370,6);}
        if(note){text(g,note,552,404,16,'#efce8b');}}};},
  sokoban:function(api){var pick=api.free?Math.floor(rnd(0,LEVELS.length)):0,s=sokobanStart(pick),S=68,X=(W-7*68)/2,Y=6,over=false;
    function go(d){var v={left:[0,-1],right:[0,1],up:[-1,0],down:[1,0]}[d];if(!over&&v&&sokobanMove(s,v[0],v[1])&&sokobanDone(s)){over=true;api.score(1);}}
    return {swipe:go,tap:function(px,py){if(px>W-76&&py<60){s=sokobanStart(pick);return;}var dx=px-(X+s.me[1]*S+S/2),dy=py-(Y+s.me[0]*S+S/2);go(Math.abs(dx)>Math.abs(dy)?(dx<0?'left':'right'):(dy<0?'up':'down'));},step:function(){},
      draw:function(g){sky(g);var r,c,i;for(r=0;r<s.rows;r++){for(c=0;c<7;c++){rect(g,X+c*S+2,Y+r*S+2,S-4,S-4,10,s.walls[r+','+c]?'#cfdde0':'#17402e');}}for(i=0;i<s.goals.length;i++){text(g,'★',X+s.goals[i][1]*S+S/2,Y+s.goals[i][0]*S+S/2,40,'#ffd66b');}for(i=0;i<s.boxes.length;i++){gift(g,X+s.boxes[i][1]*S+12,Y+s.boxes[i][0]*S+12,S-24,S-24);}var x=X+s.me[1]*S+S/2,y=Y+s.me[0]*S+S/2;dot(g,x,y+6,20,'#f4cfa8');g.fillStyle='#c0463f';g.beginPath();g.moveTo(x-22,y-4);g.lineTo(x,y-32);g.lineTo(x+22,y-4);g.fill();dot(g,x-7,y+5,3,'#173a28');dot(g,x+7,y+5,3,'#173a28');rect(g,W-72,6,66,52,12,'#1d5138');text(g,'↺',W-39,33,30,'#efce8b');}};}
};
/* Gezeichnete Pfeile: gleicher Stil in jede Richtung (als Textzeichen macht das iPad aus ◀ ▶ bunte Emojis). */
function arrow(g,d,x,y,s){
  g.save();g.translate(x,y);g.fillStyle='#efce8b';g.strokeStyle='#efce8b';g.lineWidth=s/3.4;
  function head(cy,w){g.beginPath();g.moveTo(0,cy-w*0.8);g.lineTo(w,cy+w*0.6);g.lineTo(-w,cy+w*0.6);g.closePath();g.fill();}
  if(d==='spin'){g.beginPath();g.arc(0,0,s*0.85,-Math.PI*0.35,Math.PI*1.4);g.stroke();g.translate(Math.cos(-Math.PI*0.35)*s*0.85,Math.sin(-Math.PI*0.35)*s*0.85);g.rotate(-Math.PI*0.35);head(0,s*0.5);}
  else if(d==='drop'){g.rotate(Math.PI);head(s*0.35,s*0.8);head(-s*0.45,s*0.8);g.fillRect(-s*0.8,-s*1.3,s*1.6,s/4);}
  else{g.rotate({up:0,right:Math.PI/2,down:Math.PI,left:-Math.PI/2}[d]);head(0,s);}
  g.restore();
}
/* Brettspiele gibt es nur gegen Menschen: abwechselnd an einem iPad oder an zwei iPads. */
function board(api,cols,rows,need,gravity){
  var cells=[],i,turn=1,winner=0,over=false,wait=0,S=gravity?62:120,X=(W-cols*S)/2,Y=gravity?44:50,net=api.net;
  for(i=0;i<cols*rows;i++){cells.push(0);}
  function target(c,r){if(!gravity){return cells[r*cols+c]?-1:r*cols+c;}for(r=rows-1;r>=0;r--){if(!cells[r*cols+c]){return r*cols+c;}}return -1;}
  function moves(){var out=[],c,r;for(c=0;c<cols;c++){for(r=0;r<(gravity?1:rows);r++){var at=target(c,r);if(at>=0){out.push(at);}}}return out;}
  function put(at){cells[at]=turn;winner=line(cells,cols,rows,need);if(winner||!moves().length){over=true;wait=1.6;}else{turn=3-turn;wait=0.7;}}
  var known=null;
  function name(n){if(net){var m=net.state();if(m&&m.names){known=m.names;}return n===net.me?'Du':known&&known[n-1]||'Das andere iPad';}return api.names&&api.names[n-1]||'Spieler '+n;}
  return {tap:function(px,py){if(over||net&&turn!==net.me){return;}var c=Math.floor((px-X)/S),r=Math.floor((py-Y)/S);if(c<0||c>=cols||!gravity&&(r<0||r>=rows)){return;}var at=target(c,gravity?0:r);if(at>=0){if(net){net.move(at);}else{put(at);}}},
    step:function(dt){wait-=dt;if(net){var m=net.state();if(m){cells=m.cells;turn=m.turn;winner=m.winner;if(m.over&&!over){over=true;wait=1.6;}}}if(over){if(wait<=0){if(api.result){api.result(winner?name(winner):'');}api.score(1);}return;}},
    draw:function(g){sky(g);var i;rect(g,X-8,Y-8,cols*S+16,rows*S+16,16,'#0a2318');for(i=0;i<cols*rows;i++){var x=X+(i%cols)*S+S/2,y=Y+Math.floor(i/cols)*S+S/2,v=cells[i];if(gravity){dot(g,x,y,S*0.4,v===1?'#e2574c':v===2?'#efce8b':'#17402e');}else{rect(g,x-S/2+4,y-S/2+4,S-8,S-8,14,'#17402e');if(v===1){text(g,'❄',x,y,68,'#eaf6ff');}if(v===2){text(g,'★',x,y,68,'#ffd66b');}}}
      var who=name(turn);text(g,over?(winner?(name(winner)==='Du'?'Du gewinnst!':name(winner)+' gewinnt!'):'Unentschieden!'):(who==='Du'?'Du bist dran':who+' ist dran'),W/2,20,22,'#efce8b');}};
}

var open=null;
/* Zeichen und Farbe je Spiel; nur Emojis, die auch alte iPads kennen. */
var LOOK={labyrinth:['🧝','#3f7f5f'],flyer:['🎅','#a8403f'],catcher:['🎁','#2f7a52'],flakes:['❄️','#3a6ea5'],snowman:['⛄','#4a7f96'],stacker:['🎀','#9c4a7a'],rhythm:['🎵','#6b4f9e'],rhythm_stille:['🌙','#3f4f9e'],rhythm_weihnachtsmann:['🎅','#a8403f'],rhythm_merry:['🎶','#9c4a7a'],rhythm_joy:['🔔','#b9822c'],tictactoe:['❌','#8a6a2f'],four:['🔴','#2f5f8f'],merge:['🔢','#a5672f'],snake:['🐍','#3f7f3f'],blocks:['📦','#7a5a45'],breakout:['🔑','#8f7a2a'],pong:['🏓','#2f7f7a'],sled:['🎿','#5a6f8f'],sokoban:['🎄','#2f6b45'],ninja:['⚔️','#7a3038']};
function look(game){return LOOK[game]||['🎮','#6a5566'];}
function safe(t){return String(t).replace(/[<>&"']/g,'');}
var TONES=['#c0443c','#7d56b8','#2f76b5','#b9822c','#2f8f6a','#9c4a7a'];
/* Siegertreppchen: Zweiter, Erster, Dritter – wie man es kennt. */
function podium(list,mine){
  list=list||[];if(!list.length){return '<span class="podium is-empty"><b>🏆</b>Noch kein Rekord – leg vor!</span>';}
  var order=[1,0,2],medals=['🥇','🥈','🥉'],html='<span class="podium">',k;
  for(k=0;k<3;k++){var i=order[k],e=list[i];html+='<span class="podium-place is-'+(i+1)+(e&&mine&&String(e.name).toLowerCase()===String(mine).toLowerCase()?' is-me':'')+'"><span class="podium-name">'+(e?safe(e.name):'–')+'</span><span class="podium-step"><i>'+medals[i]+'</i><b>'+(e?Number(e.score):'')+'</b></span></span>';}
  return html+'</span>';
}
var RANKED=['flyer','catcher','flakes','snowman','stacker','rhythm','rhythm_stille','rhythm_weihnachtsmann','rhythm_merry','rhythm_joy','merge','snake','blocks','sled','pong','ninja'];
/* Ein Standbild des Spiels für die Auswahlseite. */
function preview(game){
  if(!root.document||!GAMES[game]){return '';}var c=document.createElement('canvas');c.width=W;c.height=H;var g=c.getContext&&c.getContext('2d'),real=Math.random,seed=11,out='';if(!g){return '';}
  Math.random=function(){seed=(seed*16807)%2147483647;return seed/2147483647;};
  try{var run=GAMES[game]({easy:false,net:null,shared:{},score:function(){},lose:function(){}}),i;if(game==='flyer'||game==='snake'||game==='breakout'||game==='pong'){if(run.swipe){run.swipe('right');}if(run.tap){run.tap(W/2,H-60);}}
    for(i=0;i<70;i++){run.step(0.03);if(game==='flyer'&&i%22===21){run.tap(W/2,H/2);}}
    if(game==='four'||game==='tictactoe'){run.tap(W/2,H/2);for(i=0;i<20;i++){run.step(0.04);}run.tap(W/2+(game==='four'?62:120),H/2);for(i=0;i<20;i++){run.step(0.04);}}if(game==='merge'){run.swipe('left');run.step(0.4);run.swipe('down');run.step(0.4);}run.draw(g);out=c.toDataURL('image/png');}catch(_e){}
  Math.random=real;return out;
}
/* options: game, goal, free (ohne Ziel), together, join (Einladung annehmen), net{get,post,tablet}, cheer(), winText, win(), done(), touch() */
function play(options){
  close();var info=INFO[options.game];if(!info||!root.document){return false;}
  var layer=document.createElement('div');layer.className='arcade-layer';layer.setAttribute('data-advent-wipe','1');
  layer.innerHTML='<div class="arcade-top"><strong>'+info.name+'</strong><span class="arcade-score" role="status"></span><button type="button" class="arcade-close" aria-label="Spiel schließen">✕</button></div><div class="arcade-stage"><canvas width="'+W+'" height="'+H+'"></canvas><div class="arcade-card"></div></div>';
  document.body.appendChild(layer);
  var canvas=layer.querySelector('canvas'),g=canvas.getContext('2d'),card=layer.querySelector('.arcade-card'),bar=layer.querySelector('.arcade-score'),state={layer:layer,timer:null,game:null,running:false,fails:0,goal:options.goal||info.goal,score:0,last:0,won:false},shared={};
  function size(){var stage=layer.querySelector('.arcade-stage'),w=stage.clientWidth-16,h=stage.clientHeight-16,f=Math.min(w/W,h/H);canvas.style.width=Math.floor(W*f)+'px';canvas.style.height=Math.floor(H*f)+'px';}
  function label(){bar.textContent=info.table?'':options.free?info.unit+': '+state.score:info.unit+': '+state.score+' / '+state.goal;}
  function panel(title,detail,buttons,icon){card.className='arcade-card';card.innerHTML=(icon||'')+'<h3>'+title+'</h3><p>'+detail+'</p>';var i;for(i=0;i<buttons.length;i++){(function(b){var node=document.createElement('button');node.type='button';node.className='arcade-button'+(b.main?' is-main':'')+(b.quiet?' is-quiet':'')+(b.face?' is-player':'');if(b.face){node.innerHTML='<i style="background:'+b.tone+'">'+safe(b.face)+'</i><span>'+safe(b.label)+'</span>';}else{node.textContent=b.label;}node.addEventListener('click',function(){b.run();},false);card.appendChild(node);}(buttons[i]));}card.style.display='block';}
  function begin(){
    card.style.display='none';state.score=0;state.won=false;var goal=options.free?info.goal:relaxed(options.game,options.goal||info.goal,state.fails);state.goal=goal;
    var api={easy:state.fails>=3||!!options.easy,free:!!options.free,names:state.match?null:state.names,result:function(w){state.winner=w;},net:state.match?{me:state.match.me,state:function(){return state.match;},move:sendMove}:null,shared:shared,
      score:function(value){state.score=value;label();if(!options.free&&!state.won&&value>=state.goal){state.won=true;finish(true);}else if(options.free&&(info.table||options.game==='breakout'||options.game==='sokoban'||options.game==='labyrinth')){finish(true);}},
      lose:function(){if(state.running){finish(false);}}};
    state.game=GAMES[options.game](api);state.running=true;state.last=0;label();loop();
  }
  function finish(good){
    state.running=false;if(options.touch){options.touch();}if(good&&options.cheer){options.cheer();}
    if(versus()){
      var remote=!!state.match,w=state.winner;if(remote){leave();state.match=null;}
      var buttons=remote?[{label:'Schließen',main:true,run:function(){close();}}]:[{label:'Revanche',main:true,run:function(){begin();}},{label:'Andere Spieler',run:mode},{label:'Schließen',quiet:true,run:function(){close();}}];
      panel(w?(w==='Du'?'Du gewinnst!':safe(w)+' gewinnt!'):'Unentschieden!','Gut gespielt, ihr zwei.',buttons,'<span class="arcade-badge is-record" style="background:'+(w?'#c8962f':look(options.game)[1])+'">'+(w?'👑':'🤝')+'</span>');card.className='arcade-card is-who is-record';return;}
    if(state.match){leave();state.match=null;if(options.free||!options.win){panel('Partie vorbei 🎉','Gut gespielt, ihr zwei.',[{label:'Schließen',main:true,run:function(){close();}}]);return;}}
    if(good&&!options.free){panel('Geschafft!',options.winText||'Super gespielt.',[{label:'Weiter',main:true,run:function(){close();options.win();}}],'<span class="arcade-badge is-record" style="background:#c8962f">🏆</span>');
      /* Erst ansehen: „Weiter“ geht nach ein paar Sekunden. */
      card.className='arcade-card is-win';var go=card.querySelector('button');go.disabled=true;setTimeout(function(){go.disabled=false;},1500);return;}
    if(!good){state.fails++;}
    if(ranking()){
      var reached=state.score,before=options.board.top()||[],best=before.length?Number(before[0].score):0,record=reached>0&&reached>best;
      var show=function(){
        if(open!==state){return;}var list=options.board.top()||[],place=0,i;for(i=0;i<list.length;i++){if(String(list[i].name).toLowerCase()===String(state.player).toLowerCase()&&Number(list[i].score)===reached){place=i+1;}}
        var title=record?'Neuer Rekord!':place?'Platz '+place+'!':'Runde vorbei';
        panel(title,'<span class="arcade-player">'+clean(state.player)+'</span><span class="arcade-result"><b>'+reached+'</b><small>'+info.unit+'</small></span>'+podium(list,state.player),[{label:'Noch einmal',main:true,run:function(){begin();}},{label:'Anderer Spieler',run:who},{label:'Schließen',quiet:true,run:function(){close();}}],'<span class="arcade-badge'+(record?' is-record':'')+'" style="background:'+(record?'#c8962f':look(options.game)[1])+'">'+(record?'👑':place?'🎉':look(options.game)[0])+'</span>');
        card.className='arcade-card is-who'+(record?' is-record':'');if(record&&options.cheer){options.cheer();}
      };
      panel('Runde vorbei','Wird gespeichert …',[],badge());keep(show);return;}
    var eased=!options.free&&relaxed(options.game,options.goal||info.goal,state.fails)<(options.goal||info.goal);
    panel(good?'Super! 🎉':options.free?'Runde vorbei':'Fast!',(options.free?info.unit+': '+state.score:eased?'Jetzt wird es ein bisschen leichter.':'Probier es gleich noch einmal.'),starts('Noch einmal'));
  }
  /* ── Zwei iPads ── */
  function again(){return versus()?[{label:'Neu wählen',main:true,run:mode},{label:'Schließen',quiet:true,run:function(){close();}}]:starts('▶ Los');}
  function tabletQuery(){return '?tablet='+encodeURIComponent(options.net.tablet()||'');}
  function poll(){
    clearTimeout(state.netTimer);if(open!==state||!state.matchId){return;}
    options.net.get('/api/games/match/'+state.matchId+tabletQuery(),function(err,d){
      if(open!==state||!state.matchId){return;}if(options.touch){options.touch();}
      if(err){state.misses=(state.misses||0)+1;if(state.misses<6){state.netTimer=setTimeout(poll,1500);return;}leave();state.running=false;state.match=null;panel('Vorbei','Die Einladung ist abgelaufen oder das Spiel wurde beendet.',again());return;}
      state.misses=0;
      var m=d.match,waiting=!state.match;
      if(m.ended&&!m.over){state.matchId='';state.running=false;state.match=null;panel('Abgebrochen','Das andere iPad spielt nicht mehr mit.',again());return;}
      if(m.joined){state.match=m;if(waiting){begin();}}
      if(state.matchId){state.netTimer=setTimeout(poll,900);}
    });
  }
  function sendMove(at){options.net.post('/api/games/match/'+state.matchId+'/move',{tablet:options.net.tablet(),at:at},function(err,d){if(!err&&state.match){state.match=d.match;}});}
  function leave(){if(!state.matchId){return;}var id=state.matchId;state.matchId='';clearTimeout(state.netTimer);if(!state.match||!state.match.over){options.net.post('/api/games/match/'+id+'/leave',{tablet:options.net.tablet()},function(){});}}
  function clean(t){return safe(t);}
  function ranking(){return options.free&&options.board&&!info.table&&RANKED.indexOf(options.game)>=0;}
  function badge(){var l=look(options.game);return '<span class="arcade-badge" style="background:'+l[1]+'">'+l[0]+'</span>';}
  function start(name){state.player=name;begin();}
  /* Namenskacheln: für eine Person, für Spieler 1 und 2 und für das eingeladene iPad. */
  function choose(title,detail,taken,done,back,icon){
    var list=options.board.players||[],buttons=[],i;
    for(i=0;i<list.length;i++){if(String(list[i])===taken){continue;}(function(name,tone){buttons.push({label:name,face:name.charAt(0),tone:tone,run:function(){done(name);}});}(String(list[i]),TONES[i%TONES.length]));}
    function again(){choose(title,detail,taken,done,back,icon);}
    buttons.push({label:'Gast',face:'✎',tone:'#6a5f66',run:function(){guest(done,again);}});buttons.push({label:back?'Zurück':'Schließen',quiet:true,run:back||function(){close();}});
    panel(title,detail,buttons,icon);card.className='arcade-card is-who';
  }
  function who(){choose(info.name,'<span class="arcade-how">'+info.how+'</span>'+podium(options.board.top())+'<span class="arcade-ask">Wer spielt?</span>','',start,null,badge());}
  function guest(done,back){
    panel('Wie heißt du?','<input class="arcade-select" type="text" maxlength="14" placeholder="Dein Name" aria-label="Dein Name">',[{label:'Los',main:true,run:function(){var name=clean(card.querySelector('input').value).replace(/^\s+|\s+$/g,'');if(name){done(name);}}},{label:'Zurück',run:back}]);
  }
  /* Brettspiele aus der Games-App: erst wie, dann wer. */
  function versus(){return !!(options.free&&info.table&&options.board);}
  function mode(){
    state.names=null;state.player='';
    var list=[{label:'An diesem iPad',face:'📱',tone:'#7a5a45',run:here}];if(options.net){list.push({label:'An zwei iPads',face:'📲',tone:'#2f5f8f',run:there});}list.push({label:'Schließen',quiet:true,run:function(){close();}});
    panel(info.name,'<span class="arcade-how">'+info.how+'</span><span class="arcade-ask">Wie wollt ihr spielen?</span>',list,badge());card.className='arcade-card is-who is-mode';
  }
  function here(){choose('Wer beginnt?','<span class="arcade-ask">Spieler 1</span>','',function(first){choose(safe(first)+' gegen …','<span class="arcade-ask">Spieler 2</span>',first,function(second){state.names=[first,second];begin();},here,badge());},mode,badge());}
  function there(){choose('Wer bist du?','<span class="arcade-how">Danach wählst du das andere iPad.</span>','',function(name){state.player=name;invite();},mode,badge());}
  function join(player){panel(info.name,'Verbinden …',[]);options.net.post('/api/games/match/'+options.join+'/join',{tablet:options.net.tablet(),player:player||''},function(){poll();});}
  function keep(done){if(!ranking()||!state.player||!(state.score>0)){if(done){done();}return;}var score=state.score;state.score=0;options.board.save(state.player,score,function(){if(done){done();}});}
  function intro(){if(versus()){mode();return;}if(ranking()){who();return;}panel(info.name,'<span class="arcade-how">'+info.how+'</span>'+(options.free||info.table?'':'<span class="arcade-goal">🎯 Ziel: '+state.goal+' '+info.unit+'</span>'),again(),badge());}
  function invite(){
    panel('Anderes iPad','Wird gesucht …',[]);
    options.net.get('/api/games/tablets'+tabletQuery(),function(err,d){
      if(open!==state){return;}if(err||!d.tablets.length){panel('Kein iPad da','Gerade ist kein anderes iPad online.',[{label:'Zurück',main:true,run:intro}]);return;}
      panel('Mit welchem iPad?','<select class="arcade-select" aria-label="iPad auswählen"></select>',[{label:'Einladen',main:true,run:function(){
        var pick=card.querySelector('select'),guest=pick.value,name=pick.options[pick.selectedIndex].text;
        options.net.post('/api/games/match',{tablet:options.net.tablet(),guest:guest,game:options.game,player:state.player||''},function(err,d){if(open!==state){if(!err){options.net.post('/api/games/match/'+d.match.id+'/leave',{tablet:options.net.tablet()},function(){});}return;}if(err){panel('Hoppla',String(err),[{label:'Zurück',main:true,run:intro}]);return;}state.matchId=d.match.id;state.match=null;panel('Warten …','Auf „'+name.replace(/[<>&]/g,'')+'“ erscheint gleich die Einladung.',[{label:'Abbrechen',run:function(){leave();intro();}}]);poll();});
      }},{label:'Zurück',run:intro}]);
      var pick=card.querySelector('select'),i;for(i=0;i<d.tablets.length;i++){var o=document.createElement('option');o.value=d.tablets[i].id;o.textContent=d.tablets[i].name;pick.appendChild(o);}
    });
  }
  function starts(label){var list=[{label:info.table?'Zu zweit an diesem iPad':label,main:true,run:function(){begin();}}];if(info.table&&options.net){list.push({label:'Mit anderem iPad',run:function(){invite();}});}list.push({label:'Schließen',run:function(){close();}});return list;}
  function loop(){
    if(open!==state){return;}var now=new Date().getTime(),dt=state.last?Math.min(0.05,(now-state.last)/1000):0.016;state.last=now;
    if(state.running&&!document.hidden){state.game.step(dt);}if(state.game){state.game.draw(g);}
    if(state.running){state.timer=(root.requestAnimationFrame||function(f){return setTimeout(f,33);})(loop);}
  }
  var from=null,swiped=false;
  function local(e){var p=e.touches&&e.touches[0]||e.changedTouches&&e.changedTouches[0]||e,r=canvas.getBoundingClientRect();return {x:(p.clientX-r.left)*W/r.width,y:(p.clientY-r.top)*H/r.height};}
  function down(e){if(e.cancelable){e.preventDefault();}if(!state.running){return;}from=local(e);swiped=false;if(options.touch){options.touch();}
    if(!state.game.swipe&&state.game.tap){state.game.tap(from.x,from.y);}}
  function move(e){if(e.cancelable){e.preventDefault();}if(!from||!state.running){return;}var p=local(e),dx=p.x-from.x,dy=p.y-from.y;if(state.game.drag){state.game.drag(p.x,p.y);}if(state.game.swipe&&!swiped&&(Math.abs(dx)>28||Math.abs(dy)>28)){swiped=true;state.game.swipe(Math.abs(dx)>Math.abs(dy)?(dx<0?'left':'right'):(dy<0?'up':'down'));}}
  function up(e){if(e.cancelable){e.preventDefault();}if(from&&state.running&&state.game.swipe&&!swiped&&state.game.tap){state.game.tap(from.x,from.y);}from=null;}
  canvas.addEventListener('touchstart',down,false);canvas.addEventListener('touchmove',move,false);canvas.addEventListener('touchend',up,false);
  canvas.addEventListener('mousedown',down,false);canvas.addEventListener('mousemove',move,false);canvas.addEventListener('mouseup',up,false);
  layer.addEventListener('touchmove',function(e){e.preventDefault();},false);
  layer.querySelector('.arcade-close').addEventListener('click',function(){close();},false);
  state.keep=function(){keep();};state.size=size;root.addEventListener('resize',size,false);state.done=options.done;state.leave=leave;open=state;size();sky(g);label();
  if(options.join){state.matchId=options.join;if(versus()){choose('Wer bist du?','<span class="arcade-how">'+info.name+'</span>','',join,null,badge());}else{join('');}}
  else{intro();}
  return true;
}
/* Ein Brief, den man mit einem Wisch aufschneidet.
   options: caller, text, opened(), done(), cheer(), touch() */
function crosses(points,box){
  var low=null,high=null,i;for(i=0;i<points.length;i++){var p=points[i];if(p.x>=box.x&&p.x<=box.x+box.w&&p.y>=box.y&&p.y<=box.y+box.h){low=low===null?p.x:Math.min(low,p.x);high=high===null?p.x:Math.max(high,p.x);}}
  return low!==null&&high-low>=box.w*0.55;
}
function letter(options){
  close();if(!root.document){return false;}
  var layer=document.createElement('div');layer.className='arcade-layer is-letter';layer.setAttribute('data-advent-wipe','1');
  layer.innerHTML='<canvas></canvas><p class="letter-how" role="status">Schneidet den Brief auf: einmal quer darüberwischen!</p><button type="button" class="arcade-close" aria-label="Schließen">✕</button><button type="button" class="arcade-button letter-skip">Ohne Schneiden öffnen</button><div class="letter-sheet" style="display:none"><div class="letter-paper"><strong></strong><p></p><small style="display:none">✨ Neu unter Apps → Games: Weihnachts-Ninja</small><button type="button" class="arcade-button is-main">Fertig</button></div></div>';
  document.body.appendChild(layer);
  var canvas=layer.querySelector('canvas'),g=canvas.getContext('2d'),how=layer.querySelector('.letter-how'),skip=layer.querySelector('.letter-skip'),sheet=layer.querySelector('.letter-sheet');
  var state={layer:layer,done:options.done,leave:null},w=0,h=0,box=null,trail=[],stroke=null,cut=null,time=0,last=0,shown=false,sparks=[],flakes=[],i;
  layer.querySelector('strong').textContent=options.caller;layer.querySelector('.letter-paper p').textContent='„'+options.text+'“';if(options.reward){layer.querySelector('.letter-paper small').style.display='block';}
  for(i=0;i<60;i++){flakes.push({x:Math.random(),y:Math.random(),r:rnd(1,3.5),v:rnd(0.03,0.09)});}
  function size(){var ratio=Math.min(2,root.devicePixelRatio||1);w=layer.clientWidth;h=layer.clientHeight;canvas.width=w*ratio;canvas.height=h*ratio;canvas.style.width=w+'px';canvas.style.height=h+'px';if(g){g.setTransform(ratio,0,0,ratio,0,0);}var bw=Math.min(w*0.72,h*0.95,620),bh=bw*0.62;box={x:(w-bw)/2,y:(h-bh)/2,w:bw,h:bh};}
  function envelope(x,y){
    var b=box;rect(g,x,y,b.w,b.h,18,'#f1e4c6');
    g.fillStyle='#e3d0a4';g.beginPath();g.moveTo(x,y+b.h-14);g.lineTo(x+b.w/2,y+b.h*0.46);g.lineTo(x+b.w,y+b.h-14);g.lineTo(x+b.w-14,y+b.h);g.lineTo(x+14,y+b.h);g.fill();
    g.fillStyle='#dcc593';g.beginPath();g.moveTo(x+6,y+4);g.lineTo(x+b.w-6,y+4);g.lineTo(x+b.w/2,y+b.h*0.58);g.fill();
    dot(g,x+b.w/2,y+b.h*0.55,b.w*0.085,'#9d2f31');dot(g,x+b.w/2,y+b.h*0.55,b.w*0.062,'#b94244');text(g,'❄',x+b.w/2,y+b.h*0.555,b.w*0.08,'#f6dfb0');
    text(g,'Für euch',x+b.w/2,y+b.h*0.82,b.w*0.075,'#6d4a2c');
  }
  function half(upper){
    var b=box,age=time-cut.at,dir=upper?-1:1,mid=cut.y-(b.y+b.h/2);
    g.save();g.globalAlpha=Math.max(0,1-Math.max(0,age-0.7)*1.4);
    g.translate(w/2+dir*age*60,b.y+b.h/2+dir*(age*190+age*age*(upper?90:300)));g.rotate(dir*age*0.45);g.translate(-w/2,-(b.y+b.h/2));
    g.translate(w/2,b.y+b.h/2+mid);g.rotate(cut.angle);g.beginPath();g.rect(-w,upper?-h:0,w*2,h);g.clip();g.rotate(-cut.angle);g.translate(-w/2,-(b.y+b.h/2+mid));
    envelope(b.x,b.y);g.restore();
  }
  function reveal(){if(shown){return;}shown=true;layer.className=layer.className.replace(' is-cutting','');how.style.display='none';skip.style.display='none';sheet.style.display='block';if(options.touch){options.touch();}if(options.opened){options.opened();}}
  function slice(){
    var a=stroke[0],z=stroke[stroke.length-1],angle=Math.atan2(z.y-a.y,z.x-a.x),sum=0,k;if(Math.cos(angle)<0){angle-=Math.PI;}angle=Math.atan(Math.tan(angle));angle=Math.max(-0.45,Math.min(0.45,angle));
    for(k=0;k<stroke.length;k++){sum+=stroke[k].y;}
    cut={at:time,angle:angle,y:Math.max(box.y+box.h*0.25,Math.min(box.y+box.h*0.75,sum/stroke.length))};
    for(k=0;k<90;k++){var x=box.x+rnd(0,box.w);sparks.push({x:x,y:cut.y+(x-w/2)*Math.tan(angle),vx:rnd(-190,190),vy:rnd(-330,150),r:rnd(2,6),c:['#ffe2a1','#fff6e6','#e2574c','#8fd3a5'][k%4]});}
    how.style.display='none';skip.style.display='none';stroke=null;layer.className+=' is-cutting';if(options.cheer){options.cheer();}
    /* Auch wenn ein altes iPad kaum Bilder schafft: Der Brief liegt gleich offen da. */
    setTimeout(function(){if(open===state){reveal();}},1600);
  }
  function draw(dt){
    var k;g.fillStyle='#0b241a';g.fillRect(0,0,w,h);
    for(k=0;k<flakes.length;k++){var f=flakes[k];f.y=(f.y+f.v*dt)%1;dot(g,f.x*w,f.y*h,f.r,'rgba(255,255,255,.55)');}
    if(!cut){var y=box.y+Math.sin(time*2.1)*8;envelope(box.x,y);}
    else{
      var age=time-cut.at,rise=Math.max(0,Math.min(1,(age-0.25)/0.8)),ease=1-Math.pow(1-rise,3);
      if(rise>0){var pw=box.w*(0.5+0.4*ease),ph=pw*0.7,py=cut.y+(h/2-cut.y)*ease-ph/2;g.save();g.translate(w/2,py+ph/2);g.rotate((1-ease)*-0.35);rect(g,-pw/2,-ph/2,pw,ph,14,'#fbf4e4');for(k=0;k<4;k++){rect(g,-pw*0.36,-ph*0.24+k*ph*0.14,pw*(k===3?0.44:0.72),5,3,'#d8c9a6');}g.restore();}
      if(age<1.6){half(true);half(false);}
      for(k=0;k<sparks.length;k++){var s=sparks[k];s.x+=s.vx*dt;s.y+=s.vy*dt;s.vy+=420*dt;if(age<1.5){dot(g,s.x,s.y,s.r*Math.max(0,1-age/1.5),s.c);}}
      if(age<0.18){g.fillStyle='rgba(255,246,220,'+(0.75*(1-age/0.18))+')';g.fillRect(0,0,w,h);}
      if(age>1.25){reveal();}
    }
    while(trail.length&&time-trail[0].at>0.22){trail.shift();}
    for(k=1;k<trail.length;k++){if(trail[k].start){continue;}g.strokeStyle='rgba(255,250,225,'+Math.max(0,1-(time-trail[k].at)/0.22)+')';g.lineWidth=3+12*k/trail.length;g.lineCap='round';g.beginPath();g.moveTo(trail[k-1].x,trail[k-1].y);g.lineTo(trail[k].x,trail[k].y);g.stroke();}
  }
  function loop(){
    if(open!==state){return;}var now=new Date().getTime(),dt=last?Math.min(0.05,(now-last)/1000):0.016;last=now;time+=dt;if(g){draw(dt);}
    /* Liegt der Brief offen da, ruht die Zeichnung. */
    if(!shown||time-cut.at<2.4){(root.requestAnimationFrame||function(f){return setTimeout(f,33);})(loop);}
  }
  function point(e){var p=e.touches&&e.touches[0]||e,r=canvas.getBoundingClientRect();return {x:p.clientX-r.left,y:p.clientY-r.top,at:time};}
  function down(e){if(e.cancelable){e.preventDefault();}if(cut){return;}var p=point(e);p.start=true;stroke=[p];trail.push(p);if(options.touch){options.touch();}}
  function move(e){if(e.cancelable){e.preventDefault();}if(cut||!stroke){return;}var p=point(e);stroke.push(p);trail.push(p);if(crosses(stroke,box)){slice();}}
  function up(){if(stroke&&!cut&&stroke.length>2){how.textContent='Fast! Wischt einmal ganz durch den Brief.';}stroke=null;}
  canvas.addEventListener('touchstart',down,false);canvas.addEventListener('touchmove',move,false);canvas.addEventListener('touchend',up,false);
  canvas.addEventListener('mousedown',down,false);canvas.addEventListener('mousemove',move,false);canvas.addEventListener('mouseup',up,false);
  layer.addEventListener('touchmove',function(e){e.preventDefault();},false);
  skip.addEventListener('click',function(){cut={at:time-3,angle:0,y:h/2};reveal();},false);
  layer.querySelector('.arcade-close').addEventListener('click',function(){close();},false);
  layer.querySelector('.letter-paper button').addEventListener('click',function(){close();},false);
  state.size=size;root.addEventListener('resize',size,false);open=state;size();
  if(root.matchMedia&&root.matchMedia('(prefers-reduced-motion: reduce)').matches){cut={at:-3,angle:0,y:h/2};reveal();}
  loop();return true;
}
function close(){if(!open){return;}var state=open;if(state.running&&state.keep){state.keep();}if(state.leave){state.leave();}open=null;state.running=false;root.removeEventListener('resize',state.size,false);if(state.layer.parentNode){state.layer.parentNode.removeChild(state.layer);}if(state.done){state.done();}}
var api={songs:['rhythm','rhythm_stille','rhythm_weihnachtsmann','rhythm_merry','rhythm_joy'],play:play,look:look,podium:podium,letter:letter,crosses:crosses,preview:preview,close:close,info:INFO,games:GAMES,relaxed:relaxed,line:line,slide:slide,mazeMake:mazeMake,mazeLength:mazeLength,sokobanStart:sokobanStart,levels:LEVELS.length,sokobanMove:sokobanMove,sokobanDone:sokobanDone,isOpen:function(){return !!open;}};
if(typeof module!=='undefined'&&module.exports){module.exports=api;}else{root.WallpanelArcade=api;}
}(this));
