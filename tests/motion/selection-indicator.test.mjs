import test from 'node:test';
import assert from 'node:assert/strict';
import {bindSelectionIndicator} from '../../src/index.js';
import {fixture} from '../helpers/dom.mjs';

const timing = () => ({duration: 300, delay: 0, easing: 'linear', iterations: 1, direction: 'normal', fill: 'both'});
function setup() {
  const dom = fixture(), root = dom.element(), indicator = dom.element('span', root), first = dom.element('button', root), second = dom.element('button', root);
  first.rect = {left: 10, top: 12, width: 80, height: 44}; second.rect = {left: 100, top: 12, width: 120, height: 44};
  const config = {target: first, timing: timing(), reducedMotion: 'system'};
  return {...dom, root, indicator, first, second, config};
}
test('indicator measures scaling/borders/scroll and restores only its own inline geometry', () => {
  const a = setup(), b = setup(); a.root.rect = {left: 20, top: 40, width: 800, height: 160}; a.root.clientLeft = 2; a.root.clientTop = 3; a.root.scrollLeft = 15; a.root.scrollTop = 5;
  a.first.rect = {left: 60, top: 80, width: 160, height: 88}; a.indicator.style.setProperty('width', 'original', 'important');
  const first = bindSelectionIndicator(a, a.config), second = bindSelectionIndicator(b, b.config);
  assert.equal(a.indicator.style.getPropertyValue('left'), '33px'); assert.equal(a.indicator.style.getPropertyValue('top'), '22px'); assert.equal(a.indicator.style.getPropertyValue('width'), '80px');
  first.dispose(); first.dispose(); assert.equal(a.indicator.style.getPropertyValue('width'), 'original'); assert.equal(a.indicator.style.getPropertyPriority('width'), 'important'); assert.equal(b.indicator.style.getPropertyValue('width'), '80px'); second.dispose();
});
test('indicator retargets current presentation and stale completions cannot cancel new selection', async () => {
  const a = setup(), handle = bindSelectionIndicator(a, a.config);
  a.indicator.rect = {...a.first.rect};
  handle.update({...a.config, target: a.second}); assert.equal(a.indicator.animations.length, 1); assert.equal(a.indicator.style.getPropertyValue('width'), '120px');
  a.indicator.rect = {left: 45, top: 12, width: 100, height: 44};
  handle.update(a.config); const latest = a.indicator.animations[1]; assert.equal(latest.keyframes[0].transform, 'translate(35px, 0px) scale(1.25, 1)');
  assert.deepEqual(Object.keys(latest.keyframes[0]), ['transform']);
  await Promise.resolve(); latest.animation.finish(); await Promise.resolve(); assert.equal(a.indicator.style.getPropertyValue('left'), '10px');
  a.first.rect.width = 90; a.observers[0].callback(); a.flush(); assert.equal(a.indicator.style.getPropertyValue('width'), '90px');
  handle.update({...a.config, target: null}); assert.equal(a.indicator.getAttribute('hidden'), ''); handle.update(a.config); assert.equal(a.indicator.getAttribute('hidden'), null);
  a.observers[0].callback(); handle.dispose(); assert.equal(a.frames.size, 0); assert.equal(a.observers[0].targets.size, 0);
});
test('invalid indicator input never changes the current geometry or cancels ongoing work', () => {
  const a = setup(); assert.throws(() => bindSelectionIndicator(a, {...a.config, timing: {}}), /timing/); assert.equal(a.indicator.values.size, 0);
  const handle = bindSelectionIndicator(a, a.config); handle.update({...a.config, target: a.second});
  assert.throws(() => handle.update({...a.config, timing: {...timing(), easing: 'invalid'}}), /easing/); assert.equal(a.indicator.style.getPropertyValue('left'), '100px');
  assert.throws(() => handle.update({...a.config, target: fixture().element()}), /owned/);
  a.medias.get('(prefers-reduced-motion: reduce)').change(true); assert.equal(a.indicator.animations.at(-1).timing.duration, 0); handle.dispose();
});
test('explicit reduced motion snaps without creating a movement animation', () => {
  const a = setup(), handle = bindSelectionIndicator(a, a.config);
  handle.update({...a.config, target: a.second, reducedMotion: 'reduce'});
  assert.equal(a.indicator.animations.length, 0); assert.equal(a.indicator.style.getPropertyValue('left'), '100px'); handle.dispose();
});
test('press-scale recovery and observer delivery cannot cancel the selected tab slide', async () => {
  const a = setup();
  Object.assign(a.first, {offsetParent: a.root, offsetLeft: 10, offsetTop: 12, offsetWidth: 80, offsetHeight: 44});
  Object.assign(a.second, {offsetParent: a.root, offsetLeft: 100, offsetTop: 12, offsetWidth: 120, offsetHeight: 44});
  const handle = bindSelectionIndicator(a, a.config); a.indicator.rect = {...a.first.rect};
  // Native click happens while the button is still scaled from the press.
  a.second.rect = {left: 101.8, top: 12.66, width: 116.4, height: 42.68};
  handle.update({...a.config, target: a.second});
  const active = a.indicator.animations.at(-1); let cancelled = false;
  active.animation.finished.catch(() => { cancelled = true; });
  assert.equal(a.indicator.style.getPropertyValue('left'), '100px');
  assert.equal(a.indicator.style.getPropertyValue('width'), '120px');
  for (const ratio of [.98, .99, 1]) {
    a.second.rect = {left: 100 + 60 * (1 - ratio), top: 12 + 22 * (1 - ratio), width: 120 * ratio, height: 44 * ratio};
    a.observers[0].callback(); a.flush();
  }
  await Promise.resolve(); await Promise.resolve();
  assert.equal(cancelled, false); assert.equal(a.indicator.animations.length, 1);
  active.animation.finish(); handle.dispose();
});
