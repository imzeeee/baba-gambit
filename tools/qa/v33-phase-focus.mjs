import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {headlessClient,pause} from './headless-client.mjs';

const root=new URL('../../artifacts/v3.3-qa/',import.meta.url),base=process.env.QA_BASE_URL??'http://127.0.0.1:4175/';
mkdirSync(root,{recursive:true});
const {fixtures,rooms,seed}=JSON.parse(readFileSync(new URL('phase-fixtures.json',root),'utf8'));
const viewports=[[1280,720],[1280,800],[1440,900],[320,740],[390,844]];
const savedSeason=`JSON.parse(localStorage.getItem('black-box-protocol-saves-v2')).slots.autosave.snapshot.season`;
const report={version:'3.3.0',baselineTests:1398,headless:true,isolatedStorage:true,fixtureSeed:seed,viewports,checks:[],layouts:[],failures:[],consoleErrors:[]};
let browser,shot=0;

/** Scrollable drawers/sidebars may contain offscreen children; clipping elsewhere is a failure. */
function inspectFocusLayout(){
  const issues=[],doc=document.documentElement,desktop=innerWidth>=1000;
  const scope=document.querySelector('[data-title-modal],.social-focus-frame .battle-drawer,.social-negotiation-overlay .battle-drawer,.social-intel-overlay .battle-drawer,.social-memory-overlay .battle-drawer,.phase-focus-drawer,.night-terminal-overlay [role="dialog"]')??document.querySelector('.v32-dossier-desk,.social-focus-frame,.phase-focus-frame');
  const label=node=>(node.getAttribute('aria-label')??node.textContent??'').trim().replace(/\s+/g,' ').slice(0,85);
  const visible=node=>{
    if(!node.getClientRects().length||getComputedStyle(node).visibility==='hidden'||node.closest('[hidden],[inert]'))return false;
    for(let p=node;p;p=p.parentElement)if(p.tagName==='DETAILS'&&!p.open&&!p.querySelector(':scope>summary')?.contains(node))return false;
    return true;
  };
  const scrolls=(node,axis)=>/auto|scroll/.test(getComputedStyle(node)[axis==='x'?'overflowX':'overflowY'])&&node[axis==='x'?'scrollWidth':'scrollHeight']>node[axis==='x'?'clientWidth':'clientHeight']+1;
  const reachable=(node,axis)=>{for(let p=node.parentElement;p;p=p.parentElement)if(scrolls(p,axis))return true;return !desktop&&axis==='y';};
  const inScrollClip=node=>{const r=node.getBoundingClientRect();for(let p=node.parentElement;p;p=p.parentElement){const b=p.getBoundingClientRect();if(scrolls(p,'x')&&(r.right>b.right||r.left<b.left)||scrolls(p,'y')&&(r.top<b.top||r.bottom>b.bottom))return true;}return false;};
  if(doc.scrollWidth>innerWidth)issues.push(`document horizontal overflow ${doc.scrollWidth}/${innerWidth}`);
  if(desktop&&doc.scrollHeight>innerHeight)issues.push(`document vertical overflow ${doc.scrollHeight}/${innerHeight}`);
  if(!scope)return{width:innerWidth,height:innerHeight,documentWidth:doc.scrollWidth,documentHeight:doc.scrollHeight,issues:[...issues,'focus surface missing']};
  const scopeRect=scope.getBoundingClientRect();
  if(desktop&&(scopeRect.top<-.5||scopeRect.bottom>innerHeight+.5))issues.push(`focus surface outside viewport ${scopeRect.top}/${scopeRect.bottom}`);
  if(scope.matches('[role="dialog"]')&&(scopeRect.left<0||scopeRect.right>innerWidth||scopeRect.top<0||scopeRect.bottom>innerHeight))issues.push('dialog outside viewport');
  let htmlTextCount=0,svgTextCount=0,controlCount=0;
  for(const node of [scope,...scope.querySelectorAll('*')]){
    if(!visible(node))continue;
    const r=node.getBoundingClientRect(),style=getComputedStyle(node),html=node.namespaceURI==='http://www.w3.org/1999/xhtml';
    const ownText=html&&[...node.childNodes].some(n=>n.nodeType===3&&n.textContent.trim());
    if(ownText){
      htmlTextCount++;
      if(/hidden|clip/.test(style.overflowX)&&node.scrollWidth>node.clientWidth+1||/hidden|clip/.test(style.overflowY)&&node.scrollHeight>node.clientHeight+1)issues.push(`HTML text clipped: ${label(node)}`);
      // A scroll container protects descendants that can be brought into view. A hidden clip does not.
      let scrollX=false,scrollY=false;
      for(let p=node.parentElement;p;p=p.parentElement){
        const b=p.getBoundingClientRect(),s=getComputedStyle(p);
        if(!scrollX&&/hidden|clip/.test(s.overflowX)&&(r.left<b.left-2||r.right>b.right+2))issues.push(`HTML text outside x clipping parent: ${label(node)}`);
        if(!scrollY&&/hidden|clip/.test(s.overflowY)&&(r.top<b.top-2||r.bottom>b.bottom+2))issues.push(`HTML text outside y clipping parent: ${label(node)}`);
        scrollX ||= scrolls(p,'x');scrollY ||= scrolls(p,'y');
      }
    }
    if(node.tagName.toLowerCase()==='text'&&node.ownerSVGElement){
      svgTextCount++;const b=node.ownerSVGElement.getBoundingClientRect();
      if(r.left<b.left-1||r.right>b.right+1||r.top<b.top-1||r.bottom>b.bottom+1)issues.push(`SVG text clipped: ${label(node)}`);
    }
    if(!html||!node.matches('button,select,input,summary,a[href]')||node.disabled)continue;
    controlCount++;
    if(r.width<1||r.height<1)issues.push(`zero-size control: ${label(node)}`);
    if((r.left<-.5||r.right>innerWidth+.5)&&!reachable(node,'x'))issues.push(`control outside horizontal bounds: ${label(node)}`);
    if((r.top<-.5||r.bottom>innerHeight+.5)&&!reachable(node,'y'))issues.push(`control outside vertical bounds: ${label(node)}`);
    if(r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth&&!inScrollClip(node)){
      const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
      if(!hit||!node.contains(hit)&&!hit.contains(node))issues.push(`blocked control: ${label(node)} by ${hit?.tagName}.${hit?.className}`);
    }
  }
  const core=document.querySelector('[data-core-actions]');
  if(desktop&&scope.matches('.social-focus-frame,.phase-focus-frame')&&core){const r=core.getBoundingClientRect();if(r.top<0||r.bottom>innerHeight||r.left<0||r.right>innerWidth)issues.push('core actions outside viewport');}
  return{width:innerWidth,height:innerHeight,documentWidth:doc.scrollWidth,documentHeight:doc.scrollHeight,htmlTextCount,svgTextCount,controlCount,issues:[...new Set(issues)]};
}

