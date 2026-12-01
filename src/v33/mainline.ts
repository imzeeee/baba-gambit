import type {SeasonState} from '../types/season';
import type {PluginRuntimeSnapshot} from '../v2/pluginTypes';
import {mainlineDefinition,mainlineForMode,type MainlineMode,type MainlineLine,type MainlineArtId,type MainlineDefinition} from './mainlineData';

export interface MainlineRecord {
  id:string;nodeId:string;day:number;title:string;location:string;artId:MainlineArtId;
  speakerId?:string;speakerName?:string;lines:MainlineLine[];line:number;
}
export interface MainlineProgress {version:1;triggeredIds:string[];completedIds:string[];queue:MainlineRecord[];records:MainlineRecord[]}
export const emptyMainline=():MainlineProgress=>({version:1,triggeredIds:[],completedIds:[],queue:[],records:[]});
const object=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==='object'&&!Array.isArray(value);
const boundedText=(value:unknown,max=120):value is string=>typeof value==='string'&&value.length>0&&value.length<=max;
const mode=(season:SeasonState):MainlineMode=>season.config?.mode==='grand_5d'?'grand_5d':'compact_3d';
const skipped=(season:SeasonState)=>Boolean(season.config?.skipStory||season.config?.playMode==='pure');
const validIds=(value:unknown)=>Array.isArray(value)?[...new Set(value.filter((id):id is string=>typeof id==='string'&&!!mainlineDefinition(id)))]:[];

function recordFor(definition:MainlineDefinition,sessionId:string,witness?:{id:string;name:string}):MainlineRecord {
  const lines=definition.lines.map(line=>line.speaker==='$witness'?{speaker:witness?.name??'值班簿附注',text:line.text}:{...line});
  return {id:`${sessionId}:mainline:${definition.id}`,nodeId:definition.id,day:definition.day,title:definition.title,location:definition.location,artId:definition.artId,
    ...(witness?{speakerId:witness.id,speakerName:witness.name}:{}),lines,line:0};
}
/** Rebuild optional story fields from the authored library; damaged prose cannot enter a resumed scene. */
export function readMainline(value:unknown):MainlineProgress {
  if(!object(value)||value.version!==1)return emptyMainline();
  const records:MainlineRecord[]=[];
  for(const candidate of Array.isArray(value.records)?value.records:[]){
    if(!object(candidate)||typeof candidate.nodeId!=='string'||!boundedText(candidate.id,500)||records.some(record=>record.nodeId===candidate.nodeId))continue;
    const def=mainlineDefinition(candidate.nodeId);if(!def)continue;
    const marker=`:mainline:${def.id}`;if(!candidate.id.endsWith(marker))continue;
    const witness=boundedText(candidate.speakerId,100)&&boundedText(candidate.speakerName,40)?{id:candidate.speakerId,name:candidate.speakerName}:undefined;
    const record=recordFor(def,candidate.id.slice(0,-marker.length),witness);
    record.line=typeof candidate.line==='number'&&Number.isInteger(candidate.line)?Math.max(0,Math.min(def.lines.length-1,candidate.line)):0;
    records.push(record);
  }
  const triggeredIds=[...new Set([...validIds(value.triggeredIds),...records.map(record=>record.nodeId)])];
  const completedIds=validIds(value.completedIds).filter(id=>triggeredIds.includes(id));
  const queue:MainlineRecord[]=[];
  for(const candidate of Array.isArray(value.queue)?value.queue:[]){
    if(!object(candidate))continue;const found=records.find(record=>record.nodeId===candidate.nodeId&&record.id===candidate.id);
    if(found&&!completedIds.includes(found.nodeId)&&!queue.some(record=>record.id===found.id))queue.push(found);
  }
  return {version:1,triggeredIds,completedIds,queue,records};
}

function witnessFor(season:SeasonState):{id:string;name:string}|undefined {
  const priority=['xia-zhi','chen-yu','su-wan','zhou-mingyuan','lin-mo','lu-xiao','gu-an'];
  for(const id of priority){const player=season.players.find(actor=>actor.id===id&&!actor.isHuman&&actor.isAlive);if(player)return {id:player.id,name:player.name};}
  const player=season.players.find(actor=>!actor.isHuman&&actor.isAlive);return player?{id:player.id,name:player.name}:undefined;
}

