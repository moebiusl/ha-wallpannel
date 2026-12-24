/* Abdunkeln je Tablet: Zeitplan (optional mit Abendstufe), Vorschau und kurzes Aufhellen beim Antippen.
   Die Web-App kann die iPad-Helligkeit nicht ändern, sie legt eine dunkle Schicht über das Bild. ES5. */
(function(root){'use strict';
var WAKE_MS=30000,STEP=15,DAY=1440;
function number(value,fallback){return typeof value==='number'&&isFinite(value)?value:fallback;}
/* Gespeicherte Einstellung (Stunden/Minuten) → Minuten seit Mitternacht, mit Standardwerten. */
function settings(config){
  var c=config||{},e=c.evening||{};
  return {enabled:!!c.enabled,start:number(c.startHour,22)*60+number(c.startMinute,0),end:number(c.endHour,7)*60+number(c.endMinute,0),brightness:number(c.brightness,15),
    evening:{enabled:!!e.enabled,start:number(e.startHour,20)*60+number(e.startMinute,0),brightness:number(e.brightness,50)}};
}
function within(minute,from,to){return from<=to?minute>=from&&minute<to:minute>=from||minute<to;}
/* Die Abendstufe läuft bis zum Beginn der Nacht und darf höchstens zwölf Stunden davor starten. */
function eveningFits(eveningStart,nightStart){var length=(nightStart-eveningStart+DAY)%DAY;return length>0&&length<=720;}
/* Helligkeit in Prozent zur Uhrzeit (Minuten seit Mitternacht); 100 = nicht abgedunkelt. */
function brightness(config,minute){
  var s=settings(config);if(!s.enabled){return 100;}
  if(within(minute,s.start,s.end)){return s.brightness;}
  if(s.evening.enabled&&eveningFits(s.evening.start,s.start)&&within(minute,s.evening.start,s.start)){return s.evening.brightness;}
  return 100;
}
function clock(minute){var h=Math.floor(minute/60),m=minute%60;return (h<10?'0':'')+h+':'+(m<10?'0':'')+m;}

/* layer(): die dunkle Schicht; config(): Tablet-Einstellung; alwaysBright(): Klingel oder dringende Durchsage ist offen. */
function create(options){
  var touched=0,preview=null;
  function level(now){
    if(preview&&preview.until>now){return preview.value;}
    if(options.alwaysBright()||now-touched<WAKE_MS){return 100;}
    var date=new Date(now);return brightness(options.config().nightMode,date.getHours()*60+date.getMinutes());
  }
  function apply(){
    var layer=options.layer();if(!layer){return;}
    var now=Date.now(),value=level(now),display=value<100?'block':'none',opacity=String((100-value)/100);
    // Die Schicht dunkelt nur ab und fängt keinen Tipp ab: Der erste Tipp macht hell (Panel-Listener) und kommt
    // gleichzeitig beim Knopf darunter an. Zeigt der Bildschirmschoner die Uhr, liegt er darunter und weckt nur.
    var catching='none';
    if(layer.style.pointerEvents!==catching){layer.style.pointerEvents=catching;}
    if(layer.style.display!==display){layer.style.display=display;}
    if(layer.style.opacity!==opacity){layer.style.opacity=opacity;}
  }
  function show(value,ms){preview={value:value,until:Date.now()+ms};apply();setTimeout(apply,ms+50);}

  function stepper(id,label,minute){
    return '<div class="time-field"><span>'+label+'</span><div class="time-step"><button type="button" class="button" data-action="time-step" data-id="'+id+':-1" aria-label="'+label+' früher">−</button><strong data-time="'+id+'" data-minutes="'+minute+'">'+clock(minute)+'</strong><button type="button" class="button" data-action="time-step" data-id="'+id+':1" aria-label="'+label+' später">+</button></div></div>';
  }
  function slider(id,label,value,min,max){
    return '<div class="dim-field"><label for="'+id+'">'+label+' <strong data-dim-label="'+id+'">'+value+' %</strong></label><div class="dim-row"><input type="range" class="range" id="'+id+'" data-dim="1" min="'+min+'" max="'+max+'" value="'+value+'"><button type="button" class="button" data-action="dim-test" data-id="'+id+'">Testen</button></div></div>';
  }
  function fields(stored){
    var s=settings(stored);
    return '<div class="field wide settings-heading"><h3>Abdunkeln</h3></div>'
      +'<div class="field wide"><label class="checkbox-line"><input id="tabletNight" type="checkbox"'+(s.enabled?' checked':'')+'>Nachts automatisch abdunkeln</label>'
      +'<div class="night-options" data-night-options="night" style="display:'+(s.enabled?'block':'none')+'">'
      +'<div class="time-row">'+stepper('nightStart','Von',s.start)+stepper('nightEnd','Bis',s.end)+'</div>'
      +slider('nightBrightness','Helligkeit nachts',s.brightness,2,80)
      +'<label class="checkbox-line"><input id="tabletEvening" type="checkbox"'+(s.evening.enabled?' checked':'')+'>Abends schon leicht abdunkeln</label>'
      +'<div data-night-options="evening" style="display:'+(s.evening.enabled?'block':'none')+'">'
      +'<div class="time-row">'+stepper('eveningStart','Abends ab',s.evening.start)+'</div>'
      +slider('eveningBrightness','Helligkeit abends',s.evening.brightness,10,90)
      +'<p class="night-warning" data-night-warning style="display:'+(eveningFits(s.evening.start,s.start)?'none':'block')+'">Der Abend muss vor der Nacht beginnen (höchstens 12 Stunden davor).</p></div>'
      +'<p class="muted">Antippen macht 30 Sekunden hell. Klingel und dringende Durchsagen sind immer hell.</p></div></div>';
  }
  function minutes(form,id){var node=form.querySelector('[data-time="'+id+'"]');return node?Number(node.getAttribute('data-minutes')):0;}
  function value(form,id){var node=form.querySelector('#'+id);return node?Number(node.value):0;}
  function checked(form,id){var node=form.querySelector('#'+id);return !!(node&&node.checked);}
  function collect(form){
    var start=minutes(form,'nightStart'),end=minutes(form,'nightEnd'),evening=minutes(form,'eveningStart');
    return {enabled:checked(form,'tabletNight'),startHour:Math.floor(start/60),startMinute:start%60,endHour:Math.floor(end/60),endMinute:end%60,brightness:value(form,'nightBrightness'),
      evening:{enabled:checked(form,'tabletEvening'),startHour:Math.floor(evening/60),startMinute:evening%60,brightness:value(form,'eveningBrightness')}};
  }
  function formOf(node){while(node&&node.nodeName!=='FORM'){node=node.parentNode;}return node;}
  function warn(form){var node=form.querySelector('[data-night-warning]');if(node){node.style.display=eveningFits(minutes(form,'eveningStart'),minutes(form,'nightStart'))?'none':'block';}}
  function action(name,id,button){
    var form=formOf(button);
    if(name==='time-step'&&form){
      var parts=String(id).split(':'),node=form.querySelector('[data-time="'+parts[0]+'"]');if(!node){return true;}
      var next=(Number(node.getAttribute('data-minutes'))+Number(parts[1])*STEP+DAY)%DAY;node.setAttribute('data-minutes',String(next));node.textContent=clock(next);warn(form);return true;
    }
    if(name==='dim-test'&&form){show(value(form,id),6000);return true;}
    return false;
  }
  function input(target){
    if(!target.getAttribute||!target.getAttribute('data-dim')){return false;}
    var form=formOf(target),label=form&&form.querySelector('[data-dim-label="'+target.id+'"]');
    if(label){label.textContent=target.value+' %';}show(Number(target.value),2500);return true;
  }
  function change(target){
    if(target.id!=='tabletNight'&&target.id!=='tabletEvening'){return input(target);}
    var form=formOf(target),box=form&&form.querySelector('[data-night-options="'+(target.id==='tabletNight'?'night':'evening')+'"]');
    if(box){box.style.display=target.checked?'block':'none';}return true;
  }
  return {apply:apply,touch:function(){touched=Date.now();apply();},fields:fields,collect:collect,action:action,input:input,change:change};
}
/* Der erste Tipp auf Bildschirmschoner oder Nachtschicht weckt nur. Sie bleiben bis zum Loslassen liegen,
   und der Tipp wird verbraucht, damit er nicht beim Knopf darunter ankommt. */
function guard(cover,wake){
  function swallow(event){if(event.cancelable!==false){event.preventDefault();}}
  function dismiss(event){swallow(event);wake();}
  cover.addEventListener('touchstart',swallow,false);cover.addEventListener('touchend',dismiss,false);cover.addEventListener('touchcancel',dismiss,false);cover.addEventListener('click',dismiss,false);
}
var api={settings:settings,brightness:brightness,eveningFits:eveningFits,create:create,guard:guard};
if(typeof module!=='undefined'&&module.exports){module.exports=api;}else{root.WallpanelNight=api;}
}(this));
