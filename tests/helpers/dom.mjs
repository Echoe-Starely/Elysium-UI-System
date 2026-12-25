// Small behavior fixture; rendering and native keyboard activation are verified in Edge.
export function fixture() {
  const view = new EventTarget(), nodes = [], medias = new Map(), frames = new Map();
  let sequence = 0;
  Object.assign(view, {CustomEvent, AbortController, CSS: {supports: () => true}});
  view.requestAnimationFrame = fn => { frames.set(++sequence, fn); return sequence; };
  view.cancelAnimationFrame = id => frames.delete(id);
  view.matchMedia = query => {
    if (!medias.has(query)) {
      const media = new EventTarget(); media.matches = false;
      media.change = value => { media.matches = value; media.dispatchEvent(new Event('change')); };
      medias.set(query, media);
    }
    return medias.get(query);
  };
  view.getComputedStyle = element => new Proxy({}, {get: (_, name) => element.style.getPropertyValue(name)});
  view.KeyframeEffect = class {constructor(target, frames, timing) { if (timing.easing === 'invalid') throw new TypeError('Invalid easing'); }};
  const observers = [];
  view.ResizeObserver = class {
    constructor(callback) { this.callback = callback; this.targets = new Set(); observers.push(this); }
    observe(target) { this.targets.add(target); }
    disconnect() { this.targets.clear(); }
  };
  const document = {defaultView: view, activeElement: null, getElementById: id => nodes.find(node => node.id === id)};
  class Element extends EventTarget {
    constructor(tag = 'div', parent = null, id = '') {
      super(); this.tagName = tag.toUpperCase(); this.localName = tag; this.ownerDocument = document; this.parent = parent;
      this.attrs = new Map(); this.values = new Map(); this.animations = []; if (id) this.setAttribute('id', id);
      this.rect = {left: 0, top: 0, width: 400, height: 80};
      this.offsetWidth = 400; this.offsetHeight = 80; this.clientLeft = 0; this.clientTop = 0; this.scrollLeft = 0; this.scrollTop = 0;
      this.style = {setProperty: (key, value, priority = '') => this.values.set(key, {value, priority}), getPropertyValue: key => this.values.get(key)?.value ?? '', getPropertyPriority: key => this.values.get(key)?.priority ?? '', removeProperty: key => this.values.delete(key)};
      nodes.push(this);
    }
    get id() { return this.getAttribute('id') ?? ''; }
    contains(element) { for (let node = element; node; node = node.parent) if (node === this) return true; return false; }
    getAttribute(key) { return this.attrs.get(key) ?? null; }
    setAttribute(key, value) { this.attrs.set(key, String(value)); }
    removeAttribute(key) { this.attrs.delete(key); }
    toggleAttribute(key, on) { on ? this.setAttribute(key, '') : this.removeAttribute(key); }
    get disabled() { return this.attrs.has('disabled'); }
    set disabled(value) { this.toggleAttribute('disabled', value); }
    get tabIndex() { return Number(this.getAttribute('tabindex')); }
    set tabIndex(value) { this.setAttribute('tabindex', value); }
    focus() { document.activeElement = this; }
    getBoundingClientRect() { return this.rect; }
    animate(keyframes, timing) {
      let resolve, reject;
      const finished = new Promise((yes, no) => { resolve = yes; reject = no; });
      const animation = {finished, cancel() { reject(new Error('cancelled')); }, finish: resolve};
      this.animations.push({keyframes, timing, animation}); return animation;
    }
  }
  return {view, document, nodes, medias, frames, observers, element: (tag, parent, id) => new Element(tag, parent, id), flush() { for (const [id, fn] of frames) { frames.delete(id); fn(); } }};
}
export function fire(element, type, properties = {}) {
  const event = new Event(type, {cancelable: true});
  for (const [key, value] of Object.entries(properties)) Object.defineProperty(event, key, {value});
  element.dispatchEvent(event); return event;
}
