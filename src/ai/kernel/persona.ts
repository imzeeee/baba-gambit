import {readProfileMetrics} from './profiler';
import {PERSONA_AXES,type ActionTag,type DifficultyInput,type KernelActor,type KernelDifficulty,type PersonaAxis,type PersonaWeights,type ProfileMetrics,type ProfilerState} from './types';
const clamp=(v:number,min=.15,max=3.5)=>Math.max(min,Math.min(max,Number.isFinite(v)?v:1));
const unit=(v:number|undefined,fallback=.5)=>Math.max(0,Math.min(1,Number.isFinite(v)?v!:fallback));
export const normalizeDifficulty=(difficulty:DifficultyInput):KernelDifficulty=>difficulty==='god'||difficulty==='gambler'?'gambler':difficulty==='pro'||difficulty==='master'?'master':'rookie';
export function normalizeActionTag(tag:ActionTag):PersonaAxis {return tag==='abstain'?'defense':tag==='control'?'offense':tag==='betray'?'retaliate':PERSONA_AXES.includes(tag as PersonaAxis)?tag as PersonaAxis:'defense';}
export function personaWeights(actor:KernelActor):PersonaWeights {
 const {logic:l,risk:r,loyalty:y,vengeance:v}=actor.personality,p=unit((actor.psyche?.panic??0)/100*(actor.foodPersona?.panicSensitivity??1),0),trust=unit((actor.psyche?.trust??actor.memory?.trustTowardPlayer??50)/100),grudge=unit((actor.psyche?.grudge??0)/100,0);
 const weights:PersonaWeights={offense:.65+unit(r)+.35*unit(v)-.3*unit(l)+.35*p,bluff:.55+.75*unit(r)+.45*(1-unit(l))+.3*(1-unit(y))+.3*p,defense:.65+.8*unit(l)+.6*(1-unit(r)),callBluff:.6+.8*unit(l)+.4*unit(v)+.35*grudge,cooperate:.45+.8*unit(y)+.6*trust-.55*grudge-.25*p,retaliate:.4+.8*unit(v)+.9*grudge+.3*(1-trust)};
 if(p>.8){const aggressive=unit(r)>=.5;weights.offense*=aggressive?1.8:.45;weights.bluff*=aggressive?1.5:.6;weights.defense*=aggressive?.6:1.8;}
 return Object.fromEntries(PERSONA_AXES.map(k=>[k,clamp(weights[k]*(actor.foodPersona?.[k]??1))])) as PersonaWeights;
}

/** Profile acuity scales only adjudicated observations. It cannot introduce hidden facts.
 * Missing v4.2 traits return the identical input, preserving all legacy baselines. */
export function personaProfile(actor:KernelActor,profile?:ProfilerState|ProfileMetrics):ProfilerState|ProfileMetrics|undefined {
 if(!actor.foodPersona)return profile;
 const metrics=readProfileMetrics(profile),sensitivity=actor.foodPersona.profileSensitivity;
 return {...metrics,...Object.fromEntries((['bluffRate','aggressionRate','betrayalRate','conservatismRate','trapRate'] as const).map(key=>[key,unit(.5+(metrics[key]-.5)*sensitivity)]))};
}
export function personaSamplingOptions(actor:KernelActor,difficulty:DifficultyInput):{temperature?:number} {
 if(!actor.foodPersona)return {};
 const base={rookie:6,master:2.2,gambler:.65}[normalizeDifficulty(difficulty)];
 return {temperature:base*Math.max(.2,Math.min(2,actor.foodPersona.temperatureScale))};
}
export function counterWeights(difficulty:DifficultyInput,profile?:ProfilerState|ProfileMetrics):PersonaWeights {
 const d=normalizeDifficulty(difficulty),strength=d==='rookie'?0:d==='master'?.5:1,m=readProfileMetrics(profile),weights=Object.fromEntries(PERSONA_AXES.map(k=>[k,1])) as PersonaWeights;
 if(!strength)return weights;
 const bluff=Math.max(0,m.bluffRate-.6),conservative=Math.max(0,m.conservatismRate-.65),betrayal=Math.max(0,m.betrayalRate-.55),aggression=Math.max(0,m.aggressionRate-.65),trap=Math.max(0,m.trapRate-.6);
 weights.callBluff+=strength*(2.4*bluff+.7*aggression+.8*trap);
 weights.offense+=strength*(2*conservative-.5*trap);
 weights.bluff+=strength*2.2*conservative;
 weights.defense+=strength*(2*betrayal+.7*aggression+1.2*trap);
 weights.retaliate+=strength*(2.4*betrayal+(d==='gambler'?.6*betrayal:0));
 weights.cooperate-=strength*1.6*betrayal;
 return Object.fromEntries(PERSONA_AXES.map(k=>[k,clamp(weights[k])])) as PersonaWeights;
}
export function multiplierForTags(tags:readonly ActionTag[],weights:PersonaWeights):number {const axes=[...new Set(tags.map(normalizeActionTag))];return axes.length?Math.exp(axes.reduce((sum,k)=>sum+Math.log(clamp(weights[k])),0)/axes.length):1;}
export function profileCorrections(difficulty:DifficultyInput,profile?:ProfilerState|ProfileMetrics):string[]{const weights=counterWeights(difficulty,profile);return PERSONA_AXES.filter(k=>Math.abs(weights[k]-1)>.001).map(k=>`${k}:${weights[k]>1?'up':'down'}`);}
