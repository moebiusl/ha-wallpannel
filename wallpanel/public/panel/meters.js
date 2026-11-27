/* Zählerstand (Gas, Wasser) von Hand setzen: nur nach PIN, eigenes Zahlenfeld (keine iOS-Tastatur), Speichern per Schieberegler. ES5. */
(function(root){'use strict';
root.createWallpanelMeters=function(ctx){
  var ui=ctx.ui,esc=ui.esc,kind='',typed='',current=null,unit='m³',busy=false,LARGE=500;
  var TITLES={gas:'Gaszähler',water:'Wasserzähler'};
  function el(id){return document.getElementById(id);}
  function german(value){return String(value).replace('.',',');}
  function reading(value){return german(unit==='m³'?value.toFixed(3):value);}
  function parse(){if(!/^\d{1,7}(,\d{0,3})?$/.test(typed)){return null;}return Number(typed.replace(',','.'));}
  function active(){return ui.state.dialog&&ui.state.dialog.type==='meter';}
  function update(){
    if(!active()){return;}
    var value=parse(),field=el('meterValue'),hint=el('meterHint');
    field.textContent=typed?typed+' '+unit:'– '+unit;
    var text='';
    if(value!==null&&current!==null&&Math.abs(value-current)>LARGE){text='Achtung: weicht um '+german(Math.round(Math.abs(value-current)))+' '+unit+' vom aktuellen Stand ab.';}
    hint.textContent=text;
    el('meterSlider').innerHTML=root.WallpanelSlider.html('meter-save',value===null?'Zuerst Zählerstand eingeben':'Zum Speichern schieben',{variant:'primary',disabled:value===null||busy});
  }
  function open(id){
    var meter=ctx.meter(id);if(!meter){return;}
    kind=id;typed='';busy=false;current=meter&&typeof meter.current==='number'?meter.current:null;unit=(meter&&meter.unit)||'m³';
    var keys=['1','2','3','4','5','6','7','8','9',',','0','⌫'],pad='';
    for(var i=0;i<keys.length;i++){pad+='<button type="button" class="meter-key" data-action="meter-key" data-id="'+keys[i]+'"'+(keys[i]==='⌫'?' aria-label="Löschen"':'')+'>'+keys[i]+'</button>';}
    ui.openDialog(TITLES[kind]+' setzen','<div class="meter-dialog"><div class="meter-info"><p class="muted">Aktuell: <strong>'+(current===null?'unbekannt':esc(reading(current))+' '+esc(unit))+'</strong></p><p class="muted">Neuer Stand laut Zähler</p><div id="meterValue" class="meter-value" role="status"></div><p id="meterHint" class="meter-hint" role="status"></p></div><div class="meter-pad">'+pad+'</div></div><div id="meterSlider"></div>','meter',kind);
    update();
  }
  function press(key){
    if(busy){return;}
    if(key==='⌫'){typed=typed.slice(0,-1);}
    else if(key===','){if(typed&&typed.indexOf(',')<0){typed+=',';}}
    else if(/^\d$/.test(key)){var next=(typed==='0'?'':typed)+key;if(/^\d{1,7}(,\d{0,3})?$/.test(next)){typed=next;}}
    update();
  }
  function save(){
    var value=parse();if(busy||value===null||!active()){return;}
    busy=true;var sent=kind;
    ctx.request('POST','/api/meters/'+sent,{value:value},function(err){
      busy=false;
      if(err){if(active()){el('meterHint').textContent=err;update();el('meterHint').textContent=err;}else{ui.toast(err);}return;}
      if(active()){ui.closeDialog(true);}
      ui.toast(TITLES[sent]+' auf '+german(value)+' '+unit+' gesetzt.');
      setTimeout(ctx.saved,2000);
    });
  }
  function action(name,id){
    if(name==='meter-open'){ctx.guarded(id);return true;}
    if(name==='meter-key'){press(id);return true;}
    if(name==='meter-save'){save();return true;}
    return false;
  }
  return {action:action,open:open};
};
}(window));
