import {selectLegacyUtility} from '../../ai/kernel/legacy';
import type {MainMatchInitContext,PluginRuntimeSnapshot} from '../../v2/pluginTypes';
import type {MainMatchResult} from '../../types/mainMatch';
import type {Player} from '../../types/game';
import type {LedgerFrame} from '../../v3/ledger';
import type {WithLoopholes} from '../../v3/intrigue/loopholeTypes';
import {createSeededRng,shuffle,type RandomSource} from '../../utils/rng';
import {record,validM3Players} from '../../m3/validation';
import {mentalPolicy} from '../../v3/psychology/decision';
import {highlight,prioritizeHighlights,recapId,type RoundRecap} from '../../v341/recapTypes';

export const HORROR_MONSTERS=[0,1,2,3,4] as const;
export const HORROR_NAMES=['吸血鬼','僵尸','九尾狐','木乃伊','丧尸'] as const;
export type HorrorMonster=typeof HORROR_MONSTERS[number];
export type HorrorZone=1|2|3;
export type HorrorCoins=[HorrorMonster,HorrorMonster,HorrorMonster];
export type HorrorAllocation=[HorrorZone,HorrorZone,HorrorZone];
export interface HorrorGroup {position:number;monsters:HorrorMonster[]}
export interface HorrorMove {monster:HorrorMonster;zone:HorrorZone;from:number;to:number;moved:HorrorMonster[];puddle:boolean;stackedOnto:HorrorMonster[]}
export interface HorrorZoneResult {zone:HorrorZone;counts:number[];rejected:HorrorMonster[];winner:HorrorMonster|null;move:HorrorMove|null;skipped:boolean}
export interface HorrorRound {round:number;coins:Record<string,HorrorCoins>;allocations:Record<string,HorrorAllocation>;zones:HorrorZoneResult[];groupsBefore:HorrorGroup[];groupsAfter:HorrorGroup[];finishBefore:HorrorMonster[];finishAfter:HorrorMonster[];rankingBefore:HorrorMonster[];rankingAfter:HorrorMonster[]}
export type HorrorCommand={kind:'SUPPORT';actorId:string;monsters:[HorrorMonster,HorrorMonster]}|{kind:'VOTE';actorId:string;allocation:HorrorAllocation}|{kind:'NEXT'}|{kind:'PEEK';actorId:string;targetId:string}|{kind:'PLAN';actorId:string};
export interface HorrorState extends MainMatchInitContext,WithLoopholes {
 gameId:'horrorRace';rulesVersion:1;rngSeed:number;difficulty:'rookie'|'pro'|'god';status:'SUPPORT'|'VOTING'|'ROUND_RESULT'|'FINISHED';round:number;maxRounds:10;turn:string;humanId:string;
 seatOrder:string[];monsterPriority:HorrorMonster[];supports:Record<string,[HorrorMonster,HorrorMonster]|null>;hands:Record<string,HorrorCoins>;sealedVotes:Record<string,HorrorAllocation>;
 groups:HorrorGroup[];finishOrder:HorrorMonster[];knownSupports:Record<string,Record<string,{round:number;monster:HorrorMonster}>>;burnRounds:Record<string,number[]>;history:HorrorRound[];commands:HorrorCommand[];
}
const copy=<T,>(v:T):T=>structuredClone(v);
const int=(v:unknown,min:number,max:number):v is number=>Number.isSafeInteger(v)&&Number(v)>=min&&Number(v)<=max;
const monster=(v:unknown):v is HorrorMonster=>int(v,0,4);
const person=(s:Pick<HorrorState,'players'>,id:string)=>{const p=s.players.find(p=>p.id===id);if(!p)throw Error('本场不存在此席位。');return p;};
/** Balanced issuance is drawn once for the whole table, then secretly split into triples. */
export function dealHorrorCoins(seed:number,round:number,ids:readonly string[]):Record<string,HorrorCoins>{
 const rng=createSeededRng(`${seed}:horror-coins:${round}`),extra=shuffle([...HORROR_MONSTERS],rng),total=ids.length*3,pool:HorrorMonster[]=[];
 for(const m of HORROR_MONSTERS)for(let i=0;i<Math.floor(total/5)+(extra.indexOf(m)<total%5?1:0);i++)pool.push(m);
 const bag=shuffle(pool,rng);return Object.fromEntries(ids.map((id,i)=>[id,bag.slice(i*3,i*3+3)as HorrorCoins]));
}
/** A tied level is entirely void. Zero is never a winning count. */
export function selectHorrorUnique(counts:readonly number[]):{winner:HorrorMonster|null;rejected:HorrorMonster[]}{
 if(counts.length!==5||counts.some(n=>!int(n,0,24)))throw Error('投币计数无效。');const rejected:HorrorMonster[]=[];
 for(const level of [...new Set(counts.filter(n=>n>0))].sort((a,b)=>b-a)){const matches=HORROR_MONSTERS.filter(m=>counts[m]===level);if(matches.length===1)return {winner:matches[0]!,rejected};rejected.push(...matches);}
 return {winner:null,rejected};
}
/** Stack arrays are bottom to top; only the selected monster and those above it move. */
export function moveHorrorMonster(groups:readonly HorrorGroup[],finishOrder:readonly HorrorMonster[],m:HorrorMonster,zone:HorrorZone):{groups:HorrorGroup[];finishOrder:HorrorMonster[];move:HorrorMove}{
 if(!monster(m)||!int(zone,1,3)||finishOrder.includes(m))throw Error('此怪物不能继续前进。');const next=copy(groups)as HorrorGroup[],at=next.findIndex(g=>g.monsters.includes(m));if(at<0)throw Error('赛道未找到怪物。');
 const group=next[at]!,from=group.position,cut=group.monsters.indexOf(m),moved=group.monsters.splice(cut),steps=Array.from({length:zone},(_,i)=>Math.min(12,from+i+1)),pit=steps.find(n=>n===6||n===11),to=pit??steps.at(-1)!;
 if(!group.monsters.length)next.splice(at,1);const dest=next.find(g=>g.position===to),stackedOnto=dest?[...dest.monsters]:[];if(dest)dest.monsters.push(...moved);else next.push({position:to,monsters:moved});
 const finish=[...finishOrder];if(to===12)for(const x of [...moved].reverse())if(!finish.includes(x))finish.push(x);
 return {groups:next,finishOrder:finish,move:{monster:m,zone,from,to,moved,puddle:pit!==undefined,stackedOnto}};
}
export function rankHorrorMonsters(groups:readonly HorrorGroup[],finish:readonly HorrorMonster[],priority:readonly HorrorMonster[]):HorrorMonster[]{
 const position=(m:HorrorMonster)=>groups.find(g=>g.monsters.includes(m))!;
 return [...HORROR_MONSTERS].sort((a,b)=>{const fa=finish.indexOf(a),fb=finish.indexOf(b);if(fa>=0||fb>=0)return fa<0?1:fb<0?-1:fa-fb;const ga=position(a),gb=position(b);return gb.position-ga.position||(ga===gb?gb.monsters.indexOf(b)-ga.monsters.indexOf(a):priority.indexOf(a)-priority.indexOf(b));});
}
export const horrorSupportScore=(support:readonly HorrorMonster[],ranking:readonly HorrorMonster[])=>support.reduce<number>((sum,m)=>sum+Math.max(0,3-ranking.indexOf(m)),0);
const turnOrder=(s:Pick<HorrorState,'seatOrder'|'humanId'>)=>[...s.seatOrder.filter(id=>id!==s.humanId),s.humanId];
export function createHorrorRace(ctx:MainMatchInitContext):HorrorState {
 if(!validM3Players(ctx.players,[4,8])||ctx.players.filter(p=>p.isHuman).length>1||!Array.isArray(ctx.contracts)||!record(ctx.relationships)||!Array.isArray(ctx.socialSignals)||!int(ctx.rngSeed??0,0,0xffffffff))throw Error('恐怖竞速需要4至8个完整席位。');
 const players=copy(ctx.players),rngSeed=ctx.rngSeed??0,humanId=players.find(p=>p.isHuman)?.id??players[0]!.id,seatOrder=shuffle(players.map(p=>p.id),createSeededRng(`${rngSeed}:horror-seats`)),supports:HorrorState['supports']={};
 for(const p of players){const pair=shuffle([...HORROR_MONSTERS],createSeededRng(`${rngSeed}:horror-support:${p.id}`));supports[p.id]=p.id===humanId?null:[pair[0]!,pair[1]!];}
 return {gameId:'horrorRace',rulesVersion:1,players,contracts:copy(ctx.contracts),relationships:copy(ctx.relationships),socialSignals:copy(ctx.socialSignals),day:ctx.day,matchId:ctx.matchId,rngSeed,difficulty:ctx.difficulty??'pro',...(ctx.modifier?{modifier:copy(ctx.modifier)}:{}),status:'SUPPORT',round:1,maxRounds:10,turn:humanId,humanId,seatOrder,monsterPriority:shuffle([...HORROR_MONSTERS],createSeededRng(`${rngSeed}:horror-priority`)),supports,hands:dealHorrorCoins(rngSeed,1,seatOrder),sealedVotes:{},groups:HORROR_MONSTERS.map(m=>({position:0,monsters:[m]})),finishOrder:[],knownSupports:{},burnRounds:{},history:[],commands:[]};
}
export function chooseHorrorSupport(s:HorrorState,id:string,pair:[HorrorMonster,HorrorMonster]):HorrorState {
 if(s.status!=='SUPPORT'||id!==s.humanId||!Array.isArray(pair)||pair.length!==2||!pair.every(monster)||pair[0]===pair[1])throw Error('应援须为两只不同怪物，开跑后不可更换。');
 const n=copy(s);n.supports[id]=[...pair];n.status='VOTING';n.turn=turnOrder(n)[0]!;n.commands.push({kind:'SUPPORT',actorId:id,monsters:[...pair]});return n;
}
export function horrorZoneCounts(coins:Record<string,HorrorCoins>,allocations:Record<string,HorrorAllocation>,zone:HorrorZone):number[]{const counts=[0,0,0,0,0];for(const id of Object.keys(allocations))allocations[id]!.forEach((z,i)=>{if(z===zone)counts[coins[id]![i]!]!++;});return counts;}
/** A successful trap must change a non-supported outright winner into a cancelled tie. */
export function horrorTrapBenefit(h:HorrorRound,id:string,support:readonly HorrorMonster[]):boolean {
 return h.zones.some(z=>{if(!z.move||z.winner===null||!support.includes(z.winner)||z.rejected.length<2)return false;const without=[...z.counts];h.allocations[id]?.forEach((where,i)=>{if(where===z.zone)without[h.coins[id]![i]!]!--;});const base=selectHorrorUnique(without).winner;return base!==null&&!support.includes(base)&&z.rejected.includes(base);});
}
function settleHorrorRound(s:HorrorState):HorrorState {
 const n=copy(s),before=copy(s.groups),finishBefore=[...s.finishOrder],rankingBefore=rankHorrorMonsters(s.groups,s.finishOrder,s.monsterPriority),zones:HorrorZoneResult[]=[];
 for(const zone of [1,2,3]as const){const counts=horrorZoneCounts(s.hands,s.sealedVotes,zone),choice=selectHorrorUnique(counts),skipped=n.finishOrder.length>=3;let movement:HorrorMove|null=null;
  if(!skipped&&choice.winner!==null&&!n.finishOrder.includes(choice.winner)){const moved=moveHorrorMonster(n.groups,n.finishOrder,choice.winner,zone);n.groups=moved.groups;n.finishOrder=moved.finishOrder;movement=moved.move;}
  zones.push({zone,counts,...choice,move:movement,skipped});
 }
 const h:HorrorRound={round:s.round,coins:copy(s.hands),allocations:copy(s.sealedVotes),zones,groupsBefore:before,groupsAfter:copy(n.groups),finishBefore,finishAfter:[...n.finishOrder],rankingBefore,rankingAfter:rankHorrorMonsters(n.groups,n.finishOrder,s.monsterPriority)};n.history.push(h);
 const benefit=horrorTrapBenefit(h,s.humanId,s.supports[s.humanId]!),use=n.loopholes?.uses.find(u=>u.round===s.round&&u.humanId===s.humanId);
 if(use){use.fulfilled=benefit;use.benefit=benefit;}else if(benefit)n.loopholes={version:1,uses:[...(n.loopholes?.uses??[]),{gameId:'horrorRace',round:s.round,humanId:s.humanId,accepted:true,fulfilled:true,benefit:true}]};
 n.status=n.finishOrder.length>=3||s.round===10?'FINISHED':'ROUND_RESULT';n.turn=s.humanId;return n;
}
export function sealHorrorVotes(s:HorrorState,id:string,allocation:HorrorAllocation):HorrorState {
 if(s.status!=='VOTING'||s.turn!==id||s.sealedVotes[id]||!Array.isArray(allocation)||allocation.length!==3||allocation.some(z=>!int(z,1,3)))throw Error('轮到本人时，须将三枚币各投向1、2或3步区。');
 const n=copy(s);n.sealedVotes[id]=[...allocation];n.commands.push({kind:'VOTE',actorId:id,allocation:[...allocation]});const pending=turnOrder(n).find(who=>!n.sealedVotes[who]);if(!pending)return settleHorrorRound(n);n.turn=pending;return n;
}
export function advanceHorrorRound(s:HorrorState):HorrorState {if(s.status!=='ROUND_RESULT')throw Error('本轮尚未完成核票。');const n=copy(s);n.round++;n.status='VOTING';n.sealedVotes={};n.hands=dealHorrorCoins(n.rngSeed,n.round,n.seatOrder);n.turn=turnOrder(n)[0]!;n.commands.push({kind:'NEXT'});return n;}
export function canPeekHorror(s:HorrorState,id:string,targetId?:string):boolean {
 const eligible=(target:string)=>target!==id&&!!s.supports[target]&&!s.knownSupports[id]?.[target];
 return s.status==='VOTING'&&s.turn===id&&!s.sealedVotes[id]&&!!s.players.find(p=>p.id===id)?.pieces.length&&!s.modifier?.disablePieceBurn&&!s.burnRounds[id]?.includes(s.round)&&(targetId!==undefined?eligible(targetId):s.seatOrder.some(eligible));
}
export function burnHorrorSupport(s:HorrorState,id:string,targetId:string):HorrorState {
 if(!canPeekHorror(s,id,targetId))throw Error('当前不能查应援；每轮一次，同一对手永远只解一只，未扣费。');const n=copy(s),pair=s.supports[targetId]!,rng=createSeededRng(`${s.rngSeed}:horror-peek:${id}:${targetId}`);n.knownSupports[id]={...(n.knownSupports[id]??{}),[targetId]:{round:s.round,monster:pair[Math.floor(rng()*2)]!}};n.burnRounds[id]=[...(n.burnRounds[id]??[]),s.round];n.players=n.players.map(p=>p.id===id?{...p,pieces:p.pieces.slice(1)}:p);n.commands.push({kind:'PEEK',actorId:id,targetId});return n;
}
export function planHorrorTrap(s:HorrorState,id:string):HorrorState {if(s.status!=='VOTING'||s.turn!==id||id!==s.humanId||s.loopholes?.uses.some(u=>u.round===s.round))throw Error('本人封币前，每轮可登记一次。');return {...copy(s),loopholes:{version:1,uses:[...(s.loopholes?.uses??[]),{gameId:'horrorRace',round:s.round,humanId:id,accepted:true}]},commands:[...s.commands,{kind:'PLAN',actorId:id}]};}
/** Only actor-owned private material and fully revealed rounds may enter an AI observation. */
export function buildHorrorObservation(s:HorrorState,id:string){const actor=person(s,id);return {actor:copy(actor),actorId:id,difficulty:s.difficulty,round:s.round,status:s.status,turn:s.turn,support:s.supports[id]?[...s.supports[id]!]as[HorrorMonster,HorrorMonster]:null,coins:[...s.hands[id]!]as HorrorCoins,groups:copy(s.groups),finishOrder:[...s.finishOrder],monsterPriority:[...s.monsterPriority],seatOrder:[...s.seatOrder],actors:s.players.map(p=>({id:p.id,name:p.name})),history:copy(s.history),knownSupports:copy(s.knownSupports[id]??{})};}
export type HorrorObservation=ReturnType<typeof buildHorrorObservation>;
/** Scores only simulated public positions; no other live coin, vote, or support is read. */
export function chooseHorrorActionLegacyV40(o:HorrorObservation,rng:RandomSource):HorrorAllocation {
 if(o.status!=='VOTING'||o.turn!==o.actorId||!o.support)throw Error('应援封存且轮到本人后才可投币。');const policy=mentalPolicy(o.actor,{gameId:'horrorRace',round:o.round});if(policy?.collapse==='ALL_IN')return [3,3,3];if(policy?.collapse==='FOLLOW')return [1,1,1];
 if(o.difficulty==='rookie')return o.coins.map(()=>1+Math.floor(rng()*3))as HorrorAllocation;
 const samples=o.difficulty==='god'?7:2,background=Array.from({length:samples},()=>{const counts=Array.from({length:3},()=>[0,0,0,0,0]);for(const id of o.seatOrder.filter(id=>id!==o.actorId))for(let i=0;i<3;i++){const previous=o.history.at(-1),past=previous?.allocations[id],m=HORROR_MONSTERS[Math.floor(rng()*5)]!,z=past&&rng()<.65?past[i]!:1+Math.floor(rng()*3);counts[z-1]![m]!++;}return counts;});
 let best:HorrorAllocation=[1,1,1],highest=-Infinity;for(let a=1;a<=3;a++)for(let b=1;b<=3;b++)for(let c=1;c<=3;c++){const allocation=[a,b,c]as HorrorAllocation;let value=0;
  for(const sample of background){const counts=sample.map(x=>[...x]);allocation.forEach((z,i)=>counts[z-1]![o.coins[i]!]!++);let groups=copy(o.groups),finish=[...o.finishOrder];for(const z of [1,2,3]as const){if(finish.length>=3)break;const win=selectHorrorUnique(counts[z-1]!).winner;if(win!==null&&!finish.includes(win)){const step=moveHorrorMonster(groups,finish,win,z);groups=step.groups;finish=step.finishOrder;}}
   const ranks=rankHorrorMonsters(groups,finish,o.monsterPriority);value+=horrorSupportScore(o.support,ranks)*4+o.support.reduce<number>((sum,m)=>sum+groups.find(g=>g.monsters.includes(m))!.position,0)*.7;
  }value=value/samples+rng()*.3;if(value>highest){highest=value;best=allocation;}}
 return best;
}
export function getHorrorPublicView(s:HorrorState,viewerId=s.humanId){const o=buildHorrorObservation(s,viewerId),ranking=rankHorrorMonsters(o.groups,o.finishOrder,o.monsterPriority);return {gameId:s.gameId,round:s.round,status:s.status,turn:s.turn,viewerId,groups:o.groups,ranking,finishOrder:o.finishOrder,monsterPriority:o.monsterPriority,ownSupport:o.support,ownCoins:o.coins,ownScore:o.support?horrorSupportScore(o.support,ranking):0,knownSupports:o.knownSupports,actors:s.players.map(p=>({id:p.id,name:p.name,seat:s.seatOrder.indexOf(p.id)+1,support:s.status==='FINISHED'?[...s.supports[p.id]!]:p.id===viewerId?o.support:null,score:s.status==='FINISHED'?horrorSupportScore(s.supports[p.id]!,ranking):null})),history:o.history,planned:s.loopholes?.uses.some(u=>u.round===s.round&&u.humanId===viewerId)??false};}
export function getHorrorLedger(s:HorrorState):LedgerFrame {return {gameId:s.gameId,matchId:s.matchId,round:s.round,actors:s.players.map(p=>({id:p.id,name:p.name})),events:s.history.flatMap(h=>s.seatOrder.flatMap(id=>h.coins[id]!.map((m,i)=>({id:`${h.round}:${id}:${i}`,actorId:id,round:h.round,kind:'vote' as const,value:h.allocations[id]![i],label:`${HORROR_NAMES[m]}币→${h.allocations[id]![i]}步区`}))))};}
export function horrorRanking(s:HorrorState):string[]{const ranks=rankHorrorMonsters(s.groups,s.finishOrder,s.monsterPriority);return [...s.seatOrder].sort((a,b)=>horrorSupportScore(s.supports[b]!,ranks)-horrorSupportScore(s.supports[a]!,ranks)||Math.min(...s.supports[a]!.map(m=>ranks.indexOf(m)))-Math.min(...s.supports[b]!.map(m=>ranks.indexOf(m)))||s.seatOrder.indexOf(a)-s.seatOrder.indexOf(b));}
export function getHorrorResult(s:HorrorState):MainMatchResult {if(s.status!=='FINISHED')throw Error('第三只冲线或十轮后才能清算应援。');const rankingIds=horrorRanking(s),own=s.history.flatMap(h=>h.zones),human=s.humanId,benefits=s.loopholes?.uses.filter(u=>u.humanId===human&&u.benefit).length??0;
 return {gameId:s.gameId,matchId:s.matchId,rankingIds,winnerIds:[rankingIds[0]!],loserId:rankingIds.at(-1)!,detainedPlayerId:rankingIds.at(-2),pieceRewards:{},breaches:[],playerStatsDelta:{bluffsAttempted:benefits,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:s.burnRounds[human]?.length??0},profileDelta:{horrorRounds:s.history.length,horrorCoins:s.history.length*3,horrorTies:own.filter(z=>z.rejected.length>0).length,horrorHitchhikes:own.filter(z=>(z.move?.moved.length??0)>1).length,horrorPuddles:own.filter(z=>z.move?.puddle).length,horrorPeeks:s.burnRounds[human]?.length??0}as MainMatchResult['profileDelta'],summaryLog:s.history.map(h=>`第${h.round}轮：${h.zones.map(z=>`${z.zone}步区${z.skipped?'封盘':z.move?`${HORROR_NAMES[z.move.monster]} ${z.move.from}→${z.move.to}`:'无人前进'}`).join('；')}`)};
}
export function getHorrorRecap(runtime:PluginRuntimeSnapshot,_players:readonly Player[],viewer='human'):RoundRecap|null {
 const s=runtime.state as HorrorState,h=s.history.at(-1);if(!h)return null;const support=s.supports[viewer]!,before=horrorSupportScore(support,h.rankingBefore),after=horrorSupportScore(support,h.rankingAfter),own=highlight(viewer,person(s,viewer).name,after-before,after,s.status==='FINISHED'?'应援分':'暂列应援分'),moves=h.zones.filter(z=>z.move),rows=[own,...HORROR_MONSTERS.map(m=>{const a=h.groupsBefore.find(g=>g.monsters.includes(m))!.position,b=h.groupsAfter.find(g=>g.monsters.includes(m))!.position;return highlight(`monster-${m}`,HORROR_NAMES[m],b-a,b,'格',moves.some(z=>z.winner===m));})],words=h.zones.map(z=>`${z.zone}步区：${z.skipped?'前三已冲线，封盘':z.move?`${HORROR_NAMES[z.move.monster]} ${z.move.from}→${z.move.to}${z.move.puddle?'，水坑刹停':''}${z.move.moved.length>1?`，携带${z.move.moved.length-1}只`:''}`:z.winner!==null?'已冲线怪物得票，不再移动':'正票均并列，无人移动'}${z.rejected.length?'；并列作废 '+z.rejected.map(m=>HORROR_NAMES[m]).join('、'):''}`);
 return {id:recapId(runtime,h.round),gameId:s.gameId,round:h.round,roundLabel:`第 ${h.round} 轮结算`,winnerTitle:moves.length?moves.map(z=>`${HORROR_NAMES[z.move!.monster]} · ${z.zone}步区胜出`).join('／'):'本轮无人前进',reasonSummary:words.join('；'),playerDelta:own.text,highlights:prioritizeHighlights(rows,viewer,6),mode:'popup',details:[...words,...s.players.map(p=>`${p.name}：${h.coins[p.id]!.map((m,i)=>`${HORROR_NAMES[m]}→${h.allocations[p.id]![i]}步`).join('、')}`),s.status==='FINISHED'?`应援终局公开：${s.players.map(p=>`${p.name} ${s.supports[p.id]!.map(m=>HORROR_NAMES[m]).join('＋')}`).join('；')}`:'尚未结束：对手两只应援与未亮出的后续币保持封存。']};
}
/** Replay every legal command; ignore only host-owned reaction annotations, never earned outcomes. */
export function validateHorrorRuntime(value:unknown,players?:readonly Player[],matchId?:string):value is HorrorState {try{if(!record(value))return false;const s=value as unknown as HorrorState;if(s.gameId!=='horrorRace'||s.rulesVersion!==1||!validM3Players(s.players,[4,8],players)||typeof s.matchId!=='string'||matchId&&s.matchId!==matchId||!int(s.day,1,100)||!int(s.rngSeed,0,0xffffffff)||!['rookie','pro','god'].includes(s.difficulty)||!Array.isArray(s.contracts)||!record(s.relationships)||!Array.isArray(s.socialSignals)||!Array.isArray(s.commands)||s.commands.length>130)return false;
 let r=createHorrorRace(s);for(const c of s.commands){if(c.kind==='SUPPORT')r=chooseHorrorSupport(r,c.actorId,c.monsters);else if(c.kind==='VOTE')r=sealHorrorVotes(r,c.actorId,c.allocation);else if(c.kind==='NEXT')r=advanceHorrorRound(r);else if(c.kind==='PLAN')r=planHorrorTrap(r,c.actorId);else if(c.kind==='PEEK'){r.players=r.players.map(p=>({...p,pieces:[{id:'audit',source:'TRADE',glyphId:'NONE',isFlipped:false,rotation:0}]}));r=burnHorrorSupport(r,c.actorId,c.targetId);}else return false;}
 const fields=['status','round','maxRounds','turn','humanId','seatOrder','monsterPriority','supports','hands','sealedVotes','groups','finishOrder','knownSupports','burnRounds','history','commands']as const,earned=(x:HorrorState)=>(x.loopholes?.uses??[]).map(u=>[u.gameId,u.round,u.humanId,u.targetId,u.accepted,u.fulfilled,u.benefit]);return fields.every(k=>JSON.stringify(r[k])===JSON.stringify(s[k]))&&JSON.stringify(earned(r))===JSON.stringify(earned(s));
 }catch{return false;}}

export function chooseHorrorAction(o:HorrorObservation,rng:RandomSource):HorrorAllocation{return selectLegacyUtility("horrorRace",o,rng,brainRng=>chooseHorrorActionLegacyV40(o,brainRng));}
