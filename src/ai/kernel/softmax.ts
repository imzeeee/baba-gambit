import {counterWeights,multiplierForTags,normalizeDifficulty,profileCorrections} from './persona';
import type {AiCandidate,DifficultyInput,KernelRng,PersonaWeights,ProfileMetrics,ProfilerState,ScoredCandidate,SoftmaxOptions} from './types';
export const SOFTMAX_SETTINGS={rookie:{temperature:6,topK:8,decisiveGap:Infinity},master:{temperature:2.2,topK:3,decisiveGap:Infinity},gambler:{temperature:.65,topK:2,decisiveGap:18}} as const;
const draw=(rng:KernelRng)=>{const value=rng();if(!Number.isFinite(value)||value<0||value>=1)throw Error('AI随机源必须返回[0,1)。');return value;};
const finiteScore=(n:number)=>Math.max(-1e12,Math.min(1e12,n));
/** Stable, bounded pure scoring. Callers must enumerate only legally available actions. */
export function distributionForTopK<T>(candidates:readonly AiCandidate<T>[],difficulty:DifficultyInput,persona:PersonaWeights,profile:ProfilerState|ProfileMetrics|undefined,rng:KernelRng,options:SoftmaxOptions={}):ScoredCandidate<T>[] {
 if(!candidates.length)throw Error('AI合法候选集不能为空。');
 if(candidates.some(c=>!Number.isFinite(c.baseScore)||!Array.isArray(c.tags)))throw Error('AI候选必须具有有限效用分与动作标签。');
 const d=normalizeDifficulty(difficulty),defaults=SOFTMAX_SETTINGS[d],temperature=options.temperature??defaults.temperature,topK=Math.floor(options.topK??defaults.topK),tieNoise=options.tieNoise??.000001;
 if(!Number.isFinite(temperature)||temperature<=0||!Number.isFinite(topK)||topK<1||!Number.isFinite(tieNoise)||tieNoise<0)throw Error('AI温度和Top-K必须为正。');
 const counter=counterWeights(d,profile),corrections=profileCorrections(d,profile),scored=candidates.map((candidate,index)=>{const personaMultiplier=multiplierForTags(candidate.tags,persona),counterMultiplier=multiplierForTags(candidate.tags,counter),score=finiteScore(candidate.baseScore)*personaMultiplier*counterMultiplier;return {...candidate,finalScore:finiteScore(score)+(draw(rng)-.5)*tieNoise,probability:0,personaMultiplier,counterMultiplier,corrections,index};}).sort((a,b)=>b.finalScore-a.finalScore||a.index-b.index);
 const decisive=scored.filter(c=>c.decisive),gap=options.decisiveGap??defaults.decisiveGap,locked=d==='gambler'&&(decisive.length>0||scored.length>1&&scored[0]!.finalScore-scored[1]!.finalScore>gap);
 const selected=locked?[decisive[0]??scored[0]!]:scored.slice(0,Math.min(topK,scored.length)),max=Math.max(...selected.map(c=>c.finalScore)),exponents=selected.map(c=>Math.exp((c.finalScore-max)/temperature)),total=exponents.reduce((sum,n)=>sum+n,0);
 return selected.map((candidate,i)=>{const {index:_,...result}=candidate;return {...result,probability:exponents[i]!/total};});
}
export function sampleSoftmaxTopK<T>(candidates:readonly AiCandidate<T>[],difficulty:DifficultyInput,persona:PersonaWeights,profile:ProfilerState|ProfileMetrics|undefined,rng:KernelRng,options:SoftmaxOptions={}):T {return sampleDistribution(distributionForTopK(candidates,difficulty,persona,profile,rng,options),rng).action;}
export function sampleDistribution<T>(distribution:readonly ScoredCandidate<T>[],rng:KernelRng):ScoredCandidate<T>{if(!distribution.length)throw Error('AI概率分布不能为空。');const value=draw(rng);let sum=0;for(const candidate of distribution){sum+=candidate.probability;if(value<sum)return candidate;}return distribution[distribution.length-1]!;}
