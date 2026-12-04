import type {Player} from '../../types/game';
import type {RandomSource} from '../../utils/rng';
import {createSeededRng} from '../../utils/rng';
import {chooseUtilityAction} from './index';
import type {ActionTag,DifficultyInput} from './types';

/** Only an actor-local observation is accepted. Never pass a referee state here. */
export function kernelActor(observation:any,explicit?:any):Player|undefined {
 const actor=explicit??observation?.actor??observation?.mentalActor??observation?.player;
 if(actor)return actor;
 if(!observation?.personality)return undefined;
 return {id:observation.actorId??'npc',name:'对手',personality:observation.personality,psyche:observation.psyche,aiBrain:observation.aiBrain} as Player;
}
const classifications:Record<string,ActionTag>={RAISE:'offense',BET:'offense',ATTACK:'offense',SHOT:'offense',SHOOT:'offense',CAPTURE:'offense',RAID:'retaliate',BETRAY:'retaliate',FOLD:'defense',PASS:'defense',STAY:'defense',CHECK:'defense',ALLY:'cooperate',BUILD:'cooperate',COOPERATE:'cooperate',CHALLENGE:'callBluff',DOUBT:'callBluff',CALL:'callBluff',BLUFF:'bluff',TOWER:'bluff'};
/** Labels contain semantics only; never a coordinate, card, bead, bid or private number. */
export function actionTags(action:unknown):ActionTag[]{
 const value=typeof action==='string'?action:action&&typeof action==='object'?String((action as any).kind??(action as any).action??(action as any).decision??(action as any).source??(action as any).strategy??''):'';
 return [classifications[value]??(typeof action==='number'&&action===0?'defense':'offense')];
}
/** The existing lawful scorer proposes its best shortlists, then the common brain mixes them. */
export function selectLegacyUtility<T>(gameId:string,observation:any,rng:RandomSource|undefined,legacy:(stream:RandomSource)=>T,explicitActor?:any,difficultyOverride?:DifficultyInput):T {
 const actor=kernelActor(observation,explicitActor),stream=rng??createSeededRng(`${gameId}:${observation?.round??0}:${actor?.id??''}`);
 if(!actor?.aiBrain?.enabled||(actor.aiBrain.legacyThroughRound??0)>=(observation?.round??1))return legacy(stream);
 const difficulty=difficultyOverride??observation?.difficulty??'pro',branches=difficulty==='rookie'?6:3,seed=Math.floor(stream()*0x100000000),rows=new Map<string,{action:T;baseScore:number;tags:ActionTag[];label:string}>();
 for(let i=0;i<branches;i++){
  const action=legacy(createSeededRng(`${seed}:${gameId}:${i}`)),key=JSON.stringify(action)??'null',old=rows.get(key),tags=actionTags(action);
  if(old)old.baseScore+=1;else rows.set(key,{action,baseScore:10-i*.15,tags,label:tags[0]!});
 }
 return chooseUtilityAction({gameId,actor,difficulty,profile:actor.aiBrain.profile,round:observation?.round??1,matchId:observation?.matchId},[...rows.values()],stream);
}
