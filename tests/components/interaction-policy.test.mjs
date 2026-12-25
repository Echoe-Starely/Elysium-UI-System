import test from 'node:test';
import assert from 'node:assert/strict';
import {bindInteractionPolicy} from '../../src/index.js';
class Scope extends EventTarget {
  constructor(){super();this.editable={closest:()=>this.editable};this.label={closest:()=>null};}
  contains(node){return node===this.editable||node===this.label;}
  querySelector(selector){if(selector==='bad[')throw new Error('selector');return null;}
  fire(type,target=this.label){const event=new Event(type,{cancelable:true});Object.defineProperty(event,'target',{value:target});this.dispatchEvent(event);return event.defaultPrevented;}
}
const config=()=>({contextMenu:false,selection:'editable-only',editableSelector:'input,textarea'});
test('desktop policies isolate scopes, preserve editing and restore listeners on disposal',()=>{
 const a=new Scope(),b=new Scope(),input=config(),original=structuredClone(input);
 const binding=bindInteractionPolicy(a,input);input.contextMenu=true;
 assert.equal(a.fire('contextmenu'),true);assert.equal(b.fire('contextmenu'),false);
 assert.equal(a.fire('selectstart'),true);assert.equal(a.fire('selectstart',a.editable),false);
 assert.equal(a.fire('selectstart',b.editable),true);
 assert.deepEqual(original,config());assert.throws(()=>bindInteractionPolicy(a,config()),/already/);
 binding.dispose();binding.dispose();assert.equal(a.fire('contextmenu'),false);assert.equal(a.fire('selectstart'),false);
 const second=bindInteractionPolicy(a,{...config(),contextMenu:true,selection:'native'});assert.equal(a.fire('selectstart'),false);second.dispose();
});
test('incomplete policies and invalid selectors cannot partially suppress interactions',()=>{
 const scope=new Scope();assert.throws(()=>bindInteractionPolicy(scope),/parameters/);assert.throws(()=>bindInteractionPolicy(scope,{...config(),editableSelector:'bad['}),/selector/);assert.equal(scope.fire('contextmenu'),false);
});
