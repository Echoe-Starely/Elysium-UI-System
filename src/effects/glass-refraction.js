const owners = new WeakMap();
const channels = ['R', 'G', 'B', 'A'];

/** RG encodes the rounded edge's displacement vector; B/A are data channels. */
export function createGlassDisplacementMap(input) {
  return displacementMap(input, null);
}

/** Edge and continuous interior curvature; every optical value is caller supplied. */
export function createLiquidGlassDisplacementMap(input) {
  if (!input || !Number.isFinite(input.interiorStrength) || input.interiorStrength < 0 || input.interiorStrength > 1 || !Number.isFinite(input.waves) || input.waves <= 0 || input.waves > 8) throw new TypeError('Explicit bounded interior strength and wave count are required');
  return displacementMap(input, {strength: input.interiorStrength, waves: input.waves});
}

/** Lossless, opaque RGB data URL for feImage. The source pixels require no canvas readback. */
export function createLiquidGlassDisplacementMapURL(input) {
  const {width, height, data} = createLiquidGlassDisplacementMap(input);
  // A top-down 24-bit bitmap stores BGR rows padded to a multiple of four bytes.
  const stride = Math.ceil(width * 3 / 4) * 4;
  const headerSize = 54;
  const bytes = new Uint8Array(headerSize + stride * height);
  const header = new DataView(bytes.buffer);
  bytes.set([0x42, 0x4d]);
  header.setUint32(2, bytes.length, true);
  header.setUint32(10, headerSize, true);
  header.setUint32(14, 40, true);
  header.setInt32(18, width, true);
  header.setInt32(22, -height, true);
  header.setUint16(26, 1, true);
  header.setUint16(28, 24, true);
  header.setUint32(34, stride * height, true);
  let source = 0;
  for (let y = 0; y < height; y++) {
    let target = headerSize + y * stride;
    for (let x = 0; x < width; x++, source += 4) {
      bytes[target++] = data[source + 2];
      bytes[target++] = data[source + 1];
      bytes[target++] = data[source];
    }
  }
  if (bytes.toBase64) return 'data:image/bmp;base64,' + bytes.toBase64();
  // Three-byte alignment lets independently encoded chunks concatenate without padding.
  const parts = [];
  const chunkSize = 3 * 4096;
  for (let start = 0; start < bytes.length; start += chunkSize) {
    parts.push(btoa(String.fromCharCode(...bytes.subarray(start, start + chunkSize))));
  }
  return 'data:image/bmp;base64,' + parts.join('');
}

