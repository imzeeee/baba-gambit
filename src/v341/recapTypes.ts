import type {Player} from '../types/game';
import type {PluginRuntimeSnapshot} from '../v2/pluginTypes';

export interface RecapHighlight {
 actorId:string;name:string;delta:number;total:number;unit:string;text:string;
 tone:'gain'|'loss'|'neutral';winner:boolean;
}
export interface RoundRecap {
 id:string;gameId:string;round:number;roundLabel:string;winnerTitle:string;
 reasonSummary:string;playerDelta:string;highlights:RecapHighlight[];
 mode:'popup'|'banner';details?:string[];
}
export type RecapBuilder=(runtime:PluginRuntimeSnapshot,players:readonly Player[],viewerId?:string)=>RoundRecap|null;
export const recapNumber=(value:number)=>Number.isInteger(value)?String(value):String(Number(value.toFixed(2)));
export const signedNumber=(value:number)=>`${value>0?'+':value<0?'−':'±'}${recapNumber(Math.abs(value))}`;
export function deltaText(delta:number,total:number,unit:string){return `${signedNumber(delta)} ${unit} → ${recapNumber(total)} ${unit}`;}
export function highlight(actorId:string,name:string,delta:number,total:number,unit:string,winner=false):RecapHighlight {
 delta=delta===0?0:delta;total=total===0?0:total;
 return {actorId,name,delta,total,unit,text:deltaText(delta,total,unit),tone:delta>0?'gain':delta<0?'loss':'neutral',winner};
}
export function prioritizeHighlights(rows:RecapHighlight[],viewerId='human',limit=5):RecapHighlight[]{
 const first=[...rows.filter(r=>r.winner).slice(0,1),...rows.filter(r=>r.actorId===viewerId),...rows.filter(r=>r.delta<0).sort((a,b)=>a.delta-b.delta).slice(0,1),...rows.filter(r=>r.winner),...rows];
 return [...new Map(first.map(r=>[r.actorId,r])).values()].slice(0,limit);
}
/** Optional event suffix distinguishes a changed legal move after an authorized undo. */
export function recapId(runtime:Pick<PluginRuntimeSnapshot,'matchId'|'pluginId'>,round:number,event=''):string {
 let hash=2166136261;for(const c of event)hash=Math.imul(hash^c.charCodeAt(0),16777619)>>>0;
 return `${runtime.matchId}:${runtime.pluginId}:recap:${round}${event?`:${hash.toString(36)}`:''}`;
}
