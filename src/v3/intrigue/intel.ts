import type {Player} from '../../types/game';
import type {RelationshipMatrix} from '../../types/social';
import type {PsycheActor,NpcPsyche,MemoryTagKind} from '../psychology/types';
import {addMemoryTag,GAME_NAMES,readPsyche,psycheRelationship} from '../psychology/engine';
import {deriveRngSeed} from '../../v2/random';
import {backgroundId} from '../../v32/backgrounds';
import {INTEL_SECRETS} from './intelData';
import {isIntelGameId,readIntelCommand,readIntelDirectives,type IntelAction,type IntelDirective,type IntelRecord,type IntelState} from './intelTypes';
export type {IntelAction,IntelChip,IntelCommand,IntelDirective,IntelGameId,IntelRecord,IntelState} from './intelTypes';

const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const dayOf=(v:unknown)=>typeof v==='number'&&Number.isInteger(v)&&v>=1?Math.min(v,100000):1;
const clamp=(n:number,min=0,max=100)=>Math.max(min,Math.min(max,n));
const text=(v:unknown,max=400)=>typeof v==='string'&&v.length>0&&v.length<=max?v:undefined;
const modes=['blackmail','protect','frame'] as const;
const chipId=(targetId:string)=>`intel-secret:${targetId}`;
export function emptyIntelState():IntelState{return {version:1,chips:[],records:[],directives:[]};}

/** A whitelist migration. Authored card text is regenerated, never read from untrusted save text. */
export function readIntelState(value:unknown):IntelState{
  const result=emptyIntelState();if(!obj(value))return result;
  for(const raw of Array.isArray(value.chips)?value.chips:[]){
    if(!obj(raw)||typeof raw.targetActorId!=='string'||!Object.hasOwn(INTEL_SECRETS,raw.targetActorId)||result.chips.some(c=>c.targetActorId===raw.targetActorId))continue;
    const secret=INTEL_SECRETS[raw.targetActorId]!,mode=modes.includes(raw.usedMode as typeof modes[number])?raw.usedMode as typeof modes[number]:undefined;
    const status=raw.status==='SEALED'||mode==='protect'?'SEALED':raw.status==='USED'||raw.consumed===true||!!mode?'USED':'HELD';
    result.chips.push({id:chipId(raw.targetActorId),targetActorId:raw.targetActorId,title:secret.title,secretSummary:secret.summary,acquiredDay:dayOf(raw.acquiredDay),status,consumed:status!=='HELD',...(mode?{usedMode:mode}:{}),...(raw.usedDay?{usedDay:dayOf(raw.usedDay)}:{})});
  }
  for(const raw of Array.isArray(value.records)?value.records:[]){
    if(!obj(raw)||!text(raw.id)||result.records.some(r=>r.id===raw.id)||typeof raw.targetActorId!=='string'||!Object.hasOwn(INTEL_SECRETS,raw.targetActorId)||!modes.includes(raw.mode as typeof modes[number])||!isIntelGameId(raw.gameId)||!text(raw.matchId,300))continue;
    const chip=result.chips.find(c=>c.targetActorId===raw.targetActorId);if(!chip)continue;
    const mode=raw.mode as typeof modes[number];
    if(mode==='frame'&&(!text(raw.recipientId,100)||raw.recipientId===raw.targetActorId||!Object.hasOwn(INTEL_SECRETS,String(raw.recipientId))))continue;
    result.records.push({id:String(raw.id),chipId:chip.id,targetActorId:chip.targetActorId,mode,day:dayOf(raw.day),gameId:raw.gameId,matchId:String(raw.matchId),...(mode==='frame'?{recipientId:String(raw.recipientId),sourceExposed:raw.sourceExposed===true}:{}),...(text(raw.giftPieceId)?{giftPieceId:String(raw.giftPieceId)}:{})});
    chip.status=mode==='protect'?'SEALED':'USED';chip.consumed=true;chip.usedMode=mode;
  }
  result.directives=readIntelDirectives(value.directives).filter(d=>result.records.some(r=>r.id===d.id&&r.matchId===d.matchId&&r.gameId===d.gameId));
  return result;
}

