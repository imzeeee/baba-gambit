import {selectLegacyUtility} from '../../ai/kernel/legacy';
import type {MainMatchInitContext,PluginRuntimeSnapshot} from '../../v2/pluginTypes';
import type {MainMatchResult,ContractBreach} from '../../types/mainMatch';
import type {Player} from '../../types/game';
import type {RandomSource} from '../../utils/rng';
import {createSeededRng} from '../../utils/rng';
import {validM3Players,record} from '../../m3/validation';
import {mentalPolicy} from '../../v3/psychology/decision';
import {resolveIntelDirective} from '../../v3/intrigue/intel';
import {breakContract,adjustRelationship} from '../../ai/relationships';
import type {LedgerFrame} from '../../v3/ledger';
import type {WithLoopholes} from '../../v3/intrigue/loopholeTypes';
import {highlight,prioritizeHighlights,recapId,type RoundRecap} from '../../v341/recapTypes';

export const HEAVY_COLORS=['red','green','blue'] as const;
export type HeavyColor=typeof HEAVY_COLORS[number];
export type HeavyToken=HeavyColor|'wild';
export const HEAVY_COLOR_NAMES:Record<HeavyColor,string>={red:'红',green:'绿',blue:'蓝'};
export interface HeavyChoice {rock:number;token:HeavyToken;color:HeavyColor}
export interface HeavyStone {id:string;actorId:string;round:number;rock:number}
export interface HeavyPlacement {actorId:string;rock:number;color:HeavyColor;beforeWeight:number;afterWeight:number;removed:number;removedWeight:number;exploded:boolean}
export interface HeavyRound {round:number;choices:Record<string,HeavyChoice>;initialOrder:string[];passOrder:string[];placementOrder:string[];placements:HeavyPlacement[];penalties:Record<string,number>;resetAfter:boolean}
export interface HeavyState extends MainMatchInitContext,WithLoopholes {
 gameId:'heavyThirteen';rulesVersion:1;actionPoints:number;round:number;status:'SUBMIT'|'PLACING'|'ROUND_RESULT'|'FINISHED';
 hands:Record<string,number[]>;tokens:Record<string,Record<HeavyToken,number>>;choices:Record<string,HeavyChoice>;
 trays:Record<HeavyColor,HeavyStone[]>;queue:string[];initialOrder:string[];deferred:string[];deferredPhase:boolean;passOrder:string[];roundPlacements:HeavyPlacement[];
 penalties:Record<string,number>;scores:Record<string,number>;lastPenalized:Record<string,number>;placementSerial:number;history:HeavyRound[];
 peeks:Record<string,{round:number;targetId:string;rock:number}>;burnRounds:Record<string,number[]>;
 breaches:ContractBreach[];keptPacts:{contractId:string;round:number}[];
}
const copy=<T,>(v:T):T=>structuredClone(v);
const tokenStock=():Record<HeavyToken,number>=>({red:2,green:2,blue:2,wild:1});
const rocks=()=>[0,1,2,3,4,5,6];
const isColor=(v:unknown):v is HeavyColor=>HEAVY_COLORS.includes(v as HeavyColor);
const integer=(v:unknown,min=0,max=10000):v is number=>Number.isSafeInteger(v)&&Number(v)>=min&&Number(v)<=max;
const sum=(stones:readonly HeavyStone[])=>stones.reduce((n,c)=>n+c.rock,0);
const actor=(s:HeavyState,id:string)=>{const p=s.players.find(p=>p.id===id);if(!p)throw Error('该编号未在本桌登记。');return p;};
const choicesLegal=(s:HeavyState,id:string,c:unknown):c is HeavyChoice=>record(c)&&integer(c.rock,0,6)&&s.hands[id]?.includes(c.rock)&&isColor(c.color)&&[...HEAVY_COLORS,'wild'].includes(String(c.token))&&Number(s.tokens[id]?.[c.token as HeavyToken])>0&&(c.token==='wild'||c.token===c.color);
const emptyMap=(ids:readonly string[])=>Object.fromEntries(ids.map(id=>[id,0]));

