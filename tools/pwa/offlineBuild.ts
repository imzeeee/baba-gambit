import {createHash} from 'node:crypto';
import {readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {resolve,relative,sep} from 'node:path';
import type {Plugin} from 'vite';

export const PWA_VERSION='5.1.0';

// An incomplete map would otherwise look like a successful, offline-ready release.
export function assertOfflineEntries(entries: readonly { file: string; bytes: Uint8Array }[]) {
 const present = new Set(entries.filter(entry => entry.bytes.length > 0).map(entry => entry.file));
 for (const file of [
  'index.html', 'manifest.webmanifest', 'art/map/map-hotspots.json',
  'art/map/cold-storage-blueprint.svg', 'art/map/cold-storage-blueprint-compact.svg',
 ]) {
  if (!present.has(file)) throw Error(`Offline asset missing or empty: ${file}`);
 }
}

export function serviceWorkerSource(version:string,digest:string,files:readonly string[]):string{
 if(!/^\d+\.\d+\.\d+$/.test(version)||!/^[a-f0-9]{12,64}$/.test(digest))throw Error('Invalid offline release identity');
 if(files.some(file=>!file||file.startsWith('/')||file.split('/').includes('..')||/[?#\\]/.test(file)))throw Error('Offline assets must remain within the app scope');
 const assets=['./',...files.map(file=>'./'+file)];
 return `/* Baba Gambit offline release. Generated; no game/save data enters this worker. */
const VERSION=${JSON.stringify(version)},BUILD=${JSON.stringify(digest)};
const ASSETS=${JSON.stringify(assets)};
const ROOT=new URL('./',self.registration.scope),INDEX=new URL('./index.html',ROOT).href,READY=new URL('./__offline-release-ready',ROOT).href;
const PREFIX='baba-gambit-',SCOPE='-scope-'+encodeURIComponent(ROOT.pathname),CACHE=PREFIX+'v'+VERSION+'-'+BUILD+SCOPE;
const owned=name=>name.startsWith(PREFIX)&&name.endsWith(SCOPE);
const own=url=>url.origin===ROOT.origin&&url.pathname.startsWith(ROOT.pathname);
async function stored(request){
 const current=await caches.open(CACHE),hit=await current.match(request);if(hit)return hit;
 // A waiting release is already fully staged. Old clients may request its new hashed assets.
 for(const name of (await caches.keys()).filter(n=>owned(n)&&n!==CACHE).reverse()){
  const other=await caches.open(name);if(!await other.match(READY))continue;const found=await other.match(request);if(found)return found;
 }
}
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(CACHE);
 try{
  // Any failed asset rejects installation; never advertise a partial offline game pool.
  await cache.addAll(ASSETS.map(path=>new Request(new URL(path,ROOT),{cache:'reload'})));
  await cache.put(READY,new Response(JSON.stringify({version:VERSION,build:BUILD,assets:ASSETS.length}),{headers:{'Content-Type':'application/json'}}));
 }catch(error){await caches.delete(CACHE);throw error;}
 // Deliberately no skipWaiting: existing pages retain their matching lazy chunks.
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 // Natural activation happens after every page controlled by the previous worker has closed.
 for(const name of await caches.keys())if(owned(name)&&name!==CACHE)await caches.delete(name);
 await self.clients.claim();
})()));
self.addEventListener('message',event=>{if(event.data?.type==='OFFLINE_STATUS')event.source?.postMessage({type:'OFFLINE_STATUS',version:VERSION,build:BUILD,cache:CACHE,assets:ASSETS.length});});
self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url);if(request.method!=='GET'||!own(url))return;
 if(request.mode==='navigate'){
  event.respondWith((async()=>{
   try{
    const response=await fetch(new Request(request,{cache:'no-store'}));
    if(!response.ok)throw Error('Navigation unavailable');
    const html=await response.clone().text(),references=[...new Set(html.match(/assets\\/[A-Za-z0-9_.-]+\\.(?:js|css)/g)??[])];
    // A newer online document must not replace the working offline entry until that whole release is staged.
    for(const name of (await caches.keys()).filter(owned)){const cache=await caches.open(name);if(!await cache.match(READY))continue;
     if(references.length&&(await Promise.all(references.map(file=>cache.match(new URL('./'+file,ROOT).href)))).every(Boolean)){
      await(await caches.open(CACHE)).put(INDEX,response.clone());break;
     }
    }
    return response;
   }catch{const response=await stored(INDEX);return response??new Response('Offline files are not ready.',{status:503,headers:{'Content-Type':'text/plain;charset=utf-8'}});}
  })());return;
 }
 const known=ASSETS.some(path=>new URL(path,ROOT).href===url.href);
 const hashed=/\\/assets\\/[^/]+-[A-Za-z0-9_-]+\\.(?:js|css)$/.test(url.pathname);
 if(!known&&!hashed)return;
 event.respondWith((async()=>{
  const hit=await stored(request);if(hit)return hit;
  const response=await fetch(request);if(response.ok){const cache=await caches.open(CACHE);await cache.put(request,response.clone());}return response;
 })());
});
`;
}

/** Runs after Vite has copied public/ and written every lazy chunk.
 * Includes existing ./art/title/ and ./art/story/ files; reserved but absent art
 * never becomes a speculative cache request that could reject installation.
 */
export function offlineBuildPlugin():Plugin{
 let outDir='dist',enabled=false;
 return {name:'baba-offline-build',apply:'build',configResolved(config){outDir=resolve(config.root,config.build.outDir);enabled=!config.build.ssr;},closeBundle(){
  if(!enabled)return;
  const scan=(dir:string):string[]=>readdirSync(dir,{withFileTypes:true}).flatMap(entry=>entry.isDirectory()?scan(resolve(dir,entry.name)):[resolve(dir,entry.name)]);
  const absolute=scan(outDir).filter(file=>!['sw.js','pwa-build.json'].includes(relative(outDir,file))&&!file.endsWith('.map'));
  const entries=absolute.map(file=>({file:relative(outDir,file).split(sep).join('/'),bytes:readFileSync(file)})).sort((a,b)=>a.file.localeCompare(b.file,'en'));
  const version=JSON.parse(readFileSync(resolve('package.json'),'utf8')).version as string;
  if(version!==PWA_VERSION)throw Error(`Offline release expects ${PWA_VERSION}, found ${version}`);
  assertOfflineEntries(entries);
  const digest=createHash('sha256');for(const entry of entries){digest.update(entry.file+'\0'+entry.bytes.length+'\0');digest.update(entry.bytes);}const build=digest.digest('hex').slice(0,16);
  writeFileSync(resolve(outDir,'sw.js'),serviceWorkerSource(version,build,entries.map(e=>e.file)));
  writeFileSync(resolve(outDir,'pwa-build.json'),JSON.stringify({version,build,cache:`baba-gambit-v${version}-${build}`,files:entries.map(e=>({file:e.file,bytes:e.bytes.length})),totalBytes:entries.reduce((n,e)=>n+e.bytes.length,0),update:'network-first navigation; complete waiting release; natural activation only'},null,2));
 }};
}
