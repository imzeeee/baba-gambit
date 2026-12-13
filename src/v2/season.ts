import type { SeasonState } from '../types/season';
import type { MainGameId } from '../types/mainMatch';
import { listMainMetadata } from '../minigames/catalog';
import { shuffle, type RandomSource } from '../utils/rng';
import {hasChefModifier,CHEF_INTENSE_DEATH_GAMES,type ChefModifierId} from '../season/chefModifiers';

export const getSeasonDays = (state: Pick<SeasonState, 'config'>): number => state.config?.days ?? 3;
export const getSeasonActionPoints = (state: Pick<SeasonState, 'config'>): number => state.config?.mode === 'grand_5d' ? 4 : 3;

/** Exhaust each current pool before starting a new shuffled cycle; avoid boundary repeats when possible. */
export function drawMainSchedule(days: number, rng: RandomSource, pool: readonly MainGameId[] = listMainMetadata().map((entry) => entry.id)): MainGameId[] {
  if (!Number.isInteger(days) || days < 1 || pool.length === 0 || new Set(pool).size !== pool.length) throw new Error('主赛赛程池无效。');
  const result: MainGameId[] = [];
  while (result.length < days) {
    const cycle = shuffle(pool, rng);
    if (cycle.length > 1 && result.at(-1) === cycle[0]) [cycle[0], cycle[1]] = [cycle[1]!, cycle[0]!];
    result.push(...cycle.slice(0, days - result.length));
  }
  return result;
}

/** Candidate ids are injected so future registries can grow without changing the season state machine. */
export function drawDeathCandidates(pool: readonly string[], rng: RandomSource,chefModifiers?:readonly ChefModifierId[]): string[] {
  const unique = [...new Set(pool)];
  if (!unique.length || unique.some((id) => !id.trim())) throw new Error('没有可用的淘汰赛插件。');
  if(!hasChefModifier(chefModifiers,'master_chef_ai'))return shuffle(unique, rng).slice(0, 3);
  // Weighted sampling without replacement, fixed three draws and no hidden game state.
  const remaining=[...unique],out:string[]=[];
  while(out.length<3&&remaining.length){const weight=(id:string)=>(CHEF_INTENSE_DEATH_GAMES as readonly string[]).includes(id)?1.35:1;let draw=rng()*remaining.reduce((n,id)=>n+weight(id),0),index=0;while(index<remaining.length-1&&draw>=weight(remaining[index]!)){draw-=weight(remaining[index]!);index++;}out.push(remaining.splice(index,1)[0]!);}
  return out;
}

/** Fit a seeded schedule to known daily seat counts without changing a compatible historical draw. */
export function fitMainSchedule(schedule:readonly MainGameId[],counts:readonly number[]):MainGameId[]{
 const pool=listMainMetadata(),out=[...schedule];
 const fits=(id:string,count:number)=>{const g=pool.find(g=>g.id===id);return !!g&&count>=g.minPlayers&&count<=g.maxPlayers;};
 for(let i=0;i<out.length;i++)if(!fits(out[i]!,counts[i]!)){
  const swap=out.findIndex((id,j)=>j>i&&fits(id,counts[i]!)&&fits(out[i]!,counts[j]!));
  if(swap>=0)[out[i],out[swap]]=[out[swap]!,out[i]!];
  else{const replacement=pool.find(g=>fits(g.id,counts[i]!)&&!out.includes(g.id))??pool.find(g=>fits(g.id,counts[i]!));if(!replacement)throw Error('当前人数没有可入席主赛。');out[i]=replacement.id;}
 }
 return out;
}
