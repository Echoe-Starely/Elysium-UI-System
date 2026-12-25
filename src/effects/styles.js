const bindings = new WeakMap();

function copyProperties(properties) {
  if (!properties || typeof properties !== 'object' || Array.isArray(properties)) throw new TypeError('Explicit style properties are required');
  const copy = Object.create(null);
  for (const [name, value] of Object.entries(properties)) {
    if (!/^(--[a-zA-Z][\w-]*|-?[a-z][a-z-]*)$/.test(name) || typeof value !== 'string' || !value.trim()) throw new TypeError(`Invalid explicit style property: ${name}`);
    copy[name] = value;
  }
  return copy;
}

/** Applies only caller-supplied values to one explicit element. No stylesheet or preset is created. */
export function bindStyles(scope, properties) {
  if (!scope?.style || typeof scope.style.setProperty !== 'function') throw new TypeError('An explicit style scope is required');
  if (bindings.has(scope)) throw new Error('This element already has a style binding; update or dispose it first');
  let values = copyProperties(properties);
  const originals = new Map(); let disposed = false;
  const validate = next => {
    const css = scope.ownerDocument?.defaultView?.CSS;
    for (const [name, value] of Object.entries(next)) if (!name.startsWith('--') && css?.supports && !css.supports(name, value)) throw new TypeError(`Unsupported style value: ${name}`);
  };
  validate(values);
  function remember(name) { if (!originals.has(name)) originals.set(name, { value: scope.style.getPropertyValue(name), priority: scope.style.getPropertyPriority(name) }); }
  function restore(name) { const original = originals.get(name); if (original.value) scope.style.setProperty(name, original.value, original.priority); else scope.style.removeProperty(name); }
  function apply(next) {
    for (const name of Object.keys(next)) remember(name);
    for (const name of Object.keys(values)) if (!(name in next)) restore(name);
    for (const [name, value] of Object.entries(next)) scope.style.setProperty(name, value);
    values = next;
  }
  const handle = {
    update(properties) { if (disposed) throw new Error('Style binding is disposed'); const next = copyProperties(properties); validate(next); apply(next); },
    dispose() { if (disposed) return; for (const name of Object.keys(values)) restore(name); disposed = true; bindings.delete(scope); }
  };
  apply(values); bindings.set(scope, handle); return handle;
}
