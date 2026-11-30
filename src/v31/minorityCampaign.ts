import type {SeasonState} from '../types/season';
import type {PluginRuntimeSnapshot} from '../v2/pluginTypes';
import type {MinorityState} from '../minigames/minorityGame/engine';
import {getMinorityControlHedges,getMinorityControlSettlementFacts} from '../minigames/minorityGame/control';
import {adjustRelationship,syncPlayerMemories} from '../ai/relationships';
import {shareNewHedgeRewards} from './minorityPayments';

/** Bespoke table promises are settled separately from the pre-match contract registry. */
export function settleMinorityControlCampaign(before:SeasonState,next:SeasonState,runtime:PluginRuntimeSnapshot|undefined):SeasonState {
  if(before===next||runtime?.pluginId!=='minorityGame'||runtime.matchId!==before.mainMatchId||before.settledMainMatchIds.includes(runtime.matchId)||!next.settledMainMatchIds.includes(runtime.matchId))return next;
  const state=runtime.state as MinorityState,pairs=getMinorityControlHedges(state),facts=getMinorityControlSettlementFacts(state),seen=new Set<string>();
  let relationships=next.relationships;
  for(const fact of facts){
    if(seen.has(fact.id))continue;seen.add(fact.id);const [human,target]=fact.members;
    if(!relationships[human]?.[target])continue;
    // NPC feelings and memories have already been copied from the psyche checkpoint.
    if(fact.kept)relationships=adjustRelationship(relationships,human,target,{trust:6});
    else if(fact.betrayerId===target)relationships=adjustRelationship(relationships,human,target,{trust:-35,grudge:35});
  }
  const players=shareNewHedgeRewards(before.players,next.players,pairs);
  return {...next,players:syncPlayerMemories(players,relationships),relationships,log:pairs.length?[...next.log,'盘面对冲按约分账，只分双方本场新得匹斯，奇数余币留给原得主。']:next.log};
}
