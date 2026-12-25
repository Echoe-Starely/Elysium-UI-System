import test from 'node:test';
import assert from 'node:assert/strict';
import {bindTabs, bindAsyncAction} from '../../src/index.js';
import {fixture, fire} from '../helpers/dom.mjs';

function tabs() {
  const dom = fixture(), root = dom.element(), tablist = dom.element('div', root);
  const items = ['system', 'world', 'chat'].map(value => ({value, tab: dom.element('button', tablist, `${value}-tab`), panel: dom.element('section', root, `${value}-panel`), disabled: value === 'world'}));
  return {...dom, root, tablist, items, config: {items, value: 'system', label: '应用切换', orientation: 'horizontal', direction: 'ltr', activation: 'automatic'}};
}
test('tabs isolate instances, preserve mounted drafts and restore attributes on removal/disposal', () => {
  const a = tabs(), b = tabs(), changes = []; a.root.addEventListener('eu-tab-change', event => changes.push(event.detail));
  a.items[0].tab.setAttribute('type', 'submit'); const first = bindTabs(a, a.config), second = bindTabs(b, b.config);
  a.items[0].panel.draft = 'unsaved'; const input = a.element('input', a.items[0].panel); input.focus();
  first.select('chat'); assert.equal(a.document.activeElement, a.items[2].tab); assert.equal(a.items[0].panel.getAttribute('hidden'), ''); assert.equal(a.items[0].panel.draft, 'unsaved'); assert.equal(second.value, 'system');
  assert.deepEqual(changes, [{value: 'chat', previousValue: 'system', source: 'programmatic'}]);
  const next = {...a.config, items: a.items.slice(0, 2), value: 'system'}; a.items[2].tab.focus(); first.update(next);
  assert.equal(a.document.activeElement, a.items[0].tab); assert.equal(a.items[2].tab.getAttribute('role'), null);
  first.dispose(); first.dispose(); assert.equal(a.items[0].tab.getAttribute('type'), 'submit'); assert.equal(a.items[0].panel.getAttribute('hidden'), null); assert.equal(b.tablist.getAttribute('role'), 'tablist'); second.dispose();
});
test('tabs skip disabled items with orientation/RTL aware keys and support manual activation', () => {
  const a = tabs(), handle = bindTabs(a, a.config);
  fire(a.tablist, 'keydown', {target: a.items[0].tab, key: 'ArrowRight'}); assert.equal(handle.value, 'chat');
  handle.update({...a.config, activation: 'manual', direction: 'rtl'});
  fire(a.tablist, 'keydown', {target: a.items[0].tab, key: 'ArrowLeft'}); assert.equal(handle.value, 'system'); assert.equal(a.document.activeElement, a.items[2].tab);
  fire(a.tablist, 'click', {target: a.items[2].tab, detail: 0}); assert.equal(handle.value, 'chat');
  handle.update({...a.config, orientation: 'vertical'}); const ignored = fire(a.tablist, 'keydown', {target: a.items[0].tab, key: 'ArrowRight'}); assert.equal(ignored.defaultPrevented, false);
  fire(a.tablist, 'keydown', {target: a.items[0].tab, key: 'End', isComposing: true}); assert.equal(handle.value, 'system'); handle.dispose();
});
test('invalid tabs fail before writes and updates copy caller configuration', () => {
  const a = tabs(); assert.throws(() => bindTabs(a, {...a.config, value: 'world'}), /enabled/); assert.equal(a.tablist.attrs.size, 0);
  const handle = bindTabs(a, a.config); a.config.items[0].disabled = true; assert.equal(a.items[0].tab.disabled, false);
  assert.throws(() => handle.update({...a.config, items: [a.items[1]], value: 'chat'}), /enabled/); assert.equal(handle.value, 'system');
  assert.throws(() => bindTabs(a, a.config), /already/); handle.dispose();
});
test('zero-detail pointer and programmatic activations are not mistaken for keyboard input', () => {
  const a = tabs(), changes = [], handle = bindTabs(a, a.config);
  a.root.addEventListener('eu-tab-change', event => changes.push(event.detail.source));
  fire(a.tablist, 'click', {target: a.items[2].tab, detail: 0, pointerType: 'mouse'});
  fire(a.tablist, 'click', {target: a.items[0].tab, detail: 0});
  fire(a.tablist, 'keydown', {target: a.items[2].tab, key: 'Enter'});
  fire(a.tablist, 'click', {target: a.items[2].tab, detail: 0});
  fire(a.tablist, 'keydown', {target: a.items[0].tab, key: ' '});
  fire(a.tablist, 'pointerdown', {target: a.items[0].tab});
  fire(a.tablist, 'click', {target: a.items[0].tab, detail: 0, pointerType: 'touch'});
  assert.deepEqual(changes, ['pointer', 'programmatic', 'keyboard', 'pointer']); handle.dispose();
});
test('nested app tabs own their attributes independently of the outer dock', () => {
  const a = tabs(), outer = bindTabs(a, a.config), root = a.items[2].panel;
  const tablist = a.element('div', root), tab = a.element('button', tablist, 'nested-tab'), panel = a.element('section', root, 'nested-panel');
  const inner = bindTabs({root, tablist}, {...a.config, items: [{value: 'inner', tab, panel, disabled: false}], value: 'inner'});
  outer.select('chat'); assert.equal(root.getAttribute('hidden'), null); assert.equal(panel.getAttribute('hidden'), null);
  inner.dispose(); assert.equal(root.getAttribute('role'), 'tabpanel'); outer.select('system'); assert.equal(root.getAttribute('hidden'), ''); outer.dispose();
});
test('async buttons immediately prevent duplicates and report both success and failure', async () => {
  const a = fixture(), button = a.element('button'), b = a.element('button'); let complete, count = 0;
  const first = bindAsyncAction(button, {disabled: false, action: () => { count++; return new Promise(resolve => { complete = resolve; }); }});
  const second = bindAsyncAction(b, {disabled: false, action: () => { throw new Error('connection failed'); }});
  const result = first.run(); assert.equal(button.disabled, true); assert.equal(button.getAttribute('aria-busy'), 'true'); assert.equal(b.disabled, false); assert.deepEqual(await first.run(), {status: 'ignored'});
  await Promise.resolve(); assert.equal(count, 1); complete('saved'); assert.deepEqual(await result, {status: 'success', value: 'saved'}); assert.equal(first.state, 'success'); assert.equal(button.disabled, false);
  const failure = await second.run(); assert.equal(failure.status, 'error'); assert.equal(failure.error.message, 'connection failed'); assert.equal(b.getAttribute('aria-busy'), 'false'); first.dispose(); second.dispose();
});
test('cancel/dispose settle without waiting for an uncooperative action and ignore stale work', async () => {
  const a = fixture(), button = a.element('button'); button.setAttribute('aria-busy', 'original'); let late, signal;
  const input = {disabled: false, action: value => { signal = value; return new Promise(resolve => { late = resolve; }); }};
  const handle = bindAsyncAction(button, input); input.disabled = true;
  const first = handle.run(); await Promise.resolve(); handle.cancel(); assert.equal(signal.aborted, true); assert.deepEqual(await first, {status: 'cancelled'});
  handle.update({disabled: false, action: () => 'new'}); assert.deepEqual(await handle.run(), {status: 'success', value: 'new'}); late('old'); await Promise.resolve(); assert.equal(handle.state, 'success');
  handle.update({disabled: false, action: () => new Promise(() => {})}); const last = handle.run(); handle.dispose(); assert.deepEqual(await last, {status: 'cancelled'}); assert.equal(button.getAttribute('aria-busy'), 'original'); assert.equal(button.disabled, false); assert.throws(() => handle.run(), /disposed/);
});
test('invalid action updates do not abort pending work or write partial state', async () => {
  const a = fixture(), button = a.element('button'); assert.throws(() => bindAsyncAction(button, {}), /explicit/i); assert.equal(button.attrs.size, 0);
  let resolve; const handle = bindAsyncAction(button, {disabled: false, action: () => new Promise(yes => { resolve = yes; })});
  const run = handle.run(); await Promise.resolve(); assert.throws(() => handle.update({disabled: true}), /explicit/i); assert.equal(handle.state, 'pending'); resolve(1); assert.equal((await run).status, 'success'); handle.dispose();
});
test('abort handlers cannot start a competing request during cancellation', async () => {
  const a = fixture(), button = a.element('button'); let retry;
  const handle = bindAsyncAction(button, {disabled: false, action: signal => {
    signal.addEventListener('abort', () => { retry = handle.run(); }); return new Promise(() => {});
  }});
  const run = handle.run(); await Promise.resolve(); handle.cancel();
  assert.deepEqual(await retry, {status: 'ignored'}); assert.deepEqual(await run, {status: 'cancelled'}); assert.equal(button.disabled, false); handle.dispose();
});
