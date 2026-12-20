/* 3D-Drucker und Auto: Timer in der Kopfleiste, Karte unter „Status & Hinweise“, Kamerabild und zwei Apps.
   Nur Anzeige, es wird nichts geschaltet. Daten von /api/geraete. ES5 für alte iPads. */
(function(){'use strict';
window.createWallpanelGeraete=function(ctx){
  var ui=ctx.ui,esc=ui.esc,printers=[],cars=[],offset=0,loading=false,loadedAt=0,signature='',pillSignature='',stills={},stillBusy={};
  var ICON='<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M5 28V4h22v24M2 28h28M5 10h22M13 10v5l3 3 3-3v-5M10 24h12" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';
  function clock(ms){var d=new Date(ms),h=d.getHours(),m=d.getMinutes();return (h<10?'0':'')+h+':'+(m<10?'0':'')+m;}
  function minutesLeft(p){return p.endsAt?Math.max(0,Math.ceil((p.endsAt-Date.now()-offset)/60000)):null;}
  function short(min){if(min<60){return min+' Min.';}var h=Math.floor(min/60),r=min%60;return h+':'+(r<10?'0':'')+r+' Std.';}
  function pillText(p){var min=minutesLeft(p);if(p.status==='paused'){return 'pausiert';}if(min!==null&&p.status==='printing'){return short(min);}return p.status==='preparing'?'bereitet vor':p.progress!==null?p.progress+' %':'druckt';}
  function summary(p){
    var parts=[p.statusText],min=minutesLeft(p);
    if(p.stage){parts.push(p.stage);}else if(p.active&&p.progress!==null){parts.push(p.progress+' %');}
    if(min!==null){parts.push('noch '+short(min)+' · fertig um '+clock(p.endsAt)+' Uhr');}
    return parts.join(' · ');
  }
  function bar(value){return value===null?'':'<div class="appliance-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+value+'"><span style="width:'+Math.max(0,Math.min(100,value))+'%"></span></div>';}
  function find(id){for(var i=0;i<printers.length;i++){if(printers[i].id===id){return printers[i];}}return null;}
  function activeList(){var list=[],i;for(i=0;i<printers.length;i++){if(printers[i].active){list.push(printers[i]);}}return list;}

  /* Karte unter „Status & Hinweise“, nur solange gedruckt wird. */
  function cards(){
    var list=activeList(),html='';
    for(var i=0;i<list.length;i++){var p=list[i];html+='<button type="button" class="printer-notice'+(p.error||p.status==='paused'?' is-warning':'')+'" data-action="'+(p.cameraEntityId?'printer-camera':'printer-open')+'" data-id="'+esc(p.id)+'">'+ICON+'<span><strong>'+esc(p.job||p.name)+'</strong><small>'+esc(summary(p))+'</small>'+bar(p.progress)+'</span></button>';}
    return html;
  }
  function pills(){
    var box=document.getElementById('panelPrinterTimers');if(!box){return;}
    var list=activeList(),sig=[],i;for(i=0;i<list.length;i++){sig.push(list[i].id);}
    if(sig.join('|')!==pillSignature){
      pillSignature=sig.join('|');var html='';
      for(i=0;i<list.length;i++){html+='<button class="quick-tool boiler-pill appliance-pill" type="button" data-view="printer" data-printer-pill="'+esc(list[i].id)+'">'+ICON+'<span></span></button>';}
      box.innerHTML=html;
    }
    for(i=0;i<list.length;i++){var pill=box.querySelector('[data-printer-pill="'+list[i].id+'"]');if(!pill){continue;}var text=pillText(list[i]),label=pill.querySelector('span');if(label.textContent!==text){label.textContent=text;pill.setAttribute('aria-label',list[i].name+' · '+text);}}
  }
  function metric(label,value,warning){return '<div class="app-metric'+(warning?' is-warning':'')+'"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong></div>';}
  function amount(value,unit){return value===null?'–':String(Math.round(value)).replace(/\B(?=(\d{3})+$)/g,'.')+unit;}
  function head(title,subtitle){return '<div class="app-page-head"><div><h2>'+esc(title)+'</h2><p>'+esc(subtitle)+'</p></div></div>';}

  function printerView(){
    if(!printers.length){return '<div class="printer-page">'+head('3D-Drucker','Bambu Lab')+'<p class="app-empty">'+(loadedAt?'Kein 3D-Drucker in Home Assistant.':'Wird geladen …')+'</p></div>';}
    var html='';
    for(var i=0;i<printers.length;i++){
      var p=printers[i];
      html+=head(p.name,summary(p));
      if(p.error){html+='<p class="app-error" role="alert">Der Drucker meldet einen Fehler. Bitte am Gerät oder in Bambu Handy nachsehen.</p>';}
      if(p.cameraEntityId){html+='<section class="card app-section printer-still"><button type="button" data-action="printer-camera" data-id="'+esc(p.id)+'" aria-label="Kamerabild vergrößern">'+stillHtml(p)+'</button>'+stampHtml(p)+'</section>';}
      if(p.job){html+='<section class="card app-section printer-job">'+(p.coverEntityId?'<img alt="" src="/api/camera-image/'+esc(p.coverEntityId)+'">':'')+'<div><h3>'+esc(p.job)+'</h3>'+bar(p.progress)+'</div></section>';}
      html+='<div class="app-summary">'+metric('Fortschritt',amount(p.progress,' %'))+metric('Schicht',p.layer===null||p.layers===null?'–':p.layer+' / '+p.layers)+metric('Düse',amount(p.nozzle,' °C'))+metric('Druckbett',amount(p.bed,' °C'))+'</div>';
      if(p.spools.length){
        html+='<section class="card app-section"><h3>AMS'+(p.humidity===null?'':' · '+Math.round(p.humidity)+' % Luftfeuchte')+'</h3><div class="printer-spools">';
        for(var s=0;s<p.spools.length;s++){var spool=p.spools[s];html+='<div class="printer-spool'+(spool.active?' is-active':'')+'"><span class="spool-color'+(spool.color?'':' is-empty')+'"'+(spool.color?' style="background:'+esc(spool.color)+'"':'')+'></span><strong>'+esc(spool.name)+'</strong><small>Fach '+spool.slot+(spool.active?' · in Benutzung':'')+'</small></div>';}
        html+='</div></section>';
      }
    }
    return '<div class="printer-page">'+html+'</div>';
  }
  function state(value,yes,no){return value===null?'–':value?yes:no;}
  function carView(){
    if(!cars.length){return '<div class="car-page">'+head('Škoda','Fahrzeugdaten')+'<p class="app-empty">'+(loadedAt?'Kein Fahrzeug in Home Assistant.':'Wird geladen …')+'</p></div>';}
    var html='';
    for(var i=0;i<cars.length;i++){
      var c=cars[i],where=c.atHome===null?'Standort unbekannt':c.atHome?'Steht zu Hause':'Unterwegs';
      html+=head('Škoda '+c.name.replace(/^Škoda\s*/i,''),where);
      html+='<div class="app-summary">'+metric('Verriegelung',state(c.locked,'Verriegelt','Offen'),c.locked===false)+metric('Reichweite',amount(c.range,' km'))+(c.fuel!==null?metric('Tank',amount(c.fuel,' %'),c.fuel<=15):'')+(c.battery!==null?metric('Akku',amount(c.battery,' %'),c.battery<=20):'')+metric('Kilometerstand',amount(c.mileage,' km'))+'</div>';
      html+='<section class="card app-section"><h3>Fahrzeug</h3><div class="energy-metrics">'+metric('Türen',state(c.doorsOpen,'Offen','Zu'),c.doorsOpen)+metric('Fenster',state(c.windowsOpen,'Offen','Zu'),c.windowsOpen)+metric('Kofferraum',state(c.trunkOpen,'Offen','Zu'),c.trunkOpen)+metric('Motorhaube',state(c.bonnetOpen,'Offen','Zu'),c.bonnetOpen)+metric('Licht',state(c.lightsOn,'An','Aus'),c.lightsOn)+'</div></section>';
    }
    return '<div class="car-page">'+html+'</div>';
  }
  /* Die Druckerkamera liefert Einzelbilder, ein Livestream läuft auf alten iPads nicht: alle paar Sekunden das neueste Bild. */
  function stillUrl(p){return '/api/camera-snapshot/'+encodeURIComponent(p.cameraEntityId)+'?_='+Date.now();}
  /* Alle sichtbaren Druckerbilder (Seite und Dialog) zeigen das zuletzt geladene Bild; neu gezeichnete sofort. */
  function paintStills(){
    var nodes=document.querySelectorAll('[data-printer-still]');
    for(var i=0;i<nodes.length;i++){var still=stills[nodes[i].getAttribute('data-printer-still')];if(still&&nodes[i].getAttribute('src')!==still.url){nodes[i].src=still.url;}}
    var notes=document.querySelectorAll('[data-printer-stamp]');
    for(var j=0;j<notes.length;j++){var last=stills[notes[j].getAttribute('data-printer-stamp')];if(last&&notes[j].textContent!==last.note){notes[j].textContent=last.note;}}
  }
  function loadStill(id){
    var p=find(id);if(stillBusy[id]||!p||!p.cameraEntityId){return;}stillBusy[id]=true;
    var next=new Image(),url='/api/camera-snapshot/'+encodeURIComponent(p.cameraEntityId)+'?_='+Date.now();
    next.onload=function(){var d=new Date();stillBusy[id]=false;stills[id]={url:url,note:'Bild von '+clock(d.getTime())+':'+(d.getSeconds()<10?'0':'')+d.getSeconds()+' Uhr'};paintStills();};
    next.onerror=function(){stillBusy[id]=false;if(stills[id]){stills[id].note='Gerade kein neues Bild von der Kamera.';paintStills();}};
    next.src=url;
  }
  /* Nur solange ein Bild zu sehen ist. */
  function refreshStills(){
    if(document.hidden){return;}
    var nodes=document.querySelectorAll('[data-printer-still]');
    for(var i=0;i<nodes.length;i++){loadStill(nodes[i].getAttribute('data-printer-still'));}
  }
  function stillHtml(p){return '<img data-printer-still="'+esc(p.id)+'" alt="Kamerabild '+esc(p.name)+'">';}
  function stampHtml(p){return '<p class="printer-camera-info muted" data-printer-stamp="'+esc(p.id)+'">Bild wird geladen …</p>';}
  function openCamera(id){
    var p=find(id);if(!p||!p.cameraEntityId){return;}
    ui.openDialog(p.job||p.name,'<div class="printer-still">'+stillHtml(p)+'</div><p class="printer-camera-info" data-printer-info="'+esc(p.id)+'">'+esc(summary(p))+'</p>'+stampHtml(p),'printer-camera',p.id);
    paintStills();loadStill(id);
  }
  function afterRender(){paintStills();var nodes=document.querySelectorAll('[data-printer-still]');for(var i=0;i<nodes.length;i++){if(!stills[nodes[i].getAttribute('data-printer-still')]){loadStill(nodes[i].getAttribute('data-printer-still'));}}}
  setInterval(refreshStills,3000);
  function update(){
    pills();
    var info=document.querySelector('[data-printer-info]');
    if(info){var p=find(info.getAttribute('data-printer-info'));if(p){var text=summary(p);if(info.textContent!==text){info.textContent=text;}}}
  }
  function load(){
    if(loading||document.hidden){return;}loading=true;loadedAt=loadedAt||0;var started=Date.now();
    ctx.request('GET','/api/geraete',null,function(err,data){
      loading=false;loadedAt=started;if(err||!data||!data.printers){return;}
      printers=data.printers;cars=data.cars||[];offset=typeof data.serverTime==='number'?data.serverTime-Date.now():0;
      /* Restzeit und Ende wackeln sekündlich; neu gezeichnet wird nur bei echten Änderungen. */
      var next=JSON.stringify([printers,cars],function(key,value){return key==='endsAt'?undefined:value;});
      update();if(next!==signature){signature=next;ctx.changed();}
    });
  }
  function poll(){if(!loadedAt||Date.now()-loadedAt>=(activeList().length?10000:30000)){load();}update();}
  function action(name,id){
    if(name==='printer-camera'){openCamera(id);return true;}
    if(name==='printer-open'){ui.go('printer');return true;}
    return false;
  }
  return {poll:poll,afterRender:afterRender,action:action,cards:cards,view:function(name){return name==='printer'?printerView():name==='car'?carView():null;},hasPrinter:function(){return printers.length>0;},hasCar:function(){return cars.length>0;}};
};
})();
