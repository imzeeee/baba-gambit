import{createServer}from'node:http';
import{readFile,stat}from'node:fs/promises';
import{resolve,extname,sep}from'node:path';
import{fileURLToPath}from'node:url';

/** Loopback-only production fixture with the same repository subpath as Pages. */
const root=fileURLToPath(new URL('../../dist/',import.meta.url)),prefix='/baba-gambit/',port=Number(process.env.QA_PWA_PORT??4198);
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.webmanifest':'application/manifest+json; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpeg':'image/jpeg','.jpg':'image/jpeg','.woff2':'font/woff2','.wasm':'application/wasm'};
createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://127.0.0.1');if(!url.pathname.startsWith(prefix)){res.writeHead(404);res.end();return;}
  const pathname=decodeURIComponent(url.pathname.slice(prefix.length)),file=resolve(root,pathname||'index.html');
  if(file!==resolve(root)&&!file.startsWith(resolve(root)+sep)){res.writeHead(403);res.end();return;}
  let target=file;try{if((await stat(target)).isDirectory())target=resolve(target,'index.html');}catch{if(!extname(pathname))target=resolve(root,'index.html');else throw Error('not found');}
  const data=await readFile(target);res.writeHead(200,{'Content-Type':mime[extname(target)]??'application/octet-stream','Cache-Control':'no-cache'});res.end(data);
 }catch{res.writeHead(404);res.end();}
}).listen(port,'127.0.0.1',()=>console.log(`v4.8 QA production subpath: http://127.0.0.1:${port}${prefix}`));
