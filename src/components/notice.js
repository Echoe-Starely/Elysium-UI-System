import {createMotionController, validateMotionConfiguration} from '../motion/animate.js';

const owners = new WeakSet();

/** Non-modal top-layer feedback. Appearance and motion belong to the caller. */
export function bindNotice({root, content, dismiss}, input) {
  if (!root?.ownerDocument || !root.contains(content) || !root.contains(dismiss)
    || typeof root.showPopover !== 'function' || typeof root.hidePopover !== 'function') {
    throw new TypeError('An owned notice, content, dismiss control and Popover support are required');
  }
  if (owners.has(root)) throw new Error('Notice is already bound');
  const validate = value => {
    if (!value || !Number.isFinite(value.duration) || value.duration <= 0) {
      throw new TypeError('An explicit positive notice duration is required');
    }
    return {
      duration: value.duration,
      enter: validateMotionConfiguration(content, value.enter),
      exit: validateMotionConfiguration(content, value.exit),
    };
  };
  let config = validate(input);
  const originalPopover = root.getAttribute('popover');
  const originalHidden = root.hidden;
  const view = root.ownerDocument.defaultView;
  const motion = createMotionController(root);
  let disposed = false, visible = false, closing = false, revision = 0;
  let timer, deadline = 0, remaining = config.duration;
  let hovering = false, focused = false;

  function clearTimer() {
    if (timer !== undefined) view.clearTimeout(timer);
    timer = undefined;
  }
  function schedule() {
    clearTimer();
    if (!visible || closing || hovering || focused) return;
    deadline = view.performance.now() + remaining;
    timer = view.setTimeout(hide, remaining);
  }
  function pause() {
    if (timer !== undefined) remaining = Math.max(0, deadline - view.performance.now());
    clearTimer();
  }
  function hide() {
    if (disposed || !visible || closing) return;
    clearTimer();
    closing = true;
    const current = ++revision;
    const effect = motion.retarget('visibility', content, config.exit);
    effect.finished.then(completed => {
      if (!completed || disposed || current !== revision) return;
      root.hidePopover();
      root.hidden = true;
      visible = false;
      closing = false;
      motion.cancel('visibility');
    });
  }
  function show() {
    if (disposed) throw new Error('Notice is disposed');
    ++revision;
    const wasVisible = visible;
    visible = true;
    closing = false;
    remaining = config.duration;
    root.hidden = false;
    root.showPopover();
    if (wasVisible) motion.retarget('visibility', content, config.enter);
    else motion.play('visibility', content, config.enter);
    schedule();
  }
  const enter = () => { hovering = true; pause(); };
  const leave = () => { hovering = false; schedule(); };
  const focus = () => { focused = true; pause(); };
  const blur = event => {
    focused = root.contains(event.relatedTarget);
    if (!focused) schedule();
  };
  root.setAttribute('popover', 'manual');
  root.hidden = true;
  owners.add(root);
  root.addEventListener('pointerenter', enter);
  root.addEventListener('pointerleave', leave);
  root.addEventListener('focusin', focus);
  root.addEventListener('focusout', blur);
  dismiss.addEventListener('click', hide);
  return {
    show,
    dismiss: hide,
    update(value) { config = validate(value); },
    dispose() {
      if (disposed) return;
      disposed = true;
      ++revision;
      clearTimer();
      motion.dispose();
      if (visible) root.hidePopover();
      root.hidden = originalHidden;
      if (originalPopover === null) root.removeAttribute('popover');
      else root.setAttribute('popover', originalPopover);
      root.removeEventListener('pointerenter', enter);
      root.removeEventListener('pointerleave', leave);
      root.removeEventListener('focusin', focus);
      root.removeEventListener('focusout', blur);
      dismiss.removeEventListener('click', hide);
      owners.delete(root);
    },
  };
}
