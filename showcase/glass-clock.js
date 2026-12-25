import {bindGlassMaterial, bindGlassRefraction, defineElysiumElements} from '../dist/index.js';
import {timing} from './parameters.js';

defineElysiumElements();
const find = selector => document.querySelector(selector);
const root = find('.clock-card'), filter = root.querySelector('filter'), map = filter.querySelector('feImage');
const stage = find('.glass-stage'), scenes = find('.scene-choice');
const strength = find('#strength'), blur = find('#blur'), tint = find('#tint');
const media = ['(forced-colors: active)','(prefers-reduced-transparency: reduce)','(prefers-reduced-motion: reduce)'].map(q => matchMedia(q));
const supportsRefraction = navigator.userAgent.includes('Chrome/') && CSS.supports('backdrop-filter','url(#clock-edge)');
const canBend = () => supportsRefraction && strength.valueAsNumber > 0 && !media.some(query => query.matches);
let worker, refraction, geometryKey, readyURL;
let requestId = 0, workerFailed = false;

function configuration() {
  const bend = refraction?.enabled && canBend() ? ' url(#clock-edge)' : '';
  return {
    surface:{background:`rgb(29 22 27 / ${tint.value}%)`, 'backdrop-filter':`blur(${blur.value}px)${bend}`},
    lens:{'border-radius':'inherit',overflow:'clip'},
    edge:{
      outerShadow:'0 0 1.8px .65px rgb(50 32 28 / 32%), 0 2px 3px -1px rgb(50 32 28 / 19%)',
      innerShadow:'inset -.55px -.9px 2.2px .3px rgb(255 232 203 / 66%), inset 0 0 3.3px .75px rgb(253 229 215 / 53%)',
      maskImage:[
        'radial-gradient(ellipse 48% 75% at 94% 93%,#000 5%,#000e 42%,transparent)',
        'radial-gradient(ellipse 25% 39% at 3% 6%,#0009,transparent)',
        'radial-gradient(ellipse 21% 15% at 47% 0%,#0007,transparent)',
        'linear-gradient(#0004,#0006)'
      ].join(','),
      opacity:.82 + strength.valueAsNumber / 280,
    },
    fallback:{surface:{background:'#272321','backdrop-filter':'none'},lens:{'border-radius':'inherit',overflow:'clip'}},
    lighting:{idleX:.25,idleY:.18},press:{scale:1,timing:timing(0),reducedMotion:'system'}
  };
}
const material = bindGlassMaterial({
  root, lens:find('.clock-lens'), surface:find('.clock-surface'), light:find('.clock-light'),
  edge:{inner:find('.clock-rim'),outer:find('.clock-shade')}
}, configuration());

function draw() {
  if (readyURL && canBend()) {
    const optics = {mapURL:readyURL,scale:strength.valueAsNumber,xChannel:'R',yChannel:'G',enabled:true};
    if (refraction) refraction.update(optics);
    else refraction = bindGlassRefraction({root,filter,map,displacement:filter.querySelector('feDisplacementMap')},optics);
  } else {
    refraction?.dispose();
    refraction = undefined;
  }
  material.update(configuration());
  const note = find('#mode-note');
  if (material.mode === 'opaque') note.textContent = '当前环境使用不透明材质。';
  else if (strength.valueAsNumber && (!canBend() || workerFailed)) note.textContent = '当前环境使用基础玻璃。';
  else note.textContent = '';
}

function updateOptics() {
  if (canBend() && !workerFailed) {
    const width = root.offsetWidth, height = root.offsetHeight;
    const radius = Math.min(parseFloat(getComputedStyle(root).borderTopLeftRadius),width/2,height/2);
    const key = [width,height,radius].join('/');
    if (width && height && geometryKey !== key) {
      geometryKey = key;
      readyURL = undefined;
      try {
        if (!worker) {
          worker = new Worker(new URL('./glass-clock-map.js', import.meta.url), {type:'module'});
          worker.onmessage = ({data}) => {
            if (data.id !== requestId) return;
            readyURL = data.url;
            workerFailed = !data.url;
            draw();
          };
          worker.onerror = () => { workerFailed = true; draw(); };
        }
        for (const node of [filter,map]) {
          node.setAttribute('width',String(width));
          node.setAttribute('height',String(height));
        }
        worker.postMessage({id:++requestId,width,height,radius});
      } catch {
        workerFailed = true;
      }
    }
  }
  draw();
}

function readControls() {
  stage.dataset.scene = scenes.value;
  stage.dataset.ink = scenes.value === 'light' && tint.valueAsNumber <= 48 ? 'dark' : 'light';
  for (const [field,unit] of [[strength,''],[blur,' px'],[tint,'%']]) {
    find(`output[for="${field.id}"]`).value = field.value + unit;
  }
  updateOptics();
}
find('.preview-controls').addEventListener('input',readControls);
scenes.addEventListener('eu-change',readControls);
for (const query of media) query.addEventListener('change',updateOptics);
const resize = new ResizeObserver(updateOptics);
resize.observe(root);
readControls();

const hours = new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const date = new Intl.DateTimeFormat('zh-CN',{month:'long',day:'numeric',weekday:'long'});
let timer;
function tick() {
  const now = new Date(), time = find('time');
  time.textContent = hours.format(now);
  time.dateTime = now.toISOString();
  find('#clock-date').textContent = date.format(now);
  timer = setTimeout(tick,60000 - now.getTime() % 60000);
}
tick();
window.addEventListener('pagehide', event => {
  if (event.persisted) return;
  clearTimeout(timer);
  resize.disconnect();
  for (const query of media) query.removeEventListener('change',updateOptics);
  worker?.terminate();
  refraction?.dispose();
  material.dispose();
});
