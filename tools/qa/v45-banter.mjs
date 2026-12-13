import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {headlessClient,pause} from './headless-client.mjs';

const root=new URL('../../artifacts/v4.5-qa/',import.meta.url),base=process.env.QA_BASE_URL??'http://127.0.0.1:4173/',j=JSON.stringify;
mkdirSync(root,{recursive:true});
const {fixtures}=JSON.parse(readFileSync(new URL('fixtures.json',root),'utf8'));
const report={version:'4.5.0',artifactBuild:JSON.parse(readFileSync(new URL('../../dist/pwa-build.json',import.meta.url),'utf8')).build,headless:true,isolatedStorage:true,
 scope:'Five viewport real continue-to-lobby performances, close/auto-dismiss/live speed switch, exact reload deduplication, public NPC nomination priority, cross-season archive receipts, reduced motion and manual slot preservation. Official checkpoint fixtures; no business-store calls from browser QA.',checks:[],layouts:[],actions:[],failures:[],consoleErrors:[]};
const saveKey='black-box-protocol-saves-v2',libraryKey='black-box-coldroom-library-v1';
let b;

/** Audits only actual visible controls; an internally scrolled sidebar is a valid layout. */
function inspectBanterLayout(){
 const issues=[],strip=document.querySelector('[data-ingredient-banter]');
 const rect=node=>{const r=node.getBoundingClientRect();return{x:r.x,y:r.y,width:r.width,height:r.height,left:r.left,right:r.right,top:r.top,bottom:r.bottom};};
 const visible=node=>{const r=node.getBoundingClientRect(),s=getComputedStyle(node);return r.width>0&&r.height>0&&s.visibility!=='hidden'&&s.display!=='none'&&!node.closest('[hidden],[aria-hidden=true],[inert]')&&(!node.closest('details:not([open])')||node.tagName==='SUMMARY');};
 const inViewport=node=>{const r=node.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;if(x<0||y<0||x>innerWidth||y>innerHeight)return false;for(let p=node.parentElement;p;p=p.parentElement){const s=getComputedStyle(p),r=p.getBoundingClientRect();if(/auto|scroll|hidden|clip/.test(s.overflowX)&&(x<r.left||x>r.right)||/auto|scroll|hidden|clip/.test(s.overflowY)&&(y<r.top||y>r.bottom))return false;}return true;};
 if(document.documentElement.scrollWidth>innerWidth+1)issues.push('document horizontal overflow');
 if(innerWidth>=1000&&document.documentElement.scrollHeight>innerHeight+1)issues.push('desktop whole-page scrolling');
 if(!strip)return{issues:[...issues,'banter strip missing'],width:innerWidth,height:innerHeight};
 const bounds=rect(strip);if(bounds.left< -1||bounds.right>innerWidth+1)issues.push('banter outside horizontal viewport');
 const text=[...strip.querySelectorAll('figcaption p')];if(text.length!==2)issues.push('two full dialogue lines missing');
 for(const node of [strip,...strip.querySelectorAll('*')]){
  if(!visible(node)||node.namespaceURI!=='http://www.w3.org/1999/xhtml')continue;
  const s=getComputedStyle(node),hasText=[...node.childNodes].some(n=>n.nodeType===3&&n.textContent.trim());
  if(hasText&&(/hidden|clip/.test(s.overflowX)&&node.scrollWidth>node.clientWidth+1||/hidden|clip/.test(s.overflowY)&&node.scrollHeight>node.clientHeight+1))issues.push('banter text clipped '+node.textContent.trim().slice(0,40));
 }
 const controls=[...document.querySelectorAll('button,input,select,summary')].filter(n=>visible(n)&&inViewport(n)&&!n.disabled),hits=[];
 for(const node of controls){const r=rect(node),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2),label=(node.getAttribute('aria-label')??node.textContent??'').trim().slice(0,80),ok=!!hit&&(node.contains(hit)||hit.contains(node));hits.push({label,ok,bounds:r});if(!ok)issues.push('public control obscured '+label);}
 const core=document.querySelector('.social-enter-main,[data-core-actions] .stage-button,.battle-stage button');
 if(core&&visible(core)){const a=rect(core),overlap=Math.min(a.right,bounds.right)-Math.max(a.left,bounds.left)>1&&Math.min(a.bottom,bounds.bottom)-Math.max(a.top,bounds.top)>1;if(overlap)issues.push('banter overlaps a core action');}
 return{width:innerWidth,height:innerHeight,document:{width:document.documentElement.scrollWidth,height:document.documentElement.scrollHeight},strip:bounds,dialogue:text.map(n=>({text:n.textContent,bounds:rect(n)})),portraits:[...strip.querySelectorAll('[data-riso-art=portrait]')].map(n=>({number:n.dataset.foodNumber,mood:n.dataset.foodMood,bounds:rect(n)})),hitTests:hits,issues:[...new Set(issues)]};
}