/** Each weakness issues at most one physical prop per run, including already-used props. */
export function grantIntelChips(input:IntelState|undefined,unlockedIds:readonly string[],day:number):IntelState{
  const state=readIntelState(input);
  for(const id of [...new Set(unlockedIds)]){
    const secret=Object.hasOwn(INTEL_SECRETS,id)?INTEL_SECRETS[id]:undefined;
    if(!secret||state.chips.some(c=>c.targetActorId===id))continue;
    state.chips.push({id:chipId(id),targetActorId:id,title:secret.title,secretSummary:secret.summary,acquiredDay:dayOf(day),status:'HELD',consumed:false});
  }
  return state;
}

export interface IntelContext {players:readonly Player[];relationships:RelationshipMatrix;intel:IntelState|undefined;day:number;gameId:string;matchId:string;seed:number}
export interface IntelOutcome {players:Player[];relationships:RelationshipMatrix;intel:IntelState;log:string[]}
function putPsyche(player:Player,psyche:NpcPsyche,humanId:string):Player{
  const edge=psycheRelationship(psyche);
  return {...player,psyche,emotion:psyche.panic>80?'tilt':psyche.panic>=50?'sweat':'calm',memory:{...player.memory,trustTowardPlayer:edge.trust,grudgeByTarget:{...player.memory.grudgeByTarget,[humanId]:edge.grudge}}};
}
function applyHumanEdge(matrix:RelationshipMatrix,actor:Player,humanId:string):RelationshipMatrix{
  const edge=matrix[actor.id]?.[humanId];if(!edge||!actor.psyche)return matrix;
  return {...matrix,[actor.id]:{...matrix[actor.id],[humanId]:{...edge,...psycheRelationship(actor.psyche)}}};
}
/** Atomic and immutable: invalid/duplicate actions consume neither a card nor a real piece. */
export function applyIntelAction(context:IntelContext,action:IntelAction):IntelOutcome|null{
  const {day,gameId,matchId,seed}=context;
  if(!isIntelGameId(gameId)||!text(matchId,300)||!Number.isInteger(day)||day<1||!Number.isFinite(seed)||!obj(action))return null;
  const intel=readIntelState(context.intel),chip=intel.chips.find(c=>c.id===action.chipId&&c.status==='HELD');
  const human=context.players.find(p=>p.isHuman&&p.isAlive),target=context.players.find(p=>p.id===chip?.targetActorId&&p.isAlive&&!p.isHuman);
  if(!human||!target||!chip||!context.relationships[target.id]?.[human.id])return null;
  const recordId=`${matchId}:intel:${chip.id}`,oldPsyche=readPsyche(target.psyche,target,context.relationships[target.id]![human.id]);
  let psyche={...oldPsyche},players=context.players.map(p=>p),relationships=context.relationships,recipientId:string|undefined,giftPieceId:string|undefined,sourceExposed:boolean|undefined;
  const log:string[]=[];
  const memory=(kind:MemoryTagKind,severity:number,targetId=human.id)=>{psyche=addMemoryTag(psyche,{id:`${recordId}:${kind}`,kind,day,round:0,gameId,gameName:GAME_NAMES[gameId]??gameId,severity,targetId});};
  const directive=(kind:IntelDirective['kind'],targetId:string,command?:IntelDirective['command']):IntelDirective=>({id:recordId,kind,day,gameId,matchId,targetId,...(command?{command}:{})});
  if(action.kind==='blackmail'){
    const command=readIntelCommand(action.command,gameId);if(!command)return null;
    const order=directive('BLACKMAIL',human.id,command);
    psyche={...psyche,panic:clamp(psyche.panic+30),trust:clamp(psyche.trust-25),grudge:clamp(psyche.grudge+45*(backgroundId(context.players)==='debt_broker'?.65:1)),intelDirectives:[...readIntelDirectives(psyche.intelDirectives).filter(d=>d.matchId!==matchId||d.kind!=='BLACKMAIL'),order]};
    memory('blackmailed_by_player',95);intel.directives.push(order);
    log.push(`你向${target.name}亮出“${chip.title}”：本场指令已锁定，不能通过通常的背刺判定逃避。`);
    log.push(target.id==='chen-yu'?`${target.name}：“这场我照做。命令结束后，你最好也记得这张责任书。”`:`${target.name}：“这一次照你的要求来，账我会记着。”`);
  }else if(action.kind==='protect'){
    if(action.gift&&human.pieces.length<1)return null;
    const gift=action.gift?human.pieces[0]:undefined;giftPieceId=gift?.id;
    if(gift){players=players.map(p=>p.id===human.id?{...p,pieces:p.pieces.slice(1)}:p.id===target.id?{...p,pieces:[...p.pieces,{...gift}]}:p);}
    psyche={...psyche,panic:clamp(psyche.panic-25),trust:clamp(psyche.trust+35+(gift?10:0)),grudge:clamp(psyche.grudge-35)};
    memory('secret_protected_by_player',gift?100:90);memory('blood_pact_with_player',gift?100:90);
    log.push(`你永久封存“${chip.title}”${gift?'，并交付1枚现有匹斯':''}。${target.name}：“这份保密承诺，我会在关键时刻还你。”`);
  }else if(action.kind==='frame'){
    const recipient=context.players.find(p=>p.id===action.recipientId&&p.isAlive&&!p.isHuman&&p.id!==target.id);
    const edge=recipient?relationships[recipient.id]?.[target.id]:undefined;
    if(!recipient||!edge)return null;
    recipientId=recipient.id;
    const resentment=INTEL_SECRETS[target.id]?.resentedBy.includes(recipient.id)?95:82;
    relationships={...relationships,[recipient.id]:{...relationships[recipient.id],[target.id]:{...edge,trust:clamp(edge.trust-65,-100,100),grudge:Math.max(resentment,clamp(edge.grudge+60))}}};
    const recipientPsyche=readPsyche(recipient.psyche,recipient,relationships[recipient.id]?.[human.id]);
    const order=directive('FRAME',target.id);
    const tagged=addMemoryTag({...recipientPsyche,greed:clamp(recipientPsyche.greed+8),intelDirectives:[...readIntelDirectives(recipientPsyche.intelDirectives).filter(d=>d.matchId!==matchId||d.kind!=='FRAME'),order]},
      {id:`${recordId}:framed_by_rumor`,kind:'framed_by_rumor',day,round:0,gameId,gameName:GAME_NAMES[gameId]??gameId,severity:resentment,targetId:target.id});
    players=players.map(p=>p.id===recipient.id?{...p,psyche:tagged,memory:{...p.memory,grudgeByTarget:{...p.memory.grudgeByTarget,[target.id]:resentment}}}:p);
    intel.directives.push(order);
    sourceExposed=deriveRngSeed(seed,`${recordId}:${recipient.id}:source-exposure`)%100<4;
    if(sourceExposed){psyche={...psyche,panic:clamp(psyche.panic+12),trust:clamp(psyche.trust-18),grudge:clamp(psyche.grudge+20)};memory('framed_by_rumor',70);log.push(`${target.name}发现消息源与你有关，开始对你起疑。`);}
    log.push(`“${chip.title}”已私下递给${recipient.name}，${recipient.name}对${target.name}的敌意与本场针对权重上升。`);
  }else return null;
  const patched=putPsyche(players.find(p=>p.id===target.id)!,psyche,human.id);
  players=players.map(p=>p.id===target.id?patched:p);relationships=applyHumanEdge(relationships,patched,human.id);
  intel.chips=intel.chips.map(c=>c.id===chip.id?{...c,status:action.kind==='protect'?'SEALED':'USED',consumed:true,usedMode:action.kind,usedDay:day}:c);
  const record:IntelRecord={id:recordId,chipId:chip.id,targetActorId:target.id,mode:action.kind,day,gameId,matchId,...(recipientId?{recipientId}:{}),...(giftPieceId?{giftPieceId}:{}),...(sourceExposed!==undefined?{sourceExposed}:{})};
  intel.records.push(record);
  return {players,relationships,intel,log};
}

/** Missing or mismatched scope never grants coercion across games, days or new runs. */
export function resolveIntelDirective(actor:PsycheActor,gameId:string,matchId:string):IntelDirective|null{
  return [...readIntelDirectives(actor.psyche?.intelDirectives)].reverse().find(d=>d.kind==='BLACKMAIL'&&d.gameId===gameId&&d.matchId===matchId)??null;
}
export function getIntelTarget(actor:PsycheActor,gameId:string,matchId:string):string|null{
  return [...readIntelDirectives(actor.psyche?.intelDirectives)].reverse().find(d=>d.kind==='FRAME'&&d.gameId===gameId&&d.matchId===matchId)?.targetId??null;
}
export function intelRecipientAffinity(targetId:string,recipientId:string):number{return INTEL_SECRETS[targetId]?.resentedBy.includes(recipientId)?2:1;}
