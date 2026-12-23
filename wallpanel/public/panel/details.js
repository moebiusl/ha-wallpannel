/* Complete legacy detail data in responsive dialogs. ES5, no page-wide legacy scripts. */
(function () {
  'use strict';
  window.createWallpanelDetails = function (options) {
    var ui=options.ui, request=options.request, esc=ui.esc, alive=0, radarTimer=null, refreshTimer=null, radar=null, radarIndex=0, radarPlaying=false, loading=false, pending={}, tank=null;
    function el(id){return document.getElementById(id);}
    function valid(type,token){return alive===token && ui.state.dialog && ui.state.dialog.type===type;}
    function value(v){return v===undefined || v===null || v==='' || v==='unavailable' || v==='unknown'?'–':String(v).replace(/^(\d+)\.(\d+)/,'$1,$2');}
    function metric(label,v){return '<div class="detail-metric"><span>'+esc(label)+'</span><strong>'+esc(value(v))+'</strong></div>';}
    function section(title,metrics){var html='<section class="detail-section"><h3>'+esc(title)+'</h3><div class="detail-grid">';for(var i=0;i<metrics.length;i++){var m=metrics[i];if(m){html+=metric(m.label,m.display);}}return html+'</div></section>';}
    function fields(obj,keys){var result=[];for(var i=0;i<keys.length;i++){if(obj&&obj[keys[i]]){result.push(obj[keys[i]]);}}return result;}
    function open(title,type,html){ui.openDialog(title,html,type);return alive;}
    function release(){alive++;clearTimeout(radarTimer);clearInterval(refreshTimer);radarTimer=null;refreshTimer=null;radar=null;radarPlaying=false;loading=false;pending={};}
    function status(message){var n=el('detailStatus');if(n){n.textContent=message || '';}}
    function button(action,label,extra){return '<button type="button" class="button" data-action="'+action+'"'+(extra || '')+'>'+esc(label)+'</button>';}
    function spinner(label){return '<div class="detail-loading" role="status"><span class="panel-spinner"></span>'+esc(label)+'</div>';}
    function errorRetry(message,action){return '<p role="alert">'+esc(message)+'</p>'+button(action,'Erneut laden');}
    function weather(){var w=options.dashboard().weather || {},html='<div class="detail-grid detail-summary">'+metric('Wetter',w.stateLabel)+metric('Temperatur',value(w.temperature)+' °C')+metric('Luftfeuchtigkeit',value(w.humidity)+' %')+metric('Taupunkt',value(w.dewPoint)+' °C')+metric('Sichtweite',w.visibility)+metric('Bewölkung',value(w.cloudCoverage)+' %')+'</div><div id="detailWeather">'+spinner('Wetterstation wird geladen …')+'</div><section class="detail-section"><h3>Regenradar</h3><div id="detailRadar">'+spinner('Regenkarte wird geladen …')+'</div></section><div id="detailForecast"></div><p id="detailStatus" role="status"></p>';
      var token=open('Wetter & Regenkarte','weather',html);loadWeather(token);loadRadar(token);refreshTimer=setInterval(function(){loadWeather(token);},60000);
    }
    function loadWeather(token){if(loading){return;}loading=true;request('GET','/api/wetterstation',null,function(err,d){if(!valid('weather',token)){return;}if(err){loading=false;el('detailWeather').innerHTML=errorRetry(err,'weather-retry');return;}request('GET','/api/wassertank',null,function(tankError,t){loading=false;if(!valid('weather',token)){return;}tank=tankError?null:t;renderWeather(d);});});}
    function renderWeather(d){var html=section('Aktuelles Wetter',fields(d,['outdoorTemp','outdoorHumidity']))+section('Niederschlag',fields(d,['dailyRain','rainRate','monthlyRain','yearlyRain']))+section('Luftdruck und Trend',fields(d,['pressure','pressureChange3h','barometerForecast']))+section('Wind und UV',fields(d,['windSpeed','windDirection','uvIndex']));
      var bearing=Number(d.windDirection && d.windDirection.value),uv=Number(d.uvIndex && d.uvIndex.value);
      html+='<div class="weather-gauges"><div class="wind-compass" aria-label="Windrichtung '+esc(value(d.windDirection && d.windDirection.display))+'"><span>N</span><b style="-webkit-transform:rotate('+(isFinite(bearing)?bearing:0)+'deg);transform:rotate('+(isFinite(bearing)?bearing:0)+'deg)">↑</b></div><div><span class="muted">UV-Index</span><strong class="uv-reading">'+esc(value(d.uvIndex && d.uvIndex.value))+'</strong><div class="uv-scale"><i style="left:'+Math.max(0,Math.min(100,isFinite(uv)?uv/11*100:0))+'%"></i></div></div></div>';
      if(tank){html+='<section class="detail-section"><h3>Wassertank</h3><div class="tank-level"><span style="width:'+Math.max(0,Math.min(100,Number(tank.fillLevelPercent) || 0))+'%"></span><strong>'+esc(tank.fillLevelPercent===null?'–':value(tank.fillLevelPercent)+' %')+'</strong></div>'+section('Regenwasserfass',fields(tank,['liter','height','fillLevel']));
        var led=tank.led || {};if(led.entity_id){var off=['unavailable','unknown'].indexOf(led.state)>=0;html+='<div class="tank-led"><h3>LED-Matrix-Panel</h3><label class="inline-range">Helligkeit<input type="range" min="1" max="100" class="range" data-detail-led="'+esc(led.entity_id)+'" value="'+(Math.round((led.brightness || 255)/255*100))+'" aria-label="LED-Matrix Helligkeit"'+(off?' disabled':'')+'></label>'+button('tank-led',led.state==='on'?'Ausschalten':'Einschalten',' data-id="'+esc(led.entity_id)+'"'+(off?' disabled':''))+'</div>';}
        html+='</section>';}
      var mount=el('detailWeather');if(!window.WallpanelPowerFader.active()){mount.innerHTML=html;}
      var days=(d.forecast && d.forecast.forecast || options.dashboard().weather && options.dashboard().weather.forecast || []),forecast='<section class="detail-section"><h3>DWD-Vorhersage</h3><div class="forecast-details">';
      for(var i=0;i<days.length;i++){var day=days[i];forecast+='<article><strong>'+esc(day.weekday || day.datetime || '')+'</strong><span>'+esc(day.conditionLabel || day.condition || '')+'</span><b>'+esc(value(day.temperature))+'° / '+esc(value(day.templow))+'°</b>'+(day.precipitation!==undefined?'<small>'+esc(value(day.precipitation))+' mm Niederschlag</small>':'')+'</article>';}
      el('detailForecast').innerHTML=forecast+(days.length?'':'<p class="muted">Keine Vorhersage verfügbar.</p>')+'</div></section>';status('Stand: '+(d.updatedAt || ''));
    }
    function clock(iso){var d=new Date(iso);return isNaN(d.getTime())?'–':('0'+d.getHours()).slice(-2)+':'+('0'+d.getMinutes()).slice(-2);}
    // Radar: feste Karte aus Kacheln (OpenStreetMap) mit den Radarbildern der letzten zwei Stunden (RainViewer) darüber.
    var TILE=256,radarLayer=[],radarStamp=0,radarWarm=[];
    function tileUrl(kind,frame,z,x,y){return '/api/radar/tile/'+kind+'/'+(kind==='map'?0:frame.epoch)+'/'+z+'/'+x+'/'+y+'.png';}
    function loadRadar(token){request('GET','/api/radar',null,function(err,data){if(!valid('weather',token)){return;}
      if(err || !data.frames || !data.frames.length){el('detailRadar').innerHTML=errorRetry(err || 'Keine Radarbilder verfügbar.','radar-retry');return;}
      radar=data;radarIndex=data.frames.length-1;
      el('detailRadar').innerHTML='<div class="radar-map" id="radarMap"><span class="radar-home" style="left:50%;top:50%" aria-label="Zuhause"></span><span id="radarLoading" class="radar-loading">'+spinner('Radarbild lädt …')+'</span><span class="radar-credit">© OpenStreetMap · Radar: RainViewer</span></div><div class="radar-controls">'+button('radar-previous','‹',' aria-label="Vorheriges Radarbild"')+button('radar-play','Abspielen',' id="radarPlay"')+button('radar-next','›',' aria-label="Nächstes Radarbild"')+'<strong id="radarTime"></strong></div><input id="radarTimeline" type="range" class="range" min="0" max="'+(data.frames.length-1)+'" value="'+radarIndex+'" aria-label="Radar-Zeitleiste"><p id="radarNote" class="radar-note"></p><p>'+esc(data.summary || '')+'</p>';
      if(data.series && data.series.length){var points='';for(var si=0;si<data.series.length;si++){var amount=Number(data.series[si].amount);points+=(si?' ':'')+(si/(Math.max(1,data.series.length-1))*600).toFixed(1)+','+(75-Math.max(0,Math.min(70,isFinite(amount)?amount*45:0))).toFixed(1);}el('detailRadar').innerHTML+='<svg class="rain-series" viewBox="0 0 600 80" role="img" aria-label="Niederschlag in den nächsten Stunden"><polyline points="'+points+'"/></svg><small class="radar-note">Niederschlag in den nächsten Stunden (Modellprognose)</small>';}
      buildRadarMap();showFrame();});}
    // Kacheln so auslegen, dass der Standort in der Mitte des Kartenfelds liegt.
    function buildRadarMap(){var map=el('radarMap');if(!map||!radar){return;}var v=radar.view,W=map.clientWidth||600,H=map.clientHeight||300,left=v.x*TILE-W/2,top=v.y*TILE-H/2,max=Math.pow(2,v.z),html='',overlay='';radarLayer=[];
      for(var ty=Math.floor(top/TILE);ty<=Math.floor((top+H-1)/TILE);ty++){for(var tx=Math.floor(left/TILE);tx<=Math.floor((left+W-1)/TILE);tx++){if(tx<0||ty<0||tx>=max||ty>=max){continue;}var pos='left:'+Math.round(tx*TILE-left)+'px;top:'+Math.round(ty*TILE-top)+'px';
        html+='<img class="radar-tile" alt="" style="'+pos+'" src="'+tileUrl('map',null,v.z,tx,ty)+'">';overlay+='<img class="radar-tile radar-tile-rain" alt="" style="'+pos+'" data-x="'+tx+'" data-y="'+ty+'">';radarLayer.push({x:tx,y:ty});}}
      map.insertAdjacentHTML('afterbegin',html+overlay);}
    function showFrame(){if(!radar || !el('radarMap')){return;}var frame=radar.frames[radarIndex],stamp=++radarStamp,imgs=el('radarMap').querySelectorAll('.radar-tile-rain'),left=imgs.length,failed=0,z=radar.view.z;
      el('radarTime').textContent=clock(frame.time)+' Uhr · Messung';el('radarTimeline').value=String(radarIndex);if(!left){el('radarLoading').style.display='none';return;}el('radarLoading').style.display='block';
      function done(bad){if(stamp!==radarStamp || !el('radarLoading')){return;}if(bad){failed++;}left--;if(left>0){return;}el('radarLoading').style.display='none';
        el('radarNote').textContent=failed?'Einige Radarkacheln sind nicht erreichbar. Fehlende Stellen bedeuten nicht, dass es dort trocken ist.':'';
        if(radarPlaying){radarTimer=setTimeout(step,radarIndex===radar.frames.length-1?1800:700);}
        // Nächstes Bild schon im Hintergrund laden, damit die Animation nicht ruckelt.
        var next=radar.frames[(radarIndex+1)%radar.frames.length];radarWarm=[];for(var w=0;w<radarLayer.length;w++){var pre=new Image();pre.src=tileUrl('radar',next,z,radarLayer[w].x,radarLayer[w].y);radarWarm.push(pre);}}
      for(var i=0;i<imgs.length;i++){(function(img){var url=tileUrl('radar',frame,z,Number(img.getAttribute('data-x')),Number(img.getAttribute('data-y')));img.onload=function(){done(false);};img.onerror=function(){done(true);};if(img.getAttribute('src')===url && img.complete && img.naturalWidth){done(false);}else{img.setAttribute('src',url);}})(imgs[i]);}}
    function stopRadar(){radarPlaying=false;clearTimeout(radarTimer);if(el('radarPlay')){el('radarPlay').textContent='Abspielen';el('radarPlay').setAttribute('aria-pressed','false');}}
    function step(){if(!radarPlaying||!radar||!ui.state.dialog||ui.state.dialog.type!=='weather'){return;}radarIndex=(radarIndex+1)%radar.frames.length;showFrame();}
    var gateShown='';
    function holdTime(ms){var t=new Date(ms),h=t.getHours(),m=t.getMinutes();return (h<10?'0':'')+h+':'+(m<10?'0':'')+m;}
    /* Die Verlängerung läuft im Server von allein; hier nur Hinweis und Abbrechen, solange sie aktiv ist. */
    function holdMarkup(d){
      if(!d.torHold){return '';}
      return '<div class="gate-hold"><p><strong>Tor wird länger offen gehalten</strong>, höchstens bis '+holdTime(d.torHold.endsAt)+' Uhr</p>'+button('gate-hold-cancel','Abbrechen','')+'</div>';}
    function holdSend(path,body,node){var token=alive,key='hold-open';if(pending[key]){return;}gateShown='';pending[key]={};node.disabled=true;node.setAttribute('aria-busy','true');request('POST','/api/tor/'+path,body,function(err){delete pending[key];if(!valid('gate',token)){return;}if(err){updateGate(options.dashboard());status(err);return;}status('Offen halten beendet.');options.loadDashboard();setTimeout(function(){if(valid('gate',token)){options.loadDashboard();}},2500);});}
    function gateMarkup(d){var html='<div class="detail-grid">'+metric('Status',d.torVisualText || d.torStatus)+metric('Schließzeit',d.schliessZeit)+metric('Fahrzeit',d.fahrZeit)+metric('Automatik Status',d.torAutomatik?'An':'Aus')+'</div><div class="gate-slides">'+window.WallpanelSlider.html('gate-execute','AutoÖffnen',{id:'auto-open',variant:'primary',disabled:!!pending['auto-open']})+window.WallpanelSlider.html('gate-execute','Impuls',{id:'impulse',disabled:!!pending.impulse})+'</div>'+holdMarkup(d)+'<div class="gate-actions">'+button('gate-execute','+60 s',' data-id="wait60"'+(pending.wait60?' disabled aria-busy="true"':''))+'</div><div class="gate-settings">';
      var switches=[['smart-control','Smarte Steuerung','smartControl'],['automatik','Automatik','torAutomatik'],['dauer-auf','Dauer-Auf','torDauerAuf']];
      for(var i=0;i<switches.length;i++){var item=switches[i];html+='<button type="button" class="gate-setting light-toggle" data-action="gate-setting" data-id="'+item[0]+'" data-field="'+item[2]+'" aria-pressed="'+!!d[item[2]]+'"'+(pending[item[0]]?' disabled aria-busy="true"':'')+'><span class="light-copy"><strong>'+item[1]+'</strong><small>'+(d[item[2]]?'An':'Aus')+'</small></span><span class="apple-switch"><i></i></span></button>';}
      return html+'</div><p id="detailStatus" class="detail-updated" role="status"></p>';}
    function gate(){gateShown=gateMarkup(options.dashboard());open('Torsteuerung','gate','<div id="detailGate">'+gateShown+'</div>');options.loadDashboard();}
    function updateGate(d){if(!ui.state.dialog||ui.state.dialog.type!=='gate'||!el('detailGate')){return;}var old=el('detailStatus')&&el('detailStatus').textContent;if(window.WallpanelSlider.dragging()){return;}for(var key in pending){if(Object.prototype.hasOwnProperty.call(pending,key)){var p=pending[key];if(p.field && d[p.field]===p.expected){delete pending[key];} }}var next=gateMarkup(d);if(next===gateShown){return;}gateShown=next;el('detailGate').innerHTML=next;if(old){status(old);}}
    function gateSend(path,node,field,expected){var token=alive,key=path.split('/')[0];if(pending[key]){return;}gateShown='';pending[key]={field:field,expected:expected};node.disabled=true;node.setAttribute('aria-busy','true');request('POST','/api/tor/'+path,{},function(err){if(!valid('gate',token)){return;}if(err){delete pending[key];updateGate(options.dashboard());status(err);return;}status('Anforderung gesendet.');if(!field){setTimeout(function(){if(valid('gate',token)){delete pending[key];updateGate(options.dashboard());}},1500);}options.loadDashboard();setTimeout(function(){if(valid('gate',token)&&pending[key]){delete pending[key];updateGate(options.dashboard());status('Änderung vom Tor noch nicht bestätigt.');}},15000);});}
    function led(id,data,service){var token=alive;if(pending.led){return;}pending.led=true;request('POST','/api/entity/'+encodeURIComponent(id)+'/service',{service:service,data:data},function(err){delete pending.led;if(!valid('weather',token)){return;}if(err){status(err);}else{loadWeather(token);}});}
    function action(name,id,node){
      if(name==='gate-request'){gate();return true;}
      if(name==='gate-execute'){if(['auto-open','impulse','wait60'].indexOf(id)>=0){gateSend(id,node);}return true;}
      if(name==='gate-hold-cancel'){holdSend('hold/cancel',{},node);return true;}
      if(name==='gate-setting'){var d=options.dashboard(),field=node.getAttribute('data-field');if(['smart-control','automatik','dauer-auf'].indexOf(id)>=0){gateSend(id+'/'+(d[field]?'off':'on'),node,field,!d[field]);}return true;}
      if(name==='weather-retry'){loadWeather(alive);return true;}if(name==='radar-retry'){stopRadar();loadRadar(alive);return true;}
      if(name==='radar-play'){if(!radar){return true;}if(radarPlaying){stopRadar();}else{radarPlaying=true;node.textContent='Pause';node.setAttribute('aria-pressed','true');showFrame();}return true;}
      if(name==='radar-next'||name==='radar-previous'){stopRadar();if(radar){radarIndex=Math.max(0,Math.min(radar.frames.length-1,radarIndex+(name==='radar-next'?1:-1)));showFrame();}return true;}
      if(name==='tank-led'){if(tank && tank.led){led(id,{},tank.led.state==='on'?'turn_off':'turn_on');}return true;}
      return false;
    }
    function change(e){if(e.target.id==='radarTimeline'){stopRadar();radarIndex=Number(e.target.value);showFrame();return true;}var id=e.target.getAttribute('data-detail-led');if(id){led(id,{brightness_pct:Number(e.target.value)},'turn_on');return true;}return false;}
    return {weather:weather,gate:gate,release:release,action:action,change:change,updateGate:updateGate};
  };
})();
