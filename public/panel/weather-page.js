/* Optionale Wetterseite links neben Home. Welche Abschnitte sie zeigt, wählt man je iPad. ES5. */
(function(root){'use strict';
var STATION_MS=60000,FRAMES=12,STEP_MS=550,HOLD_MS=1800,TICK_MS=250,TILE=256;
var STATION=[['outdoorTemp','Temperatur draußen'],['dailyRain','Regen heute'],['rainRate','Regenrate'],['windSpeed','Wind'],['windDirection','Windrichtung'],['uvIndex','UV-Index'],['pressure','Luftdruck'],['outdoorHumidity','Luftfeuchte']];
function create(ctx){
  var ui=ctx.ui,esc=ui.esc,station=null,failed=false,loading=false,loadedAt=0,signature='',pegel=null,pegelLoading=false,pegelAt=0,pegelSignature='';
  var frame=-1,nextAt=0,stopped=!!(root.matchMedia&&root.matchMedia('(prefers-reduced-motion: reduce)').matches);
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
  /* Elbe-Pegel (Messstelle Riesa, nächste bei Strehla). Der Server holt die Werte von PEGELONLINE und merkt sie sich zehn Minuten. */
  function elbe(){
    if(!pegel){return card('Elbe bei Riesa','<p class="muted">Wird geladen …</p>');}
    if(pegel.status!=='ok'){return card('Elbe bei Riesa','<p class="muted">'+esc(pegel.message||'Pegel nicht verfügbar.')+'</p>');}
    var state=pegel.state==='high'?'hoch':pegel.state==='low'?'niedrig':pegel.state==='normal'?'normal':'',trend=pegel.trend==='rising'?'steigend':pegel.trend==='falling'?'fallend':pegel.trend==='steady'?'gleichbleibend':'',list=[['Wasserstand',Math.round(pegel.level)+' cm']];
    if(state){list.push(['Einstufung',state]);}if(trend){list.push(['Entwicklung (3 Std.)',trend]);}
    if(pegel.flow!==null&&pegel.flow!==undefined){list.push(['Durchfluss',Math.round(pegel.flow)+' m³/s']);}
    if(pegel.mean!==null&&pegel.mean!==undefined){list.push(['Mittelwert',Math.round(pegel.mean)+' cm']);}
    return card('Elbe bei Riesa',rows(list,'Keine Messwerte.')+'<p class="muted">Pegel Riesa, nächste Messstelle bei Strehla · '+esc(clock(pegel.at))+' · PEGELONLINE</p>');
  }
  /* Regenradar mit Verlauf: Alle Bilder liegen übereinander, sichtbar ist immer eines. So flackert nichts. */
  function frames(){var d=ctx.radar();return d&&d.frames&&d.view?d.frames.slice(-FRAMES):[];}
  function radar(){
    var list=frames(),i,tx,ty;if(!list.length){return card('Regenradar','<p class="muted">Die Regenkarte wird geladen …</p>',' outside-radar');}
    var d=ctx.radar(),v=d.view,max=Math.pow(2,v.z),spots=[],base='',rain='';
    for(ty=Math.floor(v.y-.7);ty<=Math.floor(v.y+.7);ty++){for(tx=Math.floor(v.x-1.5);tx<=Math.floor(v.x+1.5);tx++){if(tx<0||ty<0||tx>=max||ty>=max){continue;}spots.push({path:'/'+v.z+'/'+tx+'/'+ty+'.png',style:' style="margin-left:'+Math.round((tx-v.x)*TILE)+'px;margin-top:'+Math.round((ty-v.y)*TILE)+'px"'});}}
    for(i=0;i<spots.length;i++){base+='<img alt="" src="/api/radar/tile/map/0'+spots[i].path+'"'+spots[i].style+'>';}
    for(i=0;i<list.length;i++){rain+='<span class="outside-radar-frame" data-frame="'+i+'">';for(var s=0;s<spots.length;s++){rain+='<img alt="" src="/api/radar/tile/radar/'+Number(list[i].epoch)+spots[s].path+'"'+spots[s].style+'>';}rain+='</span>';}
    if(frame<0||frame>=list.length){frame=list.length-1;}
    return card('Regenradar','<button type="button" class="outside-radar-map" data-view="weather" data-render-key="'+Number(list[list.length-1].epoch)+'" aria-label="Wetterdetails öffnen"><span class="outside-radar-tiles">'+base+rain+'</span><span class="home-radar-home"></span><span class="home-radar-credit">© OpenStreetMap · RainViewer</span></button>'
      +'<div class="outside-radar-controls"><button type="button" class="button outside-radar-play" data-action="outside-radar-play" aria-label="'+(stopped?'Verlauf abspielen':'Verlauf anhalten')+'">'+(stopped?'▶':'❚❚')+'</button><span class="outside-radar-bar"><i style="width:'+share(list)+'%"></i></span><strong class="outside-radar-time">'+esc(label(list))+'</strong></div>'
      +(d.summary?'<p class="muted">'+esc(d.summary)+'</p>':''),' outside-radar');
  }
  function clock(iso){var date=new Date(iso);return isNaN(date.getTime())?'':('0'+date.getHours()).slice(-2)+':'+('0'+date.getMinutes()).slice(-2)+' Uhr';}
  function label(list){return frame===list.length-1?'Jetzt · '+clock(list[frame].time):clock(list[frame].time);}
  function share(list){return Math.round((frame+1)/list.length*100);}
  function paint(){
    var list=frames(),nodes=document.querySelectorAll('.outside-radar-frame');if(!list.length||!nodes.length){return;}
    if(frame<0||frame>=list.length){frame=list.length-1;}
    for(var i=0;i<nodes.length;i++){var shownNow=Number(nodes[i].getAttribute('data-frame'))===frame?'visible':'hidden';if(nodes[i].style.visibility!==shownNow){nodes[i].style.visibility=shownNow;}}
    var time=document.querySelector('.outside-radar-time'),bar=document.querySelector('.outside-radar-bar i');
    if(time&&time.textContent!==label(list)){time.textContent=label(list);}
    if(bar){bar.style.width=share(list)+'%';}
  }
  /* Der neueste Stand bleibt etwas länger stehen, dann beginnt der Verlauf von vorn. */
  function play(){
    if(ui.state.view!=='outside'||document.hidden){return;}var list=frames(),at=Date.now();
    if(!stopped&&list.length&&at>=nextAt){frame=(frame+1)%list.length;nextAt=at+(frame===list.length-1?HOLD_MS:STEP_MS);}
    paint();
  }
  if(root.setInterval&&root.document){root.setInterval(play,TICK_MS);}
  /* Nur der Knopf ändert sich; die Seite wird nicht neu gezeichnet. */
  function action(name){
    if(name!=='outside-radar-play'){return false;}stopped=!stopped;nextAt=0;var node=document.querySelector('.outside-radar-play');
    if(node){node.textContent=stopped?'▶':'❚❚';node.setAttribute('aria-label',stopped?'Verlauf abspielen':'Verlauf anhalten');}return true;
  }
  function view(){
    var html='<div class="outside-page">'+hero()+'<div class="outside-grid">';
    if(has('forecast')){html+=forecast();}
    if(has('station')){html+=measurements();}
    if(has('pegel')){html+=elbe();}
    html+=radar();
    return html+'</div></div>';
  }
  function tickPegel(){
    if(!has('pegel')||pegelLoading||Date.now()-pegelAt<STATION_MS*5){return;}
    pegelLoading=true;ctx.request('GET','/api/elbe-pegel',null,function(err,data){pegelLoading=false;pegelAt=Date.now();pegel=err?{status:'unavailable',message:'Elbe-Pegel derzeit nicht erreichbar.'}:data;var next=JSON.stringify(pegel);if(next!==pegelSignature){pegelSignature=next;ctx.changed();}});
  }
  function tick(){
    if(ui.state.view!=='outside'||document.hidden){return;}tickPegel();
    if(loading||!has('station')||Date.now()-loadedAt<STATION_MS){return;}
    loading=true;ctx.request('GET','/api/wetterstation',null,function(err,data){loading=false;loadedAt=Date.now();failed=!!err;if(!err){station=data;}var next=JSON.stringify([failed,station&&STATION.map(function(s){var m=station[s[0]];return m&&(m.display||m.value);})]);if(next!==signature){signature=next;ctx.changed();}});
  }
  return {view:view,tick:tick,action:action,play:play,paint:paint};
}
var api={create:create};
if(typeof module!=='undefined'&&module.exports){module.exports=api;}else{root.WallpanelWeatherPage=api;}
}(this));
