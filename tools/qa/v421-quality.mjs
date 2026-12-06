import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {headlessClient,pause} from './headless-client.mjs';
import {inspectBattleLayout} from './battle-layout.mjs';

const root=new URL('../../artifacts/v4.2.1-qa/',import.meta.url),base=process.env.QA_BASE_URL??'http://127.0.0.1:5173/';
mkdirSync(root,{recursive:true});
const fixtures=JSON.parse(readFileSync(new URL('quality-fixtures.json',root),'utf8'));
const sizes=[[1280,720],[1280,800],[1440,900],[320,844],[390,844]];
const ids=['forensic_auditor','debt_broker','insolvency_risk'],titles=['高山带泥薯','菜场特价薯','货架磕碰薯'],marks=['mud','price','bruise'];
const saveKey='black-box-protocol-saves-v2',j=JSON.stringify;
const onlyView=process.argv.find(arg=>arg.startsWith('--viewport='))?.slice(11),dossierOnly=process.argv.includes('--dossier-only');
const report={version:'4.2.1',headless:true,isolatedStorage:true,scope:'Real three-origin new-season starts and story skipping; official v4.1/v4.2/legacy-alias manual save loads. Does not claim natural full-season or sixty-game completion.',checks:[],layouts:[],newRuns:[],legacyLoads:[],failures:[],consoleErrors:[]};

/** Explicit reading areas may scroll; hidden/clip ancestors may never cut rendered text. */
function inspectQualityLayout(){
  const doc=document.documentElement,issues=[],desktop=innerWidth>=1000;
  if(doc.scrollWidth>innerWidth)issues.push(`document horizontal overflow ${doc.scrollWidth}/${innerWidth}`);
  if(desktop&&doc.scrollHeight>innerHeight)issues.push(`desktop document vertical scroll ${doc.scrollHeight}/${innerHeight}`);
  const scope=document.querySelector('[data-potato-scene]')??document.querySelector('[data-title-modal]')??document.querySelector('.v32-dossier-desk')??document.querySelector('.m2-social-phase')??document.querySelector('.season-section')??document.querySelector('.v33-title-screen');
  if(!scope)return {width:innerWidth,height:innerHeight,issues:['expected quality surface missing']};
  const visible=node=>{
    if(!node.getClientRects().length||getComputedStyle(node).visibility==='hidden'||node.closest('[hidden]'))return false;
    // Native closed details can retain content layout boxes even though they do not paint.
    for(let parent=node.parentElement;parent&&scope.contains(parent);parent=parent.parentElement)if(parent.tagName==='DETAILS'&&!parent.open&&!parent.querySelector(':scope>summary')?.contains(node))return false;
    return true;
  };
  const outside=(r,b,axis)=>axis==='x'?r.left<b.left-1||r.right>b.right+1:r.top<b.top-1||r.bottom>b.bottom+1;
  let htmlTextCount=0,svgTextCount=0,hitTestCount=0;
  for(const node of [scope,...scope.querySelectorAll('*')]){
    if(!visible(node))continue;
    const rect=node.getBoundingClientRect(),style=getComputedStyle(node);
    if(node.namespaceURI==='http://www.w3.org/1999/xhtml'){
      const texts=[...node.childNodes].filter(text=>text.nodeType===3&&text.textContent.trim());
      if(texts.length&&(/hidden|clip/.test(style.overflowX)&&node.scrollWidth>node.clientWidth+1||/hidden|clip/.test(style.overflowY)&&node.scrollHeight>node.clientHeight+1))issues.push(`clipped HTML ${node.textContent.trim().slice(0,55)}`);
      for(const text of texts){
        htmlTextCount++;const range=document.createRange();range.selectNodeContents(text);
        for(const textRect of range.getClientRects()){
          let readingY=false;
          for(let parent=node;parent&&scope.contains(parent);parent=parent.parentElement){
            const boundary=parent.getBoundingClientRect(),cs=getComputedStyle(parent);
            if(/auto|scroll/.test(cs.overflowY)&&parent.scrollHeight>parent.clientHeight+1)readingY=true;
            if(/hidden|clip/.test(cs.overflowX)&&outside(textRect,boundary,'x')||!readingY&&/hidden|clip/.test(cs.overflowY)&&outside(textRect,boundary,'y')){issues.push(`text outside clipped parent ${text.textContent.trim().slice(0,55)}`);break;}
          }
        }
      }
      if(['BUTTON','SELECT','INPUT'].includes(node.tagName)&&!node.disabled&&rect.width&&rect.height&&rect.left>=0&&rect.right<=innerWidth&&rect.top>=0&&rect.bottom<=innerHeight){
        const hit=document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2);hitTestCount++;
        if(!hit||!node.contains(hit))issues.push(`blocked control ${node.textContent.trim().slice(0,35)||node.ariaLabel}`);
      }
    }else if(node.tagName.toLowerCase()==='text'){
      svgTextCount++;const boundary=node.ownerSVGElement?.getBoundingClientRect();
      if(boundary&&(outside(rect,boundary,'x')||outside(rect,boundary,'y')))issues.push(`clipped SVG text ${node.textContent.trim().slice(0,35)}`);
    }
  }
  return {width:innerWidth,height:innerHeight,surface:scope.className,document:{scrollHeight:doc.scrollHeight,scrollWidth:doc.scrollWidth},audited:{htmlTextCount,svgTextCount,hitTestCount},issues:[...new Set(issues)]};
}

