import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {headlessClient,pause} from './headless-client.mjs';
import {inspectBattleLayout} from './battle-layout.mjs';

/** Independent headless profile; never attaches to, focuses, or edits the player's browser. */
const root=new URL('../../artifacts/v4.0-m5-qa/',import.meta.url),base=process.env.QA_BASE_URL??'http://127.0.0.1:4177/';mkdirSync(root,{recursive:true});
const fixtures=JSON.parse(readFileSync(new URL('fixtures.json',root),'utf8'));
const sizes=[[1280,720],[1280,800],[1440,900],[320,844],[390,844]],gameFilter=process.argv.find(a=>a.startsWith('--game='))?.slice(7),sizeFilter=process.argv.find(a=>a.startsWith('--viewport='))?.slice(11),entryFilter=process.argv.find(a=>a.startsWith('--entry='))?.slice(8),featureFilter=process.argv.find(a=>a.startsWith('--feature='))?.slice(10);
const report={version:'3.4.1',milestone:'v4.0-M5',headless:true,isolatedStorage:true,checks:[],layouts:[],completions:[],failures:[],consoleErrors:[]};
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
 b=await headlessClient(root,Number(process.env.QA_PORT??(9341+Math.max(0,['pointRoulette','roulette24','hitStay','choicePoker'].indexOf(gameFilter)))));const{send,ev,wait,press,click,key,viewport,screenshot}=b;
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
 const ids=['pointRoulette','roulette24','hitStay','choicePoker'],prefixes={pointRoulette:'point',roulette24:'r24',hitStay:'hit',choicePoker:'cp'};
 const gameSelector=id=>by(prefixes[id]+'-game');
 const enter=async(f,entry='season')=>{
  await install(f);
  if(entry==='season')await press('[data-title-action="continue"]');
  else {await press('[data-title-action="modes"]');await click(entry==='practice'?'全游戏练习室':'自定义擂台');if(entry==='practice'){await wait('!!document.querySelector(".v2-practice-menu")');const field=await exists('select[aria-label="练习主赛人数"]');if(field)await select('select[aria-label="练习主赛人数"]',6);if(await exists('.v2-practice-privilege input'))await press('.v2-practice-privilege input');await ev(`(()=>{const original=crypto.getRandomValues.bind(crypto);crypto.getRandomValues=array=>{if(array instanceof Uint32Array&&array.length===1){array[0]=${f.seed};return array;}return original(array);};})()`);await click(`练习《${f.name}》`);}else{await wait('!!document.querySelector("select[aria-label=擂台游戏]")');await select('select[aria-label="擂台游戏"]',f.id);await wait(`document.querySelector('select[aria-label="擂台游戏"]').value===${JSON.stringify(f.id)}`);if(f.kind==='MAIN_MATCH'){await wait('!!document.querySelector("select[aria-label=擂台人数]")');await select('select[aria-label="擂台人数"]',6);}await press('input[aria-label=擂台协议编号]');await send('Input.dispatchKeyEvent',{type:'keyDown',key:'a',code:'KeyA',windowsVirtualKeyCode:65,modifiers:2});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'a',code:'KeyA',windowsVirtualKeyCode:65,modifiers:2});await send('Input.insertText',{text:String(f.seed)});await click('开始自定义擂台');}}
  await wait(`!!document.querySelector('${gameSelector(f.id)}')`);await wait('!document.querySelector(".reveal-curtain")');
 };

 async function play(f,label,entry='season'){
  const game=gameSelector(f.id),recaps=new Set(),audited=new Set(),mechanics=new Set();let moves=0,peeked=false,restored=false,checkedReopen=false,done=false,hitReversalArmed=false;const prefix=prefixes[f.id];
  const started=Date.now();await enter(f,entry);const oldManual=await manuals();if(f.focus&&await exists('[data-testid=round-recap-overlay]')){await press(by('round-recap-continue'));await wait('!document.querySelector("[data-testid=round-recap-overlay]")');}await audit(label+'-initial');
  const draining=async()=>{
   if(await exists('.reveal-curtain')){await key('Escape');return true;}
   if(await exists('[data-testid="round-recap-overlay"]')){
    const info=await ev(`(()=>{const c=document.querySelector('.round-recap-card'),delta=c.querySelector('${by('round-recap-player-delta')}')?.textContent,row=[...c.querySelectorAll('.round-recap-highlights li')].find(n=>n.querySelector('span')?.textContent===delta),name=row?.querySelector('b')?.cloneNode(true);name?.querySelector('i')?.remove();return{id:document.querySelector('${by('round-recap-bar')}')?.getAttribute('data-recap-id'),title:c.querySelector('h3')?.textContent,delta,viewerName:name?.textContent.trim(),game:c.getAttribute('data-recap-game'),text:c.textContent};})()`);
    if(f.id==='pointRoulette'&&/响枪|生还/.test(info.text))mechanics.add('firing');
    if(f.id==='roulette24'){if(info.text.includes('连续五跳'))mechanics.add('five-skips');if(info.text.includes('响枪'))mechanics.add('live-payment');}
    if(f.id==='hitStay'&&info.text.includes('-1'))mechanics.add('minus');
    if(f.id==='hitStay'&&hitReversalArmed&&info.viewerName&&info.title.includes(info.viewerName)&&!/平分/.test(info.title)&&/未爆且最接近|更多张手牌/.test(info.text)&&info.text.includes('-1'))mechanics.add('minus-reversal');
    if(f.id==='choicePoker'&&/弱牌胜|LOW/.test(info.text)){mechanics.add('low');if(/葫芦|四条|同花顺|五条/.test(info.text)&&info.viewerName&&info.title.includes(info.viewerName))mechanics.add('low-reversal');}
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
   if(f.id==='NO_GAME'&&await ev(`[...document.querySelectorAll('.negative-runs small')].some(n=>/连[2-9]/.test(n.textContent))`))mechanics.add('runs');
   const finishId=prefix+'-finish';
   if(await enabled(finishId)){await pause(160);if(await draining())continue;if(!await enabled(finishId))continue;await audit(label+'-final');await press(by(finishId));await wait(`!document.querySelector('${game}')`);done=true;break;}
   const nextId=prefix+'-next';
   if(await enabled(nextId)){await pause(160);if(await draining())continue;if(!await enabled(nextId))continue;if(!audited.has('settled')){await audit(label+'-settled');audited.add('settled');}if(await draining())continue;if(!await enabled(nextId))continue;try{await press(by(nextId));}catch(error){if(!String(error).includes('Missing control')||await enabled(nextId))throw error;}moves++;continue;}
   // All decisions use rendered/public controls. Raw state is read only by the
   // byte-for-byte restore fingerprint; hidden cards/bids never select an action.
   const peekId=prefix+'-peek';
   if(!peeked&&await enabled(peekId)){await pause(180);if(await draining())continue;if(!await enabled(peekId))continue;
    await press(by(peekId));peeked=true;await check(label+'同窗口收费仅一次',`!document.querySelector('${by(peekId)}')||document.querySelector('${by(peekId)}').disabled`);
    if(entry==='season'){await reload(f.id,label);restored=true;}continue;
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
     await pause(160);if(await draining())continue;if(!await enabled('r24-pull'))continue;
     try{if(await enabled('r24-plan'))await press(by('r24-plan'));if(moves<15&&await enabled('r24-skip'))await press(by('r24-skip'));else if(await enabled('r24-pull'))await press(by('r24-pull'));moves++;}
     catch(error){if(!String(error).includes('round-recap-backdrop'))throw error;await draining();}continue;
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
   await pause(110);
  }
  if(!done)throw Error(`Did not finish ${f.id}: actions=${moves}, recaps=${recaps.size}, elapsed=${Date.now()-started}`);
  if(!recaps.size)throw Error('Match completed without any RoundRecap');
  if(f.id==='pointRoulette'&&!mechanics.has('firing'))throw Error('Final firing not observed');
  
  if(entry==='season'&&!restored)throw Error('A formal match ended without a paid planning-window refresh check');
  if(f.focus&&entry==='season'&&!mechanics.has(f.focus))throw Error(`Required published mechanic was not observed: ${f.focus}`);
  await check(label+'仅自动槽变更手动三槽未污染',`JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem('${saveKey}')).slots).filter(([id])=>id!=='autosave')))===${JSON.stringify(oldManual)}`);
  report.completions.push({name:label,game:f.id,entry,seed:f.seed,moves,recaps:recaps.size,peeked,mechanics:[...mechanics],restored,elapsedMs:Date.now()-started});console.log('COMPLETE',label,JSON.stringify(report.completions.at(-1)));
 }
 const run=async(f,label,entry)=>{try{await play(f,label,entry);report.checks.push({name:label+'完整实玩通关',ok:true});}catch(e){report.failures.push({name:label,error:String(e.stack??e),dom:await ev('document.body.innerText.slice(-2400)').catch(()=>null)});await screenshot(label+'-failure').catch(()=>{});console.error('FAIL',label,e.message);}};
 if(!featureFilter&&(!entryFilter||entryFilter==='season'))for(const id of ids.filter(id=>!gameFilter||id===gameFilter)){
  const candidates=fixtures.filter(f=>f.id===id);if(!candidates.length)throw Error('Missing official fixture '+id);
  for(const[w,h]of sizes.filter(([w,h])=>!sizeFilter||`${w}x${h}`===sizeFilter)){
   const index=sizes.findIndex(s=>s[0]===w&&s[1]===h),normal=candidates.filter(f=>!f.focus),focused=candidates.find(f=>f.focus),f=normal[index%normal.length];await viewport(w,h);await run(f,`season-${id}-${w}x${h}`,'season');
  }
 }
 if(!sizeFilter&&!entryFilter)for(const f of fixtures.filter(f=>f.focus&&(!featureFilter||f.focus===featureFilter)&&(!gameFilter||f.id===gameFilter)&&!report.completions.some(c=>c.game===f.id&&c.mechanics.includes(f.focus)))){await viewport(1280,800);await run(f,`feature-${f.id}-${f.focus}-1280x800`,'season');}
 if(!featureFilter&&!sizeFilter)for(const entry of ['practice','arena'].filter(e=>!entryFilter||entryFilter===e))for(const id of ids.filter(id=>!gameFilter||id===gameFilter)){await viewport(1280,720);await run(fixtures.find(f=>f.id===id),`${entry}-${id}-1280x720`,entry);}
 report.consoleErrors=[...b.errors];
}catch(e){report.failures.push({name:'suite',error:String(e.stack??e)});}
finally{
 b?.close();report.ok=!report.failures.length&&!report.consoleErrors.length&&!report.layouts.some(l=>l.issues.length);
 const suffix=[gameFilter,featureFilter,sizeFilter,entryFilter].filter(Boolean).join('-');writeFileSync(new URL(suffix?`play-report-${suffix}.json`:'play-report.json',root),JSON.stringify(report,null,2));console.log(JSON.stringify({ok:report.ok,checks:report.checks.length,layouts:report.layouts.length,completions:report.completions.length,failures:report.failures.length,consoleErrors:report.consoleErrors.length}));if(!report.ok)process.exitCode=1;
}











