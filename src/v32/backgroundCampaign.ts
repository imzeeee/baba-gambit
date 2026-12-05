import type {SeasonState} from '../types/season';
import {adjustRelationship,syncPlayerMemories} from '../ai/relationships';
import {readPsyche} from '../v3/psychology/engine';
import {createBackground,readBackground,getBackgroundPresentation,protagonistRoster,LEGACY_BACKGROUND_MAP,type BackgroundId,type BackgroundState} from './backgrounds';
import {readPrologueProgress} from './storyState';

export function writeBackground(season:SeasonState,background:BackgroundState):SeasonState {
  return {...season,background,players:season.players.map(p=>p.isHuman?{...p,background,roleTitle:getBackgroundPresentation(background)!.title,debtLabel:getBackgroundPresentation(background)!.debtLabel,profileStages:getBackgroundPresentation(background)!.profileStages}:p)};
}
export function modernProtagonist(season:SeasonState):SeasonState {
  return {...season,players:protagonistRoster(season.players)};
}
export function activateBackground(season:SeasonState,id:BackgroundId):SeasonState {
  const prior=readBackground(season.background??season.players.find(p=>p.isHuman)?.background);
  if(prior?.active&&prior.applied)return season;
  let next=modernProtagonist(season),background={...createBackground(id),applied:true};
  if(id==='forensic_auditor'){
    const human=next.players.find(p=>p.isHuman)!,relationships=next.players.filter(p=>!p.isHuman).reduce((matrix,p)=>adjustRelationship(matrix,p.id,human.id,{trust:-8}),next.relationships);
    next={...next,relationships,players:syncPlayerMemories(next.players,relationships).map(p=>!p.isHuman?{...p,psyche:readPsyche(p.psyche,p,relationships[p.id]?.[human.id])}:p)};
  }
  return revealAuditorClue(writeBackground({...next,backgroundPending:false},background));
}
/** Legacy keys map without retroactive trust/wealth penalties or re-dealing a current match. */
export function migrateBackground(season:SeasonState):SeasonState {
  let next=season,background=readBackground(season.background??season.players.find(p=>p.isHuman)?.background);
  const motivation=season.presentation?.comic?.motivation;
  if(!background&&motivation&&Object.hasOwn(LEGACY_BACKGROUND_MAP,motivation))background={...createBackground(LEGACY_BACKGROUND_MAP[motivation]),applied:true};
  if(background)next=writeBackground(next,background);
  return {...next,...(season.prologue?{prologue:readPrologueProgress(season.prologue,season.presentation?.comic)}:{})};
}
export function revealAuditorClue(season:SeasonState):SeasonState {
  const bg=readBackground(season.background);if(bg?.id!=='forensic_auditor'||!bg.active||season.phase!=='PRE_MATCH_SOCIAL'||!season.m2||bg.clueDays.includes(season.day))return season;
  const groups=season.m2.npcSquads.filter(g=>g.members.length>=2&&g.members.every(id=>season.players.some(p=>p.id===id&&p.isAlive))).sort((a,b)=>a.id.localeCompare(b.id));
  const group=groups.find(g=>!season.m2!.discoveredSquadIds.includes(g.id))??groups[0],anomaly=Object.keys(season.m2.anomalies).sort().find(id=>season.players.some(p=>p.id===id&&!p.isHuman&&p.isAlive));
  const actorIds=group?.members??(anomaly?[anomaly]:[]);if(!actorIds.length)return season;
  const roomId=group?.roomId??season.m2.locations[actorIds[0]!]??'hall',names=actorIds.map(id=>season.players.find(p=>p.id===id)!.name).join('／');
  const clue={day:season.day,actorIds,roomId,text:`异常流水：${names}${group?'有一笔同向密约':'偏离了常驻作息'}。`};
  const m2=group?{...season.m2,discoveredSquadIds:[...new Set([...season.m2.discoveredSquadIds,group.id])],npcSquads:season.m2.npcSquads.map(g=>g.id===group.id?{...g,discovered:true}:g)}:season.m2;
  return writeBackground({...season,m2,log:[...season.log,clue.text]},{...bg,clueDays:[...bg.clueDays,season.day],clues:[...(bg.clues??[]),clue]});
}
export function recordBackgroundBurn(season:SeasonState,matchId:string,playerId:string):SeasonState {
  const bg=readBackground(season.background),human=season.players.find(p=>p.isHuman);if(bg?.id!=='insolvency_risk'||!bg.active||human?.id!==playerId||bg.refundUsed||bg.burnMatchIds.includes(matchId))return season;
  return writeBackground(season,{...bg,burnMatchIds:[...bg.burnMatchIds,matchId]});
}
export function refundBackgroundWin(previous:SeasonState,next:SeasonState,matchId:string,winnerIds:readonly string[],kind:'MAIN_MATCH'|'DEATH_MATCH'):SeasonState {
  const bg=readBackground(next.background),human=next.players.find(p=>p.isHuman);if(next===previous||!human||bg?.id!=='insolvency_risk'||!bg.active||bg.refundUsed||!winnerIds.includes(human.id)||!bg.burnMatchIds.includes(matchId))return next;
  const coin={id:`${next.sessionId}:stop-loss-refund`,source:kind,glyphId:'NONE' as const,isFlipped:false,rotation:0 as const};
  return writeBackground({...next,players:next.players.map(p=>p.id===human.id?{...p,pieces:[...p.pieces,coin]}:p),log:[...next.log,'止损底线：本场已使用匹斯特权并获胜，追回1枚匹斯。']},{...bg,refundUsed:true});
}
