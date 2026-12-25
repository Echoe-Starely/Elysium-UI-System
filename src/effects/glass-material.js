import {bindStyles} from './styles.js';
import {createMotionController} from '../motion/animate.js';
const bindings=new WeakMap();

function configuration(input, hasEdge){
  if(!input||!input.surface||!input.lens||!input.fallback||!input.lighting||!input.press)throw new TypeError('Explicit glass material parameters are required');
  let edge;
  if (hasEdge || input.edge !== undefined) {
    const value = input.edge;
    if (!hasEdge || !value || ![value.innerShadow, value.outerShadow, value.maskImage].every(s => typeof s === 'string' && s.trim())
      || !Number.isFinite(value.opacity) || value.opacity < 0 || value.opacity > 1) {
      throw new TypeError('Glass edge layers require explicit shadows, mask and normalized opacity');
    }
    edge = {innerShadow:value.innerShadow, outerShadow:value.outerShadow, maskImage:value.maskImage, opacity:value.opacity};
  }
  for(const map of [input.surface,input.lens,input.fallback.surface,input.fallback.lens]){
    if(!map||!Object.keys(map).length)throw new TypeError('Explicit material and fallback styles are required');
    for(const [key,value] of Object.entries(map))if(!/^(--[a-zA-Z][\w-]*|-?[a-z][a-z-]*)$/.test(key)||typeof value!=='string'||!value.trim())throw new TypeError('Invalid glass style parameter');
  }
  const {idleX,idleY}=input.lighting;
  if(![idleX,idleY].every(v=>Number.isFinite(v)&&v>=0&&v<=1))throw new TypeError('Explicit normalized light position is required');
  const {scale,timing,reducedMotion}=input.press;
  if(!Number.isFinite(scale)||scale<=0||!['system','reduce','allow'].includes(reducedMotion))throw new TypeError('Explicit press feedback is required');
  for(const key of ['duration','delay','easing','iterations','direction','fill'])if(!timing||!(key in timing))throw new TypeError('Explicit glass feedback timing is required');
  if(!Number.isFinite(timing.duration)||timing.duration<0||!Number.isFinite(timing.delay)||!Number.isFinite(timing.iterations)||timing.iterations<=0)throw new TypeError('Invalid glass feedback timing');
  return {surface:{...input.surface},lens:{...input.lens},fallback:{surface:{...input.fallback.surface},lens:{...input.fallback.lens}},lighting:{idleX,idleY},press:{scale,timing:{...timing},reducedMotion},edge};
}

