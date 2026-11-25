/* Schieberegler zum Bestätigen („nach rechts schieben“) für Aktionen, die nicht versehentlich passieren sollen,
   z. B. Hoftor öffnen. Erst am Ende des Wegs wird die Aktion ausgelöst. ES5 für alte iPads. */
(function(root){'use strict';
var drag=null;
function esc(value){return String(value).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
/* action/id wie bei data-action; variant: 'primary' (hervorgehoben) oder ''. */
function html(action,label,options){
  options=options || {};
  return '<div class="slide-confirm'+(options.variant?' is-'+options.variant:'')+(options.disabled?' is-disabled':'')+'">'
    +'<span class="slide-fill" aria-hidden="true"></span><span class="slide-label" aria-hidden="true">'+esc(label)+'</span>'
    +'<button type="button" class="slide-knob" aria-label="'+esc(label)+' – nach rechts schieben"'+(options.disabled?' disabled':'')+'><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 6 6-6 6M13 6l6 6-6 6"/></svg></button>'
    +'<button type="button" class="slide-trigger" data-action="'+esc(action)+'"'+(options.id?' data-id="'+esc(options.id)+'"':'')+' tabindex="-1" aria-hidden="true" style="display:none"></button></div>';
}
function parts(box){return {fill:box.querySelector('.slide-fill'),knob:box.querySelector('.slide-knob'),trigger:box.querySelector('.slide-trigger')};}
function place(box,x,animate){
  var p=parts(box),move='translate3d('+x+'px,0,0)';
  box.className=box.className.replace(' is-settling','')+(animate?' is-settling':'');
  p.knob.style.webkitTransform=move;p.knob.style.transform=move;
  p.fill.style.width=x>0?(x+p.knob.offsetWidth)+'px':'0';
}
function container(node){while(node&&node.nodeType===1){if(/(^| )slide-confirm( |$)/.test(node.className)){return node;}node=node.parentNode;}return null;}
function knobOf(node){while(node&&node.nodeType===1){if(node.getAttribute('class')==='slide-knob'){return node;}node=node.parentNode;}return null;}
function point(event){return event.touches?event.touches[0]:event;}
function start(event){
  var knob=knobOf(event.target);if(!knob||drag||knob.disabled){return;}
  var box=container(knob);if(!box||/is-done|is-disabled/.test(box.className)||(event.touches&&event.touches.length!==1)){return;}
  drag={box:box,x:point(event).clientX,max:Math.max(1,box.clientWidth-knob.offsetWidth-8),at:0};
  event.preventDefault();
}
function move(event){
  if(!drag){return;}var p=point(event);if(!p){return;}
  drag.at=Math.max(0,Math.min(drag.max,p.clientX-drag.x));place(drag.box,drag.at,false);event.preventDefault();
}
function finish(box){
  var p=parts(box);if(!p.trigger||p.trigger.disabled){place(box,0,true);return;}
  box.className+=' is-done';p.trigger.click();
  /* Bleibt das Fenster offen, springt der Regler zurück. */
  setTimeout(function(){box.className=box.className.replace(' is-done','');place(box,0,true);},1600);
}
function end(event){
  if(!drag){return;}var d=drag;drag=null;
  if(event.type!=='touchcancel'&&d.at>=d.max*0.9){place(d.box,d.max,true);finish(d.box);}else{place(d.box,0,true);}
}
function key(event){var knob=knobOf(event.target);if(!knob||event.keyCode!==13||knob.disabled){return;}event.preventDefault();var box=container(knob);if(box&&!/is-done|is-disabled/.test(box.className)){finish(box);}}
function bind(node){
  node.addEventListener('touchstart',start,false);node.addEventListener('touchmove',move,false);node.addEventListener('touchend',end,false);node.addEventListener('touchcancel',end,false);
  node.addEventListener('mousedown',start,false);node.addEventListener('keydown',key,false);
  document.addEventListener('mousemove',move,false);document.addEventListener('mouseup',end,false);
}
bind(document.getElementById('dialogRoot'));
/* Während gezogen wird, darf der Inhalt nicht neu aufgebaut werden. */
root.WallpanelSlider={html:html,dragging:function(){return Boolean(drag&&document.documentElement.contains(drag.box));}};
}(window));
