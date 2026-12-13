import{mkdirSync,writeFileSync}from'node:fs';
import{headlessClient,pause}from'./headless-client.mjs';
import{inspectHomeSurface}from'./v43-home.mjs';
const root=new URL('../../artifacts/v4.4-qa/',import.meta.url),base=process.env.QA_PWA_BASE_URL??'http://127.0.0.1:4194/baba-gambit/',j=JSON.stringify;
mkdirSync(root,{recursive:true});
const report={version:'4.4.0',headless:true,isolatedStorage:true,base,scope:'A synthetic deferred beforeinstallprompt exercises real UI and click handling, without opening an OS install dialog or claiming an actual installed application. Browser installability is separately read from CDP.',checks:[],layouts:[],failures:[],consoleErrors:[]};let b;
function inspectInstall(){
 const controls=[...document.querySelectorAll('.v33-title-tools button,.v33-title-tools summary')].filter(n=>n.getClientRects().length&&!n.closest('details:not([open]) :not(summary)'));
 const bounds=n=>{const r=n.getBoundingClientRect();return{left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height};},rects=controls.map(n=>({label:n.getAttribute('aria-label')??n.textContent.trim(),...bounds(n)})),issues=[];
 for(let i=0;i<controls.length;i++){
  const n=controls[i],r=rects[i];if(r.left<0||r.top<0||r.right>innerWidth||r.bottom>innerHeight)issues.push('control out of viewport '+r.label);
  const hit=document.elementFromPoint((r.left+r.right)/2,(r.top+r.bottom)/2);if(!hit||!n.contains(hit))issues.push('control blocked '+r.label);
  for(let k=i+1;k<controls.length;k++){const q=rects[k];if(Math.min(r.right,q.right)-Math.max(r.left,q.left)>1&&Math.min(r.bottom,q.bottom)-Math.max(r.top,q.top)>1)issues.push('controls overlap '+r.label+'/'+q.label);}
 }
 const install=document.querySelector('.v33-title-tools [data-pwa-install]');if(!install)issues.push('missing title install CTA');
 const tools=document.querySelector('.v33-title-tools'),brand=document.querySelector('.v33-title-brand');if(tools&&brand){const a=bounds(tools),q=bounds(brand);if(Math.min(a.right,q.right)-Math.max(a.left,q.left)>1&&Math.min(a.bottom,q.bottom)-Math.max(a.top,q.top)>1)issues.push('title tools overlap brand');}
 return{controls:rects,issues};
}
try{
 b=await headlessClient(new URL('install-browser/',root),10453);const{ev,send,wait,press,viewport,screenshot}=b;
 // The real Chrome event may arrive after our deterministic synthetic one. Keep
 // this UI test from ever opening the native/OS prompt or replacing the mock.
 // Installation eligibility is independently queried below, not inferred here.
 await send('Page.addScriptToEvaluateOnNewDocument',{source:`window.addEventListener('beforeinstallprompt',event=>{if(event.isTrusted){event.preventDefault();event.stopImmediatePropagation();window.__nativeInstallEvents=(window.__nativeInstallEvents??0)+1;}},true);`});
 const check=(name,ok)=>{report.checks.push({name,ok:Boolean(ok)});if(!ok)throw Error(name);};
 const mock=async()=>{await ev(`(()=>{window.__installCalls=0;const e=new Event('beforeinstallprompt',{cancelable:true});Object.assign(e,{prompt:async()=>{window.__installCalls++;},userChoice:Promise.resolve({outcome:'accepted',platform:'web'})});window.dispatchEvent(e);window.__installPrevented=e.defaultPrevented;})()`);await wait('!!document.querySelector(".v33-title-tools [data-pwa-install]")');};
 for(const[w,h]of[[1280,720],[1280,800],[1440,900],[320,844],[390,844]]){
  const size=w+'x'+h;await viewport(w,h);await send('Page.navigate',{url:new URL('?qaPwa=1',base).href});await wait('!!document.querySelector(".v33-title-screen")');await wait('!!navigator.serviceWorker.controller');
  if(!report.installability)try{report.installability=await send('Page.getInstallabilityErrors');}catch(error){report.installability={unsupportedDiagnostic:String(error.message??error)};}
  await mock();check('deferred event suppressed browser automatic prompt '+size,await ev('window.__installPrevented===true&&window.__installCalls===0'));
  const home=await ev(`(${inspectHomeSurface})()`),install=await ev(`(${inspectInstall})()`),issues=[...home.issues,...install.issues];report.layouts.push({name:size,home,install,issues});check('supported title install CTA safely fits '+size,!issues.length);
  await screenshot('title-install-'+size);await press('.v33-title-tools [data-pwa-install]');await wait('!document.querySelector(".v33-title-tools [data-pwa-install]")');
  check('real title button calls deferred prompt once and disappears '+size,await ev('window.__installCalls===1'));
  await ev(`window.dispatchEvent(new Event('appinstalled'))`);check('installed notification keeps title CTA hidden '+size,await ev('!document.querySelector(".v33-title-tools [data-pwa-install]")'));
  // Reload restores a non-standalone browser; show the same event in settings.
  await send('Page.reload');await wait('!!document.querySelector(".v33-title-screen")');await pause(100);await mock();await press('.v33-title-tools [aria-label="设置"]');await wait('!!document.querySelector(".v33-modal-backdrop [data-pwa-install]")');
  const modal=await ev(`(${inspectHomeSurface})('.v33-modal-backdrop')`);report.layouts.push({name:'settings-'+size,...modal});check('settings install CTA has no overflow or clipping '+size,!modal.issues.length);
  await press('.v33-modal-backdrop [data-pwa-install]');await wait('!document.querySelector(".v33-modal-backdrop [data-pwa-install]")');check('real settings button invokes deferred prompt '+size,await ev('window.__installCalls===1'));
 }
}catch(error){report.failures.push({name:'install-ui-suite',error:String(error.stack??error)});if(b)await b.screenshot('install-failure').catch(()=>{});}
finally{if(b){report.consoleErrors=[...b.errors];b.close();}report.ok=!report.failures.length&&!report.consoleErrors.length&&report.checks.every(c=>c.ok);writeFileSync(new URL('install-report.json',root),j(report,null,2));console.log(j({ok:report.ok,checks:report.checks.length,layouts:report.layouts.length,installability:report.installability,failures:report.failures,errors:report.consoleErrors}));if(!report.ok)process.exitCode=1;}
