import {brainProfile,brainPlayers} from '../ai/kernel/bridge';
import {readProfiler} from '../ai/kernel/profiler';
import {getGameExtension} from '../v40/extensions';
import {getMinorityControlHedges} from '../minigames/minorityGame/control';
import {canPayMinorityBribe} from '../minigames/minorityGame/control';
import type {MinorityState} from '../minigames/minorityGame/engine';
import {transferMinorityBribe,shareNewHedgeRewards} from '../v31/minorityPayments';
import {createV2SeasonPlayers} from '../data/npcs';
import {createFoodSeasonPlayers} from '../story/foodRoster';
import {listMainMetadata,listDeathMetadata,getMainMetadata,getDeathMetadata} from '../minigames/catalog';
import {createSeededRng,shuffle} from '../utils/rng';
import {deriveRngSeed} from '../v2/random';
import type {DifficultyLevel} from '../v2/types';
import type {MatchModifier,PluginRuntimeSnapshot} from '../v2/pluginTypes';
import type {MinigameResult} from '../types/minigame';
import type {MainMatchResult} from '../types/mainMatch';
import type {Player,PersonalityVector,PieceItem} from '../types/game';
import {drawModifier,getModifier,listCompatibleModifiers,applyModifierRewards} from './modifiers';
import type {LedgerFrame} from '../v3/ledger';
import {archiveRuntimeLedger} from '../v3/ledgerPersistence';
import type {NpcPsyche} from '../v3/psychology/types';
import {runtimePsychPlayers} from '../v3/psychology/runtime';
import {readPsyche} from '../v3/psychology/engine';
import {archiveMindReceipt} from '../v3/psychology/persistence';
import {transferLoopholePiece,type LoopholeCost} from '../v3/intrigue/campaign';
import {executeLoophole} from '../v3/intrigue/loopholes';

export function payModeLoophole(round:ModeRound,cost:LoopholeCost):ModeRound {
  if(!round.runtime||round.gameId!=='commonsPlunder')throw new Error('本场没有可支付的拆台委托。');
  const result=executeLoophole(round.runtime,{humanId:round.players.find(p=>p.isHuman)!.id,day:1,seed:round.seed,difficulty:round.difficulty},{gameId:'commonsPlunder',targetId:cost.toId});
  if(!result?.cost||JSON.stringify(result.cost)!==JSON.stringify(cost))throw new Error('委托已过期或付款凭证不匹配。');
  const players=transferLoopholePiece(round.players,cost);if(!players)throw new Error('匹斯不足，委托未支付。');
  return {...round,players};
}

