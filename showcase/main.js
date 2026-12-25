import * as ui from '/dist/index.js';
import { themeConfiguration, timing, glassConfiguration, workspaceOptions, suggestionOptions } from './parameters.js';
import { demonstrations } from './catalog.js';

const app = document.querySelector('#showcase-app');
const find = selector => app.querySelector(selector);
const cleanups = [];
const own = handle => { cleanups.push(() => handle.dispose()); return handle; };
const report = (id, text) => { find(`#${id}`).textContent = text; };
const attach = (element, name, callback) => element.addEventListener(name, callback);

function setup() {
  let pageTheme = 'system';
  const updatePageTheme = () => { document.documentElement.dataset.showcaseTheme = pageTheme; };
  selectDemo('page-theme', '页面主题', false, ['system','light','dark'].map(value => ({value, label: {system:'跟随系统',light:'浅色',dark:'深色'}[value], disabled:false})), pageTheme, event => { pageTheme = event.detail.value; updatePageTheme(); });
  updatePageTheme();

  for (const demo of demonstrations) for (const method of demo.methods) {
    if (typeof ui[method] !== 'function') throw new Error(`当前构建缺少 ${method}，请先运行公共库构建。`);
  }
  report('method-count', String(new Set(demonstrations.flatMap(demo => demo.methods)).size));
  report('element-count', String(new Set(demonstrations.flatMap(demo => demo.elements ?? [])).size));
  // Module scripts run after parsing; behavior elements upgrade with their children present.
  ui.defineElysiumElements();
  const noticeRoot = find('#notice-demo');
  const notice = own(ui.bindNotice({root:noticeRoot,content:find('#notice-content'),dismiss:find('#notice-dismiss')}, {
    duration:3000,
    enter:{keyframes:[{opacity:0,transform:'translateY(-8px)'},{opacity:1,transform:'translateY(0)'}],timing:timing(240),reducedMotion:'system'},
    exit:{keyframes:[{opacity:1,transform:'translateY(0)'},{opacity:0,transform:'translateY(-4px)'}],timing:timing(160),reducedMotion:'system'},
  }));
  attach(find('#notice-open'), 'click', () => notice.show());

  const glassElements = root => ({ root, surface: root.querySelector('.glass-surface'), lens: root.querySelector('.glass-lens'), light: root.querySelector('.glass-light') });
  const glassA = own(ui.bindGlassMaterial(glassElements(find('#glass-a')), glassConfiguration(16, 22)));
  own(ui.bindGlassMaterial(glassElements(find('#glass-b')), glassConfiguration(24, 38)));
  const updateGlass = () => {
    const blur = Number(find('#glass-blur').value), opacity = Number(find('#glass-opacity').value), solid = find('#glass-solid').checked;
    glassA.update(glassConfiguration(blur, opacity, solid));
    report('glass-blur-value', `${blur} px`); report('glass-opacity-value', `${opacity}%`);
    report('glass-state', solid ? 'A：不透明对照 · B：保持原样' : glassA.mode === 'glass' ? 'A：玻璃模式 · B：保持原样' : '系统偏好或能力限制：已使用不透明降级');
  };
  for (const id of ['glass-blur', 'glass-opacity', 'glass-solid']) attach(find(`#${id}`), 'input', updateGlass);
  attach(find('#glass-reset'), 'click', () => { find('#glass-blur').value = '16'; find('#glass-opacity').value = '22'; find('#glass-solid').checked = false; updateGlass(); });
  updateGlass();
  const refractionRoot = find('#refraction-demo'), refractionSurface = find('#refraction-surface');
  const refraction = own(ui.bindGlassRefraction({root: refractionRoot, filter: find('#demo-refraction-filter'), map: find('#demo-refraction-map'), displacement: find('#demo-refraction-displacement')}, {mapURL: document.createElement('canvas').toDataURL(), scale: 28, xChannel: 'R', yChannel: 'G', enabled: false}));
  const refractionMaterialConfig = () => {
    const config = glassConfiguration(.4, 12);
    config.surface['backdrop-filter'] = find('#refraction-enabled').checked ? 'url(#demo-refraction-filter) blur(.4px)' : 'blur(.4px)';
    config.press.scale = 1;
    return config;
  };
  const refractionMaterial = own(ui.bindGlassMaterial({root: refractionRoot.querySelector('.refraction-lens'), surface: refractionSurface, lens: refractionRoot.querySelector('.refraction-body'), light: refractionRoot.querySelector('.refraction-light')}, refractionMaterialConfig()));
  let mapURL = '', mapDimensions = '';
  const updateRefraction = () => {
    const width = Math.round(refractionSurface.clientWidth), height = Math.round(refractionSurface.clientHeight);
    if (!width || !height) return;
    const dimensions=`${width}/${height}/${find('#refraction-interior').checked}`;
    if (mapDimensions !== dimensions) {
      const radius = Math.min(parseFloat(getComputedStyle(refractionSurface).borderTopLeftRadius), width / 2, height / 2);
      const geometry={width, height, cornerRadius: radius, edgeWidth: Math.min(14, width / 2, height / 2), strength: 1};
      if (find('#refraction-interior').checked) {
        mapURL = ui.createLiquidGlassDisplacementMapURL({...geometry, interiorStrength:.22, waves:1});
      } else {
        const map = ui.createGlassDisplacementMap(geometry);
        const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
        canvas.getContext('2d').putImageData(new ImageData(map.data, width, height), 0, 0);
        mapURL = canvas.toDataURL();
      }
      mapDimensions = dimensions;
      const filter = find('#demo-refraction-filter'), image = find('#demo-refraction-map');
      filter.setAttribute('filterUnits', 'userSpaceOnUse'); filter.setAttribute('primitiveUnits', 'userSpaceOnUse');
      for (const element of [filter, image]) { element.setAttribute('width', String(width)); element.setAttribute('height', String(height)); }
    }
    const scale = Number(find('#refraction-scale').value), enabled = find('#refraction-enabled').checked;
    refraction.update({mapURL, scale, xChannel: 'R', yChannel: 'G', enabled});
    refractionMaterial.update(refractionMaterialConfig()); report('refraction-value', String(scale));
    report('refraction-state', refractionMaterial.mode === 'opaque' ? '系统偏好或能力限制 · 不透明表面' : refraction.enabled ? '显式边缘与曲面位移已启用' : '普通玻璃对照 · 位移关闭');
  };
  for (const id of ['refraction-scale', 'refraction-enabled', 'refraction-interior']) attach(find(`#${id}`), 'input', updateRefraction);
  const refractionResize = new ResizeObserver(updateRefraction); refractionResize.observe(refractionSurface); cleanups.push(() => refractionResize.disconnect()); updateRefraction();
  for (const query of ['(forced-colors: active)', '(prefers-reduced-transparency: reduce)', '(prefers-reduced-motion: reduce)']) {
    const preference = matchMedia(query);
    preference.addEventListener('change', updateGlass);
    preference.addEventListener('change', updateRefraction);
    cleanups.push(() => preference.removeEventListener('change', updateGlass));
    cleanups.push(() => preference.removeEventListener('change', updateRefraction));
  }

  const themeA = own(ui.bindTheme(find('#theme-a'), themeConfiguration('light')));
  own(ui.bindTheme(find('#theme-b'), themeConfiguration('light')));
  const themeNames = { light: '浅色', dark: '深色', system: '跟随系统' };
  const updateThemeState = () => report('theme-state', `A：${themeNames[themeA.mode]}${themeA.mode === 'system' ? `（当前${themeNames[themeA.resolvedTheme]}）` : ''} · ${find('#density-toggle').checked ? '紧凑' : '宽松'} / B：浅色 · 宽松`);
  attach(find('#theme-choice'), 'eu-change', event => { ui.setTheme(event.detail.value, find('#theme-a')); updateThemeState(); });
  ui.setDensity('comfortable', find('#theme-a')); ui.setDensity('comfortable', find('#theme-b'));
  attach(find('#density-toggle'), 'change', event => { ui.setDensity(event.target.checked ? 'compact' : 'comfortable', find('#theme-a')); updateThemeState(); });
  const themeMedia = matchMedia('(prefers-color-scheme: dark)'); themeMedia.addEventListener('change', updateThemeState); cleanups.push(() => themeMedia.removeEventListener('change', updateThemeState));
  updateThemeState();

  let styleBinding = null, styleChanged = false;
  const specimen = find('#style-specimen');
  const styleConfiguration = () => styleChanged ? { background: 'var(--strong-fill)', color: 'var(--strong-text)', 'border-radius': '25px' } : { background: 'var(--raised-surface)', color: 'var(--text)', 'border-radius': '14px' };
  const bindSpecimen = () => { styleBinding = ui.bindStyles(specimen, styleConfiguration()); };
  bindSpecimen(); cleanups.push(() => styleBinding?.dispose());
  attach(find('#style-update'), 'click', () => { styleChanged = !styleChanged; styleBinding.update(styleConfiguration()); report('style-state', styleChanged ? '已应用另一组样式 · 其他实例未改变' : '已恢复第一组展示参数'); });
  attach(find('#style-dispose'), 'click', () => { styleBinding.dispose(); styleBinding = null; find('#style-update').disabled = true; find('#style-dispose').disabled = true; find('#style-rebind').disabled = false; report('style-state', '绑定已释放 · 元素恢复原始样式'); });
  attach(find('#style-rebind'), 'click', () => { styleChanged = false; bindSpecimen(); find('#style-update').disabled = false; find('#style-dispose').disabled = false; find('#style-rebind').disabled = true; report('style-state', '已创建新的独立绑定'); });

  attach(find('#segmented-demo'), 'eu-change', event => {
    const detail = event.detail.value === 'detail';
    const preview = find('#segment-preview'); preview.querySelector('span').textContent = detail ? '◎' : '▥'; preview.querySelector('strong').textContent = detail ? '把细节看清楚' : '一眼看见全貌'; preview.querySelector('p').textContent = detail ? '这是详情视图的示例内容。' : '这是概览视图的示例内容。';
    report('segmented-state', `当前：${detail ? '详情' : '概览'} · ${event.detail.source === 'keyboard' ? '键盘' : '指针'}切换`);
  });

  let navigationMotion = 'allow';
  const navigationPreference = matchMedia('(prefers-reduced-motion: reduce)');
  const navigationPolicy = source => source === 'keyboard' || navigationMotion === 'system' && navigationPreference.matches ? 'reduce' : navigationMotion;
  function tabsDemo(root, tablist, values, prefix, label, indicator) {
    const items = values.map(value => ({value, tab: find(`#${prefix}${value}-tab`), panel: find(`#${prefix}${value}-panel`), disabled: false}));
    const tabs = own(ui.bindTabs({root, tablist}, {items, value: values[0], label, orientation: 'horizontal', activation: 'automatic', direction: 'ltr'}));
    const parameters = (value, source) => ({target: items.find(item => item.value === value).tab, timing: {...timing(240), easing: 'cubic-bezier(0.23,1,0.32,1)'}, reducedMotion: navigationPolicy(source)});
    const selection = own(ui.bindSelectionIndicator({root: tablist, indicator}, parameters(values[0], 'programmatic')));
    attach(root, 'eu-tab-change', event => {
      if (event.target !== root) return;
      const {value, source} = event.detail;
      selection.update(parameters(value, source));
    });
    return {tabs, selection, sync() { selection.update(parameters(tabs.value, 'programmatic')); }};
  }
  const dock = tabsDemo(find('#app-switch-demo'), find('#demo-app-dock'), ['system', 'world', 'chat'], 'demo-', '应用切换', find('#dock-indicator'));
  const world = tabsDemo(find('#demo-world-panel'), find('#demo-world-tabs'), ['overview', 'nodes', 'rules'], 'demo-world-', 'World 导航', find('#world-indicator'));
  const updateNavigationMotion = () => {
    dock.sync(); world.sync();
    const reduced = navigationMotion === 'reduce' || navigationMotion === 'system' && navigationPreference.matches;
    report('navigation-motion-state', reduced ? '当前减少动态效果 · 胶囊即时定位' : '选中胶囊在三项之间连续滑动 · 240 ms');
  };
  selectDemo('navigation-motion', '胶囊动效', false, ['allow','system','reduce'].map(value => ({value,label:{allow:'展示胶囊滑动',system:'跟随系统',reduce:'减少动态效果'}[value],disabled:false})), navigationMotion, event => { navigationMotion=event.detail.value; updateNavigationMotion(); });
  navigationPreference.addEventListener('change', updateNavigationMotion);
  cleanups.push(() => navigationPreference.removeEventListener('change', updateNavigationMotion)); updateNavigationMotion();
  attach(find('#app-switch-demo'), 'eu-tab-change', event => {
    if (event.target !== find('#app-switch-demo')) return;
    report('app-switch-state', `当前应用：${{system: '系统', world: 'World', chat: 'Chat'}[dock.tabs.value]}`);
    if (dock.tabs.value === 'world') world.selection.refresh();
  });

  const actionButton = find('#async-action');
  own(ui.bindAsyncAction(actionButton, {disabled: false, action: signal => new Promise((resolve, reject) => {
    const fail = find('#action-fail').checked;
    const abort = () => { clearTimeout(timer); reject(new DOMException('Cancelled', 'AbortError')); };
    const timer = setTimeout(() => { signal.removeEventListener('abort', abort); fail ? reject(new Error('连接失败，请检查设置后重试')) : resolve('设置已应用，网络连接正常'); }, 900);
    signal.addEventListener('abort', abort, {once: true});
  })}));
  attach(actionButton, 'eu-action-state', event => {
    const {state, value, error} = event.detail;
    actionButton.textContent = state === 'pending' ? '正在检查…' : state === 'error' ? '重试' : '检查并应用';
    report('action-state', state === 'pending' ? '正在检查连接，请稍候' : state === 'success' ? value : state === 'error' ? error.message : '操作已结束');
  });

  let workspace = '设计工作室', inputValue = '';
  const updateSelectState = () => report('select-state', `工作空间：${workspace} · 输入：${inputValue || '空'}`);
  function selectDemo(id, label, editable, options, value, changed) {
    const root = find(`#${id}`), trigger = root.querySelector('.select-trigger'), popup = root.querySelector('.select-popup');
    const elements = { root, control: root.querySelector('.select-control'), trigger, popup, listbox: root.querySelector('.select-list'), ...(editable ? { toggle: root.querySelector('.select-toggle') } : {}) };
    const transition = ui.bindSelectTransition(elements, {expandTiming:timing(240,'backwards'),collapseTiming:timing(160,'both'),reducedMotion:'system',collapseTailOpacity:0});
    const handle = ui.bindSelect(elements, { label, value, editable, disabled: false, options, omitSelected:!editable, geometry: { gap: 0, inset: 16, maxHeight: 235 }, typeaheadMilliseconds: 650 });
    root.dataset.value=value;
    attach(root, 'eu-select-change', event => {
      root.dataset.value=event.detail.value;
      if (editable) { trigger.value = event.detail.value; inputValue = event.detail.value; }
      else { const label=options.find(option => option.value === event.detail.value).label; root.querySelector('.selected-label').textContent = label; if(!changed)workspace=label; }
      if (changed) changed(event); else updateSelectState();
    });
    if (editable) attach(trigger, 'input', () => { inputValue = trigger.value; updateSelectState(); });
    cleanups.push(() => { transition.dispose(); handle.dispose(); }); return handle;
  }
  selectDemo('select-fixed', '工作空间', false, workspaceOptions, 'design');
  selectDemo('select-editable', '搜索或输入', true, suggestionOptions, '');

  const floating = find('#floating-demo');
  attach(floating, 'eu-toggle', event => report('floating-state', event.detail.expanded ? '工具已展开 · 可用 Esc 关闭' : '工具已收起'));
  floating.querySelectorAll('[data-tool]').forEach(button => attach(button, 'click', () => { floating.collapse(); report('floating-state', `已${button.dataset.tool} · 仅演示本页反馈`); }));

  const dialog = find('#dialog-demo');
  attach(find('#dialog-open'), 'click', () => { dialog.show(); report('dialog-state', '对话框已打开'); });
  attach(find('#dialog-confirm'), 'click', () => dialog.close('recorded'));
  attach(dialog, 'eu-close', event => { const idea = find('#dialog-input').value.trim(); report('dialog-state', event.detail.returnValue === 'recorded' && idea ? `本页想法：${idea}` : '对话框已关闭 · 焦点已恢复'); });

  let policy;
  const policyScope = find('#policy-scope');
  const updatePolicy = () => {
    policy?.dispose(); policy = null;
    const enabled = find('#policy-enabled').checked; policyScope.toggleAttribute('data-policy-enabled', enabled);
    if (enabled) policy = ui.bindInteractionPolicy(policyScope, { contextMenu: false, selection: 'editable-only', editableSelector: 'input,textarea,[contenteditable="true"]' });
    report('policy-state', enabled ? '局部策略已启用 · 输入框仍可编辑' : '策略已释放 · 此区域恢复浏览器原生行为');
  };
  attach(find('#policy-enabled'), 'change', updatePolicy); cleanups.push(() => policy?.dispose()); updatePolicy();

  const motionScope = find('#motion-track'), object = find('#motion-object');
  const controller = own(ui.createMotionController(motionScope));
  let destination = 'A', motionRevision = 0;
  const move = target => {
    destination = target;
    const currentRevision = ++motionRevision, x = target === 'B' ? Math.max(0, motionScope.clientWidth - object.offsetWidth - 36) : 0;
    const handle = controller.retarget('position', object, { keyframes: [{ transform: 'translateX(0px)' }, { transform: `translateX(${x}px)` }], timing: timing(850), reducedMotion: find('#motion-reduce').checked ? 'reduce' : 'system' });
    report('motion-state', `正在前往 ${target} · 可随时反向`);
    handle.finished.then(completed => { if (completed && currentRevision === motionRevision) report('motion-state', `已到达 ${target}${find('#motion-reduce').checked ? ' · 即时反馈' : ''}`); });
  };
  attach(find('#motion-left'), 'click', () => move('A')); attach(find('#motion-right'), 'click', () => move('B'));
  attach(find('#motion-cancel'), 'click', () => { ++motionRevision; destination = 'A'; controller.cancel('position'); report('motion-state', '已取消 · 释放填充状态并回到 A'); });
  attach(find('#motion-reduce'), 'change', () => move(destination));
  const resize = new ResizeObserver(() => { if (destination === 'B') move('B'); }); resize.observe(motionScope); cleanups.push(() => resize.disconnect());

  let pulse = null, pulseRevision = 0;
  attach(find('#pulse-play'), 'click', () => {
    pulse?.dispose(); const currentRevision = ++pulseRevision;
    pulse = ui.animateElement(find('#pulse-object'), { keyframes: [{ transform: 'scale(1) rotate(0deg)', opacity: 1 }, { transform: 'scale(1.28) rotate(90deg)', opacity: .65, offset: .5 }, { transform: 'scale(1) rotate(180deg)', opacity: 1 }], timing: timing(1200, 'none'), reducedMotion: 'system' });
    report('pulse-state', '动画播放中…'); pulse.finished.then(completed => { if (currentRevision === pulseRevision) report('pulse-state', completed ? '自然播放完成 · 收到完成信号' : '已取消 · 收到取消信号'); });
  });
  attach(find('#pulse-cancel'), 'click', () => { if (pulse) { pulse.cancel(); report('pulse-state', '已取消 · 旁边的移动不受影响'); } }); cleanups.push(() => pulse?.dispose());

  const observer = new IntersectionObserver(entries => {
    const visible = entries.filter(entry => entry.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
    if (visible) app.querySelectorAll('nav a').forEach(link => { const active = link.hash === `#${visible.target.id}`; link.classList.toggle('active', active); if (active) link.setAttribute('aria-current', 'location'); else link.removeAttribute('aria-current'); });
  }, { rootMargin: '-5% 0px -65% 0px' });
  app.querySelectorAll('main > section').forEach(section => observer.observe(section)); cleanups.push(() => observer.disconnect());
  report('load-state', '现有能力已就绪 · 所有示例可直接操作'); app.dataset.ready = 'true';
}

try { setup(); }
catch (error) { find('#load-state').dataset.error = 'true'; report('load-state', `部分演示未就绪：${error.message}`); console.error(error); }
window.addEventListener('pagehide', () => { for (const cleanup of cleanups.reverse()) cleanup(); }, { once: true });
