import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {headlessClient,pause} from './headless-client.mjs';

const root=new URL('../../artifacts/v4.7-qa/',import.meta.url),base=process.env.QA_BASE_URL??'http://127.0.0.1:4173/',j=JSON.stringify;
mkdirSync(root,{recursive:true});
const {fixtures,keys,world,secrets}=JSON.parse(readFileSync(new URL('fixtures.json',root),'utf8'));
const build=JSON.parse(readFileSync(new URL('../../dist/pwa-build.json',import.meta.url),'utf8'));
const only=process.argv.find(arg=>arg.startsWith('--viewport='))?.slice(11);
const onlyScenario=process.argv.find(arg=>arg.startsWith('--scenario='))?.slice(11);
const sizes=[[1280,720],[1280,800],[1440,900],[320,844],[390,844]].filter(([w,h])=>!only||only===`${w}x${h}`);
const report={version:'4.7.0',artifactBuild:build.build,base,headless:true,isolatedStorage:true,
 scope:'Official four-slot scene checkpoints in a dedicated headless profile. Native CDP input, public DOM and localStorage observations only; no browser-side business-store calls. Constructed late-stage checkpoints do not represent natural complete seasons.',
 checks:[],layouts:[],movement:[],actions:[],storage:[],failures:[],consoleErrors:[]};
 let b;

/** Map-world cropping is deliberate on phones. Audit printed map labels in their
 * authored world bounds, and every HTML/panel SVG label against actual clips. */
function inspectSurface(selector){
 const scope=document.querySelector(selector),issues=[],d=document.documentElement;
 if(d.scrollWidth>innerWidth+1)issues.push('document horizontal overflow');
 if(innerWidth>=1000&&d.scrollHeight>innerHeight+1)issues.push('desktop whole-page scrolling');
 if(!scope)return{issues:[...issues,'missing surface '+selector]};
 let html=0,svg=0,controls=0,worldLabels=0;
 const out=(r,q,axis)=>axis==='x'?r.left<q.left-1||r.right>q.right+1:r.top<q.top-1||r.bottom>q.bottom+1;
 for(const n of [scope,...scope.querySelectorAll('*')]){
  if(!n.getClientRects().length||n.closest('[hidden],[aria-hidden="true"],defs'))continue;
  let hidden=false;for(let p=n;p&&scope.contains(p);p=p.parentElement){const s=getComputedStyle(p);if(s.display==='none'||s.visibility==='hidden'||Number(s.opacity)===0){hidden=true;break;}if(p.tagName==='DETAILS'&&!p.open&&!p.querySelector(':scope>summary')?.contains(n)){hidden=true;break;}}if(hidden)continue;
  const map=n.closest('[data-coldroom-map]');
  if(map){
   if(n.tagName.toLowerCase()==='text'){
    worldLabels++;const box=n.getBBox(),m=n.getScreenCTM(),root=map.getScreenCTM();if(m&&root){const transform=root.inverse().multiply(m),points=[[box.x,box.y],[box.x+box.width,box.y+box.height]].map(([x,y])=>new DOMPoint(x,y).matrixTransform(transform));if(points.some(p=>p.x< -1||p.y< -1||p.x>1201||p.y>761))issues.push('map label outside authored world '+n.textContent.trim());}
   }continue;
  }
  const s=getComputedStyle(n),r=n.getBoundingClientRect();
  if(n.namespaceURI==='http://www.w3.org/1999/xhtml'){
   if(['OPTION','SCRIPT','STYLE'].includes(n.tagName))continue;
   const texts=[...n.childNodes].filter(t=>t.nodeType===3&&t.textContent.trim());html+=texts.length;
   if(texts.length&&(/hidden|clip/.test(s.overflowX)&&n.scrollWidth>n.clientWidth+1||/hidden|clip/.test(s.overflowY)&&n.scrollHeight>n.clientHeight+1))issues.push('clipped HTML '+n.textContent.trim().slice(0,50));
   for(const text of texts){const range=document.createRange();range.selectNodeContents(text);for(const tr of range.getClientRects()){
    let readerY=false;for(let p=n;p;p=p.parentElement){const ps=getComputedStyle(p),q=p.getBoundingClientRect();if(/auto|scroll/.test(ps.overflowY)&&p.scrollHeight>p.clientHeight+1)readerY=true;
     if(/hidden|clip/.test(ps.overflowX)&&out(tr,q,'x')||!readerY&&/hidden|clip/.test(ps.overflowY)&&out(tr,q,'y')){issues.push('text outside clip '+text.textContent.trim().slice(0,50));break;}}
   }}
   if(n.tagName==='BUTTON'&&!n.disabled&&r.width&&r.height&&r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight){
    const x=r.x+r.width/2,y=r.y+r.height/2;let clipped=false;for(let p=n.parentElement;p;p=p.parentElement){const ps=getComputedStyle(p),q=p.getBoundingClientRect();if(/auto|scroll|hidden|clip/.test(ps.overflowY)&&(y<q.top||y>q.bottom)||/auto|scroll|hidden|clip/.test(ps.overflowX)&&(x<q.left||x>q.right)){clipped=true;break;}}
    if(!clipped){controls++;const hit=document.elementFromPoint(x,y);if(!hit||!n.contains(hit))issues.push('blocked button '+n.textContent.trim().slice(0,50));}
   }
  }else if(n.tagName.toLowerCase()==='text'){
   svg++;const q=n.ownerSVGElement?.getBoundingClientRect();if(q&&(out(r,q,'x')||out(r,q,'y')))issues.push('clipped panel SVG '+n.textContent.trim().slice(0,50));
  }
 }
 const map=document.querySelector('[data-coldroom-map]'),viewBox=map?{x:map.viewBox.baseVal.x,y:map.viewBox.baseVal.y,width:map.viewBox.baseVal.width,height:map.viewBox.baseVal.height}:null;
 if(viewBox&&(viewBox.x< -1||viewBox.y< -1||viewBox.x+viewBox.width>1201||viewBox.y+viewBox.height>761))issues.push('map camera outside world bounds');
 return{width:innerWidth,height:innerHeight,document:{width:d.scrollWidth,height:d.scrollHeight},audited:{html,svg,controls,worldLabels},viewBox,issues:[...new Set(issues)]};
}
const distance=(a,c)=>Math.hypot(a.x-c.x,a.y-c.y);
const walkable=p=>{
 const r=world.radius,f=world.floor;if(p.x<f.x+r-.5||p.x>f.x+f.width-r+.5||p.y<f.y+r-.5||p.y>f.y+f.height-r+.5)return false;
 return world.obstacles.every(({bounds:q})=>Math.hypot(p.x-Math.max(q.x,Math.min(q.x+q.width,p.x)),p.y-Math.max(q.y,Math.min(q.y+q.height,p.y)))>=r-.5);
};

