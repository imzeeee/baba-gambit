import type {RoundRecap,RecapHighlight} from './recapTypes';
export interface RoundRecapState {version:1;last:RoundRecap|null;dismissedIds:string[]}
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const text=(v:unknown,max=600):v is string=>typeof v==='string'&&v.length>0&&v.length<=max;
const finite=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=1e12;
export function readRoundRecap(value:unknown):RoundRecap|null{
 if(!object(value)||!text(value.id,500)||!text(value.gameId,80)||!Number.isSafeInteger(value.round)||Number(value.round)<1||!text(value.roundLabel,100)||!text(value.winnerTitle)||!text(value.reasonSummary,1200)||!text(value.playerDelta)||!['popup','banner'].includes(String(value.mode))||!Array.isArray(value.highlights)||value.highlights.length>16)return null;
 const highlights:RecapHighlight[]=[];
 for(const row of value.highlights){if(!object(row)||!text(row.actorId,200)||!text(row.name,100)||!finite(row.delta)||!finite(row.total)||!text(row.unit,80)||!text(row.text)||!['gain','loss','neutral'].includes(String(row.tone))||typeof row.winner!=='boolean')return null;
 highlights.push({actorId:row.actorId,name:row.name,delta:row.delta,total:row.total,unit:row.unit,text:row.text,tone:row.tone as RecapHighlight['tone'],winner:row.winner});}
 return {id:value.id,gameId:value.gameId,round:Number(value.round),roundLabel:value.roundLabel,winnerTitle:value.winnerTitle,reasonSummary:value.reasonSummary,playerDelta:value.playerDelta,highlights,mode:value.mode as RoundRecap['mode'],...(Array.isArray(value.details)?{details:value.details.filter((v):v is string=>text(v,1200)).slice(0,16)}:{})};
}
export function readRecapState(value:unknown):RoundRecapState{
 if(!object(value)||value.version!==1)return {version:1,last:null,dismissedIds:[]};
 return {version:1,last:readRoundRecap(value.last),dismissedIds:Array.isArray(value.dismissedIds)?[...new Set(value.dismissedIds.filter((v):v is string=>text(v,500)))].slice(-128):[]};
}
/** Freeze one public receipt on first settlement; later burns/antes cannot rewrite its totals. */
export function syncRecapState(value:unknown,candidate:RoundRecap|null,legacyRestore=false):RoundRecapState{
 const old=readRecapState(value),last=candidate?(old.last?.id===candidate.id?old.last:readRoundRecap(candidate)):null;
 const state={...old,last};return legacyRestore&&last&&(!object(value)||value.version!==1)?dismissRecap(state,last.id):state;
}
export function dismissRecap(state:RoundRecapState,id:string):RoundRecapState{
 if(!state.last||state.last.id!==id||state.dismissedIds.includes(id))return state;
 return {...state,dismissedIds:[...state.dismissedIds,id].slice(-128)};
}
export const shouldAutoRecap=(state:RoundRecapState,enabled:boolean)=>Boolean(enabled&&state.last?.mode==='popup'&&!state.dismissedIds.includes(state.last.id));
export const isRecapDismissKey=(event:Pick<KeyboardEvent,'key'|'repeat'>)=>!event.repeat&&[' ','Enter','Escape'].includes(event.key);
