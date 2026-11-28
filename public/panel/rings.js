/* Klingel-Verlauf unter „Sicherheit“: Bild und Uhrzeit der letzten 7 Tage. Löschen nur nach PIN. ES5. */
(function(){'use strict';
window.createWallpanelRings=function(ctx){
  var ui=ctx.ui,esc=ui.esc,rings=null,failed=false,loading=false,loadedAt=0,signature='',busy=false,SHOWN=8,all=false;
  var DAYS=['So.','Mo.','Di.','Mi.','Do.','Fr.','Sa.'];
  function pad(n){return (n<10?'0':'')+n;}
  function when(ms){var d=new Date(ms),today=new Date(),day=new Date(ms);today.setHours(0,0,0,0);day.setHours(0,0,0,0);var diff=Math.round((today.getTime()-day.getTime())/86400000);return (diff===0?'Heute':diff===1?'Gestern':DAYS[d.getDay()]+' '+pad(d.getDate())+'.'+pad(d.getMonth()+1)+'.')+' · '+pad(d.getHours())+':'+pad(d.getMinutes())+' Uhr';}
  function url(ring){return '/api/doorbell/history/'+encodeURIComponent(ring.id)+'/image';}
  function load(force){
    if(loading||document.hidden||!force&&Date.now()-loadedAt<15000){return;}loading=true;
    ctx.request('GET','/api/doorbell/history',null,function(err,data){loading=false;loadedAt=Date.now();failed=!!err;if(!err){rings=data.rings||[];}var next=JSON.stringify([failed,rings]);if(next!==signature){signature=next;ctx.changed();}});
  }
  function section(){
    var html='<section class="card app-section"><h3>Letzte Klingeln</h3>';
    if(!rings){return html+'<p class="muted">'+(failed?'Der Verlauf ist gerade nicht erreichbar.':'Wird geladen …')+'</p></section>';}
    if(!rings.length){return html+'<p class="muted">In den letzten 7 Tagen hat niemand geklingelt.</p></section>';}
    html+='<div class="ring-list">';
    for(var i=0;i<rings.length&&(all||i<SHOWN);i++){var r=rings[i];html+='<button type="button" class="ring-card" data-action="ring-open" data-id="'+esc(r.id)+'"><span class="ring-picture">'+(r.image?'<img src="'+esc(url(r))+'" alt="">':'<span>Kein Bild</span>')+'</span><strong>'+esc(when(r.at))+'</strong></button>';}
    html+='</div><div class="ring-actions">'+(rings.length>SHOWN?'<button type="button" class="button" data-action="ring-more">'+(all?'Weniger anzeigen':'Alle '+rings.length+' anzeigen')+'</button>':'')+'<button type="button" class="button" data-action="ring-delete" data-id="all">Verlauf löschen</button></div>';
    return html+'<p class="muted">Bilder werden nach 7 Tagen gelöscht.</p></section>';
  }
  function find(id){for(var i=0;rings&&i<rings.length;i++){if(rings[i].id===id){return rings[i];}}return null;}
  function open(id){var r=find(id);if(!r){return;}ui.openDialog(when(r.at),(r.image?'<img class="ring-large" src="'+esc(url(r))+'" alt="Bild beim Klingeln">':'<p>Zu diesem Klingeln gibt es kein Bild.</p>')+'<button type="button" class="button" data-action="ring-delete" data-id="'+esc(r.id)+'">Eintrag löschen</button>','ring');}
  /* Wird erst nach geprüfter PIN-Sitzung aufgerufen. */
  function confirm(id){busy=false;ui.openDialog(id==='all'?'Ganzen Verlauf löschen?':'Eintrag löschen?',window.WallpanelSlider.html('ring-remove','Zum Löschen schieben',{id:id,variant:'primary'})+'<button type="button" class="button" data-action="dialog-close">Abbrechen</button><p id="ringStatus" role="status"></p>','ring');}
  function remove(id){
    if(busy){return;}busy=true;
    ctx.request('DELETE','/api/doorbell/history'+(id==='all'?'':'/'+encodeURIComponent(id)),null,function(err){busy=false;if(err){if(/entsperren/.test(err)){ctx.locked();}var node=document.getElementById('ringStatus');if(node){node.textContent=err;}return;}ui.closeDialog(true);ui.toast('Gelöscht');load(true);});
  }
  function action(name,id){
    if(name==='ring-open'){open(id);return true;}
    if(name==='ring-more'){all=!all;ctx.changed();return true;}
    if(name==='ring-delete'){ctx.guarded(id);return true;}
    if(name==='ring-remove'){remove(id);return true;}
    return false;
  }
  return {load:load,section:section,action:action,confirm:confirm};
};
}());
