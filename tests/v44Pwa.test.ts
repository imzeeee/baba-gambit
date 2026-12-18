import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {serviceWorkerSource,PWA_VERSION} from '../tools/pwa/offlineBuild';
import {shouldRegisterPwa} from '../src/pwa/register';
import {attachInstallEvents,getPwaState,requestInstall,setOfflineStatus,subscribePwa} from '../src/pwa/installState';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import InstallControl,{InstallControlView} from '../src/pwa/InstallControl';

const ROOT='https://example.test/baba-gambit/',SCOPE='-scope-'+encodeURIComponent('/baba-gambit/'),oldFiles=['index.html','assets/entry-old.js','assets/plugin-old.js','manifest.webmanifest','icons/icon-192.png'];
const html=(version='old')=>`<html><script type="module" src="./assets/entry-${version}.js"></script></html>`;
type RequestLike={url:string;method:string;mode:string;cache?:string};
class TestRequest implements RequestLike{url:string;method:string;mode:string;cache?:string;constructor(input:string|URL|RequestLike,options:Partial<RequestLike>={}){this.url=typeof input==='object'&&'url'in input?input.url:String(input);this.method=options.method??(typeof input==='object'&&'method'in input?input.method:'GET');this.mode=options.mode??(typeof input==='object'&&'mode'in input?input.mode:'cors');this.cache=options.cache;}}
function worker(digest='1111111111111111',files=oldFiles){
 const scope=new Map<string,Map<string,Response>>(),listeners=new Map<string,(event:unknown)=>void>();let online=true,failPath='',claims=0,calls:string[]=[];
 const responses=new Map<string,string>();for(const file of files)responses.set(new URL(file,ROOT).href,file==='index.html'?html():`contents:${file}`);responses.set(ROOT,html());
 const key=(r:string|RequestLike|URL)=>typeof r==='object'&&'url'in r?r.url:String(r);
 const fetcher=async(request:string|RequestLike)=>{const url=key(request);calls.push(url);if(!online)throw Error('offline');return new Response(responses.get(url)??'missing',{status:url.includes(failPath)&&failPath||!responses.has(url)?404:200});};
 const caches={async keys(){return [...scope.keys()];},async delete(name:string){return scope.delete(name);},async open(name:string){let entries=scope.get(name);if(!entries){entries=new Map();scope.set(name,entries);}return{
  async match(request:string|RequestLike){return entries!.get(key(request))?.clone();},async put(request:string|RequestLike,response:Response){entries!.set(key(request),response.clone());},
  async addAll(requests:RequestLike[]){const results=await Promise.all(requests.map(async request=>{const response=await fetcher(request);if(!response.ok)throw Error('asset failure');return[request.url,response]as const;}));for(const[url,response]of results)entries!.set(url,response.clone());},
 };}};
 const context=vm.createContext({URL,Request:TestRequest,Response,caches,fetch:fetcher,self:{registration:{scope:ROOT},clients:{async claim(){claims++;}},addEventListener:(name:string,callback:(event:unknown)=>void)=>listeners.set(name,callback)}});
 vm.runInContext(serviceWorkerSource('4.4.0',digest,files),context);
 const dispatch=async(name:string,request?:RequestLike)=>{let result:Promise<Response>|undefined,waiting:Promise<unknown>[]=[];listeners.get(name)?.({request,waitUntil:(promise:Promise<unknown>)=>waiting.push(promise),respondWith:(promise:Promise<Response>)=>{result=promise;}});await Promise.all(waiting);return result?await result:undefined;};
 return{scope,listeners,responses,caches,dispatch,get calls(){return calls;},clearCalls(){calls=[];},offline(){online=false;},online(){online=true;},fail(path:string){failPath=path;},get claims(){return claims;},name:`baba-gambit-v4.4.0-${digest}${SCOPE}`};
}

