/* Optionale Musikseite rechts neben Home: drehende Schallplatte mit dem Albumcover als Etikett. Je iPad einschaltbar. ES5. */
(function(root){'use strict';
/* Welcher Player wird gezeigt? Gewählter, sonst einer der laufend ist (zuerst in den Räumen dieses iPads), sonst der erste dieses iPads. */
function pick(players,own,chosen){
  var list=[],i;for(i=0;i<players.length;i++){if(!players[i].unavailable){list.push(players[i]);}}
  function inOwn(p){return own.indexOf(p.room)>=0;}
  for(i=0;i<list.length;i++){if(chosen&&list[i].id===chosen){return list[i];}}
  for(i=0;i<list.length;i++){if(list[i].playing&&inOwn(list[i])){return list[i];}}
  for(i=0;i<list.length;i++){if(list[i].playing){return list[i];}}
  for(i=0;i<list.length;i++){if(inOwn(list[i])){return list[i];}}
  return list[0]||null;
}
/* Position des Titels in Sekunden, laufend hochgerechnet seit der letzten Meldung von Home Assistant. */
function position(p,now){
  if(!p||!(p.duration>0)){return 0;}
  var pos=Number(p.position)||0;
  if(p.playing&&p.positionAt){var t=Date.parse(String(p.positionAt).replace(/\.\d+/,'').replace(/\+00:00$/,'Z'));if(t==t){pos+=Math.max(0,(now-t)/1000);}}
  return Math.max(0,Math.min(p.duration,pos));
}
/* Tonarm: ganz außen (Titelanfang) bis ganz innen (Titelende); Ruhe neben der Platte; ohne bekannte Länge (Radio) mittig. */
var ARM_REST=-4,ARM_OUT=9,ARM_IN=20;
function armAngle(p,now){
  if(!p||!p.playing){return ARM_REST;}
  if(!(p.duration>0)){return (ARM_OUT+ARM_IN)/2;}
  return ARM_OUT+(ARM_IN-ARM_OUT)*position(p,now)/p.duration;
}
function clock(sec){sec=Math.max(0,Math.round(sec));var m=Math.floor(sec/60),s=sec%60;return m+':'+(s<10?'0':'')+s;}
function create(ctx){
  var ui=ctx.ui,esc=ui.esc,chosen='',applied='';
  function players(){return ctx.players()||[];}
  function current(){return pick(players(),ctx.ownRooms()||[],chosen);}
  function armStyle(p){var d=Math.round(armAngle(p,Date.now())*100)/100;return 'transform:rotate('+d+'deg);-webkit-transform:rotate('+d+'deg)';}
  function vinyl(p){
    var art=p&&p.artwork?'<img alt="" src="'+esc(p.artwork)+'">':'<span class="vinyl-note">'+ui.icon('music')+'</span>';
    return '<div class="vinyl-wrap'+(p&&p.playing?' is-playing':'')+'" data-vinyl="'+esc((p?p.id:'')+'|'+(p&&p.artwork||''))+'"><div class="vinyl"><span class="vinyl-label">'+art+'</span><i class="vinyl-hole"></i></div><span class="vinyl-sheen"></span><span class="vinyl-arm" style="'+armStyle(p)+'"><i></i></span></div>';
  }
  /* Bis drei Geräte eine Reihe, ab vier zwei möglichst gleich lange Reihen; jede Reihe füllt die ganze Breite. */
  function chips(list,p){
    if(list.length<2){return '';}
    var per=list.length>3?Math.ceil(list.length/2):list.length,html='<div class="music-chips" role="group" aria-label="Musikgerät">';
    for(var i=0;i<list.length;i++){
      var q=list[i];if(i%per===0){html+='<div class="music-chip-row">';}
      html+='<button type="button" class="music-chip'+(p&&q.id===p.id?' is-on':'')+'" data-action="music-pick" data-id="'+esc(q.id)+'">'+(q.playing?'<span class="music-eq"><i></i><i></i><i></i></span>':'')+esc(q.name||'Musik')+'</button>';
      if(i%per===per-1||i===list.length-1){html+='</div>';}
    }
    return html+'</div>';
  }
  function progress(p){
    if(!(p.duration>0)){return '';}var pos=position(p,Date.now());
    return '<div class="music-progress"><span class="music-pos">'+clock(pos)+'</span><span class="music-bar"><i style="width:'+Math.round(pos/p.duration*1000)/10+'%"></i></span><span class="music-left">−'+clock(p.duration-pos)+'</span></div>';
  }
  function view(){
    var all=players(),list=[],i;for(i=0;i<all.length;i++){if(!all[i].unavailable){list.push(all[i]);}}
    var p=current();
    if(!p){return '<div class="music-page"><section class="card music-empty"><span class="outside-icon">'+ui.icon('music')+'</span><h2>Kein Musikgerät</h2><p class="muted">Sobald ein Lautsprecher erreichbar ist, erscheint er hier.</p></section></div>';}
    var title=p.title||'Keine Wiedergabe',sub=p.subtitle||(p.playing?'':'Zum Abspielen antippen');
    return '<div class="music-page">'+vinyl(p)+'<section class="music-side">'+chips(list,p)
      +'<div class="music-card">'+(list.length<2?'<small class="music-room">'+esc(p.name||'Musik')+'</small>':'')+'<h2 class="music-song">'+esc(title)+'</h2><p class="music-artist">'+esc(sub)+'</p>'+progress(p)
      +'<div class="music-buttons"><button type="button" class="icon-button music-skip" data-action="music-previous" data-id="'+esc(p.id)+'" aria-label="Vorheriger Titel">'+ui.icon('previous')+'</button>'
      +'<button type="button" class="icon-button music-main" data-action="music-play" data-id="'+esc(p.id)+'" aria-label="'+(p.playing?'Musik pausieren':'Musik abspielen')+'">'+ui.icon(p.playing?'pause':'play')+'</button>'
      +'<button type="button" class="icon-button music-skip" data-action="music-next" data-id="'+esc(p.id)+'" aria-label="Nächster Titel">'+ui.icon('next')+'</button></div>'
      +'<label class="inline-range player-volume"><span>Lautstärke</span><span data-range-value="'+esc(p.id)+'">'+p.volume+' %</span><input type="range" class="range" min="0" max="100" value="'+p.volume+'" data-volume="'+esc(p.id)+'" aria-label="Lautstärke"></label></div>'
      +'</section></div>';
  }
  /* Platte und Hintergrund bleiben beim Neuzeichnen stehen (sonst finge die Drehung neu an); hier wird nur nachgezogen: Drehen, Tonarm, Fortschritt. */
  /* Hintergrund der ganzen Seite: das Cover, winzig verkleinert und wieder aufgezogen = weich verschwommen (billig, auch für alte iPads). */
  function backdrop(p){
    var shell=document.querySelector('.main-shell');if(!shell){return;}
    var want=ui.state.view==='music'&&p&&p.artwork?p.artwork:'';if(want===applied){return;}applied=want;
    if(!want){shell.style.backgroundImage='';return;}
    var img=new Image();img.onload=function(){
      if(applied!==want){return;}
      try{var canvas=document.createElement('canvas');canvas.width=16;canvas.height=12;var c=canvas.getContext('2d');c.drawImage(img,0,0,16,12);
        shell.style.backgroundImage='linear-gradient(rgba(14,12,16,.42),rgba(14,12,16,.42)),url('+canvas.toDataURL('image/png')+')';shell.style.backgroundSize='100% 100%';}catch(e){applied='';}
    };img.src=want;
  }
  function paint(){
    var wrap=document.querySelector('.vinyl-wrap');
    if(!wrap||ui.state.view!=='music'){backdrop(null);return;}
    var p=current();backdrop(p);var on=!!(p&&p.playing),has=/(^| )is-playing( |$)/.test(wrap.className),now=Date.now();
    if(on&&!has){wrap.className+=' is-playing';}else if(!on&&has){wrap.className=wrap.className.replace(/ ?is-playing/,'');}
    var arm=wrap.querySelector('.vinyl-arm');if(arm&&p){var st=armStyle(p);if(arm.getAttribute('style')!==st){arm.setAttribute('style',st);}}
    if(p&&p.duration>0){
      var pos=position(p,now),bar=document.querySelector('.music-bar i'),a=document.querySelector('.music-pos'),b=document.querySelector('.music-left');
      if(bar){bar.style.width=Math.round(pos/p.duration*1000)/10+'%';}if(a){a.textContent=clock(pos);}if(b){b.textContent='−'+clock(p.duration-pos);}
    }
  }
  function action(name,id){if(name!=='music-pick'){return false;}chosen=id;ctx.changed();return true;}
  return {view:view,paint:paint,action:action,pick:pick};
}
var api={create:create,pick:pick,position:position,armAngle:armAngle};
if(typeof module!=='undefined'&&module.exports){module.exports=api;}else{root.WallpanelMusicPage=api;}
}(this));