function displacementMap(input, interior) {
  if (!input) throw new TypeError('Explicit displacement geometry is required');
  const {width, height, cornerRadius, edgeWidth, strength} = input;
  if (![width, height].every(value => Number.isInteger(value) && value > 0) || width * height > 16777216 || !Number.isFinite(cornerRadius) || cornerRadius < 0 || cornerRadius > Math.min(width, height) / 2 || !Number.isFinite(edgeWidth) || edgeWidth <= 0 || edgeWidth > Math.min(width, height) / 2 || !Number.isFinite(strength) || strength < 0 || strength > 1) throw new TypeError('Finite, bounded displacement dimensions, radius, edge and strength are required');
  const data = new Uint8ClampedArray(width * height * 4);
  const halfWidth = width / 2, halfHeight = height / 2;
  // Opposite quadrants share depth and have opposite displacements. Reflect the
  // unrounded vectors: reflecting the quantized channel would turn neutral 128 into 127.
  function write(index, red, green) {
    data[index] = red;
    data[index + 1] = green;
    data[index + 2] = 128;
    data[index + 3] = 255;
  }
  for (let y = 0; y < halfHeight; y++) {
    const dy = y + .5 - halfHeight, qy = Math.abs(dy) - halfHeight + cornerRadius;
    const outsideY = Math.max(qy, 0);
    const yWave = interior && Math.sin(Math.PI * dy / halfHeight * interior.waves);
    const yEnvelope = interior && Math.cos(Math.PI * dy / height);
    const top = y * width, bottom = (height - 1 - y) * width;
    for (let x = 0; x < halfWidth; x++) {
      const dx = x + .5 - halfWidth, qx = Math.abs(dx) - halfWidth + cornerRadius;
      const outsideX = Math.max(qx, 0);
      const length = outsideX && outsideY ? Math.hypot(outsideX, outsideY) : outsideX + outsideY;
      const depth = -(length + Math.min(Math.max(qx, qy), 0) - cornerRadius);
      let nx = 0, ny = 0;
      if (length) { nx = outsideX / length * Math.sign(dx); ny = outsideY / length * Math.sign(dy); }
      else if (qx > qy) nx = Math.sign(dx);
      else ny = Math.sign(dy);
      const amount = depth > 0 && depth < edgeWidth ? Math.sin(Math.PI * depth / edgeWidth) * strength * 127.5 : 0;
      const envelope = interior && depth > 0 ? Math.sin(Math.min(1, depth / edgeWidth) * Math.PI / 2) ** 2 * interior.strength * 127.5 : 0;
      const bendX = interior ? Math.sin(Math.PI * dx / halfWidth * interior.waves) * yEnvelope * envelope : 0;
      const bendY = interior ? yWave * Math.cos(Math.PI * dx / width) * envelope : 0;
      const leftRed = 127.5 + nx * amount + bendX, rightRed = 127.5 - nx * amount - bendX;
      const topGreen = 127.5 + ny * amount + bendY, bottomGreen = 127.5 - ny * amount - bendY;
      const right = width - 1 - x;
      write((top + x) * 4, leftRed, topGreen);
      write((top + right) * 4, rightRed, topGreen);
      write((bottom + x) * 4, leftRed, bottomGreen);
      write((bottom + right) * 4, rightRed, bottomGreen);
    }
  }
  return {width, height, data};
}

/** Binds a caller-owned SVG graph. Its backdrop-filter and opaque fallback stay caller-owned. */
export function bindGlassRefraction({root, filter, map, displacement}, input) {
  if (!root?.ownerDocument || ![filter, map, displacement].every(element => root.contains(element)) || filter?.localName !== 'filter' || map?.localName !== 'feImage' || displacement?.localName !== 'feDisplacementMap' || !filter.contains(map) || !filter.contains(displacement)) throw new TypeError('An explicit root and owned SVG filter graph are required');
  if ([filter, map, displacement].some(element => owners.has(element))) throw new Error('Refraction graph is already bound');
  const validate = next => {
    if (!next || typeof next.mapURL !== 'string' || !next.mapURL.trim() || !Number.isFinite(next.scale) || !channels.includes(next.xChannel) || !channels.includes(next.yChannel) || typeof next.enabled !== 'boolean') throw new TypeError('Explicit map URL, scale, channels and enabled state are required');
    return {...next};
  };
  let config = validate(input), disposed = false;
  const snapshots = [[map, ['href']], [displacement, ['scale', 'xChannelSelector', 'yChannelSelector']]].map(([element, names]) => [element, new Map(names.map(name => [name, element.getAttribute(name)]))]);
  const view = root.ownerDocument.defaultView;
  const preferences = ['(forced-colors: active)', '(prefers-reduced-transparency: reduce)', '(prefers-reduced-motion: reduce)'].map(query => view.matchMedia(query));
  const render = () => {
    map.setAttribute('href', config.mapURL); displacement.setAttribute('scale', String(config.enabled && !preferences.some(media => media.matches) ? config.scale : 0));
    displacement.setAttribute('xChannelSelector', config.xChannel); displacement.setAttribute('yChannelSelector', config.yChannel);
  };
  for (const element of [filter, map, displacement]) owners.set(element, true);
  for (const media of preferences) media.addEventListener('change', render);
  render();
  return {
    get enabled() { return config.enabled && !preferences.some(media => media.matches); },
    update(next) { if (disposed) throw new Error('Refraction is disposed'); config = validate(next); render(); },
    dispose() {
      if (disposed) return; disposed = true;
      for (const media of preferences) media.removeEventListener('change', render);
      for (const [element, attrs] of snapshots) for (const [name, value] of attrs) value === null ? element.removeAttribute(name) : element.setAttribute(name, value);
      for (const element of [filter, map, displacement]) owners.delete(element);
    },
  };
}
