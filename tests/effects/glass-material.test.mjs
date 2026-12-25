import test from 'node:test';
import assert from 'node:assert/strict';
import {bindGlassMaterial} from '../../src/index.js';
function fixture(supports=true){
  const medias=new Map(),frames=new Map();let sequence=0;
  const view=new EventTarget();view.CSS={supports:property=>property==='backdrop-filter'?supports:true};
  view.matchMedia=query=>{if(!medias.has(query)){const media=new EventTarget();media.matches=false;media.change=value=>{media.matches=value;media.dispatchEvent(new Event('change'));};medias.set(query,media);}return medias.get(query);};
  view.requestAnimationFrame=fn=>{frames.set(++sequence,fn);return sequence;};view.cancelAnimationFrame=id=>frames.delete(id);
  view.getComputedStyle=()=>({transform:'matrix(1,0,0,1,0,0)'});
  const document={defaultView:view};
  class Element extends EventTarget{
    constructor(){super();this.ownerDocument=document;this.attrs=new Map();this.values=new Map();this.animations=[];this.style={setProperty:(k,v,p='')=>this.values.set(k,{v,p}),getPropertyValue:k=>this.values.get(k)?.v??'',getPropertyPriority:k=>this.values.get(k)?.p??'',removeProperty:k=>this.values.delete(k)};}
    getAttribute(k){return this.attrs.get(k)??null;}setAttribute(k,v){this.attrs.set(k,String(v));}removeAttribute(k){this.attrs.delete(k);}hasAttribute(k){return this.attrs.has(k);}
    getBoundingClientRect(){return{x:0,y:0,width:200,height:60};}
    animate(frames,timing){let resolve,reject;const finished=new Promise((yes,no)=>{resolve=yes;reject=no;});const animation={finished,cancel(){reject(new Error('cancelled'));},finish:resolve};this.animations.push({frames,timing,animation});return animation;}
  }
  const elements={root:new Element(),surface:new Element(),lens:new Element(),light:new Element()};elements.root.contains=node=>Object.values(elements).includes(node);
  const fire=(type,extra={})=>{const event=new Event(type);Object.assign(event,extra);elements.root.dispatchEvent(event);};
  return{...elements,view,medias,frames,fire,flush(){for(const [id,fn]of frames){frames.delete(id);fn();}}};
}
const config=()=>({surface:{'background':'caller-tint','backdrop-filter':'blur(3px)'},lens:{'background':'caller-lens'},fallback:{surface:{'background':'caller-opaque','backdrop-filter':'none'},lens:{'background':'caller-solid'}},lighting:{idleX:.3,idleY:.2},press:{scale:1.04,timing:{duration:160,delay:0,easing:'linear',iterations:1,direction:'normal',fill:'both'},reducedMotion:'system'}});
test('glass surfaces copy parameters, isolate callers, retarget local press and dispose every listener',()=>{
  const a=fixture(),b=fixture(),input=config(),before=structuredClone(input);a.surface.style.setProperty('background','original','important');
  const first=bindGlassMaterial(a,input),second=bindGlassMaterial(b,config());assert.deepEqual(input,before);input.surface.background='mutated';assert.equal(a.surface.style.getPropertyValue('background'),'caller-tint');
  a.fire('pointermove',{clientX:100,clientY:30,pointerType:'mouse'});a.flush();assert.equal(a.light.style.getPropertyValue('background-position'),'50% 50%');assert.equal(b.light.style.getPropertyValue('background-position'),'30% 20%');
  a.fire('pointerdown',{button:0});a.fire('pointerleave');assert.equal(a.lens.animations.length,2);assert.equal(b.lens.animations.length,0);
  assert.throws(()=>bindGlassMaterial(a,config()),/already/);const invalid=config();delete invalid.press.timing.duration;assert.throws(()=>first.update(invalid),/timing/);assert.equal(a.surface.style.getPropertyValue('background'),'caller-tint');
  first.dispose();first.dispose();assert.equal(a.surface.style.getPropertyValue('background'),'original');assert.equal(a.surface.style.getPropertyPriority('background'),'important');assert.equal(a.root.getAttribute('data-eu-material'),null);a.fire('pointermove',{clientX:1,clientY:1});assert.equal(a.frames.size,0);assert.equal(second.mode,'glass');second.dispose();
});
test('transparency/contrast and reduced motion switch locally to accessible fallback without idle animation loops',()=>{
  const a=fixture(),b=fixture(false),first=bindGlassMaterial(a,config()),second=bindGlassMaterial(b,config());assert.equal(second.mode,'opaque');assert.equal(b.surface.style.getPropertyValue('background'),'caller-opaque');
  a.medias.get('(prefers-reduced-transparency: reduce)').change(true);assert.equal(first.mode,'opaque');assert.equal(a.lens.style.getPropertyValue('background'),'caller-solid');a.fire('pointerdown',{button:0});assert.equal(a.lens.animations.length,0);
  a.medias.get('(prefers-reduced-transparency: reduce)').change(false);a.medias.get('(prefers-reduced-motion: reduce)').change(true);a.fire('pointermove',{clientX:10,clientY:5});a.fire('pointerdown',{button:0});assert.equal(a.frames.size,0);assert.equal(a.lens.animations.length,0);
  first.dispose();second.dispose();
});
test('missing owned elements or incomplete material values produce no partial style writes',()=>{
  const a=fixture();assert.throws(()=>bindGlassMaterial(a),/parameters/);assert.equal(a.surface.values.size,0);const invalid=config();delete invalid.fallback;assert.throws(()=>bindGlassMaterial(a,invalid),/parameters/);assert.equal(a.lens.values.size,0);assert.throws(()=>bindGlassMaterial({...a,lens:fixture().lens},config()),/owned/);
});

