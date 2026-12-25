import test from 'node:test';
import assert from 'node:assert/strict';
import {bindSelectTransition} from '../../src/index.js';
import {fixture, fire} from '../helpers/dom.mjs';

function setup() {
  const dom=fixture(),root=dom.element(),control=dom.element('button',root),popup=dom.element('div',root),listbox=dom.element('div',popup);
  dom.view.getComputedStyle=element=>({height:element.style.getPropertyValue('height')||'100px',borderTopLeftRadius:'14px',borderTopRightRadius:'14px',borderBottomLeftRadius:'14px',borderBottomRightRadius:'14px',borderTopColor:'caller-edge',borderBottomColor:'caller-edge'});
  const timing={duration:240,delay:0,easing:'linear',iterations:1,direction:'normal',fill:'both'};
  return {...dom,root,control,popup,listbox,input:{expandTiming:{...timing},collapseTiming:{...timing,duration:160},reducedMotion:'system'}};
}
function toggle(a,expanded) { let completion;fire(a.root,'eu-select-toggle',{detail:{expanded,waitUntil:promise=>{completion=promise;}}});return completion; }
test('joined transition extends actual surface, copies timing, coordinates exit and isolates instances',async()=>{
  const a=setup(),b=setup(),handle=bindSelectTransition(a,a.input),second=bindSelectTransition(b,b.input);
  a.input.expandTiming.duration=999;
  fire(a.root,'eu-select-layout',{detail:{height:180,placement:'bottom'}});toggle(a,true);
  assert.equal(a.popup.animations[0].timing.duration,240);assert.deepEqual(a.popup.animations[0].keyframes,[{height:'0px'},{height:'180px'}]);assert.equal(b.popup.animations.length,0);
  a.popup.style.setProperty('height','72px');const completion=toggle(a,false);
  assert.equal(a.popup.animations.at(-1).keyframes[0].height,'72px');
  a.popup.animations.at(-1).animation.finish();assert.equal(await completion,true);
  handle.dispose();second.dispose();
});
test('quick reopen invalidates old exit and retargets from the presented surface',async()=>{
  const a=setup(),handle=bindSelectTransition(a,a.input);
  fire(a.root,'eu-select-layout',{detail:{height:150,placement:'top'}});toggle(a,true);
  const exit=toggle(a,false);a.popup.style.setProperty('height','60px');toggle(a,true);
  assert.equal(await exit,false);assert.equal(a.popup.animations.at(-1).keyframes[0].height,'60px');
  fire(a.root,'eu-select-layout',{detail:{height:190,placement:'top'}});
  assert.equal(a.popup.animations.at(-1).keyframes.at(-1).height,'190px');
  const count=a.popup.animations.length;handle.dispose();toggle(a,true);assert.equal(a.popup.animations.length,count);
});
test('incomplete transition parameters fail without creating effects or acquiring ownership',()=>{
  const a=setup();assert.throws(()=>bindSelectTransition(a,{}),/timing/);assert.equal(a.popup.animations.length,0);
  assert.throws(()=>bindSelectTransition(a,{...a.input,collapseTailOpacity:2}),/opacity/);assert.equal(a.popup.animations.length,0);
  const handle=bindSelectTransition(a,a.input);assert.throws(()=>bindSelectTransition(a,a.input),/already/);handle.dispose();
});
test('a single surface changes height without animating the control edge', async () => {
  const a = setup();
  const handle = bindSelectTransition(a, {...a.input, animateControlEdge:false});
  fire(a.root,'eu-select-layout',{detail:{height:88,placement:'top'}});
  toggle(a,true);
  assert.equal(a.control.animations.length,0);
  assert.equal(a.popup.animations[0].keyframes.at(-1).height,'88px');
  const exit = toggle(a,false);
  assert.equal(a.control.animations.length,0);
  assert.equal(a.popup.animations.at(-1).keyframes.at(-1).height,'0px');
  a.popup.animations.at(-1).animation.finish();
  assert.equal(await exit,true);
  handle.dispose();
});
test('collapsed surface remains filled until the actual popover-hidden notification',async()=>{
  const a=setup(),handle=bindSelectTransition(a,a.input);
  fire(a.root,'eu-select-layout',{detail:{height:150,placement:'bottom'}});toggle(a,true);
  const completion=toggle(a,false),surface=a.popup.animations.at(-1),seam=a.control.animations.at(-1);
  let surfaceCancelled=false,seamCancelled=false;
  const originalSurface=surface.animation.cancel,originalSeam=seam.animation.cancel;
  surface.animation.cancel=()=>{surfaceCancelled=true;originalSurface();};
  seam.animation.cancel=()=>{seamCancelled=true;originalSeam();};
  surface.animation.finish();assert.equal(await completion,true);
  assert.equal(surfaceCancelled,false);assert.equal(seamCancelled,false);
  fire(a.root,'eu-select-closed',{detail:{}});
  assert.equal(surfaceCancelled,true);assert.equal(seamCancelled,true);handle.dispose();
});
test('caller-provided tail opacity removes compressed border as the rounded seam returns',async()=>{
  const a=setup(),style=a.view.getComputedStyle;
  a.view.getComputedStyle=element=>({...style(element),opacity:'1',borderBottomWidth:'1px',borderTopWidth:'0px'});
  const input={...a.input,collapseTailOpacity:0};
  const handle=bindSelectTransition(a,input);input.collapseTailOpacity=1;
  fire(a.root,'eu-select-layout',{detail:{height:100,placement:'bottom'}});toggle(a,true);
  const completion=toggle(a,false);const opacity=a.popup.animations.at(-1),surface=a.popup.animations.at(-2);
  assert.equal(opacity.keyframes.at(-1).opacity,0);
  assert.equal(opacity.keyframes[1].offset,1-14/80);
  assert.equal(opacity.keyframes[2].offset,1-1/80);
  assert.equal(surface.keyframes.at(-1).height,'0px');
  surface.animation.finish();await completion;fire(a.root,'eu-select-closed',{detail:{}});handle.dispose();
});

