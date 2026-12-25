import test from 'node:test';
import assert from 'node:assert/strict';
import { animateElement, createMotionController } from '../../src/index.js';
import {media} from '../helpers/scope.mjs';

function fixture() {
  const listeners = new Set();
  const media = {
    matches: false,
    addEventListener: (_, fn) => listeners.add(fn),
    removeEventListener: (_, fn) => listeners.delete(fn),
    change() { this.matches = true; for (const fn of [...listeners]) fn(); },
  };
  const calls = [];
  const document = { defaultView: { matchMedia: () => media, getComputedStyle: target => target.paint } };
  const target = {
    ownerDocument: document, paint: { height: '57px', opacity: '.4' },
    animate(frames, timing) {
      if (timing.easing === 'invalid') throw new TypeError('Invalid easing');
      let resolve, reject;
      const finished = new Promise((yes, no) => { resolve = yes; reject = no; });
      const animation = {
        finished, playState: 'running',
        finish() { this.playState = 'finished'; resolve(); },
        cancel() { this.playState = 'idle'; reject(new Error('Cancelled')); },
      };
      calls.push({ frames, timing, animation });
      return animation;
    },
  };
  const scope = { ownerDocument: document, contains: node => node === target };
  return { target, scope, calls, media, listeners };
}
const configuration = () => ({
  keyframes: [{ height: '0px', opacity: 0 }, { height: '120px', opacity: 1 }],
  timing: { duration: 240, delay: 0, iterations: 1, direction: 'normal', fill: 'both', easing: 'linear' },
  reducedMotion: 'system',
});
const flush = () => new Promise(resolve => setImmediate(resolve));

test('stable completion waits for the replacement reduced-motion animation and releases listeners', async () => {
  const f = fixture();
  const handle = animateElement(f.target, configuration());
  const completion = handle.finished;
  let settled = false;
  completion.then(() => { settled = true; });
  f.media.change();
  await flush();
  assert.equal(handle.finished, completion);
  assert.equal(settled, false);
  assert.equal(f.calls.length, 2);
  assert.equal(f.calls[1].timing.duration, 0);
  f.calls[1].animation.finish();
  assert.equal(await completion, true);
  assert.equal(f.listeners.size, 0);
  handle.dispose();
});

test('keyed reversal samples the current paint, preserves caller input and isolates containers', async () => {
  const a = fixture(), b = fixture();
  const first = createMotionController(a.scope), second = createMotionController(b.scope);
  const opening = first.play('surface', a.target, configuration());
  const independent = second.play('surface', b.target, configuration());
  const input = configuration(), before = structuredClone(input);
  const closing = first.retarget('surface', a.target, input);
  assert.equal(await opening.finished, false);
  assert.deepEqual(input, before);
  assert.equal(a.calls[1].frames[0].height, '57px');
  assert.equal(a.calls[1].frames[0].opacity, '.4');
  assert.equal(independent.animation.playState, 'running');
  await flush();
  assert.equal(closing.animation.playState, 'running');
  closing.animation.finish();
  assert.equal(await closing.finished, true);
  await flush();
  assert.equal(a.listeners.size, 0);
  first.dispose(); second.dispose();
  assert.equal(await independent.finished, false);
  assert.equal(b.listeners.size, 0);
});

test('invalid updates and targets leave active work running; disposal prevents replay', async () => {
  const f = fixture(), controller = createMotionController(f.scope);
  const running = controller.play('surface', f.target, configuration());
  const bad = configuration(); delete bad.timing.duration;
  assert.throws(() => controller.retarget('surface', f.target, bad), /timing/);
  assert.throws(() => controller.play('surface', fixture().target, configuration()), /owned/);
  assert.throws(() => controller.play('surface', f.target, { ...configuration(), timing: { ...configuration().timing, easing: 'invalid' } }), /easing/);
  assert.equal(running.animation.playState, 'running');
  controller.dispose(); controller.dispose();
  assert.equal(await running.finished, false);
  f.media.change();
  assert.equal(f.calls.length, 1);
  assert.equal(f.listeners.size, 0);
  assert.throws(() => controller.play('surface', f.target, configuration()), /disposed/);
});

test('cancelling one channel does not stop another channel of the same scope', async () => {
  const f = fixture(), controller = createMotionController(f.scope);
  const shell = controller.play('shell', f.target, configuration());
  const content = controller.play('content', f.target, configuration());
  controller.cancel('shell');
  assert.equal(await shell.finished, false);
  assert.equal(content.animation.playState, 'running');
  controller.cancelAll();
  assert.equal(await content.finished, false);
  assert.equal(f.listeners.size, 0);
  controller.dispose();
});

test('an explicit filled end state survives completion until its caller releases it', async () => {
  const f = fixture(), controller = createMotionController(f.scope);
  const effect = controller.play('surface', f.target, configuration());
  effect.animation.finish();
  assert.equal(await effect.finished, true);
  await flush();
  assert.equal(effect.animation.playState, 'finished');
  controller.cancel('surface');
  assert.equal(effect.animation.playState, 'idle');
  controller.dispose();
});

test('animation has no timing presets, copies caller input and isolates cancellation',()=>{
  const calls=[];function target(){return{ownerDocument:{defaultView:{matchMedia:()=>media(false)}},animate:(frames,options)=>{const animation={cancelled:false,cancel(){this.cancelled=true;}};calls.push({frames,options,animation});return animation;}};}
  const configuration={keyframes:[{opacity:0},{opacity:1}],timing:{duration:43,delay:0,easing:'linear',iterations:1,direction:'normal',fill:'both'},reducedMotion:'allow'};
  assert.throws(()=>animateElement(target(),{keyframes:configuration.keyframes}),/timing/);
  const a=animateElement(target(),configuration),b=animateElement(target(),configuration);configuration.keyframes[0].opacity=1;configuration.timing.duration=99;assert.equal(calls[0].frames[0].opacity,0);assert.equal(calls[0].options.duration,43);a.cancel();assert.equal(a.animation.cancelled,true);assert.equal(b.animation.cancelled,false);a.dispose();b.dispose();
});

test('a cancelled animation is never restarted by later system preferences',()=>{
  const preference=media(false);let executions=0;const target={ownerDocument:{defaultView:{matchMedia:()=>preference}},animate:()=>{executions++;return{playState:'running',cancel(){this.playState='idle';}};}};
  const handle=animateElement(target,{keyframes:[{opacity:0},{opacity:1}],timing:{duration:31,delay:0,easing:'linear',iterations:1,direction:'normal',fill:'both'},reducedMotion:'system'});
  handle.cancel();preference.change(true);assert.equal(executions,1);handle.dispose();assert.equal(preference.listeners,0);
});