/** The shared table audit focuses on the stage; quality badges live in its top bar. */
function inspectIdentityLayout(selector){
  const node=document.querySelector(selector),issues=[];
  if(!node)return {width:innerWidth,height:innerHeight,issues:['quality badge missing']};
  const rect=node.getBoundingClientRect();
  if(!rect.width||!rect.height||rect.left<0||rect.right>innerWidth+1||rect.top<0||rect.bottom>innerHeight+1)issues.push('quality badge outside viewport');
  const ranges=[rect];
  for(const child of node.querySelectorAll('*')){
    for(const text of child.childNodes)if(text.nodeType===3&&text.textContent.trim()){
      const range=document.createRange();range.selectNodeContents(text);ranges.push(...range.getClientRects());
    }
  }
  for(let parent=node;parent;parent=parent.parentElement){
    const style=getComputedStyle(parent),boundary=parent.getBoundingClientRect();
    if(style.display==='none'||style.visibility==='hidden'||Number(style.opacity)===0)issues.push('quality badge hidden');
    for(const r of ranges){
      if(/hidden|clip/.test(style.overflowX)&&(r.left<boundary.left-1||r.right>boundary.right+1)||/hidden|clip/.test(style.overflowY)&&(r.top<boundary.top-1||r.bottom>boundary.bottom+1))issues.push('quality badge or label clipped');
    }
  }
  const hit=document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2);
  if(!hit||!node.contains(hit))issues.push('quality badge covered');
  return {width:innerWidth,height:innerHeight,surface:'quality-identity',issues:[...new Set(issues)]};
}