/** Translucent layers and local interaction; all optical and motion values belong to the caller. */
export function bindGlassMaterial(elements,input){
  const {root,surface,lens,light,edge}=elements??{};
  const hasEdge = edge !== undefined;
  const layers = hasEdge ? [surface,lens,light,edge?.inner,edge?.outer] : [surface,lens,light];
  if(!root?.ownerDocument||!layers.every(e=>e!==root&&e?.style&&root.contains(e))||new Set(layers).size!==layers.length)throw new TypeError('Explicit owned glass layers are required');
  if(bindings.has(root))throw new Error('Glass material already bound');
  let config=configuration(input,hasEdge),disposed=false,frame=null,pointer=null,pressed=false;
  const view=root.ownerDocument.defaultView;
  const contrast=view.matchMedia('(forced-colors: active)'),transparency=view.matchMedia('(prefers-reduced-transparency: reduce)'),motion=view.matchMedia('(prefers-reduced-motion: reduce)');
  const supports=!!view.CSS?.supports?.('backdrop-filter',config.surface['backdrop-filter']);
  const originalMode=root.getAttribute('data-eu-material');
  const lightBinding=bindStyles(light,{'background-position':`${config.lighting.idleX*100}% ${config.lighting.idleY*100}%`});
  let surfaceBinding,lensBinding,innerEdge,outerEdge;
  const effects=createMotionController(root);
  const reduced=()=>config.press.reducedMotion==='reduce'||(config.press.reducedMotion==='system'&&motion.matches);
  const opaque=()=>!supports||contrast.matches||transparency.matches;
  function apply(){
    const chosen=opaque()?config.fallback:config;
    const supported=map=>Object.fromEntries(Object.entries(map).filter(([key])=>supports||!['backdrop-filter','-webkit-backdrop-filter'].includes(key)));
    const styles={surface:supported(chosen.surface),lens:supported(chosen.lens)};
    if(surfaceBinding)surfaceBinding.update(styles.surface);else surfaceBinding=bindStyles(surface,styles.surface);
    if(lensBinding)lensBinding.update(styles.lens);else lensBinding=bindStyles(lens,styles.lens);
    if (hasEdge) {
      const inner = opaque() ? {'box-shadow':'none','opacity':'0'} : {
        'box-shadow':config.edge.innerShadow,'mask-image':config.edge.maskImage,'opacity':String(config.edge.opacity)
      };
      const outer = {'box-shadow':opaque() ? 'none' : config.edge.outerShadow};
      if (innerEdge) innerEdge.update(inner); else innerEdge=bindStyles(edge.inner,inner);
      if (outerEdge) outerEdge.update(outer); else outerEdge=bindStyles(edge.outer,outer);
    }
    root.setAttribute('data-eu-material',opaque()?'opaque':'glass');
    if(opaque()||reduced()){effects.cancelAll();pressed=false;resetLight();}
  }
  function resetLight(){if(frame!==null){view.cancelAnimationFrame(frame);frame=null;}pointer=null;lightBinding.update({'background-position':`${config.lighting.idleX*100}% ${config.lighting.idleY*100}%`});}
  function move(event){
    if(opaque()||reduced()||event.pointerType==='touch'||root.hasAttribute('disabled'))return;
    pointer={x:event.clientX,y:event.clientY};
    if(frame!==null)return;
    frame=view.requestAnimationFrame(()=>{frame=null;if(disposed||!pointer)return;const rect=root.getBoundingClientRect();if(!rect.width||!rect.height)return;const x=Math.max(0,Math.min(1,(pointer.x-rect.x)/rect.width)),y=Math.max(0,Math.min(1,(pointer.y-rect.y)/rect.height));lightBinding.update({'background-position':`${x*100}% ${y*100}%`});});
  }
  function feedback(active){
    if(disposed||active===pressed)return;
    pressed=active;if(opaque()||reduced())return;
    const end=active?config.press.scale:1;
    const handle=effects.retarget('press',lens,{keyframes:[{transform:'none'},{transform:`scale(${end})`}],timing:config.press.timing,reducedMotion:config.press.reducedMotion});
    if(!active)handle.finished.then(()=>{if(!disposed&&!pressed)effects.cancel('press');});
  }
  const down=event=>{if(event.button!==0||root.hasAttribute('disabled'))return;feedback(true);};
  const up=()=>feedback(false);
  const leave=()=>{up();resetLight();};
  const preference=()=>apply();
  try{apply();}catch(error){effects.dispose();surfaceBinding?.dispose();lensBinding?.dispose();innerEdge?.dispose();outerEdge?.dispose();lightBinding.dispose();throw error;}
  root.addEventListener('pointermove',move);root.addEventListener('pointerdown',down);root.addEventListener('pointerleave',leave);root.addEventListener('pointercancel',leave);view.addEventListener('pointerup',up);
  for(const media of [contrast,transparency,motion])media.addEventListener('change',preference);
  const binding={
    get mode(){return opaque()?'opaque':'glass';},
    update(input){if(disposed)throw new Error('Glass material is disposed');const next=configuration(input,hasEdge),previous=config;config=next;try{apply();}catch(error){config=previous;apply();throw error;}},
    dispose(){if(disposed)return;disposed=true;resetLight();effects.dispose();surfaceBinding.dispose();lensBinding.dispose();lightBinding.dispose();innerEdge?.dispose();outerEdge?.dispose();root.removeEventListener('pointermove',move);root.removeEventListener('pointerdown',down);root.removeEventListener('pointerleave',leave);root.removeEventListener('pointercancel',leave);view.removeEventListener('pointerup',up);for(const media of [contrast,transparency,motion])media.removeEventListener('change',preference);if(originalMode===null)root.removeAttribute('data-eu-material');else root.setAttribute('data-eu-material',originalMode);bindings.delete(root);}
  };bindings.set(root,binding);return binding;
}
