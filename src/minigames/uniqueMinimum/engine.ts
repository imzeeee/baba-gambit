import {registerEngineRuntime} from '../../v2/engineRuntimeRegistry';
import type {MainMatchInitContext} from '../../v2/pluginTypes';
import type {MainMatchResult,ContractBreach} from '../../types/mainMatch';
import type {Player} from '../../types/game';
import type {RandomSource} from '../../utils/rng';
import {createSeededRng} from '../../utils/rng';
import {validM3Players,record} from '../../m3/validation';
import {mentalPolicy} from '../../v3/psychology/decision';
import {resolveIntelDirective} from '../../v3/intrigue/intel';
import {changeLoophole,latestLoophole,type WithLoopholes} from '../../v3/intrigue/loopholeTypes';
import {breakContract,adjustRelationship} from '../../ai/relationships';
import {validateTacticalTerms} from '../../m2/persistence';
import type {LedgerFrame} from '../../v3/ledger';
import {chooseUtilityAction,type AiCandidate} from '../../ai/kernel';

export const UNIQUE_CARDS=[1,2,3,4,5,6,7,8] as const;
export interface UniqueRound {round:number;offers:Record<string,[number,number]>;choices:Record<string,number>;collided:number[];winnerId:string|null;gains:Record<string,number>;resetAfter:boolean}
export interface UniqueState extends MainMatchInitContext,WithLoopholes {
  gameId:'uniqueMinimum';rulesVersion:1;actionPoints:number;status:'OFFER'|'LOCK'|'AWAITING_REVEAL'|'ROUND_RESULT'|'FINISHED';round:number;
  hands:Record<string,number[]>;frozen:Record<string,{value:number;untilRound:number}|null>;
  /** Offers are private until every participant has committed a pair. */
  offers:Record<string,[number,number]>;choices:Record<string,number>;
  scores:Record<string,number>;wins:Record<string,number>;history:UniqueRound[];
  burnRounds:Record<string,number[]>;peeks:Record<string,{round:number;targetId:string;value:number}>;
  breaches:ContractBreach[];keptPacts:{contractId:string;round:number}[];
}
const copy=<T,>(v:T):T=>structuredClone(v);
const card=(n:unknown):n is number=>Number.isInteger(n)&&Number(n)>=1&&Number(n)<=8;
/** Past rounds are public facts; discard unknown extension fields at the view boundary. */
const publicUniqueHistory=(s:UniqueState):UniqueRound[]=>s.history.map(h=>({round:h.round,
  offers:Object.fromEntries(s.players.map(p=>[p.id,[...h.offers[p.id]!] as [number,number]])),
  choices:Object.fromEntries(s.players.map(p=>[p.id,h.choices[p.id]!])),
  collided:[...h.collided],winnerId:h.winnerId,gains:Object.fromEntries(s.players.map(p=>[p.id,h.gains[p.id]!])),resetAfter:h.resetAfter}));
