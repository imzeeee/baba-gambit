import {legacyPlayedGameIds} from './legacyEvidence';
import type {SeasonState} from '../types/season';
import {GAME_CATALOGUE} from '../v40/catalog';
import {normalizeBanterIds} from '../story/ingredientBanter';

export const STICKER_CATEGORIES=[{id:'survival',name:'冷库生存'},{id:'ensemble',name:'五结局与群像'},{id:'games',name:'博弈高光'},{id:'chef',name:'主厨特调'}] as const;
export type StickerCategory=typeof STICKER_CATEGORIES[number]['id'];
export const STICKERS=[
  {id:'first_checkin',category:'survival',name:'入库报到',hint:'开启并完成首个主赛回合。'},
  {id:'deathmatch_survivor',category:'survival',name:'油锅退散',hint:'赢得一场淘汰赛。'},
  {id:'deathmatch_hattrick',category:'survival',name:'三连死斗王',hint:'在同一赛季累计赢得三场淘汰赛。'},
  {id:'regular_ghost',category:'survival',name:'隐身老土豆',hint:'常规阶段零淘汰赛，进入最终决赛。'},
  {id:'promise_keeper',category:'survival',name:'铁壁守约人',hint:'同一赛季达成至少两次合作或守约，且保持零背刺。'},
  {id:'first_champion',category:'survival',name:'特级幸存者',hint:'首次赢得赛季冠军。'},
  {id:'ending_solanine_stamp',category:'ensemble',name:'翠绿新芽',hint:'赢到最后，留下一份属于自己的回执。'},
  {id:'ending_uprising_stamp',category:'ensemble',name:'并肩翻盘',hint:'全程零背刺，维系伙伴信任并夺冠。'},
  {id:'ending_root_stamp',category:'ensemble',name:'暗角安眠',hint:'常规阶段避开淘汰赛，低调夺冠。'},
  {id:'ending_fries_stamp',category:'ensemble',name:'黄金脆条',hint:'开局首轮即光速离场。'},
  {id:'banter_listener',category:'ensemble',name:'冷库听壁角',hint:'亲耳听过六组不同的冤家闲话。'},
  {id:'banter_master',category:'ensemble',name:'冷库百事通',hint:'收齐全部十八组冤家闲话。'},
  {id:'all_origins',category:'games',name:'三品相图鉴',hint:'高山带泥薯、菜场特价薯、货架磕碰薯各开过一次局。'},
  {id:'games_explorer_15',category:'games',name:'牌桌常客',hint:'累计游玩十五款不同的游戏，赛季或纯玩均计。'},
  {id:'games_master_30',category:'games',name:'博弈百科',hint:'累计游玩三十款不同的游戏。'},
  {id:'seeded_challenger',category:'games',name:'同题竞技',hint:'使用冷库种子码完成一次完整赛季，夺冠或离场均计。'},
  {id:'arena_streak',category:'games',name:'纯玩连胜',hint:'在纯玩、自定义擂台或同一赛季达成三连胜。'},
  {id:'giant_slayer',category:'games',name:'以下克上',hint:'公开筹码落后时取胜，或在淘汰赛击败当前领跑者。'},
  {id:'chef_first_taste',category:'chef',name:'初尝特调',hint:'开启至少一项主厨特调词条并夺冠。'},
  {id:'chef_overexposed',category:'chef',name:'顶灯硬汉',hint:'开启「顶灯过曝」并夺冠。'},
  {id:'chef_double_grudge',category:'chef',name:'众矢之的',hint:'开启「全员记仇」并夺冠。'},
  {id:'chef_tight_pantry',category:'chef',name:'精打细算',hint:'开启「缩水冷链」并夺冠。'},
  {id:'chef_master_ai',category:'chef',name:'米其林死磕',hint:'开启「特级评委」并夺冠。'},
  {id:'chef_full_banquet',category:'chef',name:'满汉全席',hint:'同时开启至少三项主厨特调词条并夺冠。'},
] as const satisfies readonly {id:string;category:StickerCategory;name:string;hint:string}[];
export type StickerId=typeof STICKERS[number]['id'];
export interface StickerUnlock {id:StickerId;unlockedAt:number;eventId:string}
export interface StickerRun {deathWins:number;streak:number}
export interface StickerBookState {version:1;unlocked:Partial<Record<StickerId,StickerUnlock>>;playedGameIds:string[];originIds:string[];receipts:string[];runs:Record<string,StickerRun>}
export const STICKER_STORAGE_KEY='black-box-coldroom-stickers-v1';
// Descriptor metadata contains all 60 IDs before bootstrap; no loader is invoked here.
const allGameIds=new Set(GAME_CATALOGUE.map(game=>game.id));
const isGameId=(id:string)=>allGameIds.has(id);
const originIds=new Set(['forensic_auditor','debt_broker','insolvency_risk']);
const chefs=['overexposed','double_grudge','tight_pantry','master_chef_ai','iron_stakes'];
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const text=(v:unknown):v is string=>typeof v==='string'&&v.length>0&&v.length<=1000;
const count=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const date=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=8.64e15;
const unique=(v:unknown,allow?:(id:string)=>boolean):string[]=>Array.isArray(v)?[...new Set(v.filter((id):id is string=>text(id)&&(!allow||allow(id))))]:[];
export const emptyStickerBook=():StickerBookState=>({version:1,unlocked:{},playedGameIds:[],originIds:[],receipts:[],runs:{}});
export function getSticker(id:unknown){return STICKERS.find(sticker=>sticker.id===id);}
export function readStickerBook(value:unknown):StickerBookState {
  const next=emptyStickerBook();if(!object(value)||value.version!==1)return next;
  if(object(value.unlocked))for(const sticker of STICKERS){const raw=value.unlocked[sticker.id];if(object(raw)&&date(raw.unlockedAt)&&text(raw.eventId))next.unlocked[sticker.id]={id:sticker.id,unlockedAt:raw.unlockedAt,eventId:raw.eventId};}
  next.playedGameIds=unique(value.playedGameIds,isGameId);next.originIds=unique(value.originIds,id=>originIds.has(id));next.receipts=unique(value.receipts);
  if(object(value.runs))for(const [id,raw] of Object.entries(value.runs))if(text(id)&&!['__proto__','constructor','prototype'].includes(id)&&object(raw)&&count(raw.deathWins)&&count(raw.streak))next.runs[id]={deathWins:raw.deathWins,streak:raw.streak};
  return next;
}
export interface StickerObservationOptions {preview?:boolean;now?:number;seededChallenge?:boolean;chefModifiers?:readonly string[];originId?:string}
export interface StickerGameObservation {
  matchId:string;gameId:string;scope:'season'|'pure'|'practice'|'arena'|'endless';stage:'started'|'round'|'finished';
  round?:number;main?:boolean;deathMatch?:boolean;outcome?:'win'|'loss'|'draw';sessionId?:string;
  /** A host-confirmed public deficit/leader comparison. Never derive it from private cards. */
  underdogWin?:boolean;winningStreak?:number;
}
export interface StickerRetroactiveSources {library?:unknown;progress?:unknown;playedGameIds?:unknown;originIds?:unknown;seasons?:readonly SeasonState[];metaProfile?:unknown}
export interface StickerObservationResult {state:StickerBookState;unlocked:StickerId[]}
function finish(before:StickerBookState,next:StickerBookState):StickerObservationResult {
  return {state:JSON.stringify(before)===JSON.stringify(next)?before:next,unlocked:STICKERS.filter(s=>next.unlocked[s.id]&&!before.unlocked[s.id]).map(s=>s.id)};
}
function unlock(state:StickerBookState,id:StickerId,eventId:string,now:number){if(!state.unlocked[id])state.unlocked[id]={id,eventId,unlockedAt:now};}
function assessCollections(state:StickerBookState,now:number){
  if(state.originIds.length>=3)unlock(state,'all_origins','collection:origins',now);
  if(state.playedGameIds.length>=15)unlock(state,'games_explorer_15','collection:games15',now);
  if(state.playedGameIds.length>=30)unlock(state,'games_master_30','collection:games30',now);
}
export function observeStickerGame(before:StickerBookState,event:StickerGameObservation,options:StickerObservationOptions={}):StickerObservationResult {
  if(options.preview||!text(event.matchId)||!isGameId(event.gameId)||!['season','pure','practice','arena','endless'].includes(event.scope)||!['started','round','finished'].includes(event.stage))return {state:before,unlocked:[]};
  const next=readStickerBook(before),now=date(options.now)?options.now:Date.now();
  next.playedGameIds=unique([...next.playedGameIds,event.gameId]);
  if(event.stage==='round'&&event.main===true&&count(event.round)&&event.round>0)unlock(next,'first_checkin',`${event.matchId}:round:${event.round}`,now);
  if(event.stage==='finished'&&['win','loss','draw'].includes(String(event.outcome))){
    const receipt=`game-finished:${event.matchId}`;
    if(!next.receipts.includes(receipt)){
      next.receipts.push(receipt);
      const key=event.scope==='season'?`season:${event.sessionId??event.matchId}`:`${event.scope}:${event.sessionId??'standalone'}`;
      const previous=next.runs[key]??{deathWins:0,streak:0},won=event.outcome==='win';
      const run={deathWins:previous.deathWins+Number(won&&event.deathMatch===true),streak:won?previous.streak+1:0};next.runs[key]=run;
      if(event.main===true)unlock(next,'first_checkin',receipt,now);
      if(won&&event.deathMatch===true)unlock(next,'deathmatch_survivor',receipt,now);
      if(event.scope==='season'&&run.deathWins>=3)unlock(next,'deathmatch_hattrick',receipt,now);
      if(run.streak>=3||won&&count(event.winningStreak)&&event.winningStreak>=3)unlock(next,'arena_streak',receipt,now);
      if(won&&event.underdogWin===true)unlock(next,'giant_slayer',receipt,now);
    }
  }
  assessCollections(next,now);return finish(before,next);
}
export function observeStickerSeason(before:StickerBookState,season:SeasonState,options:StickerObservationOptions={}):StickerObservationResult {
  if(options.preview||!text(season.sessionId)||season.developerSkipMain||season.developerOverridePreview)return {state:before,unlocked:[]};
  const human=season.players.find(p=>p.isHuman);if(!human)return {state:before,unlocked:[]};
  const instance=(season as SeasonState&{runInstanceId?:string}).runInstanceId??season.sessionId;
  let next=readStickerBook(before);const now=date(options.now)?options.now:Date.now();
  const origin=options.originId??(season.background?.active?season.background.id:undefined);
  if(origin&&originIds.has(origin))next.originIds=unique([...next.originIds,origin]);
  for(const id of season.settledMainMatchIds){
    const prefix=`${season.sessionId}-main-`,day=id.startsWith(prefix)?Number(id.slice(prefix.length)):NaN;
    if(Number.isInteger(day)&&day>=1&&day<=(season.config?.days??3)){
      unlock(next,'first_checkin',`settled:${instance}:${id}`,now);const game=season.mainSchedule?.[day-1];if(game&&isGameId(game))next.playedGameIds=unique([...next.playedGameIds,game]);
    }
  }
  const result=season.lastDuelResult;
  if(result&&season.eliminationPair?.includes(human.id)&&season.settledDuelIds.includes(season.duelId))next=observeStickerGame(next,{matchId:`${instance}:${season.sessionId}-duel-${season.duelId}`,gameId:season.deathGameId??'blackAndWhite',scope:'season',sessionId:instance,stage:'finished',deathMatch:true,outcome:result.winnerIds.includes(human.id)?'win':result.loserId===human.id?'loss':'draw'},options).state;
  const t=season.seasonTelemetry,observed=season.seasonTelemetryComplete===true&&!!t;
  if(observed&&t.betrayalCount===0&&count(t.cooperationCount)&&t.cooperationCount>=2)unlock(next,'promise_keeper',`${instance}:kept`,now);
  if(observed&&t.playerDeathMatchCount===0&&season.finalStage==='FINAL'&&human.isAlive&&season.eliminationPair?.includes(human.id))unlock(next,'regular_ghost',`${instance}:final`,now);
  const champion=human.isAlive&&season.championId===human.id&&season.endReason==='CHAMPION'&&['SEASON_END','OVERRIDE'].includes(season.phase);
  const config=season.config as (SeasonState['config']&{chefModifiers?:readonly string[];seedCodeImported?:boolean});
  if(champion){
    unlock(next,'first_champion',`${instance}:champion`,now);
    const modifiers=unique(options.chefModifiers??config?.chefModifiers,id=>chefs.includes(id));
    if(modifiers.length)unlock(next,'chef_first_taste',`${instance}:chef`,now);
    const specific={overexposed:'chef_overexposed',double_grudge:'chef_double_grudge',tight_pantry:'chef_tight_pantry',master_chef_ai:'chef_master_ai'} as const;
    for(const [modifier,id] of Object.entries(specific))if(modifiers.includes(modifier))unlock(next,id,`${instance}:chef:${modifier}`,now);
    if(modifiers.length>=3)unlock(next,'chef_full_banquet',`${instance}:chef3`,now);
  }
  if(season.phase==='SEASON_END'&&(champion||!human.isAlive)&&(options.seededChallenge??config?.seedCodeImported)===true)unlock(next,'seeded_challenger',`${instance}:seed`,now);
  assessCollections(next,now);return finish(before,next);
}
/** Import only affirmative historical facts; defaults, scheduled games and total wins are not streaks. */
export function retroactiveStickerSync(before:StickerBookState,sources:StickerRetroactiveSources,options:StickerObservationOptions={}):StickerObservationResult {
  if(options.preview)return {state:before,unlocked:[]};
  let next=readStickerBook(before);const now=date(options.now)?options.now:Date.now();
  const library=object(sources.library)?sources.library:{},endings=unique(library.unlockedEndingIds??library.unlockedEndings);
  const endingStickers={ending_solanine:'ending_solanine_stamp',hidden_uprising:'ending_uprising_stamp',hidden_forgotten_root:'ending_root_stamp',hidden_speedrun_fries:'ending_fries_stamp'} as const;
  for(const [ending,id] of Object.entries(endingStickers))if(endings.includes(ending))unlock(next,id,`legacy:ending:${ending}`,now);
  if(endings.some(id=>['ending_solanine','hidden_uprising','hidden_forgotten_root'].includes(id)))unlock(next,'first_champion','legacy:champion-ending',now);
  const banters=normalizeBanterIds(library.unlockedBanterIds);
  if(banters.length>=6)unlock(next,'banter_listener','collection:banter6',now);
  if(banters.length>=18)unlock(next,'banter_master','collection:banter18',now);
  const progress=object(sources.progress)?sources.progress:{},honors=object(progress.honors)?progress.honors:{};
  for(const key of ['normal_clear','true_clear','grand_champion','god_champion']){const honor=honors[key];if(object(honor)&&text(honor.runId)&&date(honor.unlockedAt))unlock(next,'first_champion',`legacy:honor:${honor.runId}`,honor.unlockedAt);}
  if(count(progress.bestEndlessStreak)&&progress.bestEndlessStreak>=3)unlock(next,'arena_streak','legacy:public-streak',now);
  next.playedGameIds=unique([...next.playedGameIds,...unique(sources.playedGameIds,isGameId),...legacyPlayedGameIds(sources.metaProfile)]);
  next.originIds=unique([...next.originIds,...unique(sources.originIds,id=>originIds.has(id))]);
  for(const season of sources.seasons??[])next=observeStickerSeason(next,season,{...options,now}).state;
  assessCollections(next,now);return finish(before,next);
}
