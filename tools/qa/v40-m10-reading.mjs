import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {headlessClient,pause} from './headless-client.mjs';
const root=new URL('../../artifacts/v4.0-qa/',import.meta.url),base=process.env.QA_BASE_URL??'http://127.0.0.1:4177/',fixtures=JSON.parse(readFileSync(new URL('fixtures.json',root),'utf8')),ids=['airPoker','handkerchief','dotty','blackWhite2'],prefix={airPoker:'air',handkerchief:'hdk',dotty:'dt',blackWhite2:'bw2'};
mkdirSync(root,{recursive:true});const report={headless:true,isolatedStorage:true,checks:[],layouts:[],failures:[],consoleErrors:[]};let b;
try{
 b=await headlessClient(root,Number(process.env.QA_PORT??9880));const{send,ev,wait,press,click,key,viewport}=b;await viewport(1280,720);
 const check=async(name,expression)=>{const ok=Boolean(await ev(expression));report.checks.push({name,ok});if(!ok)throw Error(name);};
 const modal=async(name)=>{const issues=await ev(`(()=>{const n=[...document.querySelectorAll('[role=dialog]')].find(n=>n.getClientRects().length),r=n?.getBoundingClientRect(),issues=[];if(!r||r.left<0||r.right>innerWidth||r.top<0||r.bottom>innerHeight)issues.push('dialog outside viewport');if(document.documentElement.scrollHeight>innerHeight||document.documentElement.scrollWidth>innerWidth)issues.push('page overflow');return issues;})()`);report.layouts.push({name,issues});if(issues.length)throw Error(name+issues.join(';'));};
 for(const id of ids){const f=fixtures.find(f=>f.id===id),p=prefix[id];
  await send('Page.navigate',{url:base});await wait('!!document.querySelector(".v33-title-screen")');await ev(`(()=>{localStorage.clear();for(const[k,v]of Object.entries(${JSON.stringify(f.data)}))localStorage.setItem(k,v);})()`);await send('Page.reload');await wait('!!document.querySelector(".v33-title-screen")');await press('[data-title-action=continue]');await wait(`!!document.querySelector('[data-testid=${p}-game]')`);
  if(id==='airPoker'){
   for(let i=0;i<30&&!await ev("!!document.querySelector('[data-testid=air-check]:not(:disabled),[data-testid=air-call]:not(:disabled)')");i++){if(await ev("!!document.querySelector('[data-testid=air-metal-submit]:not(:disabled)')"))await press('[data-testid=air-metal-submit]');else await pause(150);}
  }
  if(id==='handkerchief')await press('[data-testid=hdk-mode-exact]');
  if(id==='dotty')for(let i=0;i<40;i++){
   if(await ev("!!document.querySelector('[data-testid=dt-suggest]:not(:disabled)')")){await press('[data-testid=dt-suggest]');break;}
   if(await ev("!!document.querySelector('[data-testid=round-recap-overlay]')"))await press('[data-testid=round-recap-continue]');
   else if(await ev("!!document.querySelector('[data-testid=dt-seal]:not(:disabled)')"))await press('[data-testid=dt-seal]');else await pause(150);
  }
  const action={airPoker:'air-check',handkerchief:'hdk-submit',dotty:'dt-submit',blackWhite2:'bw2-submit'}[id];
  if(id==='airPoker'&&!await ev("!!document.querySelector('[data-testid=air-check]:not(:disabled)')"))await wait("!!document.querySelector('[data-testid=air-call]:not(:disabled)')");else await wait(`!!document.querySelector('[data-testid=${action}]:not(:disabled)')`);
  await click('10秒速览');await wait('!!document.querySelector(".quick-look-overlay")');await check(id+'速览实际名称与三步',`document.querySelector('.quick-look-overlay').textContent.includes(${JSON.stringify(f.name)})`);await click('我懂了');
  await click('本局规则书');await wait('!!document.querySelector(".intrigue-rulebook")');await check(id+'八条正式条款',`document.querySelectorAll('.intrigue-clause-list>li').length===8`);await press(`.intrigue-clause-list>li:nth-child(8) button`);await check(id+'标中条款盲区',`!!document.querySelector('.intrigue-operation-note')`);await modal(id+'-rulebook');await key('Escape');
  await click('主动读心');await wait('!!document.querySelector(".battle-drawer .mind-panel")');await modal(id+'-mind');
  const before=await ev("document.querySelector('.battle-sidebar>header small').textContent");await press('.battle-drawer .mind-action-grid article:first-child button');await wait('!!document.querySelector(".mind-clue")');await check(id+'洞察扣1且生理线索可见',`document.querySelector('.mind-clue').textContent.includes('心率')&&document.querySelector('.battle-sidebar>header small').textContent!==${JSON.stringify(before)}`);
  await check(id+'语言试探窗口有效',`!document.querySelector('.battle-drawer .mind-action-grid article:nth-child(2) button').disabled`);await press('.battle-drawer .mind-action-grid article:nth-child(2) button');await wait('!!document.querySelector("[aria-label=语言试探回应]")');await pause(200);await check(id+'语言回应已生成',`document.querySelector('[aria-label=语言试探回应]').textContent.length>0`);await key('Escape');
  if(id==='handkerchief'&&await ev("!!document.querySelector('[data-testid=hdk-mode-exact]:not(:disabled)')"))await press('[data-testid=hdk-mode-exact]');
  if(id==='dotty'&&await ev("!!document.querySelector('[data-testid=dt-suggest]:not(:disabled)')"))await press('[data-testid=dt-suggest]');
  await check(id+'本轮决策仍可继续',`!!document.querySelector('[data-testid=${action}]:not(:disabled)')${id==='airPoker'?"||!!document.querySelector('[data-testid=air-call]:not(:disabled)')":''}`);await b.screenshot('reading-'+id);console.log('PASS',id);
 }
 report.consoleErrors=[...b.errors];
}catch(e){report.failures.push(String(e.stack??e));console.error(e);await b?.screenshot('reading-failure');}
finally{b?.close();report.ok=!report.failures.length&&!report.consoleErrors.length&&report.checks.every(c=>c.ok)&&report.layouts.every(l=>!l.issues.length);writeFileSync(new URL('reading-report.json',root),JSON.stringify(report,null,2));console.log(JSON.stringify({ok:report.ok,checks:report.checks.length,layouts:report.layouts.length,failures:report.failures,consoleErrors:report.consoleErrors}));if(!report.ok)process.exitCode=1;}
