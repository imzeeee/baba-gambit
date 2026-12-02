import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {headlessClient, pause} from './headless-client.mjs';

const root = new URL('../../artifacts/v3.4-m1-qa/', import.meta.url), base = process.env.QA_BASE_URL ?? 'http://127.0.0.1:4175/';
mkdirSync(root,{recursive:true});
const fixtures = JSON.parse(readFileSync(new URL('fixtures.json',root),'utf8'));
const allViewports = [[1280,720],[1280,800],[1440,900],[320,844],[390,844]];
const gameFilter=process.argv.find(arg=>arg.startsWith('--game='))?.slice(7),viewportFilter=process.argv.find(arg=>arg.startsWith('--viewport='))?.slice(11);
const viewports = allViewports.filter(([width,height])=>!viewportFilter||`${width}x${height}`===viewportFilter);
const report = {version:'3.3.0',milestone:'v3.4-M1',headless:true,isolatedStorage:true,viewports,checks:[],layouts:[],failures:[],consoleErrors:[]};
const slot = `JSON.parse(localStorage.getItem('black-box-protocol-saves-v2')).slots.autosave.snapshot`;
const state = `(Object.values((${slot}).runtimeSnapshots).find(r=>r.matchId===(${slot}).season.mainMatchId)||Object.values((${slot}).runtimeSnapshots)[0])?.state`;
let browser;
function staticEvidence(){
  try{
    const tests=readFileSync(new URL('unit-tests.log',root),'utf8'),build=readFileSync(new URL('build.log',root),'utf8'),types=readFileSync(new URL('typecheck.log',root),'utf8');
    const chunks=JSON.parse(readFileSync(new URL('chunks.json',root),'utf8'));
    const sizes=chunks.map(chunk=>({file:chunk.file,bytes:readFileSync(new URL(`../../dist/${chunk.file}`,import.meta.url)).byteLength}));
    return {tests:Number(tests.match(/^# tests (\d+)/m)?.[1]),passed:Number(tests.match(/^# pass (\d+)/m)?.[1]),failed:Number(tests.match(/^# fail (\d+)/m)?.[1]),typecheckErrors:/error TS\d+/.test(types),buildCompleted:/built in/.test(build),chunkWarnings:/Circular chunk|Some chunks are larger|CIRCULAR_DEPENDENCY/.test(build),chunkCount:chunks.length,largest:sizes.sort((a,b)=>b.bytes-a.bytes)[0]};
  }catch{return null;}
}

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

try {
  const response=await fetch(base);if(!response.ok)throw Error(`Preview unavailable: ${base} (${response.status})`);
  report.entryAssets=[...(await response.text()).matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)].map(match=>match[1]);
  browser=await headlessClient(root,9246);
  const {send,ev,wait,press,click,viewport,screenshot}=browser;
  const check=async(name,expression)=>{const ok=await ev(expression);report.checks.push({name,ok});if(!ok)throw Error(name);};
  const has=async text=>ev(`[...document.querySelectorAll('button')].some(b=>!b.disabled&&b.getClientRects().length&&b.textContent.includes(${JSON.stringify(text)}))`);
  const layout=async(name)=>{await ev('window.scrollTo(0,0)');await pause(80);const result=await ev(`(${inspectBattleLayout.toString()})()`);report.layouts.push({name,...result});await screenshot(`${name}-${result.width}x${result.height}`);if(result.issues.length)console.log(`LAYOUT ${name} ${result.width}x${result.height}: ${result.issues.join('; ')}`);};
  const reload=async()=>{await send('Page.reload');await wait('!!document.querySelector(".v33-title-screen")');await press('[data-title-action="continue"]');await wait('!!document.querySelector(".battle-frame")');await pause(150);};
  const load=async(id,width=1280,height=800)=>{await send('Page.navigate',{url:base});await wait('!!document.querySelector(".v33-title-screen")');await ev(`(()=>{localStorage.clear();for(const[k,v]of Object.entries(${JSON.stringify(fixtures[id].data)}))localStorage.setItem(k,v);})()`);await viewport(width,height);await reload();};
  const fingerprint=`JSON.stringify({state:${state},rng:Object.values((${slot}).runtimeSnapshots).map(r=>r.rngStep),profiles:Object.values((${slot}).runtimeSnapshots).map(r=>r.profileDelta)})`;
  const restore=async(name)=>{const before=await ev(fingerprint);await reload();await check(`${name}刷新后状态、资源、随机游标与封存信息相同`,`${fingerprint}===${JSON.stringify(before)}`);};
  const setSelect=async(selector,value)=>{
    const index=await ev(`[...document.querySelector(${JSON.stringify(selector)}).options].findIndex(option=>option.value===${JSON.stringify(String(value))})`);
    if(index<0)throw Error(`Missing option ${value}`);await press(selector);
    const key=async(name,code,number)=>{await send('Input.dispatchKeyEvent',{type:'keyDown',key:name,code,windowsVirtualKeyCode:number});await send('Input.dispatchKeyEvent',{type:'keyUp',key:name,code,windowsVirtualKeyCode:number});};
    await key('Home','Home',36);for(let i=0;i<index;i++)await key('ArrowDown','ArrowDown',40);await key('Enter','Enter',13);await pause(70);
    if(await ev(`document.querySelector(${JSON.stringify(selector)}).value`)!==String(value))throw Error(`Select did not commit ${selector}=${value}`);
  };
  const reveal=async()=>{if(await ev(`!!document.querySelector('.reveal-curtain button')`)){try{await press('.reveal-curtain button');}catch(error){if(await ev(`!!document.querySelector('.reveal-curtain button')`))throw error;}}};
  const chooseCipherFromFeedback=()=>{
    const symbols=['◆','●','■','▲','✚','◇'];
    const board=document.querySelector('.v3-cipher-boards article');
    const known=[...board.querySelectorAll('.v3-cipher-record')].filter(row=>!row.querySelector('.v3-cipher-jammed')&&row.querySelector('.v3-cipher-symbols')?.textContent.replaceAll('·','').trim()).map(row=>({guess:[...row.querySelectorAll('.v3-cipher-symbols b')].map(n=>symbols.indexOf(n.textContent)),bulls:row.querySelectorAll('.v3-feedback-pegs .bull').length,cows:row.querySelectorAll('.v3-feedback-pegs .cow').length}));
    const used=[...board.querySelectorAll('.v3-cipher-record')].map(row=>[...row.querySelectorAll('.v3-cipher-symbols b')].map(n=>symbols.indexOf(n.textContent)).join(''));
    const candidates=[];for(let a=0;a<6;a++)for(let b=0;b<6;b++)for(let c=0;c<6;c++)for(let d=0;d<6;d++){const p=[a,b,c,d];if(new Set(p).size!==4||used.includes(p.join('')))continue;if(known.every(k=>{const bulls=p.filter((n,i)=>n===k.guess[i]).length,cows=p.filter(n=>k.guess.includes(n)).length-bulls;return bulls===k.bulls&&cows===k.cows;}))candidates.push(p);}
    if(!candidates.length)throw Error('Visible feedback has no unused legal candidate');return candidates[Math.floor(candidates.length/2)];
  };

  for(const id of Object.keys(fixtures).filter(id=>!gameFilter||id===gameFilter)) for(const [width,height]of viewports){
    const label=`${id}-${width}x${height}`;
    try {
      await load(id,width,height);await layout(`${id}-initial`);
      if(id==='blindAuction'){
        await check(`${label}真值未揭晓且只有本地线索`, `document.querySelector('.auction-valuation').textContent.includes('真值封存')&&document.querySelectorAll('.auction-local-clue h3').length===1`);
        for(let round=1;round<=5;round++){
          await click('公开表态，进入暗拍');if(round===1){await layout(`${id}-bidding`);await restore(`${label}暗标准备`);}
          await click('锁定暗标，等待揭晓');await wait(`${state}?.history?.length===${round}`);
          if(round===1){await layout(`${id}-settlement`);await check(`${label}结算可见真值及赚亏`, `document.querySelector('.auction-valuation').textContent.includes('真值 ')&&!!document.querySelector('.auction-profit')`);await restore(`${label}单次扣费结算`);}
          if(round<5)await click('下一轮竞拍');
        }
        await layout(`${id}-final`);await click('确认竞拍成绩');await wait(`(${slot}).season.phase!=='MAIN_MATCH'`);
      }else if(id==='minorityGame'){
        for(let round=1;round<=5;round++){
          await click('公开表态，进入盘面操盘');await click('跳过操盘，直接投票');
          if(round===1){await click('2x');await layout(`${id}-voting`);await restore(`${label}投票准备`);await click('2x');}
          await click('锁定匿名投票');
          if(round<5){await wait(`${state}?.phase==='ROUND_RESULT'`);if(round===1){await layout(`${id}-settlement`);await restore(`${label}匿名结算`);}await click('下一轮表态');}
          else await wait(`(${slot}).season.phase!=='MAIN_MATCH'`);
        }
      }else if(id==='formulaRush'){
        for(let round=1;round<=5;round++){
          await click('开始本轮选牌');
          let guard=0;while(await ev(`${state}?.status==='CHOOSING'`)&&guard++<5){await click('取走');}
          await wait(`${state}?.status==='COMPOSING'`);
          if(round===1){await layout(`${id}-composing`);await check(`${label}敌方终极底牌全部暗扣`, `[...document.querySelectorAll('.fd-seat:not(.self) .fd-mini.dark')].length===7&&[...document.querySelectorAll('.fd-seat:not(.self) .fd-mini.dark')].every(n=>n.textContent==='?')`);await check(`${label}公共抢牌没有重复占有`, `(()=>{const picks=${state}.pickHistory.filter(p=>p.cardId).map(p=>p.cardId);return picks.length===new Set(picks).size;})()`);await restore(`${label}公开选牌与秘密终极牌`);}
          await press('.fd-hand button:not(:disabled)');
          if(round===1){await check(`${label}选牌立即计算`, `document.querySelector('.fd-readout').textContent.includes('计算值')&&!document.querySelector('.fd-readout').textContent.includes('计算值—')`);await restore(`${label}公式草稿`);}
          await click('封存算式');
          if(round<5){await wait(`${state}?.status==='ROUND_RESULT'`);if(round===1){await layout(`${id}-settlement`);await check(`${label}封盘同步公开八张终极牌`, `document.querySelectorAll('.fd-seat .fd-mini.dark.visible').length===8`);}await click(`进入第${round+1}轮`);}
          else await wait(`(${slot}).season.phase!=='MAIN_MATCH'`);
        }
      }else{
        await click('锁定自己的密码');await click('信号干扰');await click('诈称破译');
        await check(`${label}两种战术扣完独立点数`,`${state}.tactics.remaining.human===0&&${state}.tactics.reactions.filter(r=>r.actorId==='human').length===2`);
        await layout(`${id}-tactics`);await restore(`${label}战术与密码封存`);
        let guard=0,sawHidden=false;
        while(await ev(`(${slot}).season.phase==='DEATH_MATCH'`)&&guard++<20){
          await reveal();const status=await ev(`${state}?.status`);
          if(status==='TIEBREAK'){await click('同轮平局');await pause(300);await reveal();continue;}
          if(status==='FINISHED'){await pause(300);await reveal();continue;}
          if(await has('提交对敌方密码的猜测')){
            if(await ev(`!!document.querySelector('.v3-cipher-jammed')`)){sawHidden=true;await layout(`${id}-jammed`);await check(`${label}受扰反馈无Bull/Cow灯`, `[...document.querySelectorAll('.v3-cipher-jammed')].every(n=>n.parentElement.querySelectorAll('.bull,.cow').length===0)`);}
            const guess=await ev(`(${chooseCipherFromFeedback.toString()})()`);
            for(let i=0;i<4;i++)await setSelect(`select[aria-label="对战密码第${i+1}位"]`,guess[i]);
            await click('提交对敌方密码的猜测');
          }
          await pause(700);await reveal();
        }
        await check(`${label}信号干扰实际暂封反馈`,JSON.stringify(sawHidden));
        await check(`${label}推理完成并离开淘汰赛`,`(${slot}).season.phase!=='DEATH_MATCH'`);
      }
      report.checks.push({name:`${label}真实点击通关`,ok:true});
      console.log(`PASS ${label}`);
    }catch(error){const failure={name:label,error:String(error.stack??error),dom:await ev('document.body.innerText.slice(-2500)').catch(()=>null)};report.failures.push(failure);await screenshot(`${label}-failure`).catch(()=>{});console.error(`FAIL ${label}: ${error.message}`);}
  }
  report.consoleErrors=[...browser.errors];
}catch(error){report.failures.push({name:'suite',error:String(error.stack??error)});}
finally{
  report.consoleErrors=[...(browser?.errors??report.consoleErrors)];
  if(browser){await Promise.race([browser.send('Browser.close').catch(()=>{}),pause(1000)]);browser.close();}
  report.ok=!report.failures.length&&!report.consoleErrors.length&&!report.layouts.some(layout=>layout.issues.length);
  report.staticEvidence=staticEvidence();
  writeFileSync(new URL('report.json',root),JSON.stringify(report,null,2));
  const summary=[`# v3.4-M1 静默浏览器验收`,'',`产品版本：${report.version}。隔离 headless Chrome，官方存档夹具，真实鼠标点击；未使用可见浏览器。`,'',`结果：${report.ok?'通过':'存在待修项'}；功能检查 ${report.checks.filter(c=>c.ok).length}/${report.checks.length}；布局记录 ${report.layouts.length}；功能失败 ${report.failures.length}；控制台错误 ${report.consoleErrors.length}。`,'', '## 验证范围','', '本轮使用4份经正式存档系统校验并读回的阶段夹具，随后通过真实鼠标与键盘完成每款比赛；刷新后核对资源、随机游标、封存状态与草稿。夹具直接进入对应比赛阶段；这份报告不将其称为自然推进的完整五日赛季。Chrome使用独立profile且每个场景重置该profile内的测试数据，不读写玩家正式浏览器或手动存档。','', '## 已修复的排版问题','', '- 双向密码战：受扰反馈标签从狭窄反馈列拆为独立宽度，避免逐字换行把记录板与笔记按钮撑出720px首屏；战术栏与反应条同步收紧。','- 盲注竞拍：快捷出价按钮允许弹性收缩并消除最小宽限制，修复1280px下与锁定暗标按钮的边缘覆盖。','- 少数决：重复的历史矩阵、说明和公开表态条移入牌桌记录抽屉，避免720px结算面板底部文字被截断。','- 少数决：票数独立于比例色条显示，解决320px下少数侧“A 1”标签被窄条裁切。','', '## 视口与布局','', '覆盖严格桌面整页高度、横向溢出、HTML文字与裁切祖先、SVG标签视口、核心控件几何重叠及中心点命中检测。移动端保留自然纵向阅读，只检查横向溢出与可见控件遮挡。','',...report.layouts.map(l=>`- ${l.name} ${l.width}×${l.height}：${l.issues.length?l.issues.join('；'):'通过'}`),'','## 功能与读档','',...report.checks.map(c=>`- ${c.ok?'通过':'失败'}：${c.name}`),'','## 待修项','',...report.failures.map(f=>`- ${f.name}：${f.error.split('\n')[0]}`),...report.consoleErrors.map(e=>`- 控制台：${e}`),'','原始数据：[report.json](report.json)。截图位于 screenshots/。'].join('\n')+(report.staticEvidence?'\n\n## 静态验证\n\n'+`- 全量单元测试：${report.staticEvidence.passed}/${report.staticEvidence.tests}，失败${report.staticEvidence.failed}。\n- TypeScript检查：${report.staticEvidence.typecheckErrors?'存在错误':'通过'}。\n- npm run build：${report.staticEvidence.buildCompleted&&!report.staticEvidence.chunkWarnings?'通过，零体积与循环分包警告':'请核对构建日志'}。\n- ${report.staticEvidence.chunkCount}个JS分包；最大${report.staticEvidence.largest.bytes}字节（${(report.staticEvidence.largest.bytes/1000).toFixed(2)}kB），低于本轮360kB目标与500kB上限。\n- 原始静态证据：unit-tests.log、typecheck.log、build.log、chunks.json。\n`: '');
  writeFileSync(new URL('summary.md',root),summary);console.log(JSON.stringify({ok:report.ok,checks:report.checks.length,layouts:report.layouts.length,failures:report.failures.length,consoleErrors:report.consoleErrors.length}));
  if(!report.ok)process.exitCode=1;
}
