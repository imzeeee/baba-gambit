import {getFoodPreset} from '../../story/foodRoster';
import {m4EventLines} from '../../v34m4/eventData';
import {m3EventLines} from '../../v34m3/eventData';
import {m2EventLines} from '../../v34m2/eventData';
import type {Player} from '../../types/game';
import type {PluginRuntimeSnapshot} from '../../v2/pluginTypes';
import {EVENT_LINES,type TableEventKind} from './eventDialogueData';
import {readPsyche,emotionBand} from './engine';
import {memoryLine} from './dialogue';
import type {NpcPsyche} from './types';

export interface TableUtterance {id:string;actorId:string;round:number;line:string;emotion:string;event?:TableEventKind}
export interface TableEvent {id:string;actorId:string;round:number;kind:TableEventKind;priority:number;day?:number}
const hash=(text:string)=>{let n=2166136261;for(const c of text)n=Math.imul(n^c.charCodeAt(0),16777619);return n>>>0;};
const kinds:readonly TableEventKind[]=['OUTBID','BETRAYED','BETRAYER','COLLAPSE','RISING','PRESSURED','LOOPHOLE','COLLISION','UPSET','TIME_WIN','AUDIT_CAUGHT','AUDIT_DECEIVED','EMPTY_TRAP','SMUGGLE_CAUGHT','TIP_EXPOSED','SNIPE_HIT','SNIPE_ESCAPE','TERRITORY_SEALED','LAW_EXILE'];
export function readTableLog(value:unknown):TableUtterance[]{
  if(!Array.isArray(value))return [];
  const result:TableUtterance[]=[],seen=new Set<string>();
  for(const row of value){
    if(!row||typeof row!=='object'||typeof row.id!=='string'||typeof row.actorId!=='string'||typeof row.line!=='string'||!row.line||row.line.length>500||row.line.includes('在《')||!Number.isSafeInteger(row.round)||row.round<1||seen.has(row.line))continue;
    if(result.filter(r=>r.round===row.round).length>=2)continue;
    seen.add(row.line);result.push({id:row.id,actorId:row.actorId,round:row.round,line:row.line,emotion:typeof row.emotion==='string'?row.emotion:'CALM',...(kinds.includes(row.event)?{event:row.event}:{})});
  }
  return result.slice(-12);
}
/** Each survivor, including the human, carries the same receipt book into the next game. */
export function seasonSpoken(players:readonly Player[]):string[]{return [...new Set(players.flatMap(p=>p.psyche?.dialogue.spoken??[]))];}
export function stampSpoken(players:readonly Player[],spoken:readonly string[]):(Player&{psyche:NpcPsyche})[]{
  const receipt=[...new Set(spoken)];
  return players.map(p=>{const psyche=readPsyche(p.psyche,p);return receipt.length?{...p,psyche:{...psyche,dialogue:{...psyche.dialogue,spoken:receipt}}}:{...p,psyche};});
}
/** Inputs describe completed public events. The picker has no private game-state parameter. */
export function selectTableDialogue(players:readonly Player[],events:readonly TableEvent[],existing:readonly TableUtterance[],seed:number|string){
  const logs=[...existing],spoken=new Set([...seasonSpoken(players),...existing.map(l=>l.line)]);
  const sorted=[...events].sort((a,b)=>b.priority-a.priority||hash(`${seed}:${a.id}`)-hash(`${seed}:${b.id}`));
  for(const event of sorted){
    if(logs.some(l=>l.id===event.id)||logs.filter(l=>l.round===event.round).length>=2||logs.some(l=>l.round===event.round&&l.actorId===event.actorId))continue;
    const actor=players.find(p=>p.id===event.actorId&&!p.isHuman);if(!actor)continue;
    const bank=(actor.foodPersona?getFoodPreset(actor.id)?.taunts:undefined)??m4EventLines(actor.id,event.kind)??m3EventLines(actor.id,event.kind)??m2EventLines(actor.id,event.kind)??(EVENT_LINES[actor.id]??EVENT_LINES.human)![event.kind as keyof typeof EVENT_LINES.human],start=hash(`${seed}:${event.id}`)%bank.length;
    const memory=event.kind==='BETRAYED'&&event.day!==undefined?[...(actor.psyche?.memoryTags??[])].filter(m=>m.day<event.day!&&['betrayed_by_player','broken_alliance'].includes(m.kind)).sort((a,b)=>b.severity-a.severity||b.day-a.day)[0]:undefined;
    const line=[...(memory?[memoryLine(memory)]:[]),...Array.from({length:bank.length},(_,i)=>bank[(start+i)%bank.length]!)].find(text=>!spoken.has(text));
    if(!line)continue;spoken.add(line);logs.push({id:event.id,actorId:event.actorId,round:event.round,line,emotion:emotionBand(readPsyche(actor.psyche,actor)),event:event.kind});
  }
  return {players:stampSpoken(players,[...spoken]),logs:logs.slice(-12)};
}

/** M3 reactions still evolve their original public psychology; only their presentation is consolidated. */
export function reconcileTableDialogue(runtime:PluginRuntimeSnapshot,players:readonly Player[],seed:number|string):PluginRuntimeSnapshot{
  const raw=Array.isArray(runtime.ui?.psycheLog)?runtime.ui.psycheLog as TableUtterance[]:[],regular=readTableLog(raw.filter(l=>l?.event||!l?.id?.includes(':loophole-reaction:')&&!l?.id?.includes(':shout-exposed:')));
  const reactions:TableEvent[]=raw.filter(l=>!l.event&&typeof l?.id==='string'&&(l.id.includes(':loophole-reaction:')||l.id.includes(':shout-exposed:'))).map(l=>({id:l.id,actorId:l.actorId,round:l.round,kind:l.id.includes(':shout-exposed:')?'BETRAYED':'LOOPHOLE',priority:85}));
  const result=selectTableDialogue(players,reactions,regular,seed),state=runtime.state as {players?:Player[]}|null;
  // Dialogue receives display actors, which may still hold the previous render's wallet.
  // Only cognition belongs to this layer; never write display resources back over an engine checkpoint.
  const updatedPlayers=Array.isArray(state?.players)?state.players.map(player=>{
    const actor=result.players.find(p=>p.id===player.id);return actor?{...player,psyche:actor.psyche}:player;
  }):undefined;
  return {...runtime,state:updatedPlayers?{...state,players:updatedPlayers}:runtime.state,ui:{...runtime.ui,psycheActors:result.players.map(p=>({id:p.id,psyche:p.psyche})),psycheLog:result.logs}};
}