let browser;
try{
  browser=await headlessClient(root,Number(process.env.QA_PORT??10421));
  const{ev,send,wait,press,viewport,screenshot}=browser;
  const exists=selector=>ev(`!!document.querySelector(${j(selector)})`);
  const check=async(name,expression)=>{const ok=Boolean(await ev(expression));report.checks.push({name,ok});if(!ok)throw Error(name);};
  const audit=async(name,battle=false)=>{await pause(100);const layout=await ev(`(${(battle?inspectBattleLayout:inspectQualityLayout).toString()})()`);report.layouts.push({name,...layout});if(layout.issues.length){await screenshot(name+'-layout');throw Error(layout.issues.join('; '));}};
  const inject=async data=>{await send('Page.navigate',{url:base});await wait('!!document.querySelector(".v33-title-screen")');await ev(`(()=>{localStorage.clear();for(const[key,value]of Object.entries(${j(data)}))localStorage.setItem(key,value);})()`);await send('Page.reload');await wait('!!document.querySelector(".v33-title-screen")');};
  const currentSnapshot=`JSON.parse(localStorage.getItem(${j(saveKey)})).slots.autosave.snapshot`;
  const manualFingerprint=()=>ev(`JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem(${j(saveKey)})).slots).filter(([id])=>id!=='autosave')))`);
  const fail=async(name,error)=>{report.failures.push({name,error:String(error.stack??error),dom:await ev('document.body.innerText.slice(-2200)').catch(()=>null)});await screenshot(name+'-failure').catch(()=>{});console.error('FAIL',name,error.message);};
  const verifyIdentity=async(label,id,title,scope)=>{
    const selector=`${scope} [data-quality-id="${id}"]`;
    await wait(`!!document.querySelector(${j(selector)})`);
    await check(label+'品相名称与徽标',`(()=>{const node=document.querySelector(${j(selector)});return node.textContent.includes(${j(title)})&&!!node.querySelector('[data-quality-badge]')&&node.getAttribute('aria-description')?.includes('正面能力')&&node.getAttribute('aria-description')?.includes('负面效果');})()`);
    // Narrow screens intentionally retain natural vertical flow; bring the inspected label into view.
    // Desktop labels must already fit the fixed first screen and are never scrolled by this check.
    await ev(`if(innerWidth<1000)document.querySelector(${j(selector)}).scrollIntoView({block:'nearest'})`);await pause(100);
    const layout=await ev(`(${inspectIdentityLayout.toString()})(${j(selector)})`);report.layouts.push({name:label+'-identity',...layout});
    if(layout.issues.length)throw Error(layout.issues.join('; '));
  };
  const enterMain=async(label,id,title)=>{
    await press('[data-social-enter-main],.season-section .stage-button');
    // Let the brief broadcast finish; clicking an auto-expiring skip control races its timer.
    await wait('!!document.querySelector(".battle-frame")&&!document.querySelector(".presentation-cinematic")');
    await verifyIdentity(label,id,title,'.battle-frame');await audit(label+'-battle',true);
  };

  for(const[width,height]of sizes.filter(([w,h])=>!onlyView||onlyView===`${w}x${h}`)){
    await viewport(width,height);
    for(const[index,id]of ids.entries()){
      const label=`new-${id}-${width}x${height}`;
      try{
        await inject(fixtures.settings);await press('[data-title-action="new"]');await wait('!!document.querySelector(".v32-dossier-desk")');
        await check(label+'准确标题与引导',`document.querySelector('.v32-dossier-heading h1').textContent==='入库品相核验 · 选择 NO.09 出身履历'&&document.querySelector('.v32-dossier-heading p').textContent==='滚出塑料袋之前，你原本躺在哪一筐里？'`);
        await check(label+'恰好三个原始品相',`document.querySelectorAll('[data-background-id]').length===3&&[...document.querySelectorAll('.v32-background-card')].every(node=>node.querySelector('svg[data-food-number="09"][data-potato-stage="0"]'))&&new Set([...document.querySelectorAll('.v32-background-card [data-quality-mark]')].map(node=>node.dataset.qualityMark)).size===3`);
        // Verify all three selectors are real controls before accepting this run's origin.
        for(const option of ids){await press(`[data-background-id="${option}"]`);await check(label+'选择-'+option,`document.querySelector('.v32-dossier-desk').dataset.dossierSelected===${j(option)}&&document.querySelector('[data-background-id="${option}"]').getAttribute('aria-pressed')==='true'`);}
        await press(`[data-background-id="${id}"]`);
        await check(label+'选择详情同步',`document.querySelector('.v32-dossier-sheet h2').textContent===${j(titles[index])}&&!!document.querySelector(${j(`.v32-dossier-sheet [data-quality-badge="${marks[index]}"]`)})`);
        await audit(label+'-dossier');await screenshot(label+'-dossier');
        if(dossierOnly)continue;
        await press('.v32-dossier-footer .v32-paper-button:not(.secondary)');await wait('!!document.querySelector("[data-potato-scene]")');
        const seen=[];
        for(const expected of ['prologue_fall','prologue_coldroom']){
          await check(label+'序幕-'+expected,`document.querySelector('[data-potato-scene]').dataset.potatoScene===${j(expected)}`);
          seen.push(expected);await audit(label+'-'+expected);await press('.potato-story-overlay>header button');
        }
        await wait('!document.querySelector("[data-potato-scene]")&&!!document.querySelector("[data-social-enter-main]")');
        await verifyIdentity(label+'-social',id,titles[index],'.m2-social-phase');await audit(label+'-social');
        await check(label+'真实开局保存原ID',`(${currentSnapshot}).season.background.id===${j(id)}&&(${currentSnapshot}).season.players.find(player=>player.isHuman).background.id===${j(id)}`);
        await enterMain(label,id,titles[index]);await screenshot(label+'-battle');
        const record=await ev(`({mainGame:document.querySelector('.battle-title h1,.battle-header h1,.battle-header h2')?.textContent??'',origin:(${currentSnapshot}).season.background.id,rngStep:(${currentSnapshot}).season.rngStep})`);
        await send('Page.reload');await wait('!!document.querySelector(".v33-title-screen")');await press('[data-title-action="continue"]');await wait('!!document.querySelector(".battle-frame")');
        await verifyIdentity(label+'-reload',id,titles[index],'.battle-frame');await audit(label+'-reload',true);
        report.newRuns.push({label,width,height,id,seen,...record,reloaded:true});console.log('PASS',label);
      }catch(error){await fail(label,error);}
    }
    if(dossierOnly)continue;
    for(const family of fixtures.families)for(const slot of family.slots){
      const label=`legacy-${family.family}-${slot.id}-${width}x${height}`;
      try{
        await inject(family.data);const manuals=await manualFingerprint();await press('[data-title-action="saves"]');await wait(`!!document.querySelector(${j('[data-title-modal="saves"]')})`);
        for(const expected of family.slots)await check(label+'留存槽-'+expected.slotId,`(()=>{const node=document.querySelector(${j(`[data-save-slot="${expected.slotId}"] [data-background-id="${expected.id}"]`)});return !!node&&node.textContent.includes(${j(expected.title)});})()`);
        await audit(label+'-slots');
        const source=JSON.parse(family.data[saveKey]).slots[slot.slotId].snapshot.season;
        await press(`[data-save-slot="${slot.slotId}"] .v33-slot-actions button`);
        await wait('!!document.querySelector("[data-social-enter-main]")&&!document.querySelector("[data-title-modal]")');
        await check(label+'旧档不补播序幕','!document.querySelector("[data-potato-scene]")');
        await verifyIdentity(label,slot.id,slot.title,'.m2-social-phase');await audit(label+'-social');
        await check(label+'旧档RNG赛程资源与关系保持',`(()=>{const current=(${currentSnapshot}).season,prior=${j(source)};return current.rngSeed===prior.rngSeed&&current.rngStep===prior.rngStep&&JSON.stringify(current.mainSchedule)===JSON.stringify(prior.mainSchedule)&&current.actionPoints===prior.actionPoints&&JSON.stringify(current.players.map(player=>[player.id,player.pieces,player.tempChips]))===JSON.stringify(prior.players.map(player=>[player.id,player.pieces,player.tempChips]))&&JSON.stringify(current.relationships)===JSON.stringify(prior.relationships)&&JSON.stringify(current.players.find(player=>player.isHuman).background)===JSON.stringify(current.background);})()`);
        if(family.family==='alias')await check(label+'旧动机迁移原映射且无消费标志',`(()=>{const background=(${currentSnapshot}).season.background;return background.id===${j(slot.id)}&&background.active===true&&background.applied===true&&!background.brokerWaiverUsed&&!background.refundUsed&&background.burnMatchIds.length===0;})()`);
        else await check(label+'已消费品相状态不重领',`JSON.stringify((${currentSnapshot}).season.background)===JSON.stringify(${j(source.background)})`);
        await check(label+'三个手动槽逐字节保全',`${j(await manualFingerprint())}===${j(manuals)}`);
        report.legacyLoads.push({label,width,height,family:family.family,id:slot.id,slotId:slot.slotId,alias:family.family==='alias'?slot.alias:undefined,manualSlotsUnchanged:true});console.log('PASS',label);
      }catch(error){await fail(label,error);}
    }
  }
}catch(error){report.failures.push({name:'suite',error:String(error.stack??error)});}
finally{
  if(browser){report.consoleErrors=[...browser.errors];browser.close();}
  report.ok=!report.failures.length&&!report.consoleErrors.length&&report.checks.every(check=>check.ok)&&report.layouts.every(layout=>!layout.issues.length);
  const file=dossierOnly?'quality-dossier-report.json':onlyView?`quality-report-${onlyView}.json`:'quality-report.json';
  writeFileSync(new URL(file,root),j(report,null,2));
  console.log(j({ok:report.ok,checks:report.checks.length,layouts:report.layouts.length,newRuns:report.newRuns.length,legacyLoads:report.legacyLoads.length,failures:report.failures.length,consoleErrors:report.consoleErrors.length}));
  if(!report.ok)process.exitCode=1;
}
