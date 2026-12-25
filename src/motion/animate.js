export function validateMotionConfiguration(target, input) {
  if (!target || typeof target.animate !== 'function') throw new TypeError('An explicit animation target is required');
  if (!input || !Array.isArray(input.keyframes) || input.keyframes.length < 2 || input.keyframes.some(frame => !frame || typeof frame !== 'object')) throw new TypeError('Explicit start and end keyframes are required');
  const { timing, reducedMotion } = input;
  for (const name of ['duration','delay','easing','iterations','direction','fill']) if (!timing || !(name in timing)) throw new TypeError(`Explicit animation timing is required: ${name}`);
  if (!Number.isFinite(timing.duration) || timing.duration < 0 || !Number.isFinite(timing.delay) || !Number.isFinite(timing.iterations) || timing.iterations <= 0) throw new TypeError('Animation duration, delay and iterations must be finite');
  if (!['normal','reverse','alternate','alternate-reverse'].includes(timing.direction) || !['none','forwards','backwards','both','auto'].includes(timing.fill) || typeof timing.easing !== 'string' || !timing.easing.trim()) throw new TypeError('Valid explicit animation direction, fill and easing are required');
  if (!['system','reduce','allow'].includes(reducedMotion)) throw new TypeError('An explicit reduced-motion policy is required');
  return { keyframes: input.keyframes.map(frame => ({ ...frame })), timing: { ...timing }, reducedMotion };
}

/** No visual defaults. Completion survives system reduced-motion changes. */
export function animateElement(target, input) {
  const { keyframes, timing, reducedMotion } = validateMotionConfiguration(target, input);
  const view = target.ownerDocument?.defaultView;
  const media = reducedMotion==='system' ? view?.matchMedia?.('(prefers-reduced-motion: reduce)') : null;
  let reduced = reducedMotion==='reduce'||media?.matches;
  let disposed=false, cancelled=false, settled=false, complete;
  const finished=new Promise(resolve=>{complete=resolve;});
  const settle=value=>{
    if(settled)return;
    settled=true;
    media?.removeEventListener('change',changed);
    complete(value);
  };
  const play=()=>target.animate(keyframes,reduced?{...timing,duration:0,delay:0,iterations:1}:timing);
  let animation=play();
  const observe=current=>{
    // WAAPI supplies finished; minimal host test doubles may omit it.
    current.finished?.then(
      ()=>{if(animation===current)settle(true);},
      ()=>{if(animation===current)settle(false);},
    );
  };
  const changed=()=>{
    if(disposed||cancelled||settled||!media.matches||reduced)return;
    reduced=true;
    const previous=animation;
    animation=play();
    observe(animation);
    previous.cancel();
  };
  observe(animation);
  media?.addEventListener('change',changed);
  return {
    get animation(){return animation;},
    finished,
    cancel(){cancelled=true;settle(false);animation.cancel();},
    dispose(){if(disposed)return;disposed=true;cancelled=true;settle(false);animation.cancel();}
  };
}

/** Own keyed, interruptible work inside one explicit caller container. */
export function createMotionController(scope) {
  if(!scope?.ownerDocument||typeof scope.contains!=='function')throw new TypeError('An explicit motion scope is required');
  const effects=new Map();
  let disposed=false;
  function start(key,target,input,fromCurrent){
    if(disposed)throw new Error('Motion controller is disposed');
    if(typeof key!=='string'||!key||!scope.contains(target))throw new TypeError('An explicit key and owned animation target are required');
    const config=validateMotionConfiguration(target,input);
    if(fromCurrent){
      const computed=target.ownerDocument.defaultView.getComputedStyle(target);
      for(const property of Object.keys(config.keyframes[0])){
        if(['offset','easing','composite'].includes(property))continue;
        config.keyframes[0][property]=property.startsWith('--')?computed.getPropertyValue(property):computed[property];
      }
    }
    // Invalid browser timing must not cancel existing work.
    const next=animateElement(target,config);
    const previous=effects.get(key);
    effects.set(key,next);
    previous?.dispose();
    next.finished.then(completed=>{
      if(effects.get(key)!==next)return;
      // A caller explicitly requesting a filled end state owns its lifetime.
      if(completed&&['both','forwards'].includes(config.timing.fill))return;
      effects.delete(key);
      next.dispose();
    });
    return next;
  }
  return {
    play(key,target,input){return start(key,target,input,false);},
    retarget(key,target,input){return start(key,target,input,true);},
    cancel(key){const effect=effects.get(key);effects.delete(key);effect?.dispose();},
    cancelAll(){for(const effect of effects.values())effect.dispose();effects.clear();},
    dispose(){if(disposed)return;disposed=true;this.cancelAll();},
  };
}
