/* Verwaltung: Meldungen („Fertig“, Wasser-Wächter) und Energiepreise. Speichern nur nach PIN. ES5. */
(function(){'use strict';
window.createWallpanelRules=function(ctx){
  var ui=ctx.ui,esc=ui.esc,data=null,error='',loading=false,busy=false;
  var TABS=[['meldungen','Meldungen'],['preise','Energiepreise'],['heizung','Heizung'],['timer','Verbrauchs-Timer']];
  var MODES={silent:'Nur Anzeige',gong:'Anzeige mit Gong',speak:'Gong und Ansage'};
  var TITLES={appliances:'„Fertig“-Meldung',water:'Wasser-Wächter',prices:'Energiepreise',heating:'Heizungsregler',timer:'Personen im Verbrauchs-Timer'};
  function isTab(id){return id==='meldungen'||id==='preise'||id==='heizung'||id==='timer';}
  function load(){if(loading){return;}loading=true;error='';ctx.request('GET','/api/house-settings',null,function(err,result){loading=false;if(err){error=err;}else{data=result;}ctx.changed();});}
  function card(title,list,kind){
    var html='<section class="card settings-card"><div class="card-head"><h2>'+esc(title)+'</h2><button type="button" class="button" data-action="rules-edit" data-id="'+kind+'">Bearbeiten</button></div><div class="admin-rows">';
    for(var i=0;i<list.length;i++){html+='<div class="admin-row"><span>'+esc(list[i][0])+'</span><strong>'+esc(list[i][1])+'</strong></div>';}
    return html+'</div></section>';
  }
  function pad(n){return (n<10?'0':'')+n+':00';}
  function names(list,ids){var result=[];for(var i=0;i<list.length;i++){if(ids.indexOf(list[i].id)>=0){result.push(list[i].name);}}return result.join(', ')||'Keine';}
  function deliveryRows(rule){return [['iPads',rule.tablets.indexOf('all')>=0?'Alle':names(data.tablets,rule.tablets)],['Art',MODES[rule.mode]],['Ruhezeit ohne Ton',rule.quiet.enabled?pad(rule.quiet.startHour)+' bis '+pad(rule.quiet.endHour):'Aus']];}
  function euros(value,unit){return value?String(value).replace('.',',')+' € je '+unit:'Nicht eingetragen';}
  function view(tab){
    if(!isTab(tab)){return '';}
    if(!data){return error?'<section class="card settings-card"><p role="alert">'+esc(error)+'</p><button type="button" class="button" data-action="rules-reload">Erneut laden</button></section>':'<section class="card settings-card"><p class="muted" role="status">Wird geladen …</p></section>';}
    var s=data.settings;
    if(tab==='heizung'){var h=s.heating || {style:'dial',snaps:[]};return card(TITLES.heating,[['Regler',h.style==='slider'?'Schieberegler':'Halbkreis'],['Rastpunkte',h.snaps.length?h.snaps.map(function(v){return String(v).replace('.',',')+' °C';}).join(', '):'Keine']],'heating')+'<p class="info-note">Gilt für alle iPads auf den Raumseiten. Der Regler rastet nahe an einem Rastpunkt ein.</p>';}
    if(tab==='timer'){var people=(s.timer&&s.timer.people)||[];return card(TITLES.timer,[['Personen',people.length?people.join(', '):'Keine – die Timer heißen „Timer 1“, „Timer 2“ …']],'timer')+'<p class="info-note">Die App „Verbrauchs-Timer“ wird je iPad unter Einstellungen → Dieses Tablet eingeschaltet. Für jede Person gibt es dort eine Start-Kachel; der Verlauf zeigt je Person Durchschnitt und Anzahl.</p>';}
    if(tab==='preise'){return card('Energiepreise',[['Strom',euros(s.prices.grid,'kWh')],['Gas',euros(s.prices.gas,'kWh')],['Gas: kWh je m³',String(s.prices.gasFactor).replace('.',',')],['Wasser',euros(s.prices.water,'m³')]],'prices');}
    var included=[];for(var i=0;i<data.appliances.length;i++){if(s.appliances.excluded.indexOf(data.appliances[i].id)<0){included.push(data.appliances[i].name);}}
    return card(TITLES.appliances,[['Status',s.appliances.enabled?'An':'Aus'],['Geräte',included.join(', ')||'Keine']].concat(deliveryRows(s.appliances)),'appliances')
      +card(TITLES.water,[['Status',s.water.enabled?'An':'Aus'],['Meldet nach',s.water.minutes+' Minuten ohne längere Pause']].concat(deliveryRows(s.water)),'water');
  }
  function check(name,value,label,checked){return '<label class="checkbox-line"><input type="checkbox" name="'+name+'" value="'+esc(value)+'"'+(checked?' checked':'')+'>'+esc(label)+'</label>';}
  function select(name,label,options,current){var html='<div class="field"><label>'+esc(label)+'<select name="'+name+'">';for(var i=0;i<options.length;i++){html+='<option value="'+esc(options[i][0])+'"'+(String(options[i][0])===String(current)?' selected':'')+'>'+esc(options[i][1])+'</option>';}return html+'</select></label></div>';}
  function deliveryFields(rule){
    var all=rule.tablets.indexOf('all')>=0,hours=[],i,list='';for(i=0;i<24;i++){hours.push([i,pad(i)]);}
    for(i=0;i<data.tablets.length;i++){list+=check('tablet',data.tablets[i].id,data.tablets[i].name,rule.tablets.indexOf(data.tablets[i].id)>=0);}
    return '<fieldset class="rules-group"><legend>iPads</legend><label class="checkbox-line"><input type="checkbox" name="allTablets" data-rules-all="1"'+(all?' checked':'')+'>Alle iPads</label><div data-rules-tablets style="display:'+(all?'none':'block')+'">'+list+'</div></fieldset>'
      +select('mode','Art',[['silent',MODES.silent],['gong',MODES.gong],['speak',MODES.speak]],rule.mode)
      +'<fieldset class="rules-group"><legend>Ruhezeit</legend>'+check('quiet','1','In dieser Zeit nur anzeigen, ohne Ton',rule.quiet.enabled)+'<div class="rules-hours">'+select('quietStart','Von',hours,rule.quiet.startHour)+select('quietEnd','Bis',hours,rule.quiet.endHour)+'</div></fieldset>';
  }
  function number(name,label,value){return '<div class="field"><label>'+esc(label)+'<input type="text" inputmode="decimal" name="'+name+'" value="'+(value?String(value).replace('.',','):'')+'" placeholder="0,00" maxlength="8"></label></div>';}
  function edit(kind){
    if(!data){ui.toast('Daten werden noch geladen.');return;}
    var s=data.settings,body='',i;
    if(kind==='heating'){var h=s.heating || {style:'dial',snaps:[]};body=select('style','Regler auf den Raumseiten',[['dial','Halbkreis'],['slider','Schieberegler']],h.style)+'<div class="field"><label>Rastpunkte in °C, durch Leerzeichen getrennt<input type="text" inputmode="decimal" name="snaps" value="'+esc(h.snaps.join(' ').replace(/\./g,','))+'" placeholder="18 20 22" maxlength="60"></label></div><p class="muted">Höchstens 6 Werte zwischen 5 und 30 °C, in halben Grad. Leer lassen = kein Einrasten.</p>';}
    else if(kind==='timer'){var list=(s.timer&&s.timer.people)||[];for(i=0;i<8;i++){body+='<div class="field"><label>Person '+(i+1)+'<input type="text" name="person" value="'+esc(list[i]||'')+'" maxlength="24" autocomplete="off" placeholder="'+(i===0?'z. B. Kind 1':'')+'"></label></div>';}body+='<p class="muted">Höchstens 8 Namen, leer lassen entfernt eine Person. Alte Einträge im Verlauf behalten ihren Namen.</p>';}
    else if(kind==='prices'){body=number('grid','Strom in € je kWh',s.prices.grid)+number('gas','Gas in € je kWh',s.prices.gas)+number('gasFactor','Gas: kWh je m³ (Brennwert × Zustandszahl, steht auf der Rechnung)',s.prices.gasFactor)+number('water','Wasser mit Abwasser in € je m³',s.prices.water)+'<p class="muted">Leer lassen blendet die Kosten aus.</p>';}
    else{
      body=check('enabled','1','Meldung einschalten',s[kind].enabled);
      if(kind==='appliances'){var devices='';for(i=0;i<data.appliances.length;i++){devices+=check('device',data.appliances[i].id,data.appliances[i].name,s.appliances.excluded.indexOf(data.appliances[i].id)<0);}body+='<fieldset class="rules-group"><legend>Geräte</legend>'+(devices||'<p class="muted">Keine Hausgeräte gefunden.</p>')+'</fieldset>';}
      else{var minutes=[];for(i=0;i<data.waterMinutes.length;i++){minutes.push([data.waterMinutes[i],data.waterMinutes[i]+' Minuten']);}body+=select('minutes','Melden, wenn Wasser so lange läuft',minutes,s.water.minutes);}
      body+=deliveryFields(s[kind]);
    }
    ui.openDialog(TITLES[kind],'<form id="rulesForm" data-kind="'+kind+'" class="rules-form">'+body+'<p id="rulesStatus" class="pin-status" role="status"></p><button type="submit" class="button primary">Speichern</button></form>','rules');
  }
  function field(form,name){return form.querySelector('[name='+name+']');}
  function checked(form,name){var nodes=form.querySelectorAll('[name='+name+']'),result=[];for(var i=0;i<nodes.length;i++){if(nodes[i].checked){result.push(nodes[i].value);}}return result;}
  function status(text){var node=document.getElementById('rulesStatus');if(node){node.textContent=text;}}
  function decimal(form,name){var text=field(form,name).value.replace(/\s/g,'').replace(',','.');if(!text){return 0;}return /^\d+(\.\d+)?$/.test(text)?Number(text):NaN;}
  function collect(form,kind){
    var i;
    if(kind==='heating'){
      var parts=field(form,'snaps').value.split(/[\s;]+/),snaps=[];
      for(i=0;i<parts.length;i++){if(!parts[i]){continue;}var n=Number(parts[i].replace(',','.'));if(!(n>=5&&n<=30)){return {error:'Bitte Werte zwischen 5 und 30 eintragen, zum Beispiel 18 20 22.'};}n=Math.round(n*2)/2;if(snaps.indexOf(n)<0){snaps.push(n);}}
      if(snaps.length>6){return {error:'Höchstens 6 Rastpunkte.'};}
      snaps.sort(function(a,b){return a-b;});return {value:{style:field(form,'style').value==='slider'?'slider':'dial',snaps:snaps}};
    }
    if(kind==='timer'){var inputs=form.querySelectorAll('[name=person]'),seen={},people=[];for(i=0;i<inputs.length;i++){var nm=inputs[i].value.replace(/\s+/g,' ').replace(/^ | $/g,'');if(!nm){continue;}if(nm.length>24){return {error:'Namen dürfen höchstens 24 Zeichen haben.'};}if(seen[nm.toLowerCase()]){return {error:'„'+nm+'“ steht doppelt in der Liste.'};}seen[nm.toLowerCase()]=1;people.push(nm);}return {value:{people:people}};}
    if(kind==='prices'){var prices={grid:decimal(form,'grid'),gas:decimal(form,'gas'),gasFactor:decimal(form,'gasFactor'),water:decimal(form,'water')};
      var limits={grid:5,gas:5,gasFactor:20,water:50};for(var key in limits){if(!(prices[key]>=0&&prices[key]<=limits[key])){return {error:'Bitte nur Zahlen eintragen, zum Beispiel 0,32.'};}}return {value:prices};}
    var value={enabled:checked(form,'enabled').length>0,tablets:field(form,'allTablets').checked?['all']:checked(form,'tablet'),mode:field(form,'mode').value,quiet:{enabled:checked(form,'quiet').length>0,startHour:Number(field(form,'quietStart').value),endHour:Number(field(form,'quietEnd').value)}};
    if(value.enabled&&!value.tablets.length){return {error:'Bitte mindestens ein iPad wählen.'};}
    if(kind==='water'){value.minutes=Number(field(form,'minutes').value);}
    else{value.excluded=[];var devices=form.querySelectorAll('[name=device]');for(i=0;i<devices.length;i++){if(!devices[i].checked){value.excluded.push(devices[i].value);}}}
    return {value:value};
  }
  function submit(event){
    var form=event.target;if(form.id!=='rulesForm'){return false;}
    var kind=form.getAttribute('data-kind'),result=collect(form,kind);
    if(result.error){status(result.error);return true;}
    if(busy){return true;}busy=true;var payload={};payload[kind]=result.value;
    ctx.request('POST','/api/house-settings',payload,function(err,saved){busy=false;if(err){if(/entsperren/.test(err)){ctx.locked();}status(err);return;}data.settings=saved.settings;ui.closeDialog(true);ui.render();ui.toast('Gespeichert');});
    return true;
  }
  function action(name,id){
    if(name==='admin-tab'&&isTab(id)){ui.state.settingsTab=id;load();ui.render();return true;}
    if(name==='rules-reload'){load();return true;}
    if(name==='rules-edit'){edit(id);return true;}
    return false;
  }
  function change(node){
    if(!node.getAttribute||!node.getAttribute('data-rules-all')){return false;}
    var box=node.parentNode.parentNode.querySelector('[data-rules-tablets]');if(box){box.style.display=node.checked?'none':'block';}return true;
  }
  return {tabs:function(){return TABS;},view:view,action:action,submit:submit,change:change};
};
}());
