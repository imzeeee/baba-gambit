import type {Player} from '../../types/game';
import type {DifficultyLevel} from '../../v2/types';
import type {PluginRuntimeSnapshot} from '../../v2/pluginTypes';
import {readPsyche} from './engine';
import {readInsightRuntime,type InsightRuntime} from './mindReading';
import type {NpcPsyche} from './types';

const games=new Set(['blindAuction','minorityGame','commonsPlunder','goldenMean','darkHorseRace','silentContact','formulaRush','blackAndWhite','indianPoker','dualCipher','limitedRps','liarsDice','twelveShogi','nineGridFlip','sniperPoker','siegeBlockade','unknownLaw','uniqueMinimum','lifetimeAuction','auditLedger','smuggling']);
const record=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==='object'&&!Array.isArray(value);
const text=(value:unknown):value is string=>typeof value==='string'&&value.length>0&&value.length<=250;

function mergeReceipt(a:InsightRuntime,b:InsightRuntime):InsightRuntime {
  const clues=new Map([...a.clues,...b.clues].map(clue=>[clue.id,clue]));
  return {...b,insightRemaining:Math.min(a.insightRemaining,b.insightRemaining),probeRemaining:Math.min(a.probeRemaining,b.probeRemaining),
    actionIds:[...new Set([...a.actionIds,...b.actionIds])].slice(-64),clues:[...clues.values()].slice(-32)};
}
function receipt(candidate:unknown,difficulty:DifficultyLevel):PluginRuntimeSnapshot|null {
  if(!record(candidate)||!text(candidate.pluginId)||!games.has(candidate.pluginId)||!text(candidate.matchId)||!record(candidate.ui)||!record(candidate.ui.mindReading))return null;
  const value=candidate.ui.mindReading;if(value.version!==1||value.matchId!==candidate.matchId)return null;
  const reading=readInsightRuntime(value,candidate.matchId,difficulty);
  const mindReading={...reading,clues:reading.clues.filter(c=>c.gameId===candidate.pluginId)};
  // No game snapshot or actor psyche is copied. This archive contains acquired reports only.
  return {pluginId:candidate.pluginId,matchId:candidate.matchId,state:null,rngStep:0,profileDelta:{},ui:{psychologyVersion:1,mindReading}};
}

/** Optional historical receipts are independent of authoritative mode-save validation. */
export function readMindReceipts(value:unknown,allowedMatchIds?:ReadonlySet<string>,difficulty:DifficultyLevel='pro'):PluginRuntimeSnapshot[]{
  if(!Array.isArray(value))return [];
  const result=new Map<string,PluginRuntimeSnapshot>();
  for(const candidate of value){
    try{
      const clean=receipt(candidate,difficulty);if(!clean||allowedMatchIds&&!allowedMatchIds.has(clean.matchId))continue;
      const previous=result.get(clean.matchId);
      // A stale duplicate cannot refill resources or erase a report already obtained.
      if(previous&&previous.pluginId!==clean.pluginId)continue;
      const merged=previous?{...clean,ui:{psychologyVersion:1,mindReading:mergeReceipt(previous.ui!.mindReading as InsightRuntime,clean.ui!.mindReading as InsightRuntime)}}:clean;
      result.delete(clean.matchId);result.set(clean.matchId,merged);
    }catch{/* A malformed optional entry is dropped; healthy siblings remain available. */}
  }
  return [...result.values()].slice(-128);
}

/** Never reads runtime.state, even when the private snapshot has throwing getters. */
export function archiveMindReceipt(history:unknown,runtime:PluginRuntimeSnapshot|null,players:readonly Player[],difficulty:DifficultyLevel):PluginRuntimeSnapshot[]{
  const prior=readMindReceipts(history,undefined,difficulty);if(!runtime)return prior;
  try{
    const clean=receipt(runtime,difficulty);if(!clean)return prior;
    const known=new Map(players.filter(p=>!p.isHuman).map(p=>[p.id,p]));
    const reading=clean.ui!.mindReading as InsightRuntime;
    // Filter after counting expenses so removing an invalid report never refunds a point.
    const mindReading={...reading,clues:reading.clues.filter(c=>known.has(c.actorId)).map(c=>({...c,actorName:known.get(c.actorId)!.name}))};
    return readMindReceipts([...prior,{...clean,ui:{psychologyVersion:1,mindReading}}],undefined,difficulty);
  }catch{return prior;}
}

/** Carry hidden cognition by known identity; never restore unrecognized actor IDs. */
export function readPsycheRoster(value:unknown,players:readonly Player[]):Record<string,NpcPsyche>{
  return Object.fromEntries(players.map(player=>{
    try{
      const saved=Array.isArray(value)?value.find(v=>record(v)&&v.id===player.id):record(value)?value[player.id]:undefined;
      const psyche=record(saved)&&'psyche' in saved?saved.psyche:saved;
      return [player.id,readPsyche(psyche??player.psyche,player)];
    }catch{return [player.id,readPsyche(undefined,player)];}
  }));
}
