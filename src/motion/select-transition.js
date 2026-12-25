import {createMotionController, validateMotionConfiguration} from './animate.js';

const bindings = new WeakSet();

/** Joined select expansion, based on the existing select layout/toggle lifecycle. */
export function bindSelectTransition({root, control, popup, listbox}, input) {
  if (!root?.ownerDocument || ![control, popup, listbox].every(element => element?.ownerDocument === root.ownerDocument && root.contains(element)) || !popup.contains(listbox)) throw new TypeError('Explicit owned select transition elements are required');
  if (bindings.has(popup)) throw new Error('Select transition is already bound');
  const expand = validateMotionConfiguration(popup, {keyframes: [{}, {}], timing: input?.expandTiming, reducedMotion: input?.reducedMotion});
  const collapse = validateMotionConfiguration(popup, {keyframes: [{}, {}], timing: input?.collapseTiming, reducedMotion: input?.reducedMotion});
  const view = root.ownerDocument.defaultView;
  const {animateControlEdge = true} = input;
  if (typeof animateControlEdge !== 'boolean') throw new TypeError('animateControlEdge must be a boolean');
  const tailOpacity = input?.collapseTailOpacity;
  if (tailOpacity !== undefined && (!Number.isFinite(tailOpacity) || tailOpacity < 0 || tailOpacity > 1)) throw new TypeError('Explicit tail opacity must be between zero and one');
  const tailHeight = input?.collapseTailHeight;
  if (tailHeight !== undefined && (!Number.isFinite(tailHeight) || tailHeight <= 0)) throw new TypeError('Explicit collapse tail height must be positive');
  const tailTarget=input?.collapseTailTarget??popup;
  if (input?.collapseTailTarget !== undefined && (tailOpacity === undefined || tailTarget === popup || !popup.contains(tailTarget) || !tailTarget?.style)) throw new TypeError('An explicit owned tail element and opacity are required');
  const baseOpacity = tailOpacity === undefined ? null : Number(view.getComputedStyle(tailTarget).opacity);
  if (baseOpacity !== null && !Number.isFinite(baseOpacity)) throw new TypeError('Select surface opacity must resolve to a finite value');
  new view.KeyframeEffect(popup, [{}, {}], expand.timing);
  new view.KeyframeEffect(popup, [{}, {}], collapse.timing);
  const controller = createMotionController(root);
  let layout = null, state = 'closed', revision = 0, disposed = false;
  const motion = (keyframes, opening, fill) => ({keyframes, timing: {...(opening ? expand.timing : collapse.timing), fill}, reducedMotion: expand.reducedMotion});
  const layoutChanged = event => {
    if (event.target !== root || disposed) return;
    const previous = layout; layout = {...event.detail};
    if (state === 'open' && previous && previous.height !== layout.height) {
      controller.retarget('surface', popup, motion([{height: `${previous.height}px`}, {height: `${layout.height}px`}], true, 'backwards'));
    }
  };
  const toggle = event => {
    if (event.target !== root || disposed) return;
    const opening = event.detail.expanded, current = ++revision, reopening = state === 'closing';
    const height = layout?.height ?? popup.getBoundingClientRect().height;
    const painted = popup.getBoundingClientRect().height;
    state = opening ? 'open' : 'closing';
    const zeroHeight = `${0}px`;
    const heights = [{height: opening ? zeroHeight : `${height}px`}, {height: opening ? `${height}px` : zeroHeight}];
    if (tailHeight !== undefined) {
      if (opening) {
        heights[0].visibility = 'visible';
        heights[1].visibility = 'visible';
      } else {
        // Skip rasterizing a subpixel glass strip after the visible shrink.
        // Step immediately into the hidden keyframe once the cutoff is reached.
        heights[0] = {height: `${painted}px`, visibility: 'visible'};
        heights[1] = {height: zeroHeight, visibility: 'hidden'};
        if (painted > tailHeight) heights.splice(1, 0, {
          height: `${tailHeight}px`, visibility: 'visible', offset: 1 - tailHeight / painted, easing: 'step-start',
        });
        else heights[0] = {height: zeroHeight, visibility: 'hidden'};
      }
    }
    const frames = motion(heights, opening, opening ? 'backwards' : 'both');
    const startsFromPainted = !opening && tailHeight !== undefined;
    const effect = (opening && !reopening) || startsFromPainted ? controller.play('surface', popup, frames) : controller.retarget('surface', popup, frames);
    if (animateControlEdge || tailOpacity !== undefined) animateJoin(opening, reopening, height, painted);
    const completion = effect.finished.then(completed => {
      // Keep the zero-height surface and restored corners filled until all
      // exit work has settled and bindSelect has actually hidden the popover.
      if (revision === current && !opening) state = 'closed';
      return completed;
    });
    if (!opening) event.detail.waitUntil(completion);
  };
  function animateJoin(opening, reopening, height, painted) {
    const style = view.getComputedStyle(control), up = layout?.placement === 'top', edge = up ? 'Top' : 'Bottom';
    const left = up ? style.borderBottomLeftRadius : style.borderTopLeftRadius, right = up ? style.borderBottomRightRadius : style.borderTopRightRadius;
    const radius = Math.max(parseFloat(left), parseFloat(right)), ratio = Math.min(1, radius / Math.max(radius, opening ? height : painted)) || 1;
    if (animateControlEdge) {
      const rounded = {[`border${edge}LeftRadius`]: left, [`border${edge}RightRadius`]: right, [`border${edge}Color`]: up ? style.borderBottomColor : style.borderTopColor};
      const joined = {[`border${edge}LeftRadius`]: `${0}px`, [`border${edge}RightRadius`]: `${0}px`, [`border${edge}Color`]: 'transparent'};
      const seam = motion(opening ? [rounded, {...joined, offset: ratio}, joined] : [joined, {...joined, offset: 1 - ratio}, rounded], opening, opening ? 'backwards' : 'both');
      if (opening && !reopening) controller.play('seam', control, seam); else controller.retarget('seam', control, seam);
    }
    // Fade the extension only as it becomes shorter than the joining radius.
    // Its stroke must disappear as the control's rounded outline returns;
    // otherwise the compressed popup draws a second horizontal border.
    if (tailOpacity !== undefined) {
      const opacity = view.getComputedStyle(tailTarget).opacity;
      const border = tailTarget === popup ? view.getComputedStyle(popup, '::after') : view.getComputedStyle(tailTarget);
      const stroke = Math.max(parseFloat(border.borderTopWidth) || 0, parseFloat(border.borderBottomWidth) || 0);
      const end = Math.max(0, 1 - Math.min(stroke, painted) / Math.max(painted, stroke)) || 0;
      const tail = [{opacity}, {opacity, offset: Math.min(1 - ratio, end)}, {opacity: tailOpacity, offset: end}, {opacity: tailOpacity}];
      const visibility = motion(opening ? [{opacity}, {opacity: baseOpacity}] : tail, opening, opening ? 'backwards' : 'both');
      controller.retarget('extension-visibility', tailTarget, visibility);
    }
  }
  const closed = event => {
    if (event.target !== root || disposed) return;
    state = 'closed'; controller.cancelAll();
  };
  root.addEventListener('eu-select-layout', layoutChanged); root.addEventListener('eu-select-toggle', toggle); root.addEventListener('eu-select-closed', closed); bindings.add(popup);
  return {dispose() {
    if (disposed) return; disposed = true; revision++;
    root.removeEventListener('eu-select-layout', layoutChanged); root.removeEventListener('eu-select-toggle', toggle); root.removeEventListener('eu-select-closed', closed);
    controller.dispose(); bindings.delete(popup);
  }};
}
