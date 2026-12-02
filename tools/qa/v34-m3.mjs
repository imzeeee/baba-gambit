import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {headlessClient,pause} from './headless-client.mjs';
import {inspectBattleLayout} from './battle-layout.mjs';
const root=new URL('../../artifacts/v3.4-m3-qa/',import.meta.url),base=process.env.QA_BASE_URL??'http://127.0.0.1:4176/';mkdirSync(root,{recursive:true});
const fixtures=JSON.parse(readFileSync(new URL('fixtures.json',root),'utf8'));
const viewports=[[1280,720],[1280,800],[1440,900],[320,844],[390,844]],gameFilter=process.argv.find(s=>s.startsWith('--game='))?.slice(7),sizeFilter=process.argv.find(s=>s.startsWith('--viewport='))?.slice(11);
const report={version:'3.3.0',milestone:'v3.4-M3',headless:true,isolatedStorage:true,checks:[],layouts:[],failures:[],consoleErrors:[]};
const slot=`JSON.parse(localStorage.getItem('black-box-protocol-saves-v2')).slots.autosave.snapshot`,state=`Object.values((${slot}).runtimeSnapshots).find(r=>r.matchId===(${slot}).season.mainMatchId)?.state`;
let browser;
try{
 const response=await fetch(base);if(!response.ok)throw Error('Preview unavailable');report.entryAssets=[...(await response.text()).matchAll(/(?:src|href)="([^\"]+\.(?:js|css))"/g)].map(m=>m[1]);
 browser=await headlessClient(root,9253);const{send,ev,wait,press,click,viewport,screenshot}=browser;
 const check=async(name,expression)=>{const ok=await ev(expression);report.checks.push({name,ok});if(!ok)throw Error(name);};
 const by=id=>`[data-testid="${id}"]`;
 const layout=async name=>{await ev('window.scrollTo(0,0)');await pause(60);const info=await ev(`(${inspectBattleLayout.toString()})()`);report.layouts.push({name,...info});await screenshot(`${name}-${info.width}x${info.height}`);if(info.issues.length)console.log(`LAYOUT ${name}: ${info.issues.join('; ')}`);};
 const title=async()=>{await send('Page.navigate',{url:base});await wait('!!document.querySelector(".v33-title-screen")');};
 const install=async id=>{await title();await ev(`(()=>{localStorage.clear();for(const[k,v]of Object.entries(${JSON.stringify(fixtures[id].data)}))localStorage.setItem(k,v);})()`);await send('Page.reload');await wait('!!document.querySelector(".v33-title-screen")');};
 const reload=async()=>{await send('Page.reload');await wait('!!document.querySelector(".v33-title-screen")');await press('[data-title-action="continue"]');await wait('!!document.querySelector(".battle-frame")');await pause(150);};
 const fingerprint=`JSON.stringify({runtime:Object.values((${slot}).runtimeSnapshots),wallets:(${slot}).season.players.map(p=>[p.id,p.pieces])})`;
 const manual=`JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem('black-box-protocol-saves-v2')).slots).filter(([id])=>id!=='autosave')))`;
 const restore=async name=>{const before=await ev(fingerprint),oldSlots=await ev(manual);await reload();await check(`${name}刷新保留状态/资源/游标`,`${fingerprint}===${JSON.stringify(before)}`);await check(`${name}不覆盖手动槽`,`${manual}===${JSON.stringify(oldSlots)}`);};
 const keys=async(key,code,number,modifiers=0)=>{await send('Input.dispatchKeyEvent',{type:'keyDown',key,code,windowsVirtualKeyCode:number,modifiers});await send('Input.dispatchKeyEvent',{type:'keyUp',key,code,windowsVirtualKeyCode:number,modifiers});};
 const fill=async(selector,value)=>{await press(selector);await keys('a','KeyA',65,2);await keys('Backspace','Backspace',8);await send('Input.insertText',{text:String(value)});await keys('Tab','Tab',9);await pause(70);await check(`精确输入${value}`,`document.querySelector(${JSON.stringify(selector)}).value===${JSON.stringify(String(value))}`);};
 const select=async(selector,value)=>{const index=await ev(`[...document.querySelector(${JSON.stringify(selector)}).options].findIndex(o=>o.value===${JSON.stringify(String(value))})`);if(index<0)throw Error('Missing select choice');await press(selector);await keys('Home','Home',36);for(let i=0;i<index;i++)await keys('ArrowDown','ArrowDown',40);await keys('Enter','Enter',13);await pause(70);};
 const markRule=async(id,n)=>{await click('本局规则书');await wait('!!document.querySelector(".intrigue-rulebook")');await press(`.intrigue-clause-list li:nth-child(${n}) button`);await check(`${id}条款盲区标记`,`document.querySelector('.intrigue-clause-list li:nth-child(${n})').dataset.marked==='true'&&!!document.querySelector('.intrigue-operation-note')`);await press('[aria-label="关闭本局规则书"]');};
 const mindSmoke=async(label,id)=>{await press('.battle-seat-actions button:first-child');await wait('!!document.querySelector(".mind-clue")');await check(`${label}洞察不泄底`,`!document.querySelector('.mind-clue').textContent.includes('Faker')&&!document.querySelector('.mind-clue').textContent.includes('装箱额为')`);await press('.mind-action-grid article:nth-child(2) button');await check(`${label}语言试探回执`, `Object.values((${slot}).runtimeSnapshots).find(r=>r.pluginId==='${id}').ui.mindReading.clues.some(c=>c.kind==='PROBE')`);await press('[aria-label="关闭洞察与试探"]');await restore(`${label}读心回执`);};
 const runAudit=async(label,saved=true)=>{
  await wait(`!!document.querySelector('${by('audit-game')}')`);await markRule('auditLedger',3);await layout(`${label}-question`);
  if(label==='auditLedger-1280x800')await mindSmoke(label,'auditLedger');
  for(let round=1;round<=4;round++){
   if(round===1&&saved){const recipe=fixtures.auditLedger.recipe;await select(by('audit-question-clause'),recipe.clause);await select(by('audit-question-target'),recipe.normalId);await press(by('audit-question'));await select(by('audit-question-target'),recipe.fakerId);await press(by('audit-question'));await check(`${label}质询两次封顶`,`document.querySelector('${by('audit-question')}').disabled`);await check(`${label}同条款证词冲突`,`document.querySelectorAll('.al-clauses .conflict').length>0`);await press(by('audit-crosscheck'));await press(by('audit-check'));await check(`${label}验真只核一人`,`document.querySelector('.al-paid-receipt').textContent.includes('属于做账方')&&document.querySelector('${by('audit-check')}').disabled`);await restore(`${label}证词与身份回执`);await layout(`${label}-crosscheck`);}
   else {await press(by('audit-exchange'));if(round===2&&saved){await check(`${label}双向交换落盘`,`(${state}).exchanges.filter(e=>e.round===2).length===2`);await restore(`${label}交换回单`);}}
   await press(by('audit-open-bet'));await press(by(round===1&&saved?'audit-bet-true':round%2?'audit-bet-false':'audit-bet-true'));await press(by('audit-mult-2'));
   if(round===1&&saved){await restore(`${label}立场倍率草稿`);await check(`${label}倍率草稿恢复`,`document.querySelector('${by('audit-mult-2')}').getAttribute('aria-pressed')==='true'`);await layout(`${label}-betting`);}
   await press(by('audit-submit'));await wait(`!!document.querySelector('${by(round===4?'audit-finish':'audit-next')}')`);
   if(round===1&&saved){await check(`${label}核查奖励与图鉴实得`,`(${state}).history[0].gains.human===7&&JSON.parse(localStorage.getItem('black-box-protocol-loopholes-v3')).state.entries.auditLedger.successes===1`);await restore(`${label}公开结算`);await layout(`${label}-settled`);}
   if(round<4)await press(by('audit-next'));else{await layout(`${label}-finished`);await press(by('audit-finish'));}
  }
  await check(`${label}四轮核查通关`,`!document.querySelector('${by('audit-game')}')`);
 };
 const runSmuggling=async(label,saved=true)=>{
  await wait(`!!document.querySelector('${by('smuggling-game')}')`);await markRule('smuggling',4);await layout(`${label}-load`);
  if(label==='smuggling-1280x800')await mindSmoke(label,'smuggling');
  let tipped=false;
  for(let round=1;round<=8;round++){
   if(round===1||round===5){await fill(by('smuggle-load-input'),round===1?0:70);if(round===1&&saved)await restore(`${label}装箱草稿`);await press(by('smuggle-load-submit'));await press(by('smuggle-npc-resolve'));}
   else if(round===2||round===6){if(round===2){await check(`${label}稽查视角箱额封存`,`document.querySelector('.sm-belt svg text').textContent==='封箱'`);await press(by('smuggle-scan'));await check(`${label}称重只给档位`,`/合法称重：空箱|合法称重：轻载|合法称重：重载/.test(document.querySelector('.sm-belt p').textContent)&&document.querySelector('${by('smuggle-scan')}').disabled`);await fill(by('smuggle-doubt-input'),100);if(saved)await restore(`${label}扫描与怀疑额`);await layout(`${label}-inspection`);await press(by('smuggle-doubt'));}else await press(by('smuggle-pass'));}
   else {if(round===3){await layout(`${label}-tip`);await press(by('smuggle-tip-pass'));if(saved){await check(`${label}卖队友交易达成`,`(${state}).tips.at(-1).accepted===true`);await restore(`${label}暗线交易`);}tipped=true;}else if(round===7){await press(by('smuggle-tip-rebate'));}await press(by('smuggle-npc-resolve'));}
   await wait(`!!document.querySelector('${by(round===8?'smuggle-finish':'smuggle-next')}')`);
   if(round===1&&saved){await check(`${label}空箱钓鱼真实赔付`,`(${state}).history[0].amount===0&&(${state}).history[0].compensation>0`);await layout(`${label}-empty-trap`);}
   if(round===3&&saved)await check(`${label}泄密曝光记仇和记忆`,`(${state}).history[2].tipExposed.sellerId==='human'&&(${state}).players.find(p=>p.id===(${state}).tips[0].smugglerId).psyche.memoryTags.some(m=>m.kind==='betrayed_by_player')`);
   if(round===5&&saved&&tipped)await check(`${label}放行承诺实际获益`,`(${state}).history[4].decision==='PASS'&&(${state}).tips[0].fulfilled&&(${state}).tips[0].benefit&&JSON.parse(localStorage.getItem('black-box-protocol-loopholes-v3')).state.entries.smuggling.successes===1`);
   if(round<8)await press(by('smuggle-next'));else{await layout(`${label}-finished`);if(saved){await check(`${label}终场全部资金守恒`,`Object.values((${state}).safe).reduce((a,b)=>a+b,0)===8*400*12&&Object.values((${state}).enemy).every(n=>n===0)`);await restore(`${label}终场账本`);}await press(by('smuggle-finish'));}
  }
  await check(`${label}八轮通关`,`!document.querySelector('${by('smuggling-game')}')`);
 };
 for(const id of Object.keys(fixtures).filter(id=>!gameFilter||id===gameFilter))for(const[w,h]of viewports.filter(([w,h])=>!sizeFilter||`${w}x${h}`===sizeFilter)){
  const label=`${id}-${w}x${h}`;try{await install(id);await viewport(w,h);await press('[data-title-action="continue"]');await wait('!!document.querySelector(".battle-frame")');if(id==='auditLedger')await runAudit(label);else await runSmuggling(label);report.checks.push({name:`${label}正式阶段完整实玩`,ok:true});console.log(`PASS ${label}`);}catch(e){report.failures.push({name:label,error:String(e.stack??e),dom:await ev('document.body.innerText.slice(-2500)').catch(()=>null)});await screenshot(`${label}-failure`).catch(()=>{});console.error(`FAIL ${label}: ${e.message}`);}
 }
 if(!gameFilter&&!sizeFilter)for(const entry of ['practice','arena'])for(const id of ['auditLedger','smuggling']){
  const label=`${entry}-${id}`;try{await install(id);await viewport(1280,800);await press('[data-title-action="modes"]');await click(entry==='practice'?'全游戏练习室':'自定义擂台');
  if(entry==='practice'){await wait('!!document.querySelector(".v2-practice-menu")');await select('select[aria-label="练习主赛人数"]',3);await press('.v2-practice-privilege input');await click(`练习《${id==='auditLedger'?'真伪账本':'走私通关'}》`);}else{await wait('!!document.querySelector("select[aria-label=擂台游戏]")');await select('select[aria-label="擂台游戏"]',id);await select('select[aria-label="擂台人数"]',4);await click('开始自定义擂台');}
  await wait('!!document.querySelector(".battle-frame")');await check(`${label}四人下限`,`document.querySelectorAll('.battle-seat').length===3`);if(id==='auditLedger')await runAudit(label,false);else await runSmuggling(label,false);console.log(`PASS ${label}`);report.checks.push({name:`${label}菜单入口完整通关`,ok:true});
  }catch(e){report.failures.push({name:label,error:String(e.stack??e),dom:await ev('document.body.innerText.slice(-2500)').catch(()=>null)});await screenshot(`${label}-failure`).catch(()=>{});console.error(`FAIL ${label}: ${e.message}`);}
 }
 report.consoleErrors=[...browser.errors];
}catch(e){report.failures.push({name:'suite',error:String(e.stack??e)});}
finally{
 browser?.close();report.ok=!report.failures.length&&!report.consoleErrors.length&&!report.layouts.some(l=>l.issues.length);
 writeFileSync(new URL('report.json',root),JSON.stringify(report,null,2));
 const lines=['# v3.4-M3 无头实玩验收','',`版本3.3.0；独立headless Chrome、隔离四槽。正式阶段用官方存档API生成，后续全部鼠标/键盘真实操作，不宣称自然完成5日全季。`,'',`结果：${report.ok?'通过':'待修复'}；功能${report.checks.filter(c=>c.ok).length}/${report.checks.length}；布局${report.layouts.length}；失败${report.failures.length}；控制台错误${report.consoleErrors.length}。`,'','## 视口和布局','',...report.layouts.map(l=>`- ${l.name} ${l.width}×${l.height}：${l.issues.length?l.issues.join('；'):'通过'}`),'','## 真实操作','',...report.checks.map(c=>`- ${c.ok?'通过':'失败'}：${c.name}`),'','## 遗留问题','',...report.failures.map(f=>`- ${f.name}：${f.error.split('\n')[0]}`),...report.consoleErrors.map(e=>`- 控制台：${e}`),'','原始证据：report.json、screenshots/。'];writeFileSync(new URL('summary.md',root),lines.join('\n'));console.log(JSON.stringify({ok:report.ok,checks:report.checks.length,layouts:report.layouts.length,failures:report.failures.length,consoleErrors:report.consoleErrors.length}));if(!report.ok)process.exitCode=1;
}
