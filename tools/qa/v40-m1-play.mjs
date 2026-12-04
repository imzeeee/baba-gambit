import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {headlessClient,pause} from './headless-client.mjs';
import {inspectBattleLayout} from './battle-layout.mjs';

/** Independent headless profile; never attaches to, focuses, or edits the player's browser. */
const root=new URL('../../artifacts/v4.0-m1-qa/',import.meta.url),base=process.env.QA_BASE_URL??'http://127.0.0.1:4177/';mkdirSync(root,{recursive:true});
const fixtures=JSON.parse(readFileSync(new URL('fixtures.json',root),'utf8'));
const sizes=[[1280,720],[1280,800],[1440,900],[320,844],[390,844]],gameFilter=process.argv.find(a=>a.startsWith('--game='))?.slice(7),sizeFilter=process.argv.find(a=>a.startsWith('--viewport='))?.slice(11),entryFilter=process.argv.find(a=>a.startsWith('--entry='))?.slice(8);
const report={version:'3.4.1',milestone:'v4.0-M1',headless:true,isolatedStorage:true,checks:[],layouts:[],completions:[],failures:[],consoleErrors:[]};
const by=id=>`[data-testid="${id}"]`,saveKey='black-box-protocol-saves-v2',snapshot=`JSON.parse(localStorage.getItem('${saveKey}')).slots.autosave.snapshot`;
let b;

function inspectRecap(){
 const issues=[],card=document.querySelector('.round-recap-card'),bar=document.querySelector('[data-testid="round-recap-bar"]'),doc=document.documentElement;
 if(doc.scrollWidth>innerWidth)issues.push(`document x overflow ${doc.scrollWidth}/${innerWidth}`);
 if(innerWidth>=1000&&doc.scrollHeight>innerHeight)issues.push(`desktop y overflow ${doc.scrollHeight}/${innerHeight}`);
 if(!card)return{width:innerWidth,height:innerHeight,issues:['recap card missing']};
 const r=card.getBoundingClientRect();if(r.top<0||r.bottom>innerHeight||r.left<0||r.right>innerWidth)issues.push('recap outside viewport');
 let htmlTextCount=0,hitTestCount=0;
 const scrolls=n=>/auto|scroll/.test(getComputedStyle(n).overflowY)&&n.scrollHeight>n.clientHeight+1;
 const visible=n=>{if(!n.getClientRects().length||getComputedStyle(n).visibility==='hidden')return false;for(let p=n;p&&p!==card;p=p.parentElement)if(p.tagName==='DETAILS'&&!p.open&&!p.querySelector(':scope>summary')?.contains(n))return false;return true;};
 for(const node of card.querySelectorAll('*')){
  if(!visible(node))continue;const r=node.getBoundingClientRect(),s=getComputedStyle(node),ownText=[...node.childNodes].some(n=>n.nodeType===3&&n.textContent.trim());
  if(ownText){htmlTextCount++;if(/hidden|clip/.test(s.overflowX)&&node.scrollWidth>node.clientWidth+1||/hidden|clip/.test(s.overflowY)&&node.scrollHeight>node.clientHeight+1)issues.push(`recap text clipped ${node.textContent.trim()}`);
   let scrolling=false;for(let p=node.parentElement;p;p=p.parentElement){const r2=p.getBoundingClientRect(),s2=getComputedStyle(p);if(/hidden|clip/.test(s2.overflowX)&&(r.left<r2.left-1||r.right>r2.right+1))issues.push(`recap outside x clip ${node.textContent.trim()}`);if(!scrolling&&/hidden|clip/.test(s2.overflowY)&&(r.top<r2.top-1||r.bottom>r2.bottom+1))issues.push(`recap outside y clip ${node.textContent.trim()}`);scrolling||=scrolls(p);if(p===card)break;}}
  if(node.matches('button,input,summary')&&!node.disabled&&r.width>0&&r.top>=0&&r.bottom<=innerHeight){let clipped=false;for(let p=node.parentElement;p&&p!==card;p=p.parentElement){const bound=p.getBoundingClientRect();if(scrolls(p)&&(r.top<bound.top||r.bottom>bound.bottom))clipped=true;}if(!clipped){hitTestCount++;const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);if(!hit||!node.contains(hit)&&!hit.contains(node))issues.push(`recap control blocked ${node.textContent.trim()}`);}}
 }
 if(!bar)issues.push('last-round bar missing');
 return{width:innerWidth,height:innerHeight,audited:{htmlTextCount,hitTestCount},issues:[...new Set(issues)]};
}

