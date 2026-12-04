import {counterWeights,multiplierForTags,normalizeDifficulty} from '../kernel/persona';
import {readProfileMetrics} from '../kernel/profiler';
import type {ActionTag,DifficultyInput,PersonaWeights} from '../kernel/types';
import type {IsmctsPreset,IsmctsProfile,IsmctsPrng,IsmctsRoot} from './types';

export const ISMCTS_PRESETS={
 rookie:{iterations:24,maxDepth:4,temperature:.30,topK:8},
 master:{iterations:120,maxDepth:5,temperature:.12,topK:2},
 gambler:{iterations:320,maxDepth:6,temperature:.035,topK:2},
} satisfies Record<string,IsmctsPreset>;
export function checkedDraw(rng:IsmctsPrng):number {const n=rng();if(!Number.isFinite(n)||n<0||n>=1)throw Error('Search PRNG must return a finite value in [0,1).');return n;}
export function pickWeighted<T>(rows:readonly {value:T;weight:number}[],rng:IsmctsPrng):T {
 if(!rows.length)throw Error('Search action pool is empty.');
 const sum=rows.reduce((n,r)=>n+Math.max(0,Number.isFinite(r.weight)?r.weight:0),0),draw=checkedDraw(rng);if(sum<=0)return rows[Math.min(rows.length-1,Math.floor(draw*rows.length))]!.value;
 let cumulative=0;for(const row of rows){cumulative+=Math.max(0,Number.isFinite(row.weight)?row.weight:0)/sum;if(draw<cumulative)return row.value;}return rows[rows.length-1]!.value;
}
/** The public profiler alters simulated opponent style, with rookie deliberately ignoring it. */
export function rolloutAction<Action>(actions:readonly Action[],rng:IsmctsPrng,difficulty:DifficultyInput,tags:((action:Action)=>readonly ActionTag[])|undefined,profile?:IsmctsProfile,opponentStyle=false):Action {
 const tier=normalizeDifficulty(difficulty),strength=tier==='rookie'?0:tier==='master'?.5:1,m=readProfileMetrics(profile),style:PersonaWeights={offense:1+strength*(m.aggressionRate-.5),bluff:1+strength*(m.bluffRate-.5),defense:1+strength*(m.conservatismRate-.5),callBluff:1+strength*(m.trapRate-.5),cooperate:1-strength*(m.betrayalRate-.5),retaliate:1+strength*(m.betrayalRate-.5)};
 const weights=opponentStyle?style:counterWeights(difficulty,profile);return pickWeighted(actions.map(action=>({value:action,weight:tags?multiplierForTags(tags(action),weights):1})),rng);
}
/** UCB's exploration uses the child's availability rather than all parent visits. */
export function availabilityUcb(visits:number,totalReward:number,availability:number,exploration=Math.SQRT2,opponent=false):number {
 if(visits===0)return Infinity;
 const mean=totalReward/visits;
 return (opponent?1-mean:mean)+exploration*Math.sqrt(Math.log(Math.max(1,availability))/visits);
}
/** Visits and win rate are primary. Persona and bounded public-profile tilt cannot erase a root. */
export function rootPolicy<Action>(roots:readonly IsmctsRoot<Action>[],difficulty:DifficultyInput,tags:((action:Action)=>readonly ActionTag[])|undefined,profile?:IsmctsProfile,persona?:PersonaWeights):number[] {
 if(!roots.length)throw Error('Search has no immediate legal actions.');
 const tier=normalizeDifficulty(difficulty),preset=ISMCTS_PRESETS[tier],maximum=Math.max(1,...roots.map(r=>r.visits));
 const scored=roots.map((root,index)=>({index,score:(tier==='rookie'?.55:.8)*root.winRate+(tier==='rookie'?.45:.2)*(root.visits/maximum)+(persona&&tags?.(root.action).length ? .025*Math.log(multiplierForTags(tags(root.action),persona)):0)})).sort((a,b)=>b.score-a.score||b.index-a.index);
 const selected=scored.slice(0,Math.min(preset.topK,scored.length)),max=selected[0]!.score,raw=selected.map(r=>Math.exp((r.score-max)/preset.temperature)),sum=raw.reduce((a,b)=>a+b,0),probabilities=roots.map(()=>0);
 selected.forEach((row,i)=>{probabilities[row.index]=raw[i]!/sum;});
 const counter=counterWeights(difficulty,profile),adjusted=roots.map((r,i)=>probabilities[i]!*(tags?multiplierForTags(tags(r.action),counter):1)),total=adjusted.reduce((a,b)=>a+b,0),tilt=tier==='rookie'?0:tier==='master'?.12:.20;
 return probabilities.map((p,i)=>(1-tilt)*p+tilt*(total>0?adjusted[i]!/total:p));
}
