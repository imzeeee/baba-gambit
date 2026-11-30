import type {SeasonState} from '../types/season';
import type {Player} from '../types/game';
import type {PluginRuntimeSnapshot} from '../v2/pluginTypes';
import type {LedgerFrame} from './ledger';

export function seasonPublicFrame(season:SeasonState):LedgerFrame {
  return {gameId:'season',matchId:`${season.sessionId}:visible-resources`,round:season.day,
    actors:season.players.map(p=>({id:p.id,name:p.name,codename:p.codename})),
    events:season.players.map(p=>({id:`pieces-${p.id}`,actorId:p.id,round:season.day,kind:'pieces',value:p.pieces.length,label:p.isAlive?'当前公开余额':'已淘汰，余额已转移'}))};
}
/** Saved game histories are the ledger source; no second private telemetry store is created. */
export function collectSeasonLedger(season:SeasonState,runtimes:Record<string,PluginRuntimeSnapshot>,project:(runtime:PluginRuntimeSnapshot,players:Player[],humanId:string)=>LedgerFrame):LedgerFrame[]{
  const humanId=season.players.find(p=>p.isHuman)?.id??'human';
  const frames=Object.values(runtimes??{}).filter(r=>r&&typeof r.matchId==='string'&&r.matchId.startsWith(`${season.sessionId}-`)).map(r=>{
    const pair=r.matchId===`${season.sessionId}-duel-${season.duelId}`&&season.eliminationPair
      ?season.eliminationPair.map(id=>season.players.find(p=>p.id===id)).filter((p):p is Player=>!!p):season.players;
    return project(r,pair,humanId);
  });
  return [...frames,seasonPublicFrame(season)];
}
