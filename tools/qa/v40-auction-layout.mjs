import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {inspectBattleLayout} from './battle-layout.mjs';
import {headlessClient,pause} from './headless-client.mjs';
const root=new URL('../../artifacts/v4.0-m1-qa/',import.meta.url),base=process.env.QA_BASE_URL??'http://127.0.0.1:4177/';
mkdirSync(root,{recursive:true});
const fixture=JSON.parse(readFileSync(new URL('../v3.4.1-qa/fixtures.json',root),'utf8')).find(f=>f.id==='blindAuction');
const inject=process.argv.includes('--inject-latest'),sizes=[[1280,720],[1280,800],[1440,900],[320,844],[390,844]];
const report={gameId:'blindAuction',isolatedStorage:true,headless:true,cssInjected:inject,layouts:[],failures:[],consoleErrors:[]};let browser;
try{
 browser=await headlessClient(root,Number(process.env.QA_PORT??9270));const b=browser;
 await b.viewport(1280,800);await b.send('Page.navigate',{url:base});await b.wait('!!document.querySelector(".v33-title-screen")');
 await b.ev(`(()=>{localStorage.clear();for(const[k,v]of Object.entries(${JSON.stringify(fixture.data)}))localStorage.setItem(k,v)})()`);
 await b.send('Page.reload');await b.wait('!!document.querySelector(".v33-title-screen")');await b.press('[data-title-action=continue]');await b.wait('!!document.querySelector(".battle-frame")');await pause(200);
 if(await b.ev('!!document.querySelector("[data-testid=round-recap-overlay]")'))await b.key('Escape');
 if(inject)await b.ev(`(()=>{const s=document.createElement('style');s.textContent=${JSON.stringify(readFileSync(new URL('../../src/minigames/blindAuction/auction.css',import.meta.url),'utf8'))};document.head.append(s)})()`);
 for(const phase of ['ROUND_RESULT','DECLARE','BIDDING']){
  if(phase==='DECLARE'){await b.viewport(1280,720);await b.press('[data-round-continue]');}
  if(phase==='BIDDING'){await b.viewport(1280,720);await b.click('公开表态，进入暗拍');}
  for(const[w,h]of sizes){
   await b.viewport(w,h);await b.ev('window.scrollTo(0,0)');await pause(100);const info=await b.ev(`(${inspectBattleLayout.toString()})()`);
   report.layouts.push({phase,...info});console.log(`${phase} ${w}x${h} ${info.issues.length?'FAIL '+info.issues.join('; '):'PASS'}`);
   if(info.issues.length||w===1280&&h===720)await b.screenshot(`auction-${phase}-${w}x${h}${inject?'-injected':''}`);
  }
 }
 report.consoleErrors=[...b.errors];
}catch(error){report.failures.push(String(error.stack??error));}
finally{
 browser?.close();report.ok=!report.failures.length&&!report.consoleErrors.length&&!report.layouts.some(l=>l.issues.length);
 writeFileSync(new URL(`auction-layout-report${inject?'-injected':''}.json`,root),JSON.stringify(report,null,2));
 console.log(JSON.stringify({ok:report.ok,layouts:report.layouts.length,failures:report.failures.length,consoleErrors:report.consoleErrors.length}));if(!report.ok)process.exitCode=1;
}
