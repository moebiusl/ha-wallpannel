/* Adventskalender: weitere Spielbretter (ab der dritten Woche). Die Lösung prüft immer der Server. ES5 für alte iPads. */
(function(root){'use strict';
var KINDS=['pairs','sudoku','circuit','maze','stars','spots','lens','flash','code','piano'];
var ARROWS={U:'↑',L:'←',D:'↓',R:'→'},STEPS={U:[-1,0],R:[0,1],D:[1,0],L:[0,-1]},SIDES=[[30,0],[60,30],[30,60],[0,30]];
function create(env){
  var esc=env.esc,button=env.button,ctx=env.ctx,tries=[],triesFor='';
  function url(name){return '/api/advent/asset/'+encodeURIComponent(name);}
  function handles(t){return !!t&&KINDS.indexOf(t.input)>=0;}
  function init(t,s){
    var i,j;s.found=[];s.moves='';s.at=null;s.running=false;s.look=0;s.seen=false;s.lens=null;
    if(t.sudoku){s.cells=[];for(i=0;i<t.sudoku.length;i++){for(j=0;j<t.sudoku[i].length;j++){s.cells.push(t.sudoku[i][j]);}}}
    if(t.circuit){s.turns=[];for(i=0;i<t.circuit.tiles.length;i++){s.turns.push(t.circuit.tiles[i].rotation);}}
  }
  /* Kurz stehen lassen, damit man das fertige Bild sieht; dann prüft der Server. */
  function submit(answer,wait){var mine=env.task();env.later(function(){if(env.task()===mine){ctx.send(answer);}},wait);}
  function back(extra){return '<div class="advent-actions">'+(extra||'')+button('advent-done','Zurück','','is-quiet')+'</div>';}
  function info(text){return '<p class="advent-note">'+text+'</p>';}

  /* ── Wortpaare ── */
  function used(s,index){var i;for(i=0;i<s.found.length;i++){if(s.found[i][0]===index||s.found[i][1]===index){return true;}}return false;}
  function pairs(t,s){
    var list=t.items,html='<div class="advent-titles">',i;
    for(i=0;i<list.length/2;i++){var p=s.found[i];html+=p?button('advent-g-unpair',esc(list[p[0]].label)+' <i>+</i> '+esc(list[p[1]].label),i,'advent-title is-full'):'<span class="advent-title">?</span>';}
    html+='</div><div class="advent-items is-words">';
    for(i=0;i<list.length;i++){var gone=used(s,i);html+=button('advent-g-pair','<b>'+esc(list[i].label)+'</b>',i,'advent-item'+(gone?' is-used':s.hold===i?' is-picked':''),gone?' disabled':'');}
    return html+'</div>'+info(s.hold<0?'Tippe zwei Wörter an, die zusammengehören.':'Jetzt das zweite Wort.')+back();
  }
  function pair(t,s,n){
    if(!t.items[n]||used(s,n)){return;}ctx.say('');
    if(s.hold<0){s.hold=n;}else if(s.hold===n){s.hold=-1;}else{s.found.push([s.hold,n]);s.hold=-1;
      if(s.found.length*2===t.items.length){var out=[],i;for(i=0;i<s.found.length;i++){out.push(t.items[s.found[i][0]].id+'+'+t.items[s.found[i][1]].id);}submit(out.join(','),900);}}
    ctx.redraw();
  }

  /* ── 4×4-Zahlenraster: antippen zählt weiter, Doppelte werden rot. ── */
  function clash(s,at){
    var value=s.cells[at],r=Math.floor(at/4),c=at%4,i;if(!value){return false;}
    for(i=0;i<16;i++){var y=Math.floor(i/4),x=i%4;if(i!==at&&s.cells[i]===value&&(y===r||x===c||Math.floor(y/2)===Math.floor(r/2)&&Math.floor(x/2)===Math.floor(c/2))){return true;}}
    return false;
  }
  function sudoku(t,s){
    var html='<table class="advent-sudoku">',r,c;
    for(r=0;r<4;r++){html+='<tr>';for(c=0;c<4;c++){var at=r*4+c,fixed=!!t.sudoku[r][c];html+='<td class="'+(((r>>1)+(c>>1))%2?'box-b':'box-a')+'">'+button('advent-g-number',s.cells[at]?String(s.cells[at]):'&nbsp;',at,'advent-number'+(fixed?' is-fixed':'')+(!fixed&&clash(s,at)?' is-wrong':''),(fixed?' disabled':'')+' aria-label="Zeile '+(r+1)+', Spalte '+(c+1)+'"')+'</td>';}html+='</tr>';}
    return html+'</table>'+info('Antippen zählt 1, 2, 3, 4. Jede Zahl nur einmal je Zeile, Spalte und Viertel.')+back();
  }
  function number(t,s,n){
    if(n<0||n>15||t.sudoku[Math.floor(n/4)][n%4]){return;}ctx.say('');s.cells[n]=(s.cells[n]+1)%5;ctx.redraw();
    var i;for(i=0;i<16;i++){if(!s.cells[i]||clash(s,i)){return;}}submit(s.cells.join(''),700);
  }

  /* ── Leitungen drehen ── */
  function ports(tile,turn){var base=tile.shape==='straight'?[1,3]:[1,2];return [(base[0]+turn)%4,(base[1]+turn)%4];}
  /* Welche Stücke Strom haben und ob die Lampe leuchtet. */
  function flow(t,s){
    var cols=t.circuit.cols,rows=t.circuit.tiles.length/cols,at=0,entry=3,live={},i;
    for(i=0;i<=t.circuit.tiles.length*4;i++){var open=ports(t.circuit.tiles[at],s.turns[at]);if(open.indexOf(entry)<0){break;}live[at]=true;var out=open[0]===entry?open[1]:open[0];
      if(at===t.circuit.tiles.length-1&&out===1){return {live:live,lit:true};}
      var r=Math.floor(at/cols)+[-1,0,1,0][out],c=at%cols+[0,1,0,-1][out];if(r<0||r>=rows||c<0||c>=cols){break;}at=r*cols+c;entry=(out+2)%4;}
    return {live:live,lit:false};
  }
  function wire(tile,turn,on){var p=ports(tile,turn),color=on?'#ffd66b':'#7d94a0';return '<svg viewBox="0 0 60 60" aria-hidden="true"><path d="M'+SIDES[p[0]].join(' ')+'L30 30L'+SIDES[p[1]].join(' ')+'" stroke="'+color+'" stroke-width="11" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>';}
  function circuit(t,s){
    var cols=t.circuit.cols,f=flow(t,s),html='<div class="advent-circuit"><span class="advent-plug">⚡</span><table>',i;
    for(i=0;i<t.circuit.tiles.length;i++){if(i%cols===0){html+='<tr>';}html+='<td>'+button('advent-g-turn',wire(t.circuit.tiles[i],s.turns[i],!!f.live[i]),i,'advent-wire'+(f.live[i]?' is-live':''),' aria-label="Leitung '+(i+1)+' drehen"')+'</td>';if(i%cols===cols-1){html+='</tr>';}}
    return html+'</table><span class="advent-lamp'+(f.lit?' is-lit':'')+'">●</span></div>'+info(f.lit?'Die Lampe leuchtet!':'Tippe die Leitungen an, um sie zu drehen. Der Strom kommt von links.')+back();
  }
  function turn(t,s,n){
    if(!t.circuit.tiles[n]||s.running){return;}ctx.say('');s.turns[n]=(s.turns[n]+1)%4;var lit=flow(t,s).lit;s.running=lit;ctx.redraw();ctx.touch();
    if(lit){submit(s.turns.join(','),900);}
  }

  /* ── Wichtel-Weg ── */
  function find(t,mark){var r;for(r=0;r<t.maze.length;r++){if(t.maze[r].indexOf(mark)>=0){return [r,t.maze[r].indexOf(mark)];}}return [0,0];}
  function maze(t,s){
    var at=s.at||find(t,'S'),html='<div class="advent-maze"><table>',r,c,i;
    for(r=0;r<t.maze.length;r++){html+='<tr>';for(c=0;c<t.maze[r].length;c++){var v=t.maze[r].charAt(c),here=at[0]===r&&at[1]===c;html+='<td class="'+(v==='#'?'is-wall':'')+'">'+(here?'<img src="'+url(t.items[0].image)+'" alt="Wichtel">':v==='Z'?'<img src="'+url(t.items[1].image)+'" alt="Geschenk">':'')+'</td>';}html+='</tr>';}
    html+='</table><div class="advent-drive"><div class="advent-route" aria-live="polite">';for(i=0;i<s.moves.length;i++){html+='<span>'+ARROWS[s.moves.charAt(i)]+'</span>';}if(!s.moves.length){html+='<em>Plane den Weg mit den Pfeilen.</em>';}
    html+='</div><div class="advent-arrows">';var keys=['U','L','D','R'],lock=s.running?' disabled':'';for(i=0;i<4;i++){html+=button('advent-g-move',ARROWS[keys[i]],keys[i],'advent-arrow is-'+keys[i],lock);}
    html+='</div><div class="advent-actions">'+button('advent-g-undo','⌫','','is-quiet',lock||(s.moves.length?'':' disabled'))+button('advent-g-go','▶ Los!','','is-primary advent-big-button',lock||(s.moves.length?'':' disabled'))+'</div></div></div>';
    return html+back();
  }
  function walk(t,s){
    var at=find(t,'S'),i=0,mine=env.task();s.running=true;s.at=at;ctx.say('');ctx.redraw();
    function step(){
      if(env.task()!==mine){return;}
      if(i>=s.moves.length){if(t.maze[at[0]].charAt(at[1])==='Z'){submit(s.moves,400);return;}return fail('Noch nicht beim Geschenk.');}
      var d=STEPS[s.moves.charAt(i)],r=at[0]+d[0],c=at[1]+d[1];if(r<0||r>=t.maze.length||c<0||c>=t.maze[r].length||t.maze[r].charAt(c)==='#'){return fail('Autsch, eine Wand! Ändere den Weg.');}
      at=[r,c];s.at=at;i++;ctx.redraw();ctx.touch();env.later(step,320);
    }
    /* Der Weg bleibt stehen: Man nimmt nur die falschen Pfeile zurück. */
    function fail(text){s.running=false;s.at=null;ctx.say(text);ctx.redraw();}
    env.later(step,350);
  }

  /* ── Sterne verbinden ── */
  function stars(t,s){
    var p=t.stars,n=s.found.length,line=[],i;for(i=0;i<n;i++){var q=p[s.found[i]];line.push(q[0]+','+q[1]);}
    var html='<div class="advent-sky"><svg viewBox="0 0 100 100" aria-hidden="true"><polyline points="'+line.join(' ')+'" fill="'+(n>p.length?'rgba(255,214,107,.35)':'none')+'" stroke="#ffd66b" stroke-width="1.2"/></svg>';
    for(i=0;i<p.length;i++){html+=button('advent-g-star',String(i+1),i,'advent-star'+(s.found.indexOf(i)>=0?' is-on':''),' style="left:'+p[i][0]+'%;top:'+p[i][1]+'%"');}
    return html+'</div>'+info(n<p.length?'Tippe die Sterne der Reihe nach an.':n===p.length?'Schließe die Form: noch einmal die 1.':'Geschafft!')+back(button('advent-g-restart','Neu anfangen','','is-quiet'));
  }
  function star(t,s,n){
    var count=s.found.length,total=t.stars.length;if(count>total){return;}
    if(n===count&&count<total){ctx.say('');s.found.push(n);}
    else if(count===total&&n===0){s.found.push(0);var out=[],i;for(i=0;i<s.found.length;i++){out.push(s.found[i]+1);}submit(out.join(','),900);}
    else{ctx.say('Der Reihe nach – als Nächstes die '+(count<total?count+1:1)+'.');}
    ctx.redraw();
  }

  /* ── Suchbild ── */
  function spots(t,s){
    var html='<div class="advent-scenes'+(t.images.length>1?' is-two':'')+'">',i,j;
    for(i=0;i<t.images.length;i++){html+='<div class="advent-spots" data-advent-spots="1"><img src="'+url(t.images[i])+'" alt="Suchbild '+(i+1)+'">';
      for(j=0;j<s.found.length;j++){var q=s.found[j];html+='<span class="advent-spot" style="left:'+q.x+'%;top:'+q.y+'%">'+(t.images.length>1?'✓':'★')+'</span>';}html+='</div>';}
    return html+'</div>'+info(s.found.length+' von '+t.spots.length+' gefunden')+back();
  }
  /* x und y in Prozent des Bildes; der Radius zählt in Prozent der Breite. */
  function probe(x,y,ratio){
    var t=env.task(),s=env.state(),i;if(!t||!s||s.found.length>=t.spots.length){return;}
    for(i=0;i<t.spots.length;i++){var q=t.spots[i],dx=q.x-x,dy=(q.y-y)*ratio;if(dx*dx+dy*dy<=q.r*q.r){if(s.found.indexOf(q)<0){s.found.push(q);ctx.say('');ctx.redraw();if(s.found.length===t.spots.length){var out=[],j;for(j=0;j<s.found.length;j++){out.push(s.found[j].id);}submit(out.join(','),900);}}return;}}
    ctx.say('Hier ist nichts.');ctx.redraw();
  }
  function prepareSpots(node){
    var from=null;
    env.listen(node,function(p){from=p;},function(){return false;},function(p){
      if(!from||Math.abs(p.x-from.x)>14||Math.abs(p.y-from.y)>14){return false;}var r=node.getBoundingClientRect();from=null;ctx.touch();probe((p.x-r.left)*100/r.width,(p.y-r.top)*100/r.height,r.height/r.width);return true;});
  }

  /* ── Lupe ── */
  function lens(t,s){
    var letters=t.lens.letters,html='<div class="advent-lens" data-advent-lens="1"><img src="'+url(t.lens.image)+'" alt="Karte"><span class="advent-glass"'+(s.lens?' style="left:'+s.lens[0]+'%;top:'+s.lens[1]+'%"':'')+'></span></div><div class="advent-boxes">',i;
    for(i=0;i<letters.length;i++){html+='<span class="advent-box'+(s.found.indexOf(i)>=0?' is-full':'')+'">'+(s.found.indexOf(i)>=0?esc(letters[i][2]):String(i+1))+'</span>';}
    return html+'</div>'+info('Schiebe die Lupe mit dem Finger über die Karte.')+back();
  }
  function prepareLens(node){
    var glass=node.querySelector('.advent-glass');
    function move(p){
      var t=env.task(),s=env.state();if(!t||!t.lens){return true;}var r=node.getBoundingClientRect(),x=Math.max(0,Math.min(100,(p.x-r.left)*100/r.width)),y=Math.max(0,Math.min(100,(p.y-r.top)*100/r.height)),i,hit=-1;
      for(i=0;i<t.lens.letters.length;i++){var dx=t.lens.letters[i][0]-x,dy=(t.lens.letters[i][1]-y)*r.height/r.width;if(dx*dx+dy*dy<49){hit=i;}}
      s.lens=[x,y];glass.style.left=x+'%';glass.style.top=y+'%';glass.textContent=hit<0?'':t.lens.letters[hit][2];ctx.touch();
      /* Neu gefunden: Das Kästchen füllt sich, ohne die Seite unter dem Finger neu zu zeichnen. */
      if(hit>=0&&s.found.indexOf(hit)<0){s.found.push(hit);var box=document.querySelectorAll('.advent-lens + .advent-boxes .advent-box')[hit];if(box){box.className='advent-box is-full';box.textContent=t.lens.letters[hit][2];}
        if(s.found.length===t.lens.letters.length){var word='';for(i=0;i<t.lens.letters.length;i++){word+=t.lens.letters[i][2];}submit(word,1200);}}
      return true;
    }
    env.listen(node,move,move,function(){return true;});
  }

  /* ── Kurz merken ── */
  function flash(t,s){
    var html='',i;
    if(s.look>0){html='<div class="advent-flash">';for(i=0;i<t.flash.images.length;i++){html+='<img src="'+url(t.flash.images[i])+'" alt="">';}return html+'</div>'+info('Merk dir alles! Noch <b>'+s.look+'</b> Sekunden.')+back();}
    if(!s.seen){return '<div class="advent-actions">'+button('advent-g-look','👀 Bilder zeigen','','is-primary advent-big-button')+button('advent-done','Zurück','','is-quiet')+'</div>';}
    html='<p class="advent-question">Welches Bild war nicht dabei?</p><div class="advent-items">';for(i=0;i<t.items.length;i++){html+=button('advent-g-word','<img src="'+url(t.items[i].image)+'" alt="">',i,'advent-item',' aria-label="'+esc(t.items[i].label||'Bild '+(i+1))+'"');}
    return html+'</div>'+back(button('advent-g-look','Noch einmal ansehen','','is-quiet'));
  }
  function look(t,s){
    var mine=env.task();if(s.look>0){return;}s.look=t.flash.seconds;s.seen=true;ctx.say('');ctx.redraw();
    function tick(){if(env.task()!==mine){return;}s.look--;ctx.touch();ctx.redraw();if(s.look>0){env.later(tick,1000);}}
    env.later(tick,1000);
  }

  /* ── Symbolcode mit Rückmeldung ── */
  function face(item){return '<img src="'+url(item.image)+'" alt="'+esc(item.label)+'">';}
  function code(t,s){
    var key=t.title+'|'+(t.day||'');if(triesFor!==key){triesFor=key;tries=[];}
    var html='<div class="advent-code">',i,j;for(i=0;i<t.wanted;i++){var at=s.found[i];html+=at===undefined?'<span class="advent-slot">'+(i+1)+'</span>':button('advent-g-drop',face(t.items[at]),i,'advent-item is-picked');}
    html+='</div><div class="advent-items">';for(i=0;i<t.items.length;i++){var on=s.found.indexOf(i)>=0;html+=button('advent-g-sign',face(t.items[i]),i,'advent-item'+(on?' is-used':''),on?' disabled':'');}
    html+='</div><div class="advent-actions">'+button('advent-g-try','Prüfen','','is-primary advent-big-button',s.found.length===t.wanted?'':' disabled')+button('advent-done','Zurück','','is-quiet')+'</div>';
    if(tries.length){html+='<ol class="advent-tries">';for(i=tries.length-1;i>=0&&i>=tries.length-6;i--){html+='<li>';var ids=tries[i].ids;for(j=0;j<ids.length;j++){var k;for(k=0;k<t.items.length;k++){if(t.items[k].id===ids[j]){html+=face(t.items[k]);}}}html+='<span><b>'+tries[i].places+'</b> richtig am Platz · <b>'+(tries[i].symbols-tries[i].places)+'</b> richtig, falscher Platz</span></li>';}html+='</ol>';}
    return html;
  }
  function feedback(answer,result){tries.push({ids:String(answer).split(','),symbols:result.symbols,places:result.places});}
  function tryCode(t,s){if(ctx.locked()||s.found.length!==t.wanted){return;}var ids=[],i;for(i=0;i<s.found.length;i++){ids.push(t.items[s.found[i]].id);}ctx.send(ids.join(','));}

  /* ── Klavier ── */
  function piano(t,s){
    var html='<div class="advent-route is-notes" aria-live="polite">',i;for(i=0;i<t.wanted;i++){html+='<span>'+(s.found[i]===undefined?'·':esc(t.keys[s.found[i]].label))+'</span>';}
    html+='</div><div class="advent-piano">';for(i=0;i<t.keys.length;i++){html+=button('advent-g-key','<b>'+esc(t.keys[i].label)+'</b>',i,'advent-pianokey');}
    return html+'</div>'+back(button('advent-g-restart','Neu anfangen','','is-quiet',s.found.length?'':' disabled'));
  }
  function key(t,s,n){
    if(!t.keys[n]||s.found.length>=t.wanted){return;}ctx.say('');ctx.playNow(url(t.keys[n].sound)+'.mp3');s.found.push(n);ctx.redraw();ctx.touch();
    if(s.found.length===t.wanted){var out=[],i;for(i=0;i<s.found.length;i++){out.push(t.keys[s.found[i]].label);}submit(out.join(','),1000);}
  }

  function view(t,s){
    var kind=t.input;if(kind==='spots'||kind==='lens'){setTimeout(env.prepare,0);}
    return kind==='pairs'?pairs(t,s):kind==='sudoku'?sudoku(t,s):kind==='circuit'?circuit(t,s):kind==='maze'?maze(t,s):kind==='stars'?stars(t,s):kind==='spots'?spots(t,s):kind==='lens'?lens(t,s):kind==='flash'?flash(t,s):kind==='code'?code(t,s):piano(t,s);
  }
  function wire_(){
    if(!root.document){return;}var list=document.querySelectorAll('[data-advent-spots]'),i;for(i=0;i<list.length;i++){if(!list[i].wired){list[i].wired=true;prepareSpots(list[i]);}}
    var node=document.querySelector('[data-advent-lens]');if(node&&!node.wired){node.wired=true;prepareLens(node);}
  }
  function action(name,id,t,s){
    var n=Number(id);
    if(name==='advent-g-pair'){pair(t,s,n);}
    else if(name==='advent-g-unpair'){if(s.found.length*2<t.items.length){s.found.splice(n,1);ctx.redraw();}}
    else if(name==='advent-g-number'){number(t,s,n);}
    else if(name==='advent-g-turn'){turn(t,s,n);}
    else if(name==='advent-g-move'){if(!s.running&&STEPS[id]&&s.moves.length<(t.maze.length*t.maze[0].length)){s.moves+=id;ctx.say('');ctx.redraw();}}
    else if(name==='advent-g-undo'){if(!s.running){s.moves=s.moves.slice(0,-1);ctx.say('');ctx.redraw();}}
    else if(name==='advent-g-go'){if(!s.running&&s.moves&&!ctx.locked()){walk(t,s);}}
    else if(name==='advent-g-star'){star(t,s,n);}
    else if(name==='advent-g-restart'){env.stop();s.found=[];ctx.say('');ctx.redraw();}
    else if(name==='advent-g-look'){look(t,s);}
    else if(name==='advent-g-sign'){if(t.items[n]&&s.found.indexOf(n)<0&&s.found.length<t.wanted){s.found.push(n);ctx.say('');ctx.redraw();}}
    else if(name==='advent-g-drop'){s.found.splice(n,1);ctx.redraw();}
    else if(name==='advent-g-try'){tryCode(t,s);}
    else if(name==='advent-g-key'){key(t,s,n);}
    else{return false;}
    return true;
  }
  return {handles:handles,init:init,view:view,action:action,prepare:wire_,feedback:feedback};
}
var api={create:create,kinds:KINDS};
if(typeof module!=='undefined'&&module.exports){module.exports=api;}else{root.WallpanelAdventBoards=api;}
}(this));
