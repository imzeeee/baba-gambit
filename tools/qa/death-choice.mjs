import {existsSync,mkdirSync,readFileSync,readdirSync,statSync,writeFileSync} from 'node:fs';
import {headlessClient,pause} from './headless-client.mjs';

const root=new URL('../../artifacts/death-choice-qa/',import.meta.url),base=process.env.QA_BASE_URL??'http://127.0.0.1:5173/';
mkdirSync(root,{recursive:true});
const j=JSON.stringify,sizes=[[1280,720],[1280,800],[1440,900],[320,844],[390,844]],saveKey='black-box-protocol-saves-v2';
const savedSeason=`JSON.parse(localStorage.getItem(${j(saveKey)})).slots.autosave.snapshot.season`;
const savedRuntime=`JSON.parse(localStorage.getItem(${j(saveKey)})).slots.autosave.snapshot.runtimeSnapshots[(${savedSeason}).sessionId+'-duel-'+(${savedSeason}).duelId]`;
const onlyView=process.argv.find(arg=>arg.startsWith('--viewport='))?.slice(11);
const selectedSizes=sizes.filter(([w,h])=>!onlyView||onlyView===`${w}x${h}`);

function writeSummary(report){
  const read=name=>existsSync(new URL(name,root))?readFileSync(new URL(name,root),'utf8'):'';
  const tests=read('tests.log'),build=read('build.log'),tap=name=>Number([...tests.matchAll(new RegExp(`^# ${name} (\\d+)[ \\t]*\\r?$`,'gm'))].at(-1)?.[1]??NaN);
  const counts={total:tap('tests'),passed:tap('pass'),failed:tap('fail'),cancelled:tap('cancelled'),skipped:tap('skipped'),todo:tap('todo')};
  const testsComplete=Object.values(counts).every(Number.isSafeInteger),testsOk=testsComplete&&counts.total>=4081&&counts.passed===counts.total&&counts.failed===0&&counts.cancelled===0&&counts.skipped===0&&counts.todo===0;
  const assets=new URL('../../dist/assets/',import.meta.url),chunks=existsSync(assets)?readdirSync(assets).filter(name=>name.endsWith('.js')||name.endsWith('.css')).map(file=>({file,bytes:statSync(new URL(file,assets)).size})).sort((a,b)=>b.bytes-a.bytes):[];
  const maxJs=chunks.find(chunk=>chunk.file.endsWith('.js')),buildComplete=build.includes('built in'),typechecked=buildComplete&&/tsc --noEmit && tsc -p tsconfig\.node\.json --noEmit/.test(build);
  const buildOk=buildComplete&&typechecked&&chunks.length>0&&chunks.every(chunk=>chunk.bytes<500000)&&!/circular chunk|chunk.*larger than|error TS\d/i.test(build);
  const summary={version:'4.2.1',browser:{ok:report.ok,checks:report.checks.length,layouts:report.layouts.length,manualStarts:report.manualStarts.length,npcDuels:report.npcDuels.length,failures:report.failures,consoleErrors:report.consoleErrors},tests:{...counts,complete:testsComplete,ok:testsOk},build:{complete:buildComplete,typechecked,maxJs,ok:buildOk},ok:report.ok&&testsOk&&buildOk};
  writeFileSync(new URL('summary.json',root),j(summary,null,2));
  const status=okay=>okay?'通过':'待完成或未通过';
  writeFileSync(new URL('summary.md',root),[
    '# 淘汰赛候选卡手动选择修复验收',
    '',
    `- 版本保持4.2.1；总判定：${status(summary.ok)}。`,
    `- 隔离无头：${status(report.ok)}；${report.checks.length}项断言、${report.layouts.length}份布局记录、${report.manualStarts.length}次手动进入候选游戏、${report.npcDuels.length}条NPC自动选局并结算路径；失败${report.failures.length}、控制台错误${report.consoleErrors.length}。`,
    `- 单元测试：${testsComplete?`${counts.passed}/${counts.total}通过；失败${counts.failed}、取消${counts.cancelled}、跳过${counts.skipped}、TODO${counts.todo}`:'尚无完整TAP汇总；不得据此声称全量通过'}。`,
    `- TypeScript：${status(typechecked)}；生产构建：${status(buildOk)}；最大JS ${maxJs?`${maxJs.bytes}字节（${(maxJs.bytes/1000).toFixed(2)}kB）`:'暂无'}。`,
    '',
    '## 原因与修复边界',
    '',
    '旧界面仅在deathChooserId等于主角ID时渲染可点击按钮；主角垫底点名NPC后，三卡被渲染成展示块，状态层也忽略手动参数。现在主角在淘汰名单内即可手选；被提名方字段与旧档结构保持，候选仍来自当前30款目录的真实种子抽选。推荐只高亮，不抢先开战；NPC互殴自动挑局，保留原旁观演算。',
    '',
    '## 实际浏览器路径',
    '',
    '官方赛季/主赛结算API准备合法提名检查点，真实菜单继续→主角垫底点名NPC，或NPC垫底点名主角→三张卡逐一选择→推荐只高亮且不改随机游标→刷新保持候选/推荐→确认后真实进入对应懒加载牌桌。每个场景均核验三个手动槽逐字节保全。另从旧格式SELECT检查点续玩。',
    'NPC安全席路径：正式提名检查点→NPC指定对手→自动跨过SELECT进入DEATH_MATCH→原旁观演算按钮结算至NIGHT_SHIFT；玩家无需点击选局卡。',
    `视口：${[...new Set(report.layouts.map(layout=>`${layout.width}×${layout.height}`))].join('、')}。桌面documentElement.scrollHeight<=innerHeight，三卡与确认键首屏可见；手机自然竖排无横向溢出。检查受检HTML/SVG文字裁切与控件遮挡；不把合法子栏滚动误计为整页溢出。`,
    '范围仅为淘汰赛选局、进入所选牌桌及NPC原有结算链，不声称重新完整通关全部60款。所有浏览器档案均位于隔离profile，未访问玩家实际存储。',
    '',
    '## 复现',
    '',
    'node --import tsx tools/qa/death-choice-fixtures.ts；启动Vite preview到127.0.0.1:5173；node tools/qa/death-choice.mjs。全量tests.log与build.log完成后执行node tools/qa/death-choice.mjs --report-only补齐静态汇总。',
    '',
    'artifacts/death-choice-qa/保留Git忽略。原始证据：fixtures.json、browser-report.json、summary.json、screenshots/。',
    '',
  ].join('\n'));
  console.log(j(summary));return summary;
}

