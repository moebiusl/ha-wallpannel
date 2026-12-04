/* Familien-Adventskalender: Karte auf der Startseite, Kalenderseite, Popup, Teamknopf und Verwaltung.
   Aufgaben, Prüfung und Freischaltung liegen auf dem Server; hier steht nichts davon. ES5 für alte iPads. */
(function(root){'use strict';
/* Die Türchen hängen auf allen iPads gleich durcheinander: Man muss das richtige erst suchen. */
var ORDER=[7,19,3,22,11,1,15,24,5,13,9,18,2,20,16,4,23,8,12,21,6,17,10,14];
var IDLE_MS=120000,BEAT_MS=400,SEEN='haWallpanel.advent.seen',RESULTS='haWallpanel.advent.results',FRESH_MS=30*60000;
var DAYS=['Sonntag','Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag'];
function pad(n){return (n<10?'0':'')+n;}
function clock(ms){var d=new Date(ms);return pad(d.getHours())+':'+pad(d.getMinutes());}
function dayName(ms){var d=new Date(ms);return DAYS[d.getDay()]+', '+pad(d.getDate())+'.'+pad(d.getMonth()+1)+'.';}
/* Unter einem Tag läuft die Uhr, sonst steht der Termin da. */
function countdown(until,now){
  var s=Math.max(0,Math.ceil((until-now)/1000));if(s>=86400){return clock(until)==='00:00'?'ab '+dayName(until):dayName(until)+' um '+clock(until)+' Uhr';}
  var h=Math.floor(s/3600);return 'in '+(h?h+':'+pad(Math.floor(s%3600/60)):Math.floor(s/60))+':'+pad(s%60)+(h?' Std.':' Min.');
}
/* Große Uhr für die Karte vor dem allerersten Türchen. */
function digits(until,now){var s=Math.max(0,Math.ceil((until-now)/1000));return s>=86400?dayName(until):pad(Math.floor(s/3600))+':'+pad(Math.floor(s%3600/60))+':'+pad(s%60);}
/* Jede Ziffer bekommt gleich viel Platz, sonst wackelt die Uhr beim Zählen. */
function steady(text){return String(text).replace(/[0-9]/g,'<i class="advent-n">$&</i>');}
/* Wo die Weihnachtskarte steht: auf der als „Adventskalender“ gewählten Kachel, sonst statt Energie oder der letzten. */
function slot(tiles){
  var chosen=tiles.indexOf('advent');if(chosen>=0){return chosen;}
  var energy=tiles.indexOf('energy');return energy>=0?energy:tiles.length-1;
}
function create(ctx){
  var ui=ctx.ui,esc=ui.esc,data=null,offset=0,loading=false,pollAt=0,signature='';
  var task=null,message='',draft='',picked=[],entry=false,busy=false,door=0,opening=0,shaking=0,lockUntil=0,touched=0,allHints=false,heard={};
  var holding=false,beat=null,holdShown=0,popupTimer=null;
  var admin={token:'',data:null,error:'',target:'',sure:''};
  function now(){return Date.now()+offset;}
  function enabled(){return !!(data&&data.enabled);}
  /* Karte, App-Kachel und Klingeln gibt es nur auf iPads, für die der Kalender eingeschaltet ist. */
  function mine(){return enabled()&&!!data.card;}
  function card(){return 'url(/api/advent/asset/card)';}
  function post(path,body,callback){ctx.request('POST','/api/advent/'+path,body,callback);}
  function redraw(){if(kind==='solve'){paintSolve();}else if(ui.state.view==='advent'){ctx.redraw();}}
  function latest(){return data&&data.days.length?data.days[data.days.length-1]:null;}
  function dayByNumber(n){for(var i=0;data&&i<data.days.length;i++){if(data.days[i].day===n){return data.days[i];}}return null;}
  function nameOf(id){for(var i=0;data&&i<data.profiles.length;i++){if(data.profiles[i].id===id){return data.profiles[i];}}return {id:id,name:id};}
  function missing(day){var out=[];for(var i=0;i<data.profiles.length;i++){if(day.solved.indexOf(data.profiles[i].id)<0){out.push(data.profiles[i].name);}}return out;}
  function partnerWanted(){var h=data&&data.hold;return !!(h&&h.invite&&!h.done);}

  /* ── Startseite ── */
  function status(){
    var day=latest(),open=day?missing(day):[];
    if(partnerWanted()){return {title:'Ein zweiter Knopf!',detail:'Antippen und helfen'};}
    if(day&&open.length){return {title:'Türchen '+day.day+' ist offen',detail:open.length>2?'Noch '+open.length+' Rätsel offen':'Noch offen: '+esc(open.join(', '))};}
    if(day&&!day.done){return {title:'Gemeinsame Frage',detail:'Türchen '+day.day+' wartet auf euch'};}
    if(data.next){return {title:'Türchen '+data.next.day,detail:'öffnet <span data-advent-count="'+data.next.releaseAt+'">'+steady(countdown(data.next.releaseAt,now()))+'</span>'};}
    return {title:day?'Alles gelöst':'Bald geht es los',detail:day?'Schaut euch eure Hinweise an':''};
  }
  function tile(){
    /* Bevor es überhaupt losgeht, steht in der Karte nur die Uhr. */
    if(!partnerWanted()&&!latest()&&data.next){return '<button type="button" class="card overview-metric advent-card is-countdown" data-action="advent-locked" aria-label="Adventskalender: noch gesperrt, Countdown bis zum ersten Türchen" style="background-image:'+card()+'"><span class="advent-card-clock" data-advent-clock="'+data.next.releaseAt+'">'+steady(digits(data.next.releaseAt,now()))+'</span></button>';}
    var s=status();
    return '<button type="button" class="card overview-metric advent-card" data-view="advent" style="background-image:'+card()+'"><span class="advent-card-text"><span class="home-kicker">ADVENTSKALENDER</span><span class="tile-title">'+esc(s.title)+'</span><span class="metric-detail">'+s.detail+'</span></span></button>';
  }

  /* ── Kalenderseite ── */
  function frame(inner){return '<div class="advent-page"><button type="button" class="advent-home" data-view="home">‹ Home</button><div class="advent-inner">'+inner+'</div></div>';}
  function button(action,label,id,cls,extra){return '<button type="button" class="advent-button '+(cls||'')+'" data-action="'+action+'" data-id="'+esc(id===undefined?'':id)+'"'+(extra||'')+'>'+label+'</button>';}
  function keypad(){
    var keys=['1','2','3','4','5','6','7','8','9','back','0','ok'],html='<div class="advent-keys">';
    for(var i=0;i<keys.length;i++){var k=keys[i];html+=button('advent-key',k==='back'?'⌫':k==='ok'?'Prüfen':k,k,'advent-key'+(k==='ok'?' is-primary':''));}
    return html+'</div>';
  }
  function backButton(name,label){return '<button type="button" class="advent-top-back" data-action="'+name+'">'+label+'</button>';}
  function holdButton(own){
    return '<div class="advent-panel advent-hold-panel"><h2>'+(own?esc(task.title):'Ein zweiter Knopf')+'</h2><p>'+(own?esc(task.text):'Halte den Knopf gedrückt.')+'</p><p class="advent-hold-hint"><strong>Allein geht es nicht!</strong> '+(own?'Jemand muss gleichzeitig auf einem anderen iPad mitdrücken.':'Drückt gleichzeitig auf beiden iPads, drei Sekunden lang.')+'</p><button type="button" class="advent-hold" data-advent-hold="1">Halten</button><div class="advent-progress"><span></span></div><p class="advent-hold-note" role="status"></p>'+(own?button('advent-done','Zurück',''):'')+'</div>';
  }
  /* Mit „@“ beginnende Zeichen sind eigene Zeichnungen: alle gleich groß, auf jedem iPad. */
  function emojiRow(list){var html='';for(var i=0;i<list.length;i++){html+='<span>'+(list[i].charAt(0)==='@'?'<img src="/api/advent/asset/'+encodeURIComponent(list[i].slice(1))+'" alt="Zeichen '+(i+1)+'">':esc(list[i]))+'</span>';}return list.length?'<div class="advent-emoji">'+html+'</div>':'';}
  function media(){
    var html='',i;
    if(task.images.length){html+='<div class="advent-images">';for(i=0;i<task.images.length;i++){html+='<img src="/api/advent/asset/'+encodeURIComponent(task.images[i])+'" alt="Bild '+(i+1)+'">';}html+='</div>';}
    if(task.missingImages){html+='<p class="advent-note">Es fehlen noch Bilder.</p>';}
    if(task.audio.length){
      var all=true;for(i=0;i<task.audio.length;i++){if(!heard[task.audio[i].short]){all=false;}}
      html+='<div class="advent-audio">';for(i=0;i<task.audio.length;i++){var song=task.audio[i];html+='<div class="advent-song">'+button('advent-listen','▶ Lied '+(i+1),song.short,'is-primary'+(heard[song.short]?' is-heard':''))+(all&&song.long?button('advent-listen','▶ länger · 8 s',song.long):'')+'</div>';}html+='</div>';
    }
    if(task.missingAudio){html+='<p class="advent-note">Es fehlen noch Hörproben.</p>';}
    return html;
  }
  /* Wörter werden aus Buchstaben gelegt – ohne Tastatur, die das Bild verschieben würde. */
  function letterPad(letters){
    var html='<div class="advent-slots" aria-live="polite">',i;for(i=0;i<letters.length;i++){html+='<span>'+esc(draft.charAt(i))+'</span>';}
    html+='</div><div class="advent-letters">';for(i=0;i<letters.length;i++){var used=picked.indexOf(i)>=0;html+=button('advent-letter',esc(letters[i]),i,'advent-letter'+(used?' is-used':''),used?' disabled':'');}
    return html+'</div><div class="advent-letter-actions">'+button('advent-letter-back','⌫','','',picked.length?'':' disabled')+button('advent-letter-check','Prüfen','','is-primary',picked.length===letters.length?'':' disabled')+'</div>';
  }
  function resetWord(){draft='';picked=[];}
  function letters(){var day=kind==='solve'?dayByNumber(solveDay):null;if(!day&&task){return task.letters||[];}return day&&day.letters||[];}
  /* Die Eingabe klappt erst auf Wunsch auf: Zuerst soll in Ruhe gelesen und geraten werden. */
  function entryView(){
    var number=task.input==='number',fresh=entry==='new'?' is-new':'';
    if(!entry){return '<div class="advent-actions">'+button('advent-entry','✎ Antwort eingeben','','is-primary advent-big-button')+button('advent-done','Zurück','','is-quiet')+'</div>';}
    if(number){return '<div class="advent-sheet'+fresh+'"><div class="advent-entry" aria-live="polite">'+(draft?esc(draft):'&nbsp;')+'</div>'+keypad()+button('advent-entry-close','Zuklappen','','is-quiet')+'</div>';}
    return '<div class="advent-sheet is-text'+fresh+'">'+letterPad(task.letters||[])+button('advent-entry-close','Zuklappen','','is-quiet')+'</div>';
  }
  function taskView(){
    if(task.input==='hold'&&!task.solved){return holdButton(true);}
    var html='<div class="advent-panel advent-task'+(entry&&!task.solved?' has-entry':'')+'"><p class="advent-kicker">Türchen '+task.day+' · '+esc(nameOf(task.profile).name)+'</p><h2>'+esc(task.title)+'</h2>';
    if(task.solved){return html+'<p class="advent-right">Richtig!</p>'+(task.reveal?'<p class="advent-reveal">'+esc(task.reveal)+'</p>':'')+button('advent-done','Fertig','','is-primary advent-big-button')+'</div>';}
    html+=emojiRow(task.emoji)+'<p class="advent-question">'+esc(task.text).replace(/\n/g,'<br>')+'</p>'+media();
    var wait=Math.ceil((lockUntil-Date.now())/1000);
    return html+'<p class="advent-message" role="status">'+(wait>0?'Kurze Pause: noch <span data-advent-lock="1">'+wait+'</span> s':esc(message))+'</p></div>'+entryView();
  }
  /* Ausschlussrätsel: Gestrichene Zahlen bleiben sichtbar, durchgestrichen. */
  function numberRow(day){
    if(!day||!day.numbers){return '';}var html='<div class="advent-numbers">';
    for(var i=0;i<day.numbers.length;i++){html+=day.numbers[i].struck?'<s>'+day.numbers[i].value+'</s>':'<span>'+day.numbers[i].value+'</span>';}return html+'</div>';
  }
  /* Unter der Namensauswahl: nur was noch aussteht. Den Hinweis zeigt das Fenster. */
  function teamView(day){
    if(day.done){return '';}
    var html=numberRow(day);
    if(!day.complete){return '<div class="advent-panel advent-team">'+html+'<p class="advent-note">Erst wenn alle vier gelöst haben, erscheint das gemeinsame Ergebnis.</p></div>';}
    if(day.type==='association'){html+='<p class="advent-words">'+esc(day.words.join(' – '))+'</p>';}
    return '<div class="advent-panel advent-team">'+html+'<p class="advent-question">'+esc(day.question)+'</p>'+button('advent-solve-team','Jetzt lösen',day.day,'is-primary advent-big-button')+'</div>';
  }
  /* Alle Türchen vom 3. bis 24.: Was noch niemand freigeschaltet hat, bleibt ein Fragezeichen. */
  function hintsView(){
    var found={},count=0,i,html='';for(i=0;data.hints&&i<data.hints.length;i++){if(data.hints[i].hint){found[data.hints[i].day]=data.hints[i].hint;count++;}}
    for(i=3;i<=24;i++){var cls=(found[i]?'is-found'+(fresh===i?' is-new':''):'')+(i===24?' is-finale':'');html+='<li'+(cls?' class="'+cls.replace(/^ /,'')+'"':'')+'><small>'+i+'.12.'+(i===24?' · Das Finale':'')+'</small><strong'+(String(found[i]||'').length>3?' class="is-long"':'')+'>'+esc(found[i]||'?')+'</strong></li>';}
    return backButton('advent-back','‹ Alle Türchen')+'<div class="advent-head"><h2>Eure Hinweise</h2><p>'+count+' gesammelt</p></div><div class="advent-panel advent-hints"><ul>'+html+'</ul></div>';
  }
  /* Wann es weitergeht, als eigenes Schild unter der Überschrift. */
  function nextSign(){return data.next?'<p class="advent-next"><span>Türchen '+data.next.day+' öffnet</span><strong data-advent-count="'+data.next.releaseAt+'">'+steady(countdown(data.next.releaseAt,now()))+'</strong></p>':'';}
  function wall(){
    var waiting=null,k;for(k=0;k<data.days.length;k++){if(data.days[k].complete&&!data.days[k].done){waiting=data.days[k];}}
    var html='<div class="advent-head"><h2>Adventskalender</h2>'+nextSign()+'</div><div class="advent-wall">';
    for(var i=0;i<ORDER.length;i++){var n=ORDER[i],day=dayByNumber(n),done=!!(day&&day.done),cls='advent-window'+(done?' is-done':'')+(opening===n?' is-opening':'')+(shaking===n?' is-shaking':'')+(n<3?' is-star':'');
      html+=button('advent-window','<span>'+n+'</span><small>'+(done?'✓':n<3?'★':'&nbsp;')+'</small>',n,cls,' aria-label="Türchen '+n+(done?', geschafft':'')+'"');}
    return html+'</div><p class="advent-message" role="status">'+esc(message)+'</p><div class="advent-more">'+(waiting?button('advent-solve-team','Türchen '+waiting.day+': gemeinsames Rätsel lösen',waiting.day,'is-primary'):'')+button('advent-hints','Alle Hinweise','')+'</div>';
  }
  function dayView(day){
    var html=backButton('advent-doors','‹ Alle Türchen')+'<div class="advent-head"><p class="advent-kicker">Türchen '+day.day+'</p><h2>Wer bist du?</h2></div><div class="advent-people">';
    for(var i=0;i<data.profiles.length;i++){var p=data.profiles[i],done=day.solved.indexOf(p.id)>=0;html+=button('advent-profile','<span class="advent-face">'+esc(done?'✓':p.name.charAt(0))+'</span><strong>'+esc(p.name)+'</strong><small>'+(done?'gelöst':'Rätsel starten')+'</small>',p.id,'advent-person who-'+(i%4)+(done?' is-done':''));}
    return html+'</div>'+teamView(day);
  }
  function overview(){var day=door?dayByNumber(door):null;return day?dayView(day):wall();}
  function openWindow(n){
    if(opening){return;}message='';
    if(n<3){message='Bei uns geht es am 3. los.';redraw();return;}
    var day=dayByNumber(n);
    if(!day){message='Türchen '+n+' ist noch zu.';shaking=n;redraw();setTimeout(function(){shaking=0;},600);return;}
    if(day.done){door=n;redraw();return;}
    opening=n;if(data.sounds.door){ctx.playNow('/api/advent/asset/doorSound.mp3');}redraw();
    setTimeout(function(){if(opening===n){opening=0;door=n;redraw();}},1100);
  }
  function view(){
    if(!data){return frame('<div class="advent-panel"><p role="status">Der Kalender wird geladen …</p></div>');}
    if(!enabled()){return frame('<div class="advent-panel"><p>Der Adventskalender ist gerade nicht eingerichtet.</p></div>');}
    /* Ein iPad ohne Kalender hilft nur beim Teamknopf. */
    if(!data.card&&partnerWanted()){guest=true;return frame(holdButton(false));}
    /* Vor dem ersten Türchen ist der Kalender zu, auch über die App-Kachel. */
    if(!latest()&&data.next){return frame('<div class="advent-head"><h2>Noch gesperrt</h2></div><div class="advent-big"><span class="advent-card-clock" data-advent-clock="'+data.next.releaseAt+'">'+steady(digits(data.next.releaseAt,now()))+'</span></div>');}
    if(task){return frame(taskView());}
    if(allHints){return frame(hintsView());}
    return frame((partnerWanted()?holdButton(false):'')+overview());
  }

  /* ── Bedienung ── */
  function leave(){heard={};fresh=0;allHints=false;task=null;message='';resetWord();entry=false;lockUntil=0;}
  function openTask(who){
    var day=dayByNumber(door)||latest();if(!day||busy){return;}busy=true;
    post('task',{profile:who,day:day.day,tablet:ctx.tabletId()},function(err,d){
      busy=false;if(err){message=err;redraw();return;}
      task=d;message='';resetWord();entry=false;lockUntil=d.lockedFor?Date.now()+d.lockedFor*1000:0;redraw();poll(true);
    });
  }
  /* Es schneit Sterne, wenn etwas gelöst ist. */
  function celebrate(){
    if(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches){return;}
    var box=document.createElement('div'),marks=['★','✦','❄','●'],colors=['#f6d391','#fff6e6','#e2574c','#8fd3a5'],html='';box.className='advent-party';box.setAttribute('aria-hidden','true');
    for(var i=0;i<44;i++){var delay=(i%11)*0.12,size=16+(i*7)%26,style='left:'+((i*37)%100)+'%;color:'+colors[i%4]+';font-size:'+size+'px;-webkit-animation-delay:'+delay+'s;animation-delay:'+delay+'s';html+='<i style="'+style+'">'+marks[(i*3)%4]+'</i>';}
    box.innerHTML=html;document.body.appendChild(box);setTimeout(function(){if(box.parentNode){box.parentNode.removeChild(box);}},4200);
  }
  function success(){if(data&&data.sounds.success){ctx.play('/api/advent/asset/successSound.mp3');}else{ctx.play('/sounds/ping.mp3');}}
  function judged(d,whole){
    if(d.correct){message='';resetWord();if((whole||d.dayDone)&&data.sounds.team){ctx.play('/api/advent/asset/teamSound.mp3');}else{success();}celebrate();return true;}
    lockUntil=d.lockedFor?Date.now()+d.lockedFor*1000:0;message=lockUntil?'':'Leider falsch. Versuch es noch einmal.';resetWord();return false;
  }
  function send(){
    if(busy||!task||!draft||lockUntil>Date.now()){return;}busy=true;
    post('answer',{profile:task.profile,day:task.day,answer:draft},function(err,d){busy=false;if(err){message=err;redraw();return;}if(judged(d,false)){task.solved=true;task.reveal=d.reveal;afterSolve();}redraw();poll(true);});
  }
  function sendTeam(){
    var day=dayByNumber(solveDay);if(busy||!day||!draft){return;}busy=true;
    post('team-answer',{day:day.day,answer:draft},function(err,d){busy=false;if(err){message=err;redraw();return;}if(judged(d,true)){shut();afterSolve();}redraw();poll(true);});
  }
  function action(name,id){
    if(name.indexOf('advent-')!==0){return false;}touched=Date.now();
    if(name.indexOf('advent-admin')===0){adminAction(name,id);return true;}
    if(name==='advent-locked'){ui.toast('Noch gesperrt – erst wenn der Countdown abgelaufen ist.');return true;}
    if(name==='advent-go'){ui.closeDialog(true);leave();door=0;ui.go('advent');return true;}
    if(name==='advent-window'){openWindow(Number(id));return true;}
    if(name==='advent-doors'){leave();door=0;}
    else if(name==='advent-to-hints'){shut();leave();door=0;allHints=true;fresh=Number(id);ui.go('advent');return true;}
    else if(name==='advent-solve-team'){solveTeam(Number(id));return true;}
    else if(name==='advent-profile'){leave();openTask(id);return true;}
    else if(name==='advent-entry'){entry='new';redraw();entry='open';return true;}
    else if(name==='advent-entry-close'){entry=false;message='';resetWord();}
    else if(name==='advent-letter'){var n=Number(id),pool=letters();if(picked.indexOf(n)<0&&pool[n]){picked.push(n);draft+=pool[n];message='';}}
    else if(name==='advent-letter-back'){picked.pop();draft=draft.slice(0,-1);message='';}
    else if(name==='advent-letter-check'){if(draft.length===letters().length){if(kind==='solve'){sendTeam();}else if(task){send();}}return true;}
    else if(name==='advent-done'||name==='advent-back'){leave();}
    else if(name==='advent-hints'){leave();allHints=true;}
    else if(name==='advent-key'){if(id==='ok'){send();return true;}if(id==='back'){draft=draft.slice(0,-1);}else if(draft.length<8){draft+=id;}message='';}
    else if(name==='advent-listen'){message=ctx.playNow('/api/advent/asset/'+encodeURIComponent(id)+'.mp3')?'':'Der Ton ist auf diesem iPad ausgeschaltet.';heard[id]=true;}
    redraw();return true;
  }
  function submit(event){
    var id=event.target.id;
    if(id==='adventAdmin'){var field=document.getElementById('adventAdminPin');post('admin/login',{pin:field.value},function(err,d){if(err){admin.error=err;}else{admin.token=d.token;admin.error='';adminLoad();}ctx.redraw();});return true;}
    return false;
  }
  function input(target){return target.id==='adventTarget'?(admin.target=target.value,true):false;}

  /* ── Teamknopf: Solange er gedrückt wird, meldet sich das Gerät mehrmals je Sekunde. ── */
  function holdNode(target){while(target&&target.getAttribute){if(target.getAttribute('data-advent-hold')){return target;}target=target.parentNode;}return null;}
  function paintHold(h){
    var bar=document.querySelector('.advent-progress span'),note=document.querySelector('.advent-hold-note');
    if(bar){bar.style.width=(h?Math.round((h.done?1:h.progress)*100):0)+'%';}
    if(note){note.textContent=h&&h.done?'Geschafft!':!holding||!h?'':h.other?'Beide drücken – festhalten!':'Festhalten! Der zweite Knopf fehlt noch.';}
  }
  function sendHold(down){
    post('hold',{tablet:ctx.tabletId(),down:down},function(err,d){
      if(err||!data){return;}data.hold=d.hold;paintHold(d.hold);
      if(d.hold&&d.hold.done){release();success();celebrate();if(task){openTask(task.profile);}afterSolve();}
    });
  }
  function release(){if(!holding){return;}holding=false;clearInterval(beat);beat=null;var node=document.querySelector('.advent-hold');if(node){node.className='advent-hold';}}
  function press(event){
    var node=holdNode(event.target);if(!node){return;}if(event.cancelable){event.preventDefault();}if(holding){return;}
    holding=true;touched=Date.now();node.className='advent-hold is-down';sendHold(true);beat=setInterval(function(){if(!document.querySelector('.advent-hold')){release();return;}touched=Date.now();sendHold(true);},BEAT_MS);
  }
  function lift(){if(!holding){return;}release();paintHold(null);sendHold(false);}

  /* ── Popup und Aktualisieren ── */
  function seen(id){try{return window.localStorage.getItem(SEEN)===id;}catch(_e){return false;}}
  function remember(id){try{window.localStorage.setItem(SEEN,id);}catch(_e){}}
  var lastPopup='',shown='',silent=false,guest=false,kind='',fresh=0,solveDay=0,resultKey='',quietUntil=0,memory=[];
  function shut(){silent=true;ui.closeDialog(true);silent=false;kind='';}
  /* Wer das Popup selbst schließt, schließt es für alle iPads. */
  function closed(dialog){
    if(!dialog||dialog.type!=='advent'){return;}var id=shown,was=kind;shown='';kind='';clearTimeout(popupTimer);
    /* Wer das Popup antippt, hat damit auch das Startfenster bestätigt. War der Ton noch gesperrt,
       ist dieser Tipp die Freigabe: Jetzt erklingt das Popup. */
    if(was==='door'&&!silent){if(!ctx.soundReady()&&data&&data.sounds.popup){ctx.gesturePlay('/api/advent/asset/popupSound.mp3');}else{ctx.confirm();}}
    /* Verschwand das Popup von selbst und hatte das Startfenster ersetzt, kommt dieses zurück. */
    setTimeout(ctx.resume,0);
  }
  function popup(title,detail,go){
    kind='partner';
    ctx.wake();ui.openDialog('Adventskalender','<div class="advent-popup" style="background-image:'+card()+'"><div class="advent-popup-card"><span class="advent-popup-door" aria-hidden="true"><b>★</b></span><strong>'+esc(title)+'</strong><p>'+esc(detail)+'</p>'+button('advent-go',go||'Zum Kalender','','is-primary advent-popup-go')+'</div></div>','advent');
    clearTimeout(popupTimer);popupTimer=setTimeout(function(){if(ui.state.dialog&&ui.state.dialog.type==='advent'){shut();}},120000);
  }
  /* Haben alle vier gelöst, wartet das gemeinsame Rätsel; ist der Tag geschafft, kommt der Hinweis groß. */
  /* Das gemeinsame Rätsel liegt als Fenster über allem: nichts scrollt, nichts verschiebt sich. */
  function solveBody(){
    var day=dayByNumber(solveDay);if(!day){return '';}var wait=Math.ceil((lockUntil-Date.now())/1000);
    return '<span class="advent-popup-kicker">Türchen '+day.day+' · Gemeinsames Rätsel</span>'+contributions(day)+'<p class="advent-question">'+esc(day.question)+'</p><p class="advent-message" role="status">'+(wait>0?'Kurze Pause: noch <span data-advent-lock="1">'+wait+'</span> s':esc(message))+'</p>'+letterPad(day.letters||[]);
  }
  function paintSolve(){var box=document.getElementById('adventSolve');if(box){box.innerHTML=solveBody();}}
  function solveTeam(number){
    var day=dayByNumber(number);if(!day||!day.complete||day.done){return;}
    if(ui.state.dialog){shut();}solveDay=number;message='';lockUntil=day.teamLockedFor?Date.now()+day.teamLockedFor*1000:0;resetWord();
    ui.openDialog('Adventskalender','<div class="advent-popup" style="background-image:'+card()+'"><div class="advent-popup-card is-solve" id="adventSolve">'+solveBody()+'</div></div>','advent');kind='solve';shown='';
    clearTimeout(popupTimer);popupTimer=setTimeout(function(){if(ui.state.dialog&&ui.state.dialog.type==='advent'){shut();}},180000);
  }
  /* Je Stand eines Tages („wartet auf das gemeinsame Rätsel“ oder „Hinweis da“) genau einmal je iPad. */
  function stageOf(day){return !day||!day.complete?'':day.done?'done:'+day.day+':'+day.doneAt:day.question?'team:'+day.day+':'+day.completeAt:'';}
  function known(){var list=[];try{list=JSON.parse(window.localStorage.getItem(RESULTS))||[];}catch(_e){}return list.concat(memory);}
  function note(key){memory.push(key);try{var list=known();window.localStorage.setItem(RESULTS,JSON.stringify(list.slice(-40)));}catch(_e){}}
  function pending(){
    for(var i=data.days.length-1;i>=0;i--){var day=data.days[i],key=stageOf(day),since=day.done?day.doneAt:day.completeAt;
      if(key&&now()-since<FRESH_MS&&known().indexOf(key)<0){return day;}}
    return null;
  }
  /* Die Beiträge erscheinen nacheinander mit Namen, dann kommt der Hinweis. */
  function contributions(day){
    var list=day.parts||[],html='<div class="advent-parts">',i;
    for(i=0;i<list.length;i++){var delay=(0.35+i*0.55).toFixed(2)+'s';
      if(i&&day.type==='sum'){html+='<i class="advent-plus" style="-webkit-animation-delay:'+delay+';animation-delay:'+delay+'">+</i>';}
      html+='<span class="advent-part who-'+(i%4)+(day.type==='exclude'?' is-struck':'')+'" style="-webkit-animation-delay:'+delay+';animation-delay:'+delay+'"><small>'+esc(list[i].name)+'</small><b>'+esc(list[i].value)+'</b></span>';}
    return html+'</div>'+(day.type==='sum'?'<i class="advent-equals">=</i>':'');
  }
  function announce(day){
    resultKey=stageOf(day);note(resultKey);ctx.wake();
    /* Fehlt noch das gemeinsame Rätsel, steht sofort die Frage da. */
    if(!day.done){solveTeam(day.day);return;}
    var body='<span class="advent-popup-kicker">Türchen '+day.day+' · Euer Hinweis</span>'+contributions(day)+numberRow(day)+'<b class="advent-popup-hint">'+esc(day.hint)+'</b>'+(day.type==='sum'?'':'<p>'+esc(day.explain||'')+'</p>')+button('advent-to-hints','Zu den Hinweisen',day.day,'is-primary advent-popup-go');
    ui.openDialog('Adventskalender','<div class="advent-popup" style="background-image:'+card()+'"><div class="advent-popup-card is-result">'+body+'</div></div>','advent');kind='result';shown='';
    clearTimeout(popupTimer);popupTimer=setTimeout(function(){if(ui.state.dialog&&ui.state.dialog.type==='advent'){shut();}},120000);
    setTimeout(function(){if(kind==='result'){celebrate();}},2700);
  }
  /* Kurz „Richtig!“ stehen lassen, dann nachsehen. */
  function afterSolve(){quietUntil=Date.now()+1900;setTimeout(function(){poll(true);},1950);}
  function notify(){
    if(!enabled()){return;}
    var p=data.popup,open=ui.state.dialog&&ui.state.dialog.type==='advent';
    /* Anderswo geschlossen oder erledigt: Dann verschwindet es auch hier. */
    if(open&&(kind==='door'?!p||p.id!==shown:kind==='partner'&&!partnerWanted())){shown='';shut();return;}
    if(open&&kind==='solve'){var current=dayByNumber(solveDay);if(!current||current.done){shut();open=false;}else{return;}}
    if(!ctx.canPopup()){return;}
    /* Hinweis zeigen: auf iPads mit Kalender und dort, wo gerade der Kalender offen ist. */
    var ready=Date.now()>=quietUntil&&(data.card||ui.state.view==='advent')?pending():null;
    if(ready&&!(p&&p.id!==lastPopup&&!seen(p.id))){announce(ready);return;}
    if(p&&p.id!==lastPopup&&!seen(p.id)){lastPopup=p.id;remember(p.id);popup('Ein Türchen ist offen!',ctx.soundReady()?'Wer findet es zuerst?':'Tippe auf „Zum Kalender“ – dann klingt es.');shown=p.id;kind='door';if(data.sounds.popup){ctx.play('/api/advent/asset/popupSound.mp3');}return;}
    /* Zweiter Knopf: je Start einmal anzeigen; auf den dafür ausgewählten iPads mit Ton. */
    if(partnerWanted()&&holdShown!==data.hold.id){
      holdShown=data.hold.id;if(ui.state.view!=='advent'){popup('Hier ist ein zweiter Knopf','Irgendwo wartet jemand auf dich.','Zum Knopf');}else{ctx.wake();redraw();}
      if(data.hold.ring&&data.sounds.door){ctx.play('/api/advent/asset/doorSound.mp3');}
    }
  }
  function poll(force,then){
    if(loading||document.hidden){if(then){setTimeout(function(){poll(force,then);},400);}return;}
    var fast=ui.state.view==='advent'||data&&(data.hold||data.teamOpen)||ui.state.dialog&&ui.state.dialog.type==='advent',due=data&&data.next&&now()>=data.next.releaseAt&&Date.now()-pollAt>1000;
    if(!force&&!due&&Date.now()-pollAt<(fast?2000:data&&!data.enabled?60000:5000)){return;}
    loading=true;pollAt=Date.now();
    ctx.request('GET','/api/advent/state?tablet='+encodeURIComponent(ctx.tabletId()||''),null,function(err,d){
      loading=false;if(err){return;}var was=enabled();data=d;if(d.now){offset=d.now-Date.now();}
      var next=JSON.stringify([d.enabled,d.card,d.hints,d.days,d.next,d.profiles,d.hold?[d.hold.id,d.hold.day,d.hold.starter,d.hold.done,d.hold.invite]:null]);
      if(next!==signature){var changed=signature!==''||was!==enabled()||ui.state.view==='advent'||mine();signature=next;if(changed&&!holding){ctx.changed();if(ui.state.view==='advent'){redraw();}}}
      notify();if(then){then();}
    });
  }
  function tick(){
    poll(false);
    var nodes=document.querySelectorAll('[data-advent-count]'),i;for(i=0;i<nodes.length;i++){var until=Number(nodes[i].getAttribute('data-advent-count'));if(until){nodes[i].innerHTML=steady(countdown(until,now()));}}
    var clocks=document.querySelectorAll('[data-advent-clock]');for(i=0;i<clocks.length;i++){clocks[i].innerHTML=steady(digits(Number(clocks[i].getAttribute('data-advent-clock')),now()));}
    var wait=document.querySelector('[data-advent-lock]');if(wait){var left=Math.ceil((lockUntil-Date.now())/1000);if(left>0){wait.textContent=String(left);}else{lockUntil=0;redraw();}}
    /* Wer weggeht, findet beim nächsten Mal wieder die Türchenwand vor. */
    if(guest&&data&&!data.hold){guest=false;if(ui.state.view==='advent'){ui.go('home');}}
    if((task||door||allHints)&&(ui.state.view!=='advent'||Date.now()-touched>IDLE_MS&&!holding)){leave();door=0;opening=0;redraw();}
    notify();
  }

  /* ── Verwaltung: Stand ansehen, öffnen, Uhrzeit, Popup, Aufgaben zurücksetzen. Zeigt nie Lösungen. ── */
  function adminLoad(){
    if(!admin.token){return;}
    post('admin/overview',{token:admin.token},function(err,d){if(err){admin.token='';admin.error=err;}else{admin.data=d;}ctx.redraw();});
  }
  function adminAction(name,id){
    if(name==='advent-admin-refresh'){adminLoad();return;}
    var parts=String(id).split(':'),verb=name.slice('advent-admin-'.length),body={token:admin.token,day:Number(parts[0]),profile:parts[1]||''};
    if(verb==='open'||verb==='ring'||verb==='reset'||verb==='solve'){if(admin.sure!==verb+id){admin.sure=verb+id;ctx.redraw();return;}admin.sure='';}
    if(verb==='ring'){verb='open';body.popup=true;}
    if(verb==='card'||verb==='partner'){body.tablet=parts[0];body.on=parts[1]==='1';}
    if(body.popup||verb==='popup'){body.targets=admin.target?[admin.target]:[];}
    if(verb==='time'){var field=document.getElementById('adventTime'+parts[0]);body.time=field?field.value:'';}
    post('admin/'+verb,body,function(err,d){if(err){admin.error=err;}else{admin.data=d;admin.error='';ui.toast(verb==='popup'?'Popup gesendet':verb==='time'?'Uhrzeit gespeichert':'Erledigt');poll(true);}ctx.redraw();});
  }
  function adminButton(verb,label,id){return '<button type="button" class="button'+(admin.sure===verb+id?' primary':'')+'" data-action="advent-admin-'+verb+'" data-id="'+esc(id)+'">'+(admin.sure===verb+id?'Wirklich?':label)+'</button>';}
  function adminView(){
    var head='<section class="card settings-card advent-admin"><h3>Adventskalender</h3>';
    if(data&&!data.enabled&&data.problem){return head+'<p>'+esc(data.problem)+'</p></section>';}
    if(!admin.token){return head+'<p class="muted">Eigene PIN, damit niemand versehentlich Türchen öffnet.</p><form id="adventAdmin" class="advent-admin-login"><input id="adventAdminPin" class="dialog-input" type="password" inputmode="numeric" maxlength="20" placeholder="Kalender-PIN" aria-label="Kalender-PIN"><button type="submit" class="button primary">Anmelden</button></form><p role="status">'+esc(admin.error)+'</p></section>';}
    var d=admin.data;if(!d){return head+'<p role="status">Wird geladen …</p></section>';}
    var tablets=ctx.tablets(),i,j,html=head+'<p role="status">'+esc(admin.error)+'</p><h4>Weihnachtskarte auf diesen iPads</h4><ul class="advent-admin-list">';
    for(i=0;d.tablets&&i<d.tablets.length;i++){var pad=d.tablets[i];html+='<li><div><strong>'+esc(pad.name)+'</strong><small>'+(pad.tile?'Kalender als Kachel gewählt':pad.card?'Karte an, klingelt beim Popup':'Karte aus')+(pad.partner?' · zweiter Knopf mit Ton':'')+(pad.online?'':' · offline')+'</small></div>'+(pad.tile?'':adminButton('card',pad.card?'Karte ausschalten':'Karte einschalten',pad.id+':'+(pad.card?'0':'1')))+adminButton('partner',pad.partner?'Zweiter Knopf: an':'Zweiter Knopf: aus',pad.id+':'+(pad.partner?'0':'1'))+'</li>';}
    html+='</ul><div class="field"><label for="adventTarget">Popup geht an</label><select id="adventTarget"><option value="">Alle iPads mit Karte</option>';
    for(i=0;i<tablets.length;i++){if(tablets[i].id!=='this'){html+='<option value="'+esc(tablets[i].id)+'"'+(admin.target===tablets[i].id?' selected':'')+'>'+esc(tablets[i].name)+'</option>';}}
    html+='</select></div>'+adminButton('refresh','Aktualisieren','')+'</section>';
    for(i=0;i<d.days.length;i++){
      var day=d.days[i];html+='<section class="card settings-card advent-admin"><h3>Türchen '+day.day+' · '+(day.done?'fertig':day.released?'offen':'zu')+'</h3><p class="muted">'+(day.released?'Offen seit ':'Öffnet ')+esc(dayName(day.releaseAt))+' um '+clock(day.releaseAt)+' Uhr</p><div class="advent-admin-actions">'
        +(day.released?adminButton('popup','Popup mit Ton zeigen',String(day.day)):adminButton('open','Still öffnen',String(day.day))+adminButton('ring','Öffnen mit Popup und Ton',String(day.day))+'<input id="adventTime'+day.day+'" class="dialog-input" type="text" maxlength="5" value="'+clock(day.releaseAt)+'" aria-label="Uhrzeit">'+adminButton('time','Uhrzeit speichern',String(day.day)))+'</div><ul class="advent-admin-list">';
      for(j=0;j<day.tasks.length;j++){var t=day.tasks[j],state=t.solvedAt?'✓ gelöst '+clock(t.solvedAt)+(t.startedAt?' · '+Math.max(1,Math.round((t.solvedAt-t.startedAt)/60000))+' Min.':''):t.startedAt?'begonnen '+clock(t.startedAt):'offen';
        html+='<li><div><strong>'+esc(t.name)+'</strong><small>'+esc(t.title)+' · '+esc(state)+(t.fails?' · '+t.fails+'× falsch':'')+'</small></div>'+(t.solvedAt?adminButton('reset','Zurücksetzen',day.day+':'+t.profile):adminButton('solve','Als gelöst',day.day+':'+t.profile))+'</li>';}
      html+='</ul></section>';
    }
    html+='<section class="card settings-card advent-admin"><h3>Zuletzt passiert</h3><ul class="advent-admin-list">';
    for(i=0;d.log&&i<d.log.length&&i<8;i++){html+='<li><div><strong>'+esc(d.log[i].text)+'</strong><small>'+esc(dayName(d.log[i].at))+' '+clock(d.log[i].at)+'</small></div></li>';}
    html+='</ul><p class="muted">Alles im Webportal unter /kalender</p></section>';
    return html;
  }
  function start(){
    document.addEventListener('touchstart',press,false);document.addEventListener('mousedown',press,false);
    document.addEventListener('touchend',lift,false);document.addEventListener('touchcancel',lift,false);document.addEventListener('mouseup',lift,false);
    document.addEventListener('visibilitychange',function(){if(!document.hidden){poll(true);}},false);
    poll(true);setInterval(function(){if(!document.hidden){tick();}},1000);
  }
  return {start:start,view:view,tile:tile,slot:function(tiles){return mine()?slot(tiles):-1;},enabled:mine,closed:closed,configured:function(){return !!data&&(!!data.enabled||!!data.problem);},action:action,submit:submit,input:input,adminView:adminView,adminOpened:adminLoad};
}
var api={create:create,slot:slot,countdown:countdown,digits:digits,steady:steady};
if(typeof module!=='undefined'&&module.exports){module.exports=api;}else{root.WallpanelAdvent=api;}
}(this));
