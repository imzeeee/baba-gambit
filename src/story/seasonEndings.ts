import type {SeasonState} from '../types/season';
import type {MainMatchResult} from '../types/mainMatch';
import type {PluginRuntimeSnapshot} from '../v2/pluginTypes';
import {readProfiler} from '../ai/kernel/profiler';

export const SEASON_ENDING_IDS=['ending_solanine','ending_eliminated','hidden_uprising','hidden_forgotten_root','hidden_speedrun_fries'] as const;
export type SeasonEndingId=typeof SEASON_ENDING_IDS[number];
export interface SeasonTelemetry {
  betrayalCount:number;
  cooperationCount:number;
  playerDeathMatchCount:number;
  aggressiveActionCount:number;
  /** Published season day, not a minigame round or semifinal/final duel counter. */
  roundsSurvived:number;
}
const TELEMETRY_FIELDS=['betrayalCount','cooperationCount','playerDeathMatchCount','aggressiveActionCount','roundsSurvived'] as const;
const object=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==='object'&&!Array.isArray(value);
export const createSeasonTelemetry=():SeasonTelemetry=>({betrayalCount:0,cooperationCount:0,playerDeathMatchCount:0,aggressiveActionCount:0,roundsSurvived:0});
const validCount=(value:unknown):value is number=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=0;
export function readSeasonTelemetry(raw:unknown):SeasonTelemetry {
  const next=createSeasonTelemetry();
  if(object(raw))for(const field of TELEMETRY_FIELDS)if(validCount(raw[field]))next[field]=raw[field];
  return next;
}
/** Missing historical observations never become evidence of an uneventful perfect run. */
export function normalizeSeasonTelemetry(state:SeasonState):SeasonState {
  const raw=state.seasonTelemetry;
  const complete=object(raw)&&TELEMETRY_FIELDS.every(field=>validCount(raw[field]))&&state.seasonTelemetryComplete!==false;
  return {...state,seasonTelemetry:readSeasonTelemetry(raw),seasonTelemetryComplete:complete,
    finalDeathMatchCount:validCount(state.finalDeathMatchCount)?state.finalDeathMatchCount:0,
    seasonTelemetryEventIds:[...new Set((Array.isArray(state.seasonTelemetryEventIds)?state.seasonTelemetryEventIds:[]).filter(id=>typeof id==='string'&&id.length>0&&id.length<=1000))]};
}
const allowed=(state:SeasonState)=>state.config?.playMode!=='pure'&&!state.developerSkipMain&&!state.developerOverridePreview;
function record(state:SeasonState,id:string,field:Exclude<keyof SeasonTelemetry,'roundsSurvived'>):SeasonState {
  if(!allowed(state)||state.seasonTelemetryEventIds?.includes(id))return state;
  const telemetry=readSeasonTelemetry(state.seasonTelemetry);
  return {...state,seasonTelemetry:{...telemetry,[field]:telemetry[field]+1},seasonTelemetryEventIds:[...(state.seasonTelemetryEventIds??[]),id]};
}
const pactKey=(kind:'kept'|'broken',contractId:string,round:number)=>kind==='kept'?`cooperation:kept:${contractId}:${round}`:`betrayal:contract:${contractId}`;

/** Consume the existing sanitized, universally public Profiler bridge, never runtime.state. */
export function observeSeasonRuntime(state:SeasonState,runtime:PluginRuntimeSnapshot,isolated=false):SeasonState {
  if(isolated||!allowed(state))return state;
  let next=state;
  const profile=readProfiler((runtime.ui?.aiKernel as {profile?:unknown}|undefined)?.profile);
  for(const event of profile.events){
    if(!event.id.startsWith(`${runtime.matchId}:`)||event.gameId!==runtime.pluginId)continue;
    // An enriched reveal can add bluff proof later; category ids deduplicate each fact separately.
    if((event.values.aggressionRate??0)>=.75||event.values.bluffRate===1||event.values.betrayalRate===1)next=record(next,`aggression:${event.id}`,'aggressiveActionCount');
    const kept=event.id.indexOf(':pact_kept:'),broken=event.id.indexOf(':pact_broken:');
    if(kept>=0&&event.values.betrayalRate===0)next=record(next,pactKey('kept',event.id.slice(kept+11),event.round),'cooperationCount');
    else if(broken>=0&&event.values.betrayalRate===1)next=record(next,pactKey('broken',event.id.slice(broken+13),event.round),'betrayalCount');
    else if(event.values.betrayalRate===0)next=record(next,`cooperation:public:${event.id}`,'cooperationCount');
  }
  return next;
}

/** Formal contract facts are already validated by completeMainMatch; intentions are never inspected. */
export function observeSeasonMainResult(state:SeasonState,result:MainMatchResult,isolated=false):SeasonState {
  if(isolated||!allowed(state)||!state.settledMainMatchIds.includes(result.matchId))return state;
  const human=state.players.find(p=>p.isHuman);if(!human)return state;
  let next=state;
  for(const fact of result.breaches){
    if(fact.betrayerId===human.id)next=record(next,pactKey('broken',fact.contractId,fact.round),'betrayalCount');
  }
  for(const fact of result.keptPacts??[]){
    if(state.contracts.some(c=>c.id===fact.contractId&&c.members.includes(human.id)))next=record(next,pactKey('kept',fact.contractId,fact.round),'cooperationCount');
  }
  return next;
}

