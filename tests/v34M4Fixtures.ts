import {createConfiguredSeason} from '../src/season/engine';
import {createSeasonConfig} from '../src/v2/types';
import type {DeathMatchInitContext} from '../src/v2/pluginTypes';
export function m4Context(seed=3404,difficulty:'rookie'|'pro'|'god'='pro'):DeathMatchInitContext{
 const s=createConfiguredSeason('m4-check',createSeasonConfig('grand_5d',difficulty,seed));
 return {players:s.players.slice(0,2).map(p=>({...p,pieces:Array.from({length:6},(_,i)=>({id:`${p.id}-${i}`,source:'TRADE' as const,glyphId:'NONE' as const,isFlipped:false,rotation:0 as const}))})),contracts:[],day:1,matchId:'m4-check-duel-1',rngSeed:seed,difficulty};
}