test('an owned stroke target fades without isolating the popup backdrop, and restores on close/dispose',async()=>{
  const a=setup(),edge=a.element('div',a.popup),other=setup(),style=a.view.getComputedStyle;
  a.view.getComputedStyle=element=>({...style(element),opacity:'1',borderBottomWidth:'1px',borderTopWidth:'0px'});
  for(const target of [other.element(),a.popup])assert.throws(()=>bindSelectTransition(a,{...a.input,collapseTailOpacity:0,collapseTailTarget:target}),/owned/);
  assert.throws(()=>bindSelectTransition(a,{...a.input,collapseTailTarget:edge}),/owned/);
  assert.equal(a.popup.animations.length,0);
  const input={...a.input,collapseTailOpacity:0,collapseTailTarget:edge};
  const handle=bindSelectTransition(a,input);input.collapseTailTarget=other.popup;
  fire(a.root,'eu-select-layout',{detail:{height:100,placement:'bottom'}});toggle(a,true);
  assert.equal(edge.animations.length,1);assert.equal(a.popup.animations.length,1);
  assert.ok(a.popup.animations.every(e=>e.keyframes.every(f=>!('opacity' in f))));
  const completion=toggle(a,false),border=edge.animations.at(-1),surface=a.popup.animations.at(-1);
  assert.equal(border.keyframes.at(-1).opacity,0);assert.equal(surface.keyframes.at(-1).height,'0px');
  surface.animation.finish();await completion;toggle(a,true);
  assert.ok(a.popup.animations.every(e=>e.keyframes.every(f=>!('opacity' in f))));
  handle.dispose();const count=edge.animations.length;toggle(a,false);assert.equal(edge.animations.length,count);
});

test('opt-in close skips a too-short rendered surface and a reopen makes it visible', async () => {
  const a = setup(), getStyle = a.view.getComputedStyle;
  a.view.getComputedStyle = element => ({...getStyle(element), visibility: 'hidden'});
  assert.throws(() => bindSelectTransition(a, {...a.input,collapseTailHeight:0}), /positive/);
  const handle = bindSelectTransition(a, {...a.input,collapseTailHeight:2});
  fire(a.root,'eu-select-layout',{detail:{height:80,placement:'bottom'}});
  toggle(a,true);
  const completion = toggle(a,false);
  assert.deepEqual(a.popup.animations.at(-1).keyframes, [
    {height:'80px',visibility:'visible'},
    {height:'2px',visibility:'visible',offset:0.975,easing:'step-start'},
    {height:'0px',visibility:'hidden'},
  ]);
  a.popup.style.setProperty('height','0px');
  toggle(a,true);
  assert.equal(await completion,false);
  assert.equal(a.popup.animations.at(-1).keyframes.at(-1).visibility,'visible');
  handle.dispose();
});
