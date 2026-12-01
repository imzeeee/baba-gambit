import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {headlessClient,pause} from './headless-client.mjs';

const root=new URL('../../artifacts/v3.3-qa/',import.meta.url),base=process.env.QA_BASE_URL??'http://127.0.0.1:4175/';
mkdirSync(root,{recursive:true});
const fixtures=JSON.parse(readFileSync(new URL('v33-fixtures.json',root),'utf8'));
const report={version:'3.3.0',headless:true,isolatedStorage:true,checks:[],layouts:[],consoleErrors:[]};let browser;

function inspectTitle(){
  const issues=[],doc=document.documentElement,dialog=document.querySelector('[data-title-modal]'),scope=dialog??document.querySelector('.v33-title-screen'),desktop=innerWidth>=1000;
  if(!scope)return {issues:['title surface missing']};
  if(doc.scrollWidth>innerWidth)issues.push(`document horizontal overflow ${doc.scrollWidth}/${innerWidth}`);
  if(desktop&&doc.scrollHeight>innerHeight)issues.push(`document vertical overflow ${doc.scrollHeight}/${innerHeight}`);
  const visible=node=>node.getClientRects().length&&getComputedStyle(node).visibility!=='hidden'&&!node.closest('[inert],[hidden],[aria-hidden="true"]')&&(!node.closest('details:not([open])')||node.tagName==='SUMMARY');
  for(const node of scope.querySelectorAll('button,input,select,p,h1,h2,h3,b,small,span,label')){
    if(!visible(node))continue;
    const style=getComputedStyle(node),r=node.getBoundingClientRect(),text=[...node.childNodes].some(n=>n.nodeType===3&&n.textContent.trim());
    if(text&&(/hidden|clip/.test(style.overflowX)&&node.scrollWidth>node.clientWidth+1||/hidden|clip/.test(style.overflowY)&&node.scrollHeight>node.clientHeight+1))issues.push(`clipped text: ${node.textContent.trim().slice(0,65)}`);
    if(!dialog&&node.tagName==='BUTTON'&&(r.left<0||r.right>innerWidth||r.top<0||r.bottom>innerHeight))issues.push(`menu control outside viewport: ${node.textContent.trim().slice(0,50)}`);
    if(node.tagName==='BUTTON'&&!node.disabled&&r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth){const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);if(hit&&!node.contains(hit)&&!hit.contains(node))issues.push(`blocked control: ${node.textContent.trim().slice(0,50)}`);}
  }
  if(dialog){const r=dialog.getBoundingClientRect();if(r.left<0||r.right>innerWidth||r.top<0||r.bottom>innerHeight)issues.push('modal outside viewport');}
  return {width:innerWidth,height:innerHeight,documentWidth:doc.scrollWidth,documentHeight:doc.scrollHeight,issues:[...new Set(issues)]};
}

