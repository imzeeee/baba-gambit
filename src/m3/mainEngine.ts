import {selectLegacyUtility} from '../ai/kernel/legacy';
import {registerEngineRuntime} from '../v2/engineRuntimeRegistry';
import {resolveIntelDirective,getIntelTarget} from '../v3/intrigue/intel';
import {latestLoophole,type WithLoopholes} from '../v3/intrigue/loopholeTypes';
import type { Player } from '../types/game';
import type { SecretContract,MainSocialSignal } from '../types/social';
import type { MainMatchInitContext } from '../v2/pluginTypes';
import type { ContractBreach, MainMatchResult } from '../types/mainMatch';
import type { PlayerProfile } from '../types/meta';
import { sampleSoftmax } from '../ai/utilityCore';
import type { RandomSource } from '../utils/rng';
import {validM3Players} from './validation';
import {modifierRoundLimit} from '../m6/modifiers';
import {mentalPolicy,mentalPersonality,mentalMemory,forcedHeavy} from '../v3/psychology/decision';
import {publicLeaderThreat} from '../v2/difficulty';

export type NewMainId = 'commonsPlunder' | 'goldenMean';
export type CommonsChoice = 'FARM' | 'BUILD' | 'RAID';
export type MainChoice = CommonsChoice | number;
export interface NewMainRound {round:number; choices:Record<string,MainChoice>; gains:Record<string,number>; target?:number; invalidIds:string[]; summary:string}
export interface NewMainState extends WithLoopholes {
  gameId:NewMainId; matchId:string; day:number; round:number; maxRounds:number;
  status:'DECLARE'|'CHOOSING'|'AWAITING_REVEAL'|'ROUND_RESULT'|'FINISHED';
  players:Player[]; contracts:SecretContract[]; scores:Record<string,number>; choices:Record<string,MainChoice>;
  history:NewMainRound[]; breaches:ContractBreach[]; keptPacts:{contractId:string;round:number}[];
  protectionIds:string[]; peek:Record<string,{targetId:string;band:string}>; burnRounds:Record<string,number[]>;
  difficulty:'rookie'|'pro'|'god'; profileSnapshot:Partial<PlayerProfile>; m2Enabled:boolean;
  modifier?: MainMatchInitContext['modifier'];
  socialSignals:MainSocialSignal[];
}
const clone=<T,>(value:T):T=>structuredClone(value);
export const COMMONS_LABELS:Record<CommonsChoice,string>={FARM:'独耕',BUILD:'共筑',RAID:'掠夺'};
export function createNewMain(gameId:NewMainId,ctx:MainMatchInitContext):NewMainState {
  if(ctx.players.length<3||ctx.players.length>8||new Set(ctx.players.map(p=>p.id)).size!==ctx.players.length) throw new Error('主赛需要3–8名不同参赛者。');
  return {gameId,matchId:ctx.matchId,day:ctx.day,round:1,maxRounds:modifierRoundLimit(gameId==='commonsPlunder'?6:5,ctx.modifier),status:'DECLARE',
    players:clone(ctx.players),contracts:clone(ctx.contracts),scores:Object.fromEntries(ctx.players.map(p=>[p.id,0])),choices:{},history:[],breaches:[],keptPacts:[],
    protectionIds:[],peek:{},burnRounds:{},difficulty:ctx.difficulty??'pro',profileSnapshot:clone(ctx.profileSnapshot??{}),m2Enabled:ctx.m2Enabled??false,...(ctx.modifier?{modifier:clone(ctx.modifier)}:{}),socialSignals:clone(ctx.socialSignals)};
}
function livePacts(s:NewMainState,id:string) {return s.contracts.filter(c=>!c.isBroken&&c.dayCreated===s.day&&c.members.includes(id)&&c.tactical&&s.round<=c.tactical.roundsCovered);}
/** Decision input contains no current sealed choice belonging to any other actor. */
export function buildNewMainObservation(s:NewMainState,actorId:string) {
  const actor=s.players.find(p=>p.id===actorId); if(!actor) throw new Error('决策者无效。');
  const threat=publicLeaderThreat(s.players,actorId,s.modifier?.hideMidStats?{}:s.scores);
  return {gameId:s.gameId,...(threat?{leaderThreat:threat}:{}),...(s.matchId?{matchId:s.matchId}:{}),round:s.round,actor:clone(actor),players:s.players.map(p=>({id:p.id,codename:p.codename,pieces:p.pieces.length})),
    scores:s.modifier?.hideMidStats?{}:{...s.scores},history:clone(s.history).map(h=>s.modifier?.hideMidStats?{...h,gains:{},summary:'迷雾遮蔽本轮得分，公开选项仍可推理。'}:h),contracts:clone(livePacts(s,actorId)).map(c=>({...c,plannedBetrayerIds:c.plannedBetrayerIds.filter(id=>id===actorId)})),
    difficulty:s.difficulty,profile:clone(s.profileSnapshot),signals:clone(s.socialSignals.filter(signal=>signal.observerId===actorId))};
}
type Observation=ReturnType<typeof buildNewMainObservation>;
function promiseChoice(c:SecretContract,id:string,gameId:NewMainId):MainChoice|null {
  const first=c.members[0]===id;
  if(gameId==='commonsPlunder') return c.tactical?.type==='commons_pact'?'BUILD':c.tactical?.type==='commons_trap'?(first?'RAID':'BUILD'):null;
  return null;
}
export function chooseNewMainLegacyV40(o:Observation,rng:RandomSource):MainChoice {
  const command=resolveIntelDirective(o.actor,o.gameId,o.matchId??'')?.command;
  if(command?.kind==='BUILD')return 'BUILD';
  if(command?.kind==='LOW_NUMBER')return 0;
  const leading=Object.keys(o.scores).length>0&&o.scores[o.actor.id]===Math.max(...Object.values(o.scores));
  const teamIds=new Set(o.contracts.flatMap(c=>c.members)),teamScores=o.players.filter(p=>teamIds.has(p.id)).map(p=>o.scores[p.id]??0),outsiderScores=o.players.filter(p=>!teamIds.has(p.id)).map(p=>o.scores[p.id]??0);
  const teamLosing=teamScores.length>0&&outsiderScores.length>0&&teamScores.reduce((a,b)=>a+b,0)/teamScores.length<outsiderScores.reduce((a,b)=>a+b,0)/outsiderScores.length;
  const policy=mentalPolicy(o.actor,{gameId:o.gameId,round:o.round,leading,alliedWithPlayer:o.contracts.some(c=>c.members.includes('human')),teamLosing});
  const p=mentalPersonality(o.actor,{gameId:o.gameId,round:o.round,leading}), own=o.contracts;
  const faithful=policy?.noFirstBetrayal&&o.gameId==='commonsPlunder'?own.map(c=>promiseChoice(c,o.actor.id,o.gameId)).find(Boolean):null;
  if(faithful)return faithful;
  if(o.gameId==='commonsPlunder'&&forcedHeavy(policy)&&!policy?.noFirstBetrayal)return 'RAID';
  if(o.gameId==='commonsPlunder'&&policy?.collapse==='FOLLOW'){
    const previous=o.history.at(-1),choices=previous?Object.values(previous.choices):[];
    return choices.filter(c=>c==='BUILD').length>=choices.filter(c=>c==='FARM').length?'BUILD':'FARM';
  }
  const intention=own.find(c=>c.plannedBetrayerIds.includes(o.actor.id));
  const signal=own.map(c=>c.tactical?.signal).find(Boolean);
  const keep=policy?.noFirstBetrayal?true:!intention || (signal==='warn'&&rng()<.45);
  if(o.gameId==='commonsPlunder') {
    const old=o.history.flatMap(h=>Object.values(h.choices));
    const raidRate=old.length?old.filter(x=>x==='RAID').length/old.length:.22;
    const career=(o.profile.commonsPacts??0)>0?(o.profile.commonsBetrayals??0)/o.profile.commonsPacts!:(o.profile.betrayalsCommitted??0)/Math.max(1,o.profile.agreementsMade??0);
    const raidPrediction=o.difficulty==='rookie'?.2:o.difficulty==='god'?Math.min(.8,raidRate+career*.25):raidRate;
    const others=o.players.length-1;
    const alone=Math.pow(1-raidPrediction,others);
    const utilities={FARM:2.4+(1-p.risk),BUILD:5*(1-raidPrediction*.8)+p.loyalty,RAID:alone*others*3+p.risk*2};
    if(o.leaderThreat){
      const recent=o.history.at(-1)?.choices[o.leaderThreat.targetId];
      if(recent==='RAID')utilities.FARM+=o.leaderThreat.weight*4;
      else utilities.RAID+=o.leaderThreat.weight*5;
    }
    if(policy){
      const memory=mentalMemory(o.actor);
      utilities.RAID+=memory.voteAgainstPlayer*6+(policy.revengeTargetId&&o.history.at(-1)?.choices[policy.revengeTargetId]==='BUILD'?8:0);
      utilities.BUILD+=memory.alliance*3+policy.loyaltyBias*5;
      if(policy.abandonLosingGroup)utilities.RAID+=8;
    }
    utilities.BUILD+=o.signals.reduce((n,signal)=>n+(signal.stance==='COOPERATIVE'?4:signal.stance==='DECEPTIVE'?-3:0)*signal.weight,0);
    const promised=own.map(c=>promiseChoice(c,o.actor.id,o.gameId)).find(Boolean);
    if(promised&&keep) utilities[promised as CommonsChoice]+=10+p.loyalty*8;
    if(intention&&!keep) {utilities.RAID+=9;utilities.BUILD-=4;}
    if(signal==='switch') utilities.FARM+=2;
    if(o.actor.pieces.length<=1&&p.risk<.5) utilities.FARM+=2;
    return sampleSoftmax(Object.entries(utilities).map(([action,utility])=>({action:action as CommonsChoice,utility:utility*10})),o.difficulty==='rookie'?.3:p.logic,rng);
  }
  const previous=o.history.at(-1);
  const base=previous?Object.values(previous.choices).reduce<number>((a,b)=>a+Number(b),0)/o.players.length:50;
  const baseDepth=policy&&policy.signatureIds.includes('gu-level')?policy.reasoningLevel:o.difficulty==='rookie'?1:o.difficulty==='god'?3:2;
  const depth=o.leaderThreat?Math.min(3,baseDepth+1):baseDepth;
  const jitter=(o.difficulty==='rookie'?22:o.difficulty==='god'?5:10)*(o.leaderThreat?.5:1);
  let number=Math.round(base*Math.pow(.8,depth)+(rng()-.5)*jitter);
  if(policy?.collapse==='FOLLOW'&&previous){const values=Object.values(previous.choices).map(Number);number=values.sort((a,b)=>values.filter(n=>n===b).length-values.filter(n=>n===a).length)[0]??number;}
  if(policy?.collapse==='ALL_IN')number=100;
  const pact=own.find(c=>['mean_anchor','mean_split'].includes(c.tactical?.type??''));
  if(pact&&keep) {
    const first=pact.members[0]===o.actor.id;
    number=pact.tactical?.type==='mean_anchor'?(first?80+Math.floor(rng()*21):Math.round((90+(o.players.length-1)*base*.64)/o.players.length*.8))
      :first?Math.floor(rng()*34):34+(Number(o.actor.codename)*3+Math.floor(rng()*10))%33;
  } else if(pact) number=Math.round(base*.8+8*rng());
  if(signal==='switch') number+=rng()<.5?-3:3;
  return Math.max(0,Math.min(100,number));
}
export function prepareNewMain(s:NewMainState,rng:RandomSource):NewMainState {
  if(s.status!=='DECLARE') throw new Error('本轮已封存。');
  const socialSignals=[...s.socialSignals];
  if(s.gameId==='commonsPlunder'&&s.m2Enabled)for(const c of s.contracts.filter(c=>!c.isBroken&&c.tactical?.type==='commons_trap'&&c.tactical.targetId&&s.round<=c.tactical.roundsCovered)) socialSignals.push({id:`${c.id}-lure-${s.round}`,day:s.day,kind:'RUMOR',observerId:c.tactical!.targetId!,subjectId:c.members[1],stance:'COOPERATIVE',weight:.8,truthful:false});
  const prepared={...s,socialSignals},choices:Record<string,MainChoice>={};
  for(const p of s.players.filter(p=>!p.isHuman)) {
    const directive=resolveIntelDirective(p,s.gameId,s.matchId),target=getIntelTarget(p,s.gameId,s.matchId);
    choices[p.id]=directive?.command?.kind==='BUILD'?'BUILD':directive?.command?.kind==='LOW_NUMBER'?0:latestLoophole(s,'commonsPlunder',s.round)?.targetId===p.id?'RAID':target&&s.gameId==='commonsPlunder'?'RAID':target&&s.gameId==='goldenMean'&&s.round>=2&&typeof s.history.at(-1)?.choices[target]==='number'?s.history.at(-1)!.choices[target]!:chooseNewMain(buildNewMainObservation(prepared,p.id),rng);
  }
  return {...prepared,status:'CHOOSING',choices};
}
export function lockNewMain(s:NewMainState,id:string,value:MainChoice):NewMainState {
  if(s.status!=='CHOOSING'||!s.players.some(p=>p.id===id)||s.choices[id]!==undefined) throw new Error('不能重复封存。');
  if(s.gameId==='commonsPlunder'?!['FARM','BUILD','RAID'].includes(String(value)):!Number.isInteger(value)||Number(value)<0||Number(value)>100) throw new Error('选择无效。');
  const choices={...s.choices,[id]:value};
  return {...s,choices,status:Object.keys(choices).length===s.players.length?'AWAITING_REVEAL':'CHOOSING'};
}
export function commonsPayoffs(choices:Record<string,MainChoice>,protectedIds:readonly string[]=[]) {
  const ids=Object.keys(choices),builders=ids.filter(id=>choices[id]==='BUILD'),raiders=ids.filter(id=>choices[id]==='RAID');
  const gains=Object.fromEntries(ids.map(id=>[id,choices[id]==='FARM'?2:0]));
  const pool=builders.length*4+Math.floor(builders.length*builders.length/2),share=builders.length?Math.floor(pool/builders.length):0;
  for(const [index,id]of builders.entries()) gains[id]=share+(index<pool-share*builders.length?1:0);
  if(raiders.length===1) {let stolen=0;for(const id of builders) if(!protectedIds.includes(id)){stolen+=gains[id]!;gains[id]=0;} gains[raiders[0]!]=stolen;}
  return gains;
}
/** Integer-scaled distance keeps exact hits and ties free of floating-point ambiguity. */
export function goldenPayoffs(choices:Record<string,number>,round:number) {
  const ids=Object.keys(choices),sum=Object.values(choices).reduce((a,b)=>a+b,0),n=ids.length;
  const invalidIds=round>=2?ids.filter(id=>ids.some(other=>other!==id&&choices[other]===choices[id])):[];
  const eligible=ids.filter(id=>!invalidIds.includes(id));
  let winners:string[]=[];
  if(round>=4&&n===2&&Object.values(choices).includes(0)&&Object.values(choices).includes(100)) winners=ids.filter(id=>choices[id]===100);
  else if(eligible.length) {const distance=Math.min(...eligible.map(id=>Math.abs(choices[id]!*5*n-sum*4)));winners=eligible.filter(id=>Math.abs(choices[id]!*5*n-sum*4)===distance);}
  return {target:sum*.8/n,invalidIds,gains:Object.fromEntries(ids.map(id=>[id,winners.includes(id)?round>=3&&choices[id]!*5*n===sum*4?2:1:0]))};
}
function kept(s:NewMainState,c:SecretContract,id:string):boolean {
  const value=s.choices[id],t=c.tactical!;
  if(s.gameId==='commonsPlunder') {const expected=promiseChoice(c,id,s.gameId);return expected===null||value===expected;}
  if(t.type==='mean_anchor') return c.members[0]===id?Number(value)>=80:Number(value)<80;
  if(t.type==='mean_split') return c.members[0]===id?Number(value)<=33:Number(value)>=34&&Number(value)<=66;
  return true;
}
export function resolveNewMain(s:NewMainState):NewMainState {
  if(s.status!=='AWAITING_REVEAL'||s.players.some(p=>s.choices[p.id]===undefined)) throw new Error('尚未全部封存。');
  const ordered=Object.fromEntries([...s.players].sort((a,b)=>a.codename.localeCompare(b.codename)).map(p=>[p.id,s.choices[p.id]!]));
  const payoff=s.gameId==='commonsPlunder'?{gains:commonsPayoffs(ordered,s.protectionIds),invalidIds:[] as string[],target:undefined}:goldenPayoffs(s.choices as Record<string,number>,s.round);
  const multiplier=s.modifier?.doubleFinalRound&&s.round===s.maxRounds?2:1;
  const gains=Object.fromEntries(Object.entries(payoff.gains).map(([id,n])=>[id,n*multiplier]));
  const breaches=[...s.breaches],keptPacts=[...s.keptPacts];let contracts=clone(s.contracts);
  if(s.m2Enabled) for(const c of contracts.filter(c=>!c.isBroken&&c.dayCreated===s.day&&c.tactical&&s.round<=c.tactical.roundsCovered)) {
    const offender=c.members.find(id=>!kept(s,c,id));
    if(offender){breaches.push({contractId:c.id,betrayerId:offender,round:s.round});c.isBroken=true;}
    else if(['commons_pact','commons_trap','mean_anchor','mean_split'].includes(c.tactical!.type)) keptPacts.push({contractId:c.id,round:s.round});
  }
  const summary=s.gameId==='commonsPlunder'?`第${s.round}轮：${Object.values(s.choices).filter(x=>x==='RAID').length}人掠夺；多人掠夺冲突均归零。`:`第${s.round}轮目标 ${payoff.target!.toFixed(2)}，${payoff.invalidIds.length}人撞数失效。`;
  return {...s,status:s.round===s.maxRounds?'FINISHED':'ROUND_RESULT',contracts,breaches,keptPacts,
    scores:Object.fromEntries(s.players.map(p=>[p.id,s.scores[p.id]!+gains[p.id]!])),
    players:s.players.map(p=>({...p,emotion:breaches.some(b=>b.round===s.round&&s.contracts.find(c=>c.id===b.contractId)?.members.includes(p.id))?'tilt':gains[p.id]!>0?'smirk':'sweat'})),
    history:[...s.history,{round:s.round,choices:{...s.choices},gains,invalidIds:payoff.invalidIds,...(payoff.target!==undefined?{target:payoff.target}:{}),summary}]};
}
export function advanceNewMain(s:NewMainState):NewMainState {
  if(s.status!=='ROUND_RESULT') throw new Error('请先结算本轮。');
  return {...s,round:s.round+1,status:'DECLARE',choices:{},protectionIds:[],peek:{}};
}
export function canBurnNewMain(s:NewMainState,id:string):boolean {
  return s.status==='CHOOSING'&&!s.modifier?.disablePieceBurn&&s.choices[id]===undefined&&!!s.players.find(p=>p.id===id)?.pieces.length
    &&(s.burnRounds[id]?.length??0)<2&&!s.burnRounds[id]?.includes(s.round);
}
export function burnNewMain(s:NewMainState,id:string,targetId?:string):NewMainState {
  if(!canBurnNewMain(s,id)) throw new Error('本轮已使用特权、次数用尽或匹斯不足。');
  if(s.gameId==='goldenMean'&&(targetId===id||s.choices[targetId??'']===undefined)) throw new Error('窥探对象无效。');
  const band=s.gameId==='goldenMean'?(Number(s.choices[targetId!])<=33?'低位 0–33':Number(s.choices[targetId!])<=66?'中位 34–66':'高位 67–100'):'';
  return {...s,players:s.players.map(p=>p.id===id?{...p,pieces:p.pieces.slice(1)}:p),burnRounds:{...s.burnRounds,[id]:[...(s.burnRounds[id]??[]),s.round]},
    ...(s.gameId==='commonsPlunder'?{protectionIds:[...s.protectionIds,id]}:{peek:{...s.peek,[id]:{targetId:targetId!,band}}})};
}
export function getNewMainResult(s:NewMainState):MainMatchResult {
  if(s.status!=='FINISHED') throw new Error('主赛未结束。');
  const rankingIds=[...s.players].sort((a,b)=>s.scores[b.id]!-s.scores[a.id]!||a.codename.localeCompare(b.codename)).map(p=>p.id),human=s.players.find(p=>p.isHuman);
  const acts=human?s.history.map(h=>h.choices[human.id]):[];
  return {gameId:s.gameId,matchId:s.matchId,rankingIds,winnerIds:[rankingIds[0]!],loserId:rankingIds.at(-1)!,pieceRewards:{},breaches:s.breaches,keptPacts:s.keptPacts,
    playerStatsDelta:{bluffsAttempted:0,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:human?s.burnRounds[human.id]?.length??0:0},
    profileDelta:human?s.gameId==='commonsPlunder'?{commonsRounds:acts.length,commonsRaids:acts.filter(x=>x==='RAID').length,
      commonsPacts:s.contracts.filter(c=>c.members.includes(human.id)&&['commons_pact','commons_trap'].includes(c.tactical?.type??'')).length,
      commonsBetrayals:s.breaches.filter(b=>b.betrayerId===human.id).length}:{meanGuesses:acts.length,meanExactHits:s.history.filter(h=>Number(h.choices[human.id])*5*s.players.length===Object.values(h.choices).reduce<number>((a,b)=>a+Number(b),0)*4).length}:{},
    summaryLog:[...s.history.map(h=>h.summary),`${s.gameId==='commonsPlunder'?'公地掠夺':'黄金均数'}结算：${rankingIds.map(id=>`${s.players.find(p=>p.id===id)!.name} ${s.scores[id]}分`).join(' / ')}`]};
}
export function validateNewMainRuntime(value:unknown,players?:readonly Player[],matchId?:string):value is NewMainState {
  if(!value||typeof value!=='object') return false;const s=value as NewMainState;
  const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
  if(!['commonsPlunder','goldenMean'].includes(s.gameId)||!validM3Players(s.players,[3,8],players)||s.maxRounds!==modifierRoundLimit(s.gameId==='commonsPlunder'?6:5,s.modifier)
    ||(players&&players.some(p=>!s.players.some(x=>x.id===p.id)))||(matchId&&s.matchId!==matchId)||!Number.isInteger(s.round)||s.round<1||s.round>(s.gameId==='commonsPlunder'?6:5)
    ||!['DECLARE','CHOOSING','AWAITING_REVEAL','ROUND_RESULT','FINISHED'].includes(s.status)||!obj(s.scores)||!obj(s.choices)||!obj(s.burnRounds)||!obj(s.peek)
    ||!Array.isArray(s.history)||s.history.length>s.maxRounds||!Array.isArray(s.protectionIds)||!Array.isArray(s.socialSignals)||!s.socialSignals.every(sig=>obj(sig)&&typeof sig.observerId==='string'&&typeof sig.weight==='number')
    ||!obj(s.profileSnapshot)||!['rookie','pro','god'].includes(s.difficulty)||!Array.isArray(s.contracts)||!s.contracts.every(c=>obj(c)&&Array.isArray(c.members)&&Array.isArray(c.plannedBetrayerIds)&&typeof c.isBroken==='boolean')||!Array.isArray(s.breaches)||!Array.isArray(s.keptPacts)) return false;
  const validChoice=(v:unknown)=>s.gameId==='commonsPlunder'?['FARM','BUILD','RAID'].includes(String(v)):Number.isInteger(v)&&Number(v)>=0&&Number(v)<=100;
  return s.players.every(p=>typeof p.id==='string'&&Array.isArray(p.pieces)&&Number.isInteger(s.scores[p.id])&&s.scores[p.id]!>=0)
    &&Object.values(s.choices).every(validChoice)&&Object.values(s.burnRounds).every(a=>Array.isArray(a)&&a.length<=2&&new Set(a).size===a.length&&a.every(r=>Number.isInteger(r)&&r>=1&&r<=s.maxRounds))
    &&s.history.every(h=>obj(h)&&Number.isInteger(h.round)&&obj(h.choices)&&Object.values(h.choices).every(validChoice)&&obj(h.gains)&&Object.values(h.gains).every(n=>Number.isInteger(n)&&Number(n)>=0)&&Array.isArray(h.invalidIds)&&typeof h.summary==='string');
}

for (const id of ['commonsPlunder', 'goldenMean']) registerEngineRuntime(id, {
  validate: (state, matchId) => validateNewMainRuntime(state, undefined, matchId) && state.gameId === id,
});

export function chooseNewMain(o:Observation,rng:RandomSource):MainChoice{return selectLegacyUtility(o.gameId,o,rng,brainRng=>chooseNewMainLegacyV40(o,brainRng));}
