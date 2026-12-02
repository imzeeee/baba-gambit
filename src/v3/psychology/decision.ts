import type {Player,PersonalityVector} from '../../types/game';
import {getBehaviorPolicy,memoryUtility} from './engine';
import type {BehaviorContext,BehaviorPolicy} from './types';

export type MentalActor=Pick<Player,'personality'>&Partial<Pick<Player,'id'|'psyche'>>;
/** The same actor-local intent can drive a subtle tell. No cards or hidden identities enter here. */
export function mentalPolicy(actor:MentalActor,context:BehaviorContext={}):BehaviorPolicy|null {
  return actor.psyche?getBehaviorPolicy({id:actor.id??'unknown',personality:actor.personality,psyche:actor.psyche},context):null;
}
export function mentalPersonality(actor:MentalActor,context:BehaviorContext={}):PersonalityVector {
  const policy=mentalPolicy(actor,context);if(!policy)return actor.personality;
  const clamp=(v:number)=>Math.max(0,Math.min(1,v));
  return {...actor.personality,
    logic:policy.collapse==='NONE'?actor.personality.logic:Math.min(.3,actor.personality.logic),
    risk:clamp(actor.personality.risk*policy.aggression+(policy.collapse==='ALL_IN'?.65:policy.collapse==='FOLLOW'?-.75:0)),
    loyalty:clamp(actor.personality.loyalty+policy.loyaltyBias),
    vengeance:clamp(actor.personality.vengeance+(policy.revengeTargetId?.25:0))};
}
export function mentalMemory(actor:MentalActor,targetId='human') {
  return actor.psyche?memoryUtility(actor.psyche,targetId):{alliance:0,betrayal:0,voteAgainstPlayer:0,contactWithPlayer:0,targetBias:0};
}
export function forcedHeavy(policy:BehaviorPolicy|null):boolean {
  return !!policy&&(policy.collapse==='ALL_IN'||policy.bluffBias>=.5||policy.aggression>=1.7);
}
export function memoryReminder(actor:MentalActor,targetId='human'):string {
  const tag=actor.psyche?.memoryTags.filter(m=>m.targetId===targetId).sort((a,b)=>b.severity-a.severity||b.day-a.day)[0];
  if(!tag)return '';
  return `第${tag.day}天《${tag.gameName}》${tag.kind==='false_testimony_exposed'?'我出具的证词已被交叉核对，这次我会看清底稿再说。':tag.kind==='saved_by_player'?'你伸过手，那笔人情我记得。':tag.kind==='secret_protected_by_player'||tag.kind==='blood_pact_with_player'?'你替我封存秘密，这份保密承诺我会还。':tag.kind==='blackmailed_by_player'?'你拿秘密勒索我，命令结束后再算这笔账。':tag.kind==='framed_by_rumor'?'那份黑料的账，我还没算完。':tag.kind==='betrayed_by_player'||tag.kind==='broken_alliance'?'那次失约还没过去。':tag.kind==='caught_player_lying'?'你的谎话，我亲自核实过。':'你逼过我的事，我没有忘。'}`;
}
