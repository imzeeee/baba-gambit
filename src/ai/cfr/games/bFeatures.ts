import type {Bw2Observation} from '../../../minigames/blackWhite2/engine';
import type {ChoiceObservation} from '../../../minigames/choiceHoldem/engine';
import type {ZeroObservation} from '../../../minigames/zeroNim/engine';
import type {GradationObservation} from '../../../minigames/gradation/engine';
import type {DottyObservation} from '../../../minigames/dotty/engine';
import {observableChoiceEquity} from './choiceEquity';

/** Shared, lossy public/own feature contracts; no table or engine code is imported here. */
export const signBucket=(difference:number)=>difference<0?0:difference>0?2:1;
export function bw2Features(o:Bw2Observation){return {late:Number(o.round>=7),difference:signBucket(o.wins[o.actorId]!-o.wins[o.opponentId]!),budget:o.ownBalance<20?0:o.ownBalance<60?1:2,lamps:o.opponentLamps,signal:o.signals[o.opponentId]?.color==='BLACK'?1:o.signals[o.opponentId]?.color==='WHITE'?2:0};}
export const bw2Key=(f:ReturnType<typeof bw2Features>)=>`B${f.late}${f.difference}${f.budget}${f.lamps}${f.signal}`;
export const bw2InfoSetKey=(o:Bw2Observation)=>bw2Key(bw2Features(o));

/** Rank repetition and straight tension use only the observation's legally known cards. */
export function choiceStrength(cards:readonly number[]){
 const rank=(hand:readonly number[])=>{const groups=Object.values(hand.reduce<Record<number,number>>((out,n)=>(out[n]=(out[n]??0)+1,out),{})).sort((a,b)=>b-a);return groups[0]===4?6:groups[0]===3&&groups[1]===2?5:groups.length===5?4:groups[0]===3?3:groups[0]===2&&groups[1]===2?2:groups[0]===2?1:0;};
 const strength=cards.length>=5?rank(cards):[1,2,3,4,5].filter(n=>cards.filter(c=>c===n).length<4).map(n=>rank([...cards,n])).reduce<number>((a,b)=>a+b,0)/Math.max(1,[1,2,3,4,5].filter(n=>cards.filter(c=>c===n).length<4).length);
 return strength<1.7?0:strength<3.6?1:2;
}
export function choiceTexture(cards:readonly number[]){const largest=Math.max(0,...[1,2,3,4,5].map(n=>cards.filter(c=>c===n).length));return largest>=3?2:largest===2?1:0;}
export function choiceFeatures(o:ChoiceObservation){const stage=o.status==='ARRANGE'?'A':o.status==='CHOOSE'?'C':'B',strength=stage==='B'?Math.min(4,Math.floor(observableChoiceEquity(o)*5)):choiceStrength([...o.ownCards,...o.publicCards]),texture=choiceTexture(o.publicCards),open=o.offer?o.offer.open<=2?0:o.offer.open===3?1:2:0,price=o.limits.toCall===0?0:o.limits.toCall<=o.pot*.35?1:2;return {stage,strength,texture,open,price,street:o.street===2?1:0};}
export const choiceKey=(f:ReturnType<typeof choiceFeatures>)=>f.stage==='B'?`HQ${f.strength}${f.texture}${f.price}${f.street}`:`H${f.stage}${f.strength}${f.texture}${f.open}`;
export const choiceInfoSetKey=(o:ChoiceObservation)=>choiceKey(choiceFeatures(o));

export function zeroFeatures(o:ZeroObservation){const cards=o.ownCards.map(c=>c.value),zeros=Math.min(2,cards.filter(v=>v===0).length),range=Math.max(0,...cards),short=Number(cards.length<=2),price=o.limits.toCall===0?0:o.limits.toCall<=o.pot*.35?1:2;return {play:o.status==='PLAY',sum:o.total,zeros,range,short,price,raises:Math.min(2,o.raises)};}
export const zeroKey=(f:ReturnType<typeof zeroFeatures>)=>f.play?`ZP${f.sum}${f.zeros}${f.range}${f.short}`:`ZB${f.zeros}${f.range}${f.short}${f.price}${f.raises}`;
export const zeroInfoSetKey=(o:ZeroObservation)=>zeroKey(zeroFeatures(o));

export function gradationFeatures(o:GradationObservation){const own=o.ownValues.filter((_,i)=>!o.ownUsed.includes(i)),mask=Number(own.some(v=>v<=3))+2*Number(own.some(v=>v>=4&&v<=6))+4*Number(own.some(v=>v>=7)),ranges=o.ranges.filter(r=>!r.used),mean=ranges.reduce((n,r)=>n+(r.min+r.max)*.5,0)/Math.max(1,ranges.length);return {late:Number(o.round>=5),difference:signBucket(o.wins[o.actorId]!-o.wins[o.opponentId]!),mask,enemy:mean<=3?0:mean<=6?1:2};}
export const gradationKey=(f:ReturnType<typeof gradationFeatures>)=>`G${f.late}${f.difference}${f.mask}${f.enemy}`;
export const gradationInfoSetKey=(o:GradationObservation)=>gradationKey(gradationFeatures(o));

export function dottyFeatures(o:DottyObservation){const bounds=o.publicBounds[o.opponentId]!,width=bounds.high-bounds.low+1;return {beads:Math.min(2,Math.floor((o.ownBeads-1)/4)),width:width<=3?0:width<=6?1:2,tower:Number(!o.towerUsed[o.actorId]),density:Math.min(2,Math.floor(o.guesses.length/3))};}
export const dottyKey=(f:ReturnType<typeof dottyFeatures>)=>`D${f.beads}${f.width}${f.tower}${f.density}`;
export const dottyInfoSetKey=(o:DottyObservation)=>dottyKey(dottyFeatures(o));