try{
  browser=await headlessClient(root,9238);const {send,ev,wait,press,click,viewport,screenshot}=browser;
  const check=async(name,expression)=>{const value=await ev(expression);report.checks.push({name,status:value?'通过':'失败',value});console.log(`${value?'PASS':'FAIL'} ${name}`);if(!value)throw Error(name);};
  const layout=async(name,width,height)=>{await viewport(width,height);const result=await ev(`(${inspectTitle.toString()})()`);report.layouts.push({name,...result});await screenshot(`${name}-${width}x${height}`);if(result.issues.length)throw Error(`${name}: ${result.issues.join('; ')}`);};
  const close=async()=>{const selector=await ev(`document.querySelector('[data-title-modal] [data-modal-close]')?'[data-title-modal] [data-modal-close]':null`);if(selector)await press(selector);else await browser.key('Escape');await wait('!document.querySelector("[data-title-modal]")');};
  await send('Page.navigate',{url:base});await wait('!!document.querySelector(".v33-title-screen")');
  await ev(`(()=>{localStorage.clear();for(const[k,v]of Object.entries(${JSON.stringify(fixtures.menu)}))localStorage.setItem(k,v);})()`);await send('Page.reload');await wait('!!document.querySelector(".v33-title-screen")');
  await check('首页仅有5个纵向清算入口而非平铺存档和模式卡片',`document.querySelectorAll('.v33-title-navigation button').length===5&&!!document.querySelector('[data-title-action="continue"]:not(:disabled)')&&!document.querySelector('.v2-save-slots,.m6-pure-menu,.v2-collection')`);
  await check('继续清算摘要包含天数、经历与匹斯',`(()=>{const text=document.querySelector('[data-title-action="continue"]').textContent;return text.includes('1')&&text.includes('法务')&&text.includes('匹斯');})()`);
  await check('封面含冷库SVG fallback与可点击3.3.0版本号',`!!document.querySelector('.v33-title-art svg')&&[...document.querySelectorAll('button.version-trigger')].some(n=>n.textContent.includes('3.3.0'))`);
  for(const [width,height]of [[1280,720],[1280,800],[1440,900],[390,844],[320,740]]){
    await layout('title-menu',width,height);
    for(const kind of ['saves','modes','archives']){await press(`[data-title-action="${kind}"]`);await wait(`!!document.querySelector('[data-title-modal="${kind}"]')`);await layout(`title-${kind}-modal`,width,height);await close();}
  }
  await viewport(1280,800);await press('[data-title-action="saves"]');await wait('!!document.querySelector("[data-title-modal=saves]")');
  await check('读档弹窗集中展示3个手动槽并有读写删除操作',`(()=>{const p=document.querySelector('[data-title-modal="saves"]');return p.querySelectorAll('.v33-slot').length===3&&p.textContent.includes('读取')&&p.textContent.includes('覆写')&&p.textContent.includes('删除');})()`);await close();
  await press('[data-title-action="modes"]');await wait('!!document.querySelector("[data-title-modal=modes]")');await check('纯玩模态包含三模式与十四款练习室',`['纯净锦标赛','无尽死斗','自定义擂台','全游戏练习室'].every(t=>document.querySelector('[data-title-modal="modes"]').textContent.includes(t))`);await close();
  await press('[data-title-action="archives"]');await wait('!!document.querySelector("[data-title-modal=archives]")');await check('档案模态包含查案实录、人物、漏洞与荣誉分页',`['老周查案实录','参赛者档案','盲区','荣誉'].every(t=>document.querySelector('[data-title-modal="archives"]').textContent.includes(t))`);await close();
  await press('[data-title-action="archives"]');
  for(const label of ['参赛者档案','盲区破局记录','荣誉徽章']){await click(label);await layout(`archive-tab-${label}`,390,844);await layout(`archive-tab-${label}`,320,740);}await close();
  await viewport(1280,800);await press('[aria-label="设置"]');await wait('!!document.querySelector("[data-title-modal=settings]")');
  await press('input[aria-label="跳过剧情演出"]');await press('[data-title-modal=settings] input[aria-label="减弱动态特效"]');await close();await send('Page.reload');await wait('!!document.querySelector(".v33-title-screen")');await press('[aria-label="设置"]');
  await check('跳过剧情与减弱动态设置刷新后保留',`document.querySelector('input[aria-label="跳过剧情演出"]').checked&&document.querySelector('[data-title-modal=settings] input[aria-label="减弱动态特效"]').checked`);await close();
  await press('[data-title-action="continue"]');await wait('!!document.querySelector(".m2-radar")');await click('主菜单');await wait('!!document.querySelector(".v33-title-screen")');
  await press('[data-title-action="saves"]');await press('[data-save-slot="slot_1"] .v33-slot-actions button:nth-child(2)');await click('确认覆写');
  await check('主菜单确认覆写真实保存当前赛季',`(()=>{const s=JSON.parse(localStorage.getItem('black-box-protocol-saves-v2')).slots;return s.slot_1.meta.runId===s.autosave.meta.runId;})()`);
  const automatic=await ev(`JSON.stringify(JSON.parse(localStorage.getItem('black-box-protocol-saves-v2')).slots.autosave)`);
  await press('[data-save-slot="slot_2"] .v33-slot-actions button:nth-child(3)');await click('确认删除');await close();await send('Page.reload');await wait('!!document.querySelector(".v33-title-screen")');await press('[data-title-action="saves"]');
  await check('删除手动槽刷新保留且自动档玩法快照不变',`(()=>{const s=JSON.parse(localStorage.getItem('black-box-protocol-saves-v2')).slots;return s.slot_2===null&&JSON.stringify(s.autosave.snapshot)===JSON.stringify(JSON.parse(${JSON.stringify(automatic)}).snapshot);})()`);
  await press('[data-save-slot="slot_3"] .v33-slot-actions button:first-child');await wait('!!document.querySelector(".m2-radar")');
  await check('手动槽真实读档并继续原阶段',`JSON.parse(localStorage.getItem('black-box-protocol-saves-v2')).slots.autosave.meta.runId==='qa33-slot_3'`);await click('主菜单');await wait('!!document.querySelector(".v33-title-screen")');
  const saved=await ev(`localStorage.getItem('black-box-protocol-saves-v2')`);await press('[data-title-action="new"]');await wait('!!document.querySelector(".v32-dossier-desk")');
  await check('开始新局直接进入档案袋并提供双赛制与三档难度',`!!document.querySelector('.v32-dossier-desk')&&['5日','3日','菜鸟','高手','赌神'].every(t=>document.querySelector('.v32-dossier-desk').textContent.includes(t))`);
  await click('← 返回');await wait('!!document.querySelector(".v33-title-screen")');await check('档案袋返回不覆盖已有自动档与手动槽',`localStorage.getItem('black-box-protocol-saves-v2')===${JSON.stringify(saved)}`);
  for(let i=0;i<5;i++)await press('.v33-title-screen button.version-trigger');
  await check('冷库封面右下角3.3.0五连击稳定展开全局控制台',`!!document.querySelector('[aria-label="全局调试控制台"]')&&!!document.querySelector('[aria-label="DEBUG 控制台"]')`);
  await press('[data-debug-hide]');await wait('!document.querySelector(".global-debug-layer")');
  report.productionEntries=await ev(`[...document.scripts].map(s=>s.src).filter(s=>s.includes('/assets/index-')&&s.endsWith('.js'))`);report.consoleErrors=browser.errors;report.ok=report.checks.every(c=>c.status==='通过')&&report.layouts.every(l=>!l.issues.length)&&!browser.errors.length;
}catch(error){report.ok=false;report.failure=String(error.stack??error);console.error(report.failure);if(browser)try{report.consoleErrors=browser.errors;report.failureDom=await browser.ev('document.body.innerText.slice(-2300)');await browser.screenshot('title-menu-failure');}catch{}}
finally{writeFileSync(new URL('menu.json',root),JSON.stringify(report,null,2));writeFileSync(new URL('menu.md',root),['# v3.3.0 冷库封面与模态无头验收','',...report.checks.map(c=>`- ${c.name}：${c.status}`),'',...report.layouts.map(l=>`- ${l.name} ${l.width}×${l.height}：${l.issues.length?l.issues.join('; '):'通过'}`),'',`控制台错误：${report.consoleErrors.length}`,report.failure??''].join('\n'));browser?.close();console.log(JSON.stringify({checks:report.checks.length,layouts:report.layouts.length,ok:report.ok,consoleErrors:report.consoleErrors.length}));if(!report.ok)process.exitCode=1;}