try{
 b=await headlessClient(root,10450);
 const {ev,send,wait,press,click,key,viewport,screenshot}=b;
 const check=async(name,expression)=>{const ok=Boolean(await ev(expression));report.checks.push({name,ok});if(!ok)throw Error(name);};
 const scenario=async(name,run)=>{try{await run();}catch(error){report.failures.push({name,error:String(error.stack??error)});await screenshot(name+'-failure').catch(()=>{});console.error('FAIL',name,error.message);}};
 const manual=()=>ev(`JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem(${j(saveKey)})).slots).filter(([id])=>id!=='autosave')))`);
 const season=()=>ev(`JSON.parse(localStorage.getItem(${j(saveKey)})).slots.autosave.snapshot.season`);
 const library=()=>ev(`JSON.parse(localStorage.getItem(${j(libraryKey)})??'{}')`);
 const install=async(fixture,{keepLibrary=false,speed='1x',reducedMotion=true}={})=>{
  await send('Page.navigate',{url:new URL('?qa=1',base).href});await wait('!!document.querySelector(".v33-title-screen")');
  const data={...fixture.data,'black-box-protocol-presentation-settings-v3':j({version:1,state:{bgmEnabled:false,sfxEnabled:false,bgmVolume:.38,sfxVolume:.8,reducedMotion,aiSpeed:speed}})};
  await ev(`(()=>{const saved=localStorage.getItem(${j(libraryKey)});localStorage.clear();for(const[k,v]of Object.entries(${j(data)}))localStorage.setItem(k,v);if(${j(keepLibrary)}&&saved)localStorage.setItem(${j(libraryKey)},saved);})()`);
  await send('Page.reload');await wait('!!document.querySelector(".v33-title-screen")');
 };
 const enter=async()=>{await press('[data-title-action=continue]');};
 const audit=async(name)=>{
  await ev(`document.querySelector('[data-ingredient-banter]')?.scrollIntoView({block:'nearest'})`);
  await pause(60);const layout=await ev(`(${inspectBanterLayout})()`);report.layouts.push({name,...layout});
  report.checks.push({name:'layout '+name,ok:!layout.issues.length});if(layout.issues.length)throw Error(name+': '+layout.issues.join('; '));
 };
 const assertPerformance=async(fixture,name)=>{
  await wait(`!!document.querySelector('[data-ingredient-banter="${fixture.expected.banterId}"]')`);
  await check(name+' keeps both exact original lines',`${j(fixture.expected.lines)}.every(text=>[...document.querySelectorAll('[data-ingredient-banter] figcaption p')].some(n=>n.textContent.includes(text)))`);
  await check(name+' displays two valid real-time food expressions',`document.querySelectorAll('[data-ingredient-banter] [data-riso-art=portrait]').length===2&&[...document.querySelectorAll('[data-ingredient-banter] [data-riso-art=portrait]')].every(n=>['idle','smug','panic'].includes(n.dataset.foodMood))`);
 };
 const reloadContinue=async()=>{await send('Page.reload');await wait('!!document.querySelector(".v33-title-screen")');await enter();await pause(500);};
 const setSpeed=async speed=>{
  await click('音效/设置');await wait('!!document.querySelector('+j('[role="dialog"] [data-ai-speed="'+speed+'"]')+')');
  await press('[role="dialog"] [data-ai-speed="'+speed+'"]');
 };
 for(const [width,height]of[[1280,720],[1280,800],[1440,900],[320,844],[390,844]])await scenario(`lobby-${width}x${height}`,async()=>{
  const name=`${width}x${height}`;await viewport(width,height);await install(fixtures.lobby);const manualBefore=await manual();
  await enter();await assertPerformance(fixtures.lobby,'lobby '+name);await audit('lobby-'+name);await screenshot('banter-lobby-'+name);
  await check('reduced-motion paper has no animation '+name,`getComputedStyle(document.querySelector('[data-ingredient-banter]')).animationName==='none'`);
  const before=await season();await check('one same-round receipt '+name,`${j(before.ingredientBanter?.seenIds)}.length===1&&${j(before.ingredientBanter?.lastTriggeredRound)}===1`);
  await check('selection never consumes game RNG '+name,`${j(before.rngStep)}===${j(fixtures.lobby.expected.rngStep)}`);
  await check('genuine performance enters permanent archive '+name,`JSON.parse(localStorage.getItem(${j(libraryKey)})).unlockedBanterIds.includes(${j(fixtures.lobby.expected.banterId)})`);
  // Trigger the real central main-match action while the strip is still mounted.
  await press('.social-enter-main');await wait('!!document.querySelector(".battle-frame")');await check('same day main mount does not collect a second group '+name,`JSON.parse(localStorage.getItem(${j(saveKey)})).slots.autosave.snapshot.season.ingredientBanter.seenIds.length===1`);
  if(await ev('!!document.querySelector("[data-ingredient-banter]")')){await audit('main-'+name);await press('[aria-label="收起冤家闲话"]');}
  await wait('!document.querySelector("[data-ingredient-banter]")');
  await check('manual slots preserved after main transition '+name,`${j(await manual())}===${j(manualBefore)}`);
  const receipts=await ev(`JSON.stringify(JSON.parse(localStorage.getItem(${j(saveKey)})).slots.autosave.snapshot.season.ingredientBanter)`);
  await reloadContinue();await wait('!!document.querySelector(".battle-frame")');
  await check('reload never replays same-round banter '+name,'!document.querySelector("[data-ingredient-banter]")');
  await check('reload preserves exact seasonal receipt '+name,`JSON.stringify(JSON.parse(localStorage.getItem(${j(saveKey)})).slots.autosave.snapshot.season.ingredientBanter)===${j(receipts)}`);
  await check('manual slots survive reload '+name,`${j(await manual())}===${j(manualBefore)}`);
  report.actions.push({name,realControls:['continue','enter main while banter mounted','dismiss','reload continue'],rngStep:before.rngStep});
 });
 await scenario('manual-dismiss-and-natural-auto-fade',async()=>{
  await viewport(1280,800);await install(fixtures.lobby);await enter();await assertPerformance(fixtures.lobby,'manual-close');
  await press('[aria-label="收起冤家闲话"]');await wait('!document.querySelector("[data-ingredient-banter]")');
  await pause(200);await check('manual close remains closed and keeps its archive receipt',`!document.querySelector('[data-ingredient-banter]')&&JSON.parse(localStorage.getItem(${j(libraryKey)})).unlockedBanterIds.includes(${j(fixtures.lobby.expected.banterId)})`);
  await install(fixtures.lobby,{speed:'fast',reducedMotion:false});await enter();await assertPerformance(fixtures.lobby,'fast-auto-fade');
  const start=Date.now();await wait('!document.querySelector("[data-ingredient-banter]")');const elapsed=Date.now()-start;
  report.actions.push({name:'fast-auto-fade',elapsedAfterRenderMs:elapsed});
  report.checks.push({name:'fast mode naturally fades within a readable bounded wait',ok:elapsed>=800&&elapsed<5000});
 });
 await scenario('live-speed-switch',async()=>{
  await viewport(1280,800);await install(fixtures.lobby);await enter();await assertPerformance(fixtures.lobby,'live-speed');
  await setSpeed('fast');await key('Escape');await wait('!document.querySelector("[data-ingredient-banter]")');
  await check('public speed change persists without a second banter receipt',`JSON.parse(localStorage.getItem('black-box-protocol-presentation-settings-v3')).state.aiSpeed==='fast'&&JSON.parse(localStorage.getItem(${j(saveKey)})).slots.autosave.snapshot.season.ingredientBanter.seenIds.length===1`);
 });
 await scenario('npc-nomination-prioritizes-the-two-rivals',async()=>{
  await viewport(1280,800);await install(fixtures.npcNomination);const manualBefore=await manual();await enter();
  await wait('!!document.querySelector(".phase-focus-frame")');await check('nomination phase has not consumed a routine banter','!document.querySelector("[data-ingredient-banter]")');
  await click(fixtures.npcNomination.nominationButton);await wait('!!document.querySelector(".npc-duel")||!!document.querySelector(".death-game-selection")');
  await assertPerformance(fixtures.npcNomination,'NPC priority');await audit('npc-priority');await screenshot('banter-npc-nomination');
  await check('both nominated food portraits show public peril',`document.querySelectorAll('[data-ingredient-banter] [data-riso-art=portrait][data-food-mood=panic]').length===2`);
  await check('official NPC pair matches deterministic fixture',`JSON.stringify(JSON.parse(localStorage.getItem(${j(saveKey)})).slots.autosave.snapshot.season.eliminationPair)===${j(j(fixtures.npcNomination.expected.pair))}`);
  await press('[aria-label="收起冤家闲话"]');await check('NPC nomination preserves all manual slots',`${j(await manual())}===${j(manualBefore)}`);
 });
 await scenario('permanent-collection-crosses-seasons',async()=>{
  await viewport(390,844);await install(fixtures.lobby);await enter();await assertPerformance(fixtures.lobby,'first season');
  const previous=await library();await install(fixtures.secondSeason,{keepLibrary:true});await enter();await assertPerformance(fixtures.secondSeason,'second season');
  const next=await library(),now=await season();
  report.checks.push({name:'all prior unlocked IDs remain across a fresh season',ok:previous.unlockedBanterIds.every(id=>next.unlockedBanterIds.includes(id))});
  report.checks.push({name:'new season resets only seasonal deduplication and adds its real performance',ok:now.ingredientBanter.seenIds.length===1&&now.sessionId!==fixtures.lobby.expected.sessionId&&next.unlockedBanterIds.includes(fixtures.secondSeason.expected.banterId)});
  await press('[aria-label="收起冤家闲话"]');await reloadContinue();await check('permanent collection survives a browser refresh',`${j(next.unlockedBanterIds)}.every(id=>JSON.parse(localStorage.getItem(${j(libraryKey)})).unlockedBanterIds.includes(id))`);
 });
 await scenario('system-reduced-motion',async()=>{
  await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await viewport(1280,720);await install(fixtures.lobby,{reducedMotion:false});await enter();await assertPerformance(fixtures.lobby,'system reduced motion');
  await check('system preference independently disables entrance and portrait animation',`getComputedStyle(document.querySelector('[data-ingredient-banter]')).animationName==='none'&&[...document.querySelectorAll('[data-ingredient-banter] .food-portrait *')].every(n=>getComputedStyle(n).animationName==='none')`);
  await send('Emulation.setEmulatedMedia',{features:[]});
 });
 await scenario('debug-preview-never-collects',async()=>{
  await viewport(1280,800);await install(fixtures.lobby);const manualBefore=await manual(),saveBefore=await ev(`localStorage.getItem(${j(saveKey)})`),libraryBefore=await ev(`localStorage.getItem(${j(libraryKey)})`);
  for(const type of ['keyDown','keyUp'])await send('Input.dispatchKeyEvent',{type,key:'D',code:'KeyD',windowsVirtualKeyCode:68,modifiers:9});
  await wait('!!document.querySelector("[data-debug-banter]")');await press('[data-debug-banter]');
  await wait('!!document.querySelector("[data-banter-preview=true]")');await screenshot('banter-debug-isolated');
  await press('[aria-label="收起冤家闲话"]');await wait('!document.querySelector("[data-banter-preview=true]")');
  await check('debug preview preserves permanent library exactly',`localStorage.getItem(${j(libraryKey)})===${j(libraryBefore)}`);
  await check('debug preview preserves all real save bytes exactly',`localStorage.getItem(${j(saveKey)})===${j(saveBefore)}`);
  await check('debug preview keeps every manual slot',`${j(await manual())}===${j(manualBefore)}`);
 });
 await check('ordinary QA never registered a service worker','navigator.serviceWorker.getRegistrations().then(r=>r.length===0)');
}catch(error){report.failures.push({name:'suite',error:String(error.stack??error)});}
finally{
 if(b){report.consoleErrors=[...b.errors];b.close();}
 report.ok=!report.failures.length&&!report.consoleErrors.length&&report.checks.every(check=>check.ok);
 writeFileSync(new URL('banter-report.json',root),j(report,null,2));
 console.log(j({ok:report.ok,checks:report.checks.length,layouts:report.layouts.length,failures:report.failures.length,consoleErrors:report.consoleErrors.length}));
 if(!report.ok)process.exitCode=1;
}
