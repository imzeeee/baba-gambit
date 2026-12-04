import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {headlessClient,pause} from './headless-client.mjs';
import {inspectBattleLayout} from './battle-layout.mjs';
const root=new URL('../../artifacts/v4.1-qa/',import.meta.url),base=process.env.QA_BASE_URL??'http://127.0.0.1:4177/';mkdirSync(root,{recursive:true});
const fixtures=JSON.parse(readFileSync(new URL('fixtures.json',root),'utf8')),sizes=[[1280,720],[1280,800],[1440,900],[320,844],[390,844]],gameFilter=process.argv.find(a=>a.startsWith('--game='))?.slice(7),sizeFilter=process.argv.find(a=>a.startsWith('--viewport='))?.slice(11);
const report={version:'4.1.0',milestone:'v4.1-M3-regression',headless:true,isolatedStorage:true,checks:[],layouts:[],completions:[],consoleErrors:[],failures:[]},by=id=>`[data-testid="${id}"]`,saveKey='black-box-protocol-saves-v2';let browser;
try{
 browser=await headlessClient(root,Number(process.env.QA_PORT??9994));const {send,ev,wait,press,click,key,viewport,screenshot}=browser;
 const exists=selector=>ev(`!!document.querySelector(${JSON.stringify(selector)})`),enabled=id=>ev(`!!document.querySelector('${by(id)}')&&!document.querySelector('${by(id)}').disabled`);
 const check=async(name,expression)=>{const ok=!!await ev(expression);report.checks.push({name,ok});if(!ok)throw Error(name);};
 const audit=async name=>{await ev('window.scrollTo(0,0)');await pause(60);const row=await ev(`(${inspectBattleLayout.toString()})()`);report.layouts.push({name,...row});if(row.issues.length)throw Error(row.issues.join('; '));};
 const title=async()=>{await send('Page.navigate',{url:base});await wait('!!document.querySelector(".v33-title-screen")');};
 const install=async f=>{await title();await ev(`(()=>{localStorage.clear();for(const[k,v]of Object.entries(${JSON.stringify(f.data)}))localStorage.setItem(k,v);})()`);await send('Page.reload');await wait('!!document.querySelector(".v33-title-screen")');await press('[data-title-action="continue"]');await wait('!!document.querySelector(".battle-frame")');await pause(200);};
 const manual=()=>ev(`JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem('${saveKey}')).slots).filter(([id])=>id!=='autosave')))`);
 const profileExpr=id=>`Object.values(JSON.parse(localStorage.getItem('${saveKey}')).slots.autosave.snapshot.runtimeSnapshots).find(r=>r.pluginId===${JSON.stringify(id)})?.ui?.aiKernel?.profile`;
 const sample=async id=>await ev(`(${profileExpr(id)})?.events?.length??0`);
 const fill=async(selector,text)=>{await press(selector);for(const type of ['keyDown','keyUp'])await send('Input.dispatchKeyEvent',{type,key:'a',code:'KeyA',windowsVirtualKeyCode:65,modifiers:2});await send('Input.insertText',{text:String(text)});};
 const select=async(selector,value)=>{const index=await ev(`[...document.querySelector(${JSON.stringify(selector)}).options].findIndex(o=>o.value===${JSON.stringify(String(value))})`);if(index<0)throw Error('No rendered value '+value);await press(selector);for(const type of ['keyDown','keyUp'])await send('Input.dispatchKeyEvent',{type,key:'Home',code:'Home',windowsVirtualKeyCode:36});for(let i=0;i<index;i++)for(const type of ['keyDown','keyUp'])await send('Input.dispatchKeyEvent',{type,key:'ArrowDown',code:'ArrowDown',windowsVirtualKeyCode:40});await key('Enter');};
 const shortcut=async()=>{for(const type of ['keyDown','keyUp'])await send('Input.dispatchKeyEvent',{type,key:'D',code:'KeyD',windowsVirtualKeyCode:68,modifiers:9});};
 const inspect=async(label,id)=>{await shortcut();await wait('!!document.querySelector("[data-testid=ai-debug-tab]")');await press(by('ai-debug-tab'));await wait('!!document.querySelector("[data-testid=ai-inspector]")');await check(label+'实时画像五维均可见',`document.querySelectorAll('[data-ai-metric]').length===5&&[...document.querySelectorAll('[data-ai-metric]')].every(n=>Number(n.textContent)>=0&&Number(n.textContent)<=1)`);await check(label+'画像样本与公开存档一致',`document.querySelector('[data-testid="ai-inspector"]').textContent.includes('样本 '+(${profileExpr(id)}).events.length)`);await check(label+'候选概率与效用可见',`document.querySelectorAll('[data-testid="ai-trace"]').length>0&&document.querySelector('[data-testid="ai-trace"]').textContent.includes('效用')&&document.querySelector('[data-testid="ai-trace"]').textContent.includes('%')`);await check(label+'Utility来源标签',"document.querySelector('[data-testid=ai-inspector]').textContent.includes('Utility+Softmax')");const trace=await ev(`document.querySelector('[data-testid="ai-inspector"]').innerText`);if(/♠|♥|♣|♦|ownDice|privateLoad|balances/.test(trace))throw Error('Inspector leaked private payload');await screenshot(label+'-inspector');await shortcut();await wait('!document.querySelector("[aria-label=全局调试控制台]")');};
 const restore=async(label,id)=>{const before=await ev(`JSON.stringify(${profileExpr(id)})`),oldManual=await manual();await send('Page.reload');await wait('!!document.querySelector(".v33-title-screen")');await press('[data-title-action="continue"]');await wait('!!document.querySelector(".battle-frame")');await pause(180);await check(label+'画像与去重游标刷新原样恢复',`JSON.stringify(${profileExpr(id)})===${JSON.stringify(before)}`);await check(label+'刷新不改三手动槽',`${await manual()===oldManual}`);};
 const dismiss=async()=>{if(await exists('.reveal-curtain')){await key('Escape');return true;}if(await exists('.quick-look-overlay')){await click('我懂了');return true;}if(await exists('[data-testid="round-recap-overlay"]')){await press(by('round-recap-continue'));return true;}return false;};
 for(const id of ['smuggling','ambidex','fruitStand'].filter(id=>!gameFilter||id===gameFilter))for(const[w,h]of sizes.filter(([w,h])=>!sizeFilter||sizeFilter===`${w}x${h}`)){
  const label=`${id}-${w}x${h}`,f=fixtures.filter(f=>f.id===id)[w===1280&&h===800?1:0];
  try{await viewport(w,h);await install(f);while(await dismiss()){}const oldManual=await manual(),initial=await sample(id);await audit(label+'-initial');let inspected=false,restored=false,moves=0,completed=false,latest=0,stamps=new Set(),audited=false;const prefix=id==='smuggling'?'smuggle':id==='ambidex'?'ab':'fs',selector=id==='smuggling'?'[data-testid="smuggling-game"]':by(prefix+'-game'),start=Date.now();
   while(Date.now()-start<180000&&moves<180){
    if(await exists('.reveal-curtain')){await key('Escape');continue;}
    const count=await sample(id);latest=Math.max(latest,count);
    if(count>initial&&!inspected&&moves>=3){await inspect(label,id);inspected=true;await restore(label,id);restored=true;continue;}
    if(await exists('[data-testid="round-recap-overlay"]')){const receipt=await ev(`document.querySelector('[data-testid="round-recap-bar"]')?.dataset.recapId`);stamps.add(receipt);await check(label+'公开结算单含精确增减',`/[0-9]/.test(document.querySelector('[data-testid="round-recap-player-delta"]')?.textContent??'')`);await press(by('round-recap-continue'));continue;}
    if(!await exists(selector)){completed=true;break;}
    if(!audited&&moves>2){await audit(label+'-decision');audited=true;}
    if(await enabled(prefix+'-finish')){await audit(label+'-final');await press(by(prefix+'-finish'));completed=true;break;}
    if(await enabled(prefix+'-next')){await press(by(prefix+'-next'));moves++;continue;}
    if(id==='smuggling'){
     if(await enabled('smuggle-load-submit')){await fill(by('smuggle-load-input'),100);await press(by('smuggle-load-submit'));moves++;continue;}
     if(await enabled('smuggle-doubt')){await fill(by('smuggle-doubt-input'),100);await press(by('smuggle-doubt'));moves++;continue;}
     if(await enabled('smuggle-npc-resolve')){if(await enabled('smuggle-tip-rebate'))await press(by('smuggle-tip-rebate'));await press(by('smuggle-npc-resolve'));moves++;continue;}
    }
    if(id==='ambidex'){
     if(await enabled('ab-observe')){await press(by('ab-observe'));moves++;continue;}
     if(await enabled('ab-betray')){if(await enabled('ab-statement-promise'))await press(by('ab-statement-promise'));await press(by('ab-betray'));moves++;continue;}
    }
    if(id==='fruitStand'){
     if(await enabled('fs-open')){if(await enabled('fs-shout'))await press(by('fs-shout'));await press(by('fs-open'));moves++;continue;}
     if(await enabled('fs-submit')){await select(by('fs-price-0'),5000);await select(by('fs-price-1'),1000);await press(by('fs-submit'));moves++;continue;}
    }
    await pause(100);
   }
   if(!completed||!inspected||!restored||latest<=initial)throw Error(`Incomplete ${id}: completed=${completed}, inspected=${inspected}, restored=${restored}, samples=${initial}→${latest}`);
   await check(label+'三手动槽全程保留',`${await manual()===oldManual}`);report.completions.push({game:id,name:label,entry:'season',seed:f.seed,moves,recaps:stamps.size,profileBefore:initial,profileAfter:latest,restored,inspector:inspected,elapsedMs:Date.now()-start});console.log('PASS',label,JSON.stringify(report.completions.at(-1)));
  }catch(error){report.failures.push({name:label,error:String(error.stack??error),dom:await ev('document.body.innerText.slice(-2200)').catch(()=>null)});await screenshot(label+'-failure').catch(()=>{});console.error('FAIL',label,error.message);}
 }
}catch(error){report.failures.push({name:'suite',error:String(error.stack??error)});}
finally{report.consoleErrors=browser?.errors??[];browser?.close();report.ok=!report.failures.length&&!report.consoleErrors.length&&!report.layouts.some(l=>l.issues.length)&&report.checks.every(c=>c.ok);const suffix=[gameFilter,sizeFilter].filter(Boolean).join('-');writeFileSync(new URL(suffix?`social-report-${suffix}.json`:'social-report.json',root),JSON.stringify(report,null,2));console.log(JSON.stringify({ok:report.ok,checks:report.checks.length,layouts:report.layouts.length,completions:report.completions.length,errors:report.consoleErrors.length,failures:report.failures.length}));if(!report.ok)process.exitCode=1;}
