const owners = new WeakMap();
const bindings = new WeakSet();

function configuration(root, tablist, input) {
  if (!input || !Array.isArray(input.items) || !input.items.length || typeof input.label !== 'string' || !input.label.trim()) throw new TypeError('Explicit tab items and label are required');
  if (!['horizontal', 'vertical'].includes(input.orientation) || !['automatic', 'manual'].includes(input.activation) || !['ltr', 'rtl'].includes(input.direction)) throw new TypeError('Explicit tab orientation, activation and direction are required');
  const values = new Set(), elements = new Set(), ids = new Set();
  const items = input.items.map(({value, tab, panel, disabled}) => {
    if (typeof value !== 'string' || !value || values.has(value) || tab?.tagName !== 'BUTTON' || !root.contains(panel) || panel === root || panel.contains(tablist) || !tablist.contains(tab) || tablist.contains(panel) || typeof disabled !== 'boolean') throw new TypeError('Unique values, owned button/panel pairs and explicit disabled states are required');
    for (const element of [tab, panel]) {
      if (!element.id || elements.has(element) || ids.has(element.id) || element.ownerDocument !== root.ownerDocument || (element.ownerDocument.getElementById(element.id) && element.ownerDocument.getElementById(element.id) !== element)) throw new TypeError('Tab and panel IDs must be explicit and unique');
      if (owners.has(element) && owners.get(element) !== root) throw new Error('Tab or panel is already bound');
      elements.add(element); ids.add(element.id);
    }
    values.add(value);
    return {value, tab, panel, disabled};
  });
  if (items.some(item => items.some(other => item !== other && item.panel.contains(other.panel)))) throw new TypeError('Tab panels must not contain one another');
  if (!items.some(item => item.value === input.value && !item.disabled)) throw new TypeError('The selected tab must exist and be enabled');
  return {items, value: input.value, label: input.label, orientation: input.orientation, activation: input.activation, direction: input.direction};
}

/** Mounted panels retain their DOM and drafts. The caller owns routing and appearance. */
export function bindTabs({root, tablist}, input) {
  if (!root?.ownerDocument || !root.contains(tablist) || root === tablist) throw new TypeError('An explicit root and owned tablist are required');
  if (bindings.has(root) || owners.has(tablist)) throw new Error('Tabs are already bound');
  let config = configuration(root, tablist, input), disposed = false;
  let keyboardActivation = null;
  const snapshots = new Map();
  const remember = (element, names) => {
    if (snapshots.has(element)) return;
    snapshots.set(element, new Map(names.map(name => [name, element.getAttribute(name)])));
    owners.set(element, root);
  };
  const restore = element => {
    for (const [name, value] of snapshots.get(element)) value === null ? element.removeAttribute(name) : element.setAttribute(name, value);
    snapshots.delete(element); owners.delete(element);
  };
  const render = () => {
    const active = root.ownerDocument.activeElement;
    const hidingFocus = config.items.some(item => item.value !== config.value && item.panel.contains(active));
    tablist.setAttribute('role', 'tablist'); tablist.setAttribute('aria-label', config.label); tablist.setAttribute('aria-orientation', config.orientation); tablist.setAttribute('dir', config.direction);
    for (const item of config.items) {
      remember(item.tab, ['role', 'aria-selected', 'aria-controls', 'aria-disabled', 'tabindex', 'disabled', 'type']);
      remember(item.panel, ['role', 'aria-labelledby', 'hidden', 'inert']);
      const selected = item.value === config.value;
      item.tab.setAttribute('type', 'button'); item.tab.setAttribute('role', 'tab'); item.tab.setAttribute('aria-selected', String(selected)); item.tab.setAttribute('aria-controls', item.panel.id); item.tab.setAttribute('aria-disabled', String(item.disabled)); item.tab.disabled = item.disabled; item.tab.tabIndex = selected ? 0 : -1;
      item.panel.setAttribute('role', 'tabpanel'); item.panel.setAttribute('aria-labelledby', item.tab.id); item.panel.toggleAttribute('hidden', !selected); item.panel.toggleAttribute('inert', !selected);
    }
    if (hidingFocus) config.items.find(item => item.value === config.value).tab.focus();
  };
  const select = (value, source = 'programmatic') => {
    if (disposed) throw new Error('Tabs are disposed');
    const item = config.items.find(item => item.value === value && !item.disabled);
    if (!item) throw new TypeError('The selected tab must exist and be enabled');
    if (config.value === value) { render(); return; }
    const previousValue = config.value;
    config = {...config, value}; render();
    root.dispatchEvent(new root.ownerDocument.defaultView.CustomEvent('eu-tab-change', {bubbles: true, detail: {value, previousValue, source}}));
  };
  const clicked = event => {
    const item = config.items.find(item => item.tab.contains(event.target));
    const source = item?.tab === keyboardActivation ? 'keyboard' : event.pointerType || event.detail > 0 ? 'pointer' : 'programmatic';
    keyboardActivation = null;
    if (item && !item.disabled) select(item.value, source);
  };
  const resetActivation = () => { keyboardActivation = null; };
  const keydown = event => {
    if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
    const current = config.items.find(item => item.tab === event.target && !item.disabled);
    if (!current) return;
    keyboardActivation = ['Enter', ' '].includes(event.key) ? current.tab : null;
    const enabled = config.items.filter(item => !item.disabled);
    let index = enabled.indexOf(current);
    const forward = config.orientation === 'vertical' ? 'ArrowDown' : config.direction === 'rtl' ? 'ArrowLeft' : 'ArrowRight';
    const backward = config.orientation === 'vertical' ? 'ArrowUp' : config.direction === 'rtl' ? 'ArrowRight' : 'ArrowLeft';
    if (event.key === forward) index = (index + 1) % enabled.length;
    else if (event.key === backward) index = (index - 1 + enabled.length) % enabled.length;
    else if (event.key === 'Home') index = 0;
    else if (event.key === 'End') index = enabled.length - 1;
    else return;
    event.preventDefault();
    // Only one tab is in the sequential focus order, including manual activation.
    for (const item of config.items) item.tab.tabIndex = item === enabled[index] ? 0 : -1;
    enabled[index].tab.focus();
    if (config.activation === 'automatic') select(enabled[index].value, 'keyboard');
  };
  bindings.add(root); remember(tablist, ['role', 'aria-label', 'aria-orientation', 'dir']);
  render(); tablist.addEventListener('click', clicked); tablist.addEventListener('keydown', keydown);
  tablist.addEventListener('pointerdown', resetActivation); tablist.addEventListener('focusout', resetActivation);
  return {
    get value() { return config.value; },
    select(value) { select(value); },
    update(next) {
      if (disposed) throw new Error('Tabs are disposed');
      const validated = configuration(root, tablist, next);
      const retained = new Set(validated.items.flatMap(item => [item.tab, item.panel]));
      const active = root.ownerDocument.activeElement;
      const removedFocus = config.items.some(item => !retained.has(item.panel) && item.panel.contains(active) || !retained.has(item.tab) && item.tab.contains(active));
      for (const item of config.items) for (const element of [item.tab, item.panel]) if (!retained.has(element)) restore(element);
      config = validated; render();
      if (removedFocus) config.items.find(item => item.value === config.value).tab.focus();
    },
    dispose() {
      if (disposed) return; disposed = true;
      tablist.removeEventListener('click', clicked); tablist.removeEventListener('keydown', keydown);
      tablist.removeEventListener('pointerdown', resetActivation); tablist.removeEventListener('focusout', resetActivation);
      for (const element of [...snapshots.keys()]) restore(element);
      bindings.delete(root);
    },
  };
}
