import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {root} from '../../scripts/paths.mjs';
import {publicPath} from '../../showcase/server.mjs';

test('preview server exposes only showcase assets, built code and explicitly supplied consumer files',()=>{
  assert.equal(publicPath('/'),path.join(root,'showcase/index.html'));
  for(const name of ['styles.css','main.js','parameters.js','catalog.js','glass-clock.html','glass-clock.css','glass-clock.js','glass-clock-map.js'])assert.equal(publicPath('/showcase/'+name),path.join(root,'showcase',name));
  for(const url of ['/showcase/server.mjs','/showcase/README.md','/showcase/../package.json','/showcase/%5c..%5cpackage.json','/showcase/unknown.js','/appearance/parameters.json','/host/index.html','/ui-system-v1/README.md','/.git/config','/src/index.js','/package.json','/dist/%5c..%5cpackage.json'])assert.equal(publicPath(url),null,url);
});
