let active:string|null=null;
const listeners=new Set<()=>void>();
export const getActiveBattle=()=>active;
export const subscribeActiveBattle=(fn:()=>void)=>{listeners.add(fn);return()=>{listeners.delete(fn);};};
export function setActiveBattle(id:string|null,owner?:string){if(id===null&&owner&&active!==owner)return;active=id;for(const fn of listeners)fn();}
export function requestTableNavigation(kind:'menu'|'save'|'pieces'|'archives'){if(typeof window!=='undefined')window.dispatchEvent(new CustomEvent('blackbox-table-navigation',{detail:kind}));}
