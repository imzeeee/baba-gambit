import table from '../tables/eCard.cfr.json';
import {resolveCfrAction,type CfrCandidate,type CfrTable} from '../resolver';
import {eSelectKey,eStakeBand,eStakeKey} from '../keys/aFeatures';
import type {buildECardObservation} from '../../../minigames/eCard/engine';
import type {RandomSource} from '../../../utils/rng';
type Observation=ReturnType<typeof buildECardObservation>;
type Action={kind:'STAKE';amount:number}|{kind:'SELECT';index:number};
export function buildInfoSetKey(o:Observation):string{return o.status==='STAKE'?eStakeKey(o.stakeLimit,o.chips[o.opponentId]!):eSelectKey(o.side,o.ownHand.length,eStakeBand(o.stake));}
export function cfrCandidates(o:Observation):CfrCandidate<Action>[] {
 if(o.status==='STAKE'){
  return Array.from({length:o.stakeLimit},(_,i)=>{const amount=i+1;return {cfrAction:`STAKE_${amount}`,action:{kind:'STAKE' as const,amount},baseScore:12+amount*o.player.personality.risk,tags:amount>2?['offense' as const]:['defense' as const]};});
 }
 const ace=o.ownHand.findIndex(c=>c!=='CITIZEN'),civilian=o.ownHand.indexOf('CITIZEN');
 return [[ace,'ACE'],[civilian,'CIVILIAN']].filter(([i])=>Number(i)>=0).map(([i,cfrAction])=>({cfrAction:String(cfrAction),action:{kind:'SELECT',index:Number(i)},baseScore:cfrAction==='ACE'?10+3/o.ownHand.length:12,tags:cfrAction==='ACE'?['offense']:['control','defense']}));
}
export function chooseCfrECard(o:Observation,rng:RandomSource):Action{return resolveCfrAction({gameId:'eCard',actor:o.player,difficulty:o.difficulty,round:o.round},cfrCandidates(o),table as CfrTable,buildInfoSetKey(o),rng);}
