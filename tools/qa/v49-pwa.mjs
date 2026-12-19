import{existsSync,mkdirSync,readFileSync,writeFileSync}from'node:fs';
import{headlessClient,pause}from'./headless-client.mjs';
const root=new URL('../../artifacts/v4.9-qa/',import.meta.url),base=process.env.QA_PWA_BASE_URL??'http://127.0.0.1:4199/baba-gambit/';mkdirSync(root,{recursive:true});
const {fixtures}=JSON.parse(readFileSync(new URL('fixtures.json',root),'utf8'));
const graph=JSON.parse(readFileSync(new URL('chunks.json',root),'utf8'));
// Vite removes pure-CSS JavaScript proxy chunks after generateBundle; they are
// present in our dependency audit but never exist as downloadable JS files.
const dist=new URL('../../dist/',import.meta.url),emittedGraph=graph.filter(chunk=>existsSync(new URL(chunk.file,dist))),cssProxies=graph.filter(chunk=>!existsSync(new URL(chunk.file,dist)));
if(cssProxies.some(chunk=>!chunk.modules.length||!chunk.modules.every(file=>file.endsWith('.css'))))throw Error('Non-CSS runtime chunk missing from final dist');
const source=readFileSync(new URL('../../src/v40/catalog.ts',import.meta.url),'utf8');
const games=[...source.matchAll(/^\s*\['([^']+)','([^']+)','(main|knockout)'[^\n]*?import\('\.\.\/minigames\/([^/]+)\//gm)].map(m=>({id:m[1],name:m[2],kind:m[3],folder:m[4]}));
const gameChunks=games.map(game=>({...game,files:emittedGraph.filter(c=>c.modules.some(m=>m.replaceAll('\\','/').includes('/src/minigames/'+game.folder+'/'))).map(c=>c.file)}));
const report={version:'4.9.0',headless:true,isolatedStorage:true,base,scope:'Dedicated QA opt-in production service worker under a GitHub Pages-style subpath; real offline reload and never-played practice imports, not a natural whole-season completion.',checks:[],files:[],games:[],failures:[],consoleErrors:[]};let b;
report.cssProxies=cssProxies.map(({file,modules})=>({file,modules}));
const j=JSON.stringify;
try{
 b=await headlessClient(new URL('pwa-browser/',root),Number(process.env.QA_PORT??10589));const{ev,send,wait,press,click,key,viewport,screenshot}=b;
 const check=async(name,expr)=>{const ok=Boolean(await ev(`(async()=>(${expr}))()`));report.checks.push({name,ok});if(!ok)throw Error(name);};
 const navigate=async query=>{await send('Page.navigate',{url:new URL(query,base).href});await wait('!!document.querySelector(".v33-title-screen")');};
 const manuals=()=>ev(`JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem('black-box-protocol-saves-v2')).slots).filter(([id])=>id!=='autosave')))`);
 await send('Network.enable');await send('Storage.clearDataForOrigin',{origin:new URL(base).origin,storageTypes:'all'});await viewport(1280,800);
 await navigate('?qa=1');await pause(200);await check('ordinary isolated qa does not register SW','(await navigator.serviceWorker.getRegistrations()).length===0');
 await ev(`localStorage.clear();for(const[k,v]of Object.entries(${j(fixtures.fresh.data)}))localStorage.setItem(k,v)`);
 await navigate('?qaPwa=1&debug=1');const saved=await manuals();
 await wait('!!navigator.serviceWorker.controller');
 await check('real production worker activated under repository scope',`(await navigator.serviceWorker.ready).scope===${j(base)}&&navigator.serviceWorker.controller.scriptURL===${j(new URL('sw.js',base).href)}`);
 const build=await ev(`(async()=>{const r=await fetch('./pwa-build.json');if(r.status!==200)throw Error('Offline build manifest unavailable');return r.json();})()`);report.build={version:build.version,build:build.build,totalBytes:build.totalBytes,fileCount:build.files.length};
 const storyFiles=build.files.filter(file=>/^art\/story\/story_(?:0[1-9]|10)\.jpe?g$/.test(file.file));report.storyAssets=storyFiles;
 await check('all ten provided story images belong to the exact cache manifest',`${j(storyFiles)}.length===10&&new Set(${j(storyFiles)}.map(f=>f.file.match(/story_(\\d+)/)[1])).size===10`);
 const onlineStory=await ev(`Promise.all(${j(storyFiles)}.map(async file=>{const r=await fetch(new URL('./'+file.file,location.href));return{file:file.file,status:r.status,bytes:(await r.arrayBuffer()).byteLength,expected:file.bytes};}))`);report.storyOnline=onlineStory;
 await check('all ten production story endpoints return complete HTTP 200 bytes',`${j(onlineStory)}.every(f=>f.status===200&&f.bytes===f.expected)`);

 await check('current worker release has v4.9 cache plus scope suffix',`(await caches.keys()).some(k=>k.startsWith('baba-gambit-v4.9.0-${build.build}-scope-')&&k.endsWith(encodeURIComponent('/baba-gambit/')))`);
 const manifest=await ev(`(async()=>{const r=await fetch('./manifest.webmanifest');return{status:r.status,type:r.headers.get('content-type'),data:await r.json()};})()`);
 report.manifest=manifest;await check('manifest relative entry and warm standalone contract',`${j(manifest.status)}===200&&${j(manifest.data.start_url)}==='./'&&${j(manifest.data.scope)}==='./'&&${j(manifest.data.display)}==='standalone'&&${j(manifest.data.theme_color)}==='#F5EDE0'`);
 const icons=await ev(`Promise.all(${j([['icon-192.png',192],['icon-512.png',512],['icon-maskable-512.png',512],['apple-touch-icon.png',180]])}.map(async([file,size])=>{const r=await fetch('./icons/'+file),a=new Uint8Array(await r.arrayBuffer()),v=new DataView(a.buffer);return{file,status:r.status,type:r.headers.get('content-type'),width:v.getUint32(16),height:v.getUint32(20),png:a[1]===80&&a[2]===78&&a[3]===71,expected:size};}))`);report.icons=icons;await check('all install icon endpoints are valid dimensioned PNG200',`${j(icons)}.every(i=>i.status===200&&i.png&&i.width===i.expected&&i.height===i.expected)`);
 await check('complete precise resource cache exists before reporting ready',`(async()=>{const names=await caches.keys(),key=names.find(k=>k.includes(${j(build.build)})&&k.endsWith(encodeURIComponent('/baba-gambit/')));const c=await caches.open(key);return!!await c.match(new URL('./__offline-release-ready',location.href).href)&&(await Promise.all(${j(build.files)}.map(f=>c.match(new URL('./'+f.file,location.href).href)))).every(Boolean);})()`);
 await check('all sixty game runtime directories map into precached lazy chunks',`${j(gameChunks)}.length===60&&${j(gameChunks)}.every(g=>g.files.length>0&&g.files.every(file=>${j(build.files.map(f=>f.file))}.includes(file)))`);
 // The unlocked practice route is a normal in-app action, isolated from all manual slots.
 await press('[aria-label="DEBUG 控制台"]');await wait('!!document.querySelector("[data-debug-action=TOGGLE_PURE]")');await press('[data-debug-hide]');
 await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
 await send('Page.reload');await wait('!!document.querySelector(".v33-title-screen")');await check('offline reload restores app without network','navigator.onLine===false&&!!document.querySelector("[data-title-action=new]")');
 await wait('!!document.querySelector(".v33-title-art[data-title-art=pixel][data-pixel-ready=true] > img.v48-title-pixel")');
 await check('new title loads sharply from the offline art cache',`(()=>{const n=document.querySelector('.v33-title-art[data-title-art=pixel][data-pixel-ready=true] > img.v48-title-pixel');return(n.complete===undefined||n.complete&&n.naturalWidth>0)&&getComputedStyle(n).imageRendering==='pixelated';})()`);
 await check('active pixel cover is part of the exact version resource manifest',`${j(build.files.map(f=>f.file))}.some(f=>f==='art/cover.jpeg')`);
 await screenshot('offline-pixel-title');
 // Read the actual story overlays while the network is disabled; originals and view chunks both come from this release cache.
 const storyChapters=[['prologue',['prologue_fall','prologue_coldroom']],['first_blood',['intermission_first_blood']],['mid_pressure',['intermission_mid_pressure']],['final_eve',['intermission_final_eve']],['victory',['ending_false_victory','ending_michelin','ending_solanine','ending_dealer']],['eliminated',['ending_eliminated']]];
 report.storyScenes=[];
 for(const [node,ids]of storyChapters){
  for(const type of ['keyDown','keyUp'])await send('Input.dispatchKeyEvent',{type,key:'D',code:'KeyD',windowsVirtualKeyCode:68,modifiers:9});
  await wait('!!document.querySelector("[data-debug-potato=prologue]")');await press(`[data-debug-potato="${node}"]`);
  for(const scene of ids){
   await wait(`document.querySelector('[data-potato-scene]')?.dataset.potatoScene===${j(scene)}`);
   await wait(`document.querySelector('[data-story-art="${scene}"] image[data-story-pixel]')?.dataset.pixelReady==='true'`);
   const receipt=await ev(`(()=>{const svg=document.querySelector('[data-story-art="${scene}"]'),image=svg.querySelector('image[data-story-pixel]');return{scene:svg.dataset.storyArt,source:new URL(image.href.baseVal,document.baseURI).href,ready:image.dataset.pixelReady==='true',fallbackHidden:getComputedStyle(svg.querySelector('[data-story-native-fallback]')).visibility==='hidden',offline:!navigator.onLine};})()`);report.storyScenes.push(receipt);
   await check('actual story image renders offline without native fallback '+scene,`${j(receipt)}.ready&&${j(receipt)}.fallbackHidden&&${j(receipt)}.offline`);
   if(scene==='intermission_final_eve')await screenshot('offline-story_05-dynamic');await key('Escape');
  }
  await wait('!document.querySelector(".potato-story-overlay")');
 }
 await check('ten offline story previews keep all manual slots byte-identical',`${j(saved)}===${j(await manuals())}`);

 await press('[data-title-action=continue]');await wait('!!document.querySelector("[data-coldroom-explore]")');
 await wait('document.querySelector("[data-pixel-canvas]")?.dataset.assetsLoaded==="23"');await check('new coldroom lazy renderer executes fully offline','navigator.onLine===false&&document.querySelector("[data-pixel-canvas]")?.dataset.assetsLoaded==="23"');
 for(const id of ['eCard','buckshotRoulette','blindAuction']){
  const game=games.find(g=>g.id===id);await navigate('?qaPwa=1');await press('[data-title-action=modes]');await click('全游戏练习室');await wait('!!document.querySelector(".v2-practice-games")');await click('练习《'+game.name+'》');await wait('!!document.querySelector(".battle-frame")');
  await check('never-played '+id+' runtime executes completely offline',`document.querySelector('.battle-frame').dataset.game===${j(id)}||document.querySelector('.battle-frame').textContent.includes(${j(game.name)})`);
  if(id==='blindAuction'){
   await click('公开表态，进入暗拍');await click('出价 0');await click('锁定暗标，等待揭晓');await pause(100);if(await ev('!!document.querySelector(".reveal-curtain")'))await key('Escape');await wait('!!document.querySelector(".round-recap-bar")');await check('ordinary utility round really settled offline','!!document.querySelector(".round-recap-bar")');await check('real completed main round earns first-checkin through public receipt',`!!JSON.parse(localStorage.getItem('black-box-coldroom-stickers-v1')).unlocked.first_checkin`);
  }
  await screenshot('offline-'+id);report.games.push({id,name:game.name,kind:game.kind,offline:true});await check(id+' manual slots byte-identical',`${j(saved)}===${j(await manuals())}`);
 }
 await navigate('?qaPwa=1');
 await wait('document.querySelector("img.v48-title-pixel")?.complete');
 await check('new full-bleed cover decodes offline',`document.querySelector('img.v48-title-pixel').currentSrc.includes('/art/cover.jpeg')&&document.querySelector('img.v48-title-pixel').naturalWidth>0`);
 await check('display font really loads with network disabled',`(await document.fonts.load('18px "Coldroom Display"','特级食材筛选室')).length>0`);
 if(await ev('!!document.querySelector(".global-debug-panel")'))await press('[aria-label="DEBUG 控制台"]');
 await press('[data-title-action=new]');await wait('!!document.querySelector(".v49-origin-dossier")');
 for(const [id,n]of [['forensic_auditor','01'],['debt_broker','02'],['insolvency_risk','03']]){
  await press(`[data-background-id=${id}]`);
  await wait(`document.querySelector('.coldroom-dossier-potato img')?.currentSrc.includes('origin_${n}.jpeg')`);
  await check('origin '+n+' decodes offline',`document.querySelector('.coldroom-dossier-potato img').complete&&document.querySelector('.coldroom-dossier-potato img').naturalWidth>0`);
 }
 await check('all cover, origin and local font source files are cached',`${j(build.files.map(f=>f.file))}.filter(f=>['art/cover.jpeg','art/origins/origin_01.jpeg','art/origins/origin_02.jpeg','art/origins/origin_03.jpeg','fonts/coldroom-display.woff2'].includes(f)).length===5`);
 // Fetch exact bytes for all emitted resources, including the never-requested CFR and ISMCTS tables.
 const resources=await ev(`Promise.all(${j(build.files)}.map(async f=>{const r=await fetch(new URL('./'+f.file,${j(base)}).href),buffer=await r.arrayBuffer();return{file:f.file,status:r.status,bytes:buffer.byteLength,expected:f.bytes};}))`);report.files=resources;
 await check('all built app resources are readable byte-for-byte with network disabled',`${j(resources)}.every(r=>r.status===200&&r.bytes===r.expected)`);
 const modules=[...new Set(gameChunks.flatMap(g=>g.files))];const imports=await ev(`Promise.all(${j(modules)}.map(async file=>{await import(new URL('./'+file,${j(base)}).href);return file;}))`);report.importedGameChunks=imports;
 await check('all 60 mapped game runtime chunks can execute their offline module graph',`${j(imports)}.length===${modules.length}`);
 await check('offline execution still preserves all manual slots',`${j(saved)}===${j(await manuals())}`);
 await send('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});
 await pause(250);
}catch(error){report.failures.push({name:'pwa-suite',error:String(error.stack??error)});if(b)await b.screenshot('pwa-failure').catch(()=>{});}
finally{if(b){report.consoleErrors=[...b.errors];b.close();}report.ok=!report.failures.length&&!report.consoleErrors.length&&report.checks.every(c=>c.ok);writeFileSync(new URL('pwa-browser-report.json',root),j(report,null,2));console.log(j({ok:report.ok,checks:report.checks.length,files:report.files.length,games:report.games.length,failures:report.failures,consoleErrors:report.consoleErrors}));if(!report.ok)process.exitCode=1;}
