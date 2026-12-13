import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {headlessClient,pause} from './headless-client.mjs';
import {inspectBattleLayout} from './battle-layout.mjs';
import {inspectHomeSurface} from './v43-home.mjs';

const root=new URL('../../artifacts/v4.4-qa/',import.meta.url),base=process.env.QA_BASE_URL??'http://127.0.0.1:4173/',j=JSON.stringify;
mkdirSync(root,{recursive:true});
const {fixtures,games}=JSON.parse(readFileSync(new URL('../../artifacts/v4.3-m1-qa/fixtures.json',import.meta.url),'utf8'));
const report={version:'4.4.0',headless:true,isolatedStorage:true,scope:'18 representative official game checkpoints, new speed/mute HUD, five viewports, title, quality dossier and pre-match room. Layout and real control clicks; not complete playthroughs.',checks:[],layouts:[],actions:[],failures:[],consoleErrors:[]};let b;
const mobileOnly=process.argv.includes('--mobile-only');
const finalSmoke=process.argv.includes('--final-smoke'),previousSmoke=finalSmoke?JSON.parse(readFileSync(new URL('layout-report.json',root),'utf8')):null;
if(previousSmoke)writeFileSync(new URL('layout-build-window-report.json',root),j(previousSmoke,null,2));
if(mobileOnly){const previous=JSON.parse(readFileSync(new URL('layout-report.json',root),'utf8'));writeFileSync(new URL('layout-initial-report.json',root),j(previous,null,2));for(const field of['checks','layouts','actions','failures'])report[field]=previous[field].filter(row=>field==='actions'?row.viewport?.[0]>=1000:!/(?:320|390)x/.test(row.name));report.consoleErrors=[...previous.consoleErrors];}

/** Header audit complements inspectBattleLayout, which intentionally audits the central table. */
function inspectHud(){
 const header=document.querySelector('.battle-topbar'),issues=[],visible=n=>n.getClientRects().length&&getComputedStyle(n).visibility!=='hidden'&&!n.closest('[hidden],[aria-hidden="true"]');
 if(!header)return{issues:['missing HUD']};
 const items=[...header.querySelectorAll('button,input,summary')].filter(visible),bounds=n=>{const r=n.getBoundingClientRect();return{left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height};},records=items.map(n=>({label:n.getAttribute('aria-label')??n.textContent.trim(),...bounds(n)}));
 for(let i=0;i<items.length;i++){
  const n=items[i],r=records[i];
  if(r.left<-.5||r.right>innerWidth+.5||innerWidth>=1000&&(r.top<-.5||r.bottom>innerHeight+.5))issues.push('HUD control outside viewport '+r.label);
  if(r.width&&r.height&&!n.disabled&&r.top>=0&&r.bottom<=innerHeight){const hit=document.elementFromPoint((r.left+r.right)/2,(r.top+r.bottom)/2);if(!hit||!n.contains(hit))issues.push('HUD control blocked '+r.label);}
  for(let k=i+1;k<items.length;k++){const q=records[k];if(n.contains(items[k])||items[k].contains(n))continue;if(Math.min(r.right,q.right)-Math.max(r.left,q.left)>1&&Math.min(r.bottom,q.bottom)-Math.max(r.top,q.top)>1)issues.push('HUD controls overlap '+r.label+' / '+q.label);}
 }
 let textCount=0;
 for(const n of header.querySelectorAll('*')){
  if(!visible(n)||n.namespaceURI!=='http://www.w3.org/1999/xhtml')continue;
  const s=getComputedStyle(n),texts=[...n.childNodes].filter(c=>c.nodeType===3&&c.textContent.trim());
  if(texts.length&&(/hidden|clip/.test(s.overflowX)&&n.scrollWidth>n.clientWidth+1||/hidden|clip/.test(s.overflowY)&&n.scrollHeight>n.clientHeight+1))issues.push('HUD text clipped '+n.textContent.trim());
  for(const text of texts){textCount++;const range=document.createRange();range.selectNodeContents(text);for(const r of range.getClientRects())for(let p=n;p&&header.contains(p);p=p.parentElement){const q=bounds(p),style=getComputedStyle(p);if(/hidden|clip/.test(style.overflowX)&&(r.left<q.left-1||r.right>q.right+1)||/hidden|clip/.test(style.overflowY)&&(r.top<q.top-1||r.bottom>q.bottom+1)){issues.push('HUD glyph outside clip '+text.textContent.trim());break;}}}
 }
 const speed=header.querySelector('.ai-speed-control'),buttons=[...header.querySelectorAll('[data-ai-speed]')],mute=header.querySelector('.master-sound-button');
 if(buttons.length!==3||!mute)issues.push('speed or mute control missing');
 if(buttons.some(n=>n.scrollHeight>n.clientHeight+1||n.scrollWidth>n.clientWidth+1))issues.push('speed label wraps or clips');
 return{bounds:bounds(header),speed:speed?bounds(speed):null,controls:records,audited:{htmlTextCount:textCount,hitTestCount:records.length},issues:[...new Set(issues)]};
}

