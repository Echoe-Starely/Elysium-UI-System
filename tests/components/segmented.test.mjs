import test from 'node:test';
import assert from 'node:assert/strict';
import {createSegmented} from '../../src/components/segmented-control.js';

test('controlled selection survives pre-child mounting; pointer toggle and keyboard changes remain isolated',()=>{
 const oldElement=globalThis.HTMLElement,oldObserver=globalThis.MutationObserver;
 class Element extends EventTarget {
   constructor(){super();this.attrs=new Map();this.children=[];this.isConnected=false;}
   querySelectorAll(){return this.children;}
   getAttribute(key){return this.attrs.get(key)??null;}
   hasAttribute(key){return this.attrs.has(key);}
   setAttribute(key,value){const old=this.getAttribute(key);this.attrs.set(key,String(value));if(old!==String(value)&&this.constructor.observedAttributes?.includes(key))this.attributeChangedCallback();}
   removeAttribute(key){this.attrs.delete(key);}
 }
 const option=value=>({value,disabled:false,attrs:new Map(),setAttribute(k,v){this.attrs.set(k,v);},closest(){return this;},focus(){this.focused=true;}});
 try {
   globalThis.HTMLElement=Element;globalThis.MutationObserver=class{observe(){}disconnect(){}};
   const Segmented=createSegmented(),a=new Segmented(),b=new Segmented();
   a.value='foreign';assert.equal(a.value,'foreign');
   for(const element of [a,b]){element.children=[option('domestic'),option('foreign')];element.isConnected=true;element.connectedCallback();}
   assert.equal(a.children[1].attrs.get('aria-checked'),'true');assert.equal(b.value,'domestic');
   a.setAttribute('toggle-on-selected','');
   let changes=0;a.addEventListener('eu-change',()=>changes++);
   const click=new Event('click');Object.defineProperties(click,{target:{value:a.children[1]},detail:{value:1}});a.dispatchEvent(click);
   assert.equal(a.value,'domestic');assert.equal(b.value,'domestic');assert.equal(changes,1);assert.equal(a.getAttribute('data-eu-input'),'pointer');
   const key=new Event('keydown',{cancelable:true});Object.defineProperties(key,{target:{value:a.children[0]},key:{value:'End'}});a.dispatchEvent(key);
   assert.equal(a.value,'foreign');assert.equal(a.getAttribute('data-eu-input'),'keyboard');assert.equal(a.children[1].focused,true);
   a.setAttribute('disabled','');a.dispatchEvent(click);assert.equal(a.value,'foreign');assert.equal(changes,2);
   a.value='domestic';assert.equal(a.value,'domestic');assert.equal(a.children[0].attrs.get('aria-checked'),'true');assert.equal(changes,2);
   a.disconnectedCallback();b.disconnectedCallback();
 }finally{globalThis.HTMLElement=oldElement;globalThis.MutationObserver=oldObserver;}
});
