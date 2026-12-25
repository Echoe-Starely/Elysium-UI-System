import {bindStyles} from '../effects/styles.js';
import {createMotionController, validateMotionConfiguration} from './animate.js';

const owners = new WeakMap();
const geometry = ['left', 'top', 'width', 'height'];

/** The caller supplies positioning CSS and all timing. Supports axis-aligned scaling. */
export function bindSelectionIndicator({root, indicator}, input) {
  if (!root?.ownerDocument || !root.contains(indicator) || root === indicator || typeof root.getBoundingClientRect !== 'function') throw new TypeError('An explicit root and owned indicator are required');
  if (owners.has(indicator)) throw new Error('Selection indicator is already bound');
  const view = root.ownerDocument.defaultView;
  const validate = next => {
    if (!next || !(next.target === null || next.target !== indicator && next.target !== root && root.contains(next.target))) throw new TypeError('An explicit owned selection target or null is required');
    const motion = validateMotionConfiguration(indicator, {keyframes: [{}, {}], timing: next.timing, reducedMotion: next.reducedMotion});
    // Parse timing in the browser before altering the selected target or existing work.
    const probe = new view.KeyframeEffect(indicator, [{}, {}], motion.timing);
    void probe;
    return {target: next.target, timing: motion.timing, reducedMotion: motion.reducedMotion};
  };
  let config = validate(input), disposed = false, frame = null, last = null;
  const originalHidden = indicator.getAttribute('hidden');
  const styles = bindStyles(indicator, {}), controller = createMotionController(root);
  const measure = (target, layout = false) => {
    // A pressed tab may be visually scaled while the click is dispatched.
    // Use its stable layout box when this root is its positioning parent;
    // sampling the transient press transform lets ResizeObserver snap the
    // selection to a different rectangle on the next frame.
    if (layout && target.offsetParent === root && target.offsetWidth && target.offsetHeight) {
      return {left: `${target.offsetLeft}px`, top: `${target.offsetTop}px`, width: `${target.offsetWidth}px`, height: `${target.offsetHeight}px`};
    }
    const box = root.getBoundingClientRect(), rect = target.getBoundingClientRect();
    const scaleX = root.offsetWidth ? box.width / root.offsetWidth : 1, scaleY = root.offsetHeight ? box.height / root.offsetHeight : 1;
    if (!scaleX || !scaleY || !rect.width || !rect.height) return null;
    return {left: `${(rect.left - box.left) / scaleX - root.clientLeft + root.scrollLeft}px`, top: `${(rect.top - box.top) / scaleY - root.clientTop + root.scrollTop}px`, width: `${rect.width / scaleX}px`, height: `${rect.height / scaleY}px`};
  };
  const render = animate => {
    if (!config.target) { controller.cancel('selection'); indicator.setAttribute('hidden', ''); last = null; return; }
    const next = measure(config.target, true);
    if (!next) { controller.cancel('selection'); last = null; indicator.setAttribute('hidden', ''); return; }
    if (last && geometry.every(name => last[name] === next[name])) { if (config.reducedMotion === 'reduce') controller.cancel('selection'); return; }
    const from = animate && last && config.reducedMotion !== 'reduce' ? measure(indicator) : null;
    if (from) {
      // Read the presented rectangle, including an interrupted transform, before
      // writing final layout. Only this empty indicator is scaled, never labels.
      const x = parseFloat(from.left) - parseFloat(next.left), y = parseFloat(from.top) - parseFloat(next.top);
      const scaleX = parseFloat(from.width) / parseFloat(next.width), scaleY = parseFloat(from.height) / parseFloat(next.height);
      controller.play('selection', indicator, {keyframes: [{transform: `translate(${x}px, ${y}px) scale(${scaleX}, ${scaleY})`}, {transform: 'none'}], timing: config.timing, reducedMotion: config.reducedMotion});
    } else controller.cancel('selection');
    styles.update({...next, 'transform-origin': '0% 0%'}); indicator.removeAttribute('hidden'); last = next;
  };
  const schedule = () => {
    if (frame !== null || disposed) return;
    frame = view.requestAnimationFrame(() => { frame = null; render(false); });
  };
  const observer = new view.ResizeObserver(schedule);
  const observe = () => { observer.disconnect(); observer.observe(root); if (config.target) observer.observe(config.target); };
  owners.set(indicator, true); render(false); observe();
  // Capture catches scrolling nested containers, not just the root itself.
  root.addEventListener('scroll', schedule, true); view.addEventListener('resize', schedule);
  return {
    update(next) {
      if (disposed) throw new Error('Selection indicator is disposed');
      const validated = validate(next);
      config = validated; render(true); observe();
    },
    refresh() { if (disposed) throw new Error('Selection indicator is disposed'); render(false); },
    dispose() {
      if (disposed) return; disposed = true;
      observer.disconnect(); root.removeEventListener('scroll', schedule, true); view.removeEventListener('resize', schedule);
      if (frame !== null) view.cancelAnimationFrame(frame);
      controller.dispose(); styles.dispose();
      originalHidden === null ? indicator.removeAttribute('hidden') : indicator.setAttribute('hidden', originalHidden);
      owners.delete(indicator);
    },
  };
}
