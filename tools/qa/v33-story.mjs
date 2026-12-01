import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {headlessClient,pause} from './headless-client.mjs';
const root=new URL('../../artifacts/v3.3-qa/',import.meta.url),base=process.env.QA_BASE_URL??'http://127.0.0.1:4175/';mkdirSync(root,{recursive:true});
const fixtures=JSON.parse(readFileSync(new URL('v33-fixtures.json',root),'utf8')),report={version:'3.3.0',checks:[],layouts:[],consoleErrors:[]};let browser;
function layoutIssues(){const issues=[],scene=document.querySelector('.v33-mainline-dialog')??document.querySelector('[data-title-modal]');if(document.documentElement.scrollWidth>innerWidth)issues.push('horizontal page overflow');if(!scene)return['missing scene'];
  for(const n of scene.querySelectorAll('p,b,small,h2,button')){if(!n.getClientRects().length)continue;const r=n.getBoundingClientRect(),s=getComputedStyle(n);if((/hidden|clip/.test(s.overflowX)&&n.scrollWidth>n.clientWidth+1)||(/hidden|clip/.test(s.overflowY)&&n.scrollHeight>n.clientHeight+1))issues.push('clipped '+n.textContent.slice(0,35));if(n.tagName==='BUTTON'&&r.top>=0&&r.bottom<=innerHeight){const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);if(hit&&!n.contains(hit)&&!hit.contains(n))issues.push('blocked '+n.textContent.slice(0,30));}}
  for(const t of scene.querySelectorAll('svg text')){const r=t.getBoundingClientRect(),b=t.ownerSVGElement.getBoundingClientRect();if(r.left<b.left-1||r.right>b.right+1||r.top<b.top-1||r.bottom>b.bottom+1)issues.push('SVG label cropped: '+t.textContent);}
  return issues;
}
try{
  browser=await headlessClient(root,9241);const {ev,send,wait,press,click,key,viewport,screenshot}=browser;
  const check=async(name,expression)=>{const value=await ev(expression);report.checks.push({name,value});console.log((value?'PASS ':'FAIL ')+name);if(!value)throw Error(name);};
  const manual=`JSON.stringify(['slot_1','slot_2','slot_3'].map(id=>JSON.parse(localStorage.getItem('black-box-protocol-saves-v2')).slots[id]))`;
  const load=async(data)=>{await send('Page.navigate',{url:new URL('?debug=1',base).href});await wait('!!document.querySelector(".v33-title-screen")');await ev(`(()=>{localStorage.clear();for(const[k,v]of Object.entries(${JSON.stringify(data)}))localStorage.setItem(k,v);})()`);await send('Page.reload');await wait('!!document.querySelector(".v33-title-screen")');};
  const inspect=async(name,width,height)=>{await viewport(width,height);const issues=await ev(`(${layoutIssues.toString()})()`);report.layouts.push({name,width,height,issues});await screenshot(`${name}-${width}`);if(issues.length)throw Error(issues.join('; '));};
  await viewport(1280,800);await load(fixtures.menu);const originals=await ev(manual);
  for(let day=1;day<=5;day++){
    await press('[aria-label="DEBUG 控制台"]');await wait('!!document.querySelector(".global-debug-panel")');await press(`[data-debug-story-day="${day}"]`);await wait(`document.querySelector('[data-mainline-day="${day}"]')`);
    await check(`Day${day}独立主线审阅与第一句`, `document.querySelector('.v33-mainline-caption').dataset.mainlineLine==='0'&&document.querySelector('.v33-mainline-overlay').textContent.includes('查案实录')`);
    for(const [w,h]of [[1280,720],[390,844],[320,740]])await inspect(`day${day}`,w,h);
    await viewport(1280,800);for(let line=1;line<4;line++){await press('[data-mainline-next]');await check(`Day${day}手动第${line+1}句`, `document.querySelector('.v33-mainline-caption').dataset.mainlineLine===${JSON.stringify(String(line))}`);}
    await press('[data-mainline-next]');await wait('!!document.querySelector(".v33-title-screen")');await check(`Day${day}关闭恢复主菜单且三槽未改`,`${manual}===${JSON.stringify(originals)}&&!document.querySelector('.v33-mainline-overlay')`);
  }
  await press('[data-title-action="archives"]');await wait('!!document.querySelector("[data-title-modal=archives]")');
  for(const id of ['01','02','03','04']){await press(`[data-crt-archive="${id}"]`);await check(`老周底账${id}实际改写正文`, `document.querySelector('[data-crt-document="${id}"]').textContent.includes('老周')&&document.querySelector('[data-crt-document="${id}"]').textContent.includes(${JSON.stringify(id==='01'?'灰鲸':id==='02'?'07':id==='03'?'镜像':'覆写')})`);for(const [w,h]of [[390,844],[320,740]])await inspect(`archive${id}`,w,h);}
  await press('[data-modal-close]');
  for(const [mode,count]of [['grand_5d',5],['compact_3d',3]])for(let day=1;day<=count;day++){
    await viewport(1280,800);await load(fixtures[`${mode}-day${day}`]);await press('[data-title-action="continue"]');await wait(`!!document.querySelector('[data-mainline-day="${day}"]')`);
    await check(`${mode}第${day}天旧档自然接入`, `document.querySelector('.v33-mainline-overlay').dataset.mainlineDay===${JSON.stringify(String(day))}`);
    await press('[data-mainline-skip]');await send('Page.reload');await wait('!!document.querySelector(".v33-title-screen")');await press('[data-title-action="continue"]');await pause(180);await check(`${mode}第${day}天完成后刷新不重复弹`, `!document.querySelector('.v33-mainline-overlay')`);
    if(await ev(`!!document.querySelector('.battle-frame')`)){if(await ev(`!!document.querySelector('.battle-drawer-quicklook')`))await click('我懂了');await click('音效/设置');}await click(await ev(`document.querySelector('.phase-focus-frame')?'档案':'黑箱档案'`));await wait('!!document.querySelector("[data-title-modal=archives]")');await check(`${mode}第${day}天已留查案实录`, `!!document.querySelector('[data-case-record]')`);await press('[data-case-record]');await wait('!!document.querySelector(".v33-mainline-overlay")');await press('[data-mainline-skip]');await wait('!!document.querySelector("[data-title-modal=archives]")');await press('[data-modal-close]');
  }
  report.consoleErrors=browser.errors;report.ok=report.checks.every(c=>c.value)&&report.layouts.every(l=>!l.issues.length)&&!browser.errors.length;
}catch(error){report.ok=false;report.failure=String(error.stack??error);console.error(report.failure);if(browser){report.consoleErrors=browser.errors;try{await browser.screenshot('mainline-failure');report.failureDom=await browser.ev('document.body.innerText.slice(-1800)');}catch{}}}
finally{writeFileSync(new URL('mainline.json',root),JSON.stringify(report,null,2));writeFileSync(new URL('mainline.md',root),['# v3.3 主线与CRT底账无头验收','',...report.checks.map(c=>`- ${c.name}：${c.value?'通过':'失败'}`),'',...report.layouts.map(l=>`- ${l.name} ${l.width}×${l.height}：${l.issues.length?l.issues.join('; '):'通过'}`),'',`控制台错误：${report.consoleErrors.length}`,report.failure??''].join('\n'));browser?.close();console.log(JSON.stringify({ok:report.ok,checks:report.checks.length,layouts:report.layouts.length,errors:report.consoleErrors.length}));if(!report.ok)process.exitCode=1;}