/** Inspect only published round-count metadata; never project choices, hands or private intentions. */
export function hasMainlineMidpoint(runtime:PluginRuntimeSnapshot|undefined,matchId:string):boolean {
  if(!runtime||runtime.matchId!==matchId||!object(runtime.state))return false;
  const state=runtime.state;
  return Array.isArray(state.history)&&state.history.length>0;
}

function atCurrentWindow(season:SeasonState,node:MainlineDefinition,runtime?:PluginRuntimeSnapshot):boolean {
  if(season.day!==node.day)return false;
  const phase=season.phase;
  if(node.id.endsWith('d1-coin'))return phase==='NIGHT_SHIFT';
  if(node.id==='grand-d2-witness'||node.id==='compact-d2-guarantee')return phase==='PRE_MATCH_SOCIAL';
  if(node.id==='grand-d3-guarantee')return phase==='MAIN_MATCH'&&hasMainlineMidpoint(runtime,season.mainMatchId)||phase==='ELIMINATION_PICK'&&Boolean(season.mainResult);
  if(node.id==='grand-d4-mirror')return phase==='NIGHT_SHIFT';
  if(node.id.endsWith('-final'))return phase==='PRE_MATCH_SOCIAL'||season.finalStage!=='NONE'&&['DEATH_MATCH_SELECT','DEATH_MATCH','NIGHT_SHIFT'].includes(phase);
  return false;
}

/** Natural transitions and legacy loads share current-window dispatch; past days are never backfilled. */
export function syncMainline(previous:SeasonState|null,next:SeasonState,runtime?:PluginRuntimeSnapshot):SeasonState {
  if(!next.config||!next.players.some(player=>player.isHuman&&player.isAlive))return next;
  const raw=next.mainline??(previous?.sessionId===next.sessionId?previous.mainline:undefined),progress=readMainline(raw);
  let changed=raw!==undefined&&JSON.stringify(raw)!==JSON.stringify(progress);
  if(skipped(next)&&progress.queue.length){progress.completedIds=[...new Set([...progress.completedIds,...progress.queue.map(record=>record.nodeId)])];progress.queue=[];changed=true;}
  for(const node of mainlineForMode(mode(next))){
    if(progress.triggeredIds.includes(node.id)||!atCurrentWindow(next,node,runtime))continue;
    const record=recordFor(node,next.sessionId,witnessFor(next));progress.triggeredIds.push(node.id);progress.records.push(record);
    if(skipped(next))progress.completedIds.push(node.id);else progress.queue.push(record);
    changed=true;
  }
  return changed?{...next,mainline:progress}:next;
}

/** A stale scene id cannot advance a new season or another pending node. */
export function advanceMainline(season:SeasonState,id:string,skip=false):SeasonState {
  const progress=readMainline(season.mainline),active=progress.queue[0];
  if(!active||active.id!==id||!id.startsWith(`${season.sessionId}:mainline:`))return season;
  if(skip||active.line>=active.lines.length-1){return {...season,mainline:{...progress,completedIds:[...new Set([...progress.completedIds,active.nodeId])],queue:progress.queue.slice(1)}};}
  const advanced={...active,line:active.line+1};
  return {...season,mainline:{...progress,queue:[advanced,...progress.queue.slice(1)],records:progress.records.map(record=>record.id===id?advanced:record)}};
}

/** The debug host already isolates this season from every durable run slot. */
export function createMainlinePreview(season:SeasonState,day:1|2|3|4|5):SeasonState {
  const def=mainlineForMode('grand_5d').find(node=>node.day===day)!;
  const record=recordFor(def,season.sessionId,witnessFor(season));
  return {...season,mainline:{version:1,triggeredIds:[def.id],completedIds:[],queue:[record],records:[record]}};
}
export const mainlineRecords=(season:Pick<SeasonState,'mainline'>)=>readMainline(season.mainline).records;
