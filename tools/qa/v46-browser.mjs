import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {headlessClient,pause} from './headless-client.mjs';
import {inspectHomeSurface} from './v43-home.mjs';

const root=new URL('../../artifacts/v4.6-qa/',import.meta.url),base=process.env.QA_BASE_URL??'http://127.0.0.1:4173/',j=JSON.stringify;
mkdirSync(root,{recursive:true});
const input=JSON.parse(readFileSync(new URL('fixtures.json',root),'utf8')),{fixtures,seeds,invalidSeed,keys,chefModifiers,stickers,categories}=input;
const build=JSON.parse(readFileSync(new URL('../../dist/pwa-build.json',import.meta.url),'utf8'));
const only=process.argv.find(arg=>arg.startsWith('--viewport='))?.slice(11);
const sizes=[[1280,720],[1280,800],[1440,900],[320,844],[390,844]].filter(([w,h])=>!only||only===`${w}x${h}`);
const report={version:'4.6.0',artifactBuild:build.build,base,headless:true,isolatedStorage:true,
  scope:'Native CDP input/click/hover on URL challenges, imported seed configuration, modifiers, sharing, 24-sticker gallery and isolated debug preview. Official four-slot checkpoints; no browser-side business-store calls; no claim of 60 complete playthroughs.',
  checks:[],layouts:[],actions:[],clipboard:[],storage:[],failures:[],consoleErrors:[]};
let b,clipboardPermission='unavailable';

/** Check the entire visible feature surface, allowing intentional internal readers to scroll. */
function inspectFeature(selector){
  const scope=document.querySelector(selector),issues=[];
  if(document.documentElement.scrollWidth>innerWidth+1)issues.push('document horizontal overflow');
  if(innerWidth>=1000&&document.documentElement.scrollHeight>innerHeight+1)issues.push('desktop whole-page scrolling');
  if(!scope)return{issues:[...issues,'missing feature '+selector]};
  const bounds=scope.getBoundingClientRect();
  if(innerWidth>=1000&&selector==='.app-shell'&&bounds.height>innerHeight+1)issues.push('desktop app exceeds 100dvh');
  const toast=document.querySelector('[data-sticker-toast]');
  if(toast){
    const r=toast.getBoundingClientRect();if(r.left< -1||r.right>innerWidth+1)issues.push('stamp toast leaves horizontal safe area');
    if(getComputedStyle(toast).pointerEvents!=='none')issues.push('stamp toast captures interaction');
    const controls=[...document.querySelectorAll('button,input,select,summary')].filter(n=>!n.disabled&&n.getClientRects().length&&!n.closest('[inert],[hidden],[aria-hidden=true]'));
    for(const control of controls){const q=control.getBoundingClientRect();if(q.top<0||q.bottom>innerHeight||q.left<0||q.right>innerWidth)continue;const x=q.x+q.width/2,y=q.y+q.height/2;if(x>r.left&&x<r.right&&y>r.top&&y<r.bottom)issues.push('stamp overlaps control '+control.textContent.trim().slice(0,35));}
  }
  const badgeRecords=[...document.querySelectorAll('.chef-badges [data-chef-modifier]')].map(n=>{const r=n.getBoundingClientRect();if(r.left< -1||r.right>innerWidth+1)issues.push('chef stamp outside horizontal viewport');return{id:n.dataset.chefModifier,width:r.width,height:r.height};});
  return{width:innerWidth,height:innerHeight,document:{width:document.documentElement.scrollWidth,height:document.documentElement.scrollHeight},feature:{width:bounds.width,height:bounds.height},badgeRecords,issues:[...new Set(issues)]};
}