export function createHeavyThirteen(ctx:MainMatchInitContext,prepareNpcs=true):HeavyState {
 if(!validM3Players(ctx.players,[4,8])||ctx.players.filter(p=>p.isHuman).length>1)throw Error('沉重13需要4至8名不同参赛者。');
 const players=copy(ctx.players).map(p=>({...p,tempChips:0})),ids=players.map(p=>p.id);
 const context:MainMatchInitContext=copy({players,day:ctx.day,matchId:ctx.matchId,relationships:ctx.relationships,contracts:ctx.contracts,socialSignals:ctx.socialSignals,difficulty:ctx.difficulty??'pro',rngSeed:ctx.rngSeed??1,m2Enabled:ctx.m2Enabled??false,...(ctx.modifier?{modifier:ctx.modifier}:{}),...(ctx.profileSnapshot?{profileSnapshot:ctx.profileSnapshot}:{})});
 const s:HeavyState={...context,gameId:'heavyThirteen',rulesVersion:1,actionPoints:0,round:1,status:'SUBMIT',hands:Object.fromEntries(ids.map(id=>[id,rocks()])),tokens:Object.fromEntries(ids.map(id=>[id,tokenStock()])),choices:{},trays:{red:[],green:[],blue:[]},queue:[],initialOrder:[],deferred:[],deferredPhase:false,passOrder:[],roundPlacements:[],penalties:emptyMap(ids),scores:emptyMap(ids),lastPenalized:emptyMap(ids),placementSerial:0,history:[],peeks:{},burnRounds:{},breaches:[],keptPacts:[]};
 return prepareNpcs?prepareHeavyChoices(s):s;
}

