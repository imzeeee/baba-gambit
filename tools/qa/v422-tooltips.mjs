import{readFileSync,writeFileSync,mkdirSync,readdirSync,statSync,existsSync}from'node:fs';
import{headlessClient,pause}from'./headless-client.mjs';
import{inspectBattleLayout}from'./battle-layout.mjs';
const root=new URL('../../artifacts/v4.2.2-qa/',import.meta.url),base=process.env.QA_BASE_URL??'http://127.0.0.1:5188/';mkdirSync(root,{recursive:true});
const{fixtures,catalog,coverage,globalCoverage}=JSON.parse(readFileSync(new URL('fixtures.json',root),'utf8')),j=JSON.stringify;
const report={version:'4.2.2',headless:true,isolatedStorage:true,checks:[],layouts:[],tooltips:[],failures:[],consoleErrors:[]};
let browser;
function inspectSocialTooltipLayout(){
 const d=document.documentElement,scope=document.querySelector('.social-focus-frame'),issues=[],outside=(r,b,axis)=>axis==='x'?r.left<b.left-1||r.right>b.right+1:r.top<b.top-1||r.bottom>b.bottom+1;
 if(!scope)return{issues:['social frame missing']};
 if(d.scrollWidth>innerWidth)issues.push('horizontal overflow');if(innerWidth>=1000&&d.scrollHeight>innerHeight)issues.push('desktop page scroll');
 let htmlTextCount=0,svgTextCount=0;
 for(const node of scope.querySelectorAll('*')){
  if(!node.getClientRects().length||getComputedStyle(node).visibility==='hidden'||node.closest('[hidden],[aria-hidden="true"]'))continue;
  let closed=false;for(let p=node.parentElement;p&&scope.contains(p);p=p.parentElement)if(p.tagName==='DETAILS'&&!p.open&&!p.querySelector(':scope>summary')?.contains(node)){closed=true;break;}if(closed)continue;
  if(node.namespaceURI==='http://www.w3.org/1999/xhtml')for(const text of node.childNodes){
   if(text.nodeType!==3||!text.textContent.trim())continue;htmlTextCount++;const range=document.createRange();range.selectNodeContents(text);
   for(const r of range.getClientRects()){let readingY=false;for(let p=node;p&&scope.contains(p);p=p.parentElement){const b=p.getBoundingClientRect(),s=getComputedStyle(p);if(/auto|scroll/.test(s.overflowY)&&p.scrollHeight>p.clientHeight+1)readingY=true;if(/hidden|clip/.test(s.overflowX)&&outside(r,b,'x')||!readingY&&/hidden|clip/.test(s.overflowY)&&outside(r,b,'y')){issues.push('clipped HTML: '+text.textContent.trim().slice(0,50));break;}}}
  }else if(node.tagName.toLowerCase()==='text'){svgTextCount++;const b=node.ownerSVGElement?.getBoundingClientRect(),r=node.getBoundingClientRect();if(b&&(outside(r,b,'x')||outside(r,b,'y')))issues.push('clipped SVG: '+node.textContent.trim());}
 }
 return{width:innerWidth,height:innerHeight,document:{scrollHeight:d.scrollHeight,scrollWidth:d.scrollWidth},audited:{htmlTextCount,svgTextCount},issues:[...new Set(issues)]};
}
function summary(){
 const read=n=>existsSync(new URL(n,root))?readFileSync(new URL(n,root),'utf8'):'';const tap=read('tests.log'),build=read('build.log'),count=n=>Number([...tap.matchAll(new RegExp(`^# ${n} (\\d+)\\r?$`,'gm'))].at(-1)?.[1]??NaN);
 const tests={total:count('tests'),passed:count('pass'),failed:count('fail'),skipped:count('skipped'),cancelled:count('cancelled'),todo:count('todo')};
 const assets=new URL('../../dist/assets/',import.meta.url),chunks=readdirSync(assets).filter(n=>/\.(js|css)$/.test(n)).map(file=>({file,bytes:statSync(new URL(file,assets)).size})).sort((a,b)=>b.bytes-a.bytes),maxJs=chunks.find(c=>c.file.endsWith('.js'));
 const staticOk=tests.total>=4100&&tests.passed===tests.total&&tests.failed===0&&tests.skipped===0&&tests.cancelled===0&&tests.todo===0&&build.includes('built in')&&!/error TS\d|circular chunk|larger than/i.test(build)&&chunks.every(c=>c.bytes<500000);
 const result={tests,maxJs,allChunksUnder500k:chunks.every(c=>c.bytes<500000),browser:{ok:report.ok,checks:report.checks.length,layouts:report.layouts.length,tooltips:report.tooltips.length,failures:report.failures,consoleErrors:report.consoleErrors},ok:staticOk&&report.ok};
 writeFileSync(new URL('summary.json',root),j(result,null,2));
 const lines=['# v4.2.2 统一悬浮说明验收','',`总判定：${result.ok?'通过':'待完成或未通过'}。`,`单元测试：${tests.passed}/${tests.total}，失败${tests.failed}、跳过${tests.skipped}、取消${tests.cancelled}。`,`TypeScript与npm run build：${staticOk?'通过':'待完成或未通过'}；最大JS ${maxJs?.bytes??'未知'}字节；所有JS/CSS <500kB。`,`无头：${report.checks.length}项断言、${report.layouts.length}项布局、${report.tooltips.length}次真实提示检查；失败${report.failures.length}、控制台错误${report.consoleErrors.length}。`,'','## 交互与公平边界','', '正式API生成独立检查点，不访问玩家实际存储。鼠标悬停实际道具/特殊操作与品相，验证body Portal、静态效果文案、公开禁用原因、无原生title冲突、点击/Esc/离开/滚动/目标移除关闭；触屏350ms长按及短触使用保持。合成公开说明触点单独验证四角钳位与容器裁切，不冒充游戏获胜或隐藏信息获取。','检查三个桌面100dvh零整页滚动及320/390px无横溢，所有三手动槽保全。未重新完整通关60款；全60覆盖以逐款UI盘点、源节点绑定和单元测试交叉核验。','','## 全60款盘点','', '| 游戏／ID | 道具／特殊入口／关键状态 | 说明数 |','|---|---|---|'];
 for(const row of coverage)lines.push(`| ${row.name??row.gameId}（${row.gameId}） | ${row.elements.join('、')} | ${row.tooltipKeys.length} |`);
 lines.push('','## 全局入口','');for(const row of globalCoverage)lines.push(`- ${row.area}：${row.elements.join('、')}。`);
 lines.push('','原始证据：browser-report.json、fixtures.json、tests.log、build.log、screenshots/。artifacts/继续由Git忽略。','');writeFileSync(new URL('summary.md',root),lines.join('\n'));console.log(j(result));return result;
}
if(process.argv.includes('--report-only')){Object.assign(report,JSON.parse(readFileSync(new URL('browser-report.json',root),'utf8')));if(!summary().ok)process.exitCode=1;}
else try{
 browser=await headlessClient(root,Number(process.env.QA_PORT??10442));const{ev,send,wait,press,viewport,screenshot}=browser;
 const check=async(name,expr)=>{const ok=Boolean(await ev(expr));report.checks.push({name,ok});if(!ok)throw Error(name);};
 const manuals=()=>ev(`JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem('black-box-protocol-saves-v2')).slots).filter(([key])=>key!=='autosave')))`);
 const load=async f=>{await send('Page.navigate',{url:base});await wait('!!document.querySelector(".v33-title-screen")');await ev(`(()=>{localStorage.clear();for(const[k,v]of Object.entries(${j(f.data)}))localStorage.setItem(k,v);})()`);await send('Page.reload');await wait('!!document.querySelector(".v33-title-screen")');const saved=await manuals();await press('[data-title-action="continue"]');await wait('!!document.querySelector(".battle-frame,.social-focus-frame")');return saved;};
 const layout=async name=>{const battle=await ev('!!document.querySelector(".battle-frame")');const state=await ev(`(${(battle?inspectBattleLayout:inspectSocialTooltipLayout).toString()})()`);report.layouts.push({name,...state});if(state.issues.length)throw Error(state.issues.join('; '));};
 const hover=async(selector,name)=>{
  await ev(`document.querySelector(${j(selector)}).scrollIntoView({block:'nearest'})`);await pause(90);
  const pos=await ev(`(()=>{const node=document.querySelector(${j(selector)});const target=node.closest('[data-game-tooltip]')??node.querySelector('[data-game-tooltip]');if(!target)throw Error('Unbound tooltip '+${j(name)});target.setAttribute('data-qa-tip','active');const r=target.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2,key:target.getAttribute('data-game-tooltip'),native:target.hasAttribute('title')};})()`);
  const away=await ev(`({x:${pos.x}<innerWidth/2?innerWidth-1:1,y:${pos.y}<innerHeight/2?innerHeight-1:1})`);await send('Input.dispatchMouseEvent',{type:'mouseMoved',...away});await pause(25);
  await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:pos.x,y:pos.y});await wait('!!document.querySelector("[data-game-tooltip-panel]")');
  const expected=catalog[pos.key];if(!expected)throw Error('Unknown tooltip key '+pos.key);
  await check(name+'正文与bodyPortal',`(()=>{const tip=document.querySelector('[data-game-tooltip-panel]');return tip.parentElement===document.body&&tip.textContent.includes(${j(expected.title)})&&tip.textContent.includes(${j(expected.effect)})&&getComputedStyle(tip).pointerEvents==='none'&&!document.querySelector('[data-qa-tip="active"]').hasAttribute('title');})()`);
  await check(name+'八像素边界与文字完整',`(()=>{const tip=document.querySelector('[data-game-tooltip-panel]'),r=tip.getBoundingClientRect();return r.left>=7.5&&r.top>=7.5&&r.right<=innerWidth-7.5&&r.bottom<=innerHeight-7.5&&tip.scrollWidth<=tip.clientWidth+1&&tip.scrollHeight<=tip.clientHeight+1;})()`);
  await check(name+'服从减弱动效',`document.querySelector('[data-game-tooltip-panel]').classList.contains('reduced-motion')&&getComputedStyle(document.querySelector('[data-game-tooltip-panel]')).animationName==='none'`);
  report.tooltips.push({name,key:pos.key});if(name.startsWith('buckshotRoulette-CIGARETTE-'))await screenshot('tooltip-'+name);return pos;
 };
 const escape=async()=>{await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});await check('Esc立即销毁','!document.querySelector("[data-game-tooltip-panel]")');await ev(`document.querySelector('[data-qa-tip="active"]')?.removeAttribute('data-qa-tip')`);};
 // Tab's native focus navigation can scroll a mobile document after the protocol receipt.
 // Finish that scroll before inspecting a chosen focus target; scroll itself must dismiss tips.
 const focus=async(selector,wrapper=false)=>{await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});await pause(80);await ev(`(()=>{const n=document.querySelector(${j(selector)}),target=${wrapper}?n.closest('[data-game-tooltip]'):n;target.scrollIntoView({block:'nearest'});})()`);await pause(100);await ev(`(()=>{const n=document.querySelector(${j(selector)}),target=${wrapper}?n.closest('[data-game-tooltip]'):n;document.activeElement?.blur();target.focus({preventScroll:true});})()`);await wait('!!document.querySelector("[data-game-tooltip-panel]")');};
 for(const[w,h]of [[1280,720],[1280,800],[1440,900],[320,844],[390,844]]){
  await viewport(w,h);
  const names=w===1280&&h===720?Object.keys(fixtures).filter(k=>k.startsWith('buckshotRoulette-')):['buckshotRoulette-SAW','buckshotRoulette-CIGARETTE'];
  for(const name of [...names,...['doubleSidedPoker','dotty','pointRoulette','airPoker'].map(id=>id+'-representative'),...['forensic_auditor','debt_broker','insolvency_risk'].map(id=>'quality-'+id)]){
   const label=`${name}-${w}x${h}`;try{
    const f=fixtures[name],before=await load(f);let selector;
    if(f.gameId==='buckshotRoulette')selector=await ev(`(()=>{const nodes=[...document.querySelectorAll('[data-testid^="buckshot-item-"]')];const node=nodes.find(n=>n.textContent.includes(${j({MAGNIFIER:'放大镜',SAW:'手锯',CUFFS:'手铐',BEER:'啤酒',CIGARETTE:'香烟',INVERTER:'逆转器',PHONE:'一次性手机',ADRENALINE:'肾上腺素',MEDICINE:'过期药'}[f.item])}));if(!node)throw Error('Expected seeded tool missing');return '[data-testid="'+node.dataset.testid+'"]';})()`);
    else if(f.gameId==='social')selector=`[data-quality-id="${f.quality}"]`;
    else{await wait('!!document.querySelector(".battle-stage [data-game-tooltip]")');selector='.battle-stage [data-game-tooltip]';}
    await layout(label);await hover(selector,label);
    const disabled=await ev(`(()=>{const n=document.querySelector(${j(selector)});return n.matches(':disabled')||!!n.querySelector(':disabled');})()`);
    if(disabled){await check(label+'禁用用途与原因仍可读',`document.querySelector('[data-game-tooltip-panel]').textContent.includes('当前不可用')`);await escape();await focus(selector,true);await check(label+'禁用外层可聚焦',`document.activeElement.getAttribute('aria-describedby')?.includes(document.querySelector('[data-game-tooltip-panel]').id)`);}
    await escape();await check(label+'手动槽保全',`${j(await manuals())}===${j(before)}`);
    if(f.gameId==='social'){
     await ev(`document.querySelector(${j(selector)}).focus()`);await wait('!!document.querySelector("[data-game-tooltip-panel]")');await check(label+'键盘聚焦与可访问关联',`document.querySelector(${j(selector)}).getAttribute('aria-describedby')?.includes(document.querySelector('[data-game-tooltip-panel]').id)`);await escape();
    }
    if(name==='buckshotRoulette-SAW'){
     await focus(selector);
     await check(label+'子按钮焦点关联说明',`document.activeElement.getAttribute('aria-describedby')?.includes(document.querySelector('[data-game-tooltip-panel]').id)`);await escape();
     await hover(selector,label+'-click');await press(selector);await check(label+'使用后无残影','!document.querySelector("[data-game-tooltip-panel]")');
    }
    if(f.gameId==='social'&&f.quality==='forensic_auditor'){
     await ev(`(()=>{const n=document.createElement('button');n.id='qa-public-tooltip';n.dataset.gameTooltip='hud.pieces';n.textContent='说明测试';n.style.cssText='position:fixed;left:0;top:0;width:40px;height:28px;z-index:20000';n.addEventListener('click',()=>n.dataset.clicks=String(Number(n.dataset.clicks??0)+1));document.body.append(n);})()`);
     for(const corner of ['left:0;top:0','right:0;top:0','left:0;bottom:0','right:0;bottom:0']){await ev(`document.querySelector('#qa-public-tooltip').style.cssText='position:fixed;${corner};width:40px;height:28px;z-index:20000'`);await hover('#qa-public-tooltip',label+'-edge');await escape();}
     await hover('#qa-public-tooltip',label+'-move');await ev(`document.querySelector('#qa-public-tooltip').style.bottom='60px'`);await pause(50);await check(label+'目标剧烈位移关闭','!document.querySelector("[data-game-tooltip-panel]")');
     await hover('#qa-public-tooltip',label+'-unmount');await ev(`document.querySelector('#qa-public-tooltip').remove()`);await pause(30);await check(label+'卸载立即销毁','!document.querySelector("[data-game-tooltip-panel]")');
     await hover(selector,label+'-scroll');await ev(`document.dispatchEvent(new Event('scroll'))`);await check(label+'滚动销毁','!document.querySelector("[data-game-tooltip-panel]")');
     if(w<400){
      const p=await ev(`(()=>{const n=document.createElement('button');n.id='qa-touch-tooltip';n.dataset.gameTooltip='hud.pieces';n.textContent='触屏说明';n.dataset.clicks='0';n.style.cssText='position:fixed;left:20px;top:30px;width:110px;height:40px;z-index:20000';n.addEventListener('click',()=>n.dataset.clicks=String(Number(n.dataset.clicks)+1));document.body.append(n);return{x:70,y:50};})()`);
      await send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
      await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[p]});await pause(100);await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await pause(150);await check(label+'短触正常使用且不弹说明',`document.querySelector('#qa-touch-tooltip').dataset.clicks==='1'&&!document.querySelector('[data-game-tooltip-panel]')`);
      await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[p]});await pause(400);await check(label+'长按显示','!!document.querySelector("[data-game-tooltip-panel]")');await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await pause(80);await check(label+'松手关闭且长按不误用',`!document.querySelector('[data-game-tooltip-panel]')&&document.querySelector('#qa-touch-tooltip').dataset.clicks==='1'`);
      await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[p]});await pause(400);await send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});await pause(30);await check(label+'触屏取消关闭','!document.querySelector("[data-game-tooltip-panel]")');
      await ev(`document.querySelector('#qa-touch-tooltip').focus()`);await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13,text:'\r',unmodifiedText:'\r'});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});await pause(50);await check(label+'取消长按不吞后续键盘使用',`document.querySelector('#qa-touch-tooltip').dataset.clicks==='2'`);
      await ev(`document.querySelector('#qa-touch-tooltip').remove()`);await send('Emulation.setTouchEmulationEnabled',{enabled:false});
     }
    }
    if(name==='buckshotRoulette-SAW'||name==='quality-forensic_auditor')await screenshot(label);
    console.log('PASS',label);
   }catch(error){report.failures.push({name:label,error:String(error.stack??error)});await screenshot(label+'-failure').catch(()=>{});console.error('FAIL',label,error.message);}finally{await send('Emulation.setTouchEmulationEnabled',{enabled:false});}
  }
 }
}catch(error){report.failures.push({name:'suite',error:String(error.stack??error)});}
finally{if(browser){report.consoleErrors=[...browser.errors];browser.close();}report.ok=!report.failures.length&&!report.consoleErrors.length&&report.checks.every(x=>x.ok)&&report.layouts.every(x=>!x.issues.length);writeFileSync(new URL('browser-report.json',root),j(report,null,2));summary();if(!report.ok)process.exitCode=1;}
