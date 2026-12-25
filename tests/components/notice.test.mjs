import test from 'node:test';
import assert from 'node:assert/strict';
import {bindNotice} from '../../src/index.js';
import {fixture, fire} from '../helpers/dom.mjs';

const motion = () => ({keyframes:[{opacity:0},{opacity:1}],timing:{duration:150,delay:0,easing:'linear',iterations:1,direction:'normal',fill:'both'},reducedMotion:'system'});
const config = () => ({duration:2500,enter:motion(),exit:motion()});
function setup() {
  const f = fixture(), root=f.element(), content=f.element('div',root), dismiss=f.element('button',root);
  const timers=new Map(); let time=0, sequence=0;
  f.view.performance={now:()=>time};
  f.view.setTimeout=(fn,delay)=>{timers.set(++sequence,{fn,delay});return sequence;};
  f.view.clearTimeout=id=>timers.delete(id);
  root.showPopover=()=>{root.open=true;};root.hidePopover=()=>{root.open=false;};root.hidden=false;
  return {...f,root,content,dismiss,timers,advance:value=>{time+=value;}};
}
const flush=()=>new Promise(resolve=>setImmediate(resolve));
test('notice is top-layer scoped, preserves input and pauses on hover',async()=>{
  const a=setup(),b=setup(),input=config(),before=structuredClone(input);
  const first=bindNotice(a,input),second=bindNotice(b,config());
  first.show();second.show();
  assert.equal(a.root.open,true);assert.equal(a.root.hidden,false);
  assert.equal(a.root.getAttribute('popover'),'manual');
  a.advance(1000);fire(a.root,'pointerenter');assert.equal(a.timers.size,0);
  fire(a.root,'pointerleave');assert.equal([...a.timers.values()][0].delay,1500);
  first.dismiss();a.content.animations.at(-1).animation.finish();await flush();
  assert.equal(a.root.hidden,true);assert.equal(b.root.open,true);
  assert.deepEqual(input,before);first.dispose();second.dispose();
  assert.equal(a.root.hidden,false);assert.equal(a.root.getAttribute('popover'),null);
  assert.equal(b.timers.size,0);
});
test('reopening interrupts exit without an old callback hiding the notice',async()=>{
  const a=setup(),notice=bindNotice(a,config());notice.show();notice.dismiss();
  const exit=a.content.animations.at(-1);notice.show();exit.animation.finish();await flush();
  assert.equal(a.root.open,true);assert.equal(a.root.hidden,false);assert.equal(a.timers.size,1);
  [...a.timers.values()][0].fn();a.content.animations.at(-1).animation.finish();await flush();
  assert.equal(a.root.hidden,true);notice.dispose();
});

test('focus pauses the remaining interval until focus leaves the notice',()=>{
  const a=setup(),notice=bindNotice(a,config());notice.show();a.advance(600);
  fire(a.root,'focusin');assert.equal(a.timers.size,0);
  fire(a.root,'focusout',{relatedTarget:a.dismiss});assert.equal(a.timers.size,0);
  fire(a.root,'focusout',{relatedTarget:a.element()});
  assert.equal([...a.timers.values()][0].delay,1900);notice.dispose();
});
test('invalid configuration leaves a live notice intact and disposal stops later work',async()=>{
  const a=setup();assert.throws(()=>bindNotice(a,{}),/duration/);assert.equal(a.root.getAttribute('popover'),null);
  const notice=bindNotice(a,config());notice.show();
  assert.throws(()=>notice.update({...config(),duration:0}),/duration/);
  assert.equal(a.root.open,true);notice.dispose();fire(a.dismiss,'click');
  assert.equal(a.timers.size,0);assert.throws(()=>notice.show(),/disposed/);
  await flush();
});
