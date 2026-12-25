import test from 'node:test';
import assert from 'node:assert/strict';
import {bindTheme,setTheme,setDensity} from '../../src/index.js';
import {media,scope,configuration} from '../helpers/scope.mjs';

test('two callers, configuration mutations and updates cannot affect each other',()=>{
  const preference=media(false);const a=scope(preference),b=scope(preference);const input=configuration('caller-a');const original=structuredClone(input);
  const first=bindTheme(a,input),second=bindTheme(b,configuration('caller-b'));
  assert.deepEqual(input,original);input.light['--host-surface']='mutated-outside';assert.equal(a.style.getPropertyValue('--host-surface'),'caller-a-light');
  first.setMode('dark');assert.equal(a.style.getPropertyValue('--host-surface'),'caller-a-dark');assert.equal(b.style.getPropertyValue('--host-surface'),'caller-b-light');
  first.update(configuration('caller-a-updated'));assert.equal(a.style.getPropertyValue('--host-surface'),'caller-a-updated-dark');assert.equal(b.style.getPropertyValue('--host-surface'),'caller-b-light');
  first.dispose();assert.equal(a.style.getPropertyValue('--host-surface'),'');assert.equal(b.style.getPropertyValue('--host-surface'),'caller-b-light');second.dispose();assert.equal(preference.listeners,0);
});
test('system changes affect only followers; explicit modes remain independent',()=>{
  const preference=media(false);const a=scope(preference),b=scope(preference);const follower=bindTheme(a,configuration('follow'));const fixed=bindTheme(b,{...configuration('fixed'),mode:'light'});
  preference.change(true);assert.equal(follower.resolvedTheme,'dark');assert.equal(a.style.getPropertyValue('--host-surface'),'follow-dark');assert.equal(fixed.resolvedTheme,'light');assert.equal(b.style.getPropertyValue('--host-surface'),'fixed-light');
  preference.change(false);assert.equal(a.style.getPropertyValue('--host-surface'),'follow-light');follower.dispose();fixed.dispose();
});
test('missing caller parameters fail without partial writes or implicit document scope',()=>{
  const target=scope();const bad=configuration('incomplete');delete bad.dark['--host-surface'];assert.throws(()=>bindTheme(target,bad),/Missing/);assert.equal(target.style.getPropertyValue('--host-spacing'),'');
  assert.throws(()=>bindTheme(undefined,configuration('x')),/scope/);assert.throws(()=>setTheme('dark'),/scope/);assert.throws(()=>setTheme('dark',target),/Bind/);assert.throws(()=>setDensity('compact'),/scope/);
});
test('bindings restore original values and priorities; duplicate ownership is explicit',()=>{
  const target=scope();target.style.setProperty('--host-surface','original','important');target.setAttribute('data-eu-theme','original-mode');const binding=bindTheme(target,configuration('temporary'));
  assert.throws(()=>bindTheme(target,configuration('duplicate')),/already/);binding.dispose();assert.equal(target.style.getPropertyValue('--host-surface'),'original');assert.equal(target.style.getPropertyPriority('--host-surface'),'important');assert.equal(target.getAttribute('data-eu-theme'),'original-mode');assert.throws(()=>binding.setMode('dark'),/disposed/);
});
