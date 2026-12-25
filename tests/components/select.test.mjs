import test from "node:test";
import assert from "node:assert/strict";
import { bindSelect } from "../../src/index.js";

test('joined select can omit the trigger value while preserving keyboard selection and quick reopen nodes', () => {
  const a=fixture(),changes=[];a.root.addEventListener('eu-select-change',event=>changes.push(event.detail.value));
  const handle=bindSelect(a,{...config(),omitSelected:true});
  handle.open();assert.deepEqual(a.listbox.children.map(node=>node.textContent),['Beta']);
  const option=a.listbox.children[0];handle.close();handle.open();assert.equal(a.listbox.children[0],option);
  key(a.root,'ArrowDown');key(a.root,'Enter');assert.deepEqual(changes,['b']);
  handle.open();assert.deepEqual(a.listbox.children.map(node=>node.textContent),['Alpha']);handle.dispose();
});

test("exit work changes logical state immediately, isolates instances and cannot hide a reopened popup", async () => {
  const a = fixture(),
    b = fixture();
  const first = bindSelect(a, config()),
    second = bindSelect(b, config());
  let finish;
  a.root.addEventListener("eu-select-toggle", (event) => {
    if (!event.detail.expanded)
      event.detail.waitUntil(
        new Promise((resolve) => {
          finish = resolve;
        }),
      );
  });
  first.open();
  second.open();
  first.close();
  assert.equal(first.expanded, false);
  assert.equal(a.popup.showing, true);
  assert.equal(a.popup.getAttribute("inert"), "");
  assert.equal(a.trigger.getAttribute("aria-expanded"), "false");
  first.open();
  finish();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(first.expanded, true);
  assert.equal(a.popup.showing, true);
  assert.equal(a.popup.getAttribute("inert"), null);
  assert.equal(second.expanded, true);
  first.close();
  finish();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(a.popup.showing, false);
  assert.equal(b.popup.showing, true);
  first.dispose();
  second.dispose();
});

test("disposal forces exit completion and rejected caller work still closes", async () => {
  const a = fixture();
  const first = bindSelect(a, config());
  a.root.addEventListener("eu-select-toggle", (event) => {
    if (!event.detail.expanded) event.detail.waitUntil(new Promise(() => {}));
  });
  first.open();
  first.close();
  first.dispose();
  assert.equal(a.popup.showing, false);
  const b = fixture();
  const second = bindSelect(b, config());
  b.root.addEventListener("eu-select-toggle", (event) => {
    if (!event.detail.expanded)
      event.detail.waitUntil(Promise.reject(new Error("cancelled")));
  });
  second.open();
  second.close();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(b.popup.showing, false);
  second.dispose();
});
test('select-closed fires only after hiding and never for an interrupted close',async()=>{
  const a=fixture(),handle=bindSelect(a,config()),closed=[];let release;
  a.root.addEventListener('eu-select-toggle',event=>{if(!event.detail.expanded)event.detail.waitUntil(new Promise(resolve=>{release=resolve;}));});
  a.root.addEventListener('eu-select-closed',()=>closed.push({showing:a.popup.showing,hidden:a.popup.getAttribute('hidden')}));
  handle.open();handle.close();handle.open();release();await new Promise(resolve=>setImmediate(resolve));assert.equal(closed.length,0);
  handle.close();release();await new Promise(resolve=>setImmediate(resolve));assert.deepEqual(closed,[{showing:false,hidden:''}]);
  handle.dispose();assert.equal(closed.length,1);
});

