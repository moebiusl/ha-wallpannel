/* Add-on-Update im Panel: Hinweis in den Einstellungen, Installation per Knopf, Fortschritt und danach „Alle iPads neu laden“. ES5. */
(function(){'use strict';
window.createWallpanelAddonUpdate=function(ctx){
  var ui=ctx.ui,esc=ui.esc,data=null,busy=false,offline=false,mine=false,posting=false,timer=null,KEY='wallpanelAddonInstall';
  try{mine=window.sessionStorage.getItem(KEY)==='1';}catch(_e){mine=false;}
  function remember(on){mine=on;try{if(on){window.sessionStorage.setItem(KEY,'1');}else{window.sessionStorage.removeItem(KEY);}}catch(_e){/* ohne Speicher */}}
  function installing(){return !!(data&&data.state==='installing')||(mine&&offline);}
  function available(){return !!(data&&data.available);}
  /* Schmale Meldung für alle iPads, solange installiert wird. */
  function banner(){
    var node=document.getElementById('addonBanner'),on=installing();
    if(!on){if(node){node.style.display='none';}return;}
    if(!node){node=document.createElement('div');node.id='addonBanner';node.className='addon-banner';node.setAttribute('role','status');document.body.appendChild(node);}
    var text=offline?'Wallpanel startet neu …':'Update wird installiert …';
    if(node.textContent!==text){node.textContent=text;}if(node.style.display!=='block'){node.style.display='block';}
  }
  function changed(){banner();if(ctx.changed){ctx.changed();}if(ctx.indicators){ctx.indicators();}}
  function dismiss(){ctx.request('POST','/api/addon-update/dismiss',{},function(){});}
  function finished(){
    if(!mine||!data){return;}
    if(data.state==='done'){
      remember(false);
      ui.openDialog('Update installiert','<p>Version '+esc(data.to||data.version)+' ist installiert. Die iPads laden die neue Oberfläche beim Neuladen.</p><button type="button" class="button primary" data-action="addon-reload-all">Alle iPads neu laden</button><button type="button" class="button" data-action="addon-later">Später</button>','addon');
    }else if(data.state==='failed'){
      remember(false);ui.toast('Update fehlgeschlagen: '+(data.message||'unbekannter Fehler'));dismiss();
    }
  }
  function schedule(){if(timer){clearTimeout(timer);}timer=setTimeout(poll,installing()?3000:60000);}
  function poll(){
    if(busy){return;}
    if(document.hidden&&!mine){schedule();return;}
    busy=true;
    ctx.request('GET','/api/addon-update',null,function(err,result){
      busy=false;
      if(err){offline=true;}else{offline=false;data=result;finished();}
      changed();schedule();
    });
  }
  function steps(){
    var done=data&&data.state==='done',at=done?2:offline?1:0,names=['Herunterladen und installieren','Wallpanel startet neu','Fertig'],html='<ol class="update-steps">';
    for(var i=0;i<names.length;i++){html+='<li class="'+(i<at||done?'done':i===at?'current':'')+'">'+names[i]+'</li>';}
    return html+'</ol>';
  }
  /* Karte für Verwaltung → Add-ons & Info. */
  function card(){
    if(!data){return '';}
    var body='';
    if(installing()){body='<p>Version '+esc(data.to||data.latest)+' wird installiert. Das dauert einige Minuten, die Oberfläche ist kurz nicht erreichbar.</p>'+steps();}
    else if(data.state==='done'){body='<p>Version '+esc(data.to||data.version)+' ist installiert.</p><div class="admin-actions"><button type="button" class="button primary" data-action="addon-reload-all">Alle iPads neu laden</button></div>';}
    else if(data.state==='failed'){body='<p role="alert">Update fehlgeschlagen: '+esc(data.message||'unbekannter Fehler')+'</p>'+(available()?'<div class="admin-actions"><button type="button" class="button primary" data-action="addon-install">Erneut versuchen</button></div>':'');}
    else if(available()){body='<p>Version '+esc(data.latest)+' ist verfügbar (installiert: '+esc(data.version)+').</p><div class="admin-actions"><button type="button" class="button primary" data-action="addon-install"'+(posting?' disabled':'')+'>Jetzt installieren</button></div>';}
    else{return '';}
    return '<section class="card settings-card"><div class="card-head"><h2>Update</h2></div>'+body+'</section>';
  }
  function install(){
    if(posting||installing()){return;}
    if(!window.confirm('Dieses Add-on jetzt aktualisieren? Das Wallpanel startet dabei neu.')){return;}
    posting=true;changed();
    ctx.request('POST','/api/addon-update/install',{},function(err){
      posting=false;
      if(err){if(/entsperren/.test(err)&&ctx.locked){ctx.locked();}ui.toast(err);changed();return;}
      remember(true);if(data){data.state='installing';data.available=false;}changed();poll();
    });
  }
  function action(name){
    if(name==='addon-install'){install();return true;}
    if(name==='addon-reload-all'){dismiss();if(ui.state.dialog&&ui.state.dialog.type==='addon'){ui.closeDialog(true);}data=data?{version:data.version,latest:data.latest,available:false,state:'idle'}:data;ctx.reloadAll();changed();return true;}
    if(name==='addon-later'){dismiss();ui.closeDialog(true);return true;}
    return false;
  }
  return {start:poll,poll:poll,available:available,installing:installing,card:card,action:action};
};
}());
