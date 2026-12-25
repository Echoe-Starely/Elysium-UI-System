import {createGlassDisplacementMap} from '../dist/index.js';

// Sample the offset field at a smaller resolution than the backdrop.
self.onmessage = async ({data:{id,width,height,radius}}) => {
  try {
    const ratio = Math.min(1, Math.sqrt(24576 / (width * height)));
    const w = Math.max(1, Math.floor(width * ratio)), h = Math.max(1, Math.floor(height * ratio));
    const r = radius * Math.min(w / width, h / height);
    const edgeWidth = Math.min(Math.max(r * .96, .5), Math.min(w, h) / 2);
    const strength = Math.min(1, 1.9 * radius * .96 / (Math.PI * 48));
    const map = createGlassDisplacementMap({width:w,height:h,cornerRadius:r,edgeWidth,strength});
    const canvas = new OffscreenCanvas(w,h);
    const context = canvas.getContext('2d');
    const pixels = context.createImageData(w,h);
    pixels.data.set(map.data);
    context.putImageData(pixels,0,0);
    const blob = await canvas.convertToBlob();
    const reader = new FileReader();
    reader.onloadend = () => self.postMessage({id,url:reader.result});
    reader.readAsDataURL(blob);
  } catch {
    self.postMessage({id,url:null});
  }
};
