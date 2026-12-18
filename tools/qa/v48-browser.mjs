import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {headlessClient,pause} from './headless-client.mjs';
import {inspectBattleLayout} from './battle-layout.mjs';
import {inspectHomeSurface} from './v43-home.mjs';

const root=new URL('../../artifacts/v4.8-qa/',import.meta.url),base=process.env.QA_BASE_URL??'http://127.0.0.1:4198/baba-gambit/',j=JSON.stringify;
mkdirSync(root,{recursive:true});const {fixtures,keys}=JSON.parse(readFileSync(new URL('fixtures.json',root),'utf8'));
const report={version:'4.8.0',headless:true,isolatedStorage:true,base,
 scope:'Official four-slot save checkpoints, supplied gallery unlocks, native CDP keyboard/pointer interactions and transient compositor screenshots; not a natural sixty-game completion or natural acquisition of every sticker.',checks:[],layouts:[],actions:[],failures:[],consoleErrors:[]};let b;
const sizes=[[1280,720],[1280,800],[1440,900],[320,844],[390,844]];
const scenes=['prologue_fall','prologue_coldroom','intermission_first_blood','intermission_mid_pressure','intermission_final_eve','ending_false_victory','ending_michelin','ending_solanine','ending_dealer','ending_eliminated'];

try{
 b=await headlessClient(root,Number(process.env.QA_PORT??10588));const {ev,send,wait,press,click,key,viewport,screenshot}=b;
 const check=(name,ok,details)=>{report.checks.push({name,ok:!!ok,details});if(!ok)throw Error(name+' '+j(details));};
 const test=async(name,run)=>{if(process.env.QA_SCENARIO&&!name.startsWith(process.env.QA_SCENARIO))return;try{await run();}catch(e){report.failures.push({name,error:e.stack??String(e)});await screenshot(name+'-failure').catch(()=>{});}finally{writeFileSync(new URL('browser-partial.json',root),j(report,null,2));}};
 const nativeKey=async(k,code,num)=>{for(const type of ['keyDown','keyUp'])await send('Input.dispatchKeyEvent',{type,key:k,code,windowsVirtualKeyCode:num});};
 const title=()=>wait('!!document.querySelector(".v33-title-screen")');
 const bank=()=>ev(`JSON.parse(localStorage.getItem(${j(keys.save)}))`);
 const manuals=()=>ev(`JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem(${j(keys.save)})).slots).filter(([id])=>id!=='autosave')))`);
 const fingerprint=()=>ev(`JSON.stringify([localStorage.getItem(${j(keys.save)}),localStorage.getItem(${j(keys.stickers)})])`);
 const install=async(fixture,{motion=false,speed='1x',popups=true}={})=>{
  const data={...fixture.data};data[keys.presentation]=j({version:1,state:{bgmEnabled:false,sfxEnabled:false,bgmVolume:.38,sfxVolume:.8,reducedMotion:!motion,aiSpeed:speed}});data[keys.recap]=j({version:1,state:{popupsEnabled:popups}});
  await send('Page.navigate',{url:base+'?qa=1'+(motion?'&qaTactile=1':'')});await title();await ev(`localStorage.clear();for(const[k,v]of Object.entries(${j(data)}))localStorage.setItem(k,v)`);await send('Page.reload');await title();await pause(120);
 };
 const layout=async(name,selector='.v33-title-screen',battle=false)=>{const result=await ev(`(${battle?inspectBattleLayout:inspectHomeSurface})(${j(selector)})`);if(innerDesktop(result)&&result.document?.height>result.height)result.issues.push('desktop page exceeds viewport');report.layouts.push({name,...result});check('layout '+name,!result.issues.length,result.issues);};
 const innerDesktop=result=>result.width>=1000;
 const start=async fixture=>{await install(fixture);await press('[data-title-action=continue]');await wait('!!document.querySelector(".battle-frame[data-keyboard-scope=table]")');await pause(100);};
 const bodyFocus=()=>ev('document.activeElement instanceof HTMLElement&&document.activeElement.blur()');
 const openBook=async()=>{await press('[data-title-action=archives]');await click('手账贴纸簿');await wait('!!document.querySelector("[data-sticker-book]")');};
 const skipReveal=async()=>{if(await ev('!!document.querySelector(".reveal-curtain")'))await key('Escape');};
 const hotkeyFor=async text=>ev(`(()=>{const n=[...document.querySelectorAll('.battle-stage button')].find(n=>n.textContent.includes(${j(text)}));if(!n)throw Error('Missing table option '+${j(text)});return n.dataset.tableHotkey;})()`);
 const auctionRound=async(round,{keyboard=false}={})=>{
  if(keyboard){await bodyFocus();await nativeKey('Enter','Enter',13);await wait('!!document.querySelector("input[aria-label=本轮暗标]")');const digit=await hotkeyFor('出价 0');check('zero bid has numeric shortcut '+round,!!digit,digit);await bodyFocus();await nativeKey(digit,'Digit'+digit,48+Number(digit));await nativeKey('Enter','Enter',13);}
  else{await click('公开表态，进入暗拍');await click('出价 0');await click('锁定暗标，等待揭晓');}
  await pause(80);await skipReveal();await wait(`document.querySelector('.round-recap-bar')?.textContent.includes('第 ${round} 轮')`);
 };

 for(const [w,h]of sizes)await test(`layout-${w}x${h}`,async()=>{
  await viewport(w,h);await install(fixtures.fresh);const safe=await manuals();await wait('!!document.querySelector(".v33-title-art[data-title-art=pixel][data-pixel-ready=true] > img.v48-title-pixel")');
  await layout(`title-${w}x${h}`);check('title release '+w,await ev('document.querySelector(".v33-title-version").textContent.trim()==="4.8.0"'));
  const art=await ev(`(()=>{const n=document.querySelector('.v33-title-art[data-title-art=pixel][data-pixel-ready=true] > img.v48-title-pixel');return{tag:n.tagName,source:n.currentSrc||n.src||n.getAttribute('href')||getComputedStyle(n).backgroundImage,rendering:getComputedStyle(n).imageRendering,loaded:n.complete===undefined||n.complete&&n.naturalWidth>0};})()`);
  check('pixel title successfully loaded '+w,art.loaded&&art.rendering==='pixelated'&&art.source.includes('/baba-gambit/art/title/title_bg.'),art);if(w===1440)await screenshot('title-pixel');
  await openBook();await wait('document.querySelectorAll("[data-sticker-art][data-sticker-frame=pixel]").length===24');await layout(`stickers-locked-${w}x${h}`,'[data-sticker-book]');
  check('all 24 unearned stickers remain locked '+w,await ev('document.querySelectorAll("[data-sticker-art][data-sticker-frame=pixel][data-locked=true]").length===24'));
  if(w===1440)await screenshot('sticker-book-locked');await key('Escape');check('locked gallery protects manual slots '+w,await manuals()===safe);
  await install(fixtures.fullBook);const before=await fingerprint();await openBook();await wait('document.querySelectorAll("[data-sticker-art][data-sticker-frame=pixel][data-locked=false]").length===24');
  await wait('[...document.querySelectorAll("[data-sticker-art][data-sticker-frame=pixel] img")].every(n=>n.complete&&n.naturalWidth>0)');await layout(`stickers-pixel-${w}x${h}`,'[data-sticker-book]');
  check('all awarded art reuses processed transparent sprites '+w,await ev('[...document.querySelectorAll("[data-sticker-art][data-sticker-frame=pixel] img")].every(n=>n.currentSrc.includes("/art/processed/sprites/")&&getComputedStyle(n).imageRendering==="pixelated")'));
  if(w===1440)await screenshot('sticker-book-pixel');await press('[data-sticker-id=first_checkin]');check('sticker inspection never mutates saves or awards '+w,await fingerprint()===before);await key('Escape');
  await start(fixtures.blindAuction);const preserved=await manuals();await layout(`auction-initial-${w}x${h}`,'.battle-frame',true);
  check('read-only chart does not consume action digits '+w,await ev('!document.querySelector(".v3-main-panel [data-table-hotkey]")'));
  if(w>=1000)check('confirmation shortcut exists '+w,await ev('!!document.querySelector(".battle-stage [data-table-confirm=true]")'));
  await auctionRound(1,{keyboard:w>=1000});await wait('!!document.querySelector(".round-recap-card")');await layout(`recap-${w}x${h}`,'.round-recap-card');
  check('reduced-motion four beats settle immediately '+w,await ev('document.querySelector(".battle-frame").dataset.tactilePhase==="ready"'));
  check('reduced-motion has no moving chips or stamping '+w,!await ev('!!document.querySelector("[data-tactile-effect=chips],[data-tactile-effect=stamp]")'));
  await nativeKey('Enter','Enter',13);await wait('!document.querySelector(".round-recap-card")');await layout(`auction-after-recap-${w}x${h}`,'.battle-frame',true);
  check('recap continuation respects no-double-submit '+w,await ev('document.body.textContent.includes("先公开你的争夺意图")'));
  await press('.round-recap-bar');await wait('!!document.querySelector(".round-recap-card")');await key('Escape');await wait('!document.querySelector(".round-recap-card")');
  check('all keyboard and recap actions preserve manual slots '+w,await manuals()===preserved);
  await send('Page.reload');await title();await press('[data-title-action=continue]');await wait('!!document.querySelector(".battle-frame")');check('refresh restores public recap and reduced preference '+w,await ev(`!!document.querySelector('.round-recap-bar')&&JSON.parse(localStorage.getItem(${j(keys.presentation)})).state.reducedMotion===true`));
 });

 await test('keyboard-safety-and-drawers',async()=>{
  await viewport(1440,900);await start(fixtures.blindAuction);await bodyFocus();await nativeKey('Tab','Tab',9);await wait('!!document.activeElement?.closest(".battle-topbar,.battle-sidebar")');check('Tab focuses table rule/status hint',true);await pause(170);await key('Escape');
  await click('公开表态，进入暗拍');await press('input[aria-label="本轮暗标"]');const before=await ev('document.querySelector("input[aria-label=本轮暗标]").value');
  await nativeKey('1','Digit1',49);await send('Input.insertText',{text:'1'});check('focused number input keeps native editing',await ev('document.querySelector("input[aria-label=本轮暗标]").value')!==before);
  await nativeKey('Enter','Enter',13);check('focused input Enter does not submit',await ev('!!document.querySelector("input[aria-label=本轮暗标]")&&!document.querySelector(".reveal-curtain")'));
  await bodyFocus();const n=await hotkeyFor('出价 0');await nativeKey(n,'Digit'+n,48+Number(n));check('numeric shortcut selects zero exact bid',await ev('document.querySelector("input[aria-label=本轮暗标]").value==="0"'));
  await nativeKey(' ','Space',32);await pause(70);await skipReveal();await wait('!!document.querySelector(".round-recap-card")');await nativeKey(' ','Space',32);await wait('!document.querySelector(".round-recap-card")');
  check('Space closes receipt and advances once',await ev('document.body.textContent.includes("先公开你的争夺意图")'));
  await start(fixtures.blackAndWhite);await wait('document.querySelectorAll(".hand-card:not(:disabled)").length>0');await bodyFocus();const value=await ev('document.querySelector(".hand-card:not(:disabled)[data-table-hotkey]")?.dataset.tableHotkey');check('black/white card supports numeric select',!!value,value);await nativeKey(value,'Digit'+value,48+Number(value));
  check('numeric key highlights exactly one card',await ev('document.querySelectorAll(".hand-card[aria-pressed=true]").length===1'));await nativeKey('Enter','Enter',13);await pause(120);await skipReveal();await wait('!!document.querySelector(".round-recap-bar")');check('keyboard duel commits and legally settles',true);
 });

 await test('transient-chips-and-stamp',async()=>{
  await viewport(1440,900);await install(fixtures.blindAuction,{motion:true});await press('[data-title-action=continue]');await wait('!!document.querySelector(".battle-frame")');
  await ev(`(()=>{window.__qaTablePhases=[];const frame=document.querySelector('.battle-frame');const observer=new MutationObserver(()=>{const phase=frame.dataset.tactilePhase;if(phase&&window.__qaTablePhases.at(-1)!==phase)window.__qaTablePhases.push(phase);});observer.observe(frame,{attributes:true,attributeFilter:['data-tactile-phase']});})()`);
  await click('公开表态，进入暗拍');await click('出价 0');
  const effect=await ev(`(()=>{const n=[...document.querySelectorAll('.battle-stage button')].find(n=>n.textContent.includes('锁定暗标')),r=n.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2};})()`);
  await send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...effect});await send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...effect});
  await wait('!!document.querySelector("[data-tactile-effect=stamp]")');await screenshot('table-stamp');check('main confirmation creates public stamp feedback',true);
  await pause(50);await skipReveal();await wait('!!document.querySelector(".round-recap-bar")');
  await wait('!!document.querySelector("[data-tactile-effect=chips]")');await screenshot('table-chips');check('public settlement creates chip flight',true);
  await wait('document.querySelector(".battle-frame").dataset.tactilePhase==="ready"');const phases=await ev('window.__qaTablePhases');check('four public beats animate in order without gating decisions',j(phases.slice(-4))===j(['reveal','transfer','stamp','ready']),phases);
  await key('Escape');await wait('!document.querySelector(".round-recap-card")');await click('音效/设置');await wait('!!document.querySelector("[data-ai-speed=fast]")');await press('.battle-drawer [data-ai-speed=fast]');await key('Escape');
  if(await ev('!!document.querySelector("[data-round-continue]")'))await press('[data-round-continue]');await auctionRound(2);await wait('!!document.querySelector(".round-recap-card")');
  check('fast skips four-beat waiting immediately',await ev('document.querySelector(".battle-frame").dataset.tactilePhase==="ready"'));await screenshot('table-fast-recap');
 });

 await test('ten-scene-pixel-images-loaded',async()=>{
  await viewport(1440,900);await install(fixtures.fresh);const before=await fingerprint();
  for(const type of ['keyDown','keyUp'])await send('Input.dispatchKeyEvent',{type,key:'D',code:'KeyD',windowsVirtualKeyCode:68,modifiers:9});await wait('!!document.querySelector("[data-debug-art]")');await press('[data-debug-art]');await wait('!!document.querySelector("[data-art-gallery=debug]")');
  for(const [i,scene]of scenes.entries()){
   await press(`[data-art-scene="${scene}"]`);await wait(`document.querySelector('[data-story-art="${scene}"] image[data-story-pixel]')?.dataset.pixelReady==='true'`);
   const result=await ev(`(()=>{const n=document.querySelector('[data-story-art="${scene}"]'),image=n.querySelector('image[data-story-pixel]'),fallback=n.querySelector('[data-story-native-fallback]');return{scene:n.dataset.storyArt,source:new URL(image.href.baseVal,document.baseURI).href,ready:image.dataset.pixelReady==='true',fallbackHidden:getComputedStyle(fallback).visibility==='hidden'};})()`);
   check('provided story image replaces native illustration '+scene,result.ready&&result.fallbackHidden&&new RegExp(`/art/story/story_${String(i+1).padStart(2,'0')}\\.jpe?g$`).test(result.source),result);await layout('story-pixel-'+scene,'[data-art-proof=scene]');await press('[data-art-scene-close]');
  }
  check('all story previews preserve saves/awards',await fingerprint()===before);
 });
 check('ordinary QA never registers production worker',await ev('navigator.serviceWorker.getRegistrations().then(r=>r.length===0)'));
}catch(e){report.failures.push({name:'suite',error:e.stack??String(e)});}finally{
 if(b){report.consoleErrors=[...b.errors];b.close();}report.ok=!report.failures.length&&!report.consoleErrors.length&&report.checks.every(c=>c.ok);
 writeFileSync(new URL('browser-report.json',root),j(report,null,2));console.log(j({ok:report.ok,checks:report.checks.length,layouts:report.layouts.length,failures:report.failures,consoleErrors:report.consoleErrors}));if(!report.ok)process.exitCode=1;
}
