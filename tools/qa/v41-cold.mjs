import {mkdirSync,writeFileSync} from 'node:fs';
import {headlessClient,pause} from './headless-client.mjs';
const root=new URL('../../artifacts/v4.1-qa/',import.meta.url);mkdirSync(root,{recursive:true});let b;
try{
 b=await headlessClient(root,9990);await b.send('Network.enable');await b.send('Page.navigate',{url:process.env.QA_BASE_URL??'http://127.0.0.1:4177/'});await b.wait('!!document.querySelector(".v33-title-screen")');await pause(500);
 const files=await b.ev(`performance.getEntriesByType('resource').map(r=>r.name)`),eager=files.filter(name=>/\/(?:cfr-(?:eCard|onePoker|indianPoker|doubleSidedPoker|blackAndWhite|blackWhite2|choiceHoldem|zeroNim|gradation|dotty)|ismcts-(?:buckshotRoulette|liarsDeck|hitStay|sniperPoker|choicePoker|airPoker|roulette24|pointRoulette))-[^/]+\.js/.test(name));
 const report={headless:true,isolatedStorage:true,ok:eager.length===0&&!b.errors.length,loadedResources:files.length,eager,consoleErrors:b.errors};writeFileSync(new URL('cold-report.json',root),JSON.stringify(report,null,2));console.log(JSON.stringify(report));if(!report.ok)process.exitCode=1;
}finally{b?.close();}
