import type {SeasonState} from '../../types/season';
import type {PluginRuntimeSnapshot} from '../../v2/pluginTypes';
import type {Player} from '../../types/game';
import {grantIntelChips,readIntelState,applyIntelAction,type IntelState,type IntelAction} from './intel';
import {readBookState,pickRuleClue,type BookState} from './rulebook';
import {readHedgeMembers} from './loopholes';

export interface CampaignIntrigue {version:1;intel:IntelState;book:BookState}
export function readCampaignIntrigue(value:unknown):CampaignIntrigue {
  const raw=value&&typeof value==='object'?value as Partial<CampaignIntrigue>:{};
  return {version:1,intel:readIntelState(raw.intel),book:readBookState(raw.book)};
}
/** Old optional fields are repaired without changing the seeded game stream or permanent archives. */
export function ensureCampaignIntrigue(season:SeasonState,unlockedIds:readonly string[]=[]):SeasonState {
  if(!season.config&&!season.intrigue)return season;
  const current=readCampaignIntrigue(season.intrigue);
  const intel=grantIntelChips(current.intel,unlockedIds.filter(id=>season.players.some(p=>p.id===id&&!p.isHuman)),season.day);
  return {...season,intrigue:{...current,intel}};
}
export function applyCampaignIntel(season:SeasonState,action:IntelAction):SeasonState {
  if(season.phase!=='PRE_MATCH_SOCIAL'||!season.players.some(p=>p.isHuman&&p.isAlive))throw new Error('情报筹码只能在赛前安全交涉窗口打出。');
  if(season.m2?.pendingNegotiationId)throw new Error('请先结束当前反条件谈判，再打出情报筹码。');
  const intrigue=readCampaignIntrigue(season.intrigue),gameId=season.mainSchedule?.[season.day-1]??(season.day===2?'minorityGame':'blindAuction');
  const result=applyIntelAction({players:season.players,relationships:season.relationships,intel:intrigue.intel,day:season.day,gameId,matchId:season.mainMatchId||`${season.sessionId}-main-${season.day}`,seed:season.rngSeed??1},action);
  if(!result)throw new Error('情报筹码已使用、对象无效、指令不适用或匹斯不足。');
  return {...season,players:result.players,relationships:result.relationships,intrigue:{...intrigue,intel:result.intel},log:[...season.log,...result.log]};
}
export function addCampaignClue(season:SeasonState,source:'room'|'night',roomId?:string):SeasonState {
  const intrigue=readCampaignIntrigue(season.intrigue),found=pickRuleClue({seed:season.rngSeed??1,day:season.day,source,roomId},intrigue.book);
  return found?{...season,intrigue:{...intrigue,book:found.state},log:[...season.log,found.text]}:season;
}
export function syncCampaignIntrigue(previous:SeasonState,next:SeasonState,unlockedIds:readonly string[]):SeasonState {
  if(!next.config&&!next.intrigue)return next;
  let state=ensureCampaignIntrigue(next,unlockedIds);
  const room=state.m2?.currentRoomId;
  if(room&&(room!==previous.m2?.currentRoomId||state.m2?.listenedRoomIds.length!==previous.m2?.listenedRoomIds.length))state=addCampaignClue(state,'room',room);
  if(state.phase==='NIGHT_SHIFT'&&previous.phase!=='NIGHT_SHIFT'&&state.players.find(p=>p.isHuman)?.isDetained)state=addCampaignClue(state,'night');
  return state;
}
export function takeRuntimeBook(season:SeasonState,runtime:PluginRuntimeSnapshot):SeasonState {
  if(!runtime.ui?.rulebook)return season;
  const intrigue=readCampaignIntrigue(season.intrigue),book=readBookState(runtime.ui.rulebook);
  return {...season,intrigue:{...intrigue,book:{version:1,marks:[...new Set([...intrigue.book.marks,...book.marks])],clues:[...new Set([...intrigue.book.clues,...book.clues])]}}};
}
export interface LoopholeCost {fromId:string;toId:string;pieceId:string}
/** Hiring transfers an existing coin, never burns or mints one. Receipt validation lives at the caller. */
export function transferLoopholePiece(players:readonly Player[],cost:LoopholeCost):Player[]|null {
  const from=players.find(p=>p.id===cost.fromId&&p.isHuman&&p.isAlive),to=players.find(p=>p.id===cost.toId&&!p.isHuman&&p.isAlive);
  const piece=from?.pieces.find(p=>p.id===cost.pieceId);
  if(!from||!to||!piece||to.pieces.some(p=>p.id===piece.id))return null;
  return players.map(p=>p.id===from.id?{...p,pieces:p.pieces.filter(coin=>coin.id!==piece.id)}:p.id===to.id?{...p,pieces:[...p.pieces,piece]}:p);
}
/** Share only newly awarded real coins after ordinary ranking, immunity and modifiers settle. */
export function settleHedgePieces(previous:SeasonState,next:SeasonState,runtime:PluginRuntimeSnapshot|undefined):SeasonState {
  if(next===previous||!runtime||runtime.pluginId!=='minorityGame'||runtime.matchId!==previous.mainMatchId||previous.settledMainMatchIds.includes(runtime.matchId)||!next.settledMainMatchIds.includes(runtime.matchId))return next;
  const members=readHedgeMembers(runtime);if(!members||members[0]===members[1]||!members.every(id=>next.players.some(p=>p.id===id&&p.isAlive)))return next;
  const oldIds=new Set(previous.players.flatMap(p=>p.pieces.map(coin=>coin.id)));
  const additions=members.map(id=>next.players.find(p=>p.id===id)!.pieces.filter(coin=>!oldIds.has(coin.id)));
  const pool=additions.flat();if(!pool.length)return next;
  const first=Math.floor(pool.length/2)+(pool.length%2&&additions[0]!.length>=additions[1]!.length?1:0);
  const players=next.players.map(p=>!members.includes(p.id)?p:{...p,pieces:[...p.pieces.filter(coin=>oldIds.has(coin.id)),...pool.slice(p.id===members[0]?0:first,p.id===members[0]?first:pool.length)]});
  return {...next,players,log:[...next.log,`交叉对冲按约分红：${players.find(p=>p.id===members[0])!.name}／${players.find(p=>p.id===members[1])!.name}分得${first}／${pool.length-first}枚新奖励；奇数余币归原得主。`]};
}