try{
  if(build.version!=='4.6.0')throw Error('Build v4.6.0 before running this browser suite');
  b=await headlessClient(root,10566);
  const {ev,send,wait,press,click,key,viewport,screenshot}=b;
  const check=(name,ok,details)=>{report.checks.push({name,ok:Boolean(ok),...(details===undefined?{}:{details})});if(!ok)throw Error(name);};
  const expect=async(name,expression)=>check(name,await ev(expression));
  const scenario=async(name,run)=>{try{await run();}catch(error){report.failures.push({name,error:String(error.stack??error)});await screenshot(name+'-failure').catch(()=>{});console.error('FAIL',name,error.message);}};
  const raw=key=>ev(`localStorage.getItem(${j(key)})`);
  const bank=()=>ev(`JSON.parse(localStorage.getItem(${j(keys.save)}))`);
  const manual=()=>ev(`JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem(${j(keys.save)})).slots).filter(([id])=>id!=='autosave')))`);
  const fingerprint=()=>ev(`JSON.stringify([localStorage.getItem(${j(keys.save)}),localStorage.getItem(${j(keys.stickers)}),localStorage.getItem(${j(keys.library)})])`);
  const title=()=>wait('!!document.querySelector(".v33-title-screen")');
  const install=async(fixture,challenge)=>{
    await send('Page.navigate',{url:new URL('?qa=1',base).href});await title();
    await ev(`localStorage.clear();for(const[k,v]of Object.entries(${j(fixture.data)}))localStorage.setItem(k,v)`);
    await send('Page.navigate',{url:new URL(`?qa=1${challenge===undefined?'':'&seed='+encodeURIComponent(challenge)}`,base).href});await title();
    await pause(120);
  };
  const audit=async(name,selector)=>{
    await pause(80);const glyphs=await ev(`(${inspectHomeSurface})(${j(selector)})`),feature=await ev(`(${inspectFeature})(${j(selector)})`);
    const issues=[...new Set([...glyphs.issues,...feature.issues])];report.layouts.push({name,...glyphs,feature,issues});
    check('layout '+name,!issues.length,issues);
  };
  const fill=async(selector,text)=>{
    await ev(`(()=>{const field=document.querySelector(${j(selector)});if(!field)throw Error('Missing text input');field.scrollIntoView({block:'nearest'});field.focus();field.select();})()`);
    await send('Input.insertText',{text});await pause(120);
  };
  const checkbox=async(label,wanted)=>{
    const marker='qa46-checkbox-'+Date.now();const current=await ev(`(()=>{const input=[...document.querySelectorAll('input[type=checkbox]')].find(n=>n.getAttribute('aria-label')===${j(label)}||n.closest('label')?.textContent.includes(${j(label)}));if(!input)throw Error('Missing checkbox '+${j(label)});input.dataset.qa46=${j(marker)};return input.checked;})()`);
    if(current!==wanted)await press(`[data-qa46="${marker}"]`);
  };
  const hover=async selector=>{
    await ev(`document.querySelector(${j(selector)})?.scrollIntoView({block:'nearest'})`);await pause(60);
    const point=await ev(`(()=>{const n=document.querySelector(${j(selector)}),r=n.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2};})()`);
    await send('Input.dispatchMouseEvent',{type:'mouseMoved',...point});
  };
  const clearHover=()=>send('Input.dispatchMouseEvent',{type:'mouseMoved',x:1,y:1});
  const unlockDebug=async()=>{for(const type of ['keyDown','keyUp'])await send('Input.dispatchKeyEvent',{type,key:'D',code:'KeyD',windowsVirtualKeyCode:68,modifiers:9});await wait('!!document.querySelector("#global-debug-panel")');};
  const openArchive=async()=>{
    if(await ev('!!document.querySelector("[data-title-action=archives]")'))await press('[data-title-action=archives]');
    else if(await ev('!!document.querySelector(".social-focus-frame")'))await click('档案');
    else await press('.archive-entry');
    await click('手账贴纸簿');await wait('!!document.querySelector("[data-sticker-book]")');
  };
  const openSharing=async()=>{
    if(await ev('!!document.querySelector("[data-seed-share]")'))return;
    if(await ev('!!document.querySelector(".battle-topbar")'))await click('音效/设置');else await click('存档');
    await wait('!!document.querySelector("[data-seed-share]")');
  };
  const copyBoth=async(name)=>{
    await openSharing();const code=await ev('document.querySelector("[data-seed-share]").dataset.seedShare');
    let mode='real-navigator-clipboard';
    try{await ev(`navigator.clipboard.readText().then(value=>{window.__qa46ClipboardBackup=value;})`);await ev(`navigator.clipboard.writeText('qa46-clipboard-probe')`);check('real clipboard probe '+name,await ev(`navigator.clipboard.readText().then(value=>value==='qa46-clipboard-probe')`));}
    catch(error){mode='isolated-clipboard-stub';await ev(`Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async value=>{window.__qa46Clipboard=value;},readText:async()=>window.__qa46Clipboard}})`);report.clipboard.push({name,mode,permission:clipboardPermission,reason:String(error.message??error)});}
    try{await press('[data-seed-share] button:first-child');await wait(`document.querySelector('.seed-share-feedback').textContent==='已复制种子码'`);
    check('copy seed value '+name,await ev(`navigator.clipboard.readText().then(value=>value===${j(code)})`));
    await press('[data-seed-share] button:last-child');await wait(`document.querySelector('.seed-share-feedback').textContent==='已复制挑战链接'`);
    const link=await ev('navigator.clipboard.readText()'),url=new URL(link);
    check('challenge link keeps path and exact seed '+name,url.pathname===new URL(base).pathname&&url.searchParams.get('seed')===code&&!url.hash&&[...url.searchParams].length===1,{link,code});
    report.clipboard.push({name,mode,permission:clipboardPermission,seed:code,link});
    report.actions.push({name,kind:'two-copy-buttons',method:'native CDP pointer',clipboard:mode});
    await audit('sharing-'+name,'[data-seed-share]');
    if(await ev('!!document.querySelector("[role=dialog][aria-modal=true]")'))await key('Escape');
    return code;}finally{if(mode==='real-navigator-clipboard')await ev(`(async()=>{if(typeof window.__qa46ClipboardBackup==='string'){await navigator.clipboard.writeText(window.__qa46ClipboardBackup);delete window.__qa46ClipboardBackup;}})()`);}
  };
  try{await send('Browser.grantPermissions',{origin:new URL(base).origin,permissions:['clipboardReadWrite','clipboardSanitizedWrite']});clipboardPermission='granted';}
  catch(error){clipboardPermission=String(error.message??error);}

  for(const [width,height]of sizes){const name=`${width}x${height}`;await viewport(width,height);
    await scenario('url-challenge-'+name,async()=>{
      const seed=seeds.find(row=>row.modifierMask===3);await install(fixtures.locked,seed.code);
      check('URL arrival preserves exact legacy four-slot bank '+name,await raw(keys.save)===fixtures.locked.data[keys.save]);
      await expect('URL guide remains on title '+name,'!!document.querySelector("[data-title-seed-challenge]")&&!document.querySelector(".social-focus-frame")');
      await audit('title-challenge-'+name,'.v33-title-screen');await screenshot('title-challenge-'+name);
      await press('[data-title-seed-challenge] button');await wait('!!document.querySelector("input[aria-label=冷库种子码]")');
      await expect('challenge enters populated dossier '+name,`document.querySelector('input[aria-label="冷库种子码"]').value===${j(seed.code)}`);
      check('opening dossier preserves every old slot '+name,await raw(keys.save)===fixtures.locked.data[keys.save]);
      await fill('input[aria-label="冷库种子码"]',invalidSeed);
      await expect('bad checksum is inline and blocks starting '+name,`!!document.querySelector('.v46-seed-message.invalid')&&document.querySelector('.v32-dossier-footer button:last-child').disabled`);
      await fill('input[aria-label="冷库种子码"]',`  ${seed.code.toLowerCase()}  `);
      await expect('valid seed echoes exact two modifiers and origin '+name,`document.querySelectorAll('.v46-chef-options input:checked').length===2&&document.querySelector('.v32-dossier-desk').dataset.dossierSelected==='debt_broker'&&document.querySelector('select[aria-label="赛制"]').value==='compact_3d'&&document.querySelector('select[aria-label="难度"]').value==='rookie'`);
      await checkbox('跳过剧情演出',true);await audit('dossier-seed-'+name,'.v32-dossier-desk');await screenshot('dossier-seed-'+name);
      const manualBefore=await manual();await press('.v32-dossier-footer button:last-child');await wait('!!document.querySelector(".social-focus-frame")');
      await expect('chef HUD has imported exact active stamps '+name,`document.querySelectorAll('.chef-badges [data-chef-modifier]').length===2&&!!document.querySelector('.chef-badges [data-chef-modifier="overexposed"]')&&!!document.querySelector('.chef-badges [data-chef-modifier="double_grudge"]')`);
      const current=(await bank()).slots.autosave.snapshot.season;
      check('overexposed starts stage-one music without faking potato evolution '+name,current.storyState?.potatoStage===0&&await ev(`document.querySelector('[data-audio-stage]')?.dataset.audioStage==='1'&&Number(getComputedStyle(document.querySelector('.coldroom-shell')).getPropertyValue('--cold-light-level'))>=.5`));
      check('only deliberate start replaces autosave '+name,current.config.rngSeed===seed.rngSeed&&current.config.seedCodeImported===true&&current.config.chefModifiers.join(',')===seed.chefModifiers.join(','));
      check('deliberate challenge preserves three manual slots '+name,await manual()===manualBefore);
      await hover('.chef-badges [data-chef-modifier="overexposed"]');await wait(`!!document.querySelector(${j('[data-game-tooltip-panel="chef.overexposed"]')})`);
      await expect('real chef hover shows full public rule '+name,`document.querySelector('[data-game-tooltip-panel="chef.overexposed"]').textContent.includes('1.35')`);
      await audit('chef-tooltip-'+name,'[data-game-tooltip-panel="chef.overexposed"]');await clearHover();
      await audit('social-chef-'+name,'.app-shell');await screenshot('social-chef-'+name);
      await copyBoth(name);check('copy buttons preserve manual bank '+name,await manual()===manualBefore);
      report.storage.push({name,arrival:'all four exact',afterStart:'manual three exact',challengeSeed:seed.code});
    });
    await scenario('sticker-gallery-'+name,async()=>{
      await install(fixtures.fullBook);const before=await fingerprint();await openArchive();
      await expect('24 unlocked stickers and full progress '+name,`document.querySelectorAll('[data-sticker-book] [data-sticker-id]').length===24&&document.querySelectorAll('[data-sticker-book] [data-sticker-id][data-unlocked=true]').length===24&&document.querySelector('.sticker-book-progress progress').value===24`);
      await audit('stickers-all-'+name,'[data-sticker-book]');await screenshot('stickers-all-'+name);
      for(const [index,category]of categories.entries()){
        await press(`.sticker-filters button:nth-child(${index+2})`);
        await expect('six stickers in '+category.id+' '+name,`document.querySelectorAll('[data-sticker-id]').length===6&&[...document.querySelectorAll('[data-sticker-id]')].every(n=>${j(stickers.filter(sticker=>sticker.category===category.id).map(sticker=>sticker.id))}.includes(n.dataset.stickerId))`);
        await audit('stickers-'+category.id+'-'+name,'[data-sticker-book]');
      }
      await press('.sticker-filters button:first-child');await press('[data-sticker-id="first_checkin"]');await expect('click reveals real unlock date '+name,`document.querySelector('[data-sticker-detail="first_checkin"]').textContent.includes('2026')`);
      await hover('[data-sticker-id="first_checkin"]');await wait('!!document.querySelector("[data-game-tooltip-panel]")');await expect('sticker hover includes description and date '+name,`document.querySelector('[data-game-tooltip-panel]').textContent.includes('首个主赛')&&document.querySelector('[data-game-tooltip-panel]').textContent.includes('2026')`);await clearHover();
      check('browsing/filtering/hover keeps all persistent bytes '+name,await fingerprint()===before);await key('Escape');
    });
    await scenario('debug-stamp-isolation-'+name,async()=>{
      await install(fixtures.locked);const before=await fingerprint();await unlockDebug();
      await wait('!!document.querySelector("[data-debug-v46]")');await audit('debug-sandbox-'+name,'#global-debug-panel');
      await press('[data-debug-sticker-preview]');await wait('!!document.querySelector("[data-sticker-toast][data-sticker-preview=true]")');
      await expect('stamp contains readable unlock title '+name,`document.querySelector('[data-sticker-toast]').textContent.includes('入库报到')`);await audit('debug-stamp-'+name,'[data-sticker-toast]');await screenshot('debug-stamp-'+name);
      check('debug stamp cannot write saves or sticker archive '+name,await fingerprint()===before);
      await wait('!document.querySelector("[data-sticker-toast][data-sticker-preview=true]")');
      check('preview dismissal keeps exact persistent bytes '+name,await fingerprint()===before);
      report.actions.push({name,kind:'debug-stamp-preview',method:'native Alt+Shift+D and pointer',persistentBytes:'unchanged'});
    });
  }

  await scenario('same-code-new-attempt-save-and-refresh',async()=>{
    await viewport(1280,800);const seed=seeds[3];await install(fixtures.locked,seed.code);const kept=await manual();
    const enter=async()=>{await checkbox('跳过剧情演出',true);await press('.v32-dossier-footer button:last-child');await wait('!!document.querySelector(".social-focus-frame")');};
    await press('[data-title-seed-challenge] button');await wait('!!document.querySelector("input[aria-label=冷库种子码]")');await enter();const first=(await bank()).slots.autosave;
    await click('主菜单');await wait('!!document.querySelector(".v33-title-screen")');await press('[data-title-action=new]');await wait('!!document.querySelector("input[aria-label=冷库种子码]")');await fill('input[aria-label=冷库种子码]',seed.code);await enter();const second=(await bank()).slots.autosave;
    check('same code retains semantic random salt but gets a fresh durable save identity',first.snapshot.season.sessionId===second.snapshot.season.sessionId&&first.meta.runId!==second.meta.runId&&second.meta.runId===second.snapshot.season.runInstanceId);
    check('repeated same-code start preserves all manual slots',await manual()===kept);
    await send('Page.reload');await title();await press('[data-title-action=continue]');await wait('!!document.querySelector(".social-focus-frame")');const restored=(await bank()).slots.autosave;
    check('refresh resumes the second attempt with exact seed and modifier conditions',restored.meta.runId===second.meta.runId&&restored.snapshot.season.config.rngSeed===seed.rngSeed&&restored.snapshot.season.config.chefModifiers.join(',')===seed.chefModifiers.join(','));
    check('refresh still protects all manual slots',await manual()===kept);await audit('same-code-refresh-1280x800','.app-shell');
  });

  await scenario('locked-and-unlocked-chef-controls',async()=>{
    await viewport(390,844);await install(fixtures.locked);const before=await raw(keys.save);await press('[data-title-action=new]');await wait('!!document.querySelector("input[aria-label=冷库种子码]")');
    await expect('first-play chef control is locked','.v46-chef-lock'&&`!!document.querySelector('.v46-chef-lock')&&document.querySelectorAll('.v46-chef-options input').length===0`);check('new dossier keeps old bank until start',await raw(keys.save)===before);
    await install(fixtures.chefUnlocked);await press('[data-title-action=new]');await wait('!!document.querySelector(".v46-chef-options input")');
    for(const chef of chefModifiers)await checkbox(chef.name,true);
    await expect('all five explicitly selected chef options','document.querySelectorAll(".v46-chef-options input:checked").length===5');
    await checkbox('跳过剧情演出',true);await press('.v32-dossier-footer button:last-child');await wait('!!document.querySelector(".social-focus-frame")');
    await expect('all-five HUD and save config agree',`document.querySelectorAll('.chef-badges [data-chef-modifier]').length===5&&JSON.parse(localStorage.getItem(${j(keys.save)})).slots.autosave.snapshot.season.config.chefModifiers.length===5`);
    for(const [w,h]of [[1280,720],[1280,800],[1440,900],[320,844],[390,844]]){await viewport(w,h);await audit(`social-all-five-${w}x${h}`,'.app-shell');}
  });
  await scenario('URL-invalid-mask0-mask31',async()=>{
    await viewport(1280,800);
    for(const mask of [0,31]){
      const seed=seeds.find(row=>row.modifierMask===mask);await install(fixtures.locked,seed.code);check('URL mask '+mask+' is read-only',await raw(keys.save)===fixtures.locked.data[keys.save]);
      await press('[data-title-seed-challenge] button');await wait('!!document.querySelector("input[aria-label=冷库种子码]")');await expect('mask '+mask+' exact imported controls',`document.querySelectorAll('.v46-chef-options input:checked').length===${mask===31?5:0}`);
    }
    await install(fixtures.locked,invalidSeed);await expect('invalid URL seed shows readable error without autostart',`document.body.textContent.includes('校验')&&!document.querySelector('.social-focus-frame')`);
    check('invalid URL never alters old bank',await raw(keys.save)===fixtures.locked.data[keys.save]);
  });
  await scenario('historical-retroactive-stamps',async()=>{
    await install(fixtures.historical);const saved=await raw(keys.save);await openArchive();
    const record=await ev(`JSON.parse(localStorage.getItem(${j(keys.stickers)}))`);
    check('affirmative legacy endings/banter quietly backfill expected stamps',fixtures.historical.expected.stickerIds.every(id=>record.unlocked[id]));
    await expect('retroactive sync never emits stamp overlay','!document.querySelector("[data-sticker-toast]")');check('retroactive sync preserves exact legacy bank',await raw(keys.save)===saved);
  });
  await scenario('clipboard-rejection-feedback',async()=>{
    await viewport(1280,800);await install(fixtures.chefUnlocked);await press('[data-title-action=continue]');await wait('!!document.querySelector(".social-focus-frame")');await openSharing();const before=await fingerprint();
    await ev(`Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>{throw Error('qa46 deliberate permission rejection');}}})`);
    await press('[data-seed-share] button:first-child');await wait(`document.querySelector('.seed-share-feedback').textContent.includes('复制失败')`);
    await expect('rejected clipboard never claims copied',`!document.querySelector('.seed-share-feedback').textContent.includes('已复制')`);check('failed copying has no persistent effects',await fingerprint()===before);
    report.clipboard.push({name:'deliberate-rejection',mode:'isolated-rejection-stub',expected:'visible manual-copy guidance'});
  });
  await expect('ordinary QA registers no service worker','navigator.serviceWorker.getRegistrations().then(registrations=>registrations.length===0)');
}catch(error){report.failures.push({name:'suite',error:String(error.stack??error)});}
finally{
  if(b){report.consoleErrors=[...b.errors];b.close();}
  report.ok=!report.failures.length&&!report.consoleErrors.length&&report.checks.every(check=>check.ok);
  writeFileSync(new URL(only?'browser-report-'+only+'.json':'browser-report.json',root),j(report,null,2));
  console.log(j({ok:report.ok,checks:report.checks.length,layouts:report.layouts.length,actions:report.actions.length,clipboardModes:[...new Set(report.clipboard.map(item=>item.mode))],failures:report.failures,consoleErrors:report.consoleErrors}));
  if(!report.ok)process.exitCode=1;
}
