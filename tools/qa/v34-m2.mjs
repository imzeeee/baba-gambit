import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {headlessClient,pause} from './headless-client.mjs';
const root=new URL('../../artifacts/v3.4-m2-qa/',import.meta.url),base=process.env.QA_BASE_URL??'http://127.0.0.1:4175/';mkdirSync(root,{recursive:true});
const fixtures=JSON.parse(readFileSync(new URL('fixtures.json',root),'utf8'));
const viewports=[[1280,720],[1280,800],[1440,900],[320,844],[390,844]],gameFilter=process.argv.find(s=>s.startsWith('--game='))?.slice(7),sizeFilter=process.argv.find(s=>s.startsWith('--viewport='))?.slice(11);
const report={version:'3.3.0',milestone:'v3.4-M2',headless:true,isolatedStorage:true,checks:[],layouts:[],failures:[],consoleErrors:[]};
const slot=`JSON.parse(localStorage.getItem('black-box-protocol-saves-v2')).slots.autosave.snapshot`,state=`Object.values((${slot}).runtimeSnapshots).find(r=>r.matchId===(${slot}).season.mainMatchId)?.state`;
let browser;
function inspectBattleLayout() {
  const issues=[], visible=node=>node.getClientRects().length&&getComputedStyle(node).visibility!=='hidden'&&!node.closest('[hidden],[aria-hidden="true"]');
  const stage=document.querySelector('.battle-stage'), frame=document.querySelector('.battle-frame');
  if(!frame||!stage)return {width:innerWidth,height:innerHeight,issues:['battle frame missing']};
  const desktop=innerWidth>=1000,doc=document.documentElement;
  if(doc.scrollWidth>innerWidth)issues.push(`page horizontal overflow ${doc.scrollWidth}/${innerWidth}`);
  if(desktop&&doc.scrollHeight>innerHeight)issues.push(`desktop page vertical scroll ${doc.scrollHeight}/${innerHeight}`);
  const bounds=stage.getBoundingClientRect(),controls=[],out=(r,b,axis)=>axis==='x'?r.left<b.left-1||r.right>b.right+1:r.top<b.top-1||r.bottom>b.bottom+1;
  const clipped=(node,r)=>{for(let parent=node.parentElement;parent&&stage.contains(parent);parent=parent.parentElement){const b=parent.getBoundingClientRect(),cs=getComputedStyle(parent);if(/hidden|clip/.test(cs.overflowX)&&out(r,b,'x')||/hidden|clip/.test(cs.overflowY)&&out(r,b,'y'))return true;}return false;};
  let htmlTextCount=0,svgTextCount=0,hitTestCount=0;
  for(const node of stage.querySelectorAll('*')){
    if(!visible(node))continue;
    const r=node.getBoundingClientRect(),cs=getComputedStyle(node);
    if(node.namespaceURI==='http://www.w3.org/1999/xhtml'){
      const textNodes=[...node.childNodes].filter(n=>n.nodeType===3&&n.textContent.trim());
      if(r.width>1&&out(r,bounds,'x'))issues.push(`stage horizontal overflow: ${node.tagName}.${String(node.className).slice(0,35)}`);
      if(textNodes.length&&(/hidden|clip/.test(cs.overflowX)&&node.scrollWidth>node.clientWidth+1||/hidden|clip/.test(cs.overflowY)&&node.scrollHeight>node.clientHeight+1))issues.push(`text clipped: ${node.textContent.trim().slice(0,45)}`);
      for(const textNode of textNodes){htmlTextCount++;const range=document.createRange();range.selectNodeContents(textNode);if([...range.getClientRects()].some(rect=>rect.width>0&&clipped(node,rect)))issues.push(`text outside clipping parent: ${textNode.textContent.trim().slice(0,45)}`);}
      if(['BUTTON','INPUT','SELECT'].includes(node.tagName)){
        if(desktop&&!node.disabled&&(r.top<bounds.top-1||r.bottom>innerHeight+1))issues.push(`desktop core control outside first screen: ${node.textContent.trim().slice(0,45)||node.ariaLabel}`);
        if(!node.disabled&&r.width&&r.height){controls.push(node);if(r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight){hitTestCount++;const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);if(!hit||!node.contains(hit))issues.push(`blocked core control: ${node.textContent.trim().slice(0,45)||node.ariaLabel}`);}}
      }
    }else if(node.tagName.toLowerCase()==='text'){
      svgTextCount++;const svg=node.ownerSVGElement,b=svg?.getBoundingClientRect();if(b&&(out(r,b,'x')||out(r,b,'y'))||clipped(node,r))issues.push(`SVG label clipped: ${node.textContent.trim().slice(0,45)}`);
    }
  }
  for(let i=0;i<controls.length;i++)for(let j=i+1;j<controls.length;j++){
    const a=controls[i],b=controls[j];if(a.contains(b)||b.contains(a))continue;
    const x=a.getBoundingClientRect(),y=b.getBoundingClientRect(),w=Math.min(x.right,y.right)-Math.max(x.left,y.left),h=Math.min(x.bottom,y.bottom)-Math.max(x.top,y.top);
    if(w>1&&h>1)issues.push(`overlapping core controls: ${a.textContent.trim().slice(0,24)||a.ariaLabel} / ${b.textContent.trim().slice(0,24)||b.ariaLabel}`);
  }
  return {width:innerWidth,height:innerHeight,document:{scrollHeight:doc.scrollHeight,scrollWidth:doc.scrollWidth},stage:{top:bounds.top,bottom:bounds.bottom,width:bounds.width},audited:{htmlTextCount,svgTextCount,hitTestCount},issues:[...new Set(issues)]};
}


