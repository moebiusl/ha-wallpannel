/* Tablet-Liste aufräumen: nicht mehr genutzte iPads einzeln oder gesammelt entfernen (nur nach PIN). ES5. */
(function(){'use strict';
window.createWallpanelTablets=function(ctx){
  var ui=ctx.ui,esc=ui.esc,selected={},busy=false,OLD_MS=7*86400000;
  /* „vor 3 Tagen“ hilft, alte Einträge von nur gerade ausgeschalteten iPads zu unterscheiden. */
  function seen(ms){
    if(!ms){return 'nie online';}var minutes=Math.max(0,Math.floor((Date.now()-ms)/60000));
    if(minutes<60){return 'zuletzt vor '+Math.max(1,minutes)+' Min.';}
    if(minutes<1440){var hours=Math.floor(minutes/60);return 'zuletzt vor '+hours+(hours===1?' Stunde':' Stunden');}
    var days=Math.floor(minutes/1440);return 'zuletzt vor '+days+(days===1?' Tag':' Tagen');
  }
  function offline(){var list=ctx.tablets(),result=[];for(var i=0;i<list.length;i++){if(list[i].id!=='this'&&!list[i].online){result.push(list[i]);}}return result;}
  function count(){var n=0;for(var key in selected){if(Object.prototype.hasOwnProperty.call(selected,key)&&selected[key]){n++;}}return n;}
  function slider(){var n=count();return window.WallpanelSlider.html('tablets-remove',n?(n===1?'1 iPad entfernen':n+' iPads entfernen'):'Nichts ausgewählt',{variant:'primary',disabled:!n||busy});}
  /* Knopf über der Liste; erscheint nur, wenn es etwas aufzuräumen gibt. */
  function tools(){var n=offline().length;return n?'<button type="button" class="button tablet-cleanup" data-action="tablets-cleanup">Alte iPads aufräumen ('+n+' offline)</button>':'';}
  function open(){
    var list=offline(),html='<p class="muted">Älter als eine Woche ist schon ausgewählt. Ein entferntes iPad meldet sich beim nächsten Öffnen neu an, dann ohne seine Einstellungen.</p><div class="tablet-choices">';
    selected={};busy=false;
    for(var i=0;i<list.length;i++){var t=list[i];selected[t.id]=!t.lastSeen||Date.now()-t.lastSeen>OLD_MS;
      html+='<button type="button" class="tablet-choice" data-action="tablets-toggle" data-id="'+esc(t.id)+'" aria-pressed="'+!!selected[t.id]+'"><span class="tablet-check" aria-hidden="true"></span><span><strong>'+esc(t.name)+'</strong><small>'+esc([t.roomName,t.device,seen(t.lastSeen)].filter(Boolean).join(' · '))+'</small></span></button>';}
    ui.openDialog('Alte iPads aufräumen',html+(list.length?'':'<p>Alle iPads sind online.</p>')+'</div><div id="tabletSlider">'+(list.length?slider():'')+'</div><p id="tabletStatus" role="status"></p>','tablets');
  }
  function remove(){
    if(busy){return;}var queue=[],failed=0,done=0,message='';for(var key in selected){if(selected[key]){queue.push(key);}}if(!queue.length){return;}busy=true;
    function next(){
      var id=queue.shift();
      if(!id){busy=false;ctx.removed();if(ui.state.dialog&&ui.state.dialog.type==='tablets'){ui.closeDialog(true);}ui.toast(failed?done+' entfernt, '+failed+' nicht: '+message:done===1?'1 iPad entfernt.':done+' iPads entfernt.');return;}
      ctx.request('DELETE','/api/tablets/'+encodeURIComponent(id),null,function(err){
        if(err){failed++;message=err;if(/entsperren/.test(err)){ctx.locked();failed+=queue.length;queue=[];}}else{done++;ctx.forget(id);}
        next();
      });
    }
    next();
  }
  function roomNames(t){
    var names=[],ids=t.rooms||[];for(var i=0;i<ids.length;i++){var name=ctx.roomName(ids[i]);if(name){if(ids[i]===t.room){names.unshift(name);}else{names.push(name);}}}
    return names.join(' · ')||'Noch keine Räume';
  }
  function button(action,label,id,primary){return '<button type="button" class="button'+(primary?' primary':'')+'" data-action="'+action+'" data-id="'+esc(id)+'">'+label+'</button>';}
  function card(t){
    var self=t.id==='this',facts=[];
    if(!self){facts.push(t.device);if(t.online){facts.push(t.soundState==='ready'?'Ton bereit':t.soundState==='disabled'?'Ton aus':'Ton noch nicht angetippt');}else{facts.push(t.seenText);}}
    facts.push(t.reloadPending?'Neuladen vorgemerkt':t.outdated?'Update verfügbar':'');
    return '<article class="tablet-card'+(t.online?'':' offline')+'"><div class="tablet-card-head"><h3>'+esc(t.name)+'</h3><span class="tablet-state">'+(self?'Dieses iPad':t.online?'Online':'Offline')+'</span></div><p class="tablet-card-rooms">'+esc(roomNames(t))+'</p><p class="tablet-card-facts">'+esc(facts.filter(Boolean).join(' · '))+'</p><div class="tablet-card-actions">'
      +(t.online?button('identify','Identifizieren',t.id)+button('reload-tablet','Neu laden',t.id)+button('tablet-edit','Bearbeiten',t.id,true):button('tablet-edit','Bearbeiten',t.id)+button('tablet-remove','Entfernen',t.id))+'</div></article>';
  }
  function list(){
    var all=ctx.tablets(),shown=[],online=0,i;
    for(i=0;i<all.length;i++){if(!(ctx.admin&&all[i].id==='this')){shown.push(all[i]);if(all[i].online){online++;}}}
    if(ctx.admin&&!ctx.loaded()){return ctx.failed()?'<p role="alert">Die iPads sind gerade nicht abrufbar.</p>'+button('tablets-reload-list','Erneut laden',''):'<p class="muted" role="status">iPads werden geladen …</p>';}
    var html='<div class="tablet-toolbar"><span class="pill">'+online+' von '+shown.length+' online</span>'+(shown.length?button('reload-all','Alle neu laden',''):'')+tools()+'</div>';
    if(!shown.length){return html+'<p class="muted">Noch kein Wand-iPad angemeldet. Dort das Wallpanel einmal öffnen.</p>';}
    html+='<div class="tablet-cards">';for(i=0;i<shown.length;i++){html+=card(shown[i]);}return html+'</div>';
  }
  function action(name,id,button){
    if(name==='tablets-cleanup'){open();return true;}
    if(name==='tablets-toggle'){selected[id]=!selected[id];button.setAttribute('aria-pressed',String(selected[id]));var box=document.getElementById('tabletSlider');if(box){box.innerHTML=slider();}return true;}
    if(name==='tablets-remove'){remove();return true;}
    return false;
  }
  return {seen:seen,list:list,action:action};
};
}());
