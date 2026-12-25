import test from 'node:test';
import assert from 'node:assert/strict';
import {bindStyles} from '../../src/index.js';
import {scope} from '../helpers/scope.mjs';

test('style effects take explicit properties and never mutate supplied objects',()=>{
  const a=scope(),b=scope();const input=Object.freeze({'--host-effect':'caller-effect'});const binding=bindStyles(a,input);assert.equal(a.style.getPropertyValue('--host-effect'),'caller-effect');assert.equal(b.style.getPropertyValue('--host-effect'),'');binding.update({'--host-other':'other'});assert.equal(a.style.getPropertyValue('--host-effect'),'');binding.dispose();assert.equal(a.style.getPropertyValue('--host-other'),'');assert.throws(()=>bindStyles(a),/required/);
});
