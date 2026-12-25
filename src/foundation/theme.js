import { bindStyles } from '../effects/styles.js';
const controllers = new WeakMap();
const modes = new Set(['light', 'dark', 'system']);
function validateMode(mode) { if (!modes.has(mode)) throw new TypeError('Explicit mode must be light, dark, or system'); }
function copyVariables(values, label) {
  if (!values || typeof values !== 'object' || Array.isArray(values)) throw new TypeError(`${label} variables are required; no defaults are provided`);
  const copy = Object.create(null);
  for (const [name, value] of Object.entries(values)) {
    if (!/^--[a-zA-Z][\w-]*$/.test(name) || typeof value !== 'string' || !value.trim()) throw new TypeError(`Invalid ${label} variable: ${name}`);
    copy[name] = value;
  }
  return copy;
}
function copyConfiguration(configuration) {
  if (!configuration || !Array.isArray(configuration.required) || configuration.required.some(name=>typeof name!=='string'||!name.startsWith('--'))) throw new TypeError('Declare required variable names explicitly');
  const data = { variables: copyVariables(configuration.variables, 'Common'), light: copyVariables(configuration.light, 'Light'), dark: copyVariables(configuration.dark, 'Dark'), required: [...configuration.required] };
  for (const mode of ['light','dark']) for (const name of data.required) if (!(name in data.variables) && !(name in data[mode])) throw new TypeError(`Missing caller parameter in ${mode}: ${name}`);
  if (JSON.stringify(Object.keys(data.light).sort()) !== JSON.stringify(Object.keys(data.dark).sort())) throw new TypeError('Light and dark must supply the same variable names');
  return data;
}

/** Caller-owned configuration, copied on entry and applied only to the explicit scope. */
export function bindTheme(scope, configuration) {
  if (!scope?.style || typeof scope.setAttribute !== 'function') throw new TypeError('An explicit theme scope is required');
  if (controllers.has(scope)) throw new Error('This scope already has a theme binding');
  validateMode(configuration?.mode); let data = copyConfiguration(configuration); let mode = configuration.mode;
  const media = scope.ownerDocument?.defaultView?.matchMedia?.('(prefers-color-scheme: dark)');
  if (!media?.addEventListener) throw new TypeError('The supplied scope requires a browser window');
  const attributes = ['data-eu-theme','data-eu-resolved-theme'].map(name=>[name,scope.getAttribute(name)]);
  const resolved = () => mode === 'system' ? media.matches ? 'dark' : 'light' : mode;
  const properties = () => ({...data.variables,...data[resolved()],'color-scheme':resolved()});
  const styles = bindStyles(scope, properties()); let disposed = false;
  function sync() { styles.update(properties()); scope.setAttribute('data-eu-theme',mode); scope.setAttribute('data-eu-resolved-theme',resolved()); }
  const changed = () => { if(mode==='system')sync(); };
  const handle = {
    get mode() { return mode; }, get resolvedTheme() { return resolved(); },
    setMode(value) { if(disposed)throw new Error('Theme binding is disposed'); validateMode(value); mode=value;sync(); },
    update(configuration) { if(disposed)throw new Error('Theme binding is disposed'); const next=copyConfiguration(configuration); data=next;sync(); },
    dispose() { if(disposed)return;media.removeEventListener('change',changed);styles.dispose();for(const [name,value] of attributes){if(value===null)scope.removeAttribute(name);else scope.setAttribute(name,value);}controllers.delete(scope);disposed=true; }
  };
  media.addEventListener('change',changed);controllers.set(scope,handle);sync();return handle;
}
export function setTheme(mode, scope) { if(!scope)throw new TypeError('An explicit theme scope is required');const controller=controllers.get(scope);if(!controller)throw new Error('Bind caller configuration before selecting a theme');controller.setMode(mode); }
export function setDensity(density, scope) { if(!scope || typeof scope.setAttribute!=='function')throw new TypeError('An explicit density scope is required');if(typeof density!=='string'||!density.trim())throw new TypeError('An explicit density name is required');scope.setAttribute('data-eu-density',density); }
