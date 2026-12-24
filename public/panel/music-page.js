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
function create(ctx){
  var ui=ctx.ui,esc=ui.esc,chosen='';
  function players(){return ctx.players()||[];}
  function current(){return pick(players(),ctx.ownRooms()||[],chosen);}
  function vinyl(p){
    var art=p&&p.artwork?'<img alt="" src="'+esc(p.artwork)+'">':'<span class="vinyl-note">'+ui.icon('music')+'</span>';
    return '<div class="vinyl-wrap'+(p&&p.playing?' is-playing':'')+'" data-vinyl="'+esc((p?p.id:'')+'|'+(p&&p.artwork||''))+'"><div class="vinyl"><span class="vinyl-label">'+art+'</span><i class="vinyl-hole"></i></div><span class="vinyl-sheen"></span><span class="vinyl-arm"><i></i></span></div>';
  }
  function chips(list,p){
    if(list.length<2){return '';}var html='<div class="music-chips" role="group" aria-label="Musikgerät">';
    for(var i=0;i<list.length;i++){var q=list[i];html+='<button type="button" class="button music-chip'+(p&&q.id===p.id?' is-on':'')+(q.playing?' is-playing':'')+'" data-action="music-pick" data-id="'+esc(q.id)+'">'+esc(q.name||'Musik')+'</button>';}
    return html+'</div>';
  }
  function view(){
    var all=players(),list=[],i;for(i=0;i<all.length;i++){if(!all[i].unavailable){list.push(all[i]);}}
    var p=current();
    if(!p){return '<div class="music-page"><section class="card music-empty"><span class="outside-icon">'+ui.icon('music')+'</span><h2>Kein Musikgerät</h2><p class="muted">Sobald ein Lautsprecher erreichbar ist, erscheint er hier.</p></section></div>';}
    var title=p.title||'Keine Wiedergabe',sub=p.subtitle||(p.playing?'':'Zum Abspielen antippen');
    return '<div class="music-page">'+vinyl(p)+'<section class="music-side">'+chips(list,p)
      +'<small class="music-room">'+esc(p.name||'Musik')+'</small><h2 class="music-song">'+esc(title)+'</h2><p class="music-artist">'+esc(sub)+'</p>'
      +'<div class="music-buttons"><button type="button" class="icon-button music-skip" data-action="music-previous" data-id="'+esc(p.id)+'" aria-label="Vorheriger Titel">'+ui.icon('previous')+'</button>'
      +'<button type="button" class="icon-button music-main" data-action="music-play" data-id="'+esc(p.id)+'" aria-label="'+(p.playing?'Musik pausieren':'Musik abspielen')+'">'+ui.icon(p.playing?'pause':'play')+'</button>'
      +'<button type="button" class="icon-button music-skip" data-action="music-next" data-id="'+esc(p.id)+'" aria-label="Nächster Titel">'+ui.icon('next')+'</button></div>'
      +'<label class="inline-range player-volume"><span>Lautstärke</span><span data-range-value="'+esc(p.id)+'">'+p.volume+' %</span><input type="range" class="range" min="0" max="100" value="'+p.volume+'" data-volume="'+esc(p.id)+'" aria-label="Lautstärke"></label>'
      +'</section></div>';
  }
  /* Die Platte bleibt beim Neuzeichnen stehen (sonst finge die Drehung alle paar Sekunden neu an); nur Dreh-Zustand nachziehen. */
  function paint(){
    var wrap=document.querySelector('.vinyl-wrap');if(!wrap||ui.state.view!=='music'){return;}
    var p=current(),on=!!(p&&p.playing),has=/(^| )is-playing( |$)/.test(wrap.className);
    if(on&&!has){wrap.className+=' is-playing';}else if(!on&&has){wrap.className=wrap.className.replace(/ ?is-playing/,'');}
  }
  function action(name,id){if(name!=='music-pick'){return false;}chosen=id;ctx.changed();return true;}
  return {view:view,paint:paint,action:action,pick:pick};
}
var api={create:create,pick:pick};
if(typeof module!=='undefined'&&module.exports){module.exports=api;}else{root.WallpanelMusicPage=api;}
}(this));
