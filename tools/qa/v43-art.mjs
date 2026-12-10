import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {headlessClient,pause} from './headless-client.mjs';

/** Real pointer/keyboard art-proof inspection in an isolated, invisible browser. */
const root=new URL('../../artifacts/v4.3-qa/',import.meta.url);
const base=process.env.QA_BASE_URL??'http://127.0.0.1:4173/';
const fixturePath=process.env.QA_FIXTURES??new URL('../../artifacts/v4.3-m1-qa/fixtures.json',import.meta.url);
const {fixtures}=JSON.parse(readFileSync(fixturePath,'utf8'));
const sizes=[[1280,720],[1280,800],[1440,900],[320,844],[390,844]];
const onlySize=process.argv.find(x=>x.startsWith('--viewport='))?.slice(11);
const titlesOnly=process.argv.includes('--titles-only');
const moods=['idle','smug','panic','eliminated'];
const qualities={forensic_auditor:'mud',debt_broker:'price',insolvency_risk:'bruise'};
const scenes=['prologue_fall','prologue_coldroom','intermission_first_blood','intermission_mid_pressure','intermission_final_eve','ending_false_victory','ending_michelin','ending_solanine','ending_dealer','ending_eliminated'];
const report={milestone:'v4.3-M2',version:'4.3.0',headless:true,isolatedStorage:true,base,checks:[],layouts:[],actions:[],resources:[],failures:[],consoleErrors:[]};
const j=JSON.stringify;let b;
mkdirSync(root,{recursive:true});

function inspectArtSurface(selector){
 const scope=document.querySelector(selector),d=document.documentElement,issues=[];
 if(d.scrollWidth>innerWidth)issues.push('document horizontal overflow');
 if(innerWidth>=1000&&d.scrollHeight>innerHeight)issues.push('desktop document vertical scroll');
 if(!scope)return{issues:['missing surface '+selector]};
 const out=(r,q,axis)=>axis==='x'?r.left<q.left-1||r.right>q.right+1:r.top<q.top-1||r.bottom>q.bottom+1;
 let html=0,svg=0,controls=0;
 for(const n of [scope,...scope.querySelectorAll('*')]){
  if(!n.getClientRects().length||getComputedStyle(n).visibility==='hidden'||n.closest('[hidden],.app-shell[inert]'))continue;
  let closed=false;for(let p=n;p&&scope.contains(p);p=p.parentElement)if(p.tagName==='DETAILS'&&!p.open&&!p.querySelector(':scope>summary')?.contains(n)){closed=true;break;}if(closed)continue;
  const s=getComputedStyle(n),r=n.getBoundingClientRect();
  if(n.namespaceURI==='http://www.w3.org/1999/xhtml'){
   if(['OPTION','SCRIPT','STYLE'].includes(n.tagName))continue;
   const texts=[...n.childNodes].filter(t=>t.nodeType===3&&t.textContent.trim());html+=texts.length;
   if(texts.length&&(/hidden|clip/.test(s.overflowX)&&n.scrollWidth>n.clientWidth+1||/hidden|clip/.test(s.overflowY)&&n.scrollHeight>n.clientHeight+1))issues.push('clipped HTML '+n.textContent.trim().slice(0,45));
   for(const t of texts){const range=document.createRange();range.selectNodeContents(t);for(const tr of range.getClientRects()){
    let readingY=false;for(let p=n;p;p=p.parentElement){const ps=getComputedStyle(p),q=p.getBoundingClientRect();if(/auto|scroll/.test(ps.overflowY)&&p.scrollHeight>p.clientHeight+1)readingY=true;if(/hidden|clip/.test(ps.overflowX)&&out(tr,q,'x')||!readingY&&/hidden|clip/.test(ps.overflowY)&&out(tr,q,'y')){issues.push('text outside clip '+t.textContent.trim().slice(0,45));break;}}
   }}
   if(['BUTTON','INPUT','SELECT'].includes(n.tagName)&&!n.disabled&&r.width&&r.height&&r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight){
    const x=r.x+r.width/2,y=r.y+r.height/2;let clipped=false;for(let p=n.parentElement;p;p=p.parentElement){const ps=getComputedStyle(p),q=p.getBoundingClientRect();if(/auto|scroll|hidden|clip/.test(ps.overflowY)&&(y<q.top||y>q.bottom)||/auto|scroll|hidden|clip/.test(ps.overflowX)&&(x<q.left||x>q.right)){clipped=true;break;}}
    if(!clipped){controls++;const hit=document.elementFromPoint(x,y);if(!hit||!n.contains(hit))issues.push('blocked '+(n.textContent.trim().slice(0,40)||n.ariaLabel));}
   }
  }else if(n.tagName.toLowerCase()==='text'){
   svg++;const owner=n.ownerSVGElement,q=owner?.getBoundingClientRect();if(q&&(out(r,q,'x')||out(r,q,'y')))issues.push('SVG label cropped '+n.textContent.trim().slice(0,45));
  }
 }
 return{width:innerWidth,height:innerHeight,document:{height:d.scrollHeight,width:d.scrollWidth},audited:{html,svg,controls},issues:[...new Set(issues)]};
}

