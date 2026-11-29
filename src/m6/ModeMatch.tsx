import {getMainPlugin,getDeathPlugin} from '../minigames/registry';
import {createRelationshipMatrix} from '../ai/relationships';
import {useMetaStore} from '../store/useMetaStore';
import type {PluginRuntimeSnapshot} from '../v2/pluginTypes';
import type {MinigameResult} from '../types/minigame';
import {modifierOf,type ModeRound} from './modes';
import type {MainMatchInitContext,DeathMatchInitContext} from '../v2/pluginTypes';

export default function ModeMatch({round,onCheckpoint,onBurn,onResult}:{round:ModeRound;onCheckpoint:(v:PluginRuntimeSnapshot)=>void;onBurn:(id:string,reason:string)=>boolean;onResult:(v:MinigameResult)=>void}){
  const modifier=modifierOf(round),Main=round.kind==='MAIN_MATCH'?getMainPlugin(round.gameId).View:null,Death=round.kind==='DEATH_MATCH'?getDeathPlugin(round.gameId).View:null;
  const common={players:round.players,contracts:[],day:1,matchId:round.matchId,rngSeed:round.seed,difficulty:round.difficulty,profileSnapshot:useMetaStore.getState().playerProfile,
    runtime:round.runtime??undefined,modifier,onBurnPiece:onBurn,onRuntimeChange:onCheckpoint,onComplete:onResult};
  const relationships=createRelationshipMatrix(round.players);
  const mainContext:MainMatchInitContext={...common,relationships,socialSignals:[]};
  const deathContext:DeathMatchInitContext=common;
  const mountedMain=Main&&modifier&&getMainPlugin(round.gameId).onModifierMount?getMainPlugin(round.gameId).onModifierMount!(mainContext,modifier):mainContext;
  const mountedDeath=Death&&modifier&&getDeathPlugin(round.gameId).onModifierMount?getDeathPlugin(round.gameId).onModifierMount!(deathContext,modifier):deathContext;
  return <section className="m6-match-host">{modifier&&<div className="m6-rule-bar" role="note" aria-label="当前规则词条"><b>规则词条 / {modifier.name}</b><span>{modifier.description}</span></div>}
    {Main?<Main key={round.matchId} {...common} {...mountedMain} relationships={mountedMain.relationships} secretContracts={mountedMain.contracts} socialSignals={mountedMain.socialSignals}/>:Death?<Death key={round.matchId} {...common} {...mountedDeath}/>:null}</section>;
}
