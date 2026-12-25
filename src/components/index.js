import {createSegmented} from './segmented-control.js';
import {createFloatingControl} from './floating-control.js';
import {createDialog} from './dialog.js';

/** Explicit registration; safe to import without a browser document. */
export function defineElysiumElements(registry = globalThis.customElements) {
  if (!registry || typeof globalThis.HTMLElement !== 'function') return [];
  const components = {'eu-segmented':createSegmented,'eu-floating-control':createFloatingControl,'eu-dialog':createDialog};
  const defined=[];
  for(const [name,create] of Object.entries(components))if(!registry.get(name)){registry.define(name,create());defined.push(name);}
  return defined;
}
