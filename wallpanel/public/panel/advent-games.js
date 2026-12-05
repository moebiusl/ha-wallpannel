/* Adventskalender: Rätsel zum Antippen und kleine Spiele. Die Lösung prüft immer der Server. ES5 für alte iPads. */
(function(root){'use strict';
var KINDS=['pick','sort','words','abc','puzzle','memory','sequence','nonogram','wipe','lock','spell','choice','match'];
/* Freiwischen: Das Bild ist in Felder geteilt; sind genug davon frei, löst sich der Rest von selbst. */
var COLS=16,ROWS=9,ENOUGH=0.8,BRUSH=52,WIDE=640,HIGH=360;
var ABC=['ABCDEFGHI','JKLMNOPQR','STUVWXYZ'];
var Boards=root&&root.WallpanelAdventBoards||(typeof require==='function'?require('./advent-boards.js'):null);
function create(ctx){
  var esc=ctx.esc,button=ctx.button,task=null,s=null,timers=[];
  var boards=Boards.create({esc:esc,button:button,ctx:ctx,task:function(){return task;},state:function(){return s;},later:function(fn,ms){later(fn,ms);},stop:function(){stop();},listen:function(node,a,b,c){listen(node,a,b,c);},prepare:function(){prepare();}});
  function handles(t){return !!t&&(KINDS.indexOf(t.input)>=0||boards.handles(t));}
  function stop(){while(timers.length){clearTimeout(timers.pop());}}
  function later(fn,ms){timers.push(setTimeout(fn,ms));}
  /* Neuer Versuch: alles zurück auf Anfang. */
  function reset(t){
    stop();task=t;
    s={picked:[],slots:[],free:{},count:0,gone:false,text:'',order:t&&t.puzzle?t.puzzle.shuffle.slice():[],hold:-1,open:[],pairs:[],round:0,input:[],all:[],playing:false,started:false,cells:[],note:''};
    if(t&&t.input==='match'){for(var m=0;m<t.shadows.length;m++){s.slots.push(-1);}}
    if(t&&t.input==='lock'){for(var k=0;k<t.wanted;k++){s.slots.push(-1);}}
    if(t&&t.nonogram){for(var i=0;i<t.nonogram.rows.length*t.nonogram.rows.length;i++){s.cells.push(0);}}
    if(t&&boards.handles(t)){boards.init(t,s);}
    if(t&&t.input==='memory'){s.deck=shuffle(t.items);s.turn=t.duel&&Math.random()<0.5?1:0;s.score=[0,0];s.begun=false;s.again=false;}
  }
  function url(name){return '/api/advent/asset/'+encodeURIComponent(name);}
  function same(a,b){return (a.pair||a.image)===(b.pair||b.image);}
  /* Jedes Mal neu gemischt, und nach Möglichkeit liegt kein Paar direkt nebeneinander oder untereinander. */
  function shuffle(list){
    var order=[],i,j,k,tries;for(i=0;i<list.length;i++){order.push(i);}
    for(tries=0;tries<60;tries++){for(i=order.length-1;i>0;i--){j=Math.floor(Math.random()*(i+1));k=order[i];order[i]=order[j];order[j]=k;}
      var clean=true;for(i=0;i<order.length;i++){if(i%4<3&&i+1<order.length&&same(list[order[i]],list[order[i+1]])||i+4<order.length&&same(list[order[i]],list[order[i+4]])){clean=false;}}if(clean){break;}}
    return order;
  }
  function icon(name){return '<img src="'+url(name)+'" alt="'+esc(name)+'">';}
  function icons(list){var html='';for(var i=0;i<list.length;i++){html+=icon(list[i]);}return html;}
  /* Symbolreihen, die zur Frage gehören. */
  function grid(rows,captions){
    if(!rows||!rows.length){return '';}var labelled=!!(captions&&captions.length),html='<div class="advent-symbols'+(labelled?' is-labelled':'')+'">',i,j;
    for(i=0;i<rows.length;i++){html+='<div>';if(labelled){for(j=0;j<rows[i].length;j++){html+='<span>'+icon(rows[i][j])+'<b>'+esc(captions[i]&&captions[i][j]||'?')+'</b></span>';}}else{html+=icons(rows[i]);}html+='</div>';}
    return html+'</div>';
  }
  /* Kästchen füllen: Es gibt nur die Buchstaben, die gebraucht werden (oder eine kleine Auswahl). */
  function total(){var n=0,i;for(i=0;i<task.boxes.length;i++){n+=task.boxes[i];}return n;}
  function spell(){
    var html='<div class="advent-boxes'+(task.groups&&task.groups.length?' is-multi':'')+'" aria-live="polite">',at=0,i,j;
    for(i=0;i<task.boxes.length;i++){html+='<span class="advent-word-boxes">';for(j=0;j<task.boxes[i];j++){var pick=s.picked[at];html+=pick===undefined?'<span class="advent-box"></span>':button('advent-g-unspell',esc(pool()[pick]),at,'advent-box is-full');at++;}html+='</span>';}
    html+='</div>';var list=pool(),from=0,sizes=task.groups&&task.groups.length?task.groups:[list],g;
    for(g=0;g<sizes.length;g++){html+='<div class="advent-letters'+(sizes.length>1?' is-group':'')+'">';for(i=from;i<from+sizes[g].length;i++){var used=s.picked.indexOf(i)>=0;html+=button('advent-g-spell',esc(list[i]),i,'advent-letter'+(used?' is-used':''),used?' disabled':'');}from+=sizes[g].length;html+='</div>';}
    return html+foot(null,'');
  }
  function pool(){if(!task.groups||!task.groups.length){return task.letters;}var all=[],i;for(i=0;i<task.groups.length;i++){all=all.concat(task.groups[i]);}return all;}
  /* Bei getrennten Wörtern darf ein Buchstabe nur in sein eigenes Wort. */
  function slotFor(index){
    var at=s.picked.length;if(!task.groups||!task.groups.length){return true;}var from=0,start=0,g;
    for(g=0;g<task.groups.length;g++){if(at>=start&&at<start+task.boxes[g]){return index>=from&&index<from+task.groups[g].length;}start+=task.boxes[g];from+=task.groups[g].length;}return false;
  }
  function spellTap(index){
    var list=pool();if(!list[index]||s.picked.indexOf(index)>=0||s.picked.length>=total()){return;}
    if(!slotFor(index)){ctx.say('Nimm die Buchstaben aus der passenden Reihe.');ctx.redraw();return;}ctx.say('');s.picked.push(index);ctx.redraw();
    if(s.picked.length===total()){var mine=task;later(function(){if(task!==mine||s.picked.length!==total()){return;}var word='',i;for(i=0;i<s.picked.length;i++){word+=list[s.picked[i]];}ctx.send(word);},500);}
  }
  /* Auswahl: ein Tipp ist die Antwort. */
  function quiz(){var html='<div class="advent-quiz">',i;for(i=0;i<task.items.length;i++){html+=button('advent-g-word',esc(task.items[i].label),i,'advent-answer'+(s.picked[0]===i?' is-picked':''));}return html+'</div>'+foot(null,'');}
  function face(item){return (item.icons&&item.icons.length?'<span class="advent-row">'+icons(item.icons)+'</span>':item.image?'<img src="'+url(item.image)+'" alt="">':'')+(item.label?'<b>'+esc(item.label)+'</b>':'');}
  function foot(ready,info){return (info?'<p class="advent-note">'+info+'</p>':'')+'<div class="advent-actions">'+(ready===null?'':button('advent-g-check','Prüfen','','is-primary advent-big-button',ready?'':' disabled'))+button('advent-done','Zurück','','is-quiet')+'</div>';}

  /* Fehlersuche im Satz: Er steht da wie geschrieben; ein Tipp auf ein Wort ist schon die Antwort. */
  function plain(t){if(t.input!=='words'){return false;}for(var i=0;i<t.items.length;i++){if(t.items[i].image||t.items[i].icons&&t.items[i].icons.length){return false;}}return true;}
  function sentence(){
    var list=task.items,html='<div class="advent-sentence"><div class="advent-line"><span>',i;
    for(i=0;i<list.length;i++){html+=button('advent-g-word',esc(list[i].label),i,'advent-word'+(s.picked[0]===i?' is-picked':''))+(list[i]['break']&&i<list.length-1?'</span></div><div class="advent-line"><span>':' ');}
    setTimeout(prepare,0);return html+'</span></div></div>'+foot(null,'');
  }
  /* ── Nikolausstiefel: Sachen hineinziehen (antippen geht auch) ── */
  var BOOT='<svg class="advent-boot-art" viewBox="0 0 260 300" aria-hidden="true"><path d="M58 52h118v128c30 8 66 24 70 58 3 28-14 44-44 44H78c-16 0-24-10-22-28z" fill="#b5393b"/><path d="M56 268h188c-6 10-18 16-42 16H78c-12 0-19-5-22-16z" fill="#5d2326"/><path d="M74 90v130" stroke="#d65a56" stroke-width="9" stroke-linecap="round" fill="none"/><rect x="42" y="30" width="150" height="46" rx="23" fill="#fbf4e4"/><circle cx="196" cy="222" r="7" fill="#efce8b"/></svg>';
  function boot(){
    var list=task.items,html='<div class="advent-stash"><div class="advent-stash-items">',i;
    for(i=0;i<list.length;i++){html+=s.picked.indexOf(i)>=0?'<span class="advent-item advent-stash-gone" aria-hidden="true"></span>':button('advent-g-tap',face(list[i]),i,'advent-item',' data-advent-card="'+i+'" aria-label="'+esc(list[i].label)+' in den Stiefel"');}
    html+='</div><div class="advent-boot" data-advent-slot="0">'+BOOT+'<div class="advent-boot-load">';
    for(i=0;i<s.picked.length;i++){var item=list[s.picked[i]];html+=button('advent-g-tap',face(item),s.picked[i],'advent-boot-thing',' aria-label="'+esc(item.label)+' herausnehmen"');}
    return html+'</div></div></div>'+foot(s.picked.length===task.wanted,'In den Stiefel ziehen oder antippen · '+s.picked.length+' von '+task.wanted);
  }
  function choices(){
    if(plain(task)){return sentence();}
    if(task.input==='pick'&&task.into==='boot'){setTimeout(prepare,0);return boot();}
    var list=task.items,sort=task.input==='sort',words=task.input==='words',need=sort?list.length:words?1:task.wanted,html='',i,pictured=false;
    if(sort){html+='<div class="advent-order">';for(i=0;i<list.length;i++){var at=s.picked[i];html+=at===undefined?'<span class="advent-slot">'+(i+1)+'</span>':button('advent-g-tap',face(list[at]),at,'advent-item is-picked',' aria-label="'+esc(list[at].label)+' zurücknehmen"');}html+='</div>';}
    for(i=0;i<list.length;i++){if(list[i].image||list[i].icons&&list[i].icons.length){pictured=true;}}
    var pieces=words&&pictured&&!!(task.images&&task.images.length);
    html+='<div class="advent-items'+(pieces?' is-pieces':'')+(words&&!pictured?' is-words':'')+(words&&list[0].icons&&list[0].icons.length?' is-rows':'')+(words&&list[0].image&&!list[0].label?' is-scenes':'')+'">';
    for(i=0;i<list.length;i++){var on=s.picked.indexOf(i)>=0;
      html+=button('advent-g-tap',face(list[i]),i,'advent-item'+(on?(sort?' is-used':' is-picked'):''),(sort&&on?' disabled':' aria-pressed="'+on+'"')+' aria-label="'+esc(list[i].label||'Auswahl '+(i+1))+'"')+(list[i]['break']?'<br>':'');}
    return html+'</div>'+foot(s.picked.length===need,sort?'Der Reihe nach antippen, von links nach rechts':words?'':s.picked.length+' von '+need+' ausgewählt');
  }
  /* Eigene Tastatur: ohne die des iPads, die das Bild verschieben würde. */
  function keyboard(){
    var html='<div class="advent-entry is-word" aria-live="polite">'+(s.text?esc(s.text):'&nbsp;')+'</div><div class="advent-abc">',i,j;
    for(i=0;i<ABC.length;i++){html+='<div>';for(j=0;j<ABC[i].length;j++){html+=button('advent-g-letter',ABC[i].charAt(j),ABC[i].charAt(j),'advent-letter');}if(i===ABC.length-1){html+=button('advent-g-back','⌫','','advent-letter',' aria-label="Löschen"');}html+='</div>';}
    return html+'</div>'+foot(s.text.length>0,'');
  }
  function right(){var n=0,i;for(i=0;i<s.order.length;i++){if(s.order[i]===i){n++;}}return n;}
  function puzzle(){
    var p=task.puzzle,html='<div class="advent-puzzle" style="width:'+(p.cols*150)+'px">',i;
    for(i=0;i<s.order.length;i++){var tile=s.order[i],x=p.cols>1?(tile%p.cols)*100/(p.cols-1):0,y=p.rows>1?Math.floor(tile/p.cols)*100/(p.rows-1):0;
      html+=button('advent-g-tile',tile===i?'<i>✓</i>':'&nbsp;',i,'advent-tile'+(tile===i?' is-right':'')+(s.hold===i?' is-held':''),' style="background-image:url('+url(p.image)+');background-size:'+(p.cols*100)+'% '+(p.rows*100)+'%;background-position:'+x.toFixed(3)+'% '+y.toFixed(3)+'%" aria-label="Teil '+(i+1)+(tile===i?', liegt richtig':'')+'"');}
    return html+'</div>'+foot(null,'Zwei Teile nacheinander antippen, dann tauschen sie. '+right()+' von '+s.order.length+' liegen richtig.');
  }
  /* Duell: Wer dran ist, sieht man groß oben und an der Farbe. */
  function board(){
    var html='<div class="advent-score">',i;
    for(i=0;i<2;i++){html+='<span class="'+(s.turn===i?'is-on':'')+'"><b>'+esc(task.duel[i])+'</b><em>'+s.score[i]+'</em></span>';}
    return html+'</div><p class="advent-turn" role="status">'+esc(task.duel[s.turn])+(s.again?' hat ein Paar und darf nochmal!':' ist dran')+'</p>';
  }
  function memory(){
    if(task.duel&&!s.begun){return '<div class="advent-duel turn-'+s.turn+' is-start"><p class="advent-starter">'+esc(task.duel[s.turn])+' startet!</p><p>Wer ein Paar findet, ist noch einmal dran.</p><div class="advent-actions">'+button('advent-g-begin','Los geht’s','','is-primary advent-big-button')+button('advent-done','Zurück','','is-quiet')+'</div></div>';}
    var list=task.items,html=(task.duel?'<div class="advent-duel turn-'+s.turn+'">'+board():'')+'<div class="advent-memory'+(list.length>8?' is-big':'')+'">',i;
    for(i=0;i<s.deck.length;i++){var n=s.deck[i],done=s.pairs.join(',').split(/[+,]/).indexOf(list[n].id)>=0,up=done||s.open.indexOf(n)>=0;
      html+=button('advent-g-card',up?face(list[n]):'<em>?</em>',n,'advent-item advent-card-back'+(up?' is-up':'')+(done?' is-found':''),' aria-label="'+(up?esc(list[n].label):'Verdeckte Karte '+(i+1))+'"')+(i%4===3?'<br>':'');}
    return html+'</div>'+foot(null,task.duel?'':s.pairs.length+' von '+(list.length/2)+' Paaren gefunden')+(task.duel?'</div>':'');
  }
  function sequence(){
    var list=task.items,total=task.rounds.length,html='<div class="advent-sequence">',i;
    for(i=0;i<list.length;i++){html+=button('advent-g-pad',face(list[i]),i,'advent-item advent-pad pad-'+i,' data-pad="'+esc(list[i].id)+'"'+(s.playing||!s.started?' disabled':''));}
    var info=!s.started?'Tippe auf „Vorspielen“ und merke dir die Reihenfolge.':s.playing?'Schau genau hin …':s.note||'Jetzt du: '+s.input.length+' von '+task.rounds[s.round].length;
    return html+'</div><p class="advent-note" id="adventSeqNote">Runde '+(s.round+1)+' von '+total+' · '+info+'</p><div class="advent-actions">'+button('advent-g-play',s.started?'Noch einmal vorspielen':'▶ Vorspielen','','is-primary advent-big-button',s.playing?' disabled':'')+button('advent-done','Zurück','','is-quiet')+'</div>';
  }
  /* Pixelbild: Die Zahl links sagt, wie viele Kästchen der Zeile gefüllt werden, immer in der Mitte. */
  function width(){return task.nonogram.rows.length;}
  function rowDone(r){var n=width(),want=task.nonogram.rows[r][0],from=(n-want)/2,c;for(c=0;c<n;c++){if(!!s.cells[r*n+c]!==(c>=from&&c<from+want)){return false;}}return true;}
  function nonogram(){
    var n=width(),html='<table class="advent-nono">',r,c,ok=0;
    for(r=0;r<n;r++){var done=rowDone(r);if(done){ok++;}html+='<tr><th scope="row"'+(done?' class="is-ok"':'')+'>'+task.nonogram.rows[r][0]+(done?' ✓':'')+'</th>';
      for(c=0;c<n;c++){var at=r*n+c;html+='<td>'+button('advent-g-cell','&nbsp;',at,'advent-cell'+(s.cells[at]?' is-on':''),' aria-pressed="'+!!s.cells[at]+'" aria-label="Zeile '+(r+1)+', Kästchen '+(c+1)+'"')+'</td>';}html+='</tr>';}
    return html+'</table>'+foot(null,ok+' von '+n+' Zeilen stimmen');
  }
  function cell(index){var n=width(),r;ctx.say('');s.cells[index]=s.cells[index]?0:1;ctx.redraw();for(r=0;r<n;r++){if(!rowDone(r)){return;}}ctx.send(s.cells.join(''));}
  /* ── Schnee wegwischen ── */
  function percent(){return Math.min(100,Math.round(s.count/(COLS*ROWS)/ENOUGH*100));}
  function wipe(){
    return '<div class="advent-wipe"><img src="'+url(task.items[0].image)+'" alt=""><canvas data-advent-wipe="1" width="'+WIDE+'" height="'+HIGH+'" aria-label="Schnee wegwischen"'+(s.gone?' class="is-gone"':'')+'></canvas></div>'
      +'<div class="advent-meter"><span id="adventMeter" style="width:'+percent()+'%"></span></div>'
      +'<div class="advent-actions">'+button('advent-g-clear','Schnee wegpusten','','is-quiet')+button('advent-done','Zurück','','is-quiet')+'</div>';
  }
  function hole(g,x,y,r){g.globalCompositeOperation='destination-out';var soft=g.createRadialGradient(x,y,r*0.35,x,y,r);soft.addColorStop(0,'rgba(0,0,0,1)');soft.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=soft;g.beginPath();g.arc(x,y,r,0,Math.PI*2,false);g.fill();g.globalCompositeOperation='source-over';}
  function snow(g){
    var back=g.createLinearGradient(0,0,0,HIGH),i;back.addColorStop(0,'#cfdde0');back.addColorStop(1,'#f4f8f6');g.fillStyle=back;g.fillRect(0,0,WIDE,HIGH);
    for(i=0;i<260;i++){g.fillStyle=i%3?'rgba(255,255,255,.9)':'rgba(150,178,186,.45)';g.beginPath();g.arc((i*97)%WIDE,(i*53+i*i*7)%HIGH,2+(i%7),0,Math.PI*2,false);g.fill();}
    g.fillStyle='#35584c';g.font='bold 30px -apple-system, Helvetica';g.textAlign='center';g.fillText('Wischt den Schnee weg ❄',WIDE/2,HIGH/2+10);
  }
  function clearAll(){if(s.gone){return;}s.gone=true;var node=document.querySelector('canvas[data-advent-wipe]');if(node){node.className='is-gone';}var mine=task;ctx.hold(1500);later(function(){if(task===mine){ctx.send('frei');}},1500);}
  function rub(g,x,y){
    if(s.gone){return;}hole(g,x,y,BRUSH);var i,j;
    for(i=0;i<COLS;i++){for(j=0;j<ROWS;j++){var dx=(i+0.5)*WIDE/COLS-x,dy=(j+0.5)*HIGH/ROWS-y,key=i+'_'+j;if(!s.free[key]&&dx*dx+dy*dy<BRUSH*BRUSH*0.8){s.free[key]=[i,j];s.count++;}}}
    var bar=document.getElementById('adventMeter');if(bar){bar.style.width=percent()+'%';}
    if(s.count>=COLS*ROWS*ENOUGH){clearAll();}
  }
  function listen(node,begin,move,end){
    function point(e){var p=e.touches&&e.touches[0]||e.changedTouches&&e.changedTouches[0]||e;return {x:p.clientX,y:p.clientY};}
    var down=false;
    function start(e){down=true;begin(point(e));if(e.type==='mousedown'&&e.preventDefault){e.preventDefault();}}
    function drag(e){if(!down){return;}if(move(point(e))&&e.cancelable){e.preventDefault();}}
    function stopped(e){if(!down){return;}down=false;if(end(point(e))&&e.cancelable){e.preventDefault();}}
    node.addEventListener('touchstart',start,false);node.addEventListener('touchmove',drag,false);node.addEventListener('touchend',stopped,false);node.addEventListener('touchcancel',stopped,false);
    node.addEventListener('mousedown',start,false);node.addEventListener('mousemove',drag,false);node.addEventListener('mouseup',stopped,false);node.addEventListener('mouseleave',stopped,false);
  }
  function prepareWipe(node){
    var g=node.getContext('2d'),key,last=null;snow(g);for(key in s.free){if(s.free.hasOwnProperty(key)){hole(g,(s.free[key][0]+0.5)*WIDE/COLS,(s.free[key][1]+0.5)*HIGH/ROWS,34);}}
    function local(p){var r=node.getBoundingClientRect();return {x:(p.x-r.left)*WIDE/r.width,y:(p.y-r.top)*HIGH/r.height};}
    function stroke(p){var to=local(p),from=last||to,steps=Math.max(1,Math.ceil(Math.max(Math.abs(to.x-from.x),Math.abs(to.y-from.y))/18)),i;for(i=1;i<=steps;i++){rub(g,from.x+(to.x-from.x)*i/steps,from.y+(to.y-from.y)*i/steps);}last=to;ctx.touch();}
    listen(node,function(p){last=null;stroke(p);},function(p){stroke(p);return true;},function(){last=null;return true;});
  }

  /* ── Fundkarten ins Schloss schieben (antippen geht auch) ── */
  function find(item){return (item.note?'<small>'+esc(item.note)+'</small>':'')+(item.image?'<img src="'+url(item.image)+'" alt="">':'')+'<b>'+esc(item.label)+'</b>';}
  /* Was in einem Schritt davor schon eingesetzt wurde, bleibt grau liegen. */
  function spent(i){return (task.spent||[]).indexOf(task.items[i].id)>=0;}
  function lock(){
    var html='<div class="advent-lock'+(task.below?' is-below':'')+'">'+(task.images[0]?'<img src="'+url(task.images[0])+'" alt="">':'')+'<div class="advent-lock-slots">',i;
    for(i=0;i<s.slots.length;i++){var at=s.slots[i];html+=at<0?'<span class="advent-hole" data-advent-slot="'+i+'">?</span>':'<span class="advent-hole is-full" data-advent-slot="'+i+'">'+button('advent-g-out',find(task.items[at]),i,'advent-fund',' aria-label="'+esc(task.items[at].label)+' herausnehmen"')+'</span>';}
    html+='</div></div><div class="advent-hand">';
    for(i=0;i<task.items.length;i++){var used=s.slots.indexOf(i)>=0||spent(i);html+=button('advent-g-put',find(task.items[i]),i,'advent-fund'+(used?' is-used':''),(used?' disabled':' data-advent-card="'+i+'"')+' aria-label="'+esc(task.items[i].label)+'"');}
    return html+'</div><div class="advent-actions">'+button('advent-done','Zurück','','is-quiet')+'</div>';
  }
  /* Karten auf ihre Schatten legen: Es passt nur die richtige Form, geraten wird nicht. */
  function shadowRows(){
    var html='<div class="advent-shadows">',i;
    for(i=0;i<task.shadows.length;i++){var need=task.shadows[i],at=s.slots[i];
      if(at>=0){html+='<span class="advent-shadow is-full"><span class="advent-fund">'+find(task.items[at])+'</span></span>';}
      else{html+='<span class="advent-shadow'+(need.want?'':' is-gap')+'"'+(need.want?' data-advent-slot="'+i+'"':'')+'><img src="'+url(need.image)+'" alt="">'+(need.want?'':'<b>?</b>')+'</span>';}
      if(i%4===3){html+='<br>';}}
    html+='</div><div class="advent-hand">';
    for(i=0;i<task.items.length;i++){var used=s.slots.indexOf(i)>=0;html+=button('advent-g-put',find(task.items[i]),i,'advent-fund'+(used?' is-used':''),(used?' disabled':' data-advent-card="'+i+'"')+' aria-label="'+esc(task.items[i].label)+'"');}
    return html+'</div><div class="advent-actions">'+button('advent-done','Zurück','','is-quiet')+'</div>';
  }
  function lay(index,slot){
    var item=task.items[index],i;if(!item||s.slots.indexOf(index)>=0){return;}
    if(slot===undefined){for(i=0;i<task.shadows.length;i++){if(task.shadows[i].want===item.id){slot=i;}}}
    if(slot===undefined||task.shadows[slot].want!==item.id){ctx.say('Das passt nicht – schaut auf die Form.');ctx.redraw();return;}
    ctx.say('');s.slots[slot]=index;ctx.redraw();
    var word=[];for(i=0;i<task.shadows.length;i++){if(task.shadows[i].want){if(s.slots[i]<0){return;}word.push(task.shadows[i].want);}}
    var mine=task;ctx.hold(1100);later(function(){if(task===mine){ctx.send(word.join(','));}},1100);
  }
  function put(index,slot){
    if(task.input==='match'){lay(index,slot);return;}
    if(task.into){if(task.items[index]&&s.picked.indexOf(index)<0){tap(index);ctx.say('');ctx.redraw();}return;}
    if(!task.items[index]||s.slots.indexOf(index)>=0||spent(index)){return;}
    if(slot===undefined){slot=s.slots.indexOf(-1);}if(slot<0||slot>=s.slots.length){return;}
    ctx.say('');s.slots[slot]=index;ctx.redraw();
    if(s.slots.indexOf(-1)<0){var mine=task;ctx.hold(650);later(function(){if(task!==mine||s.slots.indexOf(-1)>=0){return;}var ids=[],i;for(i=0;i<s.slots.length;i++){ids.push(task.items[s.slots[i]].id);}ctx.send(ids.join(','));},650);}
  }
  function prepareCard(node){
    var from=null,moved=false;
    function over(p){var holes=document.querySelectorAll('[data-advent-slot]'),i;for(i=0;i<holes.length;i++){var r=holes[i].getBoundingClientRect();if(p.x>r.left-30&&p.x<r.right+30&&p.y>r.top-30&&p.y<r.bottom+30){return holes[i];}}return null;}
    function mark(target){var holes=document.querySelectorAll('[data-advent-slot]'),i;for(i=0;i<holes.length;i++){holes[i].className=holes[i].className.replace(/ is-over/g,'')+(holes[i]===target?' is-over':'');}}
    function shift(x,y){var t=x||y?'translate3d('+x+'px,'+y+'px,0) scale(1.08)':'';node.style.webkitTransform=t;node.style.transform=t;node.style.zIndex=t?'60':'';}
    listen(node,function(p){from=p;moved=false;},function(p){var x=p.x-from.x,y=p.y-from.y;if(!moved&&Math.abs(x)<9&&Math.abs(y)<9){return false;}moved=true;shift(x,y);mark(over(p));ctx.touch();return true;},
      function(p){if(!moved){return false;}var target=over(p);shift(0,0);mark(null);if(target){put(Number(node.getAttribute('data-advent-card')),Number(target.getAttribute('data-advent-slot')));}return true;});
  }
  /* Jede Satzzeile bleibt eine Zeile, auch auf schmalen oder alten iPads: notfalls wird die Schrift kleiner. */
  function fit(){
    var box=document.querySelector('.advent-sentence');if(!box){return;}var lines=box.querySelectorAll('.advent-line'),size=30,i,wide;
    do{box.style.fontSize=size+'px';wide=false;for(i=0;i<lines.length;i++){if(lines[i].firstChild.offsetWidth>box.clientWidth){wide=true;}}size--;}while(wide&&size>=13);
  }
  /* Nach jedem Zeichnen der Seite: Wischfläche und ziehbare Karten anschließen. */
  function prepare(){
    if(!root.document||!task){return;}var node=document.querySelector('canvas[data-advent-wipe]'),i;
    if(node&&!node.wired&&node.getContext){node.wired=true;prepareWipe(node);}
    fit();
    var cards=document.querySelectorAll('[data-advent-card]');for(i=0;i<cards.length;i++){if(!cards[i].wired){cards[i].wired=true;prepareCard(cards[i]);}}
    boards.prepare();
  }
  function view(t){
    if(t!==task){reset(t);}
    if(boards.handles(t)){return boards.view(t,s);}
    var kind=t.input;if(kind==='wipe'||kind==='lock'||kind==='match'){setTimeout(prepare,0);return kind==='wipe'?wipe():kind==='lock'?lock():shadowRows();}
    return kind==='spell'?spell():kind==='choice'?quiz():kind==='abc'?keyboard():kind==='puzzle'?puzzle():kind==='memory'?memory():kind==='sequence'?sequence():kind==='nonogram'?nonogram():choices();
  }

  /* Vorspielen: Nur die Farbe der Felder ändert sich, die Seite wird nicht neu gezeichnet. */
  function light(id,on){var node=document.querySelector('[data-pad="'+id+'"]');if(node){node.className=node.className.replace(/ is-lit/g,'')+(on?' is-lit':'');}}
  function play(){
    stop();var round=task.rounds[s.round],i=0;s.started=true;s.playing=true;s.input=[];s.note='';ctx.redraw();
    function step(){
      if(i>=round.length){s.playing=false;ctx.redraw();return;}
      var id=round[i];light(id,true);ctx.touch();later(function(){light(id,false);i++;later(step,220);},620);
    }
    later(step,500);
  }
  function pad(index){
    if(s.playing||!s.started){return;}var id=task.items[index].id,round=task.rounds[s.round],at=s.input.length;
    if(round[at]!==id){s.input=[];s.started=false;s.note='';ctx.say('Nicht ganz. Spiel die Runde noch einmal vor.');ctx.redraw();return;}
    ctx.say('');s.input.push(id);
    if(s.input.length<round.length){ctx.redraw();light(id,true);later(function(){light(id,false);},220);return;}
    s.all=s.all.concat(s.input);
    if(s.round+1<task.rounds.length){s.round++;s.input=[];s.started=false;ctx.redraw();later(play,700);return;}
    var answer=s.all.join(',');s.all=[];s.round=0;s.started=false;ctx.send(answer);
  }
  function card(index){
    var list=task.items,found=s.pairs.join(',').split(/[+,]/);
    if(s.open.length===2||s.open.indexOf(index)>=0||found.indexOf(list[index].id)>=0){return;}
    s.open.push(index);if(list[index].sound){ctx.playNow(url(list[index].sound)+'.mp3');}if(s.open.length<2){return;}
    var a=list[s.open[0]],b=list[s.open[1]];
    if(same(a,b)){s.pairs.push(a.id+'+'+b.id);s.open=[];if(task.duel){s.score[s.turn]++;s.again=true;}if(s.pairs.length*2===list.length){ctx.send(s.pairs.join(','));}return;}
    later(function(){s.open=[];if(task.duel){s.turn=1-s.turn;s.again=false;}ctx.redraw();},list[index].sound?2000:1200);
  }
  function tap(index){
    var at=s.picked.indexOf(index);
    if(at>=0){s.picked.splice(at,1);return;}
    if(task.input==='words'){s.picked=[index];return;}
    if(task.input==='sort'||s.picked.length<task.wanted){s.picked.push(index);}
  }
  function check(){
    if(task.input==='abc'){if(s.text){ctx.send(s.text);}return;}
    if(task.input==='nonogram'){ctx.send(s.cells.join(''));return;}
    var need=task.input==='sort'?task.items.length:task.input==='words'?1:task.wanted,ids=[],i;if(s.picked.length!==need){return;}
    for(i=0;i<s.picked.length;i++){ids.push(task.items[s.picked[i]].id);}ctx.send(ids.join(','));
  }
  function action(name,id){
    if(name==='advent-g-begin'){s.begun=true;ctx.redraw();return;}
    if(!task||!s){return;}var n=Number(id);
    if(boards.handles(task)&&boards.action(name,id,task,s)){return;}
    if(name==='advent-g-tap'){if(task.items[n]){ctx.say('');tap(n);}}
    else if(name==='advent-g-put'){put(n);return;}
    else if(name==='advent-g-out'){if(s.slots.indexOf(-1)>=0){s.slots[n]=-1;}}
    else if(name==='advent-g-clear'){clearAll();return;}
    else if(name==='advent-g-word'){if(!ctx.locked()&&task.items[n]){ctx.say('');s.picked=[n];ctx.redraw();ctx.send(task.items[n].id);}return;}
    else if(name==='advent-g-spell'){spellTap(n);return;}
    else if(name==='advent-g-unspell'){if(s.picked.length<total()){s.picked.splice(n,1);}}
    else if(name==='advent-g-letter'){if(s.text.length<14){ctx.say('');s.text+=id;}}
    else if(name==='advent-g-back'){s.text=s.text.slice(0,-1);}
    else if(name==='advent-g-check'){if(!ctx.locked()){check();}return;}
    else if(name==='advent-g-tile'){
      if(s.hold<0){s.hold=n;}else{var other=s.order[s.hold];s.order[s.hold]=s.order[n];s.order[n]=other;s.hold=-1;if(right()===s.order.length){ctx.send(s.order.join(','));}}
    }
    else if(name==='advent-g-card'){if(task.items[n]){card(n);}}
    else if(name==='advent-g-play'){if(!s.playing){ctx.say('');play();}return;}
    else if(name==='advent-g-pad'){if(task.items[n]){pad(n);}return;}
    else if(name==='advent-g-cell'){cell(n);return;}
    ctx.redraw();
  }
  return {handles:handles,view:view,grid:grid,reset:reset,stop:stop,action:action,feedback:boards.feedback};
}
var api={create:create};
if(typeof module!=='undefined'&&module.exports){module.exports=api;}else{root.WallpanelAdventGames=api;}
}(this));