/** The observer receives their own inventory and publicly placed stones; no opposing sealed submission. */
export function buildHeavyObservation(s:HeavyState,id:string){
 const p=actor(s,id);
 const pacts=s.contracts.filter(c=>s.m2Enabled&&!c.isBroken&&c.dayCreated===s.day&&c.members.includes(id)&&s.round<=(c.tactical?.roundsCovered??0)).map(c=>({id:c.id,type:String(c.tactical?.type??''),partnerId:c.members.find(n=>n!==id)!,betrays:c.plannedBetrayerIds.includes(id),signal:c.tactical?.signal}));
 return {actor:copy(p),actorId:id,round:s.round,matchId:s.matchId,difficulty:s.difficulty??'pro',status:s.status,hands:[...(s.hands[id]??[])],tokens:{...s.tokens[id]!},trays:Object.fromEntries(HEAVY_COLORS.map(color=>[color,s.trays[color].map(c=>({rock:c.rock,actorId:c.actorId}))])) as Record<HeavyColor,{rock:number;actorId:string}[]>,participants:s.players.map(p=>({id:p.id,name:p.name,penalty:s.penalties[p.id]!})),history:s.history.map(h=>({round:h.round,choices:copy(h.choices),passOrder:[...h.passOrder],penalties:{...h.penalties}})),revealedChoices:s.status==='SUBMIT'?{}:copy(s.choices),ownChoice:s.choices[id]?{...s.choices[id]!}:null,queue:[...s.queue],deferred:[...s.deferred],deferredPhase:s.deferredPhase,pacts,peek:s.peeks[id]?.round===s.round?{...s.peeks[id]!}:null};
}
export type HeavyObservation=ReturnType<typeof buildHeavyObservation>;
export function chooseHeavyChoiceLegacyV40(o:HeavyObservation,rng:RandomSource):HeavyChoice {
 const policy=mentalPolicy(o.actor,{gameId:'heavyThirteen',round:o.round,leading:o.participants.every(p=>p.penalty>=(o.participants.find(p=>p.id===o.actorId)?.penalty??0))});
 let options:HeavyChoice[]=[];
 for(const rock of o.hands)for(const token of [...HEAVY_COLORS,'wild'] as const)if(o.tokens[token]>0)for(const color of token==='wild'?HEAVY_COLORS:[token])options.push({rock,token,color});
 if(!options.length)throw Error('没有可用岩石与颜色筹码。');
 const directive=resolveIntelDirective(o.actor,'heavyThirteen',o.matchId)?.command;
 if(directive?.kind==='LOW_NUMBER'){const min=Math.min(...o.hands);return options.filter(c=>c.rock===min).sort((a,b)=>o.trays[a.color].reduce((n,c)=>n+c.rock,0)-o.trays[b.color].reduce((n,c)=>n+c.rock,0))[0]!;}
 if(o.pacts.some(p=>p.type==='heavy_safe'&&(!p.betrays||policy?.noFirstBetrayal))){const compliant=options.filter(c=>c.rock<=2);if(compliant.length)options=compliant;}
 if(o.difficulty==='rookie')return options[Math.floor(rng()*options.length)]!;
 const total=(color:HeavyColor)=>o.trays[color].reduce((n,c)=>n+c.rock,0);
 const ranked=options.map(c=>{
  const count=o.trays[c.color].length,weight=total(c.color),immediate=weight+c.rock>=13?count:0;
  const publicPressure=o.history.slice(-3).flatMap(h=>Object.values(h.choices)).filter(p=>p.color===c.color).length/Math.max(1,o.participants.length*3);
  let cost=immediate*5+c.rock*.07+(c.token==='wild'?.7:0)+publicPressure*(c.rock+weight)/13;
  if(o.difficulty==='god')cost+=weight+c.rock>=9&&weight+c.rock<13?count*.8:-Math.min(2,c.rock*.1);
  if(o.pacts.some(p=>p.type==='heavy_safe'&&!p.betrays)&&c.rock>2)cost+=4;
  if(policy?.collapse==='ALL_IN')cost-=c.rock*1.2;
  if(policy?.collapse==='FOLLOW')cost+=c.rock*.8;
  return {c,cost:cost+rng()*(o.difficulty==='god'?.2:1.5)};
 });
 ranked.sort((a,b)=>a.cost-b.cost);return ranked[0]!.c;
}
export function chooseHeavyPassLegacyV40(o:HeavyObservation,rng:RandomSource):boolean {
 const own=o.revealedChoices[o.actorId];if(!own||o.deferredPhase)return false;
 const policy=mentalPolicy(o.actor,{gameId:'heavyThirteen',round:o.round});
 if(o.pacts.some(p=>p.type==='heavy_delay'&&(!p.betrays||policy?.noFirstBetrayal)))return true;
 const weight=o.trays[own.color].reduce((n,c)=>n+c.rock,0),atRisk=weight+own.rock>=13;
 if(o.difficulty==='rookie')return atRisk&&rng()<.6;
 const future=o.queue.slice(1).map(id=>o.revealedChoices[id]!).filter(c=>c.color===own.color);
 if(o.difficulty==='god'){
  let w=weight;for(const c of future)w=w+c.rock>=13?c.rock:w+c.rock;
  return w+own.rock<13&&(atRisk||future.some(c=>weight+c.rock>=13));
 }
 return atRisk&&future.length>0;
}
/** NPC choices are computed from the same round-start public view, never sequentially from sealed entries. */
export function prepareHeavyChoices(s:HeavyState):HeavyState {
 if(s.status!=='SUBMIT')throw Error('本轮已揭牌。');const choices={...s.choices};
 for(const p of s.players.filter(p=>!p.isHuman))if(!choices[p.id])choices[p.id]=chooseHeavyChoice(buildHeavyObservation(s,p.id),createSeededRng(`${s.rngSeed}:heavy:${s.round}:${p.id}`));
 if(s.players.every(p=>choices[p.id])){const id=s.players[0]!.id,first=choices[id]!;delete choices[id];return lockHeavyChoice({...s,choices},id,first);}
 return {...s,choices};
}
export function lockHeavyChoice(s:HeavyState,id:string,c:HeavyChoice):HeavyState {
 if(s.status!=='SUBMIT'||s.choices[id]||!choicesLegal(s,id,c))throw Error('只能封存一张可用岩石与一枚颜色筹码；彩虹须指定托盘。');
 const next={...s,choices:{...s.choices,[id]:{...c}}};if(!s.players.every(p=>next.choices[p.id]))return next;
 const order=s.players.map((p,index)=>({id:p.id,rank:(index-(s.round-1)%s.players.length+s.players.length)%s.players.length})).sort((a,b)=>next.choices[a.id]!.rock-next.choices[b.id]!.rock||a.rank-b.rank).map(p=>p.id);
 return {...next,status:'PLACING',initialOrder:order,queue:[...order],hands:Object.fromEntries(s.players.map(p=>[p.id,s.hands[p.id]!.filter(n=>n!==next.choices[p.id]!.rock)])),tokens:Object.fromEntries(s.players.map(p=>[p.id,{...s.tokens[p.id]!,[next.choices[p.id]!.token]:s.tokens[p.id]![next.choices[p.id]!.token]-1}]))};
}
export function submitHeavyChoice(s:HeavyState,id:string,c:HeavyChoice):HeavyState {return lockHeavyChoice(prepareHeavyChoices(s),id,c);}

