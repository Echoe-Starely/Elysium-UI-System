import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {root} from './paths.mjs';
const output=path.resolve(root,'dist');
if(output!==path.join(root,'dist')||fs.existsSync(output)&&fs.lstatSync(output).isSymbolicLink())throw new Error('Unexpected output path');
fs.rmSync(output,{recursive:true,force:true});fs.mkdirSync(output,{recursive:true});
const manifest={version:JSON.parse(fs.readFileSync(path.join(root,'package.json'))).version,files:{}};
function copy(directory='') {for(const entry of fs.readdirSync(path.join(root,'src',directory),{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))){const name=directory?directory+'/'+entry.name:entry.name;if(entry.isDirectory())copy(name);else{const bytes=fs.readFileSync(path.join(root,'src',name));const target=path.join(output,name);fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,bytes);manifest.files[name]=createHash('sha256').update(bytes).digest('hex');}}}
copy();fs.writeFileSync(path.join(output,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
console.log(`Built ${manifest.version}: behavior and methods only. No stylesheets, palettes or visual presets.`);