function withEdge() {
  const elements = fixture(), inner = new elements.root.constructor(), outer = new elements.root.constructor();
  const contains = elements.root.contains;
  elements.root.contains = node => contains(node) || node === inner || node === outer;
  return {...elements,edge:{inner,outer}};
}
const edgeConfig = () => ({...config(),edge:{
  innerShadow:'inset 0 1px 3px white',outerShadow:'0 1px 2px black',maskImage:'linear-gradient(black,transparent)',opacity:.6
}});
test('inner reflection and outer shade follow their own material, restore styles and keep other instances independent', () => {
  const a = withEdge(), b = withEdge(), input = edgeConfig(), original = structuredClone(input);
  a.edge.outer.style.setProperty('box-shadow','old-shadow','important');
  const first = bindGlassMaterial(a,input), second = bindGlassMaterial(b,edgeConfig());
  assert.deepEqual(input,original);
  input.edge.opacity = .9;
  assert.equal(a.edge.inner.style.getPropertyValue('opacity'),'0.6');
  first.update(input);
  assert.equal(a.edge.inner.style.getPropertyValue('opacity'),'0.9');
  assert.equal(b.edge.inner.style.getPropertyValue('opacity'),'0.6');
  a.medias.get('(prefers-reduced-transparency: reduce)').change(true);
  assert.equal(a.edge.outer.style.getPropertyValue('box-shadow'),'none');
  assert.equal(a.edge.inner.style.getPropertyValue('opacity'),'0');
  a.medias.get('(prefers-reduced-transparency: reduce)').change(false);
  assert.equal(a.edge.inner.style.getPropertyValue('mask-image'),input.edge.maskImage);
  assert.throws(()=>first.update(config()),/edge/i);
  assert.equal(a.edge.inner.style.getPropertyValue('opacity'),'0.9');
  first.dispose();
  assert.equal(a.edge.outer.style.getPropertyValue('box-shadow'),'old-shadow');
  assert.equal(a.edge.outer.style.getPropertyPriority('box-shadow'),'important');
  assert.equal(a.edge.inner.values.size,0);
  assert.equal(b.edge.outer.style.getPropertyValue('box-shadow'),input.edge.outerShadow);
  second.dispose();
});
test('incomplete, shared or unowned edge layers are rejected before binding', () => {
  const a = withEdge(), input = edgeConfig();
  assert.throws(()=>bindGlassMaterial(a,config()),/edge/i);
  assert.throws(()=>bindGlassMaterial(fixture(),input),/edge/i);
  for (const inner of [a.lens,a.root,fixture().surface]) {
    assert.throws(()=>bindGlassMaterial({...a,edge:{...a.edge,inner}},input),/owned/);
  }
  input.edge.opacity = NaN;
  assert.throws(()=>bindGlassMaterial(a,input),/opacity/);
  assert.equal(a.light.values.size + a.surface.values.size + a.edge.inner.values.size,0);
});