export function heavyDrop(stones:readonly HeavyStone[],stone:HeavyStone):{stones:HeavyStone[];penalty:number;beforeWeight:number;afterWeight:number;removedWeight:number;exploded:boolean}{
 if(!integer(stone.rock,0,6)||stones.some(c=>!integer(c.rock,0,6)))throw Error('岩石只可为0至6。');
 const beforeWeight=sum(stones),exploded=beforeWeight+stone.rock>=13;
 return {stones:exploded?[{...stone}]:[...copy(stones),{...stone}],penalty:exploded?stones.length:0,beforeWeight,afterWeight:exploded?stone.rock:beforeWeight+stone.rock,removedWeight:exploded?beforeWeight:0,exploded};
}
function settlePacts(s:HeavyState):HeavyState {
 let next=s;
 for(const c of s.contracts.filter(c=>s.m2Enabled&&!c.isBroken&&c.dayCreated===s.day&&c.members.every(id=>s.players.some(p=>p.id===id))&&c.tactical&&s.round<=c.tactical.roundsCovered&&['heavy_safe','heavy_delay'].includes(String(c.tactical.type)))){
  const type=String(c.tactical!.type),betrayer=c.members.find(id=>type==='heavy_safe'?s.choices[id]!.rock>2:!s.passOrder.includes(id));
  if(betrayer){next=breakContract(next,c.id,betrayer);next={...next,breaches:[...next.breaches,{contractId:c.id,betrayerId:betrayer,round:s.round}]};}
  else {let relationships=next.relationships;for(const[from,to]of [c.members,[...c.members].reverse()])relationships=adjustRelationship(relationships,from!,to!,{trust:3});next={...next,relationships,keptPacts:[...next.keptPacts,{contractId:c.id,round:s.round}]};}
 }
 return next;
}
function settleHeavyRound(s:HeavyState):HeavyState {
 const penalties=Object.fromEntries(s.players.map(p=>[p.id,s.roundPlacements.filter(q=>q.actorId===p.id).reduce((n,q)=>n+q.removed,0)]));
 let next=settlePacts(s);const resetAfter=s.round===7;
 const use=next.loopholes?.uses.find(u=>u.gameId===s.gameId&&u.round===s.round);
 if(use){const own=s.choices[use.humanId]!,ownPlacement=s.roundPlacements.findIndex(p=>p.actorId===use.humanId),ownInitial=s.initialOrder.indexOf(use.humanId);
  // A zero stone must actually enter the later-cleared tray. A delayed placement
  // benefits only from a same-tray clear after passing and before its own drop.
  const zeroClear=own.rock===0&&s.roundPlacements.slice(ownPlacement+1).some(p=>p.color===own.color&&p.exploded&&p.removed>=2);
  const delayedClear=s.passOrder.includes(use.humanId)&&s.roundPlacements.slice(0,ownPlacement).some(p=>p.color===own.color&&p.exploded&&(s.initialOrder.indexOf(p.actorId)>ownInitial||s.passOrder.includes(p.actorId)));
  const benefit=penalties[use.humanId]===0&&(zeroClear||delayedClear);next={...next,loopholes:{version:1,uses:next.loopholes!.uses.map(u=>u===use?{...u,fulfilled:true,benefit}:u)}};}
 return {...next,status:s.round===14?'FINISHED':'ROUND_RESULT',...(resetAfter?{hands:Object.fromEntries(s.players.map(p=>[p.id,rocks()])),tokens:Object.fromEntries(s.players.map(p=>[p.id,tokenStock()]))}:{}),history:[...s.history,{round:s.round,choices:copy(s.choices),initialOrder:[...s.initialOrder],passOrder:[...s.passOrder],placementOrder:s.roundPlacements.map(p=>p.actorId),placements:copy(s.roundPlacements),penalties,resetAfter}],players:next.players.map(p=>({...p,emotion:penalties[p.id]!>0?'sweat':'calm'}))};
}
export function actHeavyPlacement(s:HeavyState,id:string,kind:'PASS'|'PLACE'):HeavyState {
 if(s.status!=='PLACING'||s.queue[0]!==id)throw Error('尚未轮到该编号落石。');
 if(kind==='PASS'){
  if(s.deferredPhase||s.passOrder.includes(id))throw Error('本轮只能在首次落石顺位过牌一次。');
  const queue=s.queue.slice(1),deferred=[...s.deferred,id];
  return {...s,passOrder:[...s.passOrder,id],...(queue.length?{queue,deferred}:{queue:[...deferred].reverse(),deferred:[],deferredPhase:true})};
 }
 if(kind!=='PLACE')throw Error('未知落石动作。');
 const c=s.choices[id]!,out=heavyDrop(s.trays[c.color],{id:`${s.matchId}:${s.round}:${id}`,actorId:id,round:s.round,rock:c.rock}),serial=s.placementSerial+1;
 const penalties={...s.penalties,[id]:s.penalties[id]!+out.penalty},queue=s.queue.slice(1),next:HeavyState={...s,trays:{...s.trays,[c.color]:out.stones},queue,penalties,scores:Object.fromEntries(s.players.map(p=>[p.id,-penalties[p.id]!])),placementSerial:serial,lastPenalized:out.penalty?{...s.lastPenalized,[id]:serial}:s.lastPenalized,roundPlacements:[...s.roundPlacements,{actorId:id,rock:c.rock,color:c.color,beforeWeight:out.beforeWeight,afterWeight:out.afterWeight,removed:out.penalty,removedWeight:out.removedWeight,exploded:out.exploded}]};
 if(!queue.length&&s.deferred.length)return {...next,queue:[...s.deferred].reverse(),deferred:[],deferredPhase:true};
 return queue.length?next:settleHeavyRound(next);
}
export function advanceHeavyRound(s:HeavyState):HeavyState {
 if(s.status!=='ROUND_RESULT'||s.round>=14)throw Error('当前轮次尚未清算。');
 return prepareHeavyChoices({...s,round:s.round+1,status:'SUBMIT',choices:{},queue:[],initialOrder:[],deferred:[],deferredPhase:false,passOrder:[],roundPlacements:[],peeks:{}});
}
export function canPeekHeavy(s:HeavyState,id:string,targetId:string):boolean {
 return s.status==='SUBMIT'&&!s.passOrder.includes(id)&&!s.roundPlacements.some(p=>p.actorId===id)&&id!==targetId&&!!s.choices[targetId]&&!s.modifier?.disablePieceBurn&&!s.burnRounds[id]?.includes(s.round)&&!!s.players.find(p=>p.id===id)?.pieces.length;
}
export function burnHeavyPeek(s:HeavyState,id:string,targetId:string):HeavyState {
 if(!canPeekHeavy(s,id,targetId))throw Error('本轮已读取、时机不符、禁烧或匹斯不足，未扣费。');
 return {...s,players:s.players.map(p=>p.id===id?{...p,pieces:p.pieces.slice(1)}:p),burnRounds:{...s.burnRounds,[id]:[...(s.burnRounds[id]??[]),s.round]},peeks:{...s.peeks,[id]:{round:s.round,targetId,rock:s.choices[targetId]!.rock}}};
}
export function planHeavyTrap(s:HeavyState,id:string):HeavyState {
 if(!actor(s,id).isHuman||!['SUBMIT','PLACING'].includes(s.status)||s.roundPlacements.some(p=>p.actorId===id)||s.loopholes?.uses.some(u=>u.gameId===s.gameId&&u.round===s.round))throw Error('每轮只可在自己的落石前登记一次。');
 return {...s,loopholes:{version:1,uses:[...(s.loopholes?.uses??[]),{gameId:s.gameId,round:s.round,humanId:id,accepted:true}]}};
}
export function getHeavyPublicView(s:HeavyState,viewerId='human'){
 actor(s,viewerId);return {gameId:s.gameId,round:s.round,status:s.status,actors:s.players.map(p=>({id:p.id,name:p.name,codename:p.codename,penalty:s.penalties[p.id]!})),trays:copy(s.trays),ownHand:[...s.hands[viewerId]!],ownTokens:{...s.tokens[viewerId]!},ownChoice:s.choices[viewerId]?{...s.choices[viewerId]!}:null,choices:s.status==='SUBMIT'?{}:copy(s.choices),initialOrder:[...s.initialOrder],queue:[...s.queue],deferred:[...s.deferred],passOrder:[...s.passOrder],deferredPhase:s.deferredPhase,history:copy(s.history),peek:s.peeks[viewerId]?.round===s.round?{...s.peeks[viewerId]!}:null};
}
export function getHeavyLedger(s:HeavyState,_viewerId='human'):LedgerFrame {return {gameId:s.gameId,matchId:s.matchId,round:s.round,actors:s.players.map(p=>({id:p.id,name:p.name})),events:s.history.flatMap(h=>s.players.flatMap(p=>[{id:`${h.round}:${p.id}:penalty`,actorId:p.id,round:h.round,kind:'play' as const,value:h.penalties[p.id]!,label:'本轮罚分'},...(h.passOrder.includes(p.id)?[{id:`${h.round}:${p.id}:pass`,actorId:p.id,round:h.round,kind:'cooperate' as const,label:'公开过牌推迟落石'}]:[])]))};}
export function getHeavyResult(s:HeavyState):MainMatchResult {
 if(s.status!=='FINISHED')throw Error('十四轮尚未完成。');
 const rankingIds=[...s.players].sort((a,b)=>s.penalties[a.id]!-s.penalties[b.id]!||s.lastPenalized[a.id]!-s.lastPenalized[b.id]!||a.codename.localeCompare(b.codename)).map(p=>p.id);
 const human=s.players.find(p=>p.isHuman)?.id;
 return {gameId:s.gameId,matchId:s.matchId,rankingIds,winnerIds:[rankingIds[0]!],loserId:rankingIds.at(-1)!,detainedPlayerId:rankingIds.at(-2),pieceRewards:{},breaches:s.breaches,keptPacts:s.keptPacts,playerStatsDelta:{bluffsAttempted:0,bluffsCaught:0,betrayalsCommitted:s.breaches.filter(b=>actor(s,b.betrayerId).isHuman).length,piecesBurned:s.burnRounds[human??'']?.length??0},profileDelta:{heavyRounds:s.history.length,heavyPasses:s.history.filter(h=>human&&h.passOrder.includes(human)).length,heavyExplosions:s.history.flatMap(h=>h.placements).filter(p=>p.actorId===human&&p.exploded).length,heavyPenalties:human?s.penalties[human]??0:0,heavyPeeks:s.burnRounds[human??'']?.length??0,heavyBetrayals:s.breaches.filter(b=>b.betrayerId===human).length},summaryLog:s.history.map(h=>`第${h.round}轮：${h.placements.filter(p=>p.exploded).map(p=>`${actor(s,p.actorId).name}触发${HEAVY_COLOR_NAMES[p.color]}盘，罚${p.removed}分`).join('；')||'无人超重'}`)};
}
export function getHeavyRecap(runtime:PluginRuntimeSnapshot,_players:readonly Player[],viewerId='human'):RoundRecap|null {
 if(runtime.pluginId!=='heavyThirteen')return null;const s=runtime.state as HeavyState,h=s.history?.at(-1);if(!h)return null;
 const best=Math.min(...Object.values(h.penalties)),winnerIds=s.players.filter(p=>h.penalties[p.id]===best).map(p=>p.id),rows=s.players.map(p=>{const r=highlight(p.id,p.name,h.penalties[p.id]!,s.history.reduce((n,h)=>n+h.penalties[p.id]!,0),'罚分',winnerIds.includes(p.id));return {...r,tone:r.delta>0?'loss' as const:'neutral' as const};}),own=rows.find(r=>r.actorId===viewerId);if(!own)return null;
 return {id:recapId(runtime,h.round),gameId:s.gameId,round:h.round,roundLabel:`第 ${h.round} 轮结算`,winnerTitle:best===0?`${winnerIds.map(id=>actor(s,id).name).join('、')} 安全落石`:`${winnerIds.map(id=>actor(s,id).name).join('、')} 罚分最少`,reasonSummary:h.placements.some(p=>p.exploded)?h.placements.filter(p=>p.exploded).map(p=>`${actor(s,p.actorId).name}令${HEAVY_COLOR_NAMES[p.color]}盘≥13，清走${p.removed}张旧石，+${p.removed}罚分`).join('；'):'三个托盘均未超重，本轮全员+0罚分',playerDelta:own.text,highlights:prioritizeHighlights(rows,viewerId,rows.length),mode:'popup',details:[`落石顺序：${h.placementOrder.map(id=>actor(s,id).name).join(' → ')}`,`过牌先后：${h.passOrder.map(id=>actor(s,id).name).join(' → ')||'无'}；过牌者按逆序落石。`,...(h.resetAfter?['第7轮清算完毕，手牌与颜色筹码已重置，托盘保留。']:[])]};
}