test('manifest installation identity and relative paths are correct for any GitHub Pages repository',()=>{
 const manifest=JSON.parse(readFileSync('public/manifest.webmanifest','utf8'));assert.equal(manifest.name,'特级食材筛选室 · 巴巴博弈');assert.equal(manifest.short_name,'食材筛选室');assert.equal(manifest.start_url,'./');assert.equal(manifest.scope,'./');assert.equal(manifest.id,'./');assert.equal(manifest.display,'standalone');assert.equal(manifest.theme_color,'#F5EDE0');assert.equal(manifest.background_color,'#F5EDE0');
 for(const base of [ROOT,'https://example.test/any/deeper/repo/'])for(const field of ['start_url','scope','id'])assert.equal(new URL(manifest[field],base).href,base);
 for(const icon of manifest.icons)assert.ok(icon.src.startsWith('./icons/'));
});
test('all native potato icons are real PNGs with locked install dimensions and maskable purpose',()=>{
 for(const[file,size]of [['icon-192.png',192],['icon-512.png',512],['icon-maskable-512.png',512],['apple-touch-icon.png',180]]as const){const png=readFileSync('public/icons/'+file);assert.equal(png.subarray(1,4).toString(),'PNG');assert.equal(png.readUInt32BE(16),size);assert.equal(png.readUInt32BE(20),size);assert.ok(png.length>1000);}
 assert.equal(JSON.parse(readFileSync('public/manifest.webmanifest','utf8')).icons.find((i:{purpose:string})=>i.purpose==='maskable').sizes,'512x512');
 const svg=readFileSync('public/favicon.svg','utf8');assert.match(svg,/viewBox="0 0 512 512"/);assert.match(svg,/data-food-number="09"/);assert.match(svg,/NO\.09/);assert.doesNotMatch(svg,/<image|(?:href|src)="https?:|feGaussianBlur/);
});
test('HTML PWA entry uses only relative manifest, favicon and Apple icon links with warm theme',()=>{
 const htmlSource=readFileSync('index.html','utf8');assert.match(htmlSource,/name="theme-color" content="#F5EDE0"/);for(const path of ['./manifest.webmanifest','./icons/apple-touch-icon.png','./favicon.svg'])assert.ok(htmlSource.includes(`href="${path}"`));assert.match(htmlSource,/apple-mobile-web-app-capable/);
});
test('development, ordinary headless and qa routes never register a worker; dedicated isolated PWA QA can',()=>{
 for(const url of [ROOT,ROOT+'?qa=1',ROOT+'#/?qa=1',ROOT+'?qaPwa=1'])assert.equal(shouldRegisterPwa({production:false,url}),false);
 assert.equal(shouldRegisterPwa({production:true,url:ROOT}),true);assert.equal(shouldRegisterPwa({production:true,url:ROOT,webdriver:true}),false);
 for(const url of [ROOT+'?qa=1',ROOT+'#/?qa=1'])assert.equal(shouldRegisterPwa({production:true,url}),false);
 for(const url of [ROOT+'?qaPwa=1',ROOT+'#/?qaPwa=1'])assert.equal(shouldRegisterPwa({production:true,url,webdriver:true}),true);
 assert.equal(shouldRegisterPwa({production:true,url:'malformed'}),false);
});
test('worker export is deterministic, build-version scoped, parseable JS and rejects escaping file paths',()=>{
 assert.equal(PWA_VERSION,'4.8.0');const source=serviceWorkerSource('4.4.0','1234567890abcdef',oldFiles);assert.equal(source,serviceWorkerSource('4.4.0','1234567890abcdef',oldFiles));new vm.Script(source);
 assert.match(source,/baba-gambit-/);assert.match(source,/no-store/);assert.match(source,/clients\.claim/);assert.doesNotMatch(source,/self\.skipWaiting\s*\(|localStorage|indexedDB|Math\.random/);
 for(const file of ['../outside.js','/root.js','asset.js?bad','asset#bad','dir\\file.js'])assert.throws(()=>serviceWorkerSource('4.4.0','1234567890abcdef',[file]));
 assert.throws(()=>serviceWorkerSource('not-version','1234567890abcdef',[]));assert.throws(()=>serviceWorkerSource('4.4.0','x1234567890abcdefx',[]));
});
test('atomic install stages every lazy game asset and only advertises ready after all have succeeded',async()=>{
 const w=worker();await w.dispatch('install');assert.equal(w.scope.get(w.name)!.size,oldFiles.length+2);for(const file of oldFiles)assert.ok(w.scope.get(w.name)!.has(new URL(file,ROOT).href));assert.ok(w.scope.get(w.name)!.has(ROOT+'__offline-release-ready'));
});
test('a missing lazy game chunk rejects installation and removes the incomplete new cache only',async()=>{
 const w=worker();await w.caches.open('other-app-progress');w.fail('plugin-old.js');await assert.rejects(w.dispatch('install'));assert.equal(w.scope.has(w.name),false);assert.equal(w.scope.has('other-app-progress'),true);
});
test('content-hashed game JS is cache-first and remains usable with no network',async()=>{
 const w=worker();await w.dispatch('install');w.offline();w.clearCalls();const response=await w.dispatch('fetch',new TestRequest(ROOT+'assets/plugin-old.js'));assert.equal(await response!.text(),'contents:assets/plugin-old.js');assert.equal(w.calls.length,0);
});
test('navigation is network-first and exact cached entry restores offline with any debug/query route',async()=>{
 const w=worker();await w.dispatch('install');w.responses.set(ROOT+'?debug=1',html());const online=await w.dispatch('fetch',new TestRequest(ROOT+'?debug=1',{mode:'navigate'}));assert.equal(await online!.text(),html());assert.ok(w.calls.includes(ROOT+'?debug=1'));w.offline();const offline=await w.dispatch('fetch',new TestRequest(ROOT+'?debug=1',{mode:'navigate'}));assert.equal(await offline!.text(),html());
});
test('new online index does not poison working offline entry until its full hashed release exists',async()=>{
 const w=worker();await w.dispatch('install');w.responses.set(ROOT,html('new'));assert.equal(await(await w.dispatch('fetch',new TestRequest(ROOT,{mode:'navigate'})))!.text(),html('new'));w.offline();assert.equal(await(await w.dispatch('fetch',new TestRequest(ROOT,{mode:'navigate'})))!.text(),html());
});
test('old worker serves a fully ready waiting release without activating or deleting old client chunks',async()=>{
 const w=worker();await w.dispatch('install');const next=await w.caches.open('baba-gambit-v4.5.0-ready'+SCOPE);await next.put(ROOT+'assets/entry-new.js',new Response('new entry'));await next.put(ROOT+'assets/plugin-new.js',new Response('new lazy'));await next.put(ROOT+'__offline-release-ready',new Response('ready'));
 w.responses.set(ROOT,html('new'));await w.dispatch('fetch',new TestRequest(ROOT,{mode:'navigate'}));w.offline();assert.equal(await(await w.dispatch('fetch',new TestRequest(ROOT,{mode:'navigate'})))!.text(),html('new'));assert.equal(await(await w.dispatch('fetch',new TestRequest(ROOT+'assets/plugin-new.js')))!.text(),'new lazy');assert.equal(await(await w.dispatch('fetch',new TestRequest(ROOT+'assets/plugin-old.js')))!.text(),'contents:assets/plugin-old.js');assert.equal(w.scope.size,2);
});
test('partial waiting cache is never used for an offline navigation or a game module',async()=>{
 const w=worker();await w.dispatch('install');const partial=await w.caches.open('baba-gambit-v4.5.0-partial'+SCOPE);await partial.put(ROOT+'assets/entry-new.js',new Response('partial'));w.responses.set(ROOT,html('new'));await w.dispatch('fetch',new TestRequest(ROOT,{mode:'navigate'}));w.offline();assert.equal(await(await w.dispatch('fetch',new TestRequest(ROOT,{mode:'navigate'})))!.text(),html());await assert.rejects(w.dispatch('fetch',new TestRequest(ROOT+'assets/entry-new.js')));
});
test('natural activation cleans only older app namespaces and claims first-install clients',async()=>{
 const w=worker();await w.dispatch('install');const otherScope='baba-gambit-v4.4.0-copy-scope-%2Fanother-repo%2F';for(const name of ['baba-gambit-v4.3.0-old'+SCOPE,'baba-gambit-v4.4.0-otherdigest'+SCOPE,'another-site',otherScope])await w.caches.open(name);await w.dispatch('activate');assert.deepEqual(await w.caches.keys(),[w.name,'another-site',otherScope]);assert.equal(w.claims,1);
});
test('worker never handles writes, external origins, other repository scopes or unrelated API data',async()=>{
 const w=worker();await w.dispatch('install');w.clearCalls();for(const request of [new TestRequest(ROOT+'save',{method:'POST'}),new TestRequest('https://another.test/file.js'),new TestRequest('https://example.test/another-repo/index.html'),new TestRequest(ROOT+'api/state')])assert.equal(await w.dispatch('fetch',request),undefined);assert.equal(w.calls.length,0);
});
test('install button is absent without a supported prompt; status remains quiet and SSR-safe',()=>{
 assert.equal(renderToStaticMarkup(createElement(InstallControl)), '');setOfflineStatus('ready');assert.match(renderToStaticMarkup(createElement(InstallControlView,{showStatus:true,state:getPwaState()})),/离线牌桌已就绪/);assert.equal(renderToStaticMarkup(createElement(InstallControl)), '');
});
test('install prompt is deferred until explicit click, single-use, and appinstalled hides controls',async()=>{
 const old=Object.getOwnPropertyDescriptor(globalThis,'window'),target=new EventTarget(),mock=Object.assign(target,{matchMedia:()=>({matches:false}),navigator:{standalone:false}});Object.defineProperty(globalThis,'window',{value:mock,configurable:true});let invoked=0,updates=0;const unsubscribe=subscribePwa(()=>updates++);
 try{attachInstallEvents();attachInstallEvents();const prompt=new Event('beforeinstallprompt',{cancelable:true});Object.assign(prompt,{prompt:async()=>{invoked++;},userChoice:Promise.resolve({outcome:'accepted',platform:'web'})});mock.dispatchEvent(prompt);assert.equal(prompt.defaultPrevented,true);assert.equal(invoked,0);assert.equal(getPwaState().canInstall,true);assert.match(renderToStaticMarkup(createElement(InstallControlView,{state:getPwaState()})),/安装离线应用/);assert.equal(await requestInstall(),true);assert.equal(invoked,1);assert.equal(await requestInstall(),false);mock.dispatchEvent(new Event('appinstalled'));assert.equal(getPwaState().standalone,true);assert.equal(getPwaState().canInstall,false);assert.ok(updates>2);
 }finally{unsubscribe();if(old)Object.defineProperty(globalThis,'window',old);else Reflect.deleteProperty(globalThis,'window');}
});
