import {attachInstallEvents,setOfflineStatus} from './installState';
export interface RegistrationContext{production:boolean;url:string;webdriver?:boolean}
export function shouldRegisterPwa({production,url,webdriver=false}:RegistrationContext):boolean{
 if(!production)return false;
 try{const parsed=new URL(url),query=parsed.searchParams,hashQuery=new URLSearchParams(parsed.hash.split('?')[1]??'');
  const pwaQa=query.get('qaPwa')==='1'||hashQuery.get('qaPwa')==='1';
  return pwaQa||!(webdriver||query.get('qa')==='1'||hashQuery.get('qa')==='1');
 }catch{return false;}
}
export async function registerPwa(production=import.meta.env?.PROD??false){
 if(typeof window==='undefined'||!shouldRegisterPwa({production,url:window.location.href,webdriver:navigator.webdriver}))return;
 attachInstallEvents();
 if(!('serviceWorker'in navigator)){setOfflineStatus('unsupported');return;}
 try{
  setOfflineStatus('preparing');
  if(navigator.onLine===false){const existing=await navigator.serviceWorker.getRegistration(new URL('./',document.baseURI).href);setOfflineStatus(existing?.active?'ready':'error');return;}
  const registration=await navigator.serviceWorker.register(new URL('./sw.js',document.baseURI),{scope:new URL('./',document.baseURI).pathname,updateViaCache:'none'});
  const watch=(worker:ServiceWorker|null)=>{if(!worker)return;if(worker.state==='activated')setOfflineStatus('ready');worker.addEventListener('statechange',()=>{if(worker.state==='activated')setOfflineStatus('ready');else if(worker.state==='redundant'&&!registration.active)setOfflineStatus('error');});};
  watch(registration.active);watch(registration.installing);
  registration.addEventListener('updatefound',()=>watch(registration.installing));
  await navigator.serviceWorker.ready;setOfflineStatus('ready');
 }catch{setOfflineStatus('error');}
}