export function createUniqueMinimum(ctx:MainMatchInitContext):UniqueState {
  if(!validM3Players(ctx.players,[4,8])||ctx.players.filter(p=>p.isHuman).length>1)throw Error('唯一最小数需要4至8名不同参赛者。');
  const players=copy(ctx.players).map(p=>({...p,tempChips:0})),ids=players.map(p=>p.id);
  // The live view may pass event handlers alongside its rule input. Persist only
  // the serializable match context; cloning the whole props object breaks fresh games.
  const data:MainMatchInitContext=copy({players,day:ctx.day,matchId:ctx.matchId,relationships:ctx.relationships,contracts:ctx.contracts,socialSignals:ctx.socialSignals,
    ...(ctx.difficulty!==undefined?{difficulty:ctx.difficulty}:{}),...(ctx.rngSeed!==undefined?{rngSeed:ctx.rngSeed}:{}),
    ...(ctx.m2Enabled!==undefined?{m2Enabled:ctx.m2Enabled}:{}),...(ctx.modifier!==undefined?{modifier:ctx.modifier}:{}),
    ...(ctx.profileSnapshot!==undefined?{profileSnapshot:ctx.profileSnapshot}:{}),...(ctx.initialChips!==undefined?{initialChips:ctx.initialChips}:{})});
  return {...data,gameId:'uniqueMinimum',rulesVersion:1,actionPoints:0,status:'OFFER',round:1,
    hands:Object.fromEntries(ids.map(id=>[id,[...UNIQUE_CARDS]])),frozen:Object.fromEntries(ids.map(id=>[id,null])),offers:{},choices:{},
    scores:Object.fromEntries(ids.map(id=>[id,0])),wins:Object.fromEntries(ids.map(id=>[id,0])),history:[],burnRounds:{},peeks:{},breaches:[],keptPacts:[]};
}
export function uniqueAvailable(s:UniqueState,id:string):number[]{return (s.hands[id]??[]).filter(n=>s.frozen[id]?.value!==n||s.frozen[id]!.untilRound!==s.round);}
export function uniquePairLegal(s:UniqueState,id:string,pair:unknown):pair is [number,number]{return Array.isArray(pair)&&pair.length===2&&pair[0]!==pair[1]&&pair.every(n=>card(n)&&uniqueAvailable(s,id).includes(n));}
export function buildUniqueObservation(s:UniqueState,id:string){
  const actor=s.players.find(p=>p.id===id);if(!actor)throw Error('参赛者不在桌边。');
  const exposed=s.status!=='OFFER';
  return {actor:copy(actor),actorId:id,matchId:s.matchId,round:s.round,difficulty:s.difficulty??'pro',available:uniqueAvailable(s,id),
    offers:exposed?copy(s.offers):{},history:publicUniqueHistory(s),scores:{...s.scores},
    participants:s.players.map(p=>({id:p.id,codename:p.codename,score:s.scores[p.id]!,last:s.history.at(-1)?.choices[p.id]??null})),
    contracts:s.contracts.filter(c=>s.m2Enabled&&!c.isBroken&&c.dayCreated===s.day&&c.members.includes(id)&&s.round<=(c.tactical?.roundsCovered??0)).map(c=>({id:c.id,partnerId:c.members.find(n=>n!==id)!,proposer:c.members[0]===id,type:String(c.tactical?.type??''),betrays:c.plannedBetrayerIds.includes(id),signal:c.tactical?.signal})),
    peek:s.peeks[id]?.round===s.round?{...s.peeks[id]!}:null};
}
export type UniqueObservation=ReturnType<typeof buildUniqueObservation>;
export function chooseUniqueOffer(o:UniqueObservation,rng:RandomSource):[number,number]{
  const values=[...o.available].sort((a,b)=>a-b),obliged=o.contracts.some(c=>c.type==='unique_collision'||c.type==='unique_escort'&&!c.proposer);
  if(obliged&&values.includes(1)){const second=values.filter(n=>n!==1);return [1,second[Math.floor(rng()*second.length)]!];}
  if(o.actor.aiBrain?.enabled){const counts=Object.fromEntries(values.map(n=>[n,o.history.flatMap(h=>Object.values(h.choices)).filter(x=>x===n).length])),observed=o.history.reduce((n,h)=>n+Object.keys(h.choices).length,0),options:AiCandidate<[number,number]>[]=[];
    const u=(n:number)=>{const collision=(1+(counts[n]??0))/(8+observed),survive=Math.pow(1-collision,Math.max(1,o.participants.length-1));return n*survive/(1+(n-1)*.18);};
    for(let a=0;a<values.length;a++)for(let b=a+1;b<values.length;b++){const pair:[number,number]=[values[a]!,values[b]!],spread=pair[1]-pair[0];options.push({action:pair,baseScore:40+Math.max(u(pair[0]),u(pair[1]))*8+spread*.8,tags:pair[0]===1?['control','bluff']:pair[1]>=6?['offense']:['defense'],label:spread>=4?'宽区双选':'相邻双选'});}
    return chooseUtilityAction({gameId:'uniqueMinimum',actor:o.actor,difficulty:o.difficulty,round:o.round,matchId:o.matchId},options,rng);
  }
  if(o.difficulty==='rookie'){const first=values[Math.floor(rng()*Math.min(3,values.length))]!,rest=values.filter(n=>n!==first);return [first,rest[Math.floor(rng()*rest.length)]!];}
  const frequencies=Object.fromEntries(values.map(n=>[n,o.history.flatMap(h=>Object.values(h.choices)).filter(x=>x===n).length]));
  const ranked=values.map(n=>({n,u:n/(1+(frequencies[n]??0))+(o.difficulty==='god'?rng()*2:rng())})).sort((a,b)=>b.u-a.u);
  return [ranked[0]!.n,ranked[1]!.n];
}
export function chooseUniqueChoice(o:UniqueObservation,rng:RandomSource):number {
  const pair=o.offers[o.actorId];if(!pair)throw Error('尚未公开候选牌。');
  // Coercion outranks voluntary pacts, habits and ordinary betrayal planning.
  const command=resolveIntelDirective(o.actor,'uniqueMinimum',o.matchId)?.command;
  if(command?.kind==='LOW_NUMBER')return Math.min(...pair);
  const policy=mentalPolicy(o.actor,{gameId:'uniqueMinimum',round:o.round,leading:o.scores[o.actorId]===Math.max(...Object.values(o.scores))});
  for(const c of o.contracts){const betrayal=!policy?.noFirstBetrayal&&c.betrays;if(!betrayal&&(c.type==='unique_collision'||c.type==='unique_escort'&&!c.proposer)&&pair.includes(1))return 1;if(!betrayal&&c.type==='unique_escort'&&c.proposer)return pair.find(n=>n!==1)??pair[0];}
  if(policy?.collapse==='ALL_IN')return Math.max(...pair);
  if((o.difficulty==='rookie'&&!o.actor.aiBrain?.enabled)||policy?.collapse==='FOLLOW')return rng()<.8?Math.min(...pair):Math.max(...pair);
  const leader=[...o.participants].filter(p=>p.id!==o.actorId).sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id))[0];
  const utility=(n:number)=>{
    let survive=1,smallerThreat=0;
    for(const [id,candidates]of Object.entries(o.offers)){if(id===o.actorId)continue;
      const ownPeek=o.peek?.targetId===id?o.peek.value:null;
      const chance=ownPeek!==null?Number(ownPeek===n):candidates.includes(n)?(o.difficulty==='god'?(Math.min(...candidates)===n?.63:.37):.5):0;
      survive*=1-chance;smallerThreat+=ownPeek!==null?Number(ownPeek<n):candidates.filter(v=>v<n).length*.35;
    }
    const denial=o.difficulty==='god'&&leader&&o.offers[leader.id]?.includes(n)&&leader.score>o.scores[o.actorId]!?2.5:0;
    return n*survive/(1+smallerThreat)+denial+(o.actor.aiBrain?.enabled?0:rng()*(o.difficulty==='god'?.15:.7));
  };
  if(o.actor.aiBrain?.enabled){const options:AiCandidate<number>[]=pair.map(n=>({action:n,baseScore:30+utility(n)*14,tags:[n===Math.max(...pair)?'offense':'defense',...(leader&&o.offers[leader.id]?.includes(n)&&leader.score>o.scores[o.actorId]!?['retaliate'as const]:[])],label:n===Math.min(...pair)?'低位唯一争分':'高位避撞争分'}));return chooseUtilityAction({gameId:'uniqueMinimum',actor:o.actor,difficulty:o.difficulty,round:o.round,matchId:o.matchId},options,rng);}
  return pair.map(n=>({n,u:utility(n)})).sort((a,b)=>b.u-a.u||a.n-b.n)[0]!.n;
}
export function prepareUniqueOffers(s:UniqueState,rng:RandomSource):UniqueState {
  if(s.status!=='OFFER')throw Error('本轮亮牌已经结束。');
  const offers={...s.offers};for(const p of s.players.filter(p=>!p.isHuman))if(!offers[p.id])offers[p.id]=chooseUniqueOffer(buildUniqueObservation(s,p.id),rng);
  return {...s,offers};
}
export function lockUniqueOffer(s:UniqueState,id:string,pair:[number,number],rng:RandomSource):UniqueState {
  if(s.status!=='OFFER'||s.offers[id]||!uniquePairLegal(s,id,pair))throw Error('需选择两张不同的可用牌，确认后不能改写。');
  let next={...s,offers:{...s.offers,[id]:[...pair] as [number,number]}};
  next=prepareUniqueOffers(next,rng);
  if(!s.players.every(p=>next.offers[p.id]))return next;
  next={...next,status:'LOCK'};
  // Every decision sees the same public pair snapshot, never another sealed choice.
  const choices:Record<string,number>={};for(const p of next.players.filter(p=>!p.isHuman))choices[p.id]=chooseUniqueChoice(buildUniqueObservation(next,p.id),rng);
  return {...next,choices,status:next.players.some(p=>p.isHuman)?'LOCK':'AWAITING_REVEAL'};
}
export function planUniqueEscort(s:UniqueState,humanId:string,allyId:string,value=1):UniqueState {
  if(s.status!=='LOCK'||s.choices[humanId]!==undefined||humanId===allyId||!s.players.find(p=>p.id===humanId)?.isHuman||(s.relationships[allyId]?.[humanId]?.trust??-100)<35||!s.offers[allyId]?.includes(value)||value!==1||s.peeks[humanId]?.round===s.round&&s.peeks[humanId]?.targetId===allyId||latestLoophole(s,'uniqueMinimum',s.round))throw Error('需在锁牌前请可信且亮出1号的盟友护航；已窥视的最终项不可改写，每轮一次。');
  return {...s,choices:{...s.choices,[allyId]:value},loopholes:{version:1,uses:[...(s.loopholes?.uses??[]),{gameId:'uniqueMinimum',round:s.round,humanId,targetId:allyId,offeredBid:value,accepted:true}]}};
}
export function lockUniqueChoice(s:UniqueState,id:string,value:number):UniqueState {
  if(s.status!=='LOCK'||!s.players.some(p=>p.id===id)||s.choices[id]!==undefined||!s.offers[id]?.includes(value))throw Error('只能锁定自己刚亮出的牌，且不能重复提交。');
  const choices={...s.choices,[id]:value};
  return {...s,choices,status:s.players.every(p=>choices[p.id]!==undefined)?'AWAITING_REVEAL':'LOCK'};
}
export function uniquePayoff(choices:Record<string,number>):{winnerId:string|null;collided:number[]} {
  const counts=new Map<number,number>();for(const n of Object.values(choices)){if(!card(n))throw Error('牌面超出1–8。');counts.set(n,(counts.get(n)??0)+1);}
  const winning=[...counts].filter(([,n])=>n===1).map(([n])=>n).sort((a,b)=>a-b)[0];
  return {winnerId:winning===undefined?null:Object.keys(choices).find(id=>choices[id]===winning)!,collided:[...counts].filter(([,n])=>n>1).map(([n])=>n).sort((a,b)=>a-b)};
}
function settlePacts(s:UniqueState):UniqueState {
  let next=s;for(const c of s.contracts.filter(c=>s.m2Enabled&&!c.isBroken&&c.dayCreated===s.day&&c.tactical&&s.round<=c.tactical.roundsCovered&&['unique_escort','unique_collision'].includes(String(c.tactical.type)))){
    const obliged=c.members.filter((id,i)=>s.offers[id]?.includes(1)&&(String(c.tactical!.type)==='unique_collision'||i===1));
    if(!obliged.length)continue;const betrayer=obliged.find(id=>s.choices[id]!==1)??(String(c.tactical!.type)==='unique_escort'&&s.choices[c.members[0]!]===1?c.members[0]:undefined);
    if(betrayer){next=breakContract(next,c.id,betrayer);next={...next,breaches:[...next.breaches,{contractId:c.id,betrayerId:betrayer,round:s.round}]};}
    else {let relationships=next.relationships;for(const [from,to]of [c.members,[...c.members].reverse()])relationships=adjustRelationship(relationships,from!,to!,{trust:3});next={...next,relationships,keptPacts:[...next.keptPacts,{contractId:c.id,round:s.round}]};}
  }return next;
}
export function resolveUniqueRound(s:UniqueState):UniqueState {
  if(s.status!=='AWAITING_REVEAL'||!s.players.every(p=>s.offers[p.id]?.includes(s.choices[p.id]!)))throw Error('所有人须先封存亮牌与锁定项。');
  let next=settlePacts(s);const {winnerId,collided}=uniquePayoff(s.choices),factor=s.round===10&&s.modifier?.doubleFinalRound?2:1;
  const gains=Object.fromEntries(s.players.map(p=>[p.id,p.id===winnerId?s.choices[p.id]!*factor:0]));
  const resetAfter=s.round===5,hands=Object.fromEntries(s.players.map(p=>[p.id,resetAfter?[...UNIQUE_CARDS]:s.hands[p.id]!.filter(n=>n!==s.choices[p.id])])),frozen=Object.fromEntries(s.players.map(p=>[p.id,resetAfter?null:{value:s.offers[p.id]!.find(n=>n!==s.choices[p.id])!,untilRound:s.round+1}]));
  const use=latestLoophole(next,'uniqueMinimum',s.round),benefit=!!use?.accepted&&winnerId===use.humanId&&!!use.targetId&&collided.includes(s.choices[use.targetId]!);
  if(use)next=changeLoophole(next,'uniqueMinimum',s.round,{fulfilled:true,benefit});
  return {...next,hands,frozen,scores:Object.fromEntries(s.players.map(p=>[p.id,s.scores[p.id]!+gains[p.id]!])),wins:{...s.wins,...(winnerId?{[winnerId]:s.wins[winnerId]!+1}:{})},
    status:s.round===10?'FINISHED':'ROUND_RESULT',history:[...s.history,{round:s.round,offers:copy(s.offers),choices:{...s.choices},winnerId,collided,gains,resetAfter}],
    players:next.players.map(p=>({...p,emotion:p.isTilted?'tilt':p.id===winnerId?'smirk':collided.includes(s.choices[p.id]!)?'sweat':'calm'}))};
}
export function advanceUniqueRound(s:UniqueState):UniqueState {if(s.status!=='ROUND_RESULT'||s.round>=10)throw Error('本轮尚未结算。');return {...s,round:s.round+1,status:'OFFER',offers:{},choices:{},peeks:{}};}
export function canPeekUnique(s:UniqueState,id:string,targetId:string):boolean{return s.status==='LOCK'&&s.choices[id]===undefined&&s.players.some(p=>p.id===targetId)&&id!==targetId&&!s.modifier?.disablePieceBurn&&!s.burnRounds[id]?.includes(s.round)&&!!s.players.find(p=>p.id===id)?.pieces.length&&s.choices[targetId]!==undefined;}
export function burnUniquePeek(s:UniqueState,id:string,targetId:string):UniqueState {
  if(!canPeekUnique(s,id,targetId))throw Error('当前不能透视：需未锁牌、目标已封存、匹斯充足且本轮未使用。');
  return {...s,players:s.players.map(p=>p.id===id?{...p,pieces:p.pieces.slice(1)}:p),burnRounds:{...s.burnRounds,[id]:[...(s.burnRounds[id]??[]),s.round]},peeks:{...s.peeks,[id]:{round:s.round,targetId,value:s.choices[targetId]!}}};
}
export function buildUniquePublicView(s:UniqueState,id='human') {
  const exposed=s.status!=='OFFER',settled=['ROUND_RESULT','FINISHED'].includes(s.status),latest=s.history.at(-1);
  return {gameId:s.gameId,matchId:s.matchId,round:s.round,status:s.status,actors:s.players.map(p=>({id:p.id,name:p.name,codename:p.codename,score:s.scores[p.id]!,wins:s.wins[p.id]!,pieces:p.pieces.length})),
    candidates:exposed?copy(s.offers):{},revealed:settled&&latest?{...latest.choices}:{},collided:settled&&latest?[...latest.collided]:[],winnerId:settled?latest?.winnerId??null:null,
    ownHand:(s.hands[id]??[]).map(value=>({value,frozen:s.frozen[id]?.value===value&&s.frozen[id]!.untilRound===s.round,freezesNext:s.frozen[id]?.value===value&&s.frozen[id]!.untilRound===s.round+1})),
    ownOffer:s.offers[id]?[...s.offers[id]!]:[],peek:s.peeks[id]?.round===s.round?{...s.peeks[id]!}:null,history:publicUniqueHistory(s)};
}
export function getUniqueLedger(s:UniqueState,viewerId='human'):LedgerFrame {
  const v=buildUniquePublicView(s,viewerId);return {gameId:s.gameId,matchId:s.matchId,round:s.round,actors:v.actors.map(p=>({id:p.id,name:p.name})),events:[...v.history.flatMap(h=>Object.entries(h.choices).map(([actorId,value])=>({id:`${h.round}:${actorId}:play`,actorId,round:h.round,kind:'play' as const,value,max:8,label:h.collided.includes(value)?'撞号作废':'公开牌面'}))),...v.actors.map(p=>({id:`${s.round}:${p.id}:pieces`,actorId:p.id,round:s.round,kind:'pieces' as const,value:p.pieces}))]};
}
export function getUniqueResult(s:UniqueState):MainMatchResult {
  if(s.status!=='FINISHED'||s.history.length!==10)throw Error('十轮尚未结束。');
  const rankingIds=[...s.players].sort((a,b)=>s.scores[b.id]!-s.scores[a.id]!||s.wins[b.id]!-s.wins[a.id]!||s.hands[b.id]!.reduce((n,x)=>n+x,0)-s.hands[a.id]!.reduce((n,x)=>n+x,0)||a.codename.localeCompare(b.codename,undefined,{numeric:true})||a.id.localeCompare(b.id)).map(p=>p.id),human=s.players.find(p=>p.isHuman);
  return {gameId:s.gameId,matchId:s.matchId,rankingIds,winnerIds:[rankingIds[0]!],loserId:rankingIds.at(-1)!,detainedPlayerId:rankingIds.at(-2),pieceRewards:{},breaches:s.breaches,keptPacts:s.keptPacts,
    playerStatsDelta:{bluffsAttempted:0,bluffsCaught:0,betrayalsCommitted:s.breaches.filter(b=>b.betrayerId===human?.id).length,piecesBurned:human?s.burnRounds[human.id]?.length??0:0},
    profileDelta:human?{uniqueRounds:10,uniqueWins:s.wins[human.id],uniqueCollisions:s.history.filter(h=>h.collided.includes(h.choices[human.id]!)).length,uniqueEscorts:s.loopholes?.uses.filter(u=>u.gameId===s.gameId&&u.benefit).length??0,uniquePeeks:s.burnRounds[human.id]?.length??0}:{},
    summaryLog:[...s.history.map(h=>`第${h.round}轮：${h.winnerId?`${s.players.find(p=>p.id===h.winnerId)!.name}以${h.choices[h.winnerId]}号牌得${h.gains[h.winnerId]}分`:'全场撞号流局'}。`),`唯一最小数冠军：${s.players.find(p=>p.id===rankingIds[0])!.name}。`]};
}
export function validateUniqueRuntime(value:unknown,players?:readonly Player[],matchId?:string):value is UniqueState {
  if(!record(value))return false;const s=value as unknown as UniqueState,integer=(n:unknown,max=100)=>Number.isInteger(n)&&Number(n)>=0&&Number(n)<=max;
  if(s.gameId!=='uniqueMinimum'||s.rulesVersion!==1||!validM3Players(s.players,[4,8],players)||s.players.filter(p=>p.isHuman).length>1||typeof s.matchId!=='string'||matchId&&s.matchId!==matchId||!integer(s.round,10)||s.round<1||!integer(s.day)||s.day<1||!['OFFER','LOCK','AWAITING_REVEAL','ROUND_RESULT','FINISHED'].includes(s.status)||!['rookie','pro','god'].includes(s.difficulty??'pro'))return false;
  if(![s.hands,s.frozen,s.offers,s.choices,s.scores,s.wins,s.burnRounds,s.peeks,s.relationships].every(record)||![s.history,s.contracts,s.breaches,s.keptPacts,s.socialSignals].every(Array.isArray))return false;
  const ids=s.players.map(p=>p.id),idMap=(m:Record<string,unknown>,valid:(v:any,id:string)=>boolean,complete=false)=>Object.keys(m).every(id=>ids.includes(id)&&valid(m[id],id))&&(!complete||ids.every(id=>Object.hasOwn(m,id)));
  if(!idMap(s.hands,h=>Array.isArray(h)&&new Set(h).size===h.length&&h.every(card),true)||!idMap(s.frozen,(f,id)=>f===null||record(f)&&card(f.value)&&s.hands[id]!.includes(f.value)&&integer(f.untilRound,11)&&Number(f.untilRound)>=s.round-1,true)||!idMap(s.scores,n=>integer(n,88),true)||!idMap(s.wins,n=>integer(n,10),true))return false;
  if(!idMap(s.offers,p=>Array.isArray(p)&&p.length===2&&p[0]!==p[1]&&p.every(card))||!idMap(s.choices,(n,id)=>card(n)&&s.offers[id]?.includes(n))||!idMap(s.burnRounds,rs=>Array.isArray(rs)&&new Set(rs).size===rs.length&&rs.every(r=>integer(r,10)&&r>=1&&r<=s.round))||!idMap(s.peeks,(p,id)=>record(p)&&p.round===s.round&&ids.includes(String(p.targetId))&&p.targetId!==id&&card(p.value)&&s.choices[String(p.targetId)]===p.value&&s.burnRounds[id]?.includes(s.round)))return false;
  const settled=['ROUND_RESULT','FINISHED'].includes(s.status);if(s.history.length!==(settled?s.round:s.round-1)||s.status==='FINISHED'&&s.round!==10||s.status==='ROUND_RESULT'&&s.round===10)return false;
  if(s.status==='OFFER'&&Object.keys(s.choices).length||s.status!=='OFFER'&&!ids.every(id=>s.offers[id])||['AWAITING_REVEAL','ROUND_RESULT','FINISHED'].includes(s.status)&&!ids.every(id=>s.choices[id]!==undefined))return false;
  if(s.status==='LOCK'&&ids.every(id=>s.choices[id]!==undefined))return false;
  const scores=Object.fromEntries(ids.map(id=>[id,0])),wins=Object.fromEntries(ids.map(id=>[id,0]));
  const remaining=Object.fromEntries(ids.map(id=>[id,[...UNIQUE_CARDS] as number[]])),cooling:Record<string,{value:number;untilRound:number}|null>=Object.fromEntries(ids.map(id=>[id,null]));
  for(let i=0;i<s.history.length;i++){const h=s.history[i];if(!record(h)||h.round!==i+1||!record(h.choices)||!record(h.offers)||!record(h.gains)||!idMap(h.offers,pair=>Array.isArray(pair)&&pair.length===2&&pair[0]!==pair[1]&&pair.every(card),true)||!idMap(h.choices,card,true)||!idMap(h.gains,n=>integer(n,16),true)||!Array.isArray(h.collided)||h.resetAfter!==(h.round===5)||!ids.every(id=>Array.isArray(h.offers[id])&&h.offers[id]!.length===2&&h.offers[id]![0]!==h.offers[id]![1]&&h.offers[id]!.every(card)&&h.offers[id]!.includes(h.choices[id]!)))return false;
    for(const id of ids)if(!h.offers[id]!.every(n=>remaining[id]!.includes(n)&&!(cooling[id]?.value===n&&cooling[id]?.untilRound===h.round)))return false;
    const actual=uniquePayoff(h.choices);if(actual.winnerId!==h.winnerId||JSON.stringify(actual.collided)!==JSON.stringify(h.collided))return false;
    for(const id of ids){const gain=id===h.winnerId?h.choices[id]!*(h.round===10&&s.modifier?.doubleFinalRound?2:1):0;if(h.gains[id]!==gain)return false;scores[id]!+=gain;if(id===h.winnerId)wins[id]!++;remaining[id]=h.resetAfter?[...UNIQUE_CARDS]:remaining[id]!.filter(n=>n!==h.choices[id]);cooling[id]=h.resetAfter?null:{value:h.offers[id]!.find(n=>n!==h.choices[id])!,untilRound:h.round+1};}
  }
  if(!ids.every(id=>JSON.stringify(remaining[id])===JSON.stringify(s.hands[id])&&JSON.stringify(cooling[id])===JSON.stringify(s.frozen[id])))return false;
  if(!settled&&!ids.every(id=>!s.offers[id]||uniquePairLegal(s,id,s.offers[id])))return false;
  return ids.every(id=>scores[id]===s.scores[id]&&wins[id]===s.wins[id])&&s.contracts.every(c=>record(c)&&typeof c.id==='string'&&Array.isArray(c.members)&&c.members.length===2&&new Set(c.members).size===2&&c.members.every(id=>typeof id==='string'&&id.length>0)&&['NO_ATTACK','COOP_VOTE','SHARE_INFO'].includes(c.scope)&&typeof c.isBroken==='boolean'&&Number.isSafeInteger(c.dayCreated)&&c.dayCreated>=1&&Array.isArray(c.plannedBetrayerIds)&&c.plannedBetrayerIds.every(id=>c.members.includes(id))&&validateTacticalTerms(c.tactical))&&s.breaches.every(b=>record(b)&&s.contracts.some(c=>c.id===b.contractId&&c.members.includes(b.betrayerId))&&integer(b.round,10)&&b.round>=1);
}
/** Version one is already serializable; the host validates before and after this hook. */
export const upgradeUniqueRuntime=(value:unknown):unknown=>value;
export const createUniqueRng=(seed:number=1)=>createSeededRng(seed);

registerEngineRuntime('uniqueMinimum', {validate: (state, matchId) => validateUniqueRuntime(state, undefined, matchId)});