class Element extends EventTarget {
  constructor(document) {
    super();
    this.ownerDocument = document;
    this.attrs = new Map();
    this.children = [];
    this.dataset = {};
    this.isConnected = true;
    this.scrollHeight = 160;
    this.scrollTop = 0;
    this.values = new Map();
    this.style = {
      setProperty: (k, v) => this.values.set(k, v),
      getPropertyValue: (k) => this.values.get(k) ?? "",
      getPropertyPriority: () => "",
      removeProperty: (k) => this.values.delete(k),
    };
  }
  get id() {
    return this.getAttribute("id") ?? "";
  }
  set id(v) {
    this.setAttribute("id", v);
  }
  setAttribute(k, v) {
    this.attrs.set(k, String(v));
  }
  getAttribute(k) {
    return this.attrs.get(k) ?? null;
  }
  removeAttribute(k) {
    this.attrs.delete(k);
  }
  append(node) {
    this.children.push(node);
  }
  replaceChildren() {
    this.children = [];
  }
  contains(node) {
    return this === node || this.children.some((child) => child.contains(node));
  }
  getBoundingClientRect() {
    return { left: 20, top: 40, bottom: 80, width: 200, height: 40 };
  }
  showPopover() {
    this.showing = true;
  }
  hidePopover() {
    this.showing = false;
  }
  focus() {
    this.focused = true;
  }
}
function fixture() {
  const view = new EventTarget();
  view.CustomEvent = CustomEvent;
  view.innerWidth = 800;
  view.innerHeight = 600;
  view.ResizeObserver = class {
    observe() {}
    disconnect() {}
  };
  const document = new EventTarget();
  document.defaultView = view;
  document.documentElement = { clientWidth: 800, clientHeight: 600 };
  document.createElement = () => new Element(document);
  const nodes = Object.fromEntries(
    ["root", "control", "trigger", "popup", "listbox"].map((k) => [
      k,
      new Element(document),
    ]),
  );
  nodes.root.append(nodes.control);
  nodes.control.append(nodes.trigger);
  nodes.root.append(nodes.popup);
  nodes.popup.append(nodes.listbox);
  return nodes;
}
const config = () => ({
  label: "Choose",
  value: "a",
  editable: false,
  disabled: false,
  options: [
    { value: "a", label: "Alpha", disabled: false },
    { value: "b", label: "Beta", disabled: false },
  ],
  geometry: { gap: 0, inset: 8, maxHeight: 200 },
  typeaheadMilliseconds: 500,
});
const key = (root, value) => {
  const event = new Event("keydown", { cancelable: true });
  Object.assign(event, { key: value });
  root.dispatchEvent(event);
  return event;
};

test("explicit listbox measurement ignores decorative popup overflow", () => {
  const a = fixture();
  a.root.ownerDocument.defaultView.innerHeight = 180;
  a.control.getBoundingClientRect = () => ({ left: 20, top: 90, bottom: 130, width: 200, height: 40 });
  a.popup.scrollHeight = 180;
  a.listbox.scrollHeight = 32;
  const layouts = [];
  a.root.addEventListener("eu-select-layout", (event) => layouts.push(event.detail));
  const input = config();
  input.geometry.measureListbox = true;
  const handle = bindSelect(a, input);
  handle.open();
  assert.deepEqual(layouts.at(-1), { height: 32, placement: "bottom" });
  handle.close();
  a.listbox.scrollHeight = 160;
  handle.open();
  assert.deepEqual(layouts.at(-1), { height: 82, placement: "top" });
  handle.dispose();
});