try{
 b=await headlessClient(root,Number(process.env.QA_PORT??10433));
 const {send,ev,wait,press:rawPress,click,key,viewport,screenshot}=b;
 const press=async selector=>{await rawPress(selector);report.actions.push({type:'pointer-click',selector});};
 const check=async(name,expr,details)=>{const ok=Boolean(await ev(expr));report.checks.push({name,ok,...(details?{details}:{})});if(!ok)throw Error(name);};
 const fingerprint=()=>ev(`JSON.stringify(Object.fromEntries(Object.entries(localStorage).filter(([k])=>/black-box-protocol-(saves|meta|profile|library|case|coldroom|psych|preferences|presentation|participant|honor|progress)/.test(k)).sort(([a],[b])=>a.localeCompare(b))))`);
 const resource=()=>ev(`performance.getEntriesByType('resource').map(e=>e.name).filter(n=>/riso-(scenes|story-views)-[^/]+\\.js/.test(n))`);
 const install=async()=>{
  await send('Page.navigate',{url:new URL('?debug=1',base).href});await wait('!!document.querySelector(".v33-title-screen")');
  await ev(`localStorage.clear();for(const[k,v]of Object.entries(${j(fixtures.lobby.data)}))localStorage.setItem(k,v)`);
  await send('Page.reload');await wait('!!document.querySelector(".v33-title-screen")');await pause(180);
 };
 const audit=async(name,selector)=>{
  await pause(40);const layout=await ev(`(${inspectArtSurface})(${j(selector)})`);report.layouts.push({name,...layout});
  console.log('AUDIT',name,layout.issues.length?'FAIL '+layout.issues.join('; '):'pass');
  if(layout.issues.length){report.failures.push({name,error:layout.issues.join('; ')});await screenshot(name+'-issues');}
 };
 const nativeKey=async(k,code,num)=>{for(const type of ['keyDown','keyUp'])await send('Input.dispatchKeyEvent',{type,key:k,code,windowsVirtualKeyCode:num,...(type==='keyDown'&&k==='Enter'?{text:'\r'}:{})});};
 const select=async(selector,value)=>{
  const option=await ev(`(()=>{const n=document.querySelector(${j(selector)});if(!n)throw Error('Missing select '+${j(selector)});return{index:[...n.options].findIndex(o=>o.value===${j(value)}),value:n.value};})()`);
  if(option.index<0)throw Error('Missing option '+value);if(option.value===value)return;
  await press(selector);await nativeKey('Home','Home',36);
  for(let i=0;i<option.index;i++)await nativeKey('ArrowDown','ArrowDown',40);
  await nativeKey('Enter','Enter',13);await wait(`document.querySelector(${j(selector)})?.value===${j(value)}`);
  report.actions.push({type:'native-select',selector,value});
 };
 const scenario=async(name,run)=>{try{await run();}catch(error){report.failures.push({name,error:String(error.stack??error)});console.error('FAIL',name,error.message);await screenshot(name+'-failure').catch(()=>{});}};
 const portraitCheck=async(selector,food,mood,stage,quality)=>{
  const read=await ev(`(()=>{const s=document.querySelector(${j(selector)});return s?{number:s.dataset.foodNumber,mood:s.dataset.foodMood,stage:s.dataset.potatoStage,mark:s.querySelector('[data-quality-mark]')?.getAttribute('data-quality-mark'),stamp:!!s.querySelector('[data-elimination-stamp]'),paths:[...s.querySelectorAll('path')].length,curves:[...s.querySelectorAll('path')].filter(p=>/[CQ]/.test(p.getAttribute('d')??'')).length}:null;})()`);
  const ok=!!read&&read.number===food.number&&read.mood===mood&&read.curves>0&&(mood!=='eliminated'||read.stamp)&&(stage===undefined||Number(read.stage)===stage)&&(quality===undefined||read.mark===qualities[quality]);
  const name=`portrait ${food.id} ${mood}${stage===undefined?'':` stage${stage} ${quality??''}`}`;
  report.checks.push({name,ok,actual:read});if(!ok)throw Error(name+' '+j(read));
 };

 for(const [w,h] of sizes.filter(([w,h])=>!onlySize||onlySize===`${w}x${h}`)){
  await viewport(w,h);
  if(titlesOnly){
   await scenario(`cover-recheck-${w}x${h}`,async()=>{
    await install();const before=await fingerprint();await audit(`title-${w}x${h}`,'.v33-title-screen');
    await check(`cover meets viewport ${w}x${h}`,`document.querySelector('[data-title-art=drawn]>svg').getAttribute('preserveAspectRatio')==='xMidYMid meet'`);
    await screenshot(`title-rechecked-${w}x${h}`);await send('Page.reload');await wait('!!document.querySelector(".v33-title-screen")');
    await audit(`restored-title-${w}x${h}`,'.v33-title-screen');await check(`cover recheck preserves slots ${w}x${h}`,`${j(before)}===${j(await fingerprint())}`);
   });
   continue;
  }
  await scenario(`debug-proof-${w}x${h}`,async()=>{
   await install();const before=await fingerprint();
   await check('title version4.3.0',`[...document.querySelectorAll('[data-version-trigger]')].some(n=>n.textContent.includes('4.3.0'))`);
   await audit(`title-${w}x${h}`,'.v33-title-screen');
   const firstResources=await resource();report.resources.push({name:`first-screen-${w}x${h}`,urls:firstResources});
   await check('ten-story-art JS not requested by title',`${j(firstResources)}.length===0`);
   await press('[aria-label="DEBUG 控制台"]');await wait('!!document.querySelector("[data-debug-art]")');
   await press('[data-debug-art]');await wait('!!document.querySelector("[data-art-gallery=debug]")');
   await audit(`debug-initial-${w}x${h}`,'.global-debug-panel');
   const initialResources=await resource();await check('portrait gallery does not load ten scenes',`${j(initialResources)}.length===0`);
   const foods=await ev(`[...document.querySelectorAll('[data-art-gallery=debug] select[data-art-food] option')].map(n=>({id:n.value,number:n.textContent.match(/NO\\.(\\d{2})/)[1]}))`);
   await check('gallery contains17uniquefoods',`${j(foods)}.length===17&&new Set(${j(foods)}.map(f=>f.id)).size===17`);
   for(const food of foods){
    await select('[data-art-gallery=debug] select[data-art-food]',food.id);
    for(const mood of moods){await press(`[data-art-gallery=debug] [data-art-mood=${mood}]`);await portraitCheck('[data-art-gallery=debug] .riso-art-character>svg',food,mood);}
    await audit(`debug-${food.id}-${w}x${h}`,'[data-art-gallery=debug]');
   }
   await select('[data-art-gallery=debug] select[data-art-food]','human');
   for(const stage of [0,1,2]){
    await press(`[data-art-gallery=debug] [data-art-stage="${stage}"]`);
    for(const quality of Object.keys(qualities)){
     await select('[data-art-gallery=debug] [data-art-quality]',quality);
     for(const mood of moods){await press(`[data-art-gallery=debug] [data-art-mood=${mood}]`);await portraitCheck('[data-art-gallery=debug] .riso-art-character>svg',{id:'human',number:'09'},mood,stage,quality);}
    }
   }
   for(const id of scenes){
    await press(`[data-art-gallery=debug] [data-art-scene=${id}]`);await wait(`!!document.querySelector('[data-art-proof=scene] svg[data-story-art=${id}]')`);
    await ev(`document.querySelector('[data-art-proof=scene] svg')?.scrollIntoView({block:'nearest'})`);await pause(70);
    await check('scene '+id+` ${w}x${h}`,`document.querySelector('[data-art-proof=scene] svg[data-story-art=${id}]')?.querySelectorAll('[data-riso-layer]').length>=3`);
    await audit(`scene-${id}-${w}x${h}`,'[data-art-proof=scene]');
    await screenshot(`scene-${id}-${w}x${h}`);
   }
   const sceneResources=await resource();report.resources.push({name:`after-scenes-${w}x${h}`,urls:sceneResources});await check('scene chunk requested after opening scene',`${j(sceneResources)}.some(x=>/riso-scenes-/.test(x))`);
   await press('[data-art-scene=intermission_final_eve]');await wait('!!document.querySelector("[data-art-opponent]")');
   const opponents=await ev(`[...document.querySelector('[data-art-opponent]').options].map(n=>({id:n.value,number:n.textContent.match(/NO\\.(\\d{2})/)[1]}))`);
   await check('finaleve16opponents',`${j(opponents)}.length===16`);
   for(const food of opponents){
    await select('[data-art-opponent]',food.id);
    await check('dynamicfinalopponent '+food.id+` ${w}x${h}`,`!!document.querySelector('[data-story-art=intermission_final_eve][data-opponent-food="${food.number}"] [data-final-opponent="${food.id}"] [data-food-number="${food.number}"][data-food-mood=panic]')`);
    await audit(`final-opponent-${food.id}-${w}x${h}`,'[data-art-proof=scene]');
   }
   await press('[data-art-close]');await check('art proof closes withoutchangingpage','!!document.querySelector(".global-debug-panel")&&!document.querySelector("[data-art-gallery=debug]")');
   await press('[aria-label="收起调试控制台"]');await wait('!document.querySelector(".global-debug-panel")');
   await check('allartproofskeepautosaveandmanualslotsbyteidentical',`${j(before)}===${j(await fingerprint())}`);
   await audit(`restored-title-${w}x${h}`,'.v33-title-screen');
  });
  await scenario(`archive-proof-${w}x${h}`,async()=>{
   await install();const before=await fingerprint();
   await press('[data-title-action=archives]');await wait('!!document.querySelector("[data-title-modal=archives]")');
   await click('冷库食材名录');await wait('!!document.querySelector("[data-art-gallery=archive]")');
   const foods=await ev(`[...document.querySelectorAll('[data-art-gallery=archive] [data-food-record]')].map(n=>({id:n.dataset.foodRecord,number:n.querySelector('svg.food-portrait').dataset.foodNumber}))`);
   await check('archive17cardshavefourmoodcontrols',`${j(foods)}.length===17&&[...document.querySelectorAll('[data-art-gallery=archive] [data-food-record]')].every(n=>n.querySelectorAll('[data-art-mood]').length===4)`);
   for(const food of foods){
    const card=`[data-art-gallery=archive] [data-food-record="${food.id}"]`;
    for(const mood of moods){await press(`${card} [data-art-mood=${mood}]`);await portraitCheck(`${card}>svg.food-portrait`,food,mood);}
    await audit(`archive-${food.id}-${w}x${h}`,card);
   }
   const human='[data-art-gallery=archive] [data-food-record=human]';
   for(const stage of [0,1,2]){await press(`${human} [data-art-stage="${stage}"]`);for(const quality of Object.keys(qualities)){await select(`${human} [data-art-quality]`,quality);await portraitCheck(`${human}>svg.food-portrait`,{id:'human',number:'09'},'eliminated',stage,quality);}}
   await audit(`archive-controls-${w}x${h}`,'[data-title-modal=archives]');
   await screenshot(`archive-controls-${w}x${h}`);await key('Escape');await wait('!document.querySelector("[data-title-modal=archives]")');
   await check('archiveartcontrolskeepprogressbyteidentical',`${j(before)}===${j(await fingerprint())}`);
   await send('Page.reload');await wait('!!document.querySelector(".v33-title-screen")');await check('reloadkeepsofficialsavesandlibrary',`${j(before)}===${j(await fingerprint())}`);
  });
 }
}catch(error){report.failures.push({name:'suite',error:String(error.stack??error)});}
finally{
 if(b){report.consoleErrors=[...b.errors];b.close();}
 report.ok=!report.failures.length&&!report.consoleErrors.length&&report.checks.every(c=>c.ok);
 const file=titlesOnly?'art-title-recheck.json':onlySize?`art-browser-${onlySize}.json`:'art-browser-report.json';writeFileSync(new URL(file,root),j(report,null,2));
 if(titlesOnly&&report.ok&&!onlySize){
  const original=JSON.parse(readFileSync(new URL('art-browser-report.json',root),'utf8'));
  writeFileSync(new URL('art-browser-before-cover-fix.json',root),j(original,null,2));
  const fixes=new Map(report.layouts.map(layout=>[layout.name,layout]));
  original.layouts=original.layouts.map(layout=>fixes.get(layout.name)??layout);
  // Only the exact previously failing cover labels are superseded by fresh checks.
  original.failures=original.failures.filter(f=>!fixes.has(f.name)||!/SVG label cropped/.test(f.error));
  original.checks.push(...report.checks);original.actions.push(...report.actions);original.consoleErrors.push(...report.consoleErrors);
  original.rechecks=[...(original.rechecks??[]),{file,reason:'Mobile title SVG cropped NO.01/NO.03; contain artwork and recheck all five viewports.',layouts:report.layouts.map(l=>l.name)}];
  original.ok=!original.failures.length&&!original.consoleErrors.length&&original.checks.every(c=>c.ok)&&original.layouts.every(l=>!l.issues.length);
  writeFileSync(new URL('art-browser-report.json',root),j(original,null,2));
 }
 console.log(j({ok:report.ok,checks:report.checks.length,layouts:report.layouts.length,actions:report.actions.length,failures:report.failures.length,consoleErrors:report.consoleErrors.length,file}));
 if(!report.ok)process.exitCode=1;
}
