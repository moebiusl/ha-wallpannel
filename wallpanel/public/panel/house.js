/* Hausübersicht: Was ist noch an? Mit Sammelaktionen per Schieberegler, z. B. beim Verlassen des Hauses. ES5. */
(function(){'use strict';
window.createWallpanelHouse=function(ctx){
  var ui=ctx.ui,esc=ui.esc,data=null,shown='',timer=null,loading=false,busy=false,token=0,temperature=17,MIN=5,MAX=25;
  var PARTS=[['lights-off','Lampen aus'],['media-pause','Musik aus'],['heating','Heizung runter']],parts={'lights-off':true,'media-pause':true,'heating':true};
  function el(id){return document.getElementById(id);}
  function active(){return ui.state.dialog&&ui.state.dialog.type==='house';}
  function number(value){return typeof value==='number'&&isFinite(value)?String(Math.round(value*10)/10).replace('.',','):'–';}
  function plural(count,one,many){return count+' '+(count===1?one:many);}
  function range(climates){
    var low=null,high=null;
    for(var i=0;i<climates.length;i++){var t=climates[i].target;if(climates[i].mode==='off'||typeof t!=='number'){continue;}if(low===null||t<low){low=t;}if(high===null||t>high){high=t;}}
    return low===null?'':low===high?number(low)+' °C':number(low)+'–'+number(high)+' °C';
  }
  function section(title,summary,body){return '<section class="house-section"><div class="house-head"><h3>'+title+'</h3><strong>'+summary+'</strong></div>'+body+'</section>';}
  function row(room,name,right){return '<div class="house-row"><div><strong>'+esc(room)+'</strong><small>'+esc(name)+'</small></div>'+right+'</div>';}
  function chosen(){var result=[];for(var i=0;i<PARTS.length;i++){if(parts[PARTS[i][0]]){result.push(PARTS[i][0]);}}return result;}
  function stepper(){return '<div class="time-step"><button type="button" class="button" data-action="house-temp" data-id="-1" aria-label="Kühler">−</button><strong>'+number(temperature)+' °C</strong><button type="button" class="button" data-action="house-temp" data-id="1" aria-label="Wärmer">+</button></div>';}
  /* Ein Schieber beim Verlassen des Hauses; Warnungen stehen darüber. Das Tor bleibt unberührt. */
  function leaveHtml(){
    var open=[],running=ctx.running(),devices=[],i,html='<section class="house-section house-leave"><div class="house-head"><h3>Wir gehen</h3></div>';
    for(i=0;i<data.openings.length;i++){open.push(data.openings[i].name);}
    for(i=0;i<running.length;i++){devices.push(running[i].name);}
    if(open.length){html+='<p class="house-warning">Noch offen: '+esc(open.join(', '))+'</p>';}
    if(devices.length){html+='<p class="house-warning">Läuft noch: '+esc(devices.join(', '))+'</p>';}
    html+='<div class="house-parts">';
    for(i=0;i<PARTS.length;i++){var id=PARTS[i][0];html+='<button type="button" class="house-part" data-action="house-part" data-id="'+id+'" aria-pressed="'+!!parts[id]+'">'+PARTS[i][1]+(id==='heating'?' auf '+number(temperature)+' °C':'')+'</button>';}
    html+='</div>'+(parts.heating?'<div class="house-target"><span>Temperatur beim Gehen</span>'+stepper()+'</div>':'');
    return html+window.WallpanelSlider.html('house-leave',chosen().length?'Wir gehen':'Nichts ausgewählt',{variant:'primary',disabled:busy||!chosen().length})+'</section>';
  }
  function waterHtml(){
    var water=data.water;if(!water||!water.available||!water.enabled){return '';}
    var until=water.pausedUntil?new Date(water.pausedUntil):null,summary=water.runningMinutes===null?'Läuft nicht':'Läuft seit '+water.runningMinutes+' Min.';
    var body=until?'<p class="muted">Wächter still bis '+('0'+until.getHours()).slice(-2)+':'+('0'+until.getMinutes()).slice(-2)+' Uhr</p><button type="button" class="button" data-action="house-water" data-id="0">Wieder melden</button>'
      :'<p class="muted">Meldet nach '+water.limitMinutes+' Minuten.</p><button type="button" class="button" data-action="house-water" data-id="120">Ich gieße: 2 Std. still</button>';
    return section('Wasser',summary,body);
  }
  function lightsHtml(){
    var lights=data.lights,body=lights.length?window.WallpanelSlider.html('house-lights-off','Alle Lampen aus',{variant:'primary',disabled:busy}):'';
    for(var i=0;i<lights.length;i++){body+=row(lights[i].room,lights[i].name,'<button type="button" class="button" data-action="house-light-off" data-id="'+esc(lights[i].id)+'" aria-label="'+esc(lights[i].name+' ausschalten')+'">Aus</button>');}
    return section('Licht',lights.length?plural(lights.length,'Lampe an','Lampen an'):'Alles aus',body);
  }
  function heatingHtml(){
    var climates=data.climates,list='',body='',heating=0,adjustable=0,differs=0,i;
    for(i=0;i<climates.length;i++){var c=climates[i];if(c.mode!=='off'){heating++;}if(c.adjustable){adjustable++;if(Math.abs(c.target-temperature)>=.05){differs++;}}
      list+=row(c.room,c.name,'<span class="house-value">'+(c.mode==='off'?'Aus':number(c.target)+' °C')+'<small>'+(c.current===null?'':'Ist '+number(c.current)+' °C')+'</small></span>');}
    if(adjustable){body+='<div class="house-target"><span>Alle Heizungen auf</span>'+stepper()+'</div>'
      +window.WallpanelSlider.html('house-heat',differs?'Auf '+number(temperature)+' °C stellen':'Schon auf '+number(temperature)+' °C',{disabled:busy||!differs})+(climates.length>heating?'<p class="muted">Ausgeschaltete Heizungen bleiben aus.</p>':'');}
    body+=list;
    var summary=!climates.length?'Keine Heizung':heating?heating+' an'+(range(climates)?' · '+range(climates):''):'Alle aus';
    return section('Heizung',summary,body);
  }
  function musicHtml(){
    var playing=data.playing,body=playing.length?window.WallpanelSlider.html('house-pause','Musik überall pausieren',{disabled:busy}):'';
    for(var i=0;i<playing.length;i++){body+=row(playing[i].room,playing[i].title||playing[i].name,'');}
    return section('Musik',playing.length?plural(playing.length,'spielt','spielen'):'Aus',body);
  }
  function otherHtml(){
    var openings=data.openings,body='',running=ctx.running(),gate=ctx.gate(),i;
    for(i=0;i<openings.length;i++){body+=row(openings[i].room,openings[i].name,'<span class="house-value is-warning">Offen</span>');}
    var html=section('Fenster & Türen',openings.length?plural(openings.length,'offen','offen'):'Nichts offen gemeldet',body);
    html+=section('Hoftor',esc(gate||'Unbekannt'),'<button type="button" class="button" data-action="gate-request">Torsteuerung öffnen</button>');
    if(running.length){var list='';for(i=0;i<running.length;i++){list+=row(running[i].name,running[i].detail,'');}html+=section('Läuft noch',plural(running.length,'Gerät','Geräte'),list);}
    return html;
  }
  function render(){
    var box=el('houseBody');if(!box||!data||window.WallpanelSlider.dragging()){return;}
    var html=leaveHtml()+lightsHtml()+heatingHtml()+musicHtml()+waterHtml()+otherHtml();if(html!==shown){shown=html;box.innerHTML=html;}
  }
  function load(){
    if(loading||!active()||document.hidden){return;}loading=true;var mine=token;
    ctx.request('GET','/api/panel/house',null,function(err,result){loading=false;if(mine!==token||!active()){return;}
      if(err){if(!data){el('houseBody').innerHTML='<p role="alert">'+esc(err)+'</p><button type="button" class="button" data-action="house-retry">Erneut laden</button>';}return;}data=result;render();});
  }
  function open(){
    release();data=null;shown='';busy=false;
    try{var saved=Number(localStorage.getItem('haWallpanel.houseTemperature'));if(saved>=MIN&&saved<=MAX){temperature=saved;}var off=JSON.parse(localStorage.getItem('haWallpanel.leaveOff')||'[]');for(var i=0;i<PARTS.length;i++){parts[PARTS[i][0]]=off.indexOf(PARTS[i][0])<0;}}catch(_e){}
    ui.openDialog('Hausübersicht','<div id="houseBody"><span class="panel-spinner" aria-label="Lädt"></span></div><p id="houseStatus" class="detail-updated" role="status"></p>','house');
    load();timer=setInterval(load,4000);
  }
  function release(){token++;clearInterval(timer);timer=null;loading=false;}
  function done(message){var node=el('houseStatus');if(node){node.textContent=message;}ui.toast(message);}
  function send(payload,success){
    if(busy){return;}busy=true;var mine=token;
    ctx.request('POST','/api/panel/house',payload,function(err,result){busy=false;if(mine!==token){return;}shown='';
      done(err||(result.failed?'Nicht alles hat reagiert ('+result.failed+' ohne Antwort).':success(result.count)));ctx.changed();setTimeout(load,1200);setTimeout(load,3500);});
  }
  function action(name,id,button){
    if(name==='house-open'){open();return true;}
    if(!active()){return false;}
    if(name==='house-retry'){load();return true;}
    if(name==='house-temp'){temperature=Math.max(MIN,Math.min(MAX,temperature+Number(id)*.5));try{localStorage.setItem('haWallpanel.houseTemperature',String(temperature));}catch(_e){}render();return true;}
    if(name==='house-part'){parts[id]=!parts[id];var skipped=[];for(var s=0;s<PARTS.length;s++){if(!parts[PARTS[s][0]]){skipped.push(PARTS[s][0]);}}try{localStorage.setItem('haWallpanel.leaveOff',JSON.stringify(skipped));}catch(_e){}render();return true;}
    if(name==='house-leave'){var selection=chosen();if(selection.length){send({action:'leave',parts:selection,temperature:temperature},function(count){return count?'Bis später! '+plural(count,'Gerät wird','Geräte werden')+' umgestellt.':'Bis später! Es war schon alles aus.';});}return true;}
    if(name==='house-water'){var current=token;button.disabled=true;ctx.request('POST','/api/panel/water-pause',{minutes:Number(id)},function(err){if(current!==token){return;}if(err){button.disabled=false;done(err);return;}shown='';load();});return true;}
    if(name==='house-lights-off'){send({action:'lights-off'},function(count){return plural(count,'Lampe wird','Lampen werden')+' ausgeschaltet.';});return true;}
    if(name==='house-heat'){var wanted=temperature;send({action:'heating',temperature:wanted},function(count){return plural(count,'Heizung wird','Heizungen werden')+' auf '+number(wanted)+' °C gestellt.';});return true;}
    if(name==='house-pause'){send({action:'media-pause'},function(){return 'Musik wird pausiert.';});return true;}
    if(name==='house-light-off'){var mine=token;button.disabled=true;ctx.request('POST','/api/entity/'+encodeURIComponent(id)+'/service',{service:'turn_off',data:{}},function(err){if(mine!==token){return;}if(err){button.disabled=false;done(err);return;}ctx.changed();setTimeout(load,800);});return true;}
    return false;
  }
  return {action:action,release:release};
};
}());