test("select callers own their data, geometry, lifecycle and restored attributes", () => {
  const a = fixture(),
    b = fixture(),
    input = config(),
    before = structuredClone(input);
  const first = bindSelect(a, input),
    second = bindSelect(b, { ...config(), label: "Other", value: "b" });
  assert.deepEqual(input, before);
  input.options[0].label = "outside mutation";
  input.geometry.inset = 1000;
  first.open();
  assert.equal(a.listbox.children[0].textContent, "Alpha");
  assert.equal(b.popup.showing, undefined);
  assert.equal(a.popup.style.getPropertyValue("left"), "20px");
  second.open();
  first.update({
    ...config(),
    options: [{ value: "c", label: "Changed", disabled: false }],
    value: "c",
  });
  assert.equal(b.listbox.children[0].textContent, "Alpha");
  assert.equal(b.trigger.getAttribute("aria-label"), "Other");
  first.dispose();
  assert.equal(a.popup.style.getPropertyValue("left"), "");
  assert.equal(a.trigger.getAttribute("role"), null);
  assert.equal(second.expanded, true);
  assert.equal(b.popup.showing, true);
  first.dispose();
  second.dispose();
});
test("invalid configuration is rejected before changes; updates preserve existing binding", () => {
  const a = fixture();
  const bad = config();
  delete bad.geometry;
  assert.throws(() => bindSelect(a, bad), /geometry/);
  assert.equal(a.trigger.attrs.size, 0);
  const handle = bindSelect(a, config());
  handle.open();
  assert.throws(() => handle.update(bad), /geometry/);
  assert.equal(handle.expanded, true);
  assert.equal(a.listbox.children.length, 2);
  assert.throws(() => bindSelect(a, config()), /already/);
  handle.dispose();
});
test("keyboard skips disabled options and commits only on confirmation; disposal removes handlers", () => {
  const a = fixture();
  const changes = [];
  a.root.addEventListener("eu-select-change", (event) =>
    changes.push(event.detail),
  );
  const handle = bindSelect(a, {
    ...config(),
    options: [
      { value: "a", label: "Alpha", disabled: false },
      { value: "x", label: "Disabled", disabled: true },
      { value: "b", label: "Beta", disabled: false },
    ],
  });
  key(a.root, "ArrowDown");
  key(a.root, "ArrowDown");
  assert.equal(changes.length, 0);
  key(a.root, "Enter");
  assert.equal(changes[0].value, "b");
  assert.equal(handle.expanded, false);
  handle.open();
  key(a.root, "Escape");
  assert.equal(changes.length, 1);
  assert.equal(a.trigger.focused, true);
  handle.dispose();
  key(a.root, "ArrowDown");
  assert.equal(handle.expanded, false);
});
test("editable suggestions filter without replacing free text or accepting an IME key", () => {
  const a = fixture();
  const changes = [];
  a.root.addEventListener("eu-select-change", (event) =>
    changes.push(event.detail.value),
  );
  const handle = bindSelect(a, { ...config(), editable: true, value: "" });
  a.trigger.value = "Be";
  a.trigger.dispatchEvent(new Event("input"));
  assert.equal(a.listbox.children.length, 1);
  assert.equal(a.listbox.children[0].textContent, "Beta");
  assert.equal(a.trigger.value, "Be");
  key(a.root, "ArrowDown");
  const composing = new Event("keydown", { cancelable: true });
  Object.assign(composing, { key: "Enter", isComposing: true });
  a.root.dispatchEvent(composing);
  assert.equal(changes.length, 0);
  assert.equal(handle.expanded, true);
  key(a.root, "Enter");
  assert.deepEqual(changes, ["b"]);
  handle.open();
  a.trigger.value = "unknown-model";
  a.trigger.dispatchEvent(new Event("input"));
  assert.equal(handle.expanded, false);
  assert.equal(a.listbox.children.length, 0);
  assert.equal(a.trigger.value, "unknown-model");
  handle.update({ ...config(), editable: true, disabled: true });
  handle.open();
  assert.equal(handle.expanded, false);
  handle.dispose();
});

test("reopening retains option elements and selection; upward placement anchors to the trigger", () => {
  const a = fixture();
  a.control.getBoundingClientRect = () => ({ left: 20, top: 500, bottom: 540, width: 200, height: 40 });
  let layout;
  a.root.addEventListener('eu-select-layout', event => { layout = event.detail; });
  const handle = bindSelect(a, config());
  handle.open();
  const option = a.listbox.children[0];
  assert.deepEqual(layout, { height: 160, placement: 'top' });
  assert.equal(a.popup.style.getPropertyValue('top'), 'auto');
  assert.equal(a.popup.style.getPropertyValue('bottom'), '100px');
  key(a.root, 'ArrowDown');
  key(a.root, 'Enter');
  handle.open();
  assert.equal(a.listbox.children[0], option);
  assert.equal(a.listbox.children[1].getAttribute('aria-selected'), 'true');
  handle.dispose();
  assert.equal(a.popup.style.getPropertyValue('bottom'), '');
});
