import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {headlessClient,pause} from './headless-client.mjs';
import {inspectBattleLayout} from './battle-layout.mjs';

// Isolated headless Chrome; the only raw-state read is a byte fingerprint for save restoration.
const root=new URL('../../artifacts/v4.1-qa/',import.meta.url),base=process.env.QA_BASE_URL??'http://127.0.0.1:4177/';mkdirSync(root,{recursive:true});
const fixtures=JSON.parse(readFileSync(new URL('fixtures.json',root),'utf8')),sizes=[[1280,720],[1280,800],[1440,900],[320,844],[390,844]],ids=['liarsDeck','buckshotRoulette','sniperPoker','hitStay','choicePoker','roulette24','pointRoulette','airPoker'],prefixes={liarsDeck:'liar',buckshotRoulette:'buckshot',sniperPoker:'sniper',hitStay:'hit',choicePoker:'cp',roulette24:'r24',pointRoulette:'point',airPoker:'air'},only=process.argv.find(a=>a.startsWith('--game='))?.slice(7),view=process.argv.find(a=>a.startsWith('--viewport='))?.slice(11);
const report={version:'4.1.0',milestone:'v4.1-M3',headless:true,isolatedStorage:true,checks:[],layouts:[],completions:[],failures:[],consoleErrors:[]};
if(process.argv.includes('--aggregate')){for(const id of ids){const source=JSON.parse(readFileSync(new URL(`play-report-${id}.json`,root),'utf8'));for(const key of ['checks','layouts','completions','failures','consoleErrors'])report[key].push(...source[key]);}report.ok=!report.failures.length&&!report.consoleErrors.length&&!report.layouts.some(l=>l.issues.length)&&report.checks.every(c=>c.ok)&&report.completions.length===40;writeFileSync(new URL('play-report.json',root),JSON.stringify(report,null,2));console.log(JSON.stringify({ok:report.ok,checks:report.checks.length,layouts:report.layouts.length,completions:report.completions.length,failures:report.failures.length,consoleErrors:report.consoleErrors.length}));process.exit(report.ok?0:1);}
const by=id=>`[data-testid="${id}"]`,saveKey='black-box-protocol-saves-v2',snapshot=`JSON.parse(localStorage.getItem('${saveKey}')).slots.autosave.snapshot`;
function inspectBrain(){const n=document.querySelector('.ai-inspector'),issues=[],doc=document.documentElement;if(doc.scrollWidth>innerWidth)issues.push('debug page x overflow');if(innerWidth>=1000&&doc.scrollHeight>innerHeight)issues.push('debug page y overflow');if(!n)return{width:innerWidth,height:innerHeight,issues:['inspector missing']};let htmlTextCount=0;for(const e of n.querySelectorAll('*')){if(!e.getClientRects().length)continue;const s=getComputedStyle(e);if([...e.childNodes].some(t=>t.nodeType===3&&t.textContent.trim())){htmlTextCount++;if(/hidden|clip/.test(s.overflowX)&&e.scrollWidth>e.clientWidth+1||/hidden|clip/.test(s.overflowY)&&e.scrollHeight>e.clientHeight+1)issues.push(`debug text clipped ${e.textContent.slice(0,60)}`);}}return {width:innerWidth,height:innerHeight,audited:{htmlTextCount},issues};}
let b;
try{
 b=await headlessClient(root,Number(process.env.QA_PORT??(9980+Math.max(0,ids.indexOf(only)))));const{ev,send,wait,press,key,viewport,screenshot}=b;
 const exists=selector=>ev(`!!document.querySelector(${JSON.stringify(selector)})`),enabled=id=>ev(`!!document.querySelector('${by(id)}')&&!document.querySelector('${by(id)}').disabled`);
 const check=async(name,expression)=>{const ok=Boolean(await ev(expression));report.checks.push({name,ok});if(!ok)throw Error(name);};
 const audit=async(name,brain=false)=>{await pause(110);const layout=await ev(`(${(brain?inspectBrain:inspectBattleLayout).toString()})()`);report.layouts.push({name,...layout});if(layout.issues.length)await screenshot(name+'-failure');else if(name.endsWith('-initial'))await screenshot(name);};
 const title=async()=>{await send('Page.navigate',{url:base});await wait('!!document.querySelector(".v33-title-screen")');};
 const manuals=()=>ev(`JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem('${saveKey}')).slots).filter(([id])=>id!=='autosave')))`);
 const rt=id=>`Object.values((${snapshot}).runtimeSnapshots).find(r=>r.pluginId===${JSON.stringify(id)})`;
 const publicProfile=id=>`(${rt(id)}).ui?.aiKernel?.profile`;
 const profile=async id=>ev(`(()=>{const p=${publicProfile(id)},events=p?.events??[];return{samples:events.length,events:events.map(e=>({id:e.id,visibility:e.visibility,values:e.values}))};})()`);
 const fill=async(id,value)=>{await press(by(id));await send('Input.dispatchKeyEvent',{type:'keyDown',key:'a',code:'KeyA',windowsVirtualKeyCode:65,modifiers:2});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'a',code:'KeyA',windowsVirtualKeyCode:65,modifiers:2});await send('Input.insertText',{text:String(value)});};
 const select=async(selector,value)=>{const index=await ev(`[...document.querySelector(${JSON.stringify(selector)}).options].findIndex(o=>o.value===${JSON.stringify(String(value))})`);if(index<0)throw Error('No matching selection '+value);await press(selector);await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Home',code:'Home',windowsVirtualKeyCode:36});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Home',code:'Home',windowsVirtualKeyCode:36});for(let i=0;i<index;i++){await send('Input.dispatchKeyEvent',{type:'keyDown',key:'ArrowDown',code:'ArrowDown',windowsVirtualKeyCode:40});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'ArrowDown',code:'ArrowDown',windowsVirtualKeyCode:40});}await key('Enter');};
 const toggleDebug=async()=>{for(const type of ['keyDown','keyUp'])await send('Input.dispatchKeyEvent',{type,key:'D',code:'KeyD',windowsVirtualKeyCode:68,modifiers:9});};
 const inspector=async(id,label)=>{await toggleDebug();await wait('!!document.querySelector("[data-testid=ai-debug-tab]")');await press(by('ai-debug-tab'));await wait('!!document.querySelector(".ai-inspector")');if(!await exists('[data-testid=ismcts-policy]')){await press('.global-debug-close');return null;}await check(label+'五画像与非空Top候选概率',`document.querySelectorAll('[data-ai-metric]').length===5&&document.querySelectorAll('[data-testid="ai-trace"]').length>0&&[...document.querySelectorAll('[data-testid="ai-trace"] header')].some(n=>n.textContent.includes(${JSON.stringify(id)}))&&document.querySelectorAll('[data-testid="ai-trace"]').length<=8&&!!document.querySelector('[data-testid=ismcts-policy]')`);await check(label+'透视不显示暗牌点数',`![...document.querySelectorAll('[data-testid="ai-trace"] p')].some(p=>/[♠♥♣♦]|暗牌值|敌方余点|秘密珠/.test(p.textContent))`);await audit(label+'-inspector',true);const evidence=await ev(`({metrics:Object.fromEntries([...document.querySelectorAll('[data-ai-metric]')].map(n=>[n.dataset.aiMetric,Number(n.textContent)])),traces:document.querySelectorAll('[data-testid="ai-trace"]').length})`);await press('.global-debug-close');await wait('!document.querySelector(".global-debug-backdrop")');return evidence;};
 const restore=async(id,label)=>{const fingerprint=`JSON.stringify({state:(${rt(id)}).state,rngStep:(${rt(id)}).rngStep,profile:${publicProfile(id)}})`,before=await ev(fingerprint),manual=await manuals();await send('Page.reload');await wait('!!document.querySelector(".v33-title-screen")');await press('[data-title-action="continue"]');await wait(`!!document.querySelector('${by(prefixes[id]+'-game')}')`);await pause(160);await check(label+'刷新局面/画像/游标逐字保留',`${fingerprint}===${JSON.stringify(before)}`);await check(label+'刷新三个手动槽不变',`${JSON.stringify(await manuals())}===${JSON.stringify(manual)}`);};
 const drain=async()=>{if(await exists('.reveal-curtain')){await key('Escape');return true;}if(await exists('[data-testid="round-recap-overlay"]')){await press(by('round-recap-continue'));return true;}if(await exists('.quick-look-overlay')){await press('.quick-look-ack');return true;}return false;};
 async function play(f,label){await title();await ev(`(()=>{localStorage.clear();for(const[k,v]of Object.entries(${JSON.stringify(f.data)}))localStorage.setItem(k,v);})()`);await send('Page.reload');await wait('!!document.querySelector(".v33-title-screen")');await check(label+'默认无debug残留',`!document.querySelector('.global-debug-layer')`);const manual=await manuals();await press('[data-title-action="continue"]');const game=by(prefixes[f.id]+'-game');await wait(`!!document.querySelector('${game}')`);await wait('!document.querySelector(".reveal-curtain")');await audit(label+'-initial');
  const before=await profile(f.id),recaps=new Set(),start=Date.now();const mechanics=new Set();let moves=0,restored=false,brain=null,done=false,peek=false,raised=0,profileMax=before.samples,lastPublicProfile=before;
  while(Date.now()-start<300000&&moves<1500){try{if(await drain())continue;if(!await exists(game)){done=true;break;}const p=await profile(f.id);profileMax=Math.max(profileMax,p.samples);lastPublicProfile=p;const bar=await ev(`document.querySelector('[data-testid="round-recap-bar"]')?.dataset.recapId??null`);if(bar)recaps.add(bar);
   const terminalWindow=await enabled(prefixes[f.id]+'-finish');const safe=terminalWindow||await enabled(prefixes[f.id]+'-next')||(f.id==='buckshotRoulette'?await enabled('buckshot-shoot-enemy'):f.id==='liarsDeck'?await enabled('liar-play')||await enabled('liar-challenge'):moves>0);
   if(safe&&(p.samples>before.samples||terminalWindow)&&!brain){brain=await inspector(f.id,label);if(brain){await restore(f.id,label);restored=true;continue;}}
   if(await enabled(prefixes[f.id]+'-finish')){await pause(150);if(await drain())continue;await audit(label+'-final');await press(by(prefixes[f.id]+'-finish'));await wait(`!document.querySelector('${game}')`);done=true;break;}
   if(await enabled(prefixes[f.id]+'-next')){await press(by(prefixes[f.id]+'-next'));moves++;continue;}
   if(!peek&&await enabled(prefixes[f.id]+'-peek')){await press(by(prefixes[f.id]+'-peek'));peek=true;continue;}
   if(f.id==='liarsDeck'){
    if(!peek&&await enabled('liar-peek')){await press(by('liar-peek'));peek=true;continue;}
    const cards=await ev(`[...document.querySelectorAll('[data-testid^="liar-card-"]:not(:disabled)')].map(n=>({id:n.dataset.testid,rank:n.dataset.liarRank,devil:n.dataset.liarDevil==='true'}))`);
    if(cards.length){const table=await ev('document.querySelector(".liar-table strong")?.textContent??""'),pick=cards.find(c=>!c.devil&&c.rank!=='Joker'&&!table.includes(c.rank))??cards.find(c=>!c.devil)??cards[0];await press(by(pick.id));if(await enabled('liar-play')){await press(by('liar-play'));moves++;continue;}}
    if(await enabled('liar-challenge')){await press(by('liar-challenge'));moves++;continue;}
   }
   if(f.id==='buckshotRoulette'){
    if(!peek&&await enabled('buckshot-peek')){await press(by('buckshot-peek'));peek=true;continue;}
    if(await enabled('buckshot-shoot-enemy')){const blank=await ev(`Boolean(document.querySelector('${by('buckshot-private')}')?.textContent.match(/后第1发[ ]*空包/))`);await press(by(blank?'buckshot-shoot-self':'buckshot-shoot-enemy'));moves++;continue;}
   }
   if(f.id==='sniperPoker'){
    if(!peek&&await enabled('sniper-peek')){await press(by('sniper-peek'));peek=true;continue;}
    if(raised<4&&await enabled('sniper-raise')){await fill('sniper-raise-input',1);await press(by('sniper-raise'));raised++;moves++;continue;}
    if(await enabled('sniper-check')){await press(by('sniper-check'));moves++;continue;}
    if(await enabled('sniper-call')){await press(by('sniper-call'));moves++;continue;}
    if(await enabled('sniper-lock')){await press(by('sniper-lock'));moves++;continue;}
   }
   if(f.id==='pointRoulette'){
    if(await enabled('point-fire')){await press(by('point-fire'));moves++;continue;}
    if(await enabled('point-swap')){await press(by('point-swap'));mechanics.add('tamper');moves++;continue;}
    if(await enabled('point-contribute')){await select(by('point-amount'),3);if(await enabled('point-trap'))await press(by('point-trap'));if(await enabled('point-contribute')){await press(by('point-contribute'));moves++;continue;}}
    if(await enabled('point-public')){await press(by('point-public'));moves++;continue;}
   }
   if(f.id==='roulette24'){
    if(await enabled('r24-plant')){await press(by('r24-plant'));mechanics.add('plant');moves++;continue;}
    if(await enabled('r24-pull')){
     // NPC settlement and its receipt commit separately. Read the real receipt
     // before retrying a control that has just become covered; never click through.
     await pause(160);if(await drain())continue;if(!await enabled('r24-pull'))continue;
     try{if(await enabled('r24-plan'))await press(by('r24-plan'));if(moves<15&&await enabled('r24-skip'))await press(by('r24-skip'));else if(await enabled('r24-pull'))await press(by('r24-pull'));moves++;}
     catch(error){if(!String(error).includes('round-recap-backdrop'))throw error;await drain();}continue;
    }
   }
   if(f.id==='hitStay'){
    const c=await ev(`document.querySelector('[data-testid^="hit-card-"]:not(:disabled)')?.getAttribute('data-testid')??null`);if(c){await press(by(c));moves++;continue;}
    if(await enabled('hit-check')){await press(by('hit-check'));moves++;continue;}
    if(await enabled('hit-call')){await press(by('hit-call'));moves++;continue;}
    if(await enabled('hit-hit')){
     if(await enabled('hit-plan'))await press(by('hit-plan'));
     const sum=await ev(`Number(document.querySelector('.hit-limit>span').textContent.split('本人总和')[1]?.split('·')[0].trim())`),limit=await ev(`Number(document.querySelector('.hit-limit>b').textContent.match(/[0-9]+/)?.[0])`),negative=await ev("document.querySelector('[data-testid=hit-private]')?.textContent.includes('负牌')===true");
     if(f.focus==='minus-reversal'){
      if(!hitReversalArmed){if(sum!==limit+1||!negative)throw Error('Rescue requires public own sum=limit+1 and legally purchased negative hint');await check(label+'超限一分且合法顶牌为负',`Number(document.querySelector('.hit-limit>span').textContent.split('本人总和')[1]?.split('·')[0].trim())===${limit+1}&&document.querySelector('[data-testid=hit-private]').textContent.includes('负牌')`);hitReversalArmed=true;await press(by('hit-hit'));await wait(`Number(document.querySelector('.hit-limit>span').textContent.split('本人总和')[1]?.split('·')[0].trim())===${limit}`);report.checks.push({name:label+'真实负牌将本人从超限拉回上限',ok:true});}
      else await press(by('hit-stay'));
     }else if(negative||sum<limit||moves%6===0)await press(by('hit-hit'));else await press(by('hit-stay'));
     moves++;continue;
    }
   }
   if(f.id==='choicePoker'){
    if(await enabled('cp-draw')){await press(by('cp-draw'));mechanics.add('exchange');moves++;continue;}
    if(await enabled('cp-start')){if(await enabled('cp-plan'))await press(by('cp-plan'));await press(by('cp-start'));moves++;continue;}
    if(await enabled('cp-allin')&&!mechanics.has('low')){await press(by('cp-allin'));moves++;continue;}
    if(await enabled('cp-raise-10')&&moves%3!==2){await press(by('cp-raise-10'));moves++;continue;}
    if(await enabled('cp-stop')){await press(by('cp-stop'));moves++;continue;}
    if(await enabled('cp-low')){await press(by('cp-low'));mechanics.add('low');moves++;continue;}
   }
   if(f.id==='airPoker'){
    if(await enabled('air-metal-submit')){await press(by('air-metal-submit'));mechanics.add('metal-seal');moves++;continue;}
    if(await enabled('air-check')){if(await enabled('air-plan'))await press(by('air-plan'));await press(by('air-check'));mechanics.add('check');moves++;continue;}
    if(await enabled('air-call')){if(await enabled('air-plan'))await press(by('air-plan'));await press(by('air-call'));mechanics.add('call');moves++;continue;}
    if(await enabled('air-strongest')){await press(by('air-strongest'));if(await enabled('air-alternative')&&!mechanics.has('alternative')){await press(by('air-alternative'));mechanics.add('alternative');}await press(by('air-hand-submit'));mechanics.add('five-card-showdown');moves++;continue;}
    if(await enabled('air-fold')){await press(by('air-fold'));mechanics.add('fold');moves++;continue;}
   }
   await pause(120);
  }catch(error){if(/Blocked control|Missing control/.test(String(error))&&(await exists('[data-testid=round-recap-overlay]')||await exists('.reveal-curtain'))){await drain();continue;}throw error;}}
  if(!done)throw Error('Incomplete actual game '+f.id);if(!recaps.size)throw Error('No actual public recaps');if(profileMax<=before.samples)throw Error('Profile did not learn any public action');if(!brain||!restored)throw Error('No live inspector/restoration at a human window');await check(label+'手动三个槽完整保留',`${JSON.stringify(await manuals())}===${JSON.stringify(manual)}`);report.completions.push({name:label,game:f.id,seed:f.seed,moves,recaps:recaps.size,profileBefore:before.samples,profileMax,publicProfile:lastPublicProfile,inspector:brain,restored,peeked:peek,raised,elapsedMs:Date.now()-start});console.log('COMPLETE',label,JSON.stringify(report.completions.at(-1)));
 }
 for(const id of ids.filter(id=>!only||id===only))for(const[w,h]of sizes.filter(([w,h])=>!view||view===`${w}x${h}`)){const i=sizes.findIndex(s=>s[0]===w&&s[1]===h),f=fixtures.filter(f=>f.id===id)[i%2],label=`${id}-${w}x${h}`;await viewport(w,h);try{await play(f,label);report.checks.push({name:label+'完整实玩',ok:true});}catch(e){report.failures.push({name:label,error:String(e.stack??e),dom:await ev('document.body.innerText.slice(-2800)').catch(()=>null)});await screenshot(label+'-failure').catch(()=>{});console.error('FAIL',label,e.message);}}
 report.consoleErrors=[...b.errors];
}catch(e){report.failures.push({name:'suite',error:String(e.stack??e)});}
finally{b?.close();report.ok=!report.failures.length&&!report.consoleErrors.length&&!report.layouts.some(l=>l.issues.length)&&report.checks.every(c=>c.ok);const suffix=[only,view].filter(Boolean).join('-');writeFileSync(new URL(suffix?`play-report-${suffix}.json`:'play-report.json',root),JSON.stringify(report,null,2));console.log(JSON.stringify({ok:report.ok,checks:report.checks.length,layouts:report.layouts.length,completions:report.completions.length,failures:report.failures.length,consoleErrors:report.consoleErrors.length}));if(!report.ok)process.exitCode=1;}