try{
 b=await headlessClient(root,Number(process.env.QA_PORT??9271));const{send,ev,wait,press,click,key,viewport,screenshot}=b;
 const check=async(name,expression)=>{const ok=Boolean(await ev(expression));report.checks.push({name,ok});if(!ok)throw Error(name);};
 const exists=selector=>ev(`!!document.querySelector(${JSON.stringify(selector)})`),enabled=id=>ev(`!!document.querySelector('${by(id)}')&&!document.querySelector('${by(id)}').disabled`);
 const title=async()=>{await send('Page.navigate',{url:base});await wait('!!document.querySelector(".v33-title-screen")');};
 const install=async f=>{await title();await ev(`(()=>{localStorage.clear();for(const[k,v]of Object.entries(${JSON.stringify(f.data)}))localStorage.setItem(k,v);})()`);await send('Page.reload');await wait('!!document.querySelector(".v33-title-screen")');};
 const audit=async(name,popup=false)=>{await ev('window.scrollTo(0,0)');await pause(70);const info=await ev(`(${(popup?inspectRecap:inspectBattleLayout).toString()})()`);report.layouts.push({name,...info});if(info.issues.length){console.error('LAYOUT',name,info.issues);await screenshot(name+'-layout');}else if(name.endsWith('-initial')||name.endsWith('-final'))await screenshot(name);};
 const manuals=()=>ev(`JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem('${saveKey}')).slots).filter(([id])=>id!=='autosave')))`);
 const reload=async(gameId,label)=>{
  // A byte fingerprint asserts restore, but is never read to select an action or reveal hidden information.
  const ownRuntime=`Object.values((${snapshot}).runtimeSnapshots).find(r=>r.pluginId===${JSON.stringify(gameId)})`;
  const fingerprint=`JSON.stringify({state:(${ownRuntime}).state,rngStep:(${ownRuntime}).rngStep})`,before=await ev(fingerprint),manual=await manuals();
  await send('Page.reload');await wait('!!document.querySelector(".v33-title-screen")');await press('[data-title-action="continue"]');await wait('!!document.querySelector(".battle-frame")');await pause(220);
  const after=await ev(fingerprint);if(after!==before)writeFileSync(new URL(`restore-diff-${label}.json`,root),JSON.stringify({before:JSON.parse(before),after:JSON.parse(after)},null,2));
  await check(`${label}刷新原局面/游标`,`${fingerprint}===${JSON.stringify(before)}`);
  await check(`${label}三手动槽保留`,`JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem('${saveKey}')).slots).filter(([id])=>id!=='autosave')))===${JSON.stringify(manual)}`);
 };
 const select=async(selector,value)=>{const index=await ev(`[...document.querySelector(${JSON.stringify(selector)}).options].findIndex(o=>o.value===${JSON.stringify(String(value))})`);if(index<0)throw Error('No matching selection '+value);await press(selector);await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Home',code:'Home',windowsVirtualKeyCode:36});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Home',code:'Home',windowsVirtualKeyCode:36});for(let i=0;i<index;i++){await send('Input.dispatchKeyEvent',{type:'keyDown',key:'ArrowDown',code:'ArrowDown',windowsVirtualKeyCode:40});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'ArrowDown',code:'ArrowDown',windowsVirtualKeyCode:40});}await key('Enter');};
 const gameSelector=id=>by(id==='heavyThirteen'?'heavy-game':id==='choiceHoldem'?'choice-game':'buckshot-game');
 const enter=async(f,entry='season')=>{
  await install(f);
  if(entry==='season')await press('[data-title-action="continue"]');
  else {await press('[data-title-action="modes"]');await click(entry==='practice'?'全游戏练习室':'自定义擂台');if(entry==='practice'){await wait('!!document.querySelector(".v2-practice-menu")');const field=await exists('select[aria-label="练习主赛人数"]');if(field)await select('select[aria-label="练习主赛人数"]',4);if(await exists('.v2-practice-privilege input'))await press('.v2-practice-privilege input');await click(`练习《${f.name}》`);}else{await wait('!!document.querySelector("select[aria-label=擂台游戏]")');await select('select[aria-label="擂台游戏"]',f.id);await wait(`document.querySelector('select[aria-label="擂台游戏"]').value===${JSON.stringify(f.id)}`);if(f.id==='heavyThirteen'){await wait('!!document.querySelector("select[aria-label=擂台人数]")');await select('select[aria-label="擂台人数"]',4);}await click('开始自定义擂台');}}
  await wait(`!!document.querySelector('${gameSelector(f.id)}')`);await wait('!document.querySelector(".reveal-curtain")');
 };

 async function play(f,label,entry='season'){
  const game=gameSelector(f.id),recaps=new Set(),audited=new Set(),toolNames=new Set();let moves=0,peeked=false,restored=false,passes=0,split=0,checkedReopen=false,done=false;
  const started=Date.now();await enter(f,entry);const oldManual=await manuals();await audit(label+'-initial');
  const draining=async()=>{
   if(await exists('.reveal-curtain')){await pause(120);return true;}
   if(await exists('[data-testid="round-recap-overlay"]')){
    const info=await ev(`(()=>{const c=document.querySelector('.round-recap-card');return{id:document.querySelector('${by('round-recap-bar')}')?.getAttribute('data-recap-id'),title:c.querySelector('h3')?.textContent,delta:c.querySelector('${by('round-recap-player-delta')}')?.textContent,game:c.getAttribute('data-recap-game')};})()`);
    if(!info.title||!/[0-9]/.test(info.delta??''))throw Error('Incomplete or nonnumeric RoundRecap');
    if(!recaps.has(info.id)){recaps.add(info.id);report.checks.push({name:`${label}回执${recaps.size}胜者/净变动`,ok:true});}
    if(!audited.has('popup')){await audit(label+'-recap',true);audited.add('popup');}
    if(!checkedReopen){checkedReopen=true;await key('Escape');await wait('!document.querySelector("[data-testid=round-recap-overlay]")');await press(by('round-recap-bar'));await wait('!!document.querySelector("[data-testid=round-recap-overlay]")');await check(label+'顶条可复看',`document.querySelector('.round-recap-card h3').textContent===${JSON.stringify(info.title)}`);}
    await press(by('round-recap-continue'));return true;
   }
   if(await exists('.quicklook-overlay')){await click('我懂了');return true;}
   return false;
  };
  while(Date.now()-started<300000&&moves<1800){
   if(await draining())continue;
   if(!await exists(game)){done=true;break;}
   const finishId=f.id==='heavyThirteen'?'heavy-finish':f.id==='choiceHoldem'?'choice-finish':'buckshot-finish';
   if(await enabled(finishId)){await pause(160);if(await draining())continue;if(!await enabled(finishId))continue;await audit(label+'-final');await press(by(finishId));await wait(`!document.querySelector('${game}')`);done=true;break;}
   const nextId=f.id==='heavyThirteen'?'heavy-next':f.id==='choiceHoldem'?'choice-next':'buckshot-next';
   if(await enabled(nextId)){await pause(160);if(await draining())continue;if(!await enabled(nextId))continue;if(!audited.has('settled')){await audit(label+'-settled');audited.add('settled');}await press(by(nextId));moves++;continue;}
   if(f.id==='heavyThirteen'){
    if(await enabled('heavy-submit')){
     if(!peeked&&await enabled('heavy-peek')){await press(by('heavy-peek'));peeked=true;await check(label+'岩石透视单次去重',`document.querySelector('${by('heavy-peek')}').disabled&&/合法读取/.test(document.querySelector('.heavy-peek-receipt').textContent)`);if(entry==='season'&&!restored){await reload(f.id,label);restored=true;}}
     if(await enabled('heavy-trap'))await press(by('heavy-trap'));
     const available=await ev(`[...document.querySelectorAll('[data-testid^="heavy-rock-"]:not(:disabled)')].map(n=>n.getAttribute('data-testid'))`);const candidate=available[(recaps.size+1)%available.length];await press(by(candidate));
     const token=await ev(`document.querySelector('[data-testid^="heavy-token-"]:not(:disabled)')?.getAttribute('data-testid')`);if(token)await press(by(token));await press(by('heavy-submit'));moves++;
     if(!audited.has('revealed')){await audit(label+'-revealed');audited.add('revealed');}continue;
    }
    if(await enabled('heavy-pass')&&passes<4){await press(by('heavy-pass'));passes++;moves++;if(!audited.has('passed')){await audit(label+'-passed');audited.add('passed');}continue;}
    if(await enabled('heavy-place')){await press(by('heavy-place'));moves++;continue;}
   }
   if(f.id==='choiceHoldem'){
    if(!peeked&&await enabled('choice-peek')){await press(by('choice-peek'));peeked=true;await check(label+'德州透视单次去重',`document.querySelector('${by('choice-peek')}').disabled&&document.querySelector('.choice-tools p').textContent.includes('已授权')`);if(entry==='season'&&!restored){await reload(f.id,label);restored=true;}continue;}
    if(await enabled('choice-arrange-0')){await audit(label+'-arrange');await press(by(split%2?'choice-arrange-1':'choice-arrange-0'));split++;moves++;continue;}
    if(await enabled('choice-pick-open')){await audit(label+'-choose');await press(by(split%2?'choice-pick-hidden':'choice-pick-open'));split++;moves++;continue;}
    if(await enabled('choice-call')){await press(by('choice-call'));moves++;continue;}
    if(await enabled('choice-check')){await press(by('choice-check'));moves++;continue;}
   }
   if(f.id==='buckshotRoulette'){
    if(!peeked&&await enabled('buckshot-peek')){await press(by('buckshot-peek'));peeked=true;await check(label+'轮盘付费私读不重复',`document.querySelector('${by('buckshot-peek')}')?.disabled||!document.querySelector('${by('buckshot-peek')}')`);if(entry==='season'&&!restored){await reload(f.id,label);restored=true;}continue;}
    if(await enabled('buckshot-shoot-enemy')){
     // The tool inventory is public. Read only our legal clue for the currently chambered shell.
     if(toolNames.size<3){const tool=await ev(`(()=>{const buttons=[...document.querySelectorAll('[data-testid^="buckshot-item-"]:not(:disabled)')],used=${JSON.stringify([...toolNames])};return buttons.filter(b=>!used.includes(b.title)).sort((a,b)=>['放大镜','手铐','手锯','香烟','一次性手机','逆转器','啤酒','肾上腺素','过期药'].indexOf(a.title)-['放大镜','手铐','手锯','香烟','一次性手机','逆转器','啤酒','肾上腺素','过期药'].indexOf(b.title)).map(b=>({id:b.getAttribute('data-testid'),name:b.title}))[0]??null;})()`);if(tool){toolNames.add(tool.name);await press(by(tool.id));moves++;continue;}}
     const blank=await ev(`Boolean(document.querySelector('${by('buckshot-private')}')?.textContent.match(/后第1发[ ]*空包/))`);await press(by(blank?'buckshot-shoot-self':'buckshot-shoot-enemy'));moves++;continue;
    }
   }
   await pause(110);
  }
  if(!done)throw Error(`Did not finish ${f.id}: actions=${moves}, recaps=${recaps.size}, elapsed=${Date.now()-started}`);
  if(!recaps.size)throw Error('Match completed without any RoundRecap');
  if(f.id==='heavyThirteen'&&recaps.size!==14)throw Error(`Expected14 completed-round receipts, got ${recaps.size}`);
  await check(label+'仅自动槽变更手动三槽未污染',`JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem('${saveKey}')).slots).filter(([id])=>id!=='autosave')))===${JSON.stringify(oldManual)}`);
  report.completions.push({name:label,game:f.id,entry,seed:f.seed,moves,recaps:recaps.size,peeked,passes,split,tools:[...toolNames],restored,elapsedMs:Date.now()-started});console.log('COMPLETE',label,JSON.stringify(report.completions.at(-1)));
 }
 const run=async(f,label,entry)=>{try{await play(f,label,entry);report.checks.push({name:label+'完整实玩通关',ok:true});}catch(e){report.failures.push({name:label,error:String(e.stack??e),dom:await ev('document.body.innerText.slice(-2400)').catch(()=>null)});await screenshot(label+'-failure').catch(()=>{});console.error('FAIL',label,e.message);}};
 if(!entryFilter||entryFilter==='season')for(const id of ['heavyThirteen','choiceHoldem','buckshotRoulette'].filter(id=>!gameFilter||id===gameFilter)){
  const candidates=fixtures.filter(f=>f.id===id);if(!candidates.length)throw Error('Missing official fixture '+id);
  for(const[w,h]of sizes.filter(([w,h])=>!sizeFilter||`${w}x${h}`===sizeFilter)){const index=sizes.findIndex(s=>s[0]===w&&s[1]===h),f=id==='buckshotRoulette'&&w===1280&&h===800?candidates.find(f=>f.seed===4069)??candidates[index%candidates.length]:candidates[index%candidates.length];await viewport(w,h);await run(f,`season-${id}-${w}x${h}`,'season');}
 }
 if(!sizeFilter)for(const entry of ['practice','arena'].filter(e=>!entryFilter||entryFilter===e))for(const id of ['heavyThirteen','choiceHoldem','buckshotRoulette'].filter(id=>!gameFilter||id===gameFilter)){await viewport(1280,720);await run(fixtures.find(f=>f.id===id),`${entry}-${id}-1280x720`,entry);}
 report.consoleErrors=[...b.errors];
}catch(e){report.failures.push({name:'suite',error:String(e.stack??e)});}
finally{
 b?.close();report.ok=!report.failures.length&&!report.consoleErrors.length&&!report.layouts.some(l=>l.issues.length);
 const suffix=[gameFilter,sizeFilter,entryFilter].filter(Boolean).join('-');writeFileSync(new URL(suffix?`play-report-${suffix}.json`:'play-report.json',root),JSON.stringify(report,null,2));console.log(JSON.stringify({ok:report.ok,checks:report.checks.length,layouts:report.layouts.length,completions:report.completions.length,failures:report.failures.length,consoleErrors:report.consoleErrors.length}));if(!report.ok)process.exitCode=1;
}
