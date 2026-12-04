/* Optionale Wetterseite links neben Home. Welche Abschnitte sie zeigt, wählt man je iPad. ES5. */
(function(root){'use strict';
var STATION_MS=60000;
var STATION=[['outdoorTemp','Temperatur draußen'],['dailyRain','Regen heute'],['rainRate','Regenrate'],['windSpeed','Wind'],['windDirection','Windrichtung'],['uvIndex','UV-Index'],['pressure','Luftdruck'],['outdoorHumidity','Luftfeuchte']];
function create(ctx){
  var ui=ctx.ui,esc=ui.esc,station=null,failed=false,loading=false,loadedAt=0,signature='';
  function blocks(){return ctx.blocks()||[];}
  function has(name){return blocks().indexOf(name)>=0;}
  function card(title,body,cls){return '<section class="card outside-card'+(cls||'')+'"><h3>'+title+'</h3>'+body+'</section>';}
  function rows(list,empty){if(!list.length){return '<p class="muted">'+empty+'</p>';}var html='<div class="outside-rows">';for(var i=0;i<list.length;i++){html+='<div class="outside-row"><span>'+esc(list[i][0])+'</span><strong>'+esc(list[i][1])+'</strong></div>';}return html+'</div>';}
  function shown(value){return value===undefined||value===null||value===''||value==='unavailable'||value==='unknown'?'':String(value).replace(/^(-?\d+)\.(\d+)/,'$1,$2');}
  function hero(){
    var d=ctx.dashboard(),w=d.weather||{},rain=d.precipitationOutlook&&d.precipitationOutlook.text||'',humidity=shown(w.humidity);
    return '<button type="button" class="card outside-now" data-view="weather" aria-label="Wetterdetails öffnen"><span class="outside-icon">'+ui.icon('cloud')+'</span><strong>'+esc(ctx.display(w.temperature))+' °C</strong><span class="outside-state">'+esc(w.stateLabel&&w.stateLabel!=='unavailable'?w.stateLabel:'Wetter nicht verfügbar')+'<small>'+esc(rain)+(humidity?(rain?' · ':'')+'Luftfeuchte '+esc(humidity)+' %':'')+'</small></span></button>';
  }
  function forecast(){
    var days=(ctx.dashboard().weather||{}).forecast||[],html='<div class="outside-forecast">';
    for(var i=0;i<days.length&&i<5;i++){var day=days[i];html+='<article><strong>'+esc(day.weekday||'')+'</strong><span>'+esc(day.conditionLabel||'')+'</span><b>'+esc(ctx.display(day.temperature))+'°</b><small>'+esc(ctx.display(day.templow))+'°</small></article>';}
    return card('Vorhersage',days.length?html+'</div>':'<p class="muted">Keine Vorhersage verfügbar.</p>',' is-wide');
  }
  function measurements(){
    if(!station){return card('Wetterstation','<p class="muted">'+(failed?'Die Wetterstation ist gerade nicht erreichbar.':'Wird geladen …')+'</p>');}
    var list=[],i;for(i=0;i<STATION.length;i++){var m=station[STATION[i][0]],text=m?shown(m.display!==undefined?m.display:m.value):'';if(text){list.push([STATION[i][1],text]);}}
    return card('Wetterstation',rows(list,'Keine Messwerte vorhanden.'));
  }
  function view(){
    var html='<div class="outside-page">'+hero()+'<div class="outside-grid">';
    if(has('forecast')){html+=forecast();}
    if(has('station')){html+=measurements();}
    if(has('radar')){html+=card('Regenradar',ctx.radar(),' outside-radar');}
    return html+'</div></div>';
  }
  function tick(){
    if(ui.state.view!=='outside'||document.hidden||loading||!has('station')||Date.now()-loadedAt<STATION_MS){return;}
    loading=true;ctx.request('GET','/api/wetterstation',null,function(err,data){loading=false;loadedAt=Date.now();failed=!!err;if(!err){station=data;}var next=JSON.stringify([failed,station&&STATION.map(function(s){var m=station[s[0]];return m&&(m.display||m.value);})]);if(next!==signature){signature=next;ctx.changed();}});
  }
  return {view:view,tick:tick};
}
var api={create:create};
if(typeof module!=='undefined'&&module.exports){module.exports=api;}else{root.WallpanelWeatherPage=api;}
}(this));
