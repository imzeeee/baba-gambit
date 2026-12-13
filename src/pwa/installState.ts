import {useSyncExternalStore} from 'react';
export type OfflineStatus='idle'|'preparing'|'ready'|'unsupported'|'error';
export interface PwaState{canInstall:boolean;standalone:boolean;status:OfflineStatus;installing:boolean}
interface InstallPrompt extends Event{prompt:()=>Promise<void>;userChoice:Promise<{outcome:'accepted'|'dismissed';platform:string}>}
const initial:PwaState={canInstall:false,standalone:false,status:'idle',installing:false};
let state:PwaState=initial,promptEvent:InstallPrompt|null=null,attached=false;
const listeners=new Set<()=>void>();
const set=(patch:Partial<PwaState>)=>{state={...state,...patch};for(const listener of listeners)listener();};
export const getPwaState=()=>state;
export const setOfflineStatus=(status:OfflineStatus)=>set({status});
export function isStandalone(){return typeof window!=='undefined'&&(window.matchMedia?.('(display-mode: standalone)').matches===true||(window.navigator as Navigator&{standalone?:boolean}).standalone===true);}
export function attachInstallEvents(){
 if(typeof window==='undefined'||attached)return;attached=true;set({standalone:isStandalone()});
 window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();promptEvent=event as InstallPrompt;set({canInstall:!isStandalone(),standalone:isStandalone()});});
 window.addEventListener('appinstalled',()=>{promptEvent=null;set({canInstall:false,standalone:true,installing:false});});
}
/** Only an explicit button gesture calls the deferred browser prompt. */
export async function requestInstall(){
 const prompt=promptEvent;if(!prompt||state.installing||isStandalone())return false;
 set({installing:true});promptEvent=null;
 try{await prompt.prompt();const choice=await prompt.userChoice;set({canInstall:false,standalone:choice.outcome==='accepted'||isStandalone(),installing:false});return choice.outcome==='accepted';}
 catch{set({canInstall:false,installing:false});return false;}
}
export const subscribePwa=(listener:()=>void)=>{listeners.add(listener);return()=>{listeners.delete(listener);};};
export function usePwaStatus(){return useSyncExternalStore(subscribePwa,getPwaState,()=>initial);}
