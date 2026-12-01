import {evolveBackgroundPsyche} from '../../v32/psychePerks';
import type {Player} from '../../types/game';
import type {SeasonState} from '../../types/season';
import type {PluginRuntimeSnapshot} from '../../v2/pluginTypes';
import type {NpcPsyche,PsycheEvent} from './types';
import {readPsyche,psycheRelationship,GAME_NAMES,recordTellObservation} from './engine';
import {runtimePsychPlayers} from './runtime';
import {seasonSpoken,stampSpoken} from './tableDialogue';

export interface CampaignPsychAction {kind:string;targetId?:string}
const currentGame=(s:SeasonState)=>s.mainSchedule?.[s.day-1]??(s.day===2?'minorityGame':'blindAuction');
/** Optional data is initialized without changing the old signed relation, money, schedule or RNG. */
export function ensureCampaignPsychology(s:SeasonState):SeasonState{
  if(!s.config&&!s.players.some(p=>p.psyche))return s;
  const human=s.players.find(p=>p.isHuman)?.id??'human';
  return {...s,players:s.players.map(p=>({...p,psyche:readPsyche(p.psyche,p,p.isHuman?undefined:s.relationships[p.id]?.[human])}))};
}
export function writeCampaignPsyches(s:SeasonState,updates:readonly Player[]):SeasonState{
  const human=s.players.find(p=>p.isHuman)?.id??'human',relationships={...s.relationships};
  const players=s.players.map(p=>{const saved=updates.find(a=>a.id===p.id)?.psyche;if(!saved)return p;
    const psyche=readPsyche(saved,p);
    if(!p.isHuman&&relationships[p.id]?.[human])relationships[p.id]={...relationships[p.id],[human]:{...relationships[p.id]![human]!,...psycheRelationship(psyche)}};
    return {...p,psyche,memory:{...p.memory,...(!p.isHuman?{trustTowardPlayer:psyche.trust*2-100,grudgeByTarget:{...p.memory.grudgeByTarget,[human]:psyche.grudge}}:{})}};});
  return {...s,players:stampSpoken(players,seasonSpoken([...s.players,...updates])),relationships};
}
export function takeRuntimePsychology(s:SeasonState,runtime:PluginRuntimeSnapshot):SeasonState{
  if(runtime.ui?.psychologyVersion!==1)return s;
  return writeCampaignPsyches(s,runtimePsychPlayers(runtime,{players:s.players,relationships:s.relationships,matchId:runtime.matchId,gameId:runtime.pluginId,day:s.day,seed:s.rngSeed??1}));
}
/** Evolve only committed public outcomes and the player's actual interactions, never secret plans. */
export function syncCampaignPsychology(previous:SeasonState,raw:SeasonState,action?:CampaignPsychAction):SeasonState{
  if(previous===raw)return raw;
  let next=ensureCampaignPsychology(raw);if(!next.config&&!next.players.some(p=>p.psyche))return next;
  const human=next.players.find(p=>p.isHuman)!,oldHuman=previous.players.find(p=>p.isHuman)!,gameId=currentGame(next),gameName=GAME_NAMES[gameId]??gameId;
  next={...next,players:next.players.map(p=>{const edge=next.relationships[p.id]?.[human.id],old=previous.relationships[p.id]?.[human.id],input=raw.players.find(a=>a.id===p.id)?.psyche;return {...p,psyche:readPsyche(input??p.psyche,p,!p.isHuman&&edge&&(edge.trust!==old?.trust||edge.grudge!==old?.grudge)?edge:undefined)};})};
  const base={day:next.day,round:0,gameId,gameName};
  const emit=(id:string,event:PsycheEvent)=>{next={...next,players:next.players.map(p=>p.id===id&&!p.isHuman?{...p,psyche:evolveBackgroundPsyche(p.psyche??readPsyche(undefined,p),p,event,next.players)}:p)};};
  if(action?.kind==='PROBE'&&action.targetId&&raw!==previous)emit(action.targetId,{...base,id:`${next.sessionId}:${next.day}:social-probe:${previous.rngStep??0}:${previous.actionPoints}:${action.targetId}`,kind:'PROBE',targetId:human.id,severity:25});
  for(const p of next.players.filter(p=>!p.isHuman)){
    const old=previous.players.find(a=>a.id===p.id);if(!old)continue;
    if(p.pieces.length>old.pieces.length&&human.pieces.length<oldHuman.pieces.length&&next.phase==='PRE_MATCH_SOCIAL')emit(p.id,{...base,id:`${next.sessionId}:${next.day}:saved:${previous.rngStep??0}:${previous.actionPoints}:${p.id}`,kind:'SAVED',targetId:human.id,severity:60,amount:p.pieces.length-old.pieces.length});
    if(p.hasImmunity&&!old.hasImmunity)emit(p.id,{...base,id:`${next.mainMatchId}:immunity:${p.id}`,kind:'IMMUNITY'});
    if(old.pieces.length>0&&p.pieces.length===0)emit(p.id,{...base,id:`${next.sessionId}:${next.day}:zero:${p.id}:${previous.rngStep??0}:${previous.actionPoints}`,kind:'LOW_RESOURCE',amount:0,severity:65});
  }
  if(next.eliminationPair&&JSON.stringify(next.eliminationPair)!==JSON.stringify(previous.eliminationPair))for(const id of next.eliminationPair)emit(id,{...base,id:`${next.sessionId}:duel-${next.duelId}:nominated:${id}`,kind:'NOMINATED',targetId:human.id,severity:65});
  if(next.mainResult&&!previous.settledMainMatchIds.includes(next.mainMatchId)&&next.settledMainMatchIds.includes(next.mainMatchId)){
    for(const id of next.mainResult.winnerIds??[next.mainResult.winnerId])emit(id,{...base,id:`${next.mainMatchId}:main-win:${id}`,kind:'WIN'});
    emit(next.mainResult.loserId,{...base,id:`${next.mainMatchId}:bottom:${next.mainResult.loserId}`,kind:'NOMINATED',severity:60});
  }
  for(const c of next.contracts.filter(c=>c.isBroken&&!previous.contracts.find(old=>old.id===c.id)?.isBroken)){
    // Match checkpoints have already recorded detailed round facts when the human played.
    for(const id of c.members.filter(id=>id!==human.id))if(c.members.includes(human.id)){
      const p=next.players.find(a=>a.id===id)!;
      if(p.psyche?.memoryTags.some(tag=>tag.day===next.day&&tag.id.includes(c.id)))continue;
      const trustBefore=previous.relationships[id]?.[human.id]?.trust??0,trustNow=next.relationships[id]?.[human.id]?.trust??0;
      if(trustNow<trustBefore)emit(id,{...base,id:`${next.mainMatchId}:broken:${c.id}:${id}`,kind:'BETRAYED',targetId:human.id,severity:65});
    }
  }
  if(next.m2?.playerSquad&&next.m2.playerSquad.id!==previous.m2?.playerSquad?.id){
    for(const id of next.m2.playerSquad.members.filter(id=>next.m2!.poachedIds.includes(id)&&!previous.m2?.poachedIds.includes(id)))emit(id,{...base,id:`${next.sessionId}:${next.day}:poach-saved:${id}`,kind:'SAVED',targetId:human.id,severity:60});
    const largest=Math.max(0,...next.m2.npcSquads.map(g=>g.members.length));
    next={...next,players:next.players.map(p=>p.id==='su-wan'&&next.m2!.playerSquad!.members.includes(p.id)&&next.m2!.playerSquad!.members.length>=largest?{...p,psyche:recordTellObservation(p.psyche!,p,{id:'bai-majority',day:next.day,gameId,eventId:`${next.sessionId}:squad:${next.m2!.playerSquad!.id}`})}:p)};
  }
  return writeCampaignPsyches(next,next.players);
}
export function psycheMap(players:readonly Player[]):Record<string,NpcPsyche>{return Object.fromEntries(players.filter(p=>p.psyche).map(p=>[p.id,readPsyche(p.psyche,p)]));}
