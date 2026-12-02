import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {headlessClient,pause} from './headless-client.mjs';
import {inspectBattleLayout} from './battle-layout.mjs';

const root=new URL('../../artifacts/v3.4.1-qa/',import.meta.url),base=process.env.QA_BASE_URL??'http://127.0.0.1:4177/';mkdirSync(root,{recursive:true});
const fixtures=JSON.parse(readFileSync(new URL('fixtures.json',root),'utf8')),legacy=JSON.parse(readFileSync(new URL('legacy.json',root),'utf8'));
const sizes=[[1280,720],[1280,800],[1440,900],[320,844],[390,844]],filter=process.argv.find(v=>v.startsWith('--game='))?.slice(7),playOnly=process.argv.includes('--play-only'),layoutOnly=process.argv.includes('--layout-only');
const report={version:'3.4.1',headless:true,isolatedStorage:true,checks:[],layouts:[],failures:[],consoleErrors:[]};
const storeKey='black-box-protocol-saves-v2',prefKey='black-box-protocol-round-recaps-v341',slot=`JSON.parse(localStorage.getItem('${storeKey}')).slots.autosave.snapshot`;
const runtime=`Object.values((${slot}).runtimeSnapshots).find(r=>r.matchId===((${slot}).season.phase==='MAIN_MATCH'?(${slot}).season.mainMatchId:(${slot}).season.sessionId+'-duel-'+(${slot}).season.duelId))`,state=`(${runtime}).state`,receipt=`(${runtime}).ui.roundRecap`;
const by=id=>`[data-testid="${id}"]`;

/** Inspect only the exposed receipt, not the deliberately covered board underneath. */
function inspectReceipt(){
 const issues=[],scope=document.querySelector('.round-recap-card'),bar=document.querySelector('[data-testid="round-recap-bar"]'),doc=document.documentElement;
 if(doc.scrollWidth>innerWidth)issues.push(`page horizontal overflow ${doc.scrollWidth}/${innerWidth}`);
 if(innerWidth>=1000&&doc.scrollHeight>innerHeight)issues.push(`desktop vertical scroll ${doc.scrollHeight}/${innerHeight}`);
 const scrolls=n=>/auto|scroll/.test(getComputedStyle(n).overflowY)&&n.scrollHeight>n.clientHeight+1;
 const visible=n=>{if(!n.getClientRects().length||getComputedStyle(n).visibility==='hidden')return false;for(let p=n;p;p=p.parentElement)if(p.tagName==='DETAILS'&&!p.open&&!p.querySelector(':scope>summary')?.contains(n))return false;return true;};
 let htmlTextCount=0,hitTestCount=0;
 if(!scope)return{width:innerWidth,height:innerHeight,issues:['receipt dialog missing']};
 const bounds=scope.getBoundingClientRect();if(bounds.left<0||bounds.right>innerWidth||bounds.top<0||bounds.bottom>innerHeight)issues.push('receipt outside viewport');
 for(const node of scope.querySelectorAll('*')){
  if(!visible(node))continue;const r=node.getBoundingClientRect(),cs=getComputedStyle(node),text=[...node.childNodes].filter(n=>n.nodeType===3&&n.textContent.trim());
  if(text.length){htmlTextCount++;if(/hidden|clip/.test(cs.overflowX)&&node.scrollWidth>node.clientWidth+1||/hidden|clip/.test(cs.overflowY)&&node.scrollHeight>node.clientHeight+1)issues.push('receipt text clipped: '+node.textContent.trim());
   let scrollY=false;for(let p=node.parentElement;p;p=p.parentElement){const b=p.getBoundingClientRect(),s=getComputedStyle(p);if(/hidden|clip/.test(s.overflowX)&&(r.left<b.left-1||r.right>b.right+1))issues.push('receipt text outside x clip: '+node.textContent.trim());if(!scrollY&&/hidden|clip/.test(s.overflowY)&&(r.top<b.top-1||r.bottom>b.bottom+1))issues.push('receipt text outside y clip: '+node.textContent.trim());scrollY||=scrolls(p);if(p===scope)break;}}
  if(node.matches('button,input,summary')&&!node.disabled&&r.top>=0&&r.bottom<=innerHeight&&r.width&&r.height){let clipped=false;for(let p=node.parentElement;p&&p!==scope;p=p.parentElement){const b=p.getBoundingClientRect();if(scrolls(p)&&(r.top<b.top||r.bottom>b.bottom))clipped=true;}if(!clipped){hitTestCount++;const h=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);if(!h||!node.contains(h)&&!h.contains(node))issues.push('receipt control blocked: '+node.textContent.trim());}}
 }
 if(!bar)issues.push('persistent recap bar missing');
 return{width:innerWidth,height:innerHeight,document:{scrollHeight:doc.scrollHeight,scrollWidth:doc.scrollWidth},audited:{htmlTextCount,hitTestCount},issues:[...new Set(issues)]};
}

