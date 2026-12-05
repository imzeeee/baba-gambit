import type {Player} from '../types/game';
import type {SeasonState} from '../types/season';
import {createSeededRng} from '../utils/rng';
import {getDeathPlugin} from '../v40/registry';
import {GAME_CATALOGUE} from '../v40/catalog';

type SelectionState=Pick<SeasonState,'phase'|'players'|'eliminationPair'>;

/** The nominated seat keeps its historic ID; a participating player may always choose. */
export function humanCanChooseDeathGame(state:SelectionState):boolean {
  const human=state.players.find(player=>player.isHuman&&player.isAlive);
  return state.phase==='DEATH_MATCH_SELECT'&&!!human&&state.eliminationPair?.includes(human.id)===true;
}

function strength(player:Player,archetype:string):number {
  const p=player.personality;
  if(archetype==='math'||archetype==='board')return p.logic;
  if(archetype==='bluff')return p.risk*.55+p.logic*.45;
  return (p.logic+1-p.loyalty)/2;
}

/** Public-personality advice only. Repeated previews never advance the campaign PRNG. */
export function recommendDeathGame(state:SeasonState):string|undefined {
  if(!humanCanChooseDeathGame(state))return undefined;
  const human=state.players.find(player=>player.isHuman)!;
  const opponent=state.players.find(player=>state.eliminationPair!.includes(player.id)&&player.id!==human.id&&player.isAlive);
  if(!opponent)return undefined;
  const ids=[...new Set(state.deathCandidates??[])];
  const rng=createSeededRng(`${state.rngSeed??state.config?.rngSeed??0}:death-advice:${state.day}:${state.duelId}:${state.deathChooserId??''}:${ids.join('|')}`);
  const options=ids.flatMap(id=>{
    try{
      const game=getDeathPlugin(id);
      const archetype=GAME_CATALOGUE.find(descriptor=>descriptor.id===id)?.aiArchetype??game.archetype;
      // Prefer the opponent's relative weak area; this does not predict any private move.
      return [{id,utility:1-strength(opponent,archetype)+strength(human,archetype)*.4+rng()*.05}];
    }catch{return [];}
  });
  options.sort((a,b)=>b.utility-a.utility);
  return options[0]?.id;
}
