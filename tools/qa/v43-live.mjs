import{readFileSync,writeFileSync}from'node:fs';
import{headlessClient,pause}from'./headless-client.mjs';
const root=new URL('../../artifacts/v4.3-qa/',import.meta.url),base=process.env.QA_BASE_URL??'http://127.0.0.1:4173/',j=JSON.stringify;
const{fixtures}=JSON.parse(readFileSync(new URL('../../artifacts/v4.3-m1-qa/fixtures.json',import.meta.url),'utf8'));
const report={version:'4.3.0',headless:true,isolatedStorage:true,checks:[],layouts:[],actions:[],failures:[],consoleErrors:[]};let b;
try{
 b=await headlessClient(root,10436);const{ev,send,wait,press,click,key,viewport,screenshot}=b;
 const check=async(name,expr)=>{const ok=Boolean(await ev(expr));report.checks.push({name,ok});if(!ok)throw Error(name);};
 const inject=async f=>{await send('Page.navigate',{url:base});await wait('!!document.querySelector(".v33-title-screen")');await ev(`localStorage.clear();for(const[k,v]of Object.entries(${j(f.data)}))localStorage.setItem(k,v)`);await send('Page.reload');await wait('!!document.querySelector(".v33-title-screen")');await press('[data-title-action=continue]');};
 const manuals=()=>ev(`JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem('black-box-protocol-saves-v2')).slots).filter(([id])=>id!=='autosave')))`);
 await viewport(1280,720);await inject(fixtures.blindAuction);await wait('!!document.querySelector(".battle-frame")');const before=await manuals();
 await check('real table uses printed opponents',`document.querySelectorAll('.battle-seat .food-portrait[data-riso-art=portrait]').length===document.querySelectorAll('.battle-seat').length`);
 await click('公开表态，进入暗拍');await click('出价 0');await click('锁定暗标，等待揭晓');report.actions.push({game:'blindAuction',action:'declare, publicly reveal sealed zero bid'});await pause(200);if(await ev('!!document.querySelector(".reveal-curtain")'))await key('Escape');
 await wait('!!document.querySelector(".round-recap-bar")');await pause(150);
 await check('public round winner gets smug or current public danger expression',`[...document.querySelectorAll('.battle-seat[data-recap-winner=true] .food-portrait')].every(n=>['smug','panic'].includes(n.dataset.foodMood))&&document.querySelectorAll('.battle-seat[data-recap-winner=true]').length>0`);
 await check('a real public winner smiles after settlement',`!!document.querySelector('.battle-seat[data-recap-winner=true] .food-portrait[data-food-mood=smug]')`);await screenshot('live-public-round-win');
 if(await ev('!!document.querySelector(".round-recap-card")'))await key('Escape');
 const cues=await ev(`[...document.querySelectorAll('.battle-seat')].map(n=>({name:n.querySelector('b').textContent,mood:n.querySelector('.food-portrait').dataset.foodMood,winner:n.dataset.recapWinner}))`);report.actions.push({game:'blindAuction',publicPortraits:cues});
 await check('round did not modify manual slots',`${j(before)}===${j(await manuals())}`);
 await send('Page.reload');await wait('!!document.querySelector(".v33-title-screen")');await press('[data-title-action=continue]');await wait('!!document.querySelector(".battle-frame")');
 await check('refresh restores public winner expression',`!!document.querySelector('.battle-seat[data-recap-winner=true] .food-portrait[data-food-mood=smug]')`);
 await inject(fixtures['death-choice']);await wait('!!document.querySelector(".death-game-selection")');
 await check('public knockout nomination renders threatened food faces',`document.querySelectorAll('.phase-focus-player-list .food-portrait[data-food-mood=panic]').length===2`);await screenshot('live-nominated-foods');
}catch(error){report.failures.push({name:'live-expression',error:String(error.stack??error)});if(b)await b.screenshot('live-expression-failure').catch(()=>{});}
finally{if(b){report.consoleErrors=[...b.errors];b.close();}report.ok=!report.failures.length&&!report.consoleErrors.length&&report.checks.every(c=>c.ok);writeFileSync(new URL('live-browser-report.json',root),j(report,null,2));console.log(j(report));if(!report.ok)process.exitCode=1;}
