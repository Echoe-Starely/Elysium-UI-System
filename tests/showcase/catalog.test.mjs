import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as publicApi from '../../src/index.js';
import { demonstrations } from '../../showcase/catalog.js';
import { root } from '../../scripts/paths.mjs';

test('every public method has a delivered showcase section and example resources stay outside the public build', () => {
  assert.deepEqual([...new Set(demonstrations.flatMap(demo => demo.methods))].sort(), Object.keys(publicApi).sort());
  const html = fs.readFileSync(path.join(root, 'showcase/index.html'), 'utf8');
  for (const demo of demonstrations) {
    assert.ok(html.includes(`id="${demo.id}"`), `Missing example section: ${demo.id}`);
    for (const element of demo.elements ?? []) assert.ok(html.includes(`<${element} `), `Missing behavior element: ${element}`);
  }
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'dist/manifest.json')));
  assert.ok(Object.keys(manifest.files).every(name => fs.existsSync(path.join(root, 'src', name))), 'Only public source can enter the build');
  for (const asset of ['main.js', 'parameters.js', 'catalog.js', 'styles.css']) assert.ok(!Object.hasOwn(manifest.files, asset), `${asset} must remain showcase-owned`);
});