if(process.argv.includes('--report-only')){
  const summary=writeSummary(JSON.parse(readFileSync(new URL('browser-report.json',root),'utf8')));
  if(!summary.ok)process.exitCode=1;
}else{
  const {fixtures,poolCount}=JSON.parse(readFileSync(new URL('fixtures.json',root),'utf8'));
  const report={version:'4.2.1',headless:true,isolatedStorage:true,poolCount,checks:[],layouts:[],manualStarts:[],npcDuels:[],failures:[],consoleErrors:[]};

  function inspectSelectionLayout(){
    const doc=document.documentElement,desktop=innerWidth>=1000,scope=document.querySelector('.phase-focus-frame'),issues=[];
    if(doc.scrollWidth>innerWidth)issues.push(`horizontal overflow ${doc.scrollWidth}/${innerWidth}`);
    if(desktop&&doc.scrollHeight>innerHeight)issues.push(`desktop page scroll ${doc.scrollHeight}/${innerHeight}`);
    if(!scope)return {width:innerWidth,height:innerHeight,issues:[...issues,'phase frame missing']};
    const isVisible=node=>{if(!node.getClientRects().length||getComputedStyle(node).visibility==='hidden'||node.closest('[hidden]'))return false;for(let p=node.parentElement;p;p=p.parentElement)if(p.tagName==='DETAILS'&&!p.open&&!p.querySelector(':scope>summary')?.contains(node))return false;return true;};
    const scrolls=(node,axis)=>/auto|scroll/.test(getComputedStyle(node)[axis==='x'?'overflowX':'overflowY'])&&node[axis==='x'?'scrollWidth':'scrollHeight']>node[axis==='x'?'clientWidth':'clientHeight']+1;
    const label=node=>(node.getAttribute('aria-label')??node.textContent??'').trim().replace(/\s+/g,' ').slice(0,60);
    let htmlTextCount=0,svgTextCount=0,controlCount=0;
    for(const node of [scope,...scope.querySelectorAll('*')]){
      if(!isVisible(node))continue;
      const rect=node.getBoundingClientRect(),style=getComputedStyle(node),html=node.namespaceURI==='http://www.w3.org/1999/xhtml';
      const ownText=html&&[...node.childNodes].some(text=>text.nodeType===3&&text.textContent.trim());
      if(ownText){
        htmlTextCount++;
        if(/hidden|clip/.test(style.overflowX)&&node.scrollWidth>node.clientWidth+1||/hidden|clip/.test(style.overflowY)&&node.scrollHeight>node.clientHeight+1)issues.push('clipped text '+label(node));
        let scrollX=false,scrollY=false;
        for(let p=node.parentElement;p;p=p.parentElement){const b=p.getBoundingClientRect(),s=getComputedStyle(p);if(!scrollX&&/hidden|clip/.test(s.overflowX)&&(rect.left<b.left-2||rect.right>b.right+2))issues.push('text outside x clip '+label(node));if(!scrollY&&/hidden|clip/.test(s.overflowY)&&(rect.top<b.top-2||rect.bottom>b.bottom+2))issues.push('text outside y clip '+label(node));scrollX ||= scrolls(p,'x');scrollY ||= scrolls(p,'y');}
      }
      if(node.tagName.toLowerCase()==='text'&&node.ownerSVGElement){svgTextCount++;const b=node.ownerSVGElement.getBoundingClientRect();if(rect.left<b.left-1||rect.right>b.right+1||rect.top<b.top-1||rect.bottom>b.bottom+1)issues.push('SVG text outside viewport '+label(node));}
      if(html&&node.matches('button,input,select,summary')&&!node.disabled&&rect.width&&rect.height&&rect.top>=0&&rect.bottom<=innerHeight&&rect.left>=0&&rect.right<=innerWidth){let clipped=false;for(let p=node.parentElement;p;p=p.parentElement){const b=p.getBoundingClientRect();if(scrolls(p,'y')&&(rect.top<b.top||rect.bottom>b.bottom))clipped=true;}if(!clipped){controlCount++;const hit=document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2);if(!hit||!node.contains(hit)&&!hit.contains(node))issues.push('blocked control '+label(node));}}
    }
    const cards=[...scope.querySelectorAll('[data-death-game-card]')],confirm=scope.querySelector('[data-death-confirm]');
    if(desktop&&cards.length){for(const node of [...cards,confirm].filter(Boolean)){const r=node.getBoundingClientRect();if(r.top<0||r.bottom>innerHeight||r.left<0||r.right>innerWidth)issues.push('core choice outside first screen '+label(node));let parent=node.parentElement;while(parent&&parent!==scope){if(scrolls(parent,'y')){const b=parent.getBoundingClientRect();if(r.top<b.top||r.bottom>b.bottom)issues.push('core choice needs internal scroll '+label(node));}parent=parent.parentElement;}}}
    return {width:innerWidth,height:innerHeight,documentWidth:doc.scrollWidth,documentHeight:doc.scrollHeight,htmlTextCount,svgTextCount,controlCount,issues:[...new Set(issues)]};
  }

  let browser;
  try{
    browser=await headlessClient(root,Number(process.env.QA_PORT??10431));
    const{send,ev,wait,press,viewport,screenshot}=browser;
    const check=async(name,expression)=>{const ok=Boolean(await ev(expression));report.checks.push({name,ok});if(!ok)throw Error(name);};
    const fingerprint=()=>ev(`JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem(${j(saveKey)})).slots).filter(([id])=>id!=='autosave')))`);
    const load=async(fixture,fromSelect=false)=>{await send('Page.navigate',{url:base});await wait('!!document.querySelector(".v33-title-screen")');await ev(`(()=>{localStorage.clear();for(const[key,value]of Object.entries(${j(fromSelect?fixture.selectData:fixture.data)}))localStorage.setItem(key,value);})()`);await send('Page.reload');await wait('!!document.querySelector(".v33-title-screen")');const manuals=await fingerprint();await press('[data-title-action="continue"]');await wait('!!document.querySelector(".phase-focus-frame")');return manuals;};
    const audit=async name=>{await pause(100);const layout=await ev(`(${inspectSelectionLayout.toString()})()`);report.layouts.push({name,...layout});if(layout.issues.length){await screenshot(name+'-layout');throw Error(layout.issues.join('; '));}};
    const fail=async(name,error)=>{report.failures.push({name,error:String(error.stack??error),dom:await ev('document.body.innerText.slice(-2200)').catch(()=>null)});await screenshot(name+'-failure').catch(()=>{});console.error('FAIL',name,error.message);};
    const beginSelection=async(fixture,label)=>{await press('.phase-focus-action .stage-button');await wait(`(${savedSeason}).phase==='DEATH_MATCH_SELECT'&&!!document.querySelector('[data-death-selection]')`);await check(label+'真实提名与三十抽三',`JSON.stringify((${savedSeason}).eliminationPair)===${j(j(fixture.expected.pair))}&&JSON.stringify((${savedSeason}).deathCandidates)===${j(j(fixture.expected.candidates))}&&(${savedSeason}).deathChooserId===${j(fixture.expected.chooserId)}&&(${savedSeason}).rngStep===${j(fixture.expected.rngStepAfterNomination)}`);};
    const selectionCheck=async(fixture,label)=>{await check(label+'三张按钮且卡面资料完整',`(()=>{const cards=[...document.querySelectorAll('[data-death-game-card]')];return cards.length===3&&cards.every(card=>card.tagName==='BUTTON'&&!card.disabled&&card.textContent.trim().length>12)&&JSON.stringify(cards.map(card=>card.dataset.deathGameCard))===${j(j(fixture.expected.candidates))}&&document.querySelector('[data-death-selection]').dataset.manualChoice==='true';})()`);await check(label+'确认前不自动开战',`(${savedSeason}).phase==='DEATH_MATCH_SELECT'&&document.querySelector('[data-death-confirm]').disabled`);await audit(label+'-unselected');};

    for(const[width,height]of selectedSizes){
      await viewport(width,height);
      for(const kind of ['human-bottom','npc-nominates-human']){
        const fixture=fixtures[kind];
        for(const[index,id]of fixture.expected.candidates.entries()){
          const label=`${kind}-${index}-${width}x${height}`;
          try{
            const manuals=await load(fixture);await beginSelection(fixture,label);await selectionCheck(fixture,label);
            const seedBefore=await ev(`JSON.stringify([(${savedSeason}).rngSeed,(${savedSeason}).rngStep,(${savedSeason}).deathCandidates])`);
            await press('[data-death-recommend]');
            await check(label+'推荐只选中合法固定候选',`document.querySelector('[data-death-game-card][aria-pressed="true"]').dataset.deathGameCard===${j(fixture.expected.recommended)}&&(${savedSeason}).phase==='DEATH_MATCH_SELECT'`);
            await check(label+'推荐不推进正式随机流',`JSON.stringify([(${savedSeason}).rngSeed,(${savedSeason}).rngStep,(${savedSeason}).deathCandidates])===${j(seedBefore)}`);
            if(index===0){
              await send('Page.reload');await wait('!!document.querySelector(".v33-title-screen")');await press('[data-title-action="continue"]');await wait('!!document.querySelector("[data-death-selection]")');
              await check(label+'刷新不重抽候选并保持NPC名义钦点者',`JSON.stringify([(${savedSeason}).rngSeed,(${savedSeason}).rngStep,(${savedSeason}).deathCandidates])===${j(seedBefore)}&&(${savedSeason}).deathChooserId===${j(fixture.expected.chooserId)}`);
              await press('[data-death-recommend]');await check(label+'刷新后推荐一致',`document.querySelector('[data-death-game-card][aria-pressed="true"]').dataset.deathGameCard===${j(fixture.expected.recommended)}`);
            }
            await press(`[data-death-game-card="${id}"]`);await check(label+'玩家可任选并覆盖推荐',`document.querySelector('[data-death-game-card="${id}"]').getAttribute('aria-pressed')==='true'&&!document.querySelector('[data-death-confirm]').disabled&&(${savedSeason}).phase==='DEATH_MATCH_SELECT'`);await audit(label+'-selected');
            if(index===0)await screenshot(label+'-selected');
            await press('[data-death-confirm]');await wait(`(${savedSeason}).phase==='DEATH_MATCH'&&(${savedSeason}).deathGameId===${j(id)}&&!!document.querySelector('.battle-frame')&&(${savedRuntime})?.pluginId===${j(id)}`);
            await check(label+'真正进入指定游戏并保留双方',`(${savedSeason}).deathGameId===${j(id)}&&JSON.stringify((${savedSeason}).eliminationPair)===${j(j(fixture.expected.pair))}&&!document.querySelector('[data-death-selection]')`);
            await check(label+'三个手动槽未被覆盖',`${j(await fingerprint())}===${j(manuals)}`);
            report.manualStarts.push({label,kind,width,height,gameId:id,candidates:fixture.expected.candidates,chooserId:fixture.expected.chooserId});console.log('PASS',label,id);
          }catch(error){await fail(label,error);}
        }
      }
      // A saved pre-fix NPC-chooser checkpoint must also expose manual controls on resume.
      const oldLabel=`saved-npc-chooser-${width}x${height}`;
      try{const f=fixtures['human-bottom'],manuals=await load(f,true);await wait('!!document.querySelector("[data-death-selection]")');await selectionCheck(f,oldLabel);await check(oldLabel+'旧档仍按保存候选且不改手动槽',`JSON.stringify((${savedSeason}).deathCandidates)===${j(j(f.expected.candidates))}&&(${savedSeason}).deathChooserId===${j(f.expected.chooserId)}&&${j(await fingerprint())}===${j(manuals)}`);console.log('PASS',oldLabel);}catch(error){await fail(oldLabel,error);}
      const npcLabel=`npc-safe-${width}x${height}`;
      try{
        const f=fixtures['npc-safe'],manuals=await load(f);
        await press('.phase-focus-action .stage-button');await wait(`(${savedSeason}).phase==='DEATH_MATCH'&&!!document.querySelector('.npc-duel')`);
        await check(npcLabel+'NPC互殴自动选局没有无效卡片',`!(${savedSeason}).eliminationPair.includes('human')&&${j(f.expected.candidates)}.includes((${savedSeason}).deathGameId)&&!document.querySelector('[data-death-selection],[data-death-game-card],[data-death-confirm]')`);await audit(npcLabel+'-duel');
        await press('.npc-duel .button.primary');await wait(`(${savedSeason}).phase==='NIGHT_SHIFT'`);await check(npcLabel+'原旁观演算正常进入夜间',`(${savedSeason}).settledDuelIds.includes((${savedSeason}).duelId)&&(${savedSeason}).players.find(player=>player.isHuman).isAlive&&${j(await fingerprint())}===${j(manuals)}`);await audit(npcLabel+'-night');
        report.npcDuels.push({label:npcLabel,width,height,pair:f.expected.pair});console.log('PASS',npcLabel);
      }catch(error){await fail(npcLabel,error);}
    }
  }catch(error){report.failures.push({name:'suite',error:String(error.stack??error)});}
  finally{
    if(browser){report.consoleErrors=[...browser.errors];browser.close();}
    report.ok=selectedSizes.length>0&&report.poolCount===30&&report.manualStarts.length===selectedSizes.length*6&&report.npcDuels.length===selectedSizes.length&&!report.failures.length&&!report.consoleErrors.length&&report.checks.length>0&&report.layouts.length>0&&report.checks.every(check=>check.ok)&&report.layouts.every(layout=>!layout.issues.length);
    const name=onlyView?`browser-report-${onlyView}.json`:'browser-report.json';writeFileSync(new URL(name,root),j(report,null,2));
    if(!onlyView)writeSummary(report);
    console.log(j({ok:report.ok,checks:report.checks.length,layouts:report.layouts.length,manualStarts:report.manualStarts.length,npcDuels:report.npcDuels.length,failures:report.failures.length,consoleErrors:report.consoleErrors.length}));if(!report.ok)process.exitCode=1;
  }
}
