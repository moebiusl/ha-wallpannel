/* Licht-Zeiten: Nachlauf nach Tor/Tür und Dauer-Schalter für Hof- und Kellerlicht. Die Werte liegen in HA, die Automationen lesen sie.
 * Fragt nur, solange die Seite offen ist; im Hintergrund nur ein leichter Abruf für die laufenden Timer auf der Startseite. ES5. */
(function(){
  'use strict';
  window.createWallpanelLichtZeiten=function(ctx){
    var ui=ctx.ui,esc=ui.esc,data=null,error='',loading=false,pollAt=0,offset=0,pending={},timers={},busy={},clockId=0;
    function pad(n){return n<10?'0'+n:String(n);}
    function german(v){return String(v).replace('.',',');}
    function left(ende){return Math.max(0,Math.round((ende-(Date.now()+offset))/1000));}
    function clock(sec){return Math.floor(sec/60)+':'+pad(sec%60);}
    function hhmm(ms){var d=new Date(ms-offset);return d.getHours()+':'+pad(d.getMinutes());}
    function signature(d){var s=[],i;for(i=0;i<d.laufend.length;i++){s.push(d.laufend[i].name+d.laufend[i].ende);}return s.join('|')+'#'+d.dauerAn.join('|');}
    function find(id){var list=data?data.bereiche:[];for(var i=0;i<list.length;i++){if(list[i].id===id){return list[i];}}return null;}
    function value(b,f){var key=b.id+'/'+f.id;return pending[key]!==undefined?pending[key]:f.wert;}
    function take(d){data=d;offset=d.now-Date.now();error='';}
    function load(force){
      if(loading||document.hidden){return;}
      if(!force&&Date.now()-pollAt<4500){return;}
      loading=true;pollAt=Date.now();
      ctx.request('GET','/api/panel/licht-zeiten',null,function(err,d){loading=false;var before=data?signature(data):'';if(err){error=String(err);}else{take(d);}if(ui.state.view==='licht'||(ui.state.view==='home'&&data&&signature(data)!==before)){ctx.changed();}});
    }
    function send(b,field,body){
      var key=b.id+'/'+field;if(busy[key]){return;}busy[key]=true;
      ctx.request('POST','/api/panel/licht-zeiten/'+b.id,body,function(err,d){
        busy[key]=false;delete pending[key];
        if(err){error=String(err);}else{take(d);}
        pollAt=Date.now();if(ui.state.view==='licht'){ctx.changed();}
      });
    }
    function step(b,f,dir){
      var key=b.id+'/'+f.id,next=Math.round((value(b,f)+dir*f.step)*100)/100;
      if(next<f.min||next>f.max){return;}
      pending[key]=next;ctx.changed();
      clearTimeout(timers[key]);timers[key]=setTimeout(function(){send(b,f.id,{feld:f.id,wert:next});},700);
    }
    function field(b,f){
      var v=value(b,f),off=!b.erreichbar;
      return '<div class="lz-row"><span class="lz-label">'+esc(f.label)+'</span><div class="lz-step" role="group" aria-label="'+esc(b.name+': '+f.label)+'">'
        +'<button type="button" class="lz-btn" data-action="lz-step" data-id="'+esc(b.id+'|'+f.id+'|-1')+'" aria-label="Weniger"'+(off||v<=f.min?' disabled':'')+'>−</button>'
        +'<strong class="lz-value" role="status">'+esc(v===null?'–':german(v))+'<small> Min.</small></strong>'
        +'<button type="button" class="lz-btn" data-action="lz-step" data-id="'+esc(b.id+'|'+f.id+'|1')+'" aria-label="Mehr"'+(off||v>=f.max?' disabled':'')+'>+</button></div></div>';
    }
    function card(b){
      var run=b.ende&&left(b.ende)>0;
      var html='<section class="card lz-card'+(b.dauer?' is-dauer':'')+'"><div class="lz-head"><h3>'+esc(b.name)+'</h3>'
        +'<button type="button" class="button lz-dauer" data-action="lz-dauer" data-id="'+esc(b.id)+'" aria-pressed="'+b.dauer+'"'+(b.erreichbar?'':' disabled')+'>'+(b.dauer?'Dauer an':'Dauer aus')+'</button></div>';
      if(!b.erreichbar){return html+'<p class="app-empty">Die Einstellungen in Home Assistant sind nicht erreichbar.</p></section>';}
      for(var i=0;i<b.felder.length;i++){html+=field(b,b.felder[i]);}
      html+='<p class="lz-state" data-lz-timer="'+esc(b.id)+'">'+(b.dauer?'Licht bleibt an, bis du auf „Dauer aus“ schaltest.':run?'Licht aus in '+clock(left(b.ende))+' Min.':'')+'</p>';
      return html+'</section>';
    }
    function view(){
      var head='<div class="app-page-head"><div><h2>Licht-Zeiten</h2><p>Das Licht bleibt an, solange Tor oder Tür offen sind – danach noch so lange</p></div><button type="button" class="button" data-action="lz-refresh">Aktualisieren</button></div>';
      if(!data){return '<div class="lz-page">'+head+(error?'<p class="app-error" role="alert">'+esc(error)+'</p>':'<p class="app-empty" role="status"><span class="panel-spinner"></span> Wird geladen …</p>')+'</div>';}
      var html='';for(var i=0;i<data.bereiche.length;i++){html+=card(data.bereiche[i]);}
      return '<div class="lz-page">'+head+(error?'<p class="app-error" role="alert">'+esc(error)+'</p>':'')+'<div class="lz-grid">'+html+'</div></div>';
    }
    function startClock(){
      if(clockId){return;}
      clockId=setInterval(function(){
        if(ui.state.view!=='licht'){clearInterval(clockId);clockId=0;return;}
        if(!data){return;}
        for(var i=0;i<data.bereiche.length;i++){var b=data.bereiche[i],n=document.querySelector('[data-lz-timer="'+b.id+'"]');if(n&&!b.dauer){var s=b.ende?left(b.ende):0;n.textContent=s>0?'Licht aus in '+clock(s)+' Min.':'';}}
        load(false);
      },1000);
    }
    /* Mitteilungen für die Startseite: laufende Timer mit Restzeit, Dauer-Schalter als Erinnerung. */
    function notices(){
      var out=[];if(!data){return out;}
      for(var i=0;i<(data.laufend||[]).length;i++){var t=data.laufend[i],s=left(t.ende);if(s>0){out.push({title:t.name,message:'Läuft bis '+hhmm(t.ende)+' Uhr'});}}
      for(var j=0;j<(data.dauerAn||[]).length;j++){out.push({title:data.dauerAn[j],message:'Dauer an – bleibt an, bis du es ausschaltest'});}
      return out;
    }
    return {
      view:view,
      tick:function(){if(ui.state.view!=='licht'){return;}load(!data);startClock();},
      poll:function(){load(false);},
      notices:notices,
      action:function(name,id){
        if(name==='lz-refresh'){load(true);return true;}
        if(name==='lz-step'){var p=String(id).split('|'),b=find(p[0]),f=null;if(b){for(var i=0;i<b.felder.length;i++){if(b.felder[i].id===p[1]){f=b.felder[i];}}}if(b&&f){step(b,f,Number(p[2]));}return true;}
        if(name==='lz-dauer'){var d=find(id);if(d){d.dauer=!d.dauer;ctx.changed();send(d,'dauer',{feld:'dauer',wert:d.dauer});}return true;}
        return false;
      }
    };
  };
})();
