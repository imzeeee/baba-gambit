import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {headlessClient,pause} from './headless-client.mjs';
import {inspectBattleLayout} from './battle-layout.mjs';
const root=new URL('../../artifacts/v4.1-m2-qa/',import.meta.url);mkdirSync(root,{recursive:true});
const base=process.env.QA_BASE_URL??'http://127.0.0.1:4177/',fixtures=JSON.parse(readFileSync(new URL('fixtures.json',root),'utf8')),only=process.argv.find(a=>a.startsWith('--game='))?.slice(7);
const sizes=[[1280,720],[1280,800],[1440,900],[320,844],[390,844]],viewFilter=process.argv.find(a=>a.startsWith('--viewport='))?.slice(11),report={headless:true,isolatedStorage:true,checks:[],layouts:[],completions:[],failures:[],consoleErrors:[]};
const ids=['eCard','onePoker','indianPoker','doubleSidedPoker','blackAndWhite','blackWhite2','choiceHoldem','zeroNim','gradation','dotty'],prefixes={eCard:'ecard',onePoker:'one',doubleSidedPoker:'double',blackWhite2:'bw2',choiceHoldem:'choice',zeroNim:'zero',gradation:'gradation',dotty:'dt'};
const by=id=>`[data-testid="${id}"]`,saveKey='black-box-protocol-saves-v2';let browser;
try{
 browser=await headlessClient(root,Number(process.env.QA_PORT??9950));const {ev,send,wait,press,key,viewport,screenshot}=browser;
 const exists=selector=>ev(`!!document.querySelector(${JSON.stringify(selector)})`),enabled=id=>ev(`!!document.querySelector('${by(id)}')&&!document.querySelector('${by(id)}').disabled`);
 const runtime=id=>`Object.values(JSON.parse(localStorage.getItem('${saveKey}')).slots.autosave.snapshot.runtimeSnapshots).find(r=>r.pluginId===${JSON.stringify(id)})`;
 const manuals=()=>ev(`JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem('${saveKey}')).slots).filter(([id])=>id!=='autosave')))`);
 const check=async(name,expression)=>{const ok=Boolean(await ev(expression));report.checks.push({name,ok});if(!ok)throw Error(name);};
 const audit=async name=>{await ev('window.scrollTo(0,0)');await pause(80);const row=await ev(`(${inspectBattleLayout.toString()})()`);report.layouts.push({name,...row});if(row.issues.length)throw Error(row.issues.join('; '));};
 const clickText=async text=>{const selector=await ev(`(()=>{const b=[...document.querySelectorAll('.battle-stage button,.battle-center button,.battle-frame button')].find(n=>!n.disabled&&n.getClientRects().length&&n.textContent.includes(${JSON.stringify(text)}));if(!b)return null;b.dataset.qaCfr='selected';return '[data-qa-cfr="selected"]';})()`);if(!selector)return false;await press(selector);await ev(`document.querySelector('[data-qa-cfr]')?.removeAttribute('data-qa-cfr')`);return true;};
 const fill=async(selector,value)=>{await press(selector);for(const type of ['keyDown','keyUp'])await send('Input.dispatchKeyEvent',{type,key:'a',code:'KeyA',windowsVirtualKeyCode:65,modifiers:2});await send('Input.insertText',{text:String(value)});};
 const shortcut=async()=>{for(const type of ['keyDown','keyUp'])await send('Input.dispatchKeyEvent',{type,key:'D',code:'KeyD',windowsVirtualKeyCode:68,modifiers:9});};
 const inspect=async(label,id)=>{await shortcut();await wait('!!document.querySelector("[data-testid=ai-debug-tab]")');await press(by('ai-debug-tab'));await wait('!!document.querySelector(".ai-inspector")');const hit=await ev(`!!document.querySelector('[data-cfr-source="cfr"]')`);if(hit){await check(label+'真实CFR命中与两套概率可见',`[...document.querySelectorAll('[data-cfr-source="cfr"]')].some(n=>n.closest('[data-testid="ai-trace"]').textContent.includes(${JSON.stringify(id)})&&n.textContent.includes('CFR+ 纳什融合')&&n.querySelectorAll('[data-testid="cfr-probability"]').length>0)`);await check(label+'InfoSet脱敏无私牌',`[...document.querySelectorAll('[data-testid="cfr-infoset"]')].every(n=>/I:[a-f0-9]{8}$/.test(n.textContent))`);await screenshot(label+'-cfr');}await shortcut();return hit;};
 const restore=async(label,id)=>{const fingerprint=`JSON.stringify({state:(${runtime(id)}).state,rng:(${runtime(id)}).rngStep,profile:(${runtime(id)}).ui.aiKernel})`,before=await ev(fingerprint),manual=await manuals();await send('Page.reload');await wait('!!document.querySelector(".v33-title-screen")');await press('[data-title-action="continue"]');await wait('!!document.querySelector(".battle-frame")');await pause(150);await check(label+'刷新保留局面/画像/游标',`${fingerprint}===${JSON.stringify(before)}`);await check(label+'手动槽刷新无损',`${await manuals()===manual}`);};
 const drain=async()=>{if(await exists('.reveal-curtain')){await key('Escape');return true;}if(await exists('[data-testid="round-recap-overlay"]')){await press(by('round-recap-continue'));return true;}if(await exists('.quick-look-overlay')){await press('.quick-look-ack');return true;}return false;};
 for(const id of ids.filter(id=>!only||id===only))for(const [w,h]of sizes.filter(([w,h])=>!viewFilter||`${w}x${h}`===viewFilter)){
  const label=`${id}-${w}x${h}`,f=fixtures.filter(f=>f.id===id)[w===1280&&h===800?1:0],prefix=prefixes[id];
  try{
   await viewport(w,h);await send('Page.navigate',{url:base});await wait('!!document.querySelector(".v33-title-screen")');await ev(`(()=>{localStorage.clear();for(const[k,v]of Object.entries(${JSON.stringify(f.data)}))localStorage.setItem(k,v);})()`);await send('Page.reload');await wait('!!document.querySelector(".v33-title-screen")');const manual=await manuals();await press('[data-title-action="continue"]');await wait('!!document.querySelector(".battle-frame")');while(await drain()){}await audit(label+'-initial');let moves=0,inspected=false,restored=false,finished=false,rounds=new Set();const start=Date.now();
   while(Date.now()-start<300000&&moves<1500){try{
    if(await drain())continue;
    const state=await ev(`(()=>{const r=${runtime(id)};return {round:r?.state?.round,status:r?.state?.status};})()`);if(state.round)rounds.add(state.round);
    if(!await exists('.battle-frame')){finished=true;break;}
    const terminal=prefix&&await enabled(prefix+'-finish');
    const safe=terminal||await ev(`!!document.querySelector('.battle-frame [data-core-actions] button:not(:disabled),.battle-frame .hand-cards button:not(:disabled),.battle-frame .main-decision button:not(:disabled),.battle-frame [data-testid*="-check"]:not(:disabled),.battle-frame [data-testid*="-call"]:not(:disabled),.battle-frame [data-testid*="-select-"]:not(:disabled),.battle-frame [data-testid*="-card-"]:not(:disabled),.battle-frame [data-testid*="-submit"]:not(:disabled),.battle-frame [data-testid*="-next"]:not(:disabled)')`);
    if(safe&&moves>1&&!inspected){inspected=await inspect(label,id);if(inspected){await restore(label,id);restored=true;await audit(label+'-restored');continue;}}
    if(terminal){await audit(label+'-final');await press(by(prefix+'-finish'));finished=true;break;}
    if(prefix&&await enabled(prefix+'-next')){await press(by(prefix+'-next'));moves++;continue;}
    if(id==='eCard'){
     if(await enabled('ecard-stake')){await fill(by('ecard-stake-input'),1);await press(by('ecard-stake'));moves++;continue;}
     const card=await ev(`document.querySelector('[data-testid^="ecard-card-"]:not(:disabled):not([aria-pressed="true"])')?.dataset.testid??null`);if(await enabled('ecard-reveal')){await press(by('ecard-reveal'));moves++;continue;}if(card){await press(by(card));moves++;continue;}
    }
    if(id==='onePoker'){for(const action of ['one-select-0','one-select-1','one-call','one-check'])if(await enabled(action)){await press(by(action));moves++;break;}await pause(30);continue;}
    if(id==='doubleSidedPoker'){for(const action of ['double-face-front','double-call','double-check'])if(await enabled(action)){await press(by(action));moves++;break;}await pause(30);continue;}
    if(id==='indianPoker'){if(await clickText('发下一局盲牌')||await clickText('公开抽牌加赛')||await clickText('跟注')||await clickText('过牌')){moves++;continue;}}
    if(id==='blackAndWhite'){
     if(await clickText('下一回合')||await clickText('抽牌加赛')||await clickText('确认出牌')||await clickText('锁定 ')){moves++;continue;}
     const hand=await ev(`document.querySelector('.hand-cards button:not(:disabled)')?.getAttribute('aria-label')??null`);if(hand){await press(`.hand-cards button[aria-label="${hand}"]`);moves++;continue;}
    }
    if(id==='blackWhite2'){if(await enabled('bw2-submit')){await press(by('bw2-submit'));moves++;continue;}if(await enabled('bw2-reveal')){await press(by('bw2-reveal'));moves++;continue;}}
    if(id==='choiceHoldem'){for(const action of ['choice-arrange-0','choice-offer-0','choice-open-0','choice-pick-open','choice-call','choice-check'])if(await enabled(action)){await press(by(action));moves++;break;}await pause(30);continue;}
    if(id==='zeroNim'){let acted=false;for(const action of ['zero-call','zero-check'])if(await enabled(action)){await press(by(action));moves++;acted=true;break;}if(acted)continue;const card=await ev(`document.querySelector('[data-testid^="zero-play-"]:not(:disabled)')?.dataset.testid??null`);if(card){await press(by(card));moves++;continue;}}
    if(id==='gradation'){if(await enabled('gradation-fill-lock')){await press(by('gradation-fill-lock'));moves++;continue;}const jar=await ev(`document.querySelector('[data-testid^="gradation-select-"]:not(:disabled)')?.dataset.testid??null`);if(jar){await press(by(jar));moves++;continue;}}
    if(id==='dotty'){if(await enabled('dt-seal')){await press(by('dt-seal'));moves++;continue;}if(await enabled('dt-suggest')){await press(by('dt-suggest'));await press(by('dt-submit'));moves++;continue;}}
    await pause(100);
   }catch(e){if(/Blocked control|Missing control/.test(String(e))&&(await exists('.reveal-curtain')||await exists('[data-testid=round-recap-overlay]'))){await drain();continue;}throw e;}}
   if(!finished||!inspected||!restored)throw Error(`Incomplete: finished=${finished}, cfr=${inspected}, restored=${restored}, moves=${moves}`);await check(label+'三个手动槽不污染',`${await manuals()===manual}`);report.completions.push({game:id,name:label,seed:f.seed,moves,rounds:rounds.size,cfr:inspected,restored,elapsedMs:Date.now()-start});console.log('PASS',label,JSON.stringify(report.completions.at(-1)));
  }catch(e){report.failures.push({name:label,error:String(e.stack??e),dom:await ev('document.body.innerText.slice(-1800)').catch(()=>null)});await screenshot(label+'-failure').catch(()=>{});console.error('FAIL',label,String(e));}
 }
}catch(e){report.failures.push({name:'suite',error:String(e.stack??e)});}finally{report.consoleErrors=browser?.errors??[];browser?.close();report.ok=!report.failures.length&&!report.consoleErrors.length&&report.checks.every(c=>c.ok)&&report.layouts.every(l=>!l.issues.length);const suffix=[only,viewFilter].filter(Boolean).join('-');writeFileSync(new URL(suffix?`play-${suffix}.json`:'play-report.json',root),JSON.stringify(report,null,2));console.log(JSON.stringify({ok:report.ok,checks:report.checks.length,layouts:report.layouts.length,completions:report.completions.length,failures:report.failures.length,errors:report.consoleErrors.length}));if(!report.ok)process.exitCode=1;}
