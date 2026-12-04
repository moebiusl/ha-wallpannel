const {test}=require('node:test');const assert=require('node:assert/strict');
const swipe=require('../public/panel/swipe.js');

test('Wischen: Richtung steht erst nach ein paar Pixeln fest, Scrollen bleibt Scrollen',()=>{
 assert.equal(swipe.direction(4,3),'wait');assert.equal(swipe.direction(30,6),'x');assert.equal(swipe.direction(-30,6),'x');
 assert.equal(swipe.direction(10,40),'y');assert.equal(swipe.direction(20,18),'y');
});

test('Wischen: links ist die nächste Seite, an den Enden passiert nichts',()=>{
 assert.equal(swipe.neighbour(1,-80,4),2);assert.equal(swipe.neighbour(1,80,4),0);
 assert.equal(swipe.neighbour(0,80,4),-1);assert.equal(swipe.neighbour(3,-80,4),-1);assert.equal(swipe.neighbour(-1,-80,4),-1);
 assert.equal(swipe.commits(260,1024,900),true);assert.equal(swipe.commits(120,1024,900),false);assert.equal(swipe.commits(60,1024,150),true);assert.equal(swipe.commits(30,1024,100),false);
});

test('Wischen: Regler, Schieber und Eingaben behalten ihre Geste',()=>{
 const node=(tag,attrs={},parent=null)=>({nodeType:1,tagName:tag,parentNode:parent,scrollWidth:0,clientWidth:0,getAttribute:k=>attrs[k]||null,hasAttribute:k=>k in attrs});
 const page=node('MAIN'),card=node('DIV',{},page);
 assert.equal(swipe.blocked(node('BUTTON',{},card),page),false);
 for(const item of [node('INPUT',{},card),node('SPAN',{},node('DIV',{'data-thermostat':'x'},card)),node('DIV',{'data-power-fader':'x'},card),node('SPAN',{},node('DIV',{class:'slide-confirm is-primary'},card))])assert.equal(swipe.blocked(item,page),true);
});
