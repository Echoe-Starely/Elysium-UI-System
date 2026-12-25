import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {bindTheme,defineElysiumElements} from '../../src/index.js';
import {root} from '../../scripts/paths.mjs';
import {checkStructure} from '../../scripts/check-structure.mjs';
import {scope,configuration} from '../helpers/scope.mjs';

test('shared source and exports contain no palette, stylesheet, visual preset or persistence',()=>{
  assert.equal(checkStructure(),true);assert.deepEqual(defineElysiumElements(),[]);
  const pkg=JSON.parse(fs.readFileSync(path.join(root,'package.json')));assert.deepEqual(Object.keys(pkg.exports),['.']);assert.equal(Object.keys(pkg.dependencies??{}).length,0);
});
test('distribution is reproducible behavior code without historical or caller configuration',()=>{
  const manifest=JSON.parse(fs.readFileSync(path.join(root,'dist/manifest.json')));assert.equal(manifest.version,JSON.parse(fs.readFileSync(path.join(root,'package.json'))).version);
  for(const [name,hash] of Object.entries(manifest.files)){assert.match(name,/\.(?:js|d\.ts)$/);assert.equal(createHash('sha256').update(fs.readFileSync(path.join(root,'dist',name))).digest('hex'),hash);}
});
test('caller configuration changes cannot write back into any shared source file',()=>{
  const names=Object.keys(JSON.parse(fs.readFileSync(path.join(root,'dist/manifest.json'))).files);
  const before=names.map(name=>fs.readFileSync(path.join(root,'src',name)));
  const target=scope();const binding=bindTheme(target,configuration('owner'));binding.setMode('dark');binding.update(configuration('changed-owner'));binding.dispose();
  names.forEach((name,index)=>assert.ok(fs.readFileSync(path.join(root,'src',name)).equals(before[index]),name));
});