function verifyPublicHistory(s:HeavyState):boolean {
 // Replay only resolved public choices; no AI, new random samples or hidden peek map.
 let replay=createHeavyThirteen({...s,contracts:[],m2Enabled:false},false);
 const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
 for(const h of s.history){
  for(const p of s.players)replay=lockHeavyChoice(replay,p.id,h.choices[p.id]!);
  let steps=0;
  while(replay.status==='PLACING'){
   const id=replay.queue[0]!,pass=!replay.deferredPhase&&h.passOrder.includes(id);
   replay=actHeavyPlacement(replay,id,pass?'PASS':'PLACE');if(++steps>16)return false;
  }
  const expected=replay.history.at(-1)!;
  for(const key of ['initialOrder','passOrder','placementOrder','placements','penalties','resetAfter'] as const)if(!same(expected[key],h[key]))return false;
  if(replay.round<s.round)replay={...replay,round:replay.round+1,status:'SUBMIT',choices:{},queue:[],initialOrder:[],deferred:[],deferredPhase:false,passOrder:[],roundPlacements:[],peeks:{}};
 }
 if(s.status==='SUBMIT'||s.status==='PLACING'){
  for(const p of s.players)if(s.choices[p.id])replay=lockHeavyChoice(replay,p.id,s.choices[p.id]!);
  if(s.status==='PLACING'){
   let steps=0;
   while(replay.roundPlacements.length<s.roundPlacements.length||replay.passOrder.length<s.passOrder.length){
    const id=replay.queue[0]!,pass=!replay.deferredPhase&&s.passOrder.includes(id);
    replay=actHeavyPlacement(replay,id,pass?'PASS':'PLACE');if(++steps>16||replay.status!=='PLACING')return false;
   }
  }
 }
 for(const key of ['status','queue','initialOrder','deferred','deferredPhase','passOrder','roundPlacements','penalties','scores','lastPenalized','placementSerial','hands','tokens','trays'] as const)if(!same(replay[key],s[key]))return false;
 return true;
}

