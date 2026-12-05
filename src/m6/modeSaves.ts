import type {EndlessRun,ArenaRun,ModeRound} from './modes';
import {validM3Players,record} from '../m3/validation';
import {runtimeValid} from '../v2/saves';
import {listMainMetadata,listDeathMetadata} from '../minigames/catalog';
import {getModifier,listCompatibleModifiers} from './modifiers';
import {restoreLedgerHistory} from '../v3/ledgerPersistence';
import {readMindReceipts,readPsycheRoster} from '../v3/psychology/persistence';
import {createV2SeasonPlayers} from '../data/npcs';
import {FOOD_NPC_PRESETS,createFoodSeasonPlayers} from '../story/foodRoster';
import {createSeededRng} from '../utils/rng';
import {upgradeTableRuntime} from '../v31/runtimeUpgrade';

export const MODE_STORAGE_KEY='black-box-protocol-modes-v2';
export interface ModeStorage {getItem:(key:string)=>string|null;setItem:(key:string,value:string)=>void;removeItem:(key:string)=>void}
export interface StreakRecord {runId:string;seed:number;streak:number;difficulty:'rookie'|'pro'|'god';updatedAt:string}
export interface ModeSaves {version:1;endless:EndlessRun|null;arena:ArenaRun|null;leaderboard:StreakRecord[]}
export const emptyModeSaves=():ModeSaves=>({version:1,endless:null,arena:null,leaderboard:[]});
const int=(x:unknown,max=Number.MAX_SAFE_INTEGER)=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=0&&x<=max;
const str=(x:unknown)=>typeof x==='string'&&x.length>0&&x.length<=250;
const diff=(x:unknown)=>['rookie','pro','god'].includes(String(x));
function restoreEndlessLedger(value:unknown):unknown{
  if(!record(value))return value;
  const matches=new Set(Array.isArray(value.settledRounds)?value.settledRounds.filter(n=>int(n)&&Number(n)>0).map(n=>`${String(value.id)}-round-${n}`):[]);
  const legacyRoster=createV2SeasonPlayers(8,createSeededRng(0));
  // Legacy runs keep their original eight cognition entries. Only explicit food
  // runs initialize the wider pool; imported food memories are never discarded.
  const extras=FOOD_NPC_PRESETS.filter(p=>!legacyRoster.some(old=>old.id===p.id)
    &&(value.foodRoster===true||record(value.psycheByActor)&&Object.hasOwn(value.psycheByActor,p.id)))
    .map(p=>createFoodSeasonPlayers(2,createSeededRng(0),[p.id])[1]!);
  return {...value,publicLedgerHistory:restoreLedgerHistory(value.publicLedgerHistory,matches),
    ...(value.mindHistory!==undefined?{mindHistory:readMindReceipts(value.mindHistory,matches,diff(value.initialDifficulty)?value.initialDifficulty as 'rookie'|'pro'|'god':'pro')}:{ }),
    ...(value.psycheByActor!==undefined?{psycheByActor:readPsycheRoster(value.psycheByActor,[...legacyRoster,...extras])}:{})};
}
function repairCurrentRuntime(value:unknown):unknown {
  if(!record(value)||!record(value.current)||!record(value.current.runtime)||!value.current.runtime.state)return value;
  const round=value.current;return {...value,current:{...round,runtime:upgradeTableRuntime(round.runtime as unknown as import('../v2/pluginTypes').PluginRuntimeSnapshot)}};
}
function jsonSafe(value:unknown):boolean {
  let count=0;const ancestors=new Set<object>();const visit=(v:unknown,depth:number):boolean=>{
    if(++count>500000||depth>80)return false;
    if(v===null||v===undefined||typeof v==='string'||typeof v==='boolean')return true;
    if(typeof v==='number')return Number.isFinite(v);
    if(typeof v!=='object'||ancestors.has(v))return false;
    if(!Array.isArray(v)&&Object.getPrototypeOf(v)!==Object.prototype&&Object.getPrototypeOf(v)!==null)return false;
    ancestors.add(v);const ok=Object.values(v).every(x=>visit(x,depth+1));ancestors.delete(v);return ok;
  };return visit(value,0);
}
const validPieces=(v:unknown)=>Array.isArray(v)&&v.length<=100000&&new Set(v.map(p=>record(p)?p.id:null)).size===v.length&&v.every(p=>record(p)&&str(p.id)&&['MAIN_MATCH','DEATH_MATCH','ZERO_BETRAYAL','COMEBACK','TRADE'].includes(String(p.source))&&['NONE','A','B','C','D'].includes(String(p.glyphId))&&typeof p.isFlipped==='boolean'&&[0,90,180,270].includes(Number(p.rotation)));
export function isModeRound(v:unknown):v is ModeRound {
  if(!record(v)||!str(v.matchId)||!str(v.gameId)||!['MAIN_MATCH','DEATH_MATCH'].includes(String(v.kind))||!int(v.seed,0xffffffff)||!diff(v.difficulty)||!validM3Players(v.players,v.kind==='MAIN_MATCH'?[3,8]:2)||v.players.filter(p=>p.isHuman).length!==1||!v.players.some(p=>p.id==='human'&&p.isHuman)||!v.players.every(p=>validPieces(p.pieces))||!record(v.burnLedger)||!Object.values(v.burnLedger).every(x=>int(x,100000)))return false;
  const pool=v.kind==='MAIN_MATCH'?listMainMetadata():listDeathMetadata();const meta=pool.find(p=>p.id===v.gameId);if(!meta||v.players.length<meta.minPlayers||v.players.length>meta.maxPlayers)return false;
  if(v.modifierId!==null&&(!str(v.modifierId)||!getModifier(String(v.modifierId))||!listCompatibleModifiers(String(v.gameId),v.kind==='MAIN_MATCH'?'main':'death').some(m=>m.id===v.modifierId)))return false;
  return v.runtime===null||runtimeValid(v.runtime)&&record(v.runtime)&&v.runtime.pluginId===v.gameId&&v.runtime.matchId===v.matchId;
}
export function isEndlessRun(v:unknown):v is EndlessRun {
  if(!jsonSafe(v)||!record(v)||!str(v.id)||!int(v.seed,0xffffffff)||!diff(v.initialDifficulty)||typeof v.modifiers!=='boolean'||!int(v.round)||Number(v.round)<1||!int(v.streak)||!['READY','PLAYING','REWARD','FINISHED'].includes(String(v.stage))||!validPieces(v.pieces)||!isModeRound(v.current)||v.current.matchId!==`${v.id}-round-${v.round}`||!Array.isArray(v.cards)||!Array.isArray(v.settledRounds)||new Set(v.settledRounds).size!==v.settledRounds.length||!v.settledRounds.every(n=>int(n)&&Number(n)>=1&&Number(n)<=Number(v.round)))return false;
  if(v.cards.length>100000||new Set(v.cards.map(c=>record(c)?c.id:null)).size!==v.cards.length||!v.cards.every(c=>record(c)&&str(c.id)&&['RESOURCE_CACHE','RESERVE_CACHE'].includes(String(c.kind))&&typeof c.used==='boolean'))return false;
  const settled=v.settledRounds as number[];
  if(v.stage==='REWARD'&&v.streak!==v.round||['READY','PLAYING','FINISHED'].includes(String(v.stage))&&v.streak!==Number(v.round)-1)return false;
  if(settled.length!==(v.stage==='REWARD'||v.stage==='FINISHED'?Number(v.round):Number(v.round)-1)||!settled.every((n,i)=>n===i+1))return false;
  if(['READY','PLAYING'].includes(String(v.stage))&&v.lastResult!==null)return false;
  return ['READY','PLAYING'].includes(String(v.stage))||record(v.lastResult)&&Array.isArray(v.lastResult.winnerIds)&&Array.isArray(v.lastResult.summaryLog);
}
export function isArenaRun(v:unknown):v is ArenaRun {
  if(!jsonSafe(v)||!record(v)||!str(v.id)||!['PLAYING','FINISHED'].includes(String(v.stage))||!isModeRound(v.current)||v.current.matchId!==v.id||!record(v.config)||v.config.gameId!==v.current.gameId||v.config.kind!==v.current.kind||v.config.seed!==v.current.seed||v.config.count!==v.current.players.length||v.config.difficulty!==v.current.difficulty||v.config.modifierId!==v.current.modifierId||!Array.isArray(v.config.archetypes)||v.config.archetypes.length!==v.current.players.length-1||!v.config.archetypes.every(x=>['balanced','calculator','bluffer','loyal','avenger'].includes(String(x))))return false;
  return v.stage==='PLAYING'?v.result===null:record(v.result)&&Array.isArray(v.result.winnerIds)&&Array.isArray(v.result.summaryLog);
}
export function upsertStreak(board:readonly StreakRecord[],entry:StreakRecord):StreakRecord[]{
  if(!str(entry.runId)||!int(entry.seed,0xffffffff)||!int(entry.streak)||!diff(entry.difficulty)||!Number.isFinite(Date.parse(entry.updatedAt)))throw new Error('连胜记录无效。');
  const prior=board.find(e=>e.runId===entry.runId);if(prior&&prior.streak>entry.streak)return [...board];
  return [...board.filter(e=>e.runId!==entry.runId),entry].sort((a,b)=>b.streak-a.streak||a.updatedAt.localeCompare(b.updatedAt)||a.runId.localeCompare(b.runId)).slice(0,10);
}
export function parseModeSaves(raw:string|null):{state:ModeSaves;notice:string|null}{
  if(!raw)return {state:emptyModeSaves(),notice:null};
  try{const v:unknown=JSON.parse(raw);if(!record(v)||v.version!==1)throw new Error('版本无效');
    const leaderboard=Array.isArray(v.leaderboard)?v.leaderboard.filter((e):e is StreakRecord=>record(e)&&str(e.runId)&&int(e.seed,0xffffffff)&&int(e.streak)&&diff(e.difficulty)&&typeof e.updatedAt==='string'&&Number.isFinite(Date.parse(e.updatedAt))).slice(0,100).reduce<StreakRecord[]>((b,e)=>upsertStreak(b,e),[]):[];
    const restored=repairCurrentRuntime(restoreEndlessLedger(v.endless)),arenaRestored=repairCurrentRuntime(v.arena);
    const endless=v.endless===null?null:isEndlessRun(restored)?restored:null,arena=v.arena===null?null:isArenaRun(arenaRestored)?arenaRestored:null;
    return {state:{version:1,endless,arena,leaderboard},notice:v.endless!==null&&!endless||v.arena!==null&&!arena?'一份模式快照损坏，已隔离；其他存档与连胜榜保持可用。':null};
  }catch{return {state:emptyModeSaves(),notice:'无法读取纯玩模式存档，已回退空白；原赛季与永久档案不受影响。'};}
}
export function serializeModeSaves(state:ModeSaves):string {const normalized={...state,endless:restoreEndlessLedger(state.endless)};if(!jsonSafe(normalized)||normalized.endless!==null&&!isEndlessRun(normalized.endless)||state.arena!==null&&!isArenaRun(state.arena))throw new Error('模式存档状态无效。');return JSON.stringify(normalized);}
export function browserModeStorage():ModeStorage|undefined{try{return typeof localStorage!=='undefined'?localStorage:undefined;}catch{return undefined;}}
export function readModeSaves(storage=browserModeStorage()):{state:ModeSaves;notice:string|null}{try{return parseModeSaves(storage?.getItem(MODE_STORAGE_KEY)??null);}catch{return {state:emptyModeSaves(),notice:'战绩归档通道暂不可用，离席前请重试。'};}}
export function writeModeSaves(state:ModeSaves,storage=browserModeStorage()):boolean{try{const raw=serializeModeSaves(state);if(!storage)return false;storage.setItem(MODE_STORAGE_KEY,raw);return true;}catch{return false;}}
export function clearModeSaves(storage=browserModeStorage()):void{try{storage?.removeItem(MODE_STORAGE_KEY);}catch{/* Other namespaces and session progress remain untouched. */}}
