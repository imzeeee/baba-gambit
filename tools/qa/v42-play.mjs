import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {headlessClient,pause} from './headless-client.mjs';
import {inspectBattleLayout} from './battle-layout.mjs';

const root=new URL('../../artifacts/v4.2-qa/',import.meta.url),base=process.env.QA_BASE_URL??'http://127.0.0.1:5173/';mkdirSync(root,{recursive:true});
const fixtures=JSON.parse(readFileSync(new URL('fixtures.json',root),'utf8'));
const sizes=[[1280,720],[1280,800],[1440,900],[320,844],[390,844]],onlyView=process.argv.find(a=>a.startsWith('--viewport='))?.slice(11);
const interactionsOnly=process.argv.includes('--interactions-only');
const report={version:'4.2.0',headless:true,isolatedStorage:true,scope:'Real new-season opening, official narrative checkpoints, isolated debug/archive/arena inspection; not natural full-season/60-game play.',checks:[],layouts:[],scenes:[],failures:[],consoleErrors:[]};
const saveKey='black-box-protocol-saves-v2',snapshot="JSON.parse(localStorage.getItem('"+saveKey+"')).slots.autosave.snapshot",j=JSON.stringify;

/** Actual text ranges are checked against clipping ancestors; explicit local scrolling is legal. */
function inspectColdroom(){
  const issues=[],doc=document.documentElement,desktop=innerWidth>=1000;
  if(doc.scrollWidth>innerWidth)issues.push('document horizontal overflow '+doc.scrollWidth+'/'+innerWidth);
  if(desktop&&doc.scrollHeight>innerHeight)issues.push('document vertical scroll '+doc.scrollHeight+'/'+innerHeight);
  const scope=document.querySelector('.potato-story-overlay,.coldroom-preview')??document.querySelector('[data-title-modal] .coldroom-archive')??document.querySelector('.v32-dossier-desk')??document.querySelector('.v33-title-screen,.v2-practice-menu,.v40-arena-config');
  if(!scope)return {width:innerWidth,height:innerHeight,document:{height:doc.scrollHeight,width:doc.scrollWidth},issues:['Coldroom inspected surface missing']};
  let htmlTextCount=0,svgTextCount=0,hitTestCount=0;
  const visible=n=>n.getClientRects().length&&getComputedStyle(n).visibility!=='hidden'&&!n.closest('[hidden]');
  const outside=(r,b,axis)=>axis==='x'?r.left<b.left-1||r.right>b.right+1:r.top<b.top-1||r.bottom>b.bottom+1;
  for(const n of [scope,...scope.querySelectorAll('*')]){
    if(!visible(n))continue;const r=n.getBoundingClientRect(),style=getComputedStyle(n);
    if(n.namespaceURI==='http://www.w3.org/1999/xhtml'){
      const texts=[...n.childNodes].filter(t=>t.nodeType===3&&t.textContent.trim());
      if(texts.length&&(/hidden|clip/.test(style.overflowX)&&n.scrollWidth>n.clientWidth+1||/hidden|clip/.test(style.overflowY)&&n.scrollHeight>n.clientHeight+1))issues.push('clipped HTML '+n.textContent.trim().slice(0,55));
      for(const t of texts){
        htmlTextCount++;const range=document.createRange();range.selectNodeContents(t);
        for(const rect of range.getClientRects())for(let p=n;p&&scope.contains(p);p=p.parentElement){
          const boundary=p.getBoundingClientRect(),cs=getComputedStyle(p);
          if(/hidden|clip/.test(cs.overflowX)&&outside(rect,boundary,'x')||/hidden|clip/.test(cs.overflowY)&&outside(rect,boundary,'y')){issues.push('text outside clipped parent '+t.textContent.trim().slice(0,55));break;}
        }
      }
      if(n.tagName==='BUTTON'&&!n.disabled&&r.width&&r.height&&r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight){const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);hitTestCount++;if(!hit||!n.contains(hit))issues.push('blocked button '+n.textContent.trim().slice(0,35));}
    }else if(n.tagName.toLowerCase()==='text'){
      svgTextCount++;const boundary=n.ownerSVGElement?.getBoundingClientRect();if(boundary&&(outside(r,boundary,'x')||outside(r,boundary,'y')))issues.push('clipped SVG '+n.textContent.trim().slice(0,35));
    }
  }
  return {width:innerWidth,height:innerHeight,document:{height:doc.scrollHeight,width:doc.scrollWidth},audited:{htmlTextCount,svgTextCount,hitTestCount},issues:[...new Set(issues)]};
}
let b;
try{
  b=await headlessClient(root,Number(process.env.QA_PORT??10042));const{ev,send,wait,press,click,key,viewport,screenshot}=b;
  const exists=s=>ev('!!document.querySelector('+j(s)+')');
  const check=async(name,expression)=>{const ok=Boolean(await ev(expression));report.checks.push({name,ok});if(!ok)throw Error(name);};
  const audit=async name=>{await pause(100);const layout=await ev('('+inspectColdroom.toString()+')()');report.layouts.push({name,...layout});if(layout.issues.length){await screenshot(name+'-layout-failure');throw Error(layout.issues.join('; '));}};
  const auditBattle=async name=>{await pause(100);const layout=await ev('('+inspectBattleLayout.toString()+')()');report.layouts.push({name,...layout});if(layout.issues.length){await screenshot(name+'-layout-failure');throw Error(layout.issues.join('; '));}};
  const manualFingerprint=()=>ev("JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem('"+saveKey+"')).slots).filter(([id])=>id!=='autosave')))");
  const inject=async data=>{await send('Page.navigate',{url:base});await wait('!!document.querySelector(".v33-title-screen")');await ev('(()=>{localStorage.clear();for(const[k,v]of Object.entries('+j(data)+'))localStorage.setItem(k,v);})()');await send('Page.reload');await wait('!!document.querySelector(".v33-title-screen")');};
  const advance=async()=>{await press('[data-potato-next]');await pause(65);};
  const drain=async(label,expected,doAudit=true)=>{
    const seen=[];let steps=0;
    while(await exists('[data-potato-scene]')&&steps++<50){
      const id=await ev('document.querySelector("[data-potato-scene]").dataset.potatoScene');
      if(seen.at(-1)!==id){seen.push(id);await screenshot(label+'-'+id);if(doAudit)await audit(label+'-'+id);}
      if(id==='ending_dealer'&&await ev('document.querySelector(".potato-story-text p").textContent==="The End?"'))await check(label+'The End?黑屏终句可见','document.querySelector(".potato-story-text p").getBoundingClientRect().height>0&&document.querySelector(".potato-story-overlay").classList.contains("is-end-card")');
      await advance();
    }
    if(await exists('[data-potato-scene]'))throw Error('Narrative did not finish in 50 real button clicks');
    const ok=j(seen)===j(expected);report.checks.push({name:label+'按顺序显示全部场景',ok});if(!ok)throw Error('Expected '+expected+', got '+seen);
    report.scenes.push({label,seen,steps});return seen;
  };
  const toggleDebug=async()=>{for(const type of ['keyDown','keyUp'])await send('Input.dispatchKeyEvent',{type,key:'D',code:'KeyD',windowsVirtualKeyCode:68,modifiers:9});};
  async function checkpoints(w,h){
    await viewport(w,h);
    for(const f of fixtures){const label=f.id+'-'+w+'x'+h;try{
      await inject(f.data);const manuals=await manualFingerprint();await press('[data-title-action="continue"]');await wait('!!document.querySelector("[data-potato-scene]")');
      await check(label+'土豆阶段',"Number(document.querySelector('[data-potato-scene]').dataset.potatoStage)==="+f.stage);
      await check(label+'冷光变量',"Math.abs(parseFloat(getComputedStyle(document.querySelector('.coldroom-shell')).getPropertyValue('--cold-light-level'))-"+(1-f.aliveCount/8)+")<0.0001");
      if(f.id==='final_eve')await check(label+'真实最后对手SVG','!!document.querySelector('+j('[data-potato-scene] svg [data-food-number="'+f.finalOpponentNumber+'"]')+')');
      if(f.id==='first_blood')await check(label+'真实遗言写入回执记录','('+snapshot+').season.log.some(line=>line.includes("正在送往风味处理")&&line.includes('+j(f.farewell?.split(' · ')[0]??'')+'))');
      if(f.id==='prologue'){
        await advance();await pause(300);const cursor=await ev('JSON.stringify(('+snapshot+').season.storyState)');
        await send('Page.reload');await wait('!!document.querySelector(".v33-title-screen")');await press('[data-title-action="continue"]');await wait('!!document.querySelector("[data-potato-scene]")');
        await check(label+'刷新剧情句序原样恢复','JSON.stringify(('+snapshot+').season.storyState)==='+j(cursor)+'&&document.querySelector(".potato-story-overlay footer span").textContent.includes("2/")');
      }
      await drain(label,f.expectedScenes);await check(label+'三个手动槽指纹不变',j(await manualFingerprint())+'==='+j(manuals));
    }catch(error){report.failures.push({name:label,error:String(error.stack??error),dom:await ev('document.body.innerText.slice(-2500)').catch(()=>null)});await screenshot(label+'-failure').catch(()=>{});console.error('FAIL',label,error.message);}}
  }
  for(const[w,h]of (interactionsOnly?[]:sizes.filter(([w,h])=>!onlyView||onlyView===w+'x'+h)))await checkpoints(w,h);
  if(!onlyView){
    await viewport(1280,800);await inject(fixtures[0].data);for(let i=0;i<5;i++)await press('.v33-title-version');await wait('!!document.querySelector(".global-debug-backdrop")');await check('真实版本号五连击唤出控制台','!!document.querySelector("[data-debug-potato]")');await press('.global-debug-close');await press('[data-title-action="new"]');await wait('!!document.querySelector(".v32-dossier-desk")');await audit('real-new-dossier');
    await press('.v32-dossier-footer .v32-paper-button:not(.secondary)');await wait('!!document.querySelector("[data-potato-scene]")');
    await drain('real-new-season',['prologue_fall','prologue_coldroom']);
    await toggleDebug();await wait('!!document.querySelector("[data-debug-potato]")');
    for(const node of ['prologue','first_blood','mid_pressure','final_eve','victory','eliminated']){
      const allSlots=await ev('localStorage.getItem('+j(saveKey)+')');const manual=await manualFingerprint();await press('[data-debug-potato="'+node+'"]');await wait('!!document.querySelector("[data-potato-scene]")');
      const f=fixtures.find(f=>f.id===node);await drain('debug-'+node,f.expectedScenes);await check('debug-'+node+'手动槽隔离',j(await manualFingerprint())+'==='+j(manual));await check('debug-'+node+'自动槽与手动槽逐字节隔离','localStorage.getItem('+j(saveKey)+')==='+j(allSlots));
      await toggleDebug();await wait('!!document.querySelector("[data-debug-potato]")');
    }
    for(const stage of [0,1,2]){
      await press('[data-debug-potato-stage="'+stage+'"]');await wait('!!document.querySelector(".coldroom-preview")');
      await check('调试阶段'+stage+'立绘',"document.querySelector('.coldroom-preview [data-potato-stage]').dataset.potatoStage==='"+stage+"'");
      await audit('debug-potato-stage-'+stage);await press('.coldroom-preview button');await toggleDebug();await wait('!!document.querySelector("[data-debug-potato]")');
    }
    await press('.global-debug-close');
    await inject(fixtures.find(f=>f.id==='victory').data);await press('[data-title-action="archives"]');await wait('!!document.querySelector(".v33-case-archive")');
    await click('冷库剧情档案');await wait('!!document.querySelector(".coldroom-archive")');await check('档案六幕章','document.querySelectorAll("[data-food-chapter]").length===6');await audit('archive-story');
    await click('冷库食材名录');await check('食材名录16+1全员','document.querySelectorAll("[data-food-record]").length===17');await audit('archive-foods');await screenshot('archive-foods');
    for(const[w,h]of sizes){
      await viewport(w,h);await inject(fixtures.find(f=>f.id==='victory').data);await press('[data-title-action="archives"]');await wait('!!document.querySelector(".coldroom-archive")');await audit('archive-story-'+w+'x'+h);await click('冷库食材名录');await check('archive-'+w+'x'+h+'完整17食材','document.querySelectorAll("[data-food-record]").length===17');await audit('archive-foods-'+w+'x'+h);
      await viewport(w,h);await inject(fixtures[0].data);await press('[data-title-action="modes"]');await click('全游戏练习室');await wait('!!document.querySelector(".food-opponent-picker")');
      await press('.food-opponent-picker summary');await press('.food-opponent-grid [aria-label="点将霜降和牛"]');
      await check('practice-'+w+'x'+h+'点将已选',"!!document.querySelector('.food-opponent-grid [aria-label=\"点将霜降和牛\"][aria-pressed=\"true\"]')");
      await click('确认点将');await click('练习《盲注竞拍》');await wait('!!document.querySelector(".battle-frame")');
      await check('practice-'+w+'x'+h+'指定食材入局且无剧情',"!!document.querySelector('.battle-frame [data-food-number=\"01\"]')&&!document.querySelector('[data-potato-scene]')");
      await auditBattle('practice-picked-'+w+'x'+h);
      await inject(fixtures[0].data);await press('[data-title-action="modes"]');await click('自定义擂台');await wait('!!document.querySelector(".food-opponent-picker")');
      await press('.food-opponent-picker summary');await press('.food-opponent-grid [aria-label="点将金枕榴莲"]');await click('确认点将');await press('[data-arena-game="blindAuction"]');await click('开始自定义擂台');await wait('!!document.querySelector(".battle-frame")');
      await check('arena-'+w+'x'+h+'指定食材入局且无剧情',"!!document.querySelector('.battle-frame [data-food-number=\"13\"]')&&!document.querySelector('[data-potato-scene]')");
      await auditBattle('arena-picked-'+w+'x'+h);
    }
  }
  report.consoleErrors=[...b.errors];
}catch(error){if(b)await b.screenshot('suite-failure').catch(()=>{});report.failures.push({name:'suite',error:String(error.stack??error)});}
finally{
  if(b){report.consoleErrors=[...b.errors];b.close();}
  report.ok=!report.failures.length&&!report.consoleErrors.length&&report.checks.every(c=>c.ok)&&report.layouts.every(l=>!l.issues.length);
  writeFileSync(new URL(interactionsOnly?'play-interactions.json':onlyView?'play-report-'+onlyView+'.json':'play-report.json',root),j(report,null,2));
  console.log(j({ok:report.ok,checks:report.checks.length,layouts:report.layouts.length,scenes:report.scenes.length,failures:report.failures.length,consoleErrors:report.consoleErrors.length}));if(!report.ok)process.exitCode=1;
}
