const owners = new WeakMap();

/** Scoped event policy only. The caller supplies editable targets and appearance. */
export function bindInteractionPolicy(scope, configuration) {
  if (!scope?.addEventListener || !scope.contains) throw new TypeError('An explicit interaction scope is required');
  if (!configuration || typeof configuration.contextMenu !== 'boolean' || !['native', 'editable-only'].includes(configuration.selection) || typeof configuration.editableSelector !== 'string' || !configuration.editableSelector.trim()) throw new TypeError('Explicit interaction policy parameters are required');
  scope.querySelector(configuration.editableSelector); // Validate before installing listeners.
  if (owners.has(scope)) throw new Error('Interaction scope already bound');
  const input = { ...configuration };
  const context = event => { if (!input.contextMenu) event.preventDefault(); };
  const selection = event => {
    if (input.selection === 'native') return;
    const element = event.target?.nodeType === 3 ? event.target.parentElement : event.target;
    const editable = element?.closest?.(input.editableSelector);
    if (!editable || !scope.contains(editable)) event.preventDefault();
  };
  scope.addEventListener('contextmenu', context);
  scope.addEventListener('selectstart', selection);
  const binding = { dispose() {
    if (owners.get(scope) !== binding) return;
    scope.removeEventListener('contextmenu', context);
    scope.removeEventListener('selectstart', selection);
    owners.delete(scope);
  } };
  owners.set(scope, binding);
  return binding;
}