let b;
try{
 b=await headlessClient(root,Number(process.env.QA_PORT??9261));const{send,ev,wait,press,click,key,viewport,screenshot}=b;
 const check=async(name,expression)=>{const ok=Boolean(await ev(expression));report.checks.push({name,ok});if(!ok)throw Error(name);};
 const scenario=async(name,fn)=>{try{await fn();report.checks.push({name,ok:true});console.log('PASS',name);}catch(e){report.failures.push({name,error:String(e.stack??e),dom:await ev('document.body.innerText.slice(-2400)').catch(()=>null)});await screenshot(name+'-failure').catch(()=>{});console.error('FAIL',name,e.message);}};
 const title=async()=>{await send('Page.navigate',{url:base});await wait('!!document.querySelector(".v33-title-screen")');};
 const install=async f=>{await title();await ev(`(()=>{localStorage.clear();for(const[k,v]of Object.entries(${JSON.stringify(f.data)}))localStorage.setItem(k,v);})()`);await send('Page.reload');await wait('!!document.querySelector(".v33-title-screen")');};
 const enter=async f=>{await install(f);await press('[data-title-action="continue"]');await wait('!!document.querySelector(".battle-frame")');await wait(`!!document.querySelector('${by('round-recap-bar')}')`);await pause(150);};
 const audit=async(name,popup=false)=>{await ev('window.scrollTo(0,0)');await pause(65);const info=await ev(`(${(popup?inspectReceipt:inspectBattleLayout).toString()})()`);
  if(!popup){const extra=await ev(`(()=>{const b=document.querySelector('${by('round-recap-bar')}'),issues=[];if(!b)return ['bar missing'];const r=b.getBoundingClientRect();if(innerWidth>=1000&&(r.top<0||r.bottom>innerHeight))issues.push('bar outside viewport');for(const n of b.querySelectorAll('*')){const s=getComputedStyle(n);if(/hidden|clip/.test(s.overflowX)&&n.scrollWidth>n.clientWidth+1||/hidden|clip/.test(s.overflowY)&&n.scrollHeight>n.clientHeight+1)issues.push('bar clipped: '+n.textContent);}return issues;})()`);info.issues.push(...extra);}
  report.layouts.push({name,...info});if(info.issues.length){console.error('LAYOUT',name,info.issues);await screenshot(name+'-layout');}else if(name.endsWith('1280x720'))await screenshot(name);};
 const manual=()=>ev(`JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem('${storeKey}')).slots).filter(([id])=>id!=='autosave')))`);
 const reload=async()=>{await send('Page.reload');await wait('!!document.querySelector(".v33-title-screen")');await press('[data-title-action="continue"]');await wait('!!document.querySelector(".battle-frame")');await pause(180);};
 const ready=async id=>await ev(`!!document.querySelector('${by(id)}')&&!document.querySelector('${by(id)}').disabled`);
 const fill=async(selector,value)=>{await press(selector);await send('Input.dispatchKeyEvent',{type:'keyDown',key:'a',code:'KeyA',windowsVirtualKeyCode:65,modifiers:2});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'a',code:'KeyA',windowsVirtualKeyCode:65,modifiers:2});await send('Input.insertText',{text:String(value)});await key('Enter');};
 if(!playOnly)for(const f of fixtures.filter(f=>!filter||f.id===filter))for(const[w,h]of sizes){await scenario(`${f.id}-${w}x${h}`,async()=>{
  await viewport(w,h);await enter(f);const mode=await ev(`${receipt}.last.mode`),oldSlots=await manual();
  await check(`${f.id}战报四字段与数字${w}x${h}`,`(()=>{const r=${receipt}.last;return r.roundLabel&&r.winnerTitle&&r.reasonSummary&&/[0-9]/.test(r.playerDelta)&&r.highlights.length>0})()`);
  if(mode==='popup'){await wait(`!!document.querySelector('${by('round-recap-overlay')}')`);await audit(`${f.id}-popup-${w}x${h}`,true);await key('Escape');}else await check(`${f.id}连续棋盘不自动遮罩${w}x${h}`,`!document.querySelector('${by('round-recap-overlay')}')`);
  await wait(`!document.querySelector('${by('round-recap-overlay')}')`);await audit(`${f.id}-bar-${w}x${h}`);
  await press(by('round-recap-bar'));await wait(`!!document.querySelector('${by('round-recap-overlay')}')`);await check(`${f.id}顶条复看明细${w}x${h}`,`document.querySelector('.round-recap-card h3').textContent===${receipt}.last.winnerTitle&&document.querySelector('${by('round-recap-player-delta')}').textContent===${receipt}.last.playerDelta`);await press('[aria-label="关闭小轮结算单"]');
  await check(`${f.id}手动三槽不改写${w}x${h}`,`JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem('${storeKey}')).slots).filter(([id])=>id!=='autosave')))===${JSON.stringify(oldSlots)}`);
 });}

 if(!layoutOnly){
 const settle=async(label)=>{await wait(`!!document.querySelector('${by('round-recap-overlay')}')`);await check(`${label}新回执有赢家与精确增减`,`!!document.querySelector('.round-recap-card h3').textContent&&/[+−±].*[0-9]/.test(document.querySelector('${by('round-recap-player-delta')}').textContent)`);await audit(label+'-popup',true);};
 for(const id of ['minorityGame','uniqueMinimum','lifetimeAuction','auditLedger','smuggling','sniperPoker','indianPoker'].filter(id=>!filter||id===filter))await scenario(`${id}-real-next-round`,async()=>{
  await viewport(1280,720);await enter(fixtures.find(f=>f.id===id));await wait(`!!document.querySelector('${by('round-recap-overlay')}')`);const before=await ev(`${receipt}.last.id`);await key(' ');await wait(`!document.querySelector('${by('round-recap-overlay')}')`);
  if(id==='minorityGame'){await click('公开表态，进入盘面操盘');await click('跳过操盘，直接投票');await click('锁定匿名投票');}
  if(id==='uniqueMinimum'){const ids=await ev(`[...document.querySelectorAll('.um-hand button:not(:disabled)')].slice(0,2).map(n=>n.getAttribute('data-testid'))`);for(const card of ids)await press(by(card));await press(by('unique-reveal-pair'));await press('.um-locks button');}
  if(id==='lifetimeAuction'){await fill(by('time-bid-input'),37);await press(by('time-submit'));}
  if(id==='auditLedger'){await press(by('audit-open-bet'));await press(by('audit-bet-false'));await press(by('audit-mult-2'));await press(by('audit-submit'));}
  if(id==='smuggling'){await press(by('smuggle-pass'));}
  if(id==='sniperPoker'){for(let i=0;i<90&&!await ev(`!!document.querySelector('${by('round-recap-overlay')}')`);i++){if(await ready('sniper-lock'))await press(by('sniper-lock'));else if(await ready('sniper-check'))await press(by('sniper-check'));else if(await ready('sniper-call'))await press(by('sniper-call'));else await pause(180);}}
  if(id==='indianPoker'){for(let i=0;i<80&&!await ev(`!!document.querySelector('${by('round-recap-overlay')}')`);i++){if(await ev('!!document.querySelector(".reveal-curtain")')){await pause(180);continue;}const action=await ev(`[...document.querySelectorAll('.battle-stage button:not(:disabled)')].find(b=>b.textContent.trim()==='过牌'||b.textContent.trim().startsWith('跟注 '))?.textContent.trim()`);if(action)await click(action);else await pause(180);}}
  await settle(id);await check(`${id}回执按新小局更新`,`${receipt}.last.id!==${JSON.stringify(before)}`);const id2=await ev(`${receipt}.last.id`),totals=await ev(`${receipt}.last.playerDelta`),round=await ev(`${state}.round`),oldSlots=await manual();
  // Blank-mask dismissal leaves this result intact; Enter, tested above, advances only once.
  await send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,x:4,y:4});await send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,x:4,y:4});await wait(`!document.querySelector('${by('round-recap-overlay')}')`);await check(`${id}遮罩关闭不偷走下一轮`,`${state}.round===${round}`);
  await reload();await check(`${id}刷新保留已确认回执`,`${receipt}.last.id===${JSON.stringify(id2)}&&${receipt}.last.playerDelta===${JSON.stringify(totals)}&&!document.querySelector('${by('round-recap-overlay')}')`);await check(`${id}刷新不覆盖手动槽`,`JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem('${storeKey}')).slots).filter(([id])=>id!=='autosave')))===${JSON.stringify(oldSlots)}`);await audit(id+'-restored');
 });

 for(const id of ['dualCipher','twelveShogi','nineGridFlip','siegeBlockade','unknownLaw'].filter(id=>!filter||id===filter))await scenario(`${id}-real-continuous-step`,async()=>{
  await viewport(1280,720);await enter(fixtures.find(f=>f.id===id));const before=await ev(`${receipt}.last.id`);
  if(id==='dualCipher'){await wait('!document.querySelector("select[aria-label=对战密码第1位]").disabled');await click('信号干扰');}
  if(id==='twelveShogi'){await wait('!!document.querySelector(".shogi-square.seat-0:not(:disabled)")');let chosen=false;const options=await ev(`[...document.querySelectorAll('.shogi-square.seat-0')].map(n=>n.getAttribute('aria-label'))`);for(const a of options){await press(`[aria-label="${a}"]`);const target=await ev(`document.querySelector('.shogi-square.legal')?.getAttribute('aria-label')`);if(target){await press(`[aria-label="${target}"]`);await click('确认落子');chosen=true;break;}}if(!chosen)throw Error('No public legal move');}
  if(id==='nineGridFlip'){await wait('!!document.querySelector(".m5-flip-hand-card:not(:disabled)")');await press('.m5-flip-hand-card:not(:disabled)');await press('.m5-flip-cell.empty:not(:disabled)');}
  if(id==='siegeBlockade'){await wait('!!document.querySelector(".sb-square.legal:not(:disabled)")');await press('.sb-square.legal:not(:disabled)');await press(by('siege-choke'));const wall=await ev(`document.querySelector('[data-testid^="siege-build-"]')?.getAttribute('data-testid')`);await press(by(wall));}
  if(id==='unknownLaw'){await wait(`!!document.querySelector('${by('unknown-move-up')}')&&!document.querySelector('${by('unknown-move-up')}').disabled`);await press(by('unknown-move-up'));}
  await wait(`${receipt}.last.id!==${JSON.stringify(before)}`);await check(`${id}新动作非阻断更新顶条`,`!document.querySelector('${by('round-recap-overlay')}')&&document.querySelector('${by('round-recap-bar')}').textContent.includes('上步')`);await check(`${id}对手增减角标可见`,`document.querySelectorAll('.recap-seat-delta').length>0`);await audit(id+'-after-public-step');
 });
 if(!filter)await scenario('popup-preference-and-legacy',async()=>{
  await viewport(1280,720);await enter(fixtures.find(f=>f.id==='lifetimeAuction'));await wait(`!!document.querySelector('${by('round-recap-overlay')}')`);await press('.round-recap-card .round-recap-toggle input');await wait(`!document.querySelector('${by('round-recap-overlay')}')`);
  await check('关闭小轮弹窗持久化',`JSON.parse(localStorage.getItem('${prefKey}')).state.popupsEnabled===false`);await press(by('round-recap-bar'));await wait(`!!document.querySelector('${by('round-recap-overlay')}')`);await key('Escape');await press(by('time-next'));await press(by('time-submit'));await wait(`${state}.history.length===2`);await check('极速模式只刷新顶条',`!document.querySelector('${by('round-recap-overlay')}')&&!!document.querySelector('${by('round-recap-bar')}')`);await reload();await check('极速设置刷新保持关闭',`!document.querySelector('${by('round-recap-overlay')}')&&JSON.parse(localStorage.getItem('${prefKey}')).state.popupsEnabled===false`);
  await click('音效/设置');await wait('!!document.querySelector(".battle-drawer")');await press('.battle-drawer .round-recap-toggle input');await check('全局设置可重新开启',`JSON.parse(localStorage.getItem('${prefKey}')).state.popupsEnabled===true`);await press('[aria-label="关闭音效与设置"]');
  await enter(legacy);await check('旧档补齐顶条而不追弹旧结算',`!!document.querySelector('${by('round-recap-bar')}')&&!document.querySelector('${by('round-recap-overlay')}')&&${receipt}.version===1`);
 });
 if(!filter)await scenario('tactical-highlight-before-receipt',async()=>{
  const f=JSON.parse(readFileSync(new URL('tactical.json',root),'utf8'));await viewport(1280,720);await install(f);await press('[data-title-action="continue"]');await wait('!!document.querySelector("[aria-label=契约破裂短演出]")');
  await check('背刺短演出先于回执且旧下一轮保持保护',`!document.querySelector('${by('round-recap-overlay')}')&&document.querySelector('[data-round-continue]').disabled`);await click('记下这笔账');await check('短对话确认后恢复原下一轮',`!document.querySelector('[data-round-continue]').disabled`);await press('[aria-label="关闭条款战术"]');await wait(`!!document.querySelector('${by('round-recap-overlay')}')`);await audit('tactics-then-receipt',true);await press(by('round-recap-continue'));await check('背刺与回执顺序完成后确实进第二轮',`${state}.round===2&&!document.querySelector('${by('round-recap-overlay')}')`);
 });
 if(!filter)await scenario('final-receipt-before-automatic-transition',async()=>{
  const f=JSON.parse(readFileSync(new URL('pre-final.json',root),'utf8'));await viewport(1280,720);await install(f);await press('[data-title-action="continue"]');await wait('!!document.querySelector(".battle-frame")');
  for(let i=0;i<90&&!await ev(`!!document.querySelector('${by('round-recap-overlay')}')`);i++){if(await ev('!!document.querySelector(".reveal-curtain")')){await pause(180);continue;}const action=await ev(`[...document.querySelectorAll('.battle-stage button:not(:disabled)')].find(b=>b.textContent.trim()==='过牌'||b.textContent.trim().startsWith('跟注 '))?.textContent.trim()`);if(action)await click(action);else await pause(180);}
  await settle('indian-final');await check('最后一手显示后保持淘汰赛不抢跳',`${state}.status==='FINISHED'&&(${slot}).season.phase==='DEATH_MATCH'`);await key('Enter');await wait('!document.querySelector(".battle-frame")');await check('确认最后回执后仅结算一次',`(${slot}).season.phase!=='DEATH_MATCH'`);
 });
 }
 report.consoleErrors=[...b.errors];
}catch(e){report.failures.push({name:'suite',error:String(e.stack??e)});}
finally{
 b?.close();report.ok=!report.failures.length&&!report.consoleErrors.length&&!report.layouts.some(l=>l.issues.length);
 const suffix=filter?`-${filter}`:playOnly?'-play':layoutOnly?'-layout':'';writeFileSync(new URL(`report${suffix}.json`,root),JSON.stringify(report,null,2));
 console.log(JSON.stringify({ok:report.ok,checks:report.checks.length,layouts:report.layouts.length,failures:report.failures.length,consoleErrors:report.consoleErrors.length}));if(!report.ok)process.exitCode=1;
}