/** Invariants include exact seven-round inventories, every public penalty, and the active atomic queue. */
export function validateHeavyRuntime(value:unknown,players?:readonly Player[],matchId?:string):value is HeavyState {
 try{
  if(!record(value))return false;const s=value as unknown as HeavyState;
  if(s.gameId!=='heavyThirteen'||s.rulesVersion!==1||!validM3Players(s.players,[4,8],players)||s.players.filter(p=>p.isHuman).length>1||typeof s.matchId!=='string'||matchId&&s.matchId!==matchId||!integer(s.round,1,14)||!integer(s.day,1,100)||!integer(s.rngSeed,0,0xffffffff)||typeof s.m2Enabled!=='boolean'||!record(s.relationships)||!['rookie','pro','god'].includes(s.difficulty??'pro')||!['SUBMIT','PLACING','ROUND_RESULT','FINISHED'].includes(s.status)||s.actionPoints!==0||!integer(s.placementSerial,0,112)||!record(s.hands)||!record(s.tokens)||!record(s.choices)||!record(s.penalties)||!record(s.scores)||!record(s.lastPenalized)||!record(s.trays)||!record(s.peeks)||!record(s.burnRounds)||![s.history,s.queue,s.initialOrder,s.deferred,s.passOrder,s.roundPlacements,s.contracts,s.socialSignals,s.breaches,s.keptPacts].every(Array.isArray)||typeof s.deferredPhase!=='boolean'||s.players.some(p=>p.tempChips!==0))return false;
  const ids=s.players.map(p=>p.id),idSet=new Set(ids),keys=(v:object)=>Object.keys(v).every(id=>idSet.has(id)),list=(a:unknown)=>Array.isArray(a)&&new Set(a).size===a.length&&a.every(id=>idSet.has(id));
  if(![s.hands,s.tokens,s.choices,s.penalties,s.scores,s.lastPenalized,s.peeks,s.burnRounds].every(keys)||![s.queue,s.initialOrder,s.deferred,s.passOrder].every(list)||s.history.length!==(s.status==='ROUND_RESULT'||s.status==='FINISHED'?s.round:s.round-1)||s.status==='FINISHED'&&s.round!==14||s.status==='ROUND_RESULT'&&s.round>=14)return false;
  if(!ids.every(id=>Array.isArray(s.hands[id])&&new Set(s.hands[id]).size===s.hands[id]!.length&&s.hands[id]!.every(n=>integer(n,0,6))&&record(s.tokens[id])&&Object.keys(s.tokens[id]!).length===4&&[...HEAVY_COLORS,'wild'].every(t=>integer(s.tokens[id]![t as HeavyToken],0,t==='wild'?1:2))&&Object.values(s.tokens[id]!).reduce((n,c)=>n+c,0)===s.hands[id]!.length&&integer(s.penalties[id],0,112)&&s.scores[id]===-s.penalties[id]!&&integer(s.lastPenalized[id],0,s.placementSerial)))return false;
  const used=s.status==='PLACING'||s.status==='ROUND_RESULT'||s.status==='FINISHED';
  if(used&&Object.keys(s.choices).length!==ids.length||!Object.entries(s.choices).every(([id,c])=>record(c)&&integer(c.rock,0,6)&&isColor(c.color)&&[...HEAVY_COLORS,'wild'].includes(c.token)&&(c.token==='wild'||c.token===c.color)&&(used||choicesLegal(s,id,c))))return false;
  const allStones:HeavyStone[]=[];for(const color of HEAVY_COLORS){if(!Array.isArray(s.trays[color])||sum(s.trays[color])>=13)return false;for(const stone of s.trays[color]){if(!record(stone)||typeof stone.id!=='string'||!idSet.has(stone.actorId)||!integer(stone.round,1,s.round)||!integer(stone.rock,0,6))return false;allStones.push(stone);}}
  if(new Set(allStones.map(c=>c.id)).size!==allStones.length||!ids.every(id=>(s.burnRounds[id]??[]).every((r,i,a)=>integer(r,1,s.round)&&a.indexOf(r)===i)))return false;
  for(const[id,p]of Object.entries(s.peeks))if(!record(p)||p.round!==s.round||!idSet.has(p.targetId)||p.targetId===id||!integer(p.rock,0,6)||p.rock!==s.choices[p.targetId]?.rock||!s.burnRounds[id]?.includes(p.round))return false;
  for(let i=0;i<s.history.length;i++){const h=s.history[i]!;if(!record(h)||h.round!==i+1||!record(h.choices)||Object.keys(h.choices).length!==ids.length||!record(h.penalties)||!list(h.initialOrder)||h.initialOrder.length!==ids.length||!list(h.placementOrder)||h.placementOrder.length!==ids.length||!list(h.passOrder)||!Array.isArray(h.placements)||h.placements.length!==ids.length||h.resetAfter!==(h.round===7))return false;for(const id of ids)if(!integer(h.penalties[id],0,112)||h.penalties[id]!==h.placements.filter(p=>p.actorId===id).reduce((n,p)=>n+p.removed,0))return false;}
  if(!ids.every(id=>s.penalties[id]===s.history.reduce((n,h)=>n+h.penalties[id]!,0)+(s.status==='PLACING'?s.roundPlacements.filter(p=>p.actorId===id).reduce((n,p)=>n+p.removed,0):0)))return false;
  if(s.status==='PLACING'&&(!s.queue.length||!ids.every(id=>Number(s.queue.includes(id))+Number(s.deferred.includes(id))+s.roundPlacements.filter(p=>p.actorId===id).length===1)))return false;
  if(s.status==='SUBMIT'&&(s.queue.length||s.roundPlacements.length||s.passOrder.length||s.deferred.length))return false;
  const cycleStart=s.round<=7?0:7,completed=s.status==='SUBMIT'?s.round-1:s.round,reset=s.round===7&&(s.status==='ROUND_RESULT');
  for(const id of ids){const choices=s.history.slice(cycleStart).map(h=>h.choices[id]!),live=s.status==='PLACING'?[s.choices[id]!]:[];if(reset){if(s.hands[id]!.length!==7) return false;}else{const consumed=[...choices,...live];if(consumed.length!==completed-cycleStart||new Set(consumed.map(c=>c.rock)).size!==consumed.length||rocks().filter(n=>!consumed.some(c=>c.rock===n)).join()!==[...s.hands[id]!].sort((a,b)=>a-b).join())return false;const stock=tokenStock();for(const c of consumed)stock[c.token]--;if([...HEAVY_COLORS,'wild'].some(t=>stock[t as HeavyToken]!==s.tokens[id]![t as HeavyToken]))return false;}}
  return verifyPublicHistory(s);
 }catch{return false;}
}

export function chooseHeavyChoice(o:HeavyObservation,rng:RandomSource):HeavyChoice{return selectLegacyUtility("heavyThirteen",o,rng,brainRng=>chooseHeavyChoiceLegacyV40(o,brainRng));}

export function chooseHeavyPass(o:HeavyObservation,rng:RandomSource):boolean{return selectLegacyUtility("heavyThirteen",o,rng,brainRng=>chooseHeavyPassLegacyV40(o,brainRng));}