/** Accepted player agreements, actual duel entry and settled season days share transition idempotency. */
export function syncSeasonTelemetry(previous:SeasonState,raw:SeasonState,isolated=false,action?:{kind:string;targetId?:string;rumorTargetId?:string}):SeasonState {
  if(isolated||raw===previous||!allowed(raw))return raw;
  let next=raw;
  const human=raw.players.find(p=>p.isHuman);if(!human)return raw;
  // These are the player's own completed chip receipts, never an NPC secret or intention.
  for(const receipt of raw.intrigue?.intel?.records??[]){
    if(previous.intrigue?.intel?.records?.some(old=>old.id===receipt.id))continue;
    if(receipt.mode==='protect')next=record(next,`cooperation:intel:${receipt.id}`,'cooperationCount');
    else if(previous.contracts.some(c=>!c.isBroken&&c.dayCreated===raw.day&&c.members.includes(human.id)&&c.members.includes(receipt.targetActorId)))next=record(next,`betrayal:intel:${receipt.id}`,'betrayalCount');
  }
  if(previous.phase==='PRE_MATCH_SOCIAL'&&action?.kind==='RUMOR'&&action.rumorTargetId&&raw.actionPoints<previous.actionPoints
    &&previous.contracts.some(c=>!c.isBroken&&c.dayCreated===raw.day&&c.members.includes(human.id)&&c.members.includes(action.rumorTargetId!))){
    next=record(next,`betrayal:rumor:${raw.day}:${previous.actionPoints}:${action.targetId}:${action.rumorTargetId}`,'betrayalCount');
  }
  if(previous.phase==='PRE_MATCH_SOCIAL')for(const contract of raw.contracts){
    if(contract.dayCreated===raw.day&&contract.members.includes(human.id)&&!contract.isBroken&&!previous.contracts.some(c=>c.id===contract.id)){
      next=record(next,`cooperation:agreement:${contract.id}`,'cooperationCount');
    }
  }
  if(previous.phase==='ELIMINATION_PICK'&&previous.mainResult?.loserId===human.id){
    for(const contract of raw.contracts)if(contract.isBroken&&contract.members.includes(human.id)&&previous.contracts.some(c=>c.id===contract.id&&!c.isBroken))next=record(next,pactKey('broken',contract.id,0),'betrayalCount');
  }
  if(['DEATH_MATCH','DEATH_MATCH_SELECT'].includes(raw.phase)&&raw.eliminationPair?.includes(human.id)&&raw.duelId!==previous.duelId){
    if(raw.finalStage==='NONE')next=record(next,`death-entry:${raw.duelId}`,'playerDeathMatchCount');
    else if(!next.seasonTelemetryEventIds?.includes(`final-entry:${raw.duelId}`))next={...next,finalDeathMatchCount:(next.finalDeathMatchCount??0)+1,
      seasonTelemetryEventIds:[...(next.seasonTelemetryEventIds??[]),`final-entry:${raw.duelId}`]};
  }
  if(raw.settledDuelIds.some(id=>!previous.settledDuelIds.includes(id))){
    const telemetry=readSeasonTelemetry(next.seasonTelemetry),round=Math.min(raw.day,raw.config?.days??3);
    next={...next,seasonTelemetry:{...telemetry,roundsSurvived:Math.max(telemetry.roundsSurvived,round)}};
    if(raw.phase==='SEASON_END'&&!human.isAlive&&!next.seasonTelemetryEventIds?.includes(`season-loss:${round}`))next={...next,
      seasonTelemetryEventIds:[...(next.seasonTelemetryEventIds??[]),`season-loss:${round}`]};
  }
  return next;
}

/** Existing mirror qualification is resolved first by the host; mirror outcomes keep their own ending. */
export function resolveSeasonEnding(state:SeasonState):SeasonEndingId|null {
  if(state.phase!=='SEASON_END'||state.config?.playMode==='pure'||state.ending==='TRUE'||state.ending==='MIRROR_DEFEAT')return null;
  const human=state.players.find(p=>p.isHuman);if(!human)return null;
  const round=Math.max(1,Math.min(state.day,state.config?.days??3));
  const telemetry=readSeasonTelemetry(state.seasonTelemetry);
  const observed=allowed(state)&&object(state.seasonTelemetry)&&TELEMETRY_FIELDS.every(field=>validCount(state.seasonTelemetry![field]))&&state.seasonTelemetryComplete!==false;
  if(!human.isAlive)return allowed(state)&&round===1&&(observed||state.seasonTelemetryEventIds?.includes('season-loss:1'))?'hidden_speedrun_fries':'ending_eliminated';
  if(state.championId!==human.id||state.endReason!=='CHAMPION')return null;
  if(observed&&telemetry.betrayalCount===0&&telemetry.cooperationCount>=2)return 'hidden_uprising';
  if(observed&&telemetry.playerDeathMatchCount===0&&telemetry.aggressiveActionCount<=Math.max(2,round))return 'hidden_forgotten_root';
  return 'ending_solanine';
}