export type MatchKind='MAIN_MATCH'|'DEATH_MATCH';
export type BlackBoxBoost='RESOURCE_CACHE'|'RESERVE_CACHE';
export interface ModeCard {id:string;kind:BlackBoxBoost;used:boolean}
export interface ModeRound {
  matchId:string;gameId:string;kind:MatchKind;seed:number;difficulty:DifficultyLevel;
  players:Player[];modifierId:string|null;runtime:PluginRuntimeSnapshot|null;burnLedger:Record<string,number>;
}
export interface EndlessRun {
  foodRoster?:boolean;
  aiProfile?:import('../ai/kernel/types').ProfilerState;
  id:string;seed:number;initialDifficulty:DifficultyLevel;modifiers:boolean;round:number;streak:number;
  stage:'READY'|'PLAYING'|'REWARD'|'FINISHED';pieces:PieceItem[];cards:ModeCard[];
  current:ModeRound;settledRounds:number[];lastResult:MinigameResult|null;
  /** Optional public facts only; older mode saves recover an empty history. */
  publicLedgerHistory?:LedgerFrame[];
  psycheByActor?:Record<string,NpcPsyche>;
  mindHistory?:PluginRuntimeSnapshot[];
}
export interface ArenaConfig {gameId:string;kind:MatchKind;count:number;difficulty:DifficultyLevel;seed:number;archetypes:string[];modifierId:string|null;foodOpponentIds?:string[]}
export interface ArenaRun {id:string;config:ArenaConfig;stage:'PLAYING'|'FINISHED';current:ModeRound;result:MinigameResult|null}
export const ARCHETYPES:Readonly<Record<string,{name:string;personality:PersonalityVector}>>={
  balanced:{name:'均衡观察者',personality:{logic:.65,risk:.45,loyalty:.55,vengeance:.45}},
  calculator:{name:'冷静精算师',personality:{logic:.98,risk:.2,loyalty:.25,vengeance:.45}},
  bluffer:{name:'激进诈唬者',personality:{logic:.65,risk:.96,loyalty:.2,vengeance:.6}},
  loyal:{name:'谨慎守约者',personality:{logic:.7,risk:.25,loyalty:.98,vengeance:.6}},
  avenger:{name:'记仇反击者',personality:{logic:.8,risk:.75,loyalty:.55,vengeance:1}},
};
export const CARD_LABELS:Record<BlackBoxBoost,{name:string;description:string;amount:number}>={
  RESOURCE_CACHE:{name:'黑箱底牌 · 资源补给',description:'轮间兑换2枚匹斯，可用于后续比赛特权。',amount:2},
  RESERVE_CACHE:{name:'黑箱底牌 · 应急储备',description:'轮间兑换3枚匹斯，留待高层对局破局。',amount:3},
};
const difficulties:DifficultyLevel[]=['rookie','pro','god'];
export function endlessDifficulty(initial:DifficultyLevel,streak:number):DifficultyLevel {
  if(!difficulties.includes(initial)||!Number.isSafeInteger(streak)||streak<0)throw new Error('无尽难度层数无效。');
  return difficulties[Math.min(2,difficulties.indexOf(initial)+Math.floor(streak/3))]!;
}
function pieces(id:string,count:number,source:PieceItem['source']='TRADE'):PieceItem[]{return Array.from({length:count},(_,i)=>({id:`${id}-${i}`,source,glyphId:'NONE',isFlipped:false,rotation:0}));}
export function endlessDraw(seed:number,round:number):{gameId:string;kind:MatchKind} {
  if(!Number.isInteger(seed)||seed<0||seed>0xffffffff||!Number.isSafeInteger(round)||round<1)throw new Error('无尽抽签参数无效。');
  const kind:MatchKind=round%2?'DEATH_MATCH':'MAIN_MATCH',pool=(kind==='MAIN_MATCH'?listMainMetadata():listDeathMetadata()).map(p=>p.id);
  if(!pool.length)throw new Error('游戏池为空。');
  const index=Math.floor((round-1)/2),cycle=Math.floor(index/pool.length),order=shuffle(pool,createSeededRng(deriveRngSeed(seed,`endless:${kind}:${cycle}`)));
  return {gameId:order[index%pool.length]!,kind};
}
function roster(seed:number,count:number,inventory:PieceItem[],archetypes?:string[],foodOpponentIds?:readonly string[]):Player[]{
  if(foodOpponentIds)return createFoodSeasonPlayers(count,createSeededRng(seed),foodOpponentIds).map((p,index)=>({...p,pieces:index===0?structuredClone(inventory):pieces(`npc-${seed}-${p.id}`,3),...(index>0&&archetypes?{personality:{...ARCHETYPES[archetypes[index-1]!]!.personality}}:{})}));
  const base=createV2SeasonPlayers(8,createSeededRng(seed));
  return [base[0]!,...shuffle(base.slice(1),createSeededRng(deriveRngSeed(seed,'opponents')))].slice(0,count).map((p,index)=>({...p,
    pieces:index===0?structuredClone(inventory):pieces(`npc-${seed}-${p.id}`,3),
    ...(index>0&&archetypes?{personality:{...ARCHETYPES[archetypes[index-1]!]!.personality},roleTitle:ARCHETYPES[archetypes[index-1]!]!.name}:{})}));
}
function nextRound(run:Pick<EndlessRun,'id'|'seed'|'round'|'streak'|'initialDifficulty'|'modifiers'|'pieces'|'psycheByActor'|'aiProfile'|'foodRoster'>):ModeRound {
  const {gameId,kind}=endlessDraw(run.seed,run.round),seed=deriveRngSeed(run.seed,`endless-round-${run.round}`),difficulty=endlessDifficulty(run.initialDifficulty,run.streak);
  const metadata=kind==='MAIN_MATCH'?getMainMetadata(gameId):getDeathMetadata(gameId);
  const count=kind==='DEATH_MATCH'?2:metadata.minPlayers+Math.floor(createSeededRng(deriveRngSeed(seed,'size'))()*(metadata.maxPlayers-metadata.minPlayers+1));
  const matchId=`${run.id}-round-${run.round}`;
  return {matchId,gameId,kind,seed,difficulty,players:brainPlayers(roster(seed,count,run.pieces,undefined,run.foodRoster?[]:undefined),readProfiler(run.aiProfile)).map(p=>run.psycheByActor?.[p.id]?{...p,psyche:readPsyche(run.psycheByActor[p.id],p)}:p),modifierId:drawModifier(gameId,kind==='MAIN_MATCH'?'main':'death',difficulty,run.seed,`endless-round-${run.round}`,run.modifiers)?.id??null,runtime:null,burnLedger:{}};
}
export function createEndlessRun(seed:number,initialDifficulty:DifficultyLevel='rookie',modifiers=true,id=`endless-${seed}`,foodRoster=false):EndlessRun {
  if(!Number.isInteger(seed)||seed<0||seed>0xffffffff||!difficulties.includes(initialDifficulty)||typeof modifiers!=='boolean'||typeof id!=='string'||!id.length||id.length>200)throw new Error('无尽开局参数无效。');
  const base={id,seed,initialDifficulty,modifiers,round:1,streak:0,pieces:pieces(`${id}-opening`,3),...(foodRoster?{foodRoster:true}:{})};
  return {...base,stage:'READY',cards:[],current:nextRound(base),settledRounds:[],lastResult:null,publicLedgerHistory:[]};
}
export function startEndlessRound(run:EndlessRun):EndlessRun {if(run.stage!=='READY')throw new Error('当前不能开始新一轮。');return {...run,stage:'PLAYING'};}
export function advanceEndless(run:EndlessRun):EndlessRun {
  if(run.stage!=='REWARD')throw new Error('仅晋级后可以继续无尽。');
  const base={...run,round:run.round+1};return {...base,stage:'READY',current:nextRound(base),lastResult:null};
}
export function useEndlessCard(run:EndlessRun,cardId:string):EndlessRun {
  if(!['READY','REWARD'].includes(run.stage))throw new Error('黑箱底牌只能在轮间使用。');
  const card=run.cards.find(c=>c.id===cardId);if(!card||card.used)throw new Error('底牌不存在或已使用。');
  const inventory=[...run.pieces,...pieces(`${card.id}-redeemed`,CARD_LABELS[card.kind].amount)];
  return {...run,pieces:inventory,cards:run.cards.map(c=>c.id===cardId?{...c,used:true}:c),current:{...run.current,players:run.current.players.map(p=>p.isHuman?{...p,pieces:structuredClone(inventory)}:p)}};
}
export function validModeResult(current:ModeRound,result:MinigameResult):boolean {
  const ids=current.players.map(p=>p.id);return Array.isArray(result.winnerIds)&&result.winnerIds.length>=1&&new Set(result.winnerIds).size===result.winnerIds.length&&result.winnerIds.every(id=>ids.includes(id))&&ids.includes(result.loserId)&&!result.winnerIds.includes(result.loserId)&&Array.isArray(result.summaryLog)&&result.summaryLog.every(s=>typeof s==='string')&&!!result.playerStatsDelta;
}
export function settleEndless(run:EndlessRun,result:MinigameResult,matchId:string):EndlessRun {
  if(matchId!==run.current.matchId||run.settledRounds.includes(run.round))return run;
  if(run.stage!=='PLAYING'||!validModeResult(run.current,result))throw new Error('无尽比赛结果不合法。');
  const human=run.current.players.find(p=>p.isHuman)!;
  if(run.current.runtime)run={...run,aiProfile:brainProfile(run.current.runtime),current:{...run.current,players:brainPlayers(run.current.players,brainProfile(run.current.runtime))}};
  if(run.current.runtime?.ui?.psychologyVersion===1){const participants=runtimePsychPlayers(run.current.runtime,{players:run.current.players,matchId,gameId:run.current.gameId,day:1,seed:run.current.seed});run={...run,mindHistory:archiveMindReceipt(run.mindHistory,run.current.runtime,run.current.players,run.current.difficulty),psycheByActor:{...run.psycheByActor,...Object.fromEntries(participants.filter(p=>p.psyche).map(p=>[p.id,p.psyche!]))}};}
  const publicLedgerHistory=archiveRuntimeLedger(run.publicLedgerHistory,run.current.runtime,run.current.players,human.id);
  const won=run.current.kind==='MAIN_MATCH'?result.loserId!==human.id:result.winnerIds.includes(human.id);
  if(!won)return {...run,stage:'FINISHED',settledRounds:[...run.settledRounds,run.round],lastResult:structuredClone(result),publicLedgerHistory};
  const modifier=run.current.modifierId?getModifier(run.current.modifierId):undefined;
  const reward=applyModifierRewards({[human.id]:1},result.winnerIds,modifier)[human.id]??1;
  const award=pieces(`${run.current.matchId}-reward`,reward,run.current.kind==='MAIN_MATCH'?'MAIN_MATCH':'DEATH_MATCH');
  const random=createSeededRng(deriveRngSeed(run.seed,`card-${run.round}`));
  const card:ModeCard={id:`${run.current.matchId}-card`,kind:random()<.75?'RESOURCE_CACHE':'RESERVE_CACHE',used:false};
  const pooled=run.current.gameId==='minorityGame'&&run.current.runtime?shareNewHedgeRewards(run.current.players,run.current.players.map(p=>p.isHuman?{...p,pieces:[...p.pieces,...award]}:p),getMinorityControlHedges(run.current.runtime.state as MinorityState)):null;
  const wallet=pooled?.find(p=>p.isHuman)?.pieces??[...run.pieces,...award];
  return {...run,...(pooled?{current:{...run.current,players:pooled}}:{}),stage:'REWARD',streak:run.streak+1,pieces:wallet,cards:[...run.cards,card],settledRounds:[...run.settledRounds,run.round],publicLedgerHistory,lastResult:{...structuredClone(result),summaryLog:[...result.summaryLog,`晋级奖励${reward}匹斯与${CARD_LABELS[card.kind].name}。`]}};
}
export function modifierOf(round:ModeRound):MatchModifier|undefined{return round.modifierId?getModifier(round.modifierId):undefined;}
export function burnModePiece(round:ModeRound,id:string,reason:string):ModeRound {
  const player=round.players.find(p=>p.id===id);if(modifierOf(round)?.disablePieceBurn||!player?.pieces.length)throw new Error('词条禁止烧匹斯或余额不足。');
  if(reason.startsWith('MINORITY_BRIBE:')){
    if(round.gameId!=='minorityGame'||round.burnLedger[`${id}:${reason}`]||!round.runtime||!canPayMinorityBribe(round.runtime.state as MinorityState,id,reason))throw new Error('本轮报价已失效。');
    const players=transferMinorityBribe(round.players,id,reason);if(!players)throw new Error('付款未生效。');
    return {...round,players,burnLedger:{...round.burnLedger,[`${id}:${reason}`]:1}};
  }
  const main=round.kind==='MAIN_MATCH',metadata=main?getMainMetadata(round.gameId):getDeathMetadata(round.gameId);
  const [kind,text]=reason.split(':'),entry=metadata.privileges&&Object.hasOwn(metadata.privileges,kind!)?metadata.privileges[kind!]:undefined;
  const limit=entry?.limit??(round.gameId==='blackAndWhite'&&reason==='BLACK_AND_WHITE_PEEK'?1:0);
  const scoped=!!round.runtime&&round.runtime.pluginId===round.gameId&&round.runtime.matchId===round.matchId&&getGameExtension(round.gameId)?.validateBurn?.(round.runtime.state,id,reason)===true;
  if(getGameExtension(round.gameId)?.validateBurn&&!scoped)throw new Error('当前特权窗口或用途凭据无效。');
  const base=`${id}:${kind}`,key=`${id}:${reason}`;
  if(!limit||(round.burnLedger[base]??0)>=limit)throw new Error('特权次数已用尽。');
  if(main&&entry&&'perRound'in entry&&entry.perRound&&text===undefined||main&&entry&&(!('perRound'in entry)||!entry.perRound)&&text!==undefined||!main&&round.gameId!=='blackAndWhite'&&text===undefined)throw new Error('特权编号缺少或包含非法轮次。');
  if(text!==undefined){const n=Number(text),max=metadata.maxRounds??8,current=(round.runtime?.state as {round?:number}|undefined)?.round;if(!Number.isInteger(n)||n<1||n>max||(reason!==`${kind}:${n}`&&!scoped)||round.burnLedger[key]||current!==undefined&&current!==n)throw new Error('特权轮次无效、过期或重复扣费。');}
  return {...round,players:round.players.map(p=>p.id===id?{...p,pieces:p.pieces.slice(1)}:p),burnLedger:{...round.burnLedger,[base]:(round.burnLedger[base]??0)+1,...(text!==undefined?{[key]:1}:{})}};
}
export function createArena(config:ArenaConfig,id=`arena-${config.seed}`):ArenaRun {
  const kind=config.kind==='MAIN_MATCH'?'main':'death';
  if(!Number.isInteger(config.count)||(kind==='main'?(config.count<3||config.count>8):config.count!==2)||!difficulties.includes(config.difficulty)||!Number.isInteger(config.seed)||config.seed<0||config.seed>0xffffffff||config.archetypes.length!==config.count-1||config.archetypes.some(id=>!Object.hasOwn(ARCHETYPES,id)))throw new Error('擂台阵容、难度或种子无效。');
  const meta=kind==='main'?getMainMetadata(config.gameId):getDeathMetadata(config.gameId);
  if(config.count<meta.minPlayers||config.count>meta.maxPlayers)throw new Error('本项目的人数不符合入席条件。');
  if(config.modifierId&&!listCompatibleModifiers(config.gameId,kind).some(m=>m.id===config.modifierId))throw new Error('这款游戏不兼容所选词条。');
  return {id,config:structuredClone(config),stage:'PLAYING',result:null,current:{matchId:id,gameId:config.gameId,kind:config.kind,seed:config.seed,difficulty:config.difficulty,modifierId:config.modifierId,players:roster(config.seed,config.count,pieces(`${id}-opening`,3),config.archetypes,config.foodOpponentIds),runtime:null,burnLedger:{}}};
}
export function settleArena(run:ArenaRun,result:MinigameResult,matchId:string):ArenaRun {
  if(run.stage!=='PLAYING'||matchId!==run.id)return run;
  if(!validModeResult(run.current,result))throw new Error('擂台结果不合法。');
  const base:Record<string,number>={};
  if(run.current.kind==='MAIN_MATCH'){
    const meta=getMainMetadata(run.current.gameId),ranking=(result as MainMatchResult).rankingIds;
    if(meta.reward==='PODIUM'&&Array.isArray(ranking)&&ranking.length>=2){base[ranking[0]!]=2;base[ranking[1]!]=1;}
    else for(const id of result.winnerIds)base[id]=2;
  }
  const amounts=applyModifierRewards(base,result.winnerIds,modifierOf(run.current)),rewards=Object.fromEntries(Object.entries(amounts).map(([id,n])=>[id,pieces(`${run.id}-${id}-award`,n,run.current.kind==='MAIN_MATCH'?'MAIN_MATCH':'DEATH_MATCH')]));
  const loot=run.current.kind==='DEATH_MATCH'?run.current.players.find(p=>p.id===result.loserId)!.pieces:[];
  let players=run.current.players.map(p=>({...p,pieces:run.current.kind==='DEATH_MATCH'&&p.id===result.loserId?[]:[...p.pieces,...(rewards[p.id]??[]),...(run.current.kind==='DEATH_MATCH'&&result.winnerIds.includes(p.id)?loot:[])]}));
  if(run.current.gameId==='minorityGame'&&run.current.runtime)players=shareNewHedgeRewards(run.current.players,players,getMinorityControlHedges(run.current.runtime.state as MinorityState));
  return {...run,stage:'FINISHED',current:{...run.current,players},result:{...structuredClone(result),pieceRewards:rewards,summaryLog:[...result.summaryLog,`擂台结算：${players.map(p=>`${p.name} ◇${p.pieces.length}`).join(' / ')}。仅影响本擂台库存。`]}};
}
