import {requestInstall,usePwaStatus,type PwaState} from './installState';
if(typeof document!=='undefined')void import('./pwa.css');
export function InstallControlView({state:pwa,compact=false,showStatus=false}:{state:PwaState;compact?:boolean;showStatus?:boolean}){
 if(pwa.canInstall&&!pwa.standalone)return <button type="button" className={`pwa-install${compact?' pwa-install-compact':''}`} data-pwa-install data-game-tooltip="settings.install" disabled={pwa.installing} onClick={()=>void requestInstall()}>{pwa.installing?'正在登记…':'安装离线应用'}</button>;
 if(!showStatus||pwa.status==='idle'||pwa.status==='unsupported')return null;
 return <small className="pwa-status" data-pwa-status={pwa.status} role="status">{pwa.status==='ready'?'离线牌桌已就绪':pwa.status==='preparing'?'正在备齐离线牌桌…':'暂未备齐离线牌桌，可联网后重试'}</small>;
}
export default function InstallControl(props:{compact?:boolean;showStatus?:boolean}={}){return <InstallControlView {...props} state={usePwaStatus()}/>;}
