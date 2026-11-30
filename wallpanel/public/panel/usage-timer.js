/* Verbrauchs-Timer: Eine Kachel je Person startet den Timer, Stopp beendet ihn. Gemessen wird das ganze Haus (Wasser, Strom, Gas) – ein grobes Abbild.
 * Der Timer läuft auf dem Server, der Verlauf bleibt dort. ES5 für alte iPads. Die Seite fragt nur, solange sie offen ist. */
(function(){
  'use strict';
  window.createWallpanelUsageTimer=function(ctx){
    var ui=ctx.ui,esc=ui.esc,data=null,error='',busy=false,token=0,timerId=0,pollAt=0,offset=0,loading=false,filter='';
    function pad(n){return n<10?'0'+n:String(n);}
    function german(v,digits){return v.toFixed(digits).replace('.',',');}
    function duration(sec){sec=Math.max(0,Math.round(sec));var h=Math.floor(sec/3600),m=Math.floor(sec%3600/60),s=sec%60;return (h?h+':'+pad(m):String(m))+':'+pad(s);}
    function minutes(sec){var m=Math.round(sec/60);return (m<1?'<1':String(m))+' Min.';}
    function water(v){return v===null||v===undefined?'–':(v>=100?String(Math.round(v)):german(v,1))+' L';}
    function power(v){return v===null||v===undefined?'–':german(v,2)+' kWh';}
    function gas(v,unit){return v===null||v===undefined?'–':german(v,2)+' '+unit;}
    function clock(t){var d=new Date(t);return pad(d.getHours())+':'+pad(d.getMinutes());}
    function when(t){var d=new Date(t),n=new Date(),y=new Date(n.getTime()-86400000);var day=d.toDateString()===n.toDateString()?'Heute':d.toDateString()===y.toDateString()?'Gestern':d.getDate()+'.'+(d.getMonth()+1)+'.';return day+', '+clock(t);}
    function metric(name,text,cls){return '<div class="app-metric ut-metric '+(cls||'')+'"><span>'+esc(name)+'</span><strong>'+esc(text)+'</strong></div>';}
    function metrics(u,unit){
      var a=data.available;
      if(!a.water&&!a.power&&!a.gas){return '<p class="app-empty">Keine Zähler gefunden. Wasser, Strom oder Gas müssen in Home Assistant unter Energie eingetragen sein.</p>';}
      return '<div class="ut-metrics">'+(a.water?metric('Wasser',water(u.water),'ut-water'):'')+(a.power?metric('Strom',power(u.power),'ut-power'):'')+(a.gas?metric('Gas',gas(u.gas,unit),'ut-gas'):'')+'</div>';
    }
    function people(){
      var list=data.people||[],html='<div class="ut-people" role="group" aria-label="Timer starten für">';
      for(var i=0;i<list.length;i++){html+='<button type="button" class="ut-person" data-action="timer-start" data-id="'+esc(list[i])+'"'+(busy?' disabled':'')+'><span>'+esc(list[i])+'</span><small>Start</small></button>';}
      html+='<button type="button" class="ut-person ut-anon'+(list.length?'':' ut-only')+'" data-action="timer-start" data-id=""'+(busy?' disabled':'')+'><span>'+(list.length?'Timer '+data.nextNumber:'Start · Timer '+data.nextNumber)+'</span><small>'+(list.length?'ohne Person':'Ein Timer für das Haus')+'</small></button>';
      return html+'</div>';
    }
    function main(){
      var run=data.running,last=data.history[0],html='<section class="card ut-main">';
      if(run){
        html+='<p class="ut-state">Läuft · '+esc(run.label)+' · seit '+esc(clock(run.startedAt))+' Uhr</p><div class="ut-clock" id="utClock" role="timer" aria-live="off">'+duration(run.seconds)+'</div>'+metrics(run,data.gasUnit);
        html+='<button type="button" class="button primary ut-stop" data-action="timer-stop"'+(busy?' disabled':'')+'>Stopp</button>';
      }else{
        html+='<p class="ut-state">Bereit – Person antippen, der Timer startet sofort</p><div class="ut-clock ut-idle" id="utClock">0:00</div>';
        html+=last?'<p class="ut-last">Letzte Messung · '+esc(last.label||'ohne Person')+' · '+esc(when(last.startedAt))+' · '+esc(duration(last.seconds))+'</p>'+metrics(last,last.gasUnit):metrics({water:null,power:null,gas:null},data.gasUnit);
        html+=people();
      }
      return html+'<p class="ut-note">Gemessen wird das ganze Haus – ein grobes Abbild, andere Geräte laufen mit.</p></section>';
    }
    function chosen(){var out=[];for(var i=0;i<data.history.length;i++){var e=data.history[i];if(!filter||e.label===filter){out.push(e);}}return out;}
    function average(list,key){var sum=0,n=0;for(var i=0;i<list.length;i++){if(list[i][key]!==null&&list[i][key]!==undefined){sum+=list[i][key];n++;}}return n?sum/n:null;}
    function summary(list){
      if(!list.length){return '';}
      var parts=[list.length+(list.length===1?' Messung':' Messungen'),'Ø '+minutes(average(list,'seconds'))];
      if(data.available.water){var w=average(list,'water');if(w!==null){parts.push('Ø '+water(w));}}
      if(data.available.power){var p=average(list,'power');if(p!==null){parts.push('Ø '+power(p));}}
      return '<p class="ut-summary">'+esc(parts.join(' · '))+'</p>';
    }
    function filters(){
      var names=(data.people||[]).slice(),i,html='';
      for(i=0;i<data.history.length;i++){var l=data.history[i].label;if(l&&names.indexOf(l)<0&&/^Timer \d+$/.test(l)===false){names.push(l);}}
      if(!names.length){return '';}
      names.unshift('');
      html='<div class="ut-filter" role="group" aria-label="Verlauf filtern">';
      for(i=0;i<names.length;i++){html+='<button type="button" class="button ut-chip" data-action="timer-filter" data-id="'+esc(names[i])+'" aria-pressed="'+(filter===names[i])+'">'+esc(names[i]||'Alle')+'</button>';}
      return html+'</div>';
    }
    function nextPerson(current){var list=data.people||[],i=list.indexOf(current);return i<0?(list[0]||''):(i+1<list.length?list[i+1]:'');}
    function side(){
      var list=chosen(),html='<section class="card ut-side"><h3>Verlauf</h3>'+filters()+summary(list);
      if(!list.length){return html+'<p class="app-empty">'+(data.history.length?'Keine Messungen für diese Auswahl.':'Noch keine Messungen. Person antippen, duschen, Stopp drücken.')+'</p></section>';}
      html+='<ul class="ut-history">';
      for(var i=0;i<list.length;i++){
        var e=list[i],parts=[];
        if(data.available.water){parts.push(water(e.water));}
        if(data.available.power){parts.push(power(e.power));}
        if(data.available.gas){parts.push(gas(e.gas,e.gasUnit));}
        html+='<li class="ut-entry"><div class="ut-entry-top"><strong>'+esc(e.label||'ohne Person')+'</strong><span>'+esc(duration(e.seconds))+'</span></div><div class="ut-entry-values">'+esc(when(e.startedAt))+' · '+esc(parts.join(' · '))+'</div><div class="ut-entry-actions">'
          +((data.people||[]).length?'<button type="button" class="button ut-tag" data-action="timer-relabel" data-id="'+esc(e.id)+'" data-next="'+esc(nextPerson(e.label))+'" aria-label="Person ändern">Person ändern</button>':'')
          +'<button type="button" class="button ut-delete" data-action="timer-delete" data-id="'+esc(e.id)+'" aria-label="Eintrag löschen">Löschen</button></div></li>';
      }
      return html+'</ul></section>';
    }
    function view(){
      var head='<div class="app-page-head"><div><h2>Verbrauchs-Timer</h2><p>Person antippen, duschen, Stopp – dann steht der Verbrauch im Verlauf</p></div><button type="button" class="button" data-action="timer-refresh">Aktualisieren</button></div>';
      if(!data){return '<div class="ut-page">'+head+(error?'<p class="app-error" role="alert">'+esc(error)+'</p>':'<p class="app-empty" role="status"><span class="panel-spinner"></span> Zählerstände werden geladen …</p>')+'</div>';}
      return '<div class="ut-page">'+head+(error?'<p class="app-error" role="alert">'+esc(error)+' · Letzter bekannter Stand</p>':'')+'<div class="ut-layout">'+main()+side()+'</div></div>';
    }
    function take(d){data=d;offset=d.now-Date.now();error='';if(filter&&(d.people||[]).indexOf(filter)<0){var found=false;for(var i=0;i<d.history.length;i++){if(d.history[i].label===filter){found=true;}}if(!found){filter='';}}}
    function load(force){
      if(loading||document.hidden||ui.state.view!=='timer'){return;}
      if(!force&&Date.now()-pollAt<4500){return;}
      loading=true;pollAt=Date.now();var mine=++token;
      ctx.request('GET','/api/panel/usage-timer',null,function(err,d){loading=false;if(mine!==token&&data){return;}if(err){error=String(err);}else{take(d);}if(ui.state.view==='timer'){ctx.changed();}});
    }
    function post(name,body){
      if(busy){return;}busy=true;var mine=++token;ctx.changed();
      ctx.request('POST','/api/panel/usage-timer/'+name,body,function(err,d){busy=false;token=mine+1;if(err){error=String(err);}else{take(d);}pollAt=Date.now();if(ui.state.view==='timer'){ctx.changed();}});
    }
    function startClock(){
      if(timerId){return;}
      timerId=setInterval(function(){
        if(ui.state.view!=='timer'){clearInterval(timerId);timerId=0;return;}
        var node=document.getElementById('utClock');
        if(node&&data&&data.running){node.textContent=duration((Date.now()+offset-data.running.startedAt)/1000);}
        if(data&&data.running){load(false);}
      },1000);
    }
    return {
      view:function(){return view();},
      tick:function(){if(ui.state.view!=='timer'){return;}if(!data){load(true);}else{load(false);}startClock();},
      action:function(name,id,node){
        if(name==='timer-refresh'){load(true);return true;}
        if(name==='timer-filter'){filter=filter===id?'':id;ctx.changed();return true;}
        if(name==='timer-start'){post('start',{label:id});return true;}
        if(name==='timer-stop'){post('stop',{});return true;}
        if(name==='timer-relabel'){post('label',{id:id,label:node.getAttribute('data-next')||''});return true;}
        if(name==='timer-delete'){if(window.confirm('Diesen Eintrag löschen?')){post('delete',{id:id});}return true;}
        return false;
      }
    };
  };
})();
