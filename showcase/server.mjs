import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {root} from '../scripts/paths.mjs';
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8'};
const showcaseFiles=new Set(['styles.css','main.js','parameters.js','catalog.js','glass-clock.html','glass-clock.css','glass-clock.js','glass-clock-map.js']);
export function publicPath(raw,options={}){
  let pathname;try{pathname=decodeURIComponent(new URL(raw,'http://localhost').pathname);}catch{return null;}
  if(pathname==='/')return options.host?path.join(options.host,'index.html'):path.join(root,'showcase/index.html');
  if(!/^\/(dist|showcase|host|appearance)\/[\w./-]+$/.test(pathname)||pathname.split('/').some(part=>part.startsWith('.')))return null;
  const [,kind,...parts]=pathname.split('/');const directory=kind==='dist'||kind==='showcase'?path.join(root,kind):options[kind];
  if(!directory)return null;
  const relative=parts.join('/');
  if(kind==='showcase'&&!showcaseFiles.has(relative))return null;
  if(kind==='host'&&!['index.html','showcase.css','showcase.js'].includes(relative))return null;
  if(kind==='appearance'&&!relative.endsWith('.css')&&relative!=='parameters.json')return null;
  const target=path.resolve(directory,relative);
  if(!target.startsWith(path.resolve(directory)+path.sep)||!types[path.extname(target)])return null;
  if(fs.existsSync(target)&&!fs.realpathSync(target).startsWith(fs.realpathSync(directory)+path.sep))return null;
  return target;
}
if(process.argv[1]&&path.resolve(process.argv[1])===path.join(root,'showcase/server.mjs')){
  const argument=name=>{const index=process.argv.indexOf(name);return index<0?null:process.argv[index+1];};
  const port=Number(argument('--port')??5180);if(!Number.isInteger(port)||port<1024||port>65535)throw new Error('Invalid local port');
  const host=argument('--host'),appearance=argument('--appearance');
  if(Boolean(host)!==Boolean(appearance))throw new Error('Provide both explicit consumer host and appearance directories');
  const options=host?{host:fs.realpathSync(host),appearance:fs.realpathSync(appearance)}:{};
  http.createServer((request,response)=>{
    response.setHeader('X-Content-Type-Options','nosniff');response.setHeader('Cache-Control','no-store');
    if(!['GET','HEAD'].includes(request.method)){response.writeHead(405);response.end();return;}
    const file=publicPath(request.url,options);
    if(!file||!fs.existsSync(file)||!fs.statSync(file).isFile()){response.writeHead(404);response.end('Not found');return;}
    response.setHeader('Content-Type',types[path.extname(file)]);response.writeHead(200);if(request.method==='HEAD')response.end();else fs.createReadStream(file).pipe(response);
  }).listen(port,'127.0.0.1',()=>console.log(`UI behavior preview: http://127.0.0.1:${port}; ${host?'explicit consumer-owned presentation':'interactive showcase; example appearance stays outside the public package'}`));
}
