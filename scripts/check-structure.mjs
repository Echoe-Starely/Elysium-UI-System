import fs from 'node:fs';
import path from 'node:path';
import {root} from './paths.mjs';
const files=new Set(['index.js','components/index.js','types.d.ts','foundation/theme.js','effects/styles.js','effects/glass-material.js','effects/glass-refraction.js','motion/animate.js','motion/selection-indicator.js','motion/select-transition.js','components/segmented-control.js','components/floating-control.js','components/dialog.js','components/select.js','components/interaction-policy.js','components/tabs.js','components/async-action.js','components/notice.js']);
export function checkStructure(){
  const found=[];function visit(directory=''){for(const entry of fs.readdirSync(path.join(root,'src',directory),{withFileTypes:true})){const name=directory?directory+'/'+entry.name:entry.name;if(entry.isDirectory())visit(name);else found.push(name);}}
  visit();for(const name of found){if(!files.has(name))throw new Error(`Unregistered source: ${name}`);const text=fs.readFileSync(path.join(root,'src',name),'utf8');if(/#[a-f\d]{3,8}\b|\brgba?\(|\bhsla?\(|\b\d+(?:\.\d+)?(?:px|rem|ms)\b|localStorage|sessionStorage|writeFile|document\.documentElement|document\.body/i.test(text))throw new Error(`Shared source must contain no visual presets, persistence, filesystem writes or implicit document scope: ${name}`);}
  for(const name of files)if(!found.includes(name))throw new Error(`Required source missing: ${name}`);return true;
}
if(process.argv[1]&&path.resolve(process.argv[1])===path.join(root,'scripts/check-structure.mjs')){checkStructure();console.log('Shared library contains only methods, contracts and behavior; no appearance defaults.');}