try{
 if(build.version!=='4.7.0')throw Error('Build v4.7.0 before the browser suite');
 b=await headlessClient(root,Number(process.env.QA_PORT??10577));
 const {ev,send,wait,press,click,key,viewport,screenshot}=b;
 const check=(name,ok,details)=>{report.checks.push({name,ok:Boolean(ok),...(details===undefined?{}:{details})});if(!ok)throw Error(name);};
 const expect=async(name,expression)=>check(name,await ev(expression));
 const scenario=async(name,run)=>{if(onlyScenario&&!name.startsWith(onlyScenario))return;try{await run();}catch(error){report.failures.push({name,error:String(error.stack??error)});await screenshot(name+'-failure').catch(()=>{});console.error('FAIL',name,error.message);}finally{writeFileSync(new URL('browser-partial.json',root),j(report,null,2));}};
 const title=()=>wait('!!document.querySelector(".v33-title-screen")');
 const scene=()=>wait('!!document.querySelector("[data-coldroom-explore]")');
 const raw=key=>ev(`localStorage.getItem(${j(key)})`);
 const bank=()=>ev(`JSON.parse(localStorage.getItem(${j(keys.save)}))`);
 const manual=()=>ev(`JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem(${j(keys.save)})).slots).filter(([id])=>id!=='autosave')))`);
 const fingerprint=()=>ev('JSON.stringify(Object.fromEntries(Object.entries(localStorage).sort(([a],[b])=>a.localeCompare(b))))');
 const formal=async()=>{const s=(await bank()).slots.autosave.snapshot.season;return{ap:s.actionPoints,rngSeed:s.rngSeed,rngStep:s.rngStep,m2Rng:s.m2?.rngStep,relationships:s.relationships,contracts:s.contracts,signals:s.socialSignals,telemetry:s.seasonTelemetry,runProfile:s.runProfile};};
 const position=()=>ev(`(()=>{const n=document.querySelector('[data-coldroom-explore]');return{x:Number(n.dataset.x),y:Number(n.dataset.y),room:n.dataset.room,stage:Number(n.dataset.stage)};})()`);
 const install=async(fixture=fixtures.fresh)=>{
  await send('Page.navigate',{url:new URL('?qa=1',base).href});await title();
  await ev(`localStorage.clear();for(const[k,v]of Object.entries(${j(fixture.data)}))localStorage.setItem(k,v)`);
  await send('Page.reload');await title();await pause(180);
 };
 const enter=async()=>{await press('[data-title-action=continue]');await scene();await pause(300);};
 const audit=async(name,selector)=>{await pause(70);const layout=await ev(`(${inspectSurface})(${j(selector)})`);report.layouts.push({name,...layout});check('layout '+name,!layout.issues.length,layout.issues);};
 const dismissLive=async label=>{const id=await ev('document.querySelector("[data-live-banter]")?.dataset.liveBanter??null');if(id&&!await ev('!!document.querySelector("[data-coldroom-dialogue],[data-secret-card]")')){await audit('live-'+id+'-'+label,'[data-live-banter]');await screenshot('live-'+id+'-'+label);report.actions.push({kind:'live-banter',id,label,method:'native movement then dismiss'});if(!await ev('!!document.querySelector("[data-coldroom-dialogue],[data-secret-card]")'))await press('[aria-label="收起冤家闲话"]');}return id;};
 const mouse=async(x,y)=>{
  if(await ev('innerWidth<700')){await send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
  else for(const type of ['mousePressed','mouseReleased'])await send('Input.dispatchMouseEvent',{type,x,y,button:'left',clickCount:1});
 };
 const worldPoint=async(target,clamp=false)=>ev(`(()=>{const s=document.querySelector('[data-coldroom-map]'),v=s.viewBox.baseVal,m=s.getScreenCTM();let{x,y}=${j(target)};if(${clamp}){x=Math.max(v.x+36,Math.min(v.x+v.width-36,x));y=Math.max(v.y+36,Math.min(v.y+v.height-36,y));}const p=new DOMPoint(x,y).matrixTransform(m),r=s.getBoundingClientRect();return{x:p.x,y:p.y,world:{x,y},visible:p.x>Math.max(0,r.left)+1&&p.x<Math.min(innerWidth,r.right)-1&&p.y>Math.max(0,r.top)+1&&p.y<Math.min(innerHeight,r.bottom)-1,viewBox:{x:v.x,y:v.y,width:v.width,height:v.height}};})()`);
 let clickReceipt=null;
 const clickWorld=async(target,clamp=false)=>{
  let p=await worldPoint(target,clamp);if(!p.visible)throw Error('World click outside visible map '+j(p));
  const floor=point=>ev(`!document.elementFromPoint(${point.x},${point.y})?.closest('[data-coldroom-npc],[data-coldroom-secret],[role="button"]')`);
  if(!await floor(p)){
   const around=p.world;let found=false;
   for(const [dx,dy]of [[0,40],[40,0],[-40,0],[0,-40],[60,60],[-60,60],[60,-60],[-60,-60],[0,90],[90,0]]){
    const candidate=await worldPoint({x:around.x+dx,y:around.y+dy});if(candidate.visible&&walkable(candidate.world)&&await floor(candidate)){p=candidate;found=true;break;}
   }
   if(!found)throw Error('No unobscured floor near world click '+j(p));
  }
  clickReceipt={...await position(),at:Date.now()};await mouse(p.x,p.y);return p;
 };
 const sampleUntil=async(label,predicate,maxMs=15000)=>{
  const start=Date.now(),samples=clickReceipt?[{...clickReceipt,t:clickReceipt.at-start}]:[];clickReceipt=null;let done=false;
  while(Date.now()-start<maxMs){
   await dismissLive(label);
   const p=await position();samples.push({...p,t:Date.now()-start});if(predicate(p)){done=true;break;}await pause(95);
  }
  const displacements=samples.slice(1).map((p,i)=>distance(p,samples[i])),maxStep=Math.max(0,...displacements),maxObservedSpeed=Math.max(0,...displacements.map((d,i)=>1000*Math.max(0,d-3)/Math.max(1,samples[i+1].t-samples[i].t)));
  report.movement.push({label,done,samples,maxStep,maxObservedSpeed,allObservedPointsWalkable:samples.every(walkable)});
  check(label+' reaches target',done,samples.at(-1));check(label+' observed path stays off walls/furniture',samples.every(walkable));
  check(label+' movement is sampled without teleporting',maxObservedSpeed<450,{maxStep,maxObservedSpeed,samples:samples.length});return samples;
 };
 const travel=async(roomId,label)=>{
  const target=world.rooms.find(r=>r.id===roomId).center;let p=await worldPoint(target);
  if(p.visible){p=await clickWorld(target);await sampleUntil(label,x=>x.room===roomId&&distance(x,p.world)<28);}
  else{
   for(let i=0;i<20&&distance(await position(),target)>28;i++){
    const before=await position();p=await clickWorld(target,true);
    await sampleUntil(label+' camera-step-'+i,x=>distance(x,p.world)<28,8000);
    const arrived=await position();if(arrived.room===roomId&&distance(arrived,target)<150&&(await worldPoint(target)).visible)break;
    if(distance(await position(),before)<2)throw Error('Camera advance did not move');
   }
   check(label+' mobile route reaches room',(await position()).room===roomId&&distance(await position(),target)<150);
  }
  await expect(label+' entered room removes fog',`document.querySelector('[data-room-id=${roomId}]')?.dataset.revealed==='true'`);
 };
 const closeCard=async()=>{await key('Escape');await wait('!document.querySelector("[data-secret-card],[data-secret-reader],[data-coldroom-dialogue]")');};
 const secret=async(id,label)=>{await dismissLive('before-secret-'+label);await press(`[data-coldroom-secret="${id}"]`);await wait(`!!document.querySelector('[data-secret-card="${id}"],[data-secret-reader="${id}"]')`);await audit('secret-'+label,'[data-secret-card],[data-secret-reader]');};
 const npc=async(label,zeroAp=false)=>{
  const selector=await ev(`(()=>{const s=document.querySelector('[data-coldroom-map]'),r=s.getBoundingClientRect();const n=[...s.querySelectorAll('[data-coldroom-npc]')].find(n=>{const b=n.getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2;return b.width&&b.height&&x>Math.max(0,r.left)+4&&x<Math.min(innerWidth,r.right)-4&&y>Math.max(0,r.top)+4&&y<Math.min(innerHeight,r.bottom)-4&&n.closest('[data-room-id]')?.dataset.revealed!=='false';});return n?'[data-coldroom-npc="'+n.dataset.coldroomNpc+'"]':null;})()`);
  if(!selector)throw Error('No visible revealed NPC at '+j(await position()));
  await dismissLive('before-npc-'+label);await press(selector);
  await wait('!!document.querySelector("[data-coldroom-dialogue]")');await audit('dialogue-'+label,'[data-coldroom-dialogue]');
  const lines=[];for(let i=0;i<4;i++){lines.push(await ev('document.querySelector(".coldroom-chat-pair p").textContent'));await click('再聊两句');}
  check('repeated free chat has public varied dialogue '+label,new Set(lines).size>1);
  if(zeroAp){await click('正式交涉');await expect('zero AP formal actions remain disabled',`(()=>{const buttons=[...document.querySelectorAll('.coldroom-formal button')].filter(n=>n.textContent.includes('AP'));return buttons.length>=4&&buttons.every(n=>n.disabled);})()`);}
  await closeCard();
 };
 const debug=async()=>{for(const type of ['keyDown','keyUp'])await send('Input.dispatchKeyEvent',{type,key:'D',code:'KeyD',windowsVirtualKeyCode:68,modifiers:9});await wait('!!document.querySelector("#global-debug-panel")');};

 for(const [width,height]of sizes){const name=`${width}x${height}`;await viewport(width,height);
  await scenario('explore-'+name,async()=>{
   await install();const manualBefore=await manual();await enter();const formalBefore=await formal();
   await expect('default view is free roam '+name,'!!document.querySelector("[data-coldroom-explore]")');
   await expect('initial paper-box revealed and other four rooms veiled '+name,`document.querySelector('[data-room-id=potato_box]')?.dataset.revealed==='true'&&[...document.querySelectorAll('[data-room-id]')].filter(n=>n.dataset.revealed==='false').length===4`);
   await audit('roam-'+name,'.app-shell');await screenshot('roam-'+name);
   if(width>=1000){
    for(const [k,code,num,axis,sign]of [['w','KeyW',87,'y',-1],['s','KeyS',83,'y',1],['a','KeyA',65,'x',-1],['d','KeyD',68,'x',1],['ArrowUp','ArrowUp',38,'y',-1],['ArrowDown','ArrowDown',40,'y',1],['ArrowLeft','ArrowLeft',37,'x',-1],['ArrowRight','ArrowRight',39,'x',1]]){
     const before=await position();await send('Input.dispatchKeyEvent',{type:'keyDown',key:k,code,windowsVirtualKeyCode:num});await pause(180);await send('Input.dispatchKeyEvent',{type:'keyUp',key:k,code,windowsVirtualKeyCode:num});await pause(90);const after=await position();
     check('native '+k+' changes expected coordinate '+name,(after[axis]-before[axis])*sign>5,{before,after});report.actions.push({name,kind:'key-hold',key:k,before,after});
    }
   }
   await press('[aria-label="手账贴纸簿"]');await wait('!!document.querySelector("[data-sticker-book]")');
   await expect('paper box shortcut opens all24 stickers directly '+name,'document.querySelectorAll("[data-sticker-id]").length===24');
   await audit('paperbox-stickers-'+name,'[data-sticker-book]');await key('Escape');await wait('!document.querySelector("[data-sticker-book]")');
   await secret('egg_market_scale',name);await closeCard();
   check('first environmental investigation persists one entry '+name,JSON.parse(await raw(keys.secrets)).discoveredColdroomSecrets.includes('egg_market_scale'));
   await secret('egg_market_scale','repeat-'+name);await closeCard();
   if(width>=1000){for(const k of ['e',' ']){await key(k);await wait('!!document.querySelector("[data-secret-card=egg_market_scale]")');await closeCard();check('nearby '+(k===' '?'Space':'E')+' reopens free interaction '+name,true);}}
   check('repeat investigation deduplicates '+name,JSON.parse(await raw(keys.secrets)).discoveredColdroomSecrets.filter(id=>id==='egg_market_scale').length===1);
   await travel('central_hall','box-to-hall-'+name);await audit('hall-'+name,'.app-shell');
   if(width>=1000){await travel('waiting_room','cross-room-waiting-'+name);await travel('central_hall','waiting-to-hall-'+name);}
   await travel('shelf_alcove','hall-to-shelf-'+name);await npc(name);
   check('walking repeated chat and investigation preserve AP random streams and formal state '+name,j(await formal())===j(formalBefore),{before:formalBefore,after:await formal()});
   await click('见闻录');await wait('!!document.querySelector("[data-coldroom-journal]")');
   await expect('journal displays persisted count and one known paper '+name,`document.querySelector('[data-secret-count]').textContent.replaceAll(' ','')==='1/12'&&document.querySelector('[data-journal-secret=egg_market_scale]')?.dataset.discovered==='true'`);
   await audit('journal-'+name,'[data-coldroom-journal]');await press('[data-journal-secret=egg_market_scale]');await wait('!!document.querySelector("[data-secret-card],[data-secret-reader]")');await closeCard();
   await key('Escape');await wait('!document.querySelector("[data-coldroom-journal]")');
   await press('[data-coldroom-switch]');await wait('!document.querySelector("[data-coldroom-explore]")');await audit('classic-'+name,'.app-shell');
   await send('Page.reload');await title();await press('[data-title-action=continue]');await wait('!!document.querySelector(".social-focus-frame")');
   await expect('classic preference survives refresh '+name,'!document.querySelector("[data-coldroom-explore]")');
   await press('[data-coldroom-switch]');await scene();
   check('free roam manual slots remain byte-identical '+name,await manual()===manualBefore);
   await press('[data-coldroom-start]');await wait('!!document.querySelector(".battle-frame")');
   check('direct start enters actual main match '+name,(await bank()).slots.autosave.snapshot.season.phase==='MAIN_MATCH');await audit('direct-main-'+name,'.app-shell');
   check('direct start preserves three manual slots '+name,await manual()===manualBefore);report.storage.push({name,manualSlots:'byte-identical',secret:'egg_market_scale',freeFormalState:'identical'});
  });
  await scenario('debug-isolation-'+name,async()=>{
   await install();const before=await fingerprint();await debug();await wait('!!document.querySelector("[data-debug-coldroom-open]")');await audit('debug-panel-'+name,'#global-debug-panel');
   await press('[data-debug-coldroom-open]');await wait('!!document.querySelector("[data-coldroom-explore]")');
   for(const stage of [0,1,2]){
    await press(`[data-debug-coldroom-stage="${stage}"]`);await expect('sandbox reflects stage '+stage+' '+name,`document.querySelector('[data-coldroom-explore]').dataset.stage==='${stage}'`);
    await audit('debug-stage-'+stage+'-'+name,'[data-coldroom-explore]');
    await secret('egg_box_mirror','sandbox-mirror-'+stage+'-'+name);
    await expect('sandbox mirror text reflects stage '+stage+' '+name,`document.querySelector('[data-secret-card],[data-secret-reader]').textContent.includes(${j(['沾泥的黄皮土豆','表皮悄悄泛出微绿','新芽已经探了头'][stage])})`);await closeCard();
   }
   for(const room of world.rooms){await press(`[data-debug-coldroom-room="${room.id}"]`);await expect('sandbox teleport '+room.id+' '+name,`document.querySelector('[data-coldroom-explore]').dataset.room===${j(room.id)}`);}
   for(const item of secrets){await press(`[data-debug-coldroom-secret="${item.id}"]`);await wait(`!!document.querySelector('[data-secret-card="${item.id}"],[data-secret-reader="${item.id}"]')`);await expect('secret sandbox marks preview '+item.id+' '+name,`document.querySelector('[data-secret-card],[data-secret-reader]').dataset.secretPreview==='true'`);await audit('debug-secret-'+item.id+'-'+name,'[data-secret-card],[data-secret-reader]');await closeCard();}
   check('stage teleport and all twelve debug secrets preserve exact persistent bytes '+name,await fingerprint()===before);
   report.actions.push({name,kind:'isolated-debug-sandbox',stages:3,rooms:5,secrets:12,persistentBytes:'unchanged'});
  });
 }
 await scenario('zero-ap-and-banter-dedup',async()=>{
  await viewport(1280,800);await install(fixtures.zeroAp);await enter();const before=await formal(),manualBefore=await manual();
  await travel('central_hall','zero-ap-box-hall');await travel('shelf_alcove','zero-ap-hall-shelf');
  await npc('zero-ap',true);await secret('egg_vent_draft','zero-ap');await closeCard();
  check('zero AP exploration remains free',j(before)===j(await formal()));check('zero AP manual slots preserved',manualBefore===await manual());
  // Re-enter the same deterministic shelf position and inspect actual durable
  // progress, rather than incrementing collection through a fixture or store.
  const live=await ev('document.querySelector("[data-live-banter]")?.dataset.liveBanter??null');
  if(live){await audit('live-banter','[data-live-banter]');await screenshot('live-banter');}
  const first=JSON.parse(await raw(keys.library)).unlockedBanterIds;
  check('approaching shelf actually collected an eligible live banter',first.length===1&&fixtures.zeroAp.expected.eligibleBanter.includes(first[0]),{live,first});
  await travel('central_hall','banter-leave');await travel('shelf_alcove','banter-return');
  check('same-day live banter does not duplicate on revisit',j(JSON.parse(await raw(keys.library)).unlockedBanterIds)===j(first));
  await send('Page.reload');await title();await enter();
  check('live banter survives reload without duplicates',j(JSON.parse(await raw(keys.library)).unlockedBanterIds)===j(first));
  check('secret discovery survives reload',JSON.parse(await raw(keys.secrets)).discoveredColdroomSecrets.includes('egg_vent_draft'));
 });
 await scenario('real-stage-gates',async()=>{
  for(const [stage,fixture]of [[0,fixtures.fresh],[1,fixtures.stage1],[2,fixtures.stage2]]){
   await install(fixture);await enter();await travel('central_hall','stage-'+stage+'-hall');await travel('kitchen_door','stage-'+stage+'-kitchen');
   await expect('real stage '+stage+' has exact secret gate',`!!document.querySelector('[data-coldroom-secret=egg_torn_menu]')&&!!document.querySelector('[data-coldroom-secret=egg_claw_shadow]')===${stage>=1}&&!!document.querySelector('[data-coldroom-secret=egg_sprout_memo]')===${stage>=2}`);
   await audit('real-kitchen-stage-'+stage,'.app-shell');await screenshot('real-kitchen-stage-'+stage);
   if(stage>0){const id=stage===1?'egg_claw_shadow':'egg_sprout_memo';await secret(id,'stage-'+stage);await closeCard();check('legal stage '+stage+' investigation is persistent',JSON.parse(await raw(keys.secrets)).discoveredColdroomSecrets.includes(id));}
  }
 });
 await scenario('round-result-explore-checkpoint',async()=>{
  await viewport(1280,800);await install();await enter();const kept=await manual();await press('[data-coldroom-start]');await wait('!!document.querySelector("[data-testid=fs-open]")');
  await press('[data-testid=fs-open]');await wait('!!document.querySelector("[data-testid=fs-submit]:not(:disabled)")');await press('[data-testid=fs-submit]');await wait('!!document.querySelector("[data-testid=fs-next]")');
  for(let i=0;i<3&&await ev('!!document.querySelector("[data-testid=round-recap-overlay],.reveal-curtain")');i++)await key('Escape');
  await wait('!!document.querySelector("[data-coldroom-round-entry]")');
  const runtime=async()=>{const s=(await bank()).slots.autosave.snapshot;return Object.values(s.runtimeSnapshots).find(r=>r.pluginId==='fruitStand');};
  const before=await runtime();check('representative main really reached ROUND_RESULT',before?.state.status==='ROUND_RESULT'&&before.state.history.length===1);
  await press('[data-coldroom-round-entry]');await wait('!!document.querySelector(".coldroom-round-overlay [data-coldroom-explore]")');await audit('round-result-explore','.coldroom-round-overlay');
  await secret('egg_market_scale','round-result');await closeCard();await pause(350);
  check('between-round free investigation preserves exact runtime checkpoint',j(await runtime())===j(before));
  await press('[data-coldroom-start]');await wait('!!document.querySelector("[data-testid=fs-next]")');await pause(300);
  check('return from exploration restores exact runtime state random cursor and private UI checkpoint',j(await runtime())===j(before));
  check('between-round exploration preserves three manual slots',await manual()===kept);
  await press('[data-testid=fs-next]');await wait('!!document.querySelector("[data-testid=fs-open]")');
  check('same main game can continue its next round after roaming',(await runtime()).state.round===2);
  report.actions.push({kind:'real-round-result-roam-return',game:'fruitStand',completedRounds:1,continuedRound:2,checkpoint:'byte-identical JSON'});
 });
 await expect('ordinary QA profile registers no service worker','navigator.serviceWorker.getRegistrations().then(r=>r.length===0)');
}catch(error){report.failures.push({name:'suite',error:String(error.stack??error)});}
finally{
 if(b){report.consoleErrors=[...b.errors];b.close();}
 report.ok=!report.failures.length&&!report.consoleErrors.length&&report.checks.every(c=>c.ok);
 writeFileSync(new URL(only?'browser-report-'+only+'.json':'browser-report.json',root),j(report,null,2));
 console.log(j({ok:report.ok,checks:report.checks.length,layouts:report.layouts.length,movement:report.movement.length,failures:report.failures,consoleErrors:report.consoleErrors}));
 if(!report.ok)process.exitCode=1;
}
