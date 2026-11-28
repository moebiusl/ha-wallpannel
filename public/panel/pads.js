/* Verwaltung: Jedes iPad ist ein Menüpunkt. Wechseln ohne Fenster, das Untermenü bleibt gleich,
   ungespeicherte Änderungen bleiben je iPad erhalten. ES5. */
(function(){'use strict';
window.createWallpanelPads=function(ctx){
  var ui=ctx.ui,esc=ui.esc,current='',page='basics',drafts={},baseline={},revision=0,skip='',signature='';
  function form(){return document.querySelector('form[data-pad-form]');}
  function find(id){var list=ctx.tablets();for(var i=0;i<list.length;i++){if(list[i].id===id&&id!=='this'){return list[i];}}return null;}
  /* Vor jedem Neuzeichnen: Was im Formular steht und vom Gespeicherten abweicht, wird gemerkt. */
  function stash(){
    var node=form();if(!node){return;}var id=node.getAttribute('data-tablet-id');if(id===skip||baseline[id]===undefined){return;}
    var value=ctx.collect(node,id);if(JSON.stringify(value)===baseline[id]){delete drafts[id];}else{drafts[id]=value;}
  }
  function note(tablet,dirty){return dirty?'geändert':tablet.online?'':'offline';}
  function menu(){
    stash();var list=ctx.tablets(),html='';
    for(var i=0;i<list.length;i++){var t=list[i];if(t.id==='this'){continue;}var active=ui.state.settingsTab==='pad'&&current===t.id,dirty=!!drafts[t.id];
      html+='<button type="button" class="settings-tab pad-tab'+(active?' active':'')+(t.online?' online':'')+(dirty?' dirty':'')+'" data-action="pad-open" data-id="'+esc(t.id)+'" data-pad="'+esc(t.id)+'"'+(active?' aria-current="page"':'')+'><span class="pad-dot" aria-hidden="true"></span><span class="pad-name">'+esc(t.name)+'</span><small class="pad-note">'+note(t,dirty)+'</small></button>';}
    return html;
  }
  function button(action,label,id){return '<button type="button" class="button" data-action="'+action+'" data-id="'+esc(id)+'">'+label+'</button>';}
  function waiting(text){return '<section class="card settings-card"><p class="muted" role="status">'+text+'</p></section>';}
  function view(){
    var t=find(current);if(!t){return waiting(ctx.loaded()?'Dieses iPad ist nicht mehr in der Liste.':'iPads werden geladen …');}
    if(!ctx.ready()){return waiting('Räume werden geladen …');}
    var draft=drafts[current],profile=ctx.profile(draft||ctx.config(current),current,t.online),facts=[t.device,t.online?(t.soundState==='ready'?'Ton bereit':t.soundState==='disabled'?'Ton aus':'Ton noch nicht angetippt'):t.seenText,t.reloadPending?'Neuladen vorgemerkt':t.outdated?'Update verfügbar':''];
    return '<section class="card settings-card pad-card'+(t.online?'':' offline')+'"><div class="tablet-card-head"><h3>'+esc(t.name)+'</h3><span class="tablet-state">'+(t.online?'Online':'Offline')+'</span></div><p class="tablet-card-facts">'+esc(facts.filter(Boolean).join(' · '))+'</p>'
      +'<div class="pad-actions">'+(t.online?button('identify','Identifizieren',t.id)+button('reload-tablet','Neu laden',t.id)+button('sound-test','Test-Ton',t.id):button('tablet-remove','Entfernen',t.id))+'</div>'
      +'<form id="tabletSettings" class="pad-form" data-tablet-id="'+esc(t.id)+'" data-pad-form="'+revision+'">'+ui.tabletFields(profile,page)
      +'<div class="editor-actions"><button type="submit" class="button primary">Speichern</button><button type="button" class="button pad-discard" data-action="pad-discard"'+(draft?'':' style="display:none"')+'>Verwerfen</button></div></form></section>';
  }
  /* Markiert im Menü, bei welchem iPad noch nicht gespeichert wurde. */
  function mark(){
    var node=form();if(!node){return;}var id=node.getAttribute('data-tablet-id'),t=find(id);if(!t||baseline[id]===undefined){return;}
    var dirty=JSON.stringify(ctx.collect(node,id))!==baseline[id],tab=document.querySelector('[data-pad="'+id+'"]'),discard=node.querySelector('.pad-discard');
    if(tab){var name=tab.className.replace(/ dirty/g,'')+(dirty?' dirty':'');if(tab.className!==name){tab.className=name;}var small=tab.querySelector('.pad-note');if(small&&small.textContent!==note(t,dirty)){small.textContent=note(t,dirty);}}
    if(discard){discard.style.display=dirty?'':'none';}
  }
  function rendered(){
    skip='';var node=form();if(!node){return;}var id=node.getAttribute('data-tablet-id');
    if(!drafts[id]){baseline[id]=JSON.stringify(ctx.collect(node,id));}mark();
  }
  /* Neu zeichnen nur, wenn sich sichtbar etwas geändert hat, und nie während der Eingabe. */
  function refresh(){
    var list=ctx.tablets(),parts=[ctx.ready(),current],i;
    for(i=0;i<list.length;i++){var t=list[i];parts.push([t.id,t.name,t.online]);if(t.id===current){parts.push([t.soundState,t.reloadPending,t.outdated,ctx.config(current)]);}}
    var next=JSON.stringify(parts),focused=document.activeElement;if(next===signature||focused&&/^(INPUT|SELECT|TEXTAREA)$/.test(focused.tagName)&&focused.type!=='checkbox'){return;}
    signature=next;ui.render();
  }
  function open(id){if(!find(id)){return;}stash();current=id;ui.state.settingsTab='pad';revision++;ui.render();}
  function discard(){delete drafts[current];skip=current;revision++;ui.render();}
  function saved(id){delete drafts[id];delete baseline[id];skip=id;revision++;}
  function forget(id){saved(id);if(current===id){current='';if(ui.state.settingsTab==='pad'){ui.state.settingsTab='all';}}}
  return {menu:menu,view:view,stash:stash,mark:mark,rendered:rendered,refresh:refresh,open:open,discard:discard,saved:saved,forget:forget,page:function(id){page=id;}};
};
}());
