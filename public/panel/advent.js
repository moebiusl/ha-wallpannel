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
  var cabin=false,story=null,calling='',week=0,chosen='',song='rhythm',invited='',shots={};
  var Arcade=root&&root.WallpanelArcade||(typeof require==='function'?require('./advent-arcade.js'):null);
  var Games=root&&root.WallpanelAdventGames||(typeof require==='function'?require('./advent-games.js'):null);
  var Finale=root&&root.WallpanelAdventFinale||(typeof require==='function'?require('./advent-finale.js'):null);
  var games=Games.create({esc:esc,button:button,redraw:function(){redraw();},say:function(text){message=text;},touch:function(){touched=Date.now();},playNow:function(src){return ctx.playNow(src);},locked:function(){return lockUntil>Date.now()||holdUntil>Date.now();},hold:function(ms){hold(ms);},send:function(answer){draft=answer;if(story){sendChapter();}else{send();}}});
  function now(){return Date.now()+offset;}
  function enabled(){return !!(data&&data.enabled);}
  /* Karte, App-Kachel und Klingeln gibt es nur auf iPads, für die der Kalender eingeschaltet ist. */
  function mine(){return enabled()&&!!data.card;}
  function card(){return 'url(/api/advent/asset/card)';}
  function post(path,body,callback){ctx.request('POST','/api/advent/'+path,body,callback);}
  function redraw(){if(kind==='solve'){paintSolve();}else if(ui.state.view==='advent'||ui.state.view==='games'){ctx.redraw();}}
  function latest(){return data&&data.days.length?data.days[data.days.length-1]:null;}
  function dayByNumber(n){for(var i=0;data&&i<data.days.length;i++){if(data.days[i].day===n){return data.days[i];}}return null;}
  function nameOf(id){for(var i=0;data&&i<data.profiles.length;i++){if(data.profiles[i].id===id){return data.profiles[i];}}return {id:id,name:id};}
  function missing(day){var out=[];for(var i=0;i<data.profiles.length;i++){if(day.solved.indexOf(data.profiles[i].id)<0){out.push(data.profiles[i].name);}}return out;}
  function partnerWanted(){var h=data&&data.hold;return !!(h&&h.invite&&!h.done);}

  /* ── Startseite ── */
  function status(){
    var day=latest(),open=day?missing(day):[];
    if(partnerWanted()){return {title:'Ein zweiter Knopf!',detail:'Antippen und helfen'};}
    if(data.finale&&data.finale.released&&!data.finale.read){return {title:'Türchen 24 ist offen',detail:'Kommt alle zusammen'};}
    if(data.finale&&data.finale.read){return {title:'Frohe Weihnachten',detail:'Euer Gutschein wartet'};}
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
  /* Oben links steht immer der Weg zurück; nur auf der Türchenwand führt er nach Hause. */
  function frame(inner){
    var back=/<button type="button" class="advent-top-back" data-action="([\w-]+)">([^<]*)<\/button>/.exec(inner),top='data-view="home">‹ Home';
    if(back){inner=inner.replace(back[0],'');top='data-action="'+back[1]+'">'+back[2];}
    else if(inner.indexOf('data-action="advent-done"')>=0){top='data-action="advent-done">‹ Zurück';}
    return '<div class="advent-page"><button type="button" class="advent-home" '+top+'</button><div class="advent-inner">'+inner+'</div></div>';
  }
  /* Solange eine Animation läuft, sind die Knöpfe gesperrt. */
  var holdUntil=0,holdTimer=null;
  function playing(on){var body=typeof document!=='undefined'&&document.body;if(!body){return;}body.className=String(body.className||'').replace(/ ?advent-playing/g,'')+(on?' advent-playing':'');}
  function hold(ms){holdUntil=Math.max(holdUntil,Date.now()+ms);playing(true);clearTimeout(holdTimer);holdTimer=setTimeout(unblock,holdUntil-Date.now());}
  function unblock(){holdUntil=0;clearTimeout(holdTimer);playing(false);}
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
    if(task.images.length){html+='<div class="advent-images'+(task.images.length===1?' is-wide':'')+'">';for(i=0;i<task.images.length;i++){html+='<img src="/api/advent/asset/'+encodeURIComponent(task.images[i])+'" alt="Bild '+(i+1)+'">';}html+='</div>';}
    if(task.missingImages){html+='<p class="advent-note">Es fehlen noch Bilder.</p>';}
    if(task.audio.length){
      var all=true;for(i=0;i<task.audio.length;i++){if(!heard[task.audio[i].short]){all=false;}}
      html+='<div class="advent-audio">';for(i=0;i<task.audio.length;i++){var song=task.audio[i];html+='<div class="advent-song">'+button('advent-listen',song.label?esc(song.label):'▶ Lied '+(i+1),song.short,'is-primary'+(heard[song.short]?' is-heard':''))+(all&&song.long?button('advent-listen','▶ länger · 8 s',song.long):'')+'</div>';}html+='</div>';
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
    var typed=draft,code=/^code(\d)$/.exec(task.mask||'');if(task.mask==='time'){var pad4=draft+'––––';typed=pad4.slice(0,2)+' : '+pad4.slice(2,4);}else if(code){var dashes='',k;for(k=0;k<Number(code[1]);k++){dashes+=(k?' ':'')+(draft.charAt(k)||'–');}typed=dashes;}
    if(number){return '<div class="advent-sheet'+fresh+'"><div class="advent-entry" aria-live="polite">'+(typed?esc(typed):'&nbsp;')+'</div>'+keypad()+button('advent-entry-close','Zuklappen','','is-quiet')+'</div>';}
    return '<div class="advent-sheet is-text'+fresh+'">'+letterPad(task.letters||[])+button('advent-entry-close','Zuklappen','','is-quiet')+'</div>';
  }
  function taskView(){
    if(task.input==='hold'&&!task.solved){return holdButton(true);}
    var html='<div class="advent-panel advent-task'+(entry&&!task.solved?' has-entry':'')+'"><p class="advent-kicker">Türchen '+task.day+' · '+esc(nameOf(task.profile).name)+'</p><h2>'+esc(task.title)+'</h2>';
    if(task.solved){return html+'<p class="advent-right">Richtig!</p>'+(task.praise?'<p class="advent-praise">'+esc(task.praise).replace(/\n/g,'<br>')+'</p>':'')+(task.counted?countView(task.counted):task.digits?sumView(task.digits):task.reveal?'<p class="advent-reveal">'+esc(task.reveal)+'</p>':'')+nextView(dayByNumber(task.day),task.profile)+'</div>';}
    return html+body();
  }
  /* Die Quersumme rechnet sich selbst vor: Ziffer für Ziffer, dann das Ergebnis. */
  function sumView(number){
    var html='<div class="advent-parts is-digits">',total=0,i;
    function wait(step){var d=(0.3+step*0.45).toFixed(2)+'s';return ' style="-webkit-animation-delay:'+d+';animation-delay:'+d+'"';}
    for(i=0;i<number.length;i++){total+=Number(number.charAt(i))||0;if(i){html+='<i class="advent-plus"'+wait(i)+'>+</i>';}html+='<span class="advent-part who-'+(i%4)+'"'+wait(i)+'><b>'+esc(number.charAt(i))+'</b></span>';}
    return html+'<i class="advent-plus"'+wait(number.length)+'>=</i><span class="advent-part is-total"'+wait(number.length+1)+'><b>'+total+'</b></span></div>';
  }
  function stagger(step){var d=(0.3+step*0.35).toFixed(2)+'s';return ' style="-webkit-animation-delay:'+d+';animation-delay:'+d+'"';}
  /* Die Buchstaben zählen sich selbst. */
  function countView(word){
    var html='<div class="advent-parts is-count">',n=0,i;
    for(i=0;i<word.length;i++){var c=word.charAt(i);if(c===' '){html+='<i class="advent-gap"></i>';continue;}n++;html+='<span class="advent-part who-'+(n%4)+'"'+stagger(n)+'><b>'+esc(c.toUpperCase())+'</b><small>'+n+'</small></span>';}
    return html+'</div><p class="advent-praise advent-rise"'+stagger(n+1)+'>'+n+' Buchstaben – die Zahl brauchen wir.</p>';
  }
  /* Immer gleich zeigen, wie es weitergeht. */
  function chapterOf(day){var list=chapters();for(var i=0;day&&i<list.length;i++){if(list[i].day===day.day){return list[i];}}return null;}
  function cabinButton(c,cls){return c.ready?button('advent-chapter','▶ Nachsehen',c.id,cls):button('advent-cabin','❄ Zu eurer Reise','',cls);}
  function nextView(day,me){
    var open=0,i;for(i=0;day&&i<data.profiles.length;i++){var p=data.profiles[i];if(p.id!==me&&day.solved.indexOf(p.id)<0){open++;}}
    /* Zurück zu „Wer bist du?“. Waren es alle, kommt das Fundstück von selbst als Fenster. */
    return (day&&!open&&!day.done?'<p class="advent-next-title">Alle haben gelöst! Gleich geht es weiter …</p>':'')+'<div class="advent-actions">'+button('advent-done',open?'‹ Wer ist jetzt dran?':'‹ Zurück','',open?'is-primary advent-big-button':'is-quiet')+'</div>';
  }
  /* Frage, Medien und Eingabe; gleich für Türchen und Story. */
  function body(){
    if(task.input==='arcade'){return '<p class="advent-question">'+esc(task.text).replace(/\n/g,'<br>')+'</p><p class="advent-message" role="status">'+esc(message)+'</p><div class="advent-actions">'+button('advent-play','▶ Spiel starten','','is-primary advent-big-button')+button('advent-done','Zurück','','is-quiet')+'</div></div>';}
    var wait=Math.ceil((lockUntil-Date.now())/1000),own=games.handles(task);
    var staged=task.input==='wipe'||task.input==='lock'||task.input==='match'||task.input==='spots';
    var html=emojiRow(task.emoji)+'<p class="advent-question">'+esc(task.text).replace(/\n/g,'<br>')+'</p>'+games.grid(task.grid,task.gridText)+(staged?'':media())+'<p class="advent-message" role="status">'+(wait>0?'Kurze Pause: noch <span data-advent-lock="1">'+wait+'</span> s':esc(message))+'</p>';
    if(task.help){html+=task.helping?'<p class="advent-help">💡 '+esc(task.help)+'</p>':'<div class="advent-actions">'+button('advent-help','💡 Tipp','','is-quiet')+'</div>';}
    return html+(own?games.view(task)+'</div>':'</div>'+entryView());
  }

  /* ── Games: in Türchen erspielt, danach als eigene App jederzeit spielbar ── */
  function unlocked(){var list=data&&data.games||[],n=0,i;for(i=0;i<list.length;i++){if(list[i].unlocked){n++;}}return n;}
  function who(info){return info.table?'👥':'👤';}
  function gamesView(){
    var list=data&&data.games||[],i,pick=null,count=unlocked();for(i=0;i<list.length;i++){if(list[i].unlocked&&Arcade.info[list[i].game]&&(!pick||list[i].game===chosen)){pick=list[i];}}
    var html='<div class="games-page"><div class="games-list"><div class="games-progress"><b>Games</b><small>'+count+' von '+list.length+' freigeschaltet</small><span><u style="width:'+Math.round(count*100/Math.max(1,list.length))+'%"></u></span></div>';
    for(i=0;i<list.length;i++){var g=list[i],info=g.unlocked&&Arcade.info[g.game];
      if(!info){html+='<div class="games-entry is-locked"><i>🔒</i><b>Noch verborgen</b><small>im Adventskalender</small></div>';continue;}
      var look=Arcade.look(g.game),first=scores(g.game)[0],isSongs=g.game==='rhythm';
      html+=button('advent-game-pick','<i style="background:'+look[1]+'">'+look[0]+'</i><b>'+esc(isSongs?'Rhythmus':info.name)+'</b><small>'+(isSongs?'🎵 '+Arcade.songs.length+' Lieder':info.table?'👥 Zu zweit':first?'🏆 '+esc(first.name)+' · '+Number(first.score):'Noch kein Rekord')+'</small>',g.game,'games-entry'+(pick&&pick.game===g.game?' is-picked':''));}
    html+='</div><div class="games-detail"><div class="games-body">';
    if(!pick){return html+'<div class="games-none"><i>🎮</i><h3>Noch keine Spiele</h3><p>Spiele erscheinen hier, sobald ihr sie im Adventskalender geschafft habt.</p></div></div></div></div>';}
    var game=pick.game==='rhythm'?song:pick.game,shown=Arcade.info[game],tone=Arcade.look(pick.game),title=pick.game==='rhythm'?'Rhythmus':shown.name,picker='';
    if(shots[game]===undefined){shots[game]=Arcade.preview(game);}
    if(pick.game==='rhythm'){var n;picker='<div class="games-songs" role="group" aria-label="Lied wählen">';for(n=0;n<Arcade.songs.length;n++){picker+=button('advent-song-pick',esc(Arcade.info[Arcade.songs[n]].name),Arcade.songs[n],'games-song'+(Arcade.songs[n]===song?' is-on':''));}picker+='</div>';}
    html+='<div class="games-hero" style="background-color:'+tone[1]+'">'+(shots[game]?'<img src="'+shots[game]+'" alt="Vorschau '+esc(shown.name)+'">':'')+'</div>';
    html+='<h3><i style="background:'+tone[1]+'">'+tone[0]+'</i>'+esc(title)+'</h3>'+picker+'<p class="games-tags"><span>'+(shown.table?'👥 2 Spieler':'👤 1 Spieler')+'</span><span>'+(shown.table?'an einem oder zwei iPads':'Wertung: '+esc(shown.unit))+'</span></p><p class="games-how">'+esc(shown.how)+'</p>';
    if(!shown.table&&pick.game!=='sokoban'&&pick.game!=='breakout'){html+=Arcade.podium(scores(game));}
    /* Der Startknopf bleibt unten stehen, egal wie lang die Beschreibung ist. */
    return html+'</div><div class="games-foot">'+button('advent-arcade-play','<span class="games-play"><u></u></span>Spielen',pick.game,'games-start')+'</div></div></div>';
  }
  function scores(game){return data&&data.scores&&data.scores[game]||[];}
  function scoreboard(game){return {players:data&&data.players||[],top:function(){return scores(game);},save:function(name,score,done){ctx.request('POST','/api/games/score',{tablet:ctx.tabletId(),game:game,name:name,score:score},function(err,d){if(!err&&data){if(!data.scores){data.scores={};}data.scores[game]=d.top;}done();redraw();});}};}
  function net(){return {get:function(path,callback){ctx.request('GET',path,null,callback);},post:function(path,body,callback){ctx.request('POST',path,body,callback);},tablet:function(){return ctx.tabletId();}};}
  function startGame(options){
    options.touch=function(){touched=Date.now();};options.done=function(){touched=Date.now();redraw();};options.net=net();options.cheer=function(){success();celebrate();};
    if(!Arcade.play(options)){message='Dieses Spiel gibt es auf diesem iPad nicht.';redraw();}
  }
  /* Die Nachricht wird als Brief aufgeschnitten; danach steht sie auch auf der Kapitelseite. */
  function speak(){var voice=story&&story.call&&story.call.voice;message=!voice||ctx.playNow('/api/advent/asset/'+encodeURIComponent(voice)+'.mp3')?'':'Der Ton ist auf diesem iPad ausgeschaltet.';}
  function hasGame(name){var list=data&&data.games||[],i;for(i=0;i<list.length;i++){if(list[i].game===name){return true;}}return false;}
  function openLetter(){
    return Arcade.letter({caller:story.call.caller,text:story.call.text,reward:hasGame('ninja'),opened:function(){if(story){calling='talk';speak();}},done:function(){touched=Date.now();redraw();},cheer:function(){success();},touch:function(){touched=Date.now();}});
  }
  /* Wo das Spiel ab jetzt liegt: als Bild, mit den zwei Stellen zum Antippen. */
  function gamesGuide(){
    return 'Dieses Spiel findet ihr ab jetzt hier:<span class="games-guide" role="img" aria-label="Erst oben auf Apps tippen, dann auf Games">'
      +'<span class="guide-bar"><i>Home</i><i>Räume</i><i class="guide-mark"><u>1</u>⠿ Apps</i></span>'
      +'<span class="guide-tiles"><i>⚙️<small>Einstellungen</small></i><i>🛡️<small>Sicherheit</small></i><i>⚡<small>Energie</small></i><i class="guide-mark"><u>2</u>🎮<small>Games</small></i></span></span>';
  }
  function playTask(){
    var mine=task;if(!mine||!mine.arcade){return;}
    startGame({game:mine.arcade.game,goal:mine.arcade.goal,together:!!mine.arcade.together,winText:gamesGuide(),win:function(){if(task===mine){lockUntil=0;draft='geschafft';send();}}});
  }
  /* Einladung zu einem Brettspiel von einem anderen iPad. */
  function invitation(){
    var call=data&&data.invite;if(!call||call.id===invited||!Arcade.info[call.game]||!ctx.canPopup()){return false;}
    if(ui.state.dialog&&ui.state.dialog.type==='advent'){shut();}
    invited=call.id;kind='invite';ctx.wake();success();
    ui.openDialog('Games','<div class="advent-popup" style="background-image:'+card()+'"><div class="advent-popup-card"><strong>'+esc(Arcade.info[call.game].name)+'</strong><p>„'+esc(call.from)+'“ lädt euch zum Spielen ein.</p>'+button('advent-join','Mitspielen',call.game+':'+call.id,'is-primary advent-popup-go')+'</div></div>','advent');
    clearTimeout(popupTimer);popupTimer=setTimeout(function(){if(ui.state.dialog&&ui.state.dialog.type==='advent'&&kind==='invite'){shut();}},110000);
    return true;
  }

  /* ── Hütte: gesammelte Hinweise und die Story-Kapitel ── */
  function chapters(){return data&&data.chapters||[];}
  function cabinOpen(){var list=chapters();for(var i=0;i<list.length;i++){if(list[i].released){return true;}}return false;}
  function readyChapter(){var list=chapters();for(var i=0;i<list.length;i++){if(list[i].ready){return list[i];}}return null;}
  function symbol(name){return name?'<img class="advent-symbol" src="/api/advent/asset/'+encodeURIComponent(name)+'" alt="'+esc(name)+'">':'';}
  /* Adventssonntage sind farbig hinterlegt, Heiligabend bekommt als Ziel die ganze Zeile. */
  function findCard(day,hint,mark,used){return '<li data-day="'+day+'" class="advent-fund'+(hint?'':' is-open')+(used?' is-spent':'')+(day===6||day===13||day===20?' is-advent':day===24?' is-goal':'')+'"><small>'+day+'.12.'+(day===24?' · Heiligabend – unser Ziel':'')+'</small>'+(hint?symbol(mark)+'<b'+(String(hint).length>7?' class="is-long"':'')+'>'+esc(hint)+'</b>':'<em>?</em>')+'</li>';}
  /* Fundstücke gibt es wochenweise; was im Kapitel eingesetzt wurde, ist ausgegraut. */
  var WEEKS=[6,13,20,24],FROM={6:3,13:7,20:14,24:21};
  function chapterAt(day){var list=chapters(),i;for(i=0;i<list.length;i++){if(list[i].day===day){return list[i];}}return null;}
  function currentWeek(){
    var ready=readyChapter(),i,last=6;if(ready){return ready.day;}
    for(i=0;data.hints&&i<data.hints.length;i++){if(data.hints[i].hint){var d=data.hints[i].day;last=d<=6?6:d<=13?13:d<=20?20:24;}}return last;
  }
  function inventory(){
    var shown=week||currentWeek(),c=chapterAt(shown),used=!!(c&&c.done),html='',i;
    for(i=0;data.hints&&i<data.hints.length;i++){var h=data.hints[i];if(h.hint&&h.day>=FROM[shown]&&h.day<=shown){html+=findCard(h.day,h.hint,h.symbol,used);}}
    var title=shown===currentWeek()?'Eure Fundstücke diese Woche':'Fundstücke vom '+FROM[shown]+'. bis '+shown+'.12.';
    return '<div class="advent-panel advent-inventory"><h3>'+title+'</h3>'+(html?'<ul>'+html+'</ul>':'<p class="advent-note">Noch nichts gefunden.</p>')+(used?'<p class="advent-note">Schon eingesetzt.</p>':'')+'</div>';
  }
  function station(day,c,next){
    var label=day===24?'Heiligabend':'Sonntag '+day+'.12.',name=c&&c.released?c.title:day===24?'Das Ziel':'?';
    var picture=c&&c.cover?'<span class="advent-station-pic" style="background-image:url(/api/advent/asset/'+encodeURIComponent(c.cover)+')"></span>':'<span class="advent-station-pic">'+(day===24?'★':'🔒')+'</span>';
    var inside='<small>'+label+'</small><b>'+esc(name)+'</b>'+picture,line='noch geheim';
    if(c&&c.done){line='✓ geschafft';}
    else if(c&&c.ready){line='';}
    else if(c&&c.released){line=c.missing.length?'Es fehlen die Türchen '+c.missing.join(', '):'Zuerst: '+esc(c.waitsFor);}
    else if(c&&next){line=c.releaseAt-now()>=86400000?'öffnet am '+day+'.12.':'öffnet <span data-advent-count="'+c.releaseAt+'">'+steady(countdown(c.releaseAt,now()))+'</span>';}
    var cls='advent-station'+(c&&c.ready?' is-now':c&&c.done?' is-done':'')+((week||currentWeek())===day?' is-picked':'');
    return '<div class="'+cls+'">'+button('advent-week',inside+(line?'<span class="advent-station-line">'+line+'</span>':''),day,'advent-station-top',' aria-label="'+label+': Fundstücke zeigen"')
      +(c&&(c.ready||c.done)?button('advent-chapter',c.ready?'Jetzt starten ▶':'Ansehen',c.id,'advent-station-go'+(c.ready?' is-primary':'')):'')+'</div>';
  }
  function cabinView(){
    var list=chapters(),html=backButton('advent-back','‹ Alle Türchen')+'<div class="advent-head"><h2>Eure Weihnachtsreise</h2><p>Tippt auf eine Woche, um ihre Fundstücke zu sehen.</p></div><div class="advent-path">',i,next=true;
    for(i=0;i<WEEKS.length;i++){var found=chapterAt(WEEKS[i]);html+=station(WEEKS[i],found,next&&!!found&&!found.released);if(found&&!found.released){next=false;}}
    return html+'</div><p class="advent-message" role="status">'+esc(message)+'</p>'+inventory();
  }
  /* Die geordneten Karten: zwei Reihen, die nacheinander aufleuchten; was fehlt, bleibt ein Fragezeichen. */
  function orderedView(rows){
    var html='<div class="advent-shadows is-result">',i;
    for(i=0;i<rows.length;i++){html+='<span class="advent-shadow'+(rows[i].label?' is-lit':' is-gap')+'"'+(rows[i].label?stagger(i):'')+'><img src="/api/advent/asset/'+encodeURIComponent(rows[i].image)+'" alt=""><b>'+esc(rows[i].label||'?')+'</b></span>';if(i%4===3){html+='<br>';}}
    return html+'</div>';
  }
  function scene(name){return name?'<img class="advent-scene" src="/api/advent/asset/'+encodeURIComponent(name)+'" alt="">':'';}
  function storyView(){
    var html=backButton('advent-cabin','‹ Zur Reise')+'<div class="advent-panel advent-task advent-story"><p class="advent-kicker">'+esc(story.title)+'</p>',n;
    if(!story.done){html+='<div class="advent-steps">';for(n=0;n<story.steps;n++){html+='<span class="'+(n<story.step?'is-ok':n===story.step?'is-on':'')+'">'+(n<story.step?'✓':n+1)+'</span>';}html+='</div>';}
    if(story.done){
      html+=(story.rows&&story.rows.length?orderedView(story.rows):scene(story.outroImage))+'<p class="advent-question">'+esc(story.outro)+'</p>';
      if(story.call){html+=calling==='talk'?'<div class="advent-call"><strong>'+esc(story.call.caller)+'</strong><p>„'+esc(story.call.text)+'“</p>'+(story.call.voice?button('advent-call-take','Noch einmal hören','',''):'')+'</div>'
        :'<div class="advent-call is-ringing"><span aria-hidden="true">✉</span><strong>'+esc(story.call.caller)+'</strong><p>ist für euch angekommen.</p>'+button('advent-call-take','Nachricht öffnen','','is-primary advent-big-button')+'</div>';}
      return html+'<div class="advent-actions">'+button('advent-cabin','Zurück zur Reise','','is-primary')+'</div></div>';
    }
    if(!story.step){html+='<p class="advent-intro">'+esc(story.intro)+'</p>'+scene(story.image);}
    return html+(task?body():'</div>');
  }
  function showChapter(next){
    var same=story&&story.id===next.id&&story.step===next.step&&story.done===next.done;story=next;
    if(!same){task=next.task;if(task){games.reset(task);}resetWord();entry=false;message='';lockUntil=task&&task.lockedFor?Date.now()+task.lockedFor*1000:0;}
  }
  function openChapter(id){
    if(busy){return;}busy=true;
    post('chapter',{id:id},function(err,d){busy=false;if(err){message=err;redraw();return;}leave();cabin=true;calling='';showChapter(d);redraw();});
  }
  function sendChapter(){
    if(busy||!story||!task||!draft||lockUntil>Date.now()){return;}busy=true;var answered=task;
    post('chapter-answer',{id:story.id,step:story.step,answer:draft},function(err,d){
      busy=false;if(err){message=err;redraw();return;}
      if(judged(d,false)){var call=d.chapter.done&&d.chapter.call;showChapter(d.chapter);if(d.chapter.done&&d.chapter.rows&&d.chapter.rows.length){hold(3500);}
        if(d.chapter.done&&data.sounds.team){ctx.play('/api/advent/asset/teamSound.mp3');}
        if(call){calling='ring';if(call.ring){setTimeout(function(){if(story&&calling==='ring'){ctx.play('/api/advent/asset/'+encodeURIComponent(call.ring)+'.mp3');}},2600);}}}
      else{games.reset(answered);}
      redraw();poll(true);
    });
  }
  /* Ausschlussrätsel: Gestrichene Zahlen bleiben sichtbar, durchgestrichen. */
  function numberRow(day){
    if(!day||!day.numbers){return '';}var html='<div class="advent-numbers">';
    for(var i=0;i<day.numbers.length;i++){html+=day.numbers[i].struck?'<s>'+day.numbers[i].value+'</s>':'<span>'+day.numbers[i].value+'</span>';}return html+'</div>';
  }
  /* Unter der Namensauswahl: nur was noch aussteht. Den Hinweis zeigt das Fenster. */
  function teamView(day){
    var c=chapterOf(day);
    if(day.done){return c&&!c.done?'<div class="advent-panel advent-team"><p class="advent-next-title">'+esc(day.note||'Eure Reise geht weiter.')+'</p><div class="advent-actions">'+cabinButton(c,'is-primary advent-big-button')+'</div></div>':'';}
    var html=numberRow(day);
    if(!day.complete){return '<div class="advent-panel advent-team">'+html+'<p class="advent-note">Erst wenn alle vier gelöst haben, erscheint das gemeinsame Ergebnis.</p></div>';}
    if(day.type==='association'){html+='<p class="advent-words">'+esc(day.words.join(' – '))+'</p>';}
    return '<div class="advent-panel advent-team">'+html+'<p class="advent-question">'+esc(day.question)+'</p>'+button('advent-solve-team','Jetzt lösen',day.day,'is-primary advent-big-button')+'</div>';
  }
  /* Alle Türchen vom 3. bis 24.: Was noch niemand freigeschaltet hat, bleibt ein Fragezeichen. */
  function hintsView(){
    var found={},marks={},count=0,i,html='';for(i=0;data.hints&&i<data.hints.length;i++){if(data.hints[i].hint){found[data.hints[i].day]=data.hints[i].hint;marks[data.hints[i].day]=data.hints[i].symbol;count++;}}
    for(i=3;i<=24;i++){html+=findCard(i,found[i],marks[i]);}
    return backButton('advent-back','‹ Alle Türchen')+'<div class="advent-head"><h2>Eure Fundstücke</h2><p>'+count+' von 22 gefunden</p></div><div class="advent-panel advent-inventory is-all"><ul>'+html+'</ul></div>';
  }
  /* Wann es weitergeht, als eigenes Schild unter der Überschrift. */
  function nextSign(){return data.next?'<p class="advent-next"><span>Türchen '+data.next.day+' öffnet</span><strong data-advent-count="'+data.next.releaseAt+'">'+steady(countdown(data.next.releaseAt,now()))+'</strong></p>':'';}
  function wall(){
    var waiting=null,k;for(k=0;k<data.days.length;k++){if(data.days[k].complete&&!data.days[k].done){waiting=data.days[k];}}
    var html='<div class="advent-head"><h2>Adventskalender</h2>'+nextSign()+'</div><div class="advent-wall">';
    for(var i=0;i<ORDER.length;i++){var n=ORDER[i],day=dayByNumber(n),done=!!(day&&day.done)||n===24&&!!(data.finale&&data.finale.read),cls='advent-window'+(n===6||n===13||n===20||n===24?' is-sunday':'')+(done?' is-done':'')+(opening===n?' is-opening':'')+(shaking===n?' is-shaking':'')+(n<3?' is-star':'');
      html+=button('advent-window','<span>'+n+'</span><small>'+(done?(n===6||n===13||n===20?'❄ ✓':'✓'):n<3?'★':n===6||n===13||n===20||n===24?'❄':'&nbsp;')+'</small>',n,cls,' aria-label="Türchen '+n+(done?', geschafft':'')+'"');}
    var ready=readyChapter();
    return html+'</div><p class="advent-message" role="status">'+esc(message)+'</p><div class="advent-more">'+(cabinOpen()?button('advent-cabin',ready?'❄ Die Reise geht weiter':'Unsere Reise','',ready?'is-primary':''):'')+(waiting?button('advent-solve-team','Türchen '+waiting.day+': gemeinsames Rätsel lösen',waiting.day,'is-primary'):'')+button('advent-hints','Alle Hinweise','')+'</div>';
  }
  function dayView(day){
    var html=backButton('advent-doors','‹ Alle Türchen')+'<div class="advent-head"><p class="advent-kicker">Türchen '+day.day+'</p><h2>Wer bist du?</h2></div><div class="advent-people">';
    for(var i=0;i<data.profiles.length;i++){var p=data.profiles[i],done=day.solved.indexOf(p.id)>=0;html+=button('advent-profile','<span class="advent-face">'+esc(done?'✓':p.name.charAt(0))+'</span><strong>'+esc(p.name)+'</strong><small>'+(done?'gelöst':'Rätsel starten')+'</small>',p.id,'advent-person who-'+(i%4)+(done?' is-done':''));}
    return html+'</div>'+teamView(day);
  }
  function overview(){var day=door?dayByNumber(door):null;return day?dayView(day):wall();}
  /* Türchen 24: eigene Ebene über dem Panel; „Zu den Games“ führt danach in die Spielhalle. */
  function openFinale(){
    touched=Date.now();
    if(!Finale.open({net:net(),playNow:function(src){return ctx.playNow(src);},games:function(){if(ui.state.view!=='games'){ui.go('games');}},home:function(){ui.go('home');},closed:function(){touched=Date.now();poll(true);redraw();}})){message='Das Finale lässt sich gerade nicht öffnen.';redraw();}
  }
  function openWindow(n){
    if(opening){return;}message='';
    if(n<3){message='Bei uns geht es am 3. los.';redraw();return;}
    if(n===24&&data.finale&&data.finale.released){openFinale();return;}
    var day=dayByNumber(n);
    if(!day){message='Türchen '+n+' ist noch zu.';shaking=n;redraw();setTimeout(function(){shaking=0;},600);return;}
    if(day.done){door=n;redraw();return;}
    opening=n;if(data.sounds.door){ctx.playNow('/api/advent/asset/doorSound.mp3');}redraw();
    hold(1100);setTimeout(function(){if(opening===n){opening=0;door=n;redraw();}},1100);
  }
  function view(){
    if(!data){return frame('<div class="advent-panel"><p role="status">Der Kalender wird geladen …</p></div>');}
    if(!enabled()){return frame('<div class="advent-panel"><p>Der Adventskalender ist gerade nicht eingerichtet.</p></div>');}
    /* Ein iPad ohne Kalender hilft nur beim Teamknopf. */
    if(!data.card&&partnerWanted()){guest=true;return frame(holdButton(false));}
    /* Vor dem ersten Türchen ist der Kalender zu, auch über die App-Kachel. */
    if(!latest()&&data.next){return frame('<div class="advent-head"><h2>Noch gesperrt</h2></div><div class="advent-big"><span class="advent-card-clock" data-advent-clock="'+data.next.releaseAt+'">'+steady(digits(data.next.releaseAt,now()))+'</span></div>');}
    if(story){return frame(storyView());}
    if(task){return frame(taskView());}
    if(landing&&(cabin||allHints)){setTimeout(fly,80);}
    if(cabin){return frame(cabinView());}
    if(allHints){return frame(hintsView());}
    return frame((partnerWanted()?holdButton(false):'')+overview());
  }

  /* Ein neuer Fund fliegt groß ins Bild und landet dann in seinem Feld. */
  var landing=0,flyTimer=null;
  function fly(){
    clearTimeout(flyTimer);if(!landing||typeof document==='undefined'||!document.querySelector){return;}
    /* Liegt noch ein anderes Fenster davor, wartet der Fund kurz. */
    if(ui.state.dialog){flyTimer=setTimeout(fly,600);return;}
    var target=document.querySelector('.advent-page .advent-inventory li[data-day="'+landing+'"]');if(!target){return;}
    landing=0;if(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches){return;}
    if(target.getBoundingClientRect().bottom>window.innerHeight){target.scrollIntoView(false);}
    var r=target.getBoundingClientRect(),size=Math.max(1.15,Math.min(2.8,window.innerHeight*0.55/r.height,window.innerWidth*0.8/r.width));
    var ghost=document.createElement('div'),list=document.createElement('ul');ghost.className='advent-inventory advent-fly';list.appendChild(target.cloneNode(true));ghost.appendChild(list);
    ghost.style.left=r.left+'px';ghost.style.top=r.top+'px';ghost.style.width=r.width+'px';ghost.style.height=r.height+'px';
    function pose(value){ghost.style.webkitTransform=value;ghost.style.transform=value;}
    pose('translate('+(window.innerWidth/2-r.left-r.width/2)+'px,'+(window.innerHeight/2-r.top-r.height/2)+'px) scale('+size+')');
    target.style.visibility='hidden';document.body.appendChild(ghost);hold(1900);
    setTimeout(function(){ghost.className+=' is-flying';pose('translate(0px,0px) scale(1)');},800);
    setTimeout(function(){if(ghost.parentNode){ghost.parentNode.removeChild(ghost);}target.style.visibility='';target.className+=' is-landed';success();},1750);
  }

  /* ── Bedienung ── */
  function leave(){week=0;heard={};fresh=0;allHints=false;cabin=false;story=null;calling='';games.stop();task=null;message='';resetWord();entry=false;lockUntil=0;}
  function openTask(who){
    var day=dayByNumber(door)||latest();if(!day||busy){return;}busy=true;
    post('task',{profile:who,day:day.day,tablet:ctx.tabletId()},function(err,d){
      busy=false;if(err){message=err;redraw();return;}
      task=d;games.reset(task);message='';resetWord();entry=false;lockUntil=d.lockedFor?Date.now()+d.lockedFor*1000:0;redraw();poll(true);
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
    lockUntil=d.lockedFor?Date.now()+d.lockedFor*1000:0;message=lockUntil?'':d.feedback?'Noch nicht – schau auf die Rückmeldung unten.':'Leider falsch. Versuch es noch einmal.';resetWord();return false;
  }
  function send(){
    if(story){sendChapter();return;}
    if(busy||!task||!draft||lockUntil>Date.now()){return;}busy=true;
    var answered=task;
    var given=draft;
    post('answer',{profile:task.profile,day:task.day,answer:draft},function(err,d){busy=false;if(err){message=err;redraw();return;}if(d.feedback&&!d.correct){games.feedback(given,d.feedback);}if(judged(d,false)){answered.solved=true;answered.reveal=d.reveal;answered.digits=d.digits;answered.praise=d.praise;answered.counted=d.counted;if(d.counted){quietUntil=Date.now()+7000;setTimeout(function(){poll(true);},7050);}afterSolve();if(d.digits){quietUntil=Date.now()+7000;setTimeout(function(){poll(true);},7050);}}else{games.reset(answered);}redraw();poll(true);});
  }
  function sendTeam(){
    var day=dayByNumber(solveDay);if(busy||!day||!draft){return;}busy=true;
    post('team-answer',{day:day.day,answer:draft},function(err,d){busy=false;if(err){message=err;redraw();return;}if(judged(d,true)){shut();leave();door=0;quietUntil=Date.now()+700;setTimeout(function(){poll(true);},750);}redraw();poll(true);});
  }
  function action(name,id){
    if(name.indexOf('advent-')!==0){return false;}touched=Date.now();
    if(name.indexOf('advent-admin')===0){adminAction(name,id);return true;}
    if(Date.now()<holdUntil){return true;}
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
    else if(name==='advent-team-letter'){if(draft.length<14){draft+=id;message='';}}
    else if(name==='advent-team-check'){sendTeam();return true;}
    else if(name==='advent-letter-back'){picked.pop();draft=draft.slice(0,-1);message='';}
    else if(name==='advent-letter-check'){if(draft.length===letters().length){if(kind==='solve'){sendTeam();}else if(task){send();}}return true;}
    else if(name==='advent-done'&&story){leave();cabin=true;}
    else if(name==='advent-done'||name==='advent-back'){leave();}
    else if(name.indexOf('advent-g-')===0){games.action(name,id);return true;}
    else if(name==='advent-cabin'){if(ui.state.dialog){shut();}leave();door=0;cabin=true;if(ui.state.view!=='advent'){ui.go('advent');return true;}}
    else if(name==='advent-chapter'){if(ui.state.dialog){shut();}if(ui.state.view!=='advent'){ui.go('advent');}openChapter(id);return true;}
    else if(name==='advent-call-take'){if(story&&story.call){if(calling!=='talk'&&openLetter()){return true;}calling='talk';speak();}}
    else if(name==='advent-hints'){leave();allHints=true;}
    else if(name==='advent-help'){if(task){task.helping=true;}}
    else if(name==='advent-play'){playTask();return true;}
    else if(name==='advent-arcade-play'){startGame({game:id,free:true,board:scoreboard(id)});return true;}
    else if(name==='advent-game-pick'){chosen=id;}
    else if(name==='advent-song-pick'){song=id;}
    else if(name==='advent-week'){week=Number(id);}
    else if(name==='advent-join'){var parts=String(id).split(':');shut();startGame({game:parts[0],free:true,join:parts[1],board:scoreboard(parts[0])});return true;}
    else if(name==='advent-key'){if(id==='ok'){send();return true;}if(id==='back'){draft=draft.slice(0,-1);}else if(draft.length<(task&&task.mask==='time'?4:/^code\d$/.test(task&&task.mask||'')?Number(task.mask.charAt(4)):8)){draft+=id;}message='';}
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
  function shut(){unblock();silent=true;ui.closeDialog(true);silent=false;kind='';}
  /* Wer das Popup selbst schließt, schließt es für alle iPads. */
  function closed(dialog){
    if(!dialog||dialog.type!=='advent'){return;}unblock();var id=shown,was=kind;shown='';kind='';clearTimeout(popupTimer);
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
    return '<span class="advent-popup-kicker">Türchen '+day.day+' · Gemeinsames Rätsel</span>'+contributions(day)+'<p class="advent-question">'+esc(day.question)+'</p><p class="advent-message" role="status">'+(wait>0?'Kurze Pause: noch <span data-advent-lock="1">'+wait+'</span> s':esc(message))+'</p>'+(day.teamInput==='abc'?teamKeys():letterPad(day.letters||[]));
  }
  function teamKeys(){
    var rows=['ABCDEFGHI','JKLMNOPQR','STUVWXYZ'],html='<div class="advent-entry is-word" aria-live="polite">'+(draft?esc(draft):'&nbsp;')+'</div><div class="advent-abc">',i,j;
    for(i=0;i<rows.length;i++){html+='<div>';for(j=0;j<rows[i].length;j++){html+=button('advent-team-letter',rows[i].charAt(j),rows[i].charAt(j),'advent-letter');}if(i===rows.length-1){html+=button('advent-letter-back','⌫','','advent-letter');}html+='</div>';}
    return html+'</div><div class="advent-letter-actions">'+button('advent-team-check','Prüfen','','is-primary',draft?'':' disabled')+'</div>';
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
    var list=day.parts||[],html='<div class="advent-parts">',i,all='';
    /* Gemeinsame Belohnung: Aus vier Beiträgen wird ein Fundstück. */
    if(day.type==='reveal'){html='<div class="advent-join">';for(i=0;i<list.length;i++){html+='<span class="advent-part who-'+(i%4)+' from-'+(i%4)+'"'+stagger(i)+'><small>'+esc(list[i].name)+'</small><b>✓</b></span>';}return html+'</div>';}
    /* Quersumme über alle vier: Ziffer für Ziffer. */
    if(day.type==='digits'){for(i=0;i<list.length;i++){all+=list[i].value;html+='<span class="advent-part who-'+(i%4)+'"'+stagger(i)+'><small>'+esc(list[i].name)+'</small><b>'+esc(list[i].value)+'</b></span>';}return html+'</div>'+sumView(all.replace(/[^0-9]/g,''));}
    var first='';for(i=0;i<list.length;i++){first+=String(list[i].value).charAt(0).toUpperCase();}
    var initials=day.type==='association'&&day.done&&first===String(day.hint).toUpperCase();
    for(i=0;i<list.length;i++){var delay=(0.35+i*0.55).toFixed(2)+'s';
      if(i&&day.type==='sum'){html+='<i class="advent-plus" style="-webkit-animation-delay:'+delay+';animation-delay:'+delay+'">+</i>';}
      var value=String(list[i].value);
      html+='<span class="advent-part who-'+(i%4)+(day.type==='exclude'?' is-struck':'')+'" style="-webkit-animation-delay:'+delay+';animation-delay:'+delay+'"><small>'+esc(list[i].name)+'</small><b>'+(initials?'<u>'+esc(value.charAt(0))+'</u>'+esc(value.slice(1)):esc(value))+'</b></span>';}
    return html+'</div>'+(day.type==='sum'?'<i class="advent-equals">=</i>':'');
  }
  /* Ein Wort in Teilen: Jeder Teil hat seinen festen Platz. */
  function series(day){
    if(!day.series){return '';}var html='<div class="advent-series">',i;
    for(i=0;i<day.series.length;i++){html+='<span class="'+(day.series[i]?'is-found':'')+(i===day.seriesAt?' is-new':'')+'">'+esc(day.series[i]||'?')+'</span>';}
    return html+'</div>';
  }
  /* Ein Fundstück für die Hütte bekommt seinen eigenen großen Auftritt. */
  function treasure(day,c){
    var sparks='',i;for(i=0;i<10;i++){sparks+='<i style="left:'+(8+(i*37)%84)+'%;top:'+(6+(i*53)%78)+'%;-webkit-animation-delay:'+(1.3+i*0.17).toFixed(2)+'s;animation-delay:'+(1.3+i*0.17).toFixed(2)+'s">✦</i>';}
    var when=c.released?'':'<p class="advent-treasure-when">Das erfahrt ihr <span data-advent-count="'+c.releaseAt+'">'+steady(countdown(c.releaseAt,now()))+'</span></p>';
    return '<span class="advent-popup-kicker">Türchen '+day.day+' · Ihr habt etwas gefunden</span><div class="advent-treasure"><span class="advent-treasure-glow"></span>'+symbol(day.symbol)+sparks+'</div><b class="advent-treasure-name">'+esc(day.hint)+'</b>'+series(day)+'<p class="advent-treasure-need">'+esc(day.note)+'</p>'+when+cabinButton(c,'is-primary advent-popup-go');
  }
  function announce(day){
    resultKey=stageOf(day);note(resultKey);ctx.wake();
    /* Mehrere fertige Tage kurz nacheinander ergeben nicht mehrere Fenster hintereinander. */
    if(day.done){for(var k=0;k<data.days.length;k++){var other=data.days[k];if(other.done&&other.day!==day.day&&known().indexOf(stageOf(other))<0){note(stageOf(other));}}}
    /* Fehlt noch das gemeinsame Rätsel, steht sofort die Frage da. */
    if(!day.done){solveTeam(day.day);return;}
    landing=day.day;
    var body='<span class="advent-popup-kicker">Türchen '+day.day+' · Euer Hinweis</span>'+contributions(day)+numberRow(day)+symbol(day.symbol)+'<b class="advent-popup-hint'+(String(day.hint).length>6?' is-long':'')+'">'+esc(day.hint)+'</b>'+series(day)+(day.type==='sum'||day.type==='digits'||!day.explain?'':'<p>'+esc(day.explain)+'</p>')+(day.note?'<p class="advent-popup-note">'+esc(day.note)+'</p>':'')+(chapterOf(day)&&!chapterOf(day).done?cabinButton(chapterOf(day),'is-primary advent-popup-go'):button('advent-to-hints','Zu den Hinweisen',day.day,'is-primary advent-popup-go'));
    var find=chapterOf(day);if(day.note&&day.symbol&&find&&!find.done){body=treasure(day,find);}
    ui.openDialog('Adventskalender','<div class="advent-popup" style="background-image:'+card()+'"><div class="advent-popup-card is-result">'+body+'</div></div>','advent');kind='result';shown='';
    clearTimeout(popupTimer);popupTimer=setTimeout(function(){if(ui.state.dialog&&ui.state.dialog.type==='advent'){shut();}},120000);
    hold(2700);
    setTimeout(function(){if(kind==='result'){celebrate();}},2700);
  }
  /* Kurz „Richtig!“ stehen lassen, dann nachsehen. */
  function afterSolve(){quietUntil=Date.now()+1900;setTimeout(function(){poll(true);},1950);}
  function notify(){
    if(Arcade.isOpen()){return;}
    if(invitation()){return;}
    if(ui.state.dialog&&kind==='invite'){if(!data.invite){shut();}return;}
    if(!enabled()){return;}
    var p=data.popup,open=ui.state.dialog&&ui.state.dialog.type==='advent';
    /* Anderswo geschlossen oder erledigt: Dann verschwindet es auch hier. */
    if(open&&(kind==='door'?!p||p.id!==shown:kind==='partner'&&!partnerWanted())){shown='';shut();return;}
    if(open&&kind==='result'){return;}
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
    if(!force&&!due&&Date.now()-pollAt<(fast?2000:data&&!data.enabled&&!unlocked()?60000:5000)){return;}
    loading=true;pollAt=Date.now();
    ctx.request('GET','/api/advent/state?tablet='+encodeURIComponent(ctx.tabletId()||''),null,function(err,d){
      loading=false;if(err){return;}var was=enabled();data=d;if(d.now){offset=d.now-Date.now();}
      var next=JSON.stringify([d.enabled,d.card,d.games,d.invite,d.hints,d.chapters,d.days,d.next,d.profiles,d.scores,d.hold?[d.hold.id,d.hold.day,d.hold.starter,d.hold.done,d.hold.invite]:null]);
      if(next!==signature){var changed=signature!==''||was!==enabled()||ui.state.view==='advent'||ui.state.view==='games'||mine();signature=next;if(changed&&!holding){ctx.changed();if(ui.state.view==='advent'){redraw();}}}
      notify();if(then){then();}
    });
  }
  function tick(){
    poll(false);
    /* Klingelt es an der Tür oder meldet sich das Panel, geht das Spiel zu. */
    if(Arcade.isOpen()){if(ui.state.dialog){Arcade.close();}else{touched=Date.now();}}
    if(Finale.isOpen()){if(ui.state.dialog&&!Finale.isLocked()){Finale.close();}else{touched=Date.now();}}
    var nodes=document.querySelectorAll('[data-advent-count]'),i;for(i=0;i<nodes.length;i++){var until=Number(nodes[i].getAttribute('data-advent-count'));if(until){nodes[i].innerHTML=steady(countdown(until,now()));}}
    var clocks=document.querySelectorAll('[data-advent-clock]');for(i=0;i<clocks.length;i++){clocks[i].innerHTML=steady(digits(Number(clocks[i].getAttribute('data-advent-clock')),now()));}
    var wait=document.querySelector('[data-advent-lock]');if(wait){var left=Math.ceil((lockUntil-Date.now())/1000);if(left>0){wait.textContent=String(left);}else{lockUntil=0;redraw();}}
    /* Wer weggeht, findet beim nächsten Mal wieder die Türchenwand vor. */
    if(guest&&data&&!data.hold){guest=false;if(ui.state.view==='advent'){ui.go('home');}}
    if((task||door||allHints||cabin)&&(ui.state.view!=='advent'||Date.now()-touched>(story&&story.call?IDLE_MS*3:IDLE_MS)&&!holding)){leave();door=0;opening=0;redraw();}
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
  return {start:start,view:view,gamesView:gamesView,tile:tile,slot:function(tiles){return mine()?slot(tiles):-1;},enabled:mine,arcade:function(){return unlocked()>0;},closed:closed,configured:function(){return !!data&&(!!data.enabled||!!data.problem);},action:action,submit:submit,input:input,adminView:adminView,adminOpened:adminLoad};
}
var api={create:create,slot:slot,countdown:countdown,digits:digits,steady:steady};
if(typeof module!=='undefined'&&module.exports){module.exports=api;}else{root.WallpanelAdvent=api;}
}(this));
