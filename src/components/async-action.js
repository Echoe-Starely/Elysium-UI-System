const owners = new WeakMap();
function configuration(input) {
  if (!input || typeof input.action !== 'function' || typeof input.disabled !== 'boolean') throw new TypeError('An explicit action and disabled state are required');
  return {action: input.action, disabled: input.disabled};
}

/** Local pending state and cancellation. Server-side rollback remains a product concern. */
export function bindAsyncAction(button, input) {
  if (button?.tagName !== 'BUTTON' || !button.ownerDocument) throw new TypeError('An explicit native button is required');
  if (owners.has(button)) throw new Error('Action button is already bound');
  let config = configuration(input), disposed = false, state = 'idle', pending = null, cancelling = false;
  const original = new Map(['disabled', 'aria-busy', 'data-eu-action'].map(name => [name, button.getAttribute(name)]));
  const render = () => { button.disabled = config.disabled || state === 'pending'; button.setAttribute('aria-busy', String(state === 'pending')); button.setAttribute('data-eu-action', state); };
  const publish = detail => { state = detail.state; render(); button.dispatchEvent(new button.ownerDocument.defaultView.CustomEvent('eu-action-state', {bubbles: true, detail})); };
  const cancel = (notify = true) => {
    if (!pending) return;
    const work = pending; pending = null;
    cancelling = true; work.controller.abort(); cancelling = false;
    work.resolve({status: 'cancelled'});
    if (notify && !disposed) publish({state: 'cancelled'});
  };
  const run = () => {
    if (disposed) throw new Error('Action button is disposed');
    if (pending || cancelling || config.disabled) return Promise.resolve({status: 'ignored'});
    const controller = new button.ownerDocument.defaultView.AbortController();
    let resolve;
    const result = new Promise(complete => { resolve = complete; });
    const work = {controller, resolve}, action = config.action;
    pending = work; publish({state: 'pending'});
    Promise.resolve().then(() => {
      if (pending !== work) return;
      return action(controller.signal);
    }).then(value => {
      if (pending !== work) return;
      pending = null; resolve({status: 'success', value}); publish({state: 'success', value});
    }, error => {
      if (pending !== work) return;
      pending = null; resolve({status: 'error', error}); publish({state: 'error', error});
    });
    return result;
  };
  const click = event => { event.preventDefault(); run(); };
  owners.set(button, true); render(); button.addEventListener('click', click);
  return {
    get state() { return state; }, run, cancel() { cancel(); },
    update(next) {
      if (disposed) throw new Error('Action button is disposed');
      const validated = configuration(next);
      config = validated; cancel(); if (!disposed) render();
    },
    dispose() {
      if (disposed) return;
      disposed = true; cancel(false); button.removeEventListener('click', click);
      for (const [name, value] of original) value === null ? button.removeAttribute(name) : button.setAttribute(name, value);
      owners.delete(button);
    },
  };
}
