/* Startseite je Tablet: drei wählbare Kacheln oben und die große Fläche (Kamera, Meine Räume oder Wetter).
   Kameras lassen sich nur hier ausblenden; Sicherheit und Klingel zeigen sie weiterhin. ES5. */
(function(root){'use strict';
var MAIN=[['camera','Kamera'],['rooms','Meine Räume'],['weather','Wetter groß']];
var TILES=[['weather','Wetter'],['energy','Energie'],['gate','Hoftor'],['waste','Abfall'],['music','Musik'],['climate','Raumklima'],['house','Hausübersicht'],['notices','Hinweise'],['advent','Adventskalender']];
var SIDE=[['show','Anzeigen'],['hide','Ab 4 Räumen ausblenden']];
var DEFAULT_TILES=['weather','energy','gate'];
/* Abschnitte der optionalen Wetterseite links neben Home. */
var OUTSIDE=[['forecast','Vorhersage'],['station','Wetterstation'],['pegel','Elbe-Pegel Riesa']];
var OUTSIDE_NEW=['forecast','station','pegel'];
var TILE=256,RADAR_MS=300000,SEND_DELAY=800;

function known(list,id){for(var i=0;i<list.length;i++){if(list[i][0]===id){return true;}}return false;}
/* Gespeicherte Auswahl → immer eine gültige große Fläche und drei verschiedene Kacheln. */
function settings(stored){
  var s=stored||{},tiles=[],source=(s.tiles||[]).concat(DEFAULT_TILES,['waste','music','climate']);
  for(var i=0;i<source.length&&tiles.length<3;i++){if(known(TILES,source[i])&&tiles.indexOf(source[i])<0){tiles.push(source[i]);}}
  var result={main:known(MAIN,s.main)?s.main:'camera',tiles:tiles,side:known(SIDE,s.side)?s.side:'show'};
  /* Nur gesetzt, wenn die Wetterseite eingeschaltet ist. */
  if(s.outside&&typeof s.outside.length==='number'){var blocks=[];for(var j=0;j<s.outside.length;j++){if(known(OUTSIDE,s.outside[j])&&blocks.indexOf(s.outside[j])<0){blocks.push(s.outside[j]);}}result.outside=blocks;}
  if(s.music===true){result.music=true;}
  return result;
}

function create(ctx){
  var ui=ctx.ui,esc=ui.esc,local={},radar=null,radarAt=0,radarBusy=false,dialogHtml='',heatId='';
  function find(list,id){for(var i=0;i<list.length;i++){if(list[i].id===id){return list[i];}}return null;}
  function current(){return settings(ctx.config().home);}
  function number(value){return typeof value==='number'&&isFinite(value)?String(Math.round(value*10)/10).replace('.',','):'–';}
  /* Zugeordnete Räume dieses Tablets, sonst der Hauptraum. */
  function ownRooms(){
    var model=ctx.model(),tablet=model.tablets[0],ids=tablet.rooms&&tablet.rooms.length?tablet.rooms:[tablet.room],rooms=[];
    for(var i=0;i<ids.length;i++){var room=find(model.rooms,ids[i]);if(room){rooms.push(room);}}
    return rooms;
  }
  /* Geräte der eigenen Räume; ohne Zuordnung alle. Der Hauptraum steht vorn. */
  function own(list){
    var rooms=ownRooms(),primary=ctx.model().tablets[0].room,result=[];
    if(!rooms.length){return list.slice();}
    for(var i=0;i<rooms.length;i++){for(var j=0;j<list.length;j++){if(list[j].room===rooms[i].id){if(rooms[i].id===primary){result.splice(countRoom(result,primary),0,list[j]);}else{result.push(list[j]);}}}}
    return result;
  }
  function countRoom(list,room){var n=0;while(n<list.length&&list[n].room===room){n++;}return n;}
  function roomName(id){var room=find(ctx.model().rooms,id);return room?room.name:'';}
  function inRoom(list,id){var result=[];for(var i=0;i<list.length;i++){if(list[i].room===id){result.push(list[i]);}}return result;}
  /* Läuft irgendwo Musik, zählt dieses Gerät; sonst das erste erreichbare. */
  function pickPlayer(list){var first=null;for(var i=0;i<list.length;i++){if(list[i].unavailable){continue;}if(list[i].playing){return list[i];}if(!first){first=list[i];}}return first||list[0]||null;}
  function pickClimate(list){for(var i=0;i<list.length;i++){if(!list[i].unavailable){return list[i];}}return list[0]||null;}
  function target(climate){var wanted=local[climate.id];return wanted?wanted.value:climate.target;}
  function degrees(climate){return climate.unavailable?'–':climate.mode==='off'?'Aus':number(target(climate))+'°';}

  function playButton(player){
    return '<button type="button" class="home-play'+(player.playing?' is-playing':'')+'" data-action="music-play" data-id="'+esc(player.id)+'" aria-label="'+esc((player.playing?'Pause: ':'Abspielen: ')+player.name)+'"'+(player.unavailable?' disabled':'')+'>'+ui.icon(player.playing?'pause':'play')+'</button>';
  }
  function tempControls(climate){
    var disabled=climate.unavailable||climate.mode==='off'?' disabled':'';
    return '<button type="button" class="home-temp-button" data-action="home-temp" data-id="'+esc(climate.id)+':-1" aria-label="Kühler"'+disabled+'>−</button><button type="button" class="home-temp-value" data-action="home-climate" data-id="'+esc(climate.id)+'"><strong data-temp="'+esc(climate.id)+'">'+esc(degrees(climate))+'</strong><small>'+esc(actual(climate))+'</small></button><button type="button" class="home-temp-button" data-action="home-temp" data-id="'+esc(climate.id)+':1" aria-label="Wärmer"'+disabled+'>+</button>';
  }
  function actual(climate){return typeof climate.temperature==='number'?'Ist '+number(climate.temperature)+'°':climate.unavailable?'Nicht erreichbar':'';}
  /* Halbkreis wie auf der Raumseite, hier nur zur Anzeige: Verstellt wird erst nach langem Druck. */
  function dial(climate){
    var min=typeof climate.min==='number'?climate.min:5,max=typeof climate.max==='number'?climate.max:30,wanted=target(climate),value=typeof wanted==='number'&&isFinite(wanted)?wanted:min,off=climate.mode==='off',point=root.WallpanelThermostat.point(value,min,max);
    return '<button type="button" class="home-heat'+(off?' is-off':'')+'" data-action="home-heat" data-id="'+esc(climate.id)+'" aria-label="'+esc('Heizung '+roomName(climate.room)+' '+degrees(climate)+', zum Einstellen gedrückt halten')+'"'+(climate.unavailable?' disabled':'')+'><span class="home-heat-dial"><svg viewBox="0 0 200 130" aria-hidden="true"><path class="dial-track" d="M18 110 A82 82 0 0 1 182 110"/><path class="dial-fill" d="M18 110 A82 82 0 0 1 182 110" stroke-dasharray="'+(off||climate.unavailable?0:point.fraction*257.61)+' 258"/><circle class="dial-knob" cx="'+point.x+'" cy="'+point.y+'" r="10"/></svg><strong>'+esc(degrees(climate))+'</strong></span><small>'+esc(actual(climate))+'</small></button>';
  }
  function metricButton(attributes,kicker,value,detail,extra){
    return '<button type="button" class="card overview-metric'+(extra||'')+'" '+attributes+'><span class="home-kicker">'+kicker+'</span><span class="overview-value">'+value+'</span>'+(detail?'<span class="metric-detail">'+detail+'</span>':'')+'</button>';
  }
  function tile(kind){
    var d=ctx.dashboard(),w=d.weather||{},energy=d.energy&&d.energy.summary||{};
    if(kind==='weather'){return metricButton('data-view="weather"','WETTER',esc(ctx.display(w.temperature))+' °C '+ui.icon('cloud'),esc(w.stateLabel&&w.stateLabel!=='unavailable'?w.stateLabel:'Wetter nicht verfügbar')+' · '+esc(d.precipitationOutlook&&d.precipitationOutlook.text||''),' weather-metric');}
    if(kind==='energy'){return metricButton('data-action="energy"','ENERGIE',esc(ctx.display(energy.consumptionDisplay))+' '+ui.icon('energy'),'Solar '+esc(ctx.display(energy.solarPowerDisplay)));}
    if(kind==='gate'){return metricButton('data-action="gate-request" aria-label="Torsteuerung öffnen"','HOFTOR',esc(d.torVisualText||'–'),'',' gate-metric');}
    if(kind==='waste'){var next=ctx.waste()[0];return metricButton('data-action="home-waste"','ABFALL',esc(next?next.name:'–'),esc(next?next.label:'Keine Abholungen'),' waste-metric'+(next&&next.days<=1?' is-soon':''));}
    if(kind==='music'){
      var players=own(ctx.model().players),player=pickPlayer(players);
      if(!player){return '<div class="card overview-metric tile-controls"><span class="home-kicker">MUSIK</span><span class="metric-detail">Kein Musikgerät</span></div>';}
      var shuffle=ui.playMode(player,'shuffle'),repeat=ui.playMode(player,'repeat');
      return '<div class="card overview-metric tile-controls'+(shuffle||repeat?' has-modes':'')+'"><button type="button" class="tile-main" data-action="home-music" data-id="'+esc(player.id)+'"><span class="home-kicker">MUSIK · '+esc(roomName(player.room)||player.name)+'</span><span class="tile-title">'+esc(player.playing?player.title||'Läuft':player.unavailable?'Nicht erreichbar':'Keine Wiedergabe')+'</span><span class="metric-detail">'+esc(player.playing?player.subtitle||player.name:player.name)+'</span></button>'+shuffle+playButton(player)+repeat+'</div>';
    }
    if(kind==='notices'){var list=ctx.notices(),newest=list[0],text=typeof newest==='string';return metricButton('data-action="inbox-open"','HINWEISE'+(list.length>1?' · '+list.length:''),esc(newest?(text?newest:newest.title):'Keine Hinweise'),newest&&!text?esc(newest.message):'',' notices-metric'+(newest?' has-notice':''));}
    if(kind==='house'){var house=ctx.house();return metricButton('data-action="house-open"','HAUSÜBERSICHT',esc(house.lights?house.lights+(house.lights===1?' Lampe an':' Lampen an'):'Licht aus'),esc(house.heating?'Heizung '+house.heating:'Heizungen aus'),' house-metric');}
    var climates=own(ctx.model().climates),climate=pickClimate(climates);
    if(!climate){return '<div class="card overview-metric tile-controls"><span class="home-kicker">RAUMKLIMA</span><span class="metric-detail">Keine Heizung</span></div>';}
    return '<div class="card overview-metric tile-climate"><span class="home-kicker">KLIMA · '+esc(roomName(climate.room)||climate.name)+'</span><div class="home-temp">'+tempControls(climate)+'</div></div>';
  }

  /* Hat irgendein Raum Heizung oder Musik, halten die anderen den Platz frei – so stehen die Zeilen nebeneinander. */
  /* Im Raum selbst reicht „Decke“ statt „Kinderzimmer Decke“. */
  function lampTile(light,room){
    var copy={},key,name=String(light.name||'');for(key in light){copy[key]=light[key];}
    if(name.indexOf(room.name+' ')===0&&name.length>room.name.length+1){copy.name=name.slice(room.name.length+1);}
    return ui.lightTile(copy);
  }
  /* Nicht jeder Raum hat Lampen, Heizung oder Musik: Fehlendes bleibt frei, ein leerer Raum wird schmal. */
  function roomColumn(room,rows){
    var model=ctx.model(),lights=inRoom(model.lights,room.id),climate=pickClimate(inRoom(model.climates,room.id)),player=pickPlayer(inRoom(model.players,room.id)),bare=!lights.length&&!climate&&!player;
    var html='<div class="home-room'+(bare?' is-bare':'')+'"><button type="button" class="home-room-name" data-action="open-room" data-id="'+esc(room.id)+'">'+esc(room.name)+'</button>';
    if(bare){return html+'<div class="home-room-spacer"><p class="muted">Noch keine Geräte</p></div></div>';}
    if(lights.length){html+='<div class="home-room-lamps">';for(var i=0;i<lights.length;i++){html+=lampTile(lights[i],room);}html+='</div>';}
    // Ohne Lampe hält ein Platzhalter die unteren Zeilen auf gleicher Höhe.
    else{html+='<div class="home-room-spacer" aria-hidden="true"></div>';}
    if(climate){html+=dial(climate);}else if(rows.climate){html+='<div class="home-heat is-empty" aria-hidden="true"></div>';}
    if(player){html+='<div class="home-room-music"><button type="button" class="home-track" data-action="music-details" data-id="'+esc(player.id)+'"><strong>'+esc(player.playing?player.title||'Läuft':'Musik')+'</strong><small>'+esc(player.unavailable?'Nicht erreichbar':player.playing?player.subtitle||player.name:player.name)+'</small></button>'+playButton(player)+'</div>';}else if(rows.music){html+='<div class=\"home-room-music is-empty\" aria-hidden=\"true\"></div>';}
    return html+'</div>';
  }
  /* Ohne rechte Spalte haben die Räume die ganze Breite. */
  function wide(){return current().main==='rooms'&&current().side==='hide'&&ownRooms().length>3;}
  function roomsPanel(){
    var rooms=ownRooms(),full=wide(),narrow=rooms.length>(full?4:3),scrolling=rooms.length>(full?6:4),html='<section class="card home-main-panel home-rooms'+(narrow?' is-narrow':'')+(scrolling?' is-scrolling':'')+'" aria-label="Meine Räume">';
    var rows={climate:false,music:false},model=ctx.model(),i;
    for(i=0;i<rooms.length;i++){if(inRoom(model.climates,rooms[i].id).length){rows.climate=true;}if(inRoom(model.players,rooms[i].id).length){rows.music=true;}}
    for(i=0;i<rooms.length;i++){html+=roomColumn(rooms[i],rows);}
    return html+(rooms.length?'':'<p class="home-empty">Diesem iPad sind noch keine Räume zugeordnet. Das geht unter Verwaltung → Dieses Tablet.</p>')+'</section>';
  }
  /* Letztes Radarbild als ruhige Karte; Antippen öffnet Wetter mit Verlauf. */
  function radarMap(){
    if(!radar||!radar.frames||!radar.frames.length||!radar.view){return '<button type="button" class="home-radar" data-view="weather" data-render-key="none"><span class="home-radar-note">'+(radarBusy||!radarAt?'Regenkarte wird geladen …':'Regenkarte nicht verfügbar')+'</span></button>';}
    var v=radar.view,frame=radar.frames[radar.frames.length-1],max=Math.pow(2,v.z),map='',rain='';
    for(var ty=Math.floor(v.y-.8);ty<=Math.floor(v.y+.8);ty++){for(var tx=Math.floor(v.x-1.5);tx<=Math.floor(v.x+1.5);tx++){if(tx<0||ty<0||tx>=max||ty>=max){continue;}var style=' style="margin-left:'+Math.round((tx-v.x)*TILE)+'px;margin-top:'+Math.round((ty-v.y)*TILE)+'px"',path='/'+v.z+'/'+tx+'/'+ty+'.png';map+='<img alt="" src="/api/radar/tile/map/0'+path+'"'+style+'>';rain+='<img alt="" class="is-rain" src="/api/radar/tile/radar/'+Number(frame.epoch)+path+'"'+style+'>';}}
    return '<button type="button" class="home-radar" data-view="weather" data-render-key="radar'+Number(frame.epoch)+'" aria-label="Regenradar öffnen"><span class="home-radar-tiles">'+map+rain+'</span><span class="home-radar-home"></span><span class="home-radar-credit">© OpenStreetMap · RainViewer</span></button>';
  }
  function weatherPanel(){
    var d=ctx.dashboard(),w=d.weather||{},days=w.forecast||[],html='<section class="card home-main-panel home-weather" aria-label="Wetter">';
    html+='<button type="button" class="home-weather-now" data-view="weather"><strong>'+esc(ctx.display(w.temperature))+' °C</strong><span>'+esc(w.stateLabel&&w.stateLabel!=='unavailable'?w.stateLabel:'Wetter nicht verfügbar')+'<small>'+esc(d.precipitationOutlook&&d.precipitationOutlook.text||'')+'</small></span></button><div class="home-forecast">';
    for(var i=0;i<days.length&&i<5;i++){var day=days[i];html+='<article><strong>'+esc(day.weekday||'')+'</strong><span>'+esc(day.conditionLabel||'')+'</span><b>'+esc(ctx.display(day.temperature))+'°</b><small>'+esc(ctx.display(day.templow))+'°</small></article>';}
    return html+(days.length?'':'<p class="muted">Keine Vorhersage verfügbar.</p>')+'</div>'+radarMap()+'</section>';
  }
  function main(kind){return kind==='rooms'?roomsPanel():kind==='weather'?weatherPanel():ui.homeCamera();}
  function loadRadar(){
    var wanted=ui.state.view==='home'&&current().main==='weather'||ui.state.view==='outside'&&!!current().outside;
    if(radarBusy||document.hidden||!wanted||radarAt&&Date.now()-radarAt<RADAR_MS){return;}
    radarBusy=true;ctx.request('GET','/api/radar',null,function(err,data){radarBusy=false;radarAt=Date.now();if(!err){radar=data;}else{radarAt=Date.now()-RADAR_MS+60000;}ctx.changed();});
  }

  /* Temperatur in Ruhe antippen: die Anzeige folgt sofort, gesendet wird erst nach einer kurzen Pause. */
  function paint(id){var climate=find(ctx.model().climates,id),nodes=document.querySelectorAll('[data-temp="'+id+'"]');if(!climate){return;}for(var i=0;i<nodes.length;i++){nodes[i].textContent=degrees(climate);}}
  /* Wird am Halbkreis gezogen, gilt dessen Wert: eine noch wartende Eingabe über − / + verfällt. */
  function drop(id){if(local[id]){clearTimeout(local[id].timer);delete local[id];}}
  function send(id){var wanted=local[id];if(!wanted){return;}if(ctx.busy(id)){wanted.timer=setTimeout(function(){send(id);},SEND_DELAY);return;}wanted.sentAt=Date.now();ctx.temperature(id,wanted.value);}
  function adjust(id,direction){
    var climate=find(ctx.model().climates,id);if(!climate||climate.unavailable||climate.mode==='off'){return;}
    var step=climate.step||.5,wanted=local[id],base=wanted?wanted.value:typeof climate.target==='number'?climate.target:climate.min;
    if(wanted){clearTimeout(wanted.timer);}
    local[id]={value:root.WallpanelThermostat.snap(base+direction*step,climate.min,climate.max,step),sentAt:0};
    local[id].timer=setTimeout(function(){send(id);},SEND_DELAY);paint(id);
  }
  function settle(){for(var id in local){if(Object.prototype.hasOwnProperty.call(local,id)){var wanted=local[id],climate=find(ctx.model().climates,id);if(wanted.sentAt&&!ctx.busy(id)&&(!climate||Math.abs(Number(climate.target)-wanted.value)<.05||Date.now()-wanted.sentAt>4000)){delete local[id];paint(id);}}}}

  function climateList(){
    var climates=own(ctx.model().climates),html='<div class="home-dialog-climates">';
    for(var i=0;i<climates.length;i++){html+='<section class="card thermostat-card"><p class="muted">'+esc(roomName(climates[i].room))+'</p>'+ui.climateCard(climates[i])+'</section>';}
    return html+(climates.length?'':'<p class="muted">Keine Heizung in diesen Räumen.</p>')+'</div>';
  }
  function musicList(){
    var players=own(ctx.model().players),html='<div class="home-dialog-players">';
    for(var i=0;i<players.length;i++){var p=players[i];html+='<div class="home-room-music"><button type="button" class="home-track" data-action="music-details" data-id="'+esc(p.id)+'"><strong>'+esc(roomName(p.room)||p.name)+'</strong><small>'+esc(p.unavailable?'Nicht erreichbar':p.playing?p.title||'Läuft':p.name)+'</small></button>'+playButton(p)+'</div>';}
    return html+'</div>';
  }
  function heatCard(){var climate=find(ctx.model().climates,heatId);return climate?'<div class="home-dialog-climates"><section class="card thermostat-card'+(climate.mode==='off'?' is-off':'')+'">'+ui.climateCard(climate)+'</section></div>':'';}
  function dialogContent(){var type=ui.state.dialog&&ui.state.dialog.type;return type==='home-climate'?climateList():type==='home-music'?musicList():type==='home-heat'?heatCard():'';}
  function openList(title,type){ui.openDialog(title,'<div id="homeDialog"></div>',type);dialogHtml=dialogContent();document.getElementById('homeDialog').innerHTML=dialogHtml;}
  /* Geöffnete Listen folgen den echten Zuständen, aber nie mitten in einer Bedienung. */
  function updateDialog(){var box=document.getElementById('homeDialog');if(!box||ctx.interacting()){return;}var next=dialogContent();if(next&&next!==dialogHtml){dialogHtml=next;box.innerHTML=next;}}

  function fields(stored){
    var s=settings(stored);
    function select(id,label,options,value){var html='<div class="field"><label for="'+id+'">'+label+'</label><select id="'+id+'" data-home="1" data-value="'+value+'">';for(var i=0;i<options.length;i++){html+='<option value="'+options[i][0]+'"'+(options[i][0]===value?' selected':'')+'>'+options[i][1]+'</option>';}return html+'</select></div>';}
    var html='<div class="field wide settings-heading"><h3>Startseite</h3></div>'+select('tabletMain','Große Fläche',MAIN,s.main);
    for(var i=0;i<3;i++){html+=select('tabletTile'+i,'Kachel oben '+(i+1),TILES,s.tiles[i]);}
    html+='<p class="field wide muted">„Adventskalender“ als Kachel zeigt die Weihnachtskarte an dieser Stelle; nur dort klingelt auch das Popup.</p>';
    html+=select('tabletSide','Rechte Spalte bei „Meine Räume“',SIDE,s.side);
    var on=!!s.outside,chosen=s.outside||OUTSIDE_NEW;
    html+='<div class="field wide settings-heading"><h3>Wetterseite</h3></div><div class="field wide"><label class="checkbox-line"><input id="tabletOutside" type="checkbox"'+(on?' checked':'')+'>Wetterseite links neben Home</label><div class="outside-choices">';
    for(var j=0;j<OUTSIDE.length;j++){html+='<label class="checkbox-line"><input type="checkbox" name="outsideBlock" value="'+OUTSIDE[j][0]+'"'+(chosen.indexOf(OUTSIDE[j][0])>=0?' checked':'')+'>'+OUTSIDE[j][1]+'</label>';}
    html+='<p class="muted">Das Regenradar mit Verlauf ist immer dabei.</p></div></div>';
    html+='<div class="field wide settings-heading"><h3>Musikseite</h3></div><div class="field wide"><label class="checkbox-line"><input id="tabletMusic" type="checkbox"'+(s.music?' checked':'')+'>Musikseite rechts neben Home (drehende Schallplatte mit Albumcover)</label></div>';
    return html+'<div class="field wide"><p class="muted">Ohne rechte Spalte zeigt die Kachel „Hinweise“ die neueste Meldung.</p></div><div class="field wide"><p class="muted">Kameras bleiben unter Sicherheit und beim Klingeln sichtbar. „Meine Räume“ zeigt die unter „Name &amp; Räume“ angehakten Räume.</p></div>';
  }
  function collect(form){var tiles=[];for(var i=0;i<3;i++){var node=form.querySelector('#tabletTile'+i);if(node){tiles.push(node.value);}}var main=form.querySelector('#tabletMain'),side=form.querySelector('#tabletSide'),page=form.querySelector('#tabletOutside'),result={main:main?main.value:'camera',tiles:tiles,side:side?side.value:'show'};if(page&&page.checked){var boxes=form.querySelectorAll('[name=outsideBlock]');result.outside=[];for(var k=0;k<boxes.length;k++){if(boxes[k].checked){result.outside.push(boxes[k].value);}}}var mus=form.querySelector('#tabletMusic');if(mus&&mus.checked){result.music=true;}return result;}
  function formOf(node){while(node&&node.nodeName!=='FORM'){node=node.parentNode;}return node;}
  function setSelect(form,id,value){var node=form.querySelector('#'+id);if(node){node.value=value;node.setAttribute('data-value',value);}}
  /* Jede Kachel nur einmal: Wird eine doppelt gewählt, tauschen die beiden ihre Plätze. */
  function change(node){
    if(!node.getAttribute||!node.getAttribute('data-home')){return false;}
    var form=formOf(node),before=node.getAttribute('data-value');
    // Beim Ausblenden die Hinweise nach oben holen, damit sie nicht verschwinden (bleibt änderbar).
    if(form&&node.id==='tabletSide'&&node.value==='hide'){var has=false,k;for(k=0;k<3;k++){var tile=form.querySelector('#tabletTile'+k);if(tile&&tile.value==='notices'){has=true;}}if(!has){setSelect(form,'tabletTile2','notices');}}
    if(form&&node.id.indexOf('tabletTile')===0){for(var i=0;i<3;i++){var other=form.querySelector('#tabletTile'+i);if(other&&other!==node&&other.value===node.value){setSelect(form,other.id,before);}}}
    node.setAttribute('data-value',node.value);return true;
  }
  function action(name,id,node){
    if(name==='home-temp'){var cut=String(id).lastIndexOf(':');adjust(String(id).slice(0,cut),Number(String(id).slice(cut+1)));return true;}
    if(name==='home-climate'){openList('Raumklima','home-climate');return true;}
    if(name==='home-music'){if(own(ctx.model().players).length>1){openList('Musik','home-music');}else{ctx.musicDetails(id);}return true;}
    if(name==='home-waste'){ui.openDialog('Abfall',ctx.wasteDetails(),'home-waste');return true;}
    if(name==='home-heat'){ui.toast('Zum Einstellen gedrückt halten');return true;}
    if(name==='home-heat-open'){var heat=find(ctx.model().climates,id);if(heat){heatId=id;openList('Heizung · '+roomName(heat.room),'home-heat');}return true;}
    return false;
  }
  return {settings:current,radar:function(){return radar;},roomCount:function(){return ownRooms().length;},wide:wide,drop:drop,tile:tile,main:main,fields:fields,collect:collect,change:change,action:action,tick:function(){settle();loadRadar();updateDialog();}};
}
var api={settings:settings,create:create};
if(typeof module!=='undefined'&&module.exports){module.exports=api;}else{root.WallpanelHome=api;}
}(this));
