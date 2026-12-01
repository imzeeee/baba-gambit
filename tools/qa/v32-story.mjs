import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {headlessClient,pause,inspectStoryLayout} from './headless-client.mjs';

const root=new URL(`../../artifacts/${process.env.QA_SUITE??'v3.2-qa'}/`,import.meta.url),base=process.env.QA_BASE_URL??'http://127.0.0.1:4175/';
mkdirSync(root,{recursive:true});
const fixtures=JSON.parse(readFileSync(new URL('story-fixtures.json',root),'utf8'));
const report={version:'3.2.0',headless:true,isolatedStorage:true,checks:[],layouts:[],consoleErrors:[]};let browser;
try{
  browser=await headlessClient(root,9233);const {send,ev,wait,press,click,key,viewport,screenshot}=browser;
  const snapshot=`JSON.parse(localStorage.getItem('black-box-protocol-saves-v2')).slots.autosave.snapshot`,season=`(${snapshot}).season`;
  const check=async(name,expression)=>{const value=await ev(expression);report.checks.push({name,status:value?'通过':'失败',value});console.log(`${value?'PASS':'FAIL'} ${name}`);if(!value)throw Error(name);};
  const menu=async()=>{await send('Page.navigate',{url:new URL('?debug=1',base).href});await wait('!!document.querySelector(".v2-menu")');};
  const reload=async()=>{await send('Page.reload');await wait('!!document.querySelector(".v2-menu")');await click('继续游戏');await pause(180);};
  const load=async data=>{await menu();await ev(`(()=>{localStorage.clear();for(const[k,v]of Object.entries(${JSON.stringify(data)}))localStorage.setItem(k,v);})()`);await reload();};
  const layout=async(name,width,height)=>{await viewport(width,height);const issues=await ev(`(${inspectStoryLayout.toString()})()`);report.layouts.push({name,width,height,issues});await screenshot(`${name}-${width}`);if(issues.length)throw Error(`${name}: ${issues.join('; ')}`);};
  const startDraft=async()=>{await click('开始新赛季');if(await ev(`!!document.querySelector('.v2-start')`))await press('.v2-start');await wait('!!document.querySelector(".v32-dossier-desk")');};

  await viewport(1280,800);await menu();await ev('localStorage.clear()');await send('Page.reload');await wait('!!document.querySelector(".v2-menu")');await startDraft();
  await check('档案袋固定陈砚NO.07与240万担保主线',`document.querySelector('.v32-dossier-desk').textContent.includes('陈砚')&&document.querySelector('.v32-dossier-desk').textContent.includes('NO.07')&&document.querySelector('.v32-dossier-desk').textContent.includes('2,400,000')&&document.querySelectorAll('[data-background-id]').length===3`);
  for(const id of ['forensic_auditor','debt_broker','insolvency_risk']){await press(`[data-background-id="${id}"]`);await check(`经历${id}切页显示正面能力、负面效果与初始专长`,`document.querySelector('.v32-dossier-desk').dataset.dossierSelected===${JSON.stringify(id)}&&['正面能力','负面效果','初始专长'].every(t=>document.querySelector('.v32-dossier-sheet').textContent.includes(t))`);await layout(`dossier-${id}`,390,844);await layout(`dossier-${id}`,320,740);}
  await layout('dossier',1280,720);await layout('dossier',390,844);await layout('dossier',320,740);
  await press('[data-background-id="forensic_auditor"]');await click('开始 →');await wait('!!document.querySelector(".v32-black-quote")');
  await check('开始后先显示黑屏引言且没有旧债务选项或手印控件',`document.querySelector('.v32-black-quote').textContent.includes('当一张账单大到你还不起的时候')&&!document.querySelector('.manual-fingerprint,.manual-debt-choices')&&(${season}).background.id==='forensic_auditor'&&(${season}).background.applied===true`);
  await check('法务经历开局真实扣除信任并保留主角编号',`(${season}).players.filter(p=>!p.isHuman).every(p=>(${season}).relationships[p.id].human.trust===-8)&&(${season}).players.find(p=>p.isHuman).name==='陈砚'&&(${season}).players.find(p=>p.isHuman).codename==='07'`);
  const rng=await ev(`${season}.rngStep`),ap=await ev(`${season}.actionPoints`);
  await pause(2200);await check('引言等待期间不自动翻页',`document.querySelector('.v32-prologue').dataset.prologueStage==='quote'`);
  await layout('quote',390,844);await layout('quote',320,740);await key('Enter');await wait(`document.querySelector('.v32-prologue')?.dataset.prologueStage==='comic'`);
  await check('第一格为深夜审计工位且只显现当前格',`document.querySelectorAll('.v32-story-scene.revealed').length===1&&document.querySelector('.v32-prologue').dataset.prologuePanel==='0'&&document.querySelector('.v32-prologue').textContent.includes('11 月 14 日 22:40')`);
  await key(' ');await check('空格显现陈砚破框半身与调查对白',`document.querySelector('.v32-prologue').dataset.prologuePanel==='1'&&document.querySelectorAll('.v32-story-scene.revealed').length===2&&document.querySelector('.v32-prologue').textContent.includes('四笔烂账')`);
  await key('ArrowRight');await check('第一页面三格完整且包含冻结警告',`document.querySelector('.v32-prologue').dataset.comicPage==='1'&&document.querySelectorAll('.v32-story-scene.revealed').length===3&&document.querySelector('.v32-prologue').textContent.includes('账户尾号 4912')`);
  await layout('comic-page1',1280,720);await layout('comic-page1',390,844);await layout('comic-page1',320,740);
  await reload();await wait('!!document.querySelector(".v32-prologue")');await check('漫画与构筑刷新恢复且不重复扣信任',`document.querySelector('.v32-prologue').dataset.prologuePanel==='2'&&(${season}).background.id==='forensic_auditor'&&(${season}).players.filter(p=>!p.isHuman).every(p=>(${season}).relationships[p.id].human.trust===-8)`);
  await key('ArrowRight');await key(' ');await press('.v32-prologue');
  await check('第二页三格包含72小时设局与冷库通知',`document.querySelector('.v32-prologue').dataset.comicPage==='2'&&document.querySelectorAll('.v32-story-scene.revealed').length===3&&document.querySelector('.v32-prologue').textContent.includes('72 小时')&&document.querySelector('.v32-prologue').textContent.includes('东区三号冷库')`);
  await layout('comic-page2',1280,720);await layout('comic-page2',390,844);await layout('comic-page2',320,740);
  await key('ArrowRight');await key(' ');await check('第三页两格广播与陈砚入局收束',`document.querySelector('.v32-prologue').dataset.comicPage==='3'&&document.querySelectorAll('.v32-story-scene.revealed').length===2&&document.querySelector('.v32-prologue').textContent.includes('先赢出去，再算老周那笔账')`);
  await layout('comic-page3',1280,720);await layout('comic-page3',390,844);await layout('comic-page3',320,740);
  await click('进入规则大厅');await wait('!document.querySelector(".v32-prologue")');await check('末格直接入大厅且剧情不改变随机游标、AP与匹斯',`${season}.prologue.stage==='complete'&&${season}.rngStep===${rng}&&${season}.actionPoints===${ap}&&${season}.players.every(p=>p.pieces.length===0)`);
  await reload();await check('已读完序幕刷新不重播且每日线索不重复发放',`!document.querySelector('.v32-prologue')&&new Set((${season}).background.clueDays).size===(${season}).background.clueDays.length`);

  for(const id of ['debt_broker','insolvency_risk']){await menu();await startDraft();await press(`[data-background-id="${id}"]`);await click('开始 →');await wait('!!document.querySelector(".v32-black-quote")');await check(`经历${id}正式开局后构筑已生效并写入自动存档`,`(${season}).background.id===${JSON.stringify(id)}&&(${season}).background.applied===true&&(${season}).players.filter(p=>!p.isHuman).every(p=>(${season}).relationships[p.id].human.trust===0)`);await click('跳过');await check(`经历${id}序幕可安全跳过`,`!document.querySelector('.v32-prologue')&&(${season}).prologue.stage==='complete'&&(${season}).background.id===${JSON.stringify(id)}`);}

  for(const [name,expected]of [['legacySurgery','insolvency_risk'],['legacyVindication','forensic_auditor'],['legacyInheritance','debt_broker']]){await load(fixtures[name]);await check(`${name}旧存档无损映射且不强加序幕`,`(${season}).background.id===${JSON.stringify(expected)}&&(${season}).players.find(p=>p.isHuman).name==='陈砚'&&!document.querySelector('.v32-prologue')&&(${season}).players.every(p=>p.pieces.length===0)`);}
  await menu();const previous=await ev(`localStorage.getItem('black-box-protocol-saves-v2')`);await startDraft();await click('← 返回');await check('查看档案袋再返回不会覆盖原自动存档',`localStorage.getItem('black-box-protocol-saves-v2')===${JSON.stringify(previous)}&&!document.querySelector('.v32-dossier-desk,.v32-prologue')`);

  await load(fixtures.brokerWaiver);await wait('!!document.querySelector(".m2-counter-actions")');
  await check('零匹斯掮客可接受首枚保证金反条件',`(${season}).players.find(p=>p.isHuman).pieces.length===0&&!![...document.querySelectorAll('.m2-counter-actions button')].find(b=>!b.disabled&&b.textContent.includes('本季保证金首免'))`);
  await click('接受反条件，成交');await check('首免真实签约且不扣匹斯并记录本季次数',`(${season}).players.find(p=>p.isHuman).pieces.length===0&&(${season}).background.brokerWaiverUsed===true&&(${season}).m2.negotiations.find(r=>r.id==='qa32-broker-pending').state==='signed'&&(${season}).m2.pendingNegotiationId===null&&!!(${season}).m2.playerSquad`);
  await screenshot('broker-waiver-signed');await reload();await check('保证金首免刷新后仍已消耗且契约保留',`(${season}).background.brokerWaiverUsed===true&&(${season}).players.find(p=>p.isHuman).pieces.length===0&&(${season}).m2.negotiations.find(r=>r.id==='qa32-broker-pending').state==='signed'&&!!(${season}).m2.playerSquad`);

  for(const [fixture,kind,receipt]of [[fixtures.normal,'NORMAL','连带担保已核销'],[fixtures.truth,'TRUE','OBSERVATION UNIT // MIRROR — OFFLINE']]){
    await load(fixture);await wait('!!document.querySelector(".v32-ending-book")');await check(`${kind}同款尾声保留三层CG与清算结果`,`document.querySelectorAll('.presentation-ending-layer').length===3&&document.querySelector('.v32-ending-book').textContent.includes(${JSON.stringify(receipt)})&&document.querySelector('.v32-ending-book').textContent.includes('17')`);
    await pause(1200);await check(`${kind}尾声不自动推进`,`document.querySelector('.v32-ending-book').dataset.endingPage==='0'`);
    await layout(`${kind.toLowerCase()}-ending1`,1280,720);await layout(`${kind.toLowerCase()}-ending1`,390,844);await layout(`${kind.toLowerCase()}-ending1`,320,740);await key('ArrowRight');await reload();await wait('!!document.querySelector(".v32-ending-book")');await check(`${kind}尾声页码刷新保留`,`document.querySelector('.v32-ending-book').dataset.endingPage==='1'`);await layout(`${kind.toLowerCase()}-ending2`,1280,720);await layout(`${kind.toLowerCase()}-ending2`,390,844);await layout(`${kind.toLowerCase()}-ending2`,320,740);
    await key(' ');await layout(`${kind.toLowerCase()}-ending3`,1280,720);await layout(`${kind.toLowerCase()}-ending3`,390,844);await layout(`${kind.toLowerCase()}-ending3`,320,740);await press('.v32-ending-book .v32-next');await check(`${kind}尾声结束后原战报与新周目入口仍完整`,`!document.querySelector('.v32-ending-book')&&!!document.querySelector('.new-cycle-button')&&(${season}).ending===${JSON.stringify(kind)}`);
  }
  await load(fixtures.truth);await wait('!!document.querySelector(".v32-ending-book")');await click('跳过');await check('跳过尾声安全抵达结算而不重置档案或构筑',`!document.querySelector('.v32-ending-book')&&(${season}).ending==='TRUE'&&(${season}).background.id==='forensic_auditor'`);
  await menu();await click('黑箱档案与图鉴');await click('参赛者档案');await wait('!!document.querySelector(".m2-dossier-file")');
  await check('主菜单参赛者档案统一陈砚审计员与240万担保身份',`(()=>{const file=document.querySelector('.m2-dossier-file'),text=file.textContent;return file.querySelector('h2').textContent.includes('陈砚')&&text.includes('审计')&&text.includes('240')&&text.includes('#07')&&!/陈默|医生|医疗事故/.test(document.querySelector('.v2-collection').textContent);})()`);
  await layout('protagonist-collection',1280,720);await layout('protagonist-collection',390,844);await layout('protagonist-collection',320,740);
  report.consoleErrors=browser.errors;report.ok=report.checks.every(c=>c.status==='通过')&&report.layouts.every(l=>!l.issues.length)&&!browser.errors.length;
}catch(error){report.ok=false;report.failure=String(error.stack??error);console.error(report.failure);if(browser){report.consoleErrors=browser.errors;try{report.failureDom=await browser.ev('document.body.innerText.slice(-1800)');}catch{}}}
finally{writeFileSync(new URL('story.json',root),JSON.stringify(report,null,2));writeFileSync(new URL('story.md',root),['# v3.2.0 档案袋与三页漫画无头验收','',...report.checks.map(c=>`- ${c.name}：${c.status}`),'',...report.layouts.map(l=>`- ${l.name} ${l.width}×${l.height}：${l.issues.length?l.issues.join('; '):'通过'}`),'',`控制台错误：${report.consoleErrors.length}`,report.failure??''].join('\n'));browser?.close();console.log(JSON.stringify({checks:report.checks.length,layouts:report.layouts.length,ok:report.ok,consoleErrors:report.consoleErrors.length}));if(!report.ok)process.exitCode=1;}