try{
  browser=await headlessClient(root,9243);const {send,ev,wait,press,click,viewport,screenshot}=browser;
  const check=async(name,expression)=>{const value=Boolean(await ev(expression));report.checks.push({name,value,status:value?'通过':'失败'});console.log(`${value?'PASS':'FAIL'} ${name}`);if(!value)throw Error(name);};
  const run=async(name,work)=>{try{await work();}catch(error){const failure={name,error:error instanceof Error?String(error.stack??error):JSON.stringify(error)};report.failures.push(failure);console.error(`FAIL ${name}: ${failure.error}`);try{failure.dom=await ev('document.body.innerText.slice(-2600)');await screenshot(`phase-failure-${++shot}`);}catch{}}};
  const openTitle=async()=>{await send('Page.navigate',{url:base});await wait('!!document.querySelector(".v33-title-screen")');};
  const load=async(id,width=1280,height=800)=>{
    await openTitle();await ev(`(()=>{localStorage.clear();for(const[k,v]of Object.entries(${JSON.stringify(fixtures[id].data)}))localStorage.setItem(k,v);})()`);
    await send('Page.reload');await wait('!!document.querySelector(".v33-title-screen")');await viewport(width,height);await press('[data-title-action="continue"]');
    await wait('!!document.querySelector(".social-focus-frame,.phase-focus-frame")');
    await wait(`(${savedSeason}).phase===${JSON.stringify(fixtures[id].expected.phase)}`);
  };
  const inspect=async(name,width,height)=>{
    await viewport(width,height);await pause(120);
    const result=await ev(`(${inspectFocusLayout.toString()})()`);report.layouts.push({name,...result});await screenshot(`phase-${++shot}-${name}-${width}x${height}`);
    console.log(`${result.issues.length?'FAIL':'PASS'} geometry ${name} ${width}x${height}${result.issues.length?': '+result.issues.join('; '):''}`);
    // Sweep actual scroll areas to inspect their lower text/controls without treating reachable children as clipped.
    const scrollers=await ev(`(()=>{for(const n of document.querySelectorAll('[data-phase-qa-scroll]'))n.removeAttribute('data-phase-qa-scroll');const scope=document.querySelector('[data-title-modal],.social-focus-frame .battle-drawer,.social-negotiation-overlay .battle-drawer,.social-intel-overlay .battle-drawer,.social-memory-overlay .battle-drawer,.phase-focus-drawer,.v32-dossier-desk,.social-focus-frame,.phase-focus-frame');return [...(scope?[scope,...scope.querySelectorAll('*')]:[])].filter(n=>/auto|scroll/.test(getComputedStyle(n).overflowY)&&n.scrollHeight>n.clientHeight+1).map((n,i)=>{n.dataset.phaseQaScroll=String(i);return i;});})()`);
    for(const id of scrollers){
      await ev(`(()=>{const n=document.querySelector('[data-phase-qa-scroll="${id}"]');n.scrollTop=n.scrollHeight;})()`);await pause(40);
      const lower=await ev(`(${inspectFocusLayout.toString()})()`);report.layouts.push({name:`${name}-scroll${id}-end`,...lower});
      await ev(`document.querySelector('[data-phase-qa-scroll="${id}"]').scrollTop=0`);
    }
  };
  const layouts=async name=>{for(const [width,height]of viewports)await inspect(name,width,height);await viewport(1280,800);};
  const closeDrawer=async()=>{const selector=await ev(`document.querySelector('.battle-drawer-heading button')?'.battle-drawer-heading button':document.querySelector('[aria-label="关闭记录抽屉"]')?'[aria-label="关闭记录抽屉"]':null`);if(selector)await press(selector);await wait('!document.querySelector(".battle-drawer,.phase-focus-drawer")');};
  const key=async key=>{const codes={Home:36,ArrowDown:40,ArrowUp:38,Enter:13,Escape:27};await send('Input.dispatchKeyEvent',{type:'keyDown',key,code:key,windowsVirtualKeyCode:codes[key]});await send('Input.dispatchKeyEvent',{type:'keyUp',key,code:key,windowsVirtualKeyCode:codes[key]});await pause(60);};
  const select=async(selector,index)=>{await press(selector);await key('Home');for(let i=0;i<index;i++)await key('ArrowDown');await key('Enter');};
  const fingerprint=`JSON.stringify((()=>{const s=${savedSeason};return {phase:s.phase,day:s.day,ap:s.actionPoints,room:s.m2?.currentRoomId,rngSeed:s.rngSeed,rngStep:s.rngStep,m2RngStep:s.m2?.rngStep,pending:s.m2?.pendingNegotiationId,negotiations:s.m2?.negotiations,intel:s.intrigue?.intel,pieces:s.players.map(p=>[p.id,p.pieces.map(c=>c.id)]),pair:s.eliminationPair,chooser:s.deathChooserId,candidates:s.deathCandidates,game:s.deathGameId};})())`;
  const restore=async name=>{const before=await ev(fingerprint);await send('Page.reload');await wait('!!document.querySelector(".v33-title-screen")');await press('[data-title-action="continue"]');await wait('!!document.querySelector(".social-focus-frame,.phase-focus-frame,.battle-frame")');await check(`${name}刷新继续后恢复存档状态`,`${fingerprint}===${JSON.stringify(before)}`);};

  await run('五房间焦点与资源',async()=>{
    for(const room of rooms){
      await load('social');const ap=await ev(`(${savedSeason}).actionPoints`);
      await press(`.social-focus-radar button[aria-label^="进入${room.name}，"]`);await wait(`(${savedSeason}).m2.currentRoomId===${JSON.stringify(room.id)}`);
      await check(`${room.name}真实切换消耗1 AP并保持5房雷达`, `(${savedSeason}).actionPoints===${ap-1}&&document.querySelectorAll('.social-focus-radar .m2-room-card').length===5&&document.querySelector('.m2-room-interior h2').textContent.includes(${JSON.stringify(room.name)})`);
      const count=await ev('document.querySelectorAll(".m2-present-list>button").length');
      for(let index=0;index<count;index++){
        await press(`.m2-present-list>button:nth-child(${index+1})`);
        await check(`${room.name}选择在场对象${index+1}不消耗AP`,`document.querySelector('.m2-present-list>button:nth-child(${index+1})').getAttribute('aria-pressed')==='true'&&document.querySelector('.social-target-card h3').textContent.includes(document.querySelector('.m2-present-list>button:nth-child(${index+1}) b').textContent)&&(${savedSeason}).actionPoints===${ap-1}`);
      }
      await layouts(`social-room-${room.id}`);await restore(`${room.name}与AP`);
    }
    await load('social');const clue=fixtures.social.expected.auditor;
    await check('审计异常徽记对应真实线索房间与在场对象',`(()=>{const s=${savedSeason},c=s.background.clues.find(c=>c.day===s.day),button=document.querySelector('.m2-room-card[aria-label^="进入${rooms.find(room=>room.id===clue.roomId).name}，"]');return c.roomId===${JSON.stringify(clue.roomId)}&&c.actorIds.every(id=>s.m2.locations[id]===c.roomId)&&button.dataset.auditorClue==='true'&&button.querySelector('.social-auditor-badge')&&button.querySelectorAll('[data-auditor-clue-actor="true"]').length===c.actorIds.length&&document.querySelector('[aria-label="异常流水线索"]').textContent===c.text;})()`);
    await layouts('social-room-unselected');
  });

  await run('顶栏信息工具不改变清算状态',async()=>{
    await load('room-hall');const before=await ev(fingerprint);
    for(const [button,kind]of [['10秒速览','quicklook'],['行为履历','ledger'],['行动记录','records']]){
      await click(button);await wait('!!document.querySelector(".battle-drawer")');await check(`${button}真实打开并可读取`,`!!document.querySelector('.battle-drawer-${kind}')`);await layouts(`social-tool-${kind}`);await closeDrawer();
    }
    await click('黑箱档案');await wait('!!document.querySelector("[data-title-modal=archives]")');await layouts('social-tool-archives');await press('[data-modal-close]');
    await check('打开四项信息工具不耗AP、匹斯或推进随机序列',`${fingerprint}===${JSON.stringify(before)}`);
    await check('近期回执不超过3条且公开情绪与记忆状态可见',`document.querySelectorAll('.social-recent-records li').length<=3&&document.querySelectorAll('.social-recent-records li').length>0&&!!document.querySelector('.social-target-card .section-label')`);
  });

  await run('战术谈判与公开记忆',async()=>{
    const id=rooms.map(room=>`room-${room.id}`).find(id=>fixtures[id].expected.occupants.length>=2);await load(id);
    const ap=await ev(`(${savedSeason}).actionPoints`);await press('.social-proposal-trigger');await wait('!!document.querySelector(".social-negotiation-overlay")');
    await check('战术谈判主动打开保留原条款与提交按钮',`!!document.querySelector('.m2-proposals button')&&!!document.querySelector('select[aria-label="战术覆盖轮数"]')&&[...document.querySelectorAll('.social-negotiation-overlay button')].some(b=>b.textContent.includes('提出战术条件'))&&(${savedSeason}).actionPoints===${ap}`);
    await layouts('social-negotiation-terms');await select('select[aria-label="战术覆盖轮数"]',2);await click('提出战术条件 · 1 AP');
    await wait(`(${savedSeason}).m2.negotiations.length>0`);await check('真实提交提案记录条款且仅扣1 AP',`(${savedSeason}).actionPoints===${ap-1}&&(${savedSeason}).m2.negotiations.at(-1).proposal.roundsCovered===3`);
    await inspect('social-negotiation-feedback',1280,720);await closeDrawer();
    await press('.social-target-card .text-button');await wait('!!document.querySelector(".social-memory-overlay")');
    await check('公开记忆显示已发生的人情摘要并隐藏私有心理数值',`(()=>{const t=document.querySelector('.social-memory-overlay').textContent;return t.includes('你伸过手')&&t.includes('互动记忆摘要')&&!/secretWillBetray|privateIntents|memoryTags|panic|greed|pressureBy|背叛概率|恐慌值|贪婪值/.test(t);})()`);await layouts('social-public-memory');await closeDrawer();
  });

  await run('反条件读档与真实回应',async()=>{
    await load('pending');await wait('!!document.querySelector(".social-negotiation-overlay .m2-counter-actions")');
    await check('官方存档反条件恢复后自动打开回应入口',`(${savedSeason}).m2.pendingNegotiationId===${JSON.stringify(fixtures.pending.expected.pendingId)}&&document.querySelectorAll('.m2-counter-actions button').length===3`);await layouts('social-pending-counter');
    await restore('待回应反条件');await wait('!!document.querySelector(".m2-counter-actions")');
    const ap=await ev(`(${savedSeason}).actionPoints`);await click('接受反条件，成交');await wait(`!(${savedSeason}).m2.pendingNegotiationId`);
    await check('接受反条件真实立契且不额外消耗AP',`(${savedSeason}).actionPoints===${ap}&&(${savedSeason}).m2.negotiations.at(-1).state==='signed'&&!!(${savedSeason}).m2.playerSquad`);await closeDrawer();await restore('已签约反条件');
    await load('pending');await wait('!!document.querySelector(".m2-counter-actions")');const raisedAp=await ev(`(${savedSeason}).actionPoints`);await click('加码／还价');
    await check('真实还价只使用一次机会且不额外消耗AP',`(${savedSeason}).actionPoints===${raisedAp}&&(${savedSeason}).m2.negotiations.at(-1).attempts===1`);
    await load('pending',320,740);await wait('!!document.querySelector(".m2-counter-actions")');await click('掀桌离场，终止谈判');await check('320px反条件离场按钮可实际点击并终止',`!(${savedSeason}).m2.pendingNegotiationId&&(${savedSeason}).m2.negotiations.at(-1).state==='walked'`);
  });

  for(const [route,label,status]of [['blackmail','亮出黑料 · 私下勒索','USED'],['protect','封存黑料 · 雪中送炭','SEALED'],['frame','私递黑料 · 借刀杀人','USED']])await run(`情报筹码${route}`,async()=>{
    await load('social');await press('.social-intel-shortcuts>.button');await wait('!!document.querySelector(".social-intel-overlay details[open]")');
    if(route==='blackmail'){
      await layouts('social-intel-three-routes');await closeDrawer();await press('.social-intel-shortcut');await wait('!!document.querySelector(".social-intel-overlay details[open]")');
      await check('侧栏实体情报卡实际点击选择对应秘密',`document.querySelector('select[aria-label="情报筹码"]').value===${JSON.stringify(fixtures.social.expected.chips[0].id)}`);
    }
    if(route==='protect')await press('.intel-routes section:nth-child(2) input');
    if(route==='frame')await select('select[aria-label="情报收件人"]',1);
    const before=await ev(`({ap:(${savedSeason}).actionPoints,coins:(${savedSeason}).players.find(p=>p.isHuman).pieces.length,chip:document.querySelector('select[aria-label="情报筹码"]').value})`);
    await click(label);await wait(`(${savedSeason}).intrigue.intel.records.some(r=>r.mode===${JSON.stringify(route)})`);
    await check(`${label}消耗同一实体筹码并写入正式记录`, `(()=>{const s=${savedSeason},chip=s.intrigue.intel.chips.find(c=>c.id===${JSON.stringify(before.chip)});return chip.consumed&&chip.status===${JSON.stringify(status)}&&chip.usedMode===${JSON.stringify(route)}&&s.intrigue.intel.records.length===1&&s.actionPoints===${before.ap}&&s.players.find(p=>p.isHuman).pieces.length===${before.coins-(route==='protect'?1:0)};})()`);
    await inspect(`social-intel-${route}-receipt`,1280,720);await closeDrawer();await restore(`${label}记录`);
    await press('.social-intel-shortcuts>.button');await wait('!!document.querySelector(".social-intel-overlay details[open]")');
    const chipIndex=fixtures.social.expected.chips.findIndex(chip=>chip.id===before.chip);await select('select[aria-label="情报筹码"]',chipIndex);
    await check(`${label}刷新后该筹码三路线均禁用`, `[...document.querySelectorAll('.intel-routes button')].length===3&&[...document.querySelectorAll('.intel-routes button')].every(b=>b.disabled)&&document.querySelector('.intel-receipts').textContent.includes(${JSON.stringify(route==='protect'?'保密封存':route==='frame'?'秘密转递':'勒索指令')})`);
    await closeDrawer();
  });

  for(const id of ['night-ordinary','night-isolated','nomination','choice'])await run(`${id}焦点布局与恢复`,async()=>{
    await load(id);await check(`${id}只挂载阶段焦点框与可见阶段行动`, `!!document.querySelector('.phase-focus-frame[data-phase="${fixtures[id].expected.phase}"] [data-core-actions]')&&!document.querySelector('.season-layout')`);
    if(id.startsWith('night-'))await check(`${id}夜间隔离状态与REC入口`, `document.querySelector('.phase-focus-frame').classList.contains('isolation-mode')===${id==='night-isolated'}&&!!document.querySelector('.night-signal')`);
    if(id==='choice')await check('人类拥有3款淘汰赛钦点按钮',`(${savedSeason}).deathChooserId==='human'&&document.querySelectorAll('.v2-practice-games button').length===3`);
    await layouts(id);await restore(id);
    if(id.startsWith('night-')){
      await press('.phase-focus-footer nav button:first-child');await wait('!!document.querySelector(".phase-focus-drawer")');await layouts(`${id}-public-record`);await closeDrawer();
      await viewport(320,740);await press('.phase-focus-action .stage-button');await wait(`(${savedSeason}).day===${fixtures[id].expected.day+1}&&(${savedSeason}).phase==='PRE_MATCH_SOCIAL'`);
      await check(`${id}实际休整按隔离规则恢复次日AP`, `(${savedSeason}).actionPoints===${id==='night-isolated'?3:4}&&!!document.querySelector('.social-focus-frame')`);await restore(`${id}次日`);
    }else if(id==='nomination'){
      await viewport(320,740);await select('select[aria-label="淘汰赛对手"]',1);const target=await ev('document.querySelector("select[aria-label=淘汰赛对手]").value');await click('锁定对手，进入项目钦点');await wait(`(${savedSeason}).phase==='DEATH_MATCH_SELECT'`);await check('320px实际指定所选对手进入钦点',`(${savedSeason}).eliminationPair.includes(${JSON.stringify(target)})&&(${savedSeason}).deathChooserId===${JSON.stringify(target)}`);await restore('指定对手');
    }else{
      await viewport(320,740);const game=await ev(`(${savedSeason}).deathCandidates[0]`);await press('[data-death-game-card]:first-child');await press('[data-death-confirm]');await wait(`(${savedSeason}).phase==='DEATH_MATCH'`);await check('320px三选一真实进入所选淘汰赛',`(${savedSeason}).deathGameId===${JSON.stringify(game)}&&!!document.querySelector('.battle-frame')`);await restore('人类钦点项目');
    }
  });

  await run('新局档案袋',async()=>{
    await openTitle();await press('[data-title-action="new"]');await wait('!!document.querySelector(".v32-dossier-desk")');
    for(const background of ['forensic_auditor','debt_broker','insolvency_risk']){
      await press(`[data-background-id="${background}"]`);await check(`档案袋选择${background}同步内容`, `document.querySelector('.v32-dossier-desk').dataset.dossierSelected===${JSON.stringify(background)}&&document.querySelector('[data-background-id="${background}"]').getAttribute('aria-pressed')==='true'`);await layouts(`dossier-${background}`);
    }
    await select('select[aria-label="赛制"]',1);await select('select[aria-label="难度"]',2);await check('真实切换三日赌神配置显示铁人说明',`document.querySelector('select[aria-label="赛制"]').value==='compact_3d'&&document.querySelector('select[aria-label="难度"]').value==='god'&&!!document.querySelector('.v33-ironman-note')`);await layouts('dossier-god-compact');
    await viewport(320,740);await click('← 返回');await wait('!!document.querySelector(".v33-title-screen")');
    await check('320px档案袋返回按钮可点击',`!!document.querySelector('[data-title-action="new"]')&&!document.querySelector('.v32-dossier-desk')`);
  });

  report.productionEntries=await ev(`[...document.scripts].map(s=>s.src).filter(s=>s.includes('/assets/index-')&&s.endsWith('.js'))`);
}catch(error){report.failures.push({name:'suite',error:String(error.stack??error)});console.error(error);}
finally{
  report.consoleErrors=browser?.errors??[];
  report.ok=!report.failures.length&&report.checks.every(check=>check.value)&&report.layouts.every(layout=>!layout.issues.length)&&!report.consoleErrors.length;
  writeFileSync(new URL('phase-focus.json',root),JSON.stringify(report,null,2));
  writeFileSync(new URL('phase-focus.md',root),['# v3.3.0 阶段焦点独立无头回归','',`版本：3.3.0；既有基线：1398；隔离 Chrome profile；自然五房间种子：${seed}。`,'',
    '## 交互与刷新恢复','',...report.checks.map(check=>`- ${check.name}：${check.value?'通过':'失败'}`),'','## 严格几何与文字检查','',
    '桌面严格要求 document.scrollHeight ≤ innerHeight；全部视口严格要求无横向溢出。另检查 HTML/SVG 文字、控件边界和遮挡，抽屉/侧栏合法内部滚动分别扫描首尾。','',
    ...report.layouts.map(layout=>`- ${layout.name} ${layout.width}×${layout.height}；文档 ${layout.documentWidth}×${layout.documentHeight}：${layout.issues.length?layout.issues.join('；'):'通过'}`),'',
    `控制台错误：${report.consoleErrors.length}；失败场景：${report.failures.length}；结果：${report.ok?'通过':'失败'}。`,...report.failures.map(failure=>`${failure.name}: ${failure.error}`)].join('\n'));
  browser?.close();console.log(JSON.stringify({ok:report.ok,checks:report.checks.length,layouts:report.layouts.length,failures:report.failures.length,consoleErrors:report.consoleErrors.length}));if(!report.ok)process.exitCode=1;
}