try{
 const response=await fetch(base);if(!response.ok)throw Error('Preview unavailable');report.entryAssets=[...(await response.text()).matchAll(/(?:src|href)="([^\"]+\.(?:js|css))"/g)].map(m=>m[1]);
 browser=await headlessClient(root,9252);const{send,ev,wait,press,click,viewport,screenshot}=browser;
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
 const hold=async(ms,refresh=false)=>{await ev(`document.querySelector('${by('time-hold')}').scrollIntoView({block:'nearest'})`);const pos=await ev(`(()=>{const r=document.querySelector('${by('time-hold')}').getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2};})()`);await send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...pos});await pause(ms);if(refresh){await send('Page.reload');await wait('!!document.querySelector(".v33-title-screen")');await press('[data-title-action="continue"]');await wait('!!document.querySelector(".battle-frame")');}else await send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...pos});};
 const markRule=async(gameId)=>{await click('本局规则书');await wait('!!document.querySelector(".intrigue-rulebook")');await press('.intrigue-clause-list li:nth-child(3) button');await check(`${gameId}规则书盲区标记`, `document.querySelector('.intrigue-clause-list li:nth-child(3)').dataset.marked==='true'&&!!document.querySelector('.intrigue-operation-note')`);await press('[aria-label="关闭本局规则书"]');};
 const mindSmoke=async(label,id)=>{
  await press('.battle-seat-actions button:first-child');await wait('!!document.querySelector(".mind-clue")');
  await check(`${label}洞察与匹斯分账`, `Object.values((${slot}).runtimeSnapshots).find(r=>r.pluginId==='${id}').ui.mindReading.insightRemaining===1&&(${slot}).season.players.find(p=>p.isHuman).pieces.length===4`);
  await check(`${label}线索只给生理行为`, `document.querySelector('.mind-clue').textContent.includes('BPM')&&!/暗标为|锁定牌为|剩余600秒/.test(document.querySelector('.mind-clue').textContent)`);
  if(id==='lifetimeAuction')await check(`${label}付点只取宽泛耗用区间`, `document.querySelector('.mind-clue').textContent.includes('寿命耗用判断：充裕')`);
  await press('.mind-action-grid article:nth-child(2) button');await check(`${label}语言试探落盘`, `Object.values((${slot}).runtimeSnapshots).find(r=>r.pluginId==='${id}').ui.mindReading.clues.some(c=>c.kind==='PROBE')`);
  await press('[aria-label="关闭洞察与试探"]');await restore(`${label}洞察试探回执`);
 };
 const runUnique=async(label,saved=true)=>{
  await wait(`!!document.querySelector('${by('unique-game')}')`);await markRule('uniqueMinimum');if(label==='uniqueMinimum-1280x800'&&saved)await mindSmoke(label,'uniqueMinimum');await layout(`${label}-offer`);
  for(let round=1;round<=10;round++){
   const cards=await ev(`[...document.querySelectorAll('.um-hand button:not(:disabled)')].map(b=>Number(b.dataset.testid.replace('unique-card-','')))`);if(cards.length<2)throw Error('Not enough usable cards');const pair=round===1&&cards.includes(2)&&cards.includes(3)?[2,3]:cards.slice(0,2);
   for(const n of pair)await press(by(`unique-card-${n}`));if(round===1&&saved)await restore(`${label}亮牌草稿`);
   await press(by('unique-reveal-pair'));await wait(`!!document.querySelector('${by(`unique-lock-${pair[0]}`)}')`);
   if(round===1){await layout(`${label}-locked`);if(await ev(`!document.querySelector('${by('unique-loophole')}').disabled`))await press(by('unique-loophole'));await press(by('unique-peek'));await check(`${label}透视只指向单人`, `document.querySelector('.um-receipt').textContent.includes('已合法透视')`);if(saved)await restore(`${label}锁牌与透视`);}
   await press(by(`unique-lock-${pair[0]}`));await wait(`!!document.querySelector('${by(round===10?'unique-finish':'unique-next')}')`);
   if(round===1){await layout(`${label}-settled`);if(saved)await check(`${label}护航真实获益点亮图鉴`, `(${state}).loopholes.uses[0].benefit===true&&JSON.parse(localStorage.getItem('black-box-protocol-loopholes-v3')).state.entries.uniqueMinimum.successes===1`);}
   if(round===5){if(saved)await check(`${label}第五轮结算恢复全部牌`, `Object.values((${state}).hands).every(hand=>hand.length===8)&&Object.values((${state}).frozen).every(x=>x===null)`);await layout(`${label}-reset`);}
   if(round<10)await press(by('unique-next'));else{await layout(`${label}-finished`);await press(by('unique-finish'));}
  }
  await check(`${label}十轮结算`, `!document.querySelector('${by('unique-game')}')`);
 };
 const runLifetime=async(label,saved=true)=>{
  await wait(`!!document.querySelector('${by('lifetime-game')}')`);await markRule('lifetimeAuction');if(label==='lifetimeAuction-1280x800'&&saved)await mindSmoke(label,'lifetimeAuction');await layout(`${label}-bidding`);
  await check(`${label}对手初始时间遮罩`, `[...document.querySelectorAll('.lt-opponents article')].slice(1).every(n=>n.textContent.includes('??:??'))`);
  for(let round=1;round<=10;round++){
   if(round===1){await press(by('time-peek'));await check(`${label}探测仅一张合法读数`, `[...document.querySelectorAll('.lt-opponents article')].slice(1).filter(n=>!n.textContent.includes('??:??')).length===1`);await press(by('time-trap'));await fill(by('time-bid-input'),10);if(saved)await restore(`${label}探测与直填草稿`);await press(by('time-submit'));}
   else if(round===2){await fill(by('time-bid-input'),5);await hold(650);}
   else if(round===3&&saved){await restore(`${label}上轮蓄力后新轮刷新不出价`);await check(`${label}旧蓄力不会扣入新轮`, `(${state}).status==='BIDDING'&&(${state}).bids.human===undefined`);const before=await ev(`(${state}).balances.human`);await fill(by('time-bid-input'),4);await hold(500,true);await wait(`!!document.querySelector('${by('time-next')}')`);await check(`${label}蓄力刷新仅扣一次`, `(${state}).balances.human===${before}-(${state}).privateRounds[2].bids.human`);await restore(`${label}蓄力恢复后再次刷新`);}
   else{await fill(by('time-bid-input'),round%3?17:0);await press(by('time-submit'));}
   await wait(`!!document.querySelector('${by(round===10?'time-finish':'time-next')}')`);
   if(round===1){await layout(`${label}-settled`);if(saved)await check(`${label}零秒钓鱼只获正常胜点`, `(${state}).history[0].winnerId==='human'&&(${state}).history[0].points===1&&(${state}).loopholes.uses[0].benefit===true&&JSON.parse(localStorage.getItem('black-box-protocol-loopholes-v3')).state.entries.lifetimeAuction.successes===1`);}
   if(round===2){await layout(`${label}-hold-result`);if(saved)await check(`${label}蓄力从直填基数增加`, `(${state}).privateRounds[1].bids.human>5`);}
   if(round<10)await press(by('time-next'));else{await layout(`${label}-finished`);await press(by('time-finish'));}
  }
  await check(`${label}十轮结算`, `!document.querySelector('${by('lifetime-game')}')`);
 };
 for(const id of Object.keys(fixtures).filter(id=>!gameFilter||id===gameFilter))for(const[width,height]of viewports.filter(([w,h])=>!sizeFilter||`${w}x${h}`===sizeFilter)){
  const label=`${id}-${width}x${height}`;
  try{await install(id);await viewport(width,height);await press('[data-title-action="continue"]');await wait('!!document.querySelector(".battle-frame")');if(id==='uniqueMinimum')await runUnique(label);else await runLifetime(label);report.checks.push({name:`${label}正式阶段真实十轮通关`,ok:true});console.log(`PASS ${label}`);}
  catch(error){report.failures.push({name:label,error:String(error.stack??error),dom:await ev('document.body.innerText.slice(-2000)').catch(()=>null)});await screenshot(`${label}-failure`).catch(()=>{});console.error(`FAIL ${label}: ${error.message}`);}
 }
 if(!gameFilter&&!sizeFilter)for(const entry of ['practice','arena'])for(const id of ['uniqueMinimum','lifetimeAuction']){
  const label=`${entry}-${id}`;try{await install(id);await viewport(1280,800);await press('[data-title-action="modes"]');await click(entry==='practice'?'全游戏练习室':'自定义擂台');
   if(entry==='practice'){await wait('!!document.querySelector(".v2-practice-menu")');await select('select[aria-label="练习主赛人数"]',3);await press('.v2-practice-privilege input');await click(`练习《${id==='uniqueMinimum'?'唯一最小数':'寿命拍卖'}》`);}
   else{await wait('!!document.querySelector("select[aria-label=擂台游戏]")');await select('select[aria-label="擂台游戏"]',id);await select('select[aria-label="擂台人数"]',4);await click('开始自定义擂台');}
   await wait('!!document.querySelector(".battle-frame")');await check(`${label}最低四人入席`, `document.querySelectorAll('.battle-seat').length===3`);if(id==='uniqueMinimum')await runUnique(label,false);else await runLifetime(label,false);report.checks.push({name:`${label}菜单入口与完整十轮通过`,ok:true});console.log(`PASS ${label}`);
  }catch(error){report.failures.push({name:label,error:String(error.stack??error),dom:await ev('document.body.innerText.slice(-2000)').catch(()=>null)});await screenshot(`${label}-failure`).catch(()=>{});console.error(`FAIL ${label}: ${error.message}`);}
 }
 report.consoleErrors=[...browser.errors];
}catch(error){report.failures.push({name:'suite',error:String(error.stack??error)});}
finally{
 browser?.close();report.ok=!report.failures.length&&!report.consoleErrors.length&&!report.layouts.some(x=>x.issues.length);
 writeFileSync(new URL('report.json',root),JSON.stringify(report,null,2));
 const lines=['# v3.4-M2 无头实玩验收','',`产品版本3.3.0；独立profile、隔离四槽。两款正式阶段夹具均通过官方存读档API；随后全部使用真实鼠标/键盘完成10轮，不宣称自然推进了整个赛季。`,'',`结果：${report.ok?'通过':'待修复'}；功能${report.checks.filter(x=>x.ok).length}/${report.checks.length}；布局${report.layouts.length}；功能失败${report.failures.length}；控制台错误${report.consoleErrors.length}。`,'','## 视口与布局','',...report.layouts.map(l=>`- ${l.name} ${l.width}×${l.height}：${l.issues.length?l.issues.join('；'):'通过'}`),'','## 真实交互与续档','',...report.checks.map(c=>`- ${c.ok?'通过':'失败'}：${c.name}`),'','## 待修复','',...report.failures.map(f=>`- ${f.name}：${f.error.split('\n')[0]}`),...report.consoleErrors.map(e=>`- 控制台：${e}`),'','原始证据见report.json与screenshots/。'];writeFileSync(new URL('summary.md',root),lines.join('\n'));console.log(JSON.stringify({ok:report.ok,checks:report.checks.length,layouts:report.layouts.length,failures:report.failures.length,consoleErrors:report.consoleErrors.length}));if(!report.ok)process.exitCode=1;
}
