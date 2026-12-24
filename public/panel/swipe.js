/* Zwischen Home, den Räumen und Apps wischen. Die Seite folgt dem Finger, die nächste gleitet herein.
   Bewegt wird nur eine Ebene per translate3d, das schaffen auch alte iPads flüssig. ES5. */
(function(root){'use strict';
var START=8,RATIO=1.4,SHARE=.22,FLICK_PX=50,FLICK_MS=300,OUT_MS=150,IN_MS=230,EASE='cubic-bezier(.2,.7,.3,1)';
/* Erst nach ein paar Pixeln steht fest, ob gewischt oder gescrollt wird. */
function direction(dx,dy){if(Math.abs(dx)<START&&Math.abs(dy)<START){return 'wait';}return Math.abs(dx)>Math.abs(dy)*RATIO?'x':'y';}
/* Nach links gewischt = nächste Seite. Am Anfang und Ende gibt es keinen Nachbarn. */
function neighbour(index,dx,count){var next=dx<0?index+1:index-1;return dx&&index>=0&&next>=0&&next<count?next:-1;}
function commits(dx,width,ms){return Math.abs(dx)>width*SHARE||Math.abs(dx)>FLICK_PX&&ms<FLICK_MS;}
/* Regler, Schieber und seitlich scrollende Leisten behalten ihre eigene Wischgeste. */
function blocked(target,stop){
  for(var node=target;node&&node!==stop;node=node.parentNode){
    if(node.nodeType!==1){continue;}
    var name=String(node.tagName).toUpperCase(),cls=node.getAttribute('class')||'';
    if(name==='INPUT'||name==='SELECT'||name==='TEXTAREA'){return true;}
    if(node.hasAttribute('data-advent-wipe')||node.hasAttribute('data-advent-card')||node.hasAttribute('data-power-fader')||node.hasAttribute('data-thermostat')||node.hasAttribute('data-color-wheel')){return true;}
    if(/(^| )(slide-confirm|home-radar|vinyl-arm)( |$)/.test(cls)){return true;}
    if(node.scrollWidth>node.clientWidth+4&&node.clientWidth>0&&root.getComputedStyle&&/auto|scroll/.test(root.getComputedStyle(node).overflowX)){return true;}
  }
  return false;
}
function attach(page,api){
  var touch=null,moving=false,hint=null;
  function reduced(){return !!(root.matchMedia&&root.matchMedia('(prefers-reduced-motion: reduce)').matches);}
  /* Nur verschieben, nicht durchsichtig machen: schont alte iPads, und die Seite bleibt nie blass stehen. */
  function paint(x,ms){
    var style=page.style;style.webkitTransition=ms?'-webkit-transform '+ms+'ms '+EASE:'none';style.transition=ms?'transform '+ms+'ms '+EASE:'none';
    style.webkitTransform='translate3d('+Math.round(x)+'px,0,0)';style.transform='translate3d('+Math.round(x)+'px,0,0)';
  }
  function clear(){var style=page.style;style.webkitTransition='';style.transition='';style.webkitTransform='';style.transform='';moving=false;}
  /* Kleines Schild am Rand: wohin das Wischen führt. */
  function sign(dx,index){
    if(!hint){hint=document.createElement('div');hint.className='swipe-hint';hint.setAttribute('aria-hidden','true');document.body.appendChild(hint);}
    if(index<0){hint.style.display='none';return;}
    var label=api.pages()[index].label;hint.className='swipe-hint '+(dx<0?'is-right':'is-left');hint.textContent=dx<0?label+' ›':'‹ '+label;hint.style.display='block';
    hint.style.opacity=String(Math.min(1,Math.abs(dx)/(page.offsetWidth*SHARE)));
  }
  function hide(){if(hint){hint.style.display='none';}}
  function start(event){
    if(moving||touch||event.touches.length!==1||!api.allowed()||blocked(event.target,page)){return;}
    var point=event.touches[0];touch={x:point.clientX,y:point.clientY,at:Date.now(),dx:0,locked:false,index:api.index()};
  }
  function move(event){
    if(!touch){return;}
    if(event.touches.length!==1){end(null);return;}
    var point=event.touches[0],dx=point.clientX-touch.x,dy=point.clientY-touch.y;
    if(!touch.locked){
      var way=direction(dx,dy);
      /* Sonst beginnt iOS schon zu scrollen, bevor die Richtung feststeht. */
      if(way==='wait'){if(Math.abs(dx)>Math.abs(dy)&&event.cancelable){event.preventDefault();}return;}
      if(way==='y'||!event.cancelable){touch=null;return;}
      touch.locked=true;moving=false;
    }
    event.preventDefault();touch.dx=dx;
    var next=neighbour(touch.index,dx,api.pages().length);
    paint(next<0?dx*.22:dx,0);sign(dx,next);
  }
  function end(event){
    var done=touch;touch=null;hide();if(!done||!done.locked){return;}
    if(event&&event.cancelable){event.preventDefault();}
    var width=page.offsetWidth||1,next=neighbour(done.index,done.dx,api.pages().length),side=done.dx<0?-1:1;
    moving=true;
    if(!event||event.type==='touchcancel'||next<0||!commits(done.dx,width,Date.now()-done.at)){paint(0,180);setTimeout(clear,200);return;}
    if(reduced()){clear();api.show(next);return;}
    paint(side*width,OUT_MS);
    setTimeout(function(){
      api.show(next);paint(-side*width*.38,0);
      void page.offsetWidth;paint(0,IN_MS);setTimeout(clear,IN_MS+30);
    },OUT_MS);
  }
  page.addEventListener('touchstart',start,false);page.addEventListener('touchmove',move,false);
  page.addEventListener('touchend',end,false);page.addEventListener('touchcancel',end,false);
}
var api={attach:attach,direction:direction,neighbour:neighbour,commits:commits,blocked:blocked};
if(typeof module!=='undefined'&&module.exports){module.exports=api;}else{root.WallpanelSwipe=api;}
}(this));
