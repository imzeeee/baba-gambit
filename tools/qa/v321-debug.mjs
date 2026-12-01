import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {headlessClient,pause,inspectStoryLayout} from './headless-client.mjs';

const root=new URL(`../../artifacts/${process.env.QA_SUITE??'v3.2.1-qa'}/`,import.meta.url),base=process.env.QA_BASE_URL??'http://127.0.0.1:4175/';
mkdirSync(root,{recursive:true});
const fixtures=JSON.parse(readFileSync(new URL('debug-fixtures.json',root),'utf8'));
const report={version:'3.2.1',headless:true,isolatedStorage:true,productionEntries:[],checks:[],layouts:[],consoleErrors:[]};let browser;
const launch='button[aria-label="DEBUG 控制台"]',dialog='[role="dialog"][aria-label="全局调试控制台"]';
const manuals=`JSON.stringify(Object.fromEntries(['slot_1','slot_2','slot_3'].map(id=>[id,JSON.parse(localStorage.getItem('black-box-protocol-saves-v2')).slots[id]])))`;
function debugLayout(){
  const issues=[];
  if(document.documentElement.scrollWidth>innerWidth+1)issues.push('document horizontal overflow');
  const panel=document.querySelector('[aria-label="全局调试控制台"]'),button=document.querySelector('button[aria-label="DEBUG 控制台"]');
  if(!button)return ['global debug launcher missing'];
  const bounds=button.getBoundingClientRect(),hit=document.elementFromPoint(bounds.x+bounds.width/2,bounds.y+bounds.height/2);
  if(bounds.left<0||bounds.right>innerWidth||bounds.top<0||bounds.bottom>innerHeight)issues.push('debug launcher outside viewport');
  if(!button.contains(hit))issues.push('debug launcher blocked');
  if(!panel)for(const core of document.querySelectorAll('.v32-paper-button,.v32-next,.ov-primary-action,.stage-button,.battle-stage button')){
    if(core.disabled||!core.getClientRects().length)continue;
    const r=core.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
    if(x<0||x>innerWidth||y<0||y>innerHeight)continue;
    if(document.elementFromPoint(x,y)?.closest('.global-debug-launcher'))issues.push(`debug launcher blocks core control: ${core.textContent.trim()}`);
  }
  if(panel){
    const r=panel.getBoundingClientRect();if(r.left<-.5||r.right>innerWidth+.5||r.top<-.5||r.bottom>innerHeight+.5)issues.push('debug panel outside viewport');
    for(const node of panel.querySelectorAll('button,p,h2,h3')){const style=getComputedStyle(node);if(/hidden|clip/.test(style.overflowX)&&node.scrollWidth>node.clientWidth+1||/hidden|clip/.test(style.overflowY)&&node.scrollHeight>node.clientHeight+1)issues.push(`debug text clipped: ${node.textContent}`);}
  }
  return issues;
}
try{
  browser=await headlessClient(root,9237);const {send,ev,wait,press,click,key,viewport,screenshot}=browser;
  const check=async(name,expression)=>{const value=await ev(expression);report.checks.push({name,status:value?'通过':'失败',value});console.log(`${value?'PASS':'FAIL'} ${name}`);if(!value)throw Error(name);};
  const page=async(suffix='')=>{await send('Page.navigate',{url:new URL(suffix,base).href});await wait('!!document.querySelector(".v2-menu")');await pause(100);};
  const open=async()=>{await wait(`!!document.querySelector(${JSON.stringify(launch)})`);if(!await ev(`!!document.querySelector(${JSON.stringify(dialog)})`))await press(launch);await wait(`!!document.querySelector(${JSON.stringify(dialog)})`);};
  const close=async()=>{if(await ev(`!!document.querySelector(${JSON.stringify(dialog)})`))await press('button[aria-label="收起调试控制台"]');};
  const action=async id=>{await open();await press(`[data-debug-action="${id}"]`);await pause(150);};
  const hotkey=async()=>{await send('Input.dispatchKeyEvent',{type:'keyDown',key:'D',code:'KeyD',windowsVirtualKeyCode:68,modifiers:9});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'D',code:'KeyD',windowsVirtualKeyCode:68,modifiers:9});await pause(120);};
  const guard=async name=>{await check(`${name}：三个手动槽逐字保留`,`${manuals}===${JSON.stringify(manualBaseline)}`);};
  const layout=async(name,width,height)=>{await viewport(width,height);const issues=await ev(`(${debugLayout.toString()})()`);report.layouts.push({name,width,height,issues});await screenshot(`${name}-${width}`);if(issues.length)throw Error(`${name}: ${issues.join('; ')}`);};
  const reachable=async name=>{await close();await open();await check(`${name}：全局按钮可点击并位于body根层`,`document.querySelector('.global-debug-layer')?.parentElement===document.body&&!!document.querySelector(${JSON.stringify(dialog)})`);await screenshot(`${name}-debug`);await close();const issues=await ev(`(${debugLayout.toString()})()`);report.layouts.push({name:`${name}-launcher`,width:await ev('innerWidth'),height:await ev('innerHeight'),issues});if(issues.length)throw Error(`${name}: ${issues.join('; ')}`);};
  const load=async(kind)=>{await page('?debug=1');await ev(`(()=>{localStorage.clear();for(const[k,v]of Object.entries(${JSON.stringify(fixtures[kind])}))localStorage.setItem(k,v);})()`);await send('Page.reload');await wait('!!document.querySelector(".v2-menu")');await close();await click('继续游戏');await pause(200);};

  await viewport(1280,800);await page();await ev('localStorage.clear()');await send('Page.reload');await wait('!!document.querySelector(".v2-menu")');
  await check('普通首页默认无调试按钮或控制台残留',`!document.querySelector(${JSON.stringify(launch)})&&!document.querySelector('.global-debug-layer')&&!document.querySelector(${JSON.stringify(dialog)})`);
  await check('主菜单当前版本号是可点击按钮',`document.querySelector('button.version-trigger')?.textContent.trim().replace(/^v/,'')===${JSON.stringify(process.env.QA_SUITE==='v3.3-qa'?'3.3.0':'3.2.1')}`);
  for(let count=0;count<5;count++)await press('button.version-trigger');
  await check('真实版本号五连点立即唤出完整控制台',`!!document.querySelector(${JSON.stringify(launch)})&&!!document.querySelector(${JSON.stringify(dialog)})`);
  await press('[data-debug-hide]');await check('关闭并隐藏后无调试悬浮残留',`!document.querySelector('.global-debug-layer')`);
  await hotkey();await check('Alt+Shift+D在隐藏状态直接解锁并展开',`!!document.querySelector(${JSON.stringify(dialog)})`);await hotkey();await check('Alt+Shift+D再次按下收起抽屉并保留按钮',`!document.querySelector(${JSON.stringify(dialog)})&&!!document.querySelector(${JSON.stringify(launch)})`);

  await page('?debug=1');await check('query参数首页立即出现醒目DEBUG控制台按钮',`!!document.querySelector(${JSON.stringify(launch)})`);await reachable('main-menu-query');
  await page('#/?debug=1');await check('hash路由内debug=1同样唤出按钮',`!!document.querySelector(${JSON.stringify(launch)})`);await reachable('hash-query');
  await load('social');const manualBaseline=await ev(manuals);await guard('载入隔离三槽夹具');
  await reachable('pre-match-room');
  await open();await press('[data-debug-menu]');await wait('!!document.querySelector(".v2-menu")');await click('开始新赛季');if(await ev(`!!document.querySelector('.v2-start')`))await press('.v2-start');await wait('!!document.querySelector(".v32-dossier-desk")');await reachable('dossier-folder');
  await click('开始 →');await wait('!!document.querySelector(".v32-black-quote")');await reachable('black-quote');await press('.v32-black-quote');await wait('!!document.querySelector(".v32-comic-page")');
  const openingCursor=await ev(`document.querySelector('.v32-prologue').dataset.prologuePanel`);await open();await key('ArrowRight');await check('控制台展开时快捷键不会穿透翻动开场漫画',`document.querySelector('.v32-prologue').dataset.prologuePanel===${JSON.stringify(openingCursor)}`);await close();await reachable('opening-comic');await click('跳过');
  await guard('新建赛季档案与开场');

  for(const [id,kind]of [['NORMAL_ENDING','NORMAL'],['TRUE_ENDING','TRUE']]){
    await action(id);await wait('!!document.querySelector(".v32-ending-book")');
    await check(`${kind}一键进入完整结局第一页及三层视差`, `document.querySelector('.v32-ending-book').dataset.modernEnding===${JSON.stringify(kind)}&&document.querySelector('.v32-ending-book').dataset.endingPage==='0'&&document.querySelectorAll('.presentation-ending-layer').length===3`);
    await reachable(`${kind.toLowerCase()}-ending`);await guard(`${kind}预览`);
    for(const [width,height]of [[1280,800],[390,844],[320,740]]){
      await layout(`${kind.toLowerCase()}-global-overlay`,width,height);await open();await layout(`${kind.toLowerCase()}-global-panel`,width,height);await close();
      const issues=await ev(`(${inspectStoryLayout.toString()})()`);report.layouts.push({name:`${kind}-comic`,width,height,issues});if(issues.length)throw Error(issues.join('; '));
    }
    await viewport(1280,800);await press('.v32-ending-book .v32-next');await check(`${kind}漫画真实翻到第二格`,`document.querySelector('.v32-ending-book').dataset.endingPage==='1'`);await key('ArrowRight');await check(`${kind}漫画真实翻到第三格`,`document.querySelector('.v32-ending-book').dataset.endingPage==='2'`);await press('.v32-ending-book .v32-next');await check(`${kind}读完后显示完整结算与新周目入口`,`!document.querySelector('.v32-ending-book')&&!!document.querySelector('.new-cycle-button')`);await guard(`${kind}尾声结束`);
  }

  await action('OVERRIDE');await wait('!!document.querySelector(".override-battle")');await check('终局覆写战直接进入镜像BATTLE并提供覆写操作',`document.body.textContent.includes('MIRROR')&&document.body.textContent.includes('大小反转')&&!!document.querySelector('.override-battle')`);await reachable('mirror-boss');await guard('镜像对决');
  await action('DEATH_CHOICE');await wait(`document.body.textContent.includes('钦点淘汰赛项目')`);await check('七抽三提供三款真实可选淘汰赛',`[...document.querySelectorAll('.season-section .v2-practice-games button')].filter(b=>b.textContent.includes('选择《')).length===3`);await reachable('death-choice');await press('.season-section .v2-practice-games button');await wait('!!document.querySelector(".battle-frame")');await reachable('death-match');await guard('淘汰赛选择与开局');
  await action('TEST_NIGHT');await wait('!!document.querySelector(".night-report")');await reachable('night-report');await press('.night-signal');await wait('!!document.querySelector(".crt-terminal")');await reachable('night-crt-terminal');await guard('夜间CRT');
  const balanceSelector=await ev(`document.querySelector('.phase-focus-status button')?'.phase-focus-status button':document.querySelector('.social-focus-balances>button')?'.social-focus-balances>button':'.piece-balance'`);
  const priorPieces=await ev(`Number(document.querySelector(${JSON.stringify(balanceSelector)}).querySelector('b').textContent)`);
  await action('GRANT_PIECES');await check('发放匹斯动作真实增加5枚且控制台仍可操作',`Number(document.querySelector(${JSON.stringify(balanceSelector)}).querySelector('b').textContent)===${priorPieces}+5&&!!document.querySelector(${JSON.stringify(launch)})`);
  await press(balanceSelector);await wait('!!document.querySelector(".piece-tray")');await check('发放后鉴赏盘可见4种暗纹残片',`document.querySelector('.piece-tray').textContent.includes('4 / 4')&&['A','B','C','D'].every(g=>[...document.querySelectorAll('.piece-tray .piece-circuit text')].some(t=>t.textContent===g))`);await press('[aria-label="关闭匹斯鉴赏盘"]');await guard('匹斯与暗纹发放');
  for(const id of ['TOGGLE_PURE','TOGGLE_ARCHIVES','TOGGLE_LOOPHOLES']){await action(id);await guard(id);}
  await open();await press('[data-debug-menu]');await wait('!!document.querySelector(".v2-menu")');await guard('返回主菜单');

  for(const kind of ['main','death','night']){
    await load(kind);await reachable(`restored-${kind}`);await guard(`${kind}独立阶段恢复`);
    if(kind==='main'){
      if(await ev(`!!document.querySelector('.battle-drawer-quicklook')`))await press('.battle-drawer-quicklook .battle-drawer-heading button');
      await click('行为履历');await wait('!!document.querySelector(".battle-drawer-ledger")');await hotkey();await wait(`!!document.querySelector(${JSON.stringify(dialog)})`);await key('Escape');
      await check('原牌桌抽屉叠加调试时Escape只收起调试并保留底层履历',`!document.querySelector(${JSON.stringify(dialog)})&&!!document.querySelector('.battle-drawer-ledger')&&document.querySelector('.battle-drawer-ledger').contains(document.activeElement)`);
      await press('.battle-drawer-ledger .battle-drawer-heading button');
      await action('SKIP_MAIN');await wait(`document.querySelector('.phase-focus-title h1,.season-heading h1')?.textContent==='指定淘汰赛对手'`);await reachable('skipped-main-nomination');await guard('跳过当前主赛');
    }
  }
  await send('Page.reload');await wait('!!document.querySelector(".v2-menu")');await guard('最终刷新');
  await open();for(const [width,height]of [[1280,720],[390,844],[320,740]])await layout('final-debug-console',width,height);await press('[data-debug-hide]');await check('任意阶段最终退出后完全隐藏调试模式',`!document.querySelector('.global-debug-layer')`);
  report.productionEntries=await ev(`[...document.scripts].map(s=>s.src).filter(s=>s.includes('/assets/index-')&&s.endsWith('.js'))`);report.consoleErrors=browser.errors;
  report.ok=report.checks.every(c=>c.status==='通过')&&report.layouts.every(l=>!l.issues.length)&&!browser.errors.length;
}catch(error){report.ok=false;report.failure=String(error.stack??error);console.error(report.failure);if(browser){report.consoleErrors=browser.errors;try{report.failureDom=await browser.ev('document.body.innerText.slice(-2300)');await browser.screenshot('failure');}catch{}}}
finally{
  writeFileSync(new URL('debug.json',root),JSON.stringify(report,null,2));
  writeFileSync(new URL('debug.md',root),['# v3.2.1 全局调试控制台无头验收','',...report.checks.map(c=>`- ${c.name}：${c.status}`),'',...report.layouts.map(l=>`- ${l.name} ${l.width}×${l.height}：${l.issues.length?l.issues.join('; '):'通过'}`),'',`控制台错误：${report.consoleErrors.length}`,report.failure??''].join('\n'));
  browser?.close();console.log(JSON.stringify({checks:report.checks.length,layouts:report.layouts.length,ok:report.ok,consoleErrors:report.consoleErrors.length}));if(!report.ok)process.exitCode=1;
}
