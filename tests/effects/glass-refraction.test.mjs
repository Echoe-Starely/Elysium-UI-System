import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createGlassDisplacementMap, createLiquidGlassDisplacementMap, createLiquidGlassDisplacementMapURL, bindGlassRefraction} from '../../src/index.js';
import {fixture} from '../helpers/dom.mjs';

function setup() {
  const dom = fixture(), root = dom.element(), filter = dom.element('filter', root), map = dom.element('feImage', filter), displacement = dom.element('feDisplacementMap', filter);
  return {...dom, root, filter, map, displacement};
}
const config = () => ({mapURL: 'data:image/png;base64,caller-map', scale: 22, xChannel: 'R', yChannel: 'G', enabled: true});
test('lossless bitmap rows and channels match the original liquid displacement pixels', () => {
  const digest = createHash('sha256');
  for (const [width, height] of [[1,1], [1,8192], [2,3], [5,6], [35,20], [34,21], [87,93], [20,20], [2048,4]]) {
    const limit = Math.min(width, height) / 2;
    for (const k of [0, .4, 1]) for (const waves of [.1, 1, 6.25, 8]) {
      const geometry = Object.freeze({width, height, cornerRadius: limit * k, edgeWidth: limit * (1 - k/2),
        strength: 1 - k, interiorStrength: k, waves});
      const pixels = createLiquidGlassDisplacementMap(geometry).data;
      digest.update(pixels);
      const [format, body] = createLiquidGlassDisplacementMapURL(geometry).split(',');
      assert.equal(format, 'data:image/bmp;base64');
      const bmp = Buffer.from(body, 'base64');
      assert.equal(bmp.toString('ascii', 0, 2), 'BM');
      assert.equal(bmp.readUInt32LE(2), bmp.length);
      assert.equal(bmp.readUInt32LE(14), 40);
      assert.equal(bmp.readInt32LE(18), width);
      assert.equal(bmp.readInt32LE(22), -height);
      assert.equal(bmp.readUInt16LE(26), 1);
      assert.equal(bmp.readUInt16LE(28), 24);
      assert.equal(bmp.readUInt32LE(30), 0);
      const start = bmp.readUInt32LE(10), stride = Math.ceil(width * 3 / 4) * 4;
      assert.equal(bmp.length, start + stride * height);
      const decoded = Buffer.alloc(pixels.length, 255);
      for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
        const source = start + y * stride + x * 3, target = (y * width + x) * 4;
        decoded[target] = bmp[source + 2];
        decoded[target + 1] = bmp[source + 1];
        decoded[target + 2] = bmp[source];
      }
      assert.ok(decoded.equals(Buffer.from(pixels.buffer)), 'Decoded BMP channels must match RGBA for ' + JSON.stringify(geometry));
    }
  }
  // Captured from the unmodified preview.9 generator for the entire matrix.
  assert.equal(digest.digest('hex'), 'b89b9de18a492b83139c4ad5b0a474e3ae1e6c75ee2775e7d01da4913d2cac1a');
  assert.throws(() => createLiquidGlassDisplacementMapURL({}), /bounded/);
});
test('liquid curvature affects the interior continuously, preserves symmetry and isolates caller data', () => {
  const input = Object.freeze({width:80,height:44,cornerRadius:14,edgeWidth:8,strength:.6,interiorStrength:.3,waves:1});
  const a=createLiquidGlassDisplacementMap(input), b=createLiquidGlassDisplacementMap(input);
  const at=(map,x,y,channel)=>map.data[(y*80+x)*4+channel];
  assert.notEqual(at(a,20,22,0),128);
  assert.equal(at(a,20,22,0)+at(a,59,22,0),255);
  assert.equal(at(a,40,12,1)+at(a,40,31,1),255);
  const edge=createGlassDisplacementMap(input), flat=createLiquidGlassDisplacementMap({...input,interiorStrength:0});
  assert.deepEqual(flat.data,edge.data);
  a.data.fill(0);assert.notEqual(b.data[3],0);
  for(const change of [{interiorStrength:undefined},{interiorStrength:NaN},{interiorStrength:2},{waves:0},{waves:Infinity},{waves:9},{width:0}])assert.throws(()=>createLiquidGlassDisplacementMap({...input,...change}),/bounded/);
});
test('rounded displacement encodes mirrored edge normals with a neutral interior and bounded allocation', () => {
  const input = {width: 80, height: 44, cornerRadius: 14, edgeWidth: 8, strength: .8}, before = structuredClone(input);
  const map = createGlassDisplacementMap(input), pixel = (x, y) => [...map.data.slice((y * 80 + x) * 4, (y * 80 + x) * 4 + 4)];
  assert.deepEqual(input, before); assert.deepEqual(pixel(40, 22), [128, 128, 128, 255]);
  assert.ok(pixel(3, 22)[0] < 128); assert.ok(pixel(76, 22)[0] > 128); assert.equal(pixel(3, 22)[0] + pixel(76, 22)[0], 255);
  assert.ok(pixel(40, 3)[1] < 128); assert.ok(pixel(40, 40)[1] > 128); assert.equal(pixel(40, 3)[1] + pixel(40, 40)[1], 255);
  const other = createGlassDisplacementMap(input); map.data.fill(0); assert.notEqual(other.data[3], 0);
  for (const change of [{width: 0}, {height: 2.5}, {width: 1000000}, {cornerRadius: 23}, {edgeWidth: 0}, {strength: 2}]) assert.throws(() => createGlassDisplacementMap({...input, ...change}), /bounded/);
});
test('refraction binds caller SVG attributes, isolates scopes and follows system accessibility preferences', () => {
  const a = setup(), b = setup(), input = config(), before = structuredClone(input); a.displacement.setAttribute('scale', 'original');
  const first = bindGlassRefraction(a, input), second = bindGlassRefraction(b, config()); input.scale = 99; assert.deepEqual(before, config()); assert.equal(a.displacement.getAttribute('scale'), '22');
  a.medias.get('(prefers-reduced-transparency: reduce)').change(true); assert.equal(first.enabled, false); assert.equal(a.displacement.getAttribute('scale'), '0'); assert.equal(second.enabled, true);
  a.medias.get('(prefers-reduced-transparency: reduce)').change(false); assert.equal(first.enabled, true);
  a.medias.get('(prefers-reduced-motion: reduce)').change(true); assert.equal(a.displacement.getAttribute('scale'), '0');
  first.dispose(); first.dispose(); assert.equal(a.displacement.getAttribute('scale'), 'original'); assert.equal(a.map.getAttribute('href'), null);
  a.medias.get('(prefers-reduced-motion: reduce)').change(false); assert.equal(a.displacement.getAttribute('scale'), 'original'); assert.equal(b.displacement.getAttribute('scale'), '22'); second.dispose();
});
test('incomplete refraction inputs fail before writes and an invalid update preserves the graph', () => {
  const a = setup(); assert.throws(() => bindGlassRefraction(a, {}), /explicit/i); assert.equal(a.map.attrs.size, 0);
  const handle = bindGlassRefraction(a, config()); assert.throws(() => handle.update({...config(), scale: NaN}), /explicit/i); assert.equal(a.displacement.getAttribute('scale'), '22');
  assert.throws(() => bindGlassRefraction(a, config()), /already/); handle.dispose();
});
