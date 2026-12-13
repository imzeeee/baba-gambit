import {chefInitialResource,chefResourceMap} from '../../season/chefModifiers';
import {registerEngineRuntime} from '../../v2/engineRuntimeRegistry';
import type {MainMatchInitContext} from '../../v2/pluginTypes';
import type {MainMatchResult,ContractBreach} from '../../types/mainMatch';
import type {Player} from '../../types/game';
import type {SecretContract} from '../../types/social';
import type {LedgerFrame} from '../../v3/ledger';
import type {WithLoopholes} from '../../v3/intrigue/loopholeTypes';
import {latestLoophole,changeLoophole} from '../../v3/intrigue/loopholeTypes';
import {resolveIntelDirective} from '../../v3/intrigue/intel';
import {mentalPolicy,mentalPersonality} from '../../v3/psychology/decision';
import {validM3Players,record} from '../../m3/validation';
import {validateTacticalTerms} from '../../m2/persistence';
import {breakContract} from '../../ai/relationships';
import type {RandomSource} from '../../utils/rng';
import {chooseUtilityAction,type AiCandidate} from '../../ai/kernel';

export const LIFETIME_INITIAL_SECONDS=600;
export const LIFETIME_ROUNDS=10;
export interface LifetimeRound {round:number;winnerId:string|null;points:number}
export interface LifetimePrivateRound {round:number;bids:Record<string,number>}
export interface LifetimePeek {targetId:string;round:number;seconds:number}
export interface LifetimeState extends WithLoopholes {
  gameId:'lifetimeAuction';rulesVersion:1;matchId:string;day:number;round:number;actionPoints:number;
  status:'BIDDING'|'AWAITING_REVEAL'|'ROUND_RESULT'|'FINISHED';players:Player[];
  relationships:MainMatchInitContext['relationships'];contracts:SecretContract[];
  socialSignals:MainMatchInitContext['socialSignals'];m2Enabled:boolean;difficulty:'rookie'|'pro'|'god';
  modifier?:MainMatchInitContext['modifier'];rngSeed:number;
  /** Private authoritative resources. Never pass these maps to a renderer or another actor. */
  balances:Record<string,number>;bids:Record<string,number>;privateRounds:LifetimePrivateRound[];
  scores:Record<string,number>;history:LifetimeRound[];peekInfo:Record<string,LifetimePeek>;peekRounds:Record<string,number[]>;
  zeroClaims:string[];breaches:ContractBreach[];keptPacts:{contractId:string;round:number}[];
}
const clone=<T,>(v:T):T=>structuredClone(v);
const integer=(n:unknown,min=0,max=600):n is number=>Number.isSafeInteger(n)&&Number(n)>=min&&Number(n)<=max;
const actor=(s:LifetimeState,id:string)=>{const p=s.players.find(p=>p.id===id);if(!p)throw Error('参赛者不在本场。');return p;};
export function createLifetimeAuction(ctx:MainMatchInitContext):LifetimeState {
  if(!validM3Players(ctx.players,[4,8]))throw Error('寿命拍卖需要4至8名参赛者。');
  const players=clone(ctx.players).map(p=>({...p,tempChips:0})),ids=players.map(p=>p.id);
  return {gameId:'lifetimeAuction',rulesVersion:1,matchId:ctx.matchId,day:ctx.day,round:1,actionPoints:0,status:'BIDDING',players,
    relationships:clone(ctx.relationships),contracts:clone(ctx.contracts),socialSignals:clone(ctx.socialSignals),m2Enabled:ctx.m2Enabled??false,difficulty:ctx.difficulty??'pro',rngSeed:ctx.rngSeed??1,
    ...(ctx.modifier?{modifier:clone(ctx.modifier)}:{}),balances:chefResourceMap(players,600,10),bids:{},scores:Object.fromEntries(ids.map(id=>[id,0])),history:[],privateRounds:[],peekInfo:{},peekRounds:{},zeroClaims:[],breaches:[],keptPacts:[]};
}
export function lifetimePoint(s:LifetimeState):number{return s.round===10&&s.modifier?.doubleFinalRound?2:1;}
/** Monotonic elapsed time and direct fill share the very same final integer bid. */
export function lifetimeHeldBid(base:number,elapsedMs:number,available:number):number {
  if(!integer(base)||!integer(available)||!Number.isFinite(elapsedMs)||elapsedMs<0)throw Error('计时输入无效。');
  return Math.min(available,base+Math.floor(elapsedMs/200));
}
export const formatLifetime=(seconds:number)=>`${Math.floor(seconds/60).toString().padStart(2,'0')}:${(seconds%60).toString().padStart(2,'0')}`;
export function lifetimeRiskBand(seconds:number):'充裕'|'过半'|'告急'{return seconds>300?'充裕':seconds>100?'过半':'告急';}
/** Actor-local observation: no opponent balance, bid, participation flag or private round is reachable. */
export function buildLifetimeObservation(s:LifetimeState,id:string){
  const p=actor(s,id);
  return {actor:clone(p),actorId:id,matchId:s.matchId,round:s.round,difficulty:s.difficulty,ownSeconds:s.balances[id]!,
    participants:s.players.map(q=>({id:q.id,codename:q.codename,score:s.scores[q.id]!})),history:s.history.map(h=>({round:h.round,winnerId:h.winnerId,points:h.points})),
    zeroClaims:[...s.zeroClaims],relations:clone(s.relationships[id]??{}),
    contracts:s.contracts.filter(c=>s.m2Enabled&&!c.isBroken&&c.members.includes(id)&&c.dayCreated===s.day&&s.round<=(c.tactical?.roundsCovered??0)).map(c=>({...clone(c),plannedBetrayerIds:c.plannedBetrayerIds.filter(actorId=>actorId===id)}))};
}
export type LifetimeObservation=ReturnType<typeof buildLifetimeObservation>;
export function chooseLifetimeBid(o:LifetimeObservation,rng:RandomSource):number {
  if(o.ownSeconds<=0)return 0;
  const command=resolveIntelDirective(o.actor,'lifetimeAuction',o.matchId)?.command as {kind:string}|undefined;
  if(command?.kind==='YIELD_TIME'||command?.kind==='TIME_YIELD'||command?.kind==='YIELD_AUCTION')return 0;
  const personality=mentalPersonality(o.actor,{gameId:'lifetimeAuction',round:o.round}),policy=mentalPolicy(o.actor,{gameId:'lifetimeAuction',round:o.round});
  if(policy?.collapse==='FOLLOW')return rng()<.7?0:Math.min(o.ownSeconds,1+Math.floor(rng()*6));
  if(policy?.collapse==='ALL_IN')return Math.min(o.ownSeconds,Math.ceil(o.ownSeconds*(.55+rng()*.4)));
  const remaining=11-o.round,maxScore=Math.max(...o.participants.map(p=>p.score)),ownScore=o.participants.find(p=>p.id===o.actorId)!.score;
  const leaderWins=o.history.filter(h=>o.participants.some(p=>p.id===h.winnerId&&p.score===maxScore)).length;
  let budget=o.ownSeconds/remaining;
  if(o.difficulty==='rookie')budget*=.35+personality.risk*.85+rng()*.65;
  else budget*=.7+personality.risk*.55+rng()*.55+(maxScore-ownScore)*.06+(o.difficulty==='god'?Math.min(.28,leaderWins*.035):0);
  for(const c of o.contracts){const type=String(c.tactical?.type),partner=c.members.find(id=>id!==o.actorId)!,betrays=!policy?.noFirstBetrayal&&c.plannedBetrayerIds.includes(o.actorId);
    if(type==='time_yield'&&!betrays)return 0;
    if(type==='time_pressure'){const target=o.participants.find(p=>p.id===c.tactical?.targetId);if(target&&target.score===maxScore&&target.score>ownScore)budget*=betrays?.25:1.3;}
    if(type==='time_yield'&&betrays)budget*=1.35;
    if(c.tactical?.signal==='warn'&&o.relations[partner]?.trust>25)budget*=.85;
  }
  if(o.zeroClaims.some(id=>id!==o.actorId)){
    const trust=Math.max(...o.zeroClaims.filter(id=>id!==o.actorId).map(id=>o.relations[id]?.trust??0));
    const catches=o.difficulty==='god'?rng()<.65:o.difficulty==='pro'?rng()<.25: false;
    budget=catches?budget*1.2:Math.min(budget,2+Math.floor(rng()*(trust>=30?4:8)));
  }
  if(o.actor.aiBrain?.enabled){
    const max=Math.max(0,o.ownSeconds),cap=(n:number)=>Math.max(0,Math.min(max,Math.round(n))),bids=[...new Set([0,...[.45,.75,1,1.3,1.7].map(n=>cap(budget*n)),...(remaining<=2?[max]:[])])],need=Math.max(0,maxScore-ownScore),options:AiCandidate<number>[]=bids.map(b=>{
      // Only own time and public winners enter pacing; enemy balances/bids never do.
      const winChance=b===0?0:Math.min(.94,b/(Math.max(1,budget)+b)*1.4),futureCost=b/Math.max(1,max)*Math.max(0,remaining-1)*13;
      return {action:b,baseScore:Math.max(2,48+winChance*(30+need*7)-futureCost-(b===0&&need>0?8:0)),tags:b===0?['abstain','defense']:b>budget*1.15?['offense','bluff']:['control','defense'],label:b===0?'留存时间':b>budget*1.15?'加速争点':'分配时间预算'};
    });return chooseUtilityAction({gameId:'lifetimeAuction',actor:o.actor,difficulty:o.difficulty,round:o.round,matchId:o.matchId},options,rng);
  }
  return Math.max(0,Math.min(o.ownSeconds,Math.round(budget)));
}
export function validLifetimeBid(s:LifetimeState,id:string,seconds:unknown):seconds is number{return s.status==='BIDDING'&&s.players.some(p=>p.id===id)&&s.bids[id]===undefined&&integer(seconds)&&seconds<=s.balances[id]!;}
export function lockLifetimeBid(s:LifetimeState,id:string,seconds:number):LifetimeState {
  actor(s,id);if(!validLifetimeBid(s,id,seconds))throw Error('暗标已经封存、时间不足或秒数无效。');
  const bids={...s.bids,[id]:seconds};return {...s,bids,balances:{...s.balances,[id]:s.balances[id]!-seconds},status:s.players.every(p=>bids[p.id]!==undefined)?'AWAITING_REVEAL':'BIDDING'};
}
export function prepareLifetimeBids(s:LifetimeState,rng:RandomSource):LifetimeState {
  if(s.status!=='BIDDING')throw Error('本轮不再接收暗标。');
  const decisions=s.players.filter(p=>!p.isHuman&&s.bids[p.id]===undefined).map(p=>({id:p.id,bid:chooseLifetimeBid(buildLifetimeObservation(s,p.id),rng)}));
  return decisions.reduce((next,d)=>lockLifetimeBid(next,d.id,d.bid),s);
}
/** Validate player input before preparing hidden actors, preserving the RNG cursor on errors. */
export function submitLifetimePlayerBid(s:LifetimeState,id:string,seconds:number,rng:RandomSource):LifetimeState {
  if(!s.players.some(p=>p.id===id&&p.isHuman)||!validLifetimeBid(s,id,seconds))throw Error('当前秒数不能封存。');
  return lockLifetimeBid(prepareLifetimeBids(s,rng),id,seconds);
}
export const safeLifetimeDraft=(value:unknown,available=600):number=>integer(value)&&value<=available?value:0;
export function pendingLifetimeBid(ui:unknown,round:number,available:number):number|null{return record(ui)&&ui.pendingTimeRound===round&&integer(ui.pendingTimeBid)&&ui.pendingTimeBid<=available?ui.pendingTimeBid:null;}
export function planLifetimeTrap(s:LifetimeState,humanId:string):LifetimeState {
  const p=actor(s,humanId);if(!p.isHuman||s.status!=='BIDDING'||Object.keys(s.bids).length||latestLoophole(s,'lifetimeAuction',s.round))throw Error('只能在本轮暗标封存前声明一次。');
  return {...s,zeroClaims:[...s.zeroClaims,humanId],loopholes:{version:1,uses:[...(s.loopholes?.uses??[]),{gameId:'lifetimeAuction',round:s.round,humanId,accepted:true}]}};
}
export function resolveLifetimeRound(s:LifetimeState):LifetimeState {
  if(s.status!=='AWAITING_REVEAL'||s.players.some(p=>!integer(s.bids[p.id])))throw Error('仍有暗标未封存。');
  const high=Math.max(...Object.values(s.bids)),top=s.players.filter(p=>s.bids[p.id]===high),winnerId=high>0&&top.length===1?top[0]!.id:null,points=winnerId?lifetimePoint(s):0;
  let next=s;const breaches=[...s.breaches],kept=[...s.keptPacts];
  for(const c of s.contracts.filter(c=>s.m2Enabled&&!c.isBroken&&c.dayCreated===s.day&&c.tactical&&s.round<=c.tactical.roundsCovered)){
    if(!['time_yield','time_pressure'].includes(String(c.tactical!.type)))continue;
    if(c.tactical!.type==='time_pressure'&&(!c.tactical!.targetId||s.scores[c.tactical!.targetId]!==Math.max(...Object.values(s.scores))||!c.members.some(id=>s.scores[c.tactical!.targetId!]!>s.scores[id]!)))continue;
    let broken=false;for(const id of c.members){if(!s.players.some(p=>p.id===id))continue;const targetId=c.tactical?.targetId,pressureActive=!!targetId&&s.scores[targetId]===Math.max(...Object.values(s.scores))&&s.scores[targetId]!>s.scores[id]!;const bad=String(c.tactical!.type)==='time_yield'?s.bids[id]!>0:pressureActive&&s.balances[id]!+s.bids[id]!>0&&s.bids[id]===0;
      if(bad){next=breakContract(next,c.id,id);breaches.push({contractId:c.id,betrayerId:id,round:s.round});broken=true;}}
    if(!broken)kept.push({contractId:c.id,round:s.round});
  }
  next=changeLoophole(next,'lifetimeAuction',s.round,{fulfilled:true,benefit:!!winnerId&&winnerId===latestLoophole(s,'lifetimeAuction',s.round)?.humanId&&s.bids[winnerId]!<=10,countered:s.difficulty==='god'&&!!s.zeroClaims.length&&winnerId!==s.players.find(p=>p.isHuman)?.id});
  return {...next,status:s.round===10?'FINISHED':'ROUND_RESULT',scores:{...s.scores,...(winnerId?{[winnerId]:s.scores[winnerId]!+points}:{})},
    history:[...s.history,{round:s.round,winnerId,points}],privateRounds:[...s.privateRounds,{round:s.round,bids:{...s.bids}}],breaches,keptPacts:kept,
    players:next.players.map(p=>({...p,tempChips:0,emotion:p.id===winnerId?'smirk':p.isTilted?'tilt':'calm'}))};
}
export function advanceLifetimeRound(s:LifetimeState):LifetimeState {if(s.status!=='ROUND_RESULT'||s.round>=10)throw Error('当前不能进入下一轮。');return {...s,round:s.round+1,status:'BIDDING',bids:{},zeroClaims:[]};}
export function canPeekLifetime(s:LifetimeState,id:string,targetId:string):boolean{return s.status==='BIDDING'&&!s.modifier?.disablePieceBurn&&s.bids[id]===undefined&&s.players.some(p=>p.id===id&&p.pieces.length>0)&&id!==targetId&&s.players.some(p=>p.id===targetId)&&!s.peekRounds[id]?.includes(s.round);}
export function burnLifetimePeek(s:LifetimeState,id:string,targetId:string):LifetimeState {
  if(!canPeekLifetime(s,id,targetId))throw Error('本轮已探测、匹斯不足或窗口无效。');
  return {...s,peekInfo:{...s.peekInfo,[id]:{targetId,round:s.round,seconds:s.balances[targetId]!}},peekRounds:{...s.peekRounds,[id]:[...(s.peekRounds[id]??[]),s.round]},players:s.players.map(p=>p.id===id?{...p,pieces:p.pieces.slice(1)}:p)};
}
/** Public winner history, viewer-owned resources and explicitly paid receipt only. */
export function buildLifetimePublicView(s:LifetimeState,viewerId='human'){
  actor(s,viewerId);const peek=s.peekInfo[viewerId];
  return {gameId:s.gameId,matchId:s.matchId,round:s.round,status:s.status,point:lifetimePoint(s),ownSeconds:s.balances[viewerId]!,ownBid:s.bids[viewerId]??null,zeroClaims:[...s.zeroClaims],
    actors:s.players.map(p=>({id:p.id,name:p.name,codename:p.codename,score:s.scores[p.id]!,seconds:p.id===viewerId?s.balances[viewerId]!:peek?.targetId===p.id?peek.seconds:null,peekRound:peek?.targetId===p.id?peek.round:null,stale:peek?.targetId===p.id&&(peek.round!==s.round||s.status!=='BIDDING')})),
    history:s.history.map(h=>({round:h.round,winnerId:h.winnerId,points:h.points})),peek:peek?{targetId:peek.targetId,round:peek.round,seconds:peek.seconds,stale:peek.round!==s.round||s.status!=='BIDDING'}:null};
}
export function buildLifetimeLedgerFrame(s:LifetimeState,viewerId='human'):LedgerFrame {
  const view=buildLifetimePublicView(s,viewerId);
  return {gameId:'lifetimeAuction',matchId:s.matchId,round:s.round,actors:view.actors.map(p=>({id:p.id,name:p.name})),events:view.history.flatMap(h=>h.winnerId?[{id:`${h.round}:winner`,actorId:h.winnerId,round:h.round,kind:'play' as const,value:h.points,label:'公开胜点'}]:[])};
}
export function getLifetimeResult(s:LifetimeState):MainMatchResult {
  if(s.status!=='FINISHED')throw Error('十轮尚未结束。');const rankingIds=[...s.players].sort((a,b)=>s.scores[b.id]!-s.scores[a.id]!||s.balances[b.id]!-s.balances[a.id]!||a.codename.localeCompare(b.codename,undefined,{numeric:true})||a.id.localeCompare(b.id)).map(p=>p.id),human=s.players.find(p=>p.isHuman),uses=s.loopholes?.uses.filter(u=>u.gameId==='lifetimeAuction'&&u.humanId===human?.id)??[];
  return {gameId:'lifetimeAuction',matchId:s.matchId,rankingIds,winnerIds:[rankingIds[0]!],loserId:rankingIds.at(-1)!,pieceRewards:{},breaches:s.breaches,keptPacts:s.keptPacts,
    playerStatsDelta:{bluffsAttempted:uses.length,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:human?s.peekRounds[human.id]?.length??0:0},
    profileDelta:human?{timeRounds:10,timeWins:s.history.filter(h=>h.winnerId===human.id).length,timeSecondsSpent:chefInitialResource(human,600,10)-s.balances[human.id]!,timeZeroBids:s.privateRounds.filter(h=>h.bids[human.id]===0).length,timePeeks:s.peekRounds[human.id]?.length??0,timeTraps:uses.length}:{},
    summaryLog:s.history.map(h=>`寿命拍卖第${h.round}轮：${h.winnerId?`${s.players.find(p=>p.id===h.winnerId)!.name}获${h.points}胜点`:'无人获得胜点'}。`)};
}
export function validateLifetimeRuntime(value:unknown,players?:readonly Player[],matchId?:string):value is LifetimeState {
  if(!record(value))return false;const s=value as unknown as LifetimeState;
  if(s.gameId!=='lifetimeAuction'||s.rulesVersion!==1||!validM3Players(s.players,[4,8],players)||typeof s.matchId!=='string'||matchId&&s.matchId!==matchId||!integer(s.day,1,6)||!integer(s.round,1,10)||!integer(s.rngSeed,0,0xffffffff)||!['rookie','pro','god'].includes(s.difficulty)||typeof s.m2Enabled!=='boolean'||!['BIDDING','AWAITING_REVEAL','ROUND_RESULT','FINISHED'].includes(s.status)||!record(s.relationships)||!Array.isArray(s.socialSignals))return false;
  const ids=s.players.map(p=>p.id),map=(v:unknown,max=600)=>record(v)&&Object.keys(v).every(id=>ids.includes(id))&&Object.values(v).every(n=>integer(n,0,max));
  if(!map(s.balances)||!map(s.scores,11)||!map(s.bids)||!ids.every(id=>s.balances[id]!==undefined&&s.scores[id]!==undefined)||s.players.some(p=>p.tempChips!==0)||!record(s.peekInfo)||!record(s.peekRounds)||!Array.isArray(s.history)||!Array.isArray(s.privateRounds)||!Array.isArray(s.zeroClaims)||new Set(s.zeroClaims).size!==s.zeroClaims.length||!s.zeroClaims.every(id=>ids.includes(id)))return false;
  const settled=s.status==='ROUND_RESULT'||s.status==='FINISHED';if(s.history.length!==(settled?s.round:s.round-1)||s.privateRounds.length!==s.history.length||s.status==='FINISHED'&&s.round!==10||s.status==='ROUND_RESULT'&&s.round===10||s.status==='AWAITING_REVEAL'&&!ids.every(id=>s.bids[id]!==undefined)||s.status==='BIDDING'&&ids.every(id=>s.bids[id]!==undefined))return false;
  const spent=Object.fromEntries(ids.map(id=>[id,0])),scores=Object.fromEntries(ids.map(id=>[id,0]));
  for(let i=0;i<s.history.length;i++){const h=s.history[i],p=s.privateRounds[i];if(!record(h)||!record(p)||h.round!==i+1||p.round!==h.round||!map(p.bids)||!ids.every(id=>p.bids[id]!==undefined))return false;const max=Math.max(...Object.values(p.bids)),leaders=ids.filter(id=>p.bids[id]===max),win=max>0&&leaders.length===1?leaders[0]!:null,points=win?(h.round===10&&s.modifier?.doubleFinalRound?2:1):0;if(h.winnerId!==win||h.points!==points)return false;for(const id of ids)spent[id]!+=p.bids[id]!;if(win)scores[win]!+=points;}
  if(ids.some(id=>s.balances[id]!==chefInitialResource(s.players.find(p=>p.id===id),600,10)-spent[id]!-(settled?0:s.bids[id]??0)||s.scores[id]!==scores[id]))return false;
  if(settled&&ids.some(id=>s.bids[id]!==s.privateRounds.at(-1)!.bids[id]))return false;
  if(!Object.entries(s.peekRounds).every(([id,rounds])=>ids.includes(id)&&Array.isArray(rounds)&&new Set(rounds).size===rounds.length&&rounds.every(r=>integer(r,1,s.round)))||!Object.entries(s.peekInfo).every(([id,p])=>ids.includes(id)&&record(p)&&ids.includes(p.targetId)&&p.targetId!==id&&integer(p.round,1,s.round)&&integer(p.seconds)&&s.peekRounds[id]?.includes(p.round)))return false;
  return Array.isArray(s.contracts)&&s.contracts.every(c=>record(c)&&typeof c.id==='string'&&Array.isArray(c.members)&&c.members.length===2&&new Set(c.members).size===2&&c.members.every(id=>ids.includes(id)||c.dayCreated<s.day&&record(s.relationships[id]))&&integer(c.dayCreated,1,s.day)&&['NO_ATTACK','COOP_VOTE','SHARE_INFO'].includes(c.scope)&&Array.isArray(c.plannedBetrayerIds)&&c.plannedBetrayerIds.every(id=>c.members.includes(id))&&typeof c.isBroken==='boolean'&&validateTacticalTerms(c.tactical))&&Array.isArray(s.breaches)&&Array.isArray(s.keptPacts);
}

registerEngineRuntime('lifetimeAuction', {validate: (state, matchId) => validateLifetimeRuntime(state, undefined, matchId)});