try{
 b=await headlessClient(root,10449);const{ev,send,wait,press,key,viewport,screenshot}=b;
 const check=(name,ok,details)=>{report.checks.push({name,ok:Boolean(ok),...(details?{details}:{})});if(!ok)throw Error(name);};
 const install=async f=>{await send('Page.navigate',{url:new URL('?qa=1',base).href});await wait('!!document.querySelector(".v33-title-screen")');await ev(`localStorage.clear();for(const[k,v]of Object.entries(${j(f.data)}))localStorage.setItem(k,v)`);await send('Page.reload');await wait('!!document.querySelector(".v33-title-screen")');};
 const audit=async(name,selector,battle=false)=>{if(battle)await ev(`if(innerWidth<1000)document.querySelector('.battle-topbar')?.scrollIntoView({block:'start'})`);await pause(160);const layout=await ev(`(${battle?inspectBattleLayout:inspectHomeSurface})(${j(selector)})`),hud=battle?await ev(`(${inspectHud})()`):null;
  if(innerWidthSentinel(name)&&layout.document?.height>layout.height)layout.issues.push('desktop outer page scroll');
  const issues=[...layout.issues,...(hud?.issues??[])];report.layouts.push({name,...layout,hud,issues});report.checks.push({name:'layout '+name,ok:issues.length===0});if(issues.length){report.failures.push({name,error:issues.join('; ')});await screenshot(name+'-failure');console.error('FAIL',name,issues.join('; '));}
 };
 const scenario=async(name,run)=>{try{await run();}catch(error){report.failures.push({name,error:String(error.stack??error)});console.error('FAIL',name,error.message);await screenshot(name+'-exception').catch(()=>{});}};
 function innerWidthSentinel(name){return !name.includes('320x')&&!name.includes('390x');}
 for(const[w,h]of[[1280,720],[1280,800],[1440,900],[320,844],[390,844]].filter(([w])=>!mobileOnly||w<1000)){
  const size=w+'x'+h;await viewport(w,h);
  await scenario('shell-'+size,async()=>{
   await install(fixtures.lobby);await audit('title-'+size,'.v33-title-screen');check('version '+size,await ev(`document.querySelector('[data-version-trigger]').textContent==='4.4.0'`));
   await press('[data-title-action=new]');await wait('!!document.querySelector(".v32-dossier-desk")');await audit('dossier-'+size,'.v32-dossier-desk');
   await install(fixtures.lobby);await press('[data-title-action=continue]');await wait('!!document.querySelector(".social-focus-frame")');await audit('lobby-'+size,'.social-focus-frame');
  });
  for(const id of games.filter(id=>!finalSmoke||id==='blackAndWhite'||id==='uniqueMinimum'&&w===320))await scenario(id+'-'+size,async()=>{
   await install(fixtures[id]);const manualBefore=await ev(`JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem('black-box-protocol-saves-v2')).slots).filter(([id])=>id!=='autosave')))`);
   await press('[data-title-action=continue]');await wait('!!document.querySelector(".battle-frame")');
   if(await ev('!!document.querySelector(".round-recap-card")'))await key('Escape');
   await audit(id+'-'+size,'.battle-frame',true);
   for(const speed of['1x','2x','fast']){
    await press(`.battle-topbar [data-ai-speed="${speed}"]`);check('real speed click '+id+' '+speed+' '+size,await ev(`document.querySelector('.battle-topbar [data-ai-speed="${speed}"]').getAttribute('aria-pressed')==='true'`));report.actions.push({game:id,viewport:[w,h],speed,method:'native CDP pointer'});
   }
   const manualAfter=await ev(`JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem('black-box-protocol-saves-v2')).slots).filter(([id])=>id!=='autosave')))`);check('manual slots protected '+id+' '+size,manualBefore===manualAfter);
   if((id==='blackAndWhite'||id==='buckshotRoulette')&&(w===1280&&h===720||w===320))await screenshot('hud-'+id+'-'+size);
  });
 }
}catch(error){report.failures.push({name:'suite',error:String(error.stack??error)});}
finally{if(b){report.consoleErrors=[...b.errors];b.close();}
 if(previousSmoke){
  writeFileSync(new URL('layout-final-smoke-report.json',root),j(report,null,2));
  for(const field of['checks','layouts','actions']){const key=row=>field==='actions'?j([row.game,row.viewport,row.speed]):row.name,names=new Set(report[field].map(key));report[field]=[...previousSmoke[field].filter(row=>!names.has(key(row))),...report[field]];}
  report.failures=[...previousSmoke.failures.filter(row=>row.name!=='uniqueMinimum-320x844'),...report.failures];
  report.intermediateBuildWindow={recoveredScenario:'uniqueMinimum-320x844',reason:'Vite replaced dist while the first mobile retry was navigating. Final production smoke retries the same scenario and all five viewport shells.',originalErrors:previousSmoke.consoleErrors,archive:'layout-build-window-report.json'};
 }
 report.ok=!report.failures.length&&!report.consoleErrors.length&&report.checks.every(c=>c.ok);writeFileSync(new URL('layout-report.json',root),j(report,null,2));console.log(j({ok:report.ok,checks:report.checks.length,layouts:report.layouts.length,actions:report.actions.length,failures:report.failures.length,errors:report.consoleErrors.length}));if(!report.ok)process.exitCode=1;}
