import type {MainMatchInitContext,PluginRuntimeSnapshot} from '../../v2/pluginTypes';
import type {MainMatchResult} from '../../types/mainMatch';
import type {Player} from '../../types/game';
import type {RandomSource} from '../../utils/rng';
import {createSeededRng,shuffle} from '../../utils/rng';
import {record,validM3Players} from '../../m3/validation';
import {mentalPolicy,mentalMemory} from '../../v3/psychology/decision';
import {readPsyche,evolvePsyche} from '../../v3/psychology/engine';
import {adjustRelationship} from '../../ai/relationships';
import type {LedgerFrame} from '../../v3/ledger';
import type {WithLoopholes} from '../../v3/intrigue/loopholeTypes';
import {highlight,prioritizeHighlights,recapId,type RoundRecap} from '../../v341/recapTypes';
import {chooseUtilityAction,type AiCandidate} from '../../ai/kernel';
export const FARM_CARDS=['RABBIT','MONKEY','SQUIRREL','FOX'] as const;
export type FarmCard=typeof FARM_CARDS[number];
export const FARM_NAMES:Record<FarmCard,string>={RABBIT:'兔',MONKEY:'猴',SQUIRREL:'松鼠',FOX:'狐狸'};
export interface FarmRoom {id:string;members:string[];batch:number;primary:boolean}
export interface FarmOutcome {id:string;batch:number;members:string[];cards:FarmCard[];rule:1|2|3|4|5;delta:Record<string,number>}
export interface FarmRound {round:number;room:FarmOutcome;backgroundRooms:number;scores:Record<string,number>;delta:Record<string,number>;played:Record<string,number>}
export type FarmCommand={kind:'SEAL';cards:Record<string,FarmCard>}|{kind:'OFFER';targetId:string;give?:FarmCard;want?:FarmCard;accepted:boolean}|{kind:'PEEK';targetId:string}|{kind:'TRAP'}|{kind:'RESOLVE';card:FarmCard;npcCards:Record<string,Record<string,FarmCard>>}|{kind:'NEXT'};
export interface FarmState extends WithLoopholes {
 gameId:'farmBattle';rulesVersion:1;players:Player[];contracts:MainMatchInitContext['contracts'];relationships:MainMatchInitContext['relationships'];socialSignals:MainMatchInitContext['socialSignals'];day:number;matchId:string;rngSeed:number;difficulty:'rookie'|'pro'|'god';modifier?:MainMatchInitContext['modifier'];
 round:number;maxRounds:6;status:'PREPARE'|'ROUND_RESULT'|'FINISHED';schedule:FarmRoom[];hands:Record<string,FarmCard[]>;played:Record<string,number>;scores:Record<string,number>;sealed:Record<string,FarmCard>;offer:{round:number;targetId:string;accepted:boolean;swap:boolean}|null;peek:{round:number;targetId:string;fox:boolean}|null;burnRounds:number[];rooms:FarmOutcome[];history:FarmRound[];commands:FarmCommand[];
}
const copy=<T,>(v:T):T=>structuredClone(v),integer=(n:unknown,a:number,b:number)=>Number.isSafeInteger(n)&&Number(n)>=a&&Number(n)<=b;
const person=(s:Pick<FarmState,'players'>,id:string)=>{const p=s.players.find(p=>p.id===id);if(!p)throw Error('本屋没有这个编号。');return p;};
const humanId=(s:Pick<FarmState,'players'>)=>s.players.find(p=>p.isHuman)?.id??s.players[0]!.id;
export function farmMatrix(cards:readonly FarmCard[]):{rule:1|2|3|4|5;points:number[]}{
 if(cards.length!==3||cards.some(c=>!FARM_CARDS.includes(c)))throw Error('每屋必须三张合法牌。');
 const foxes=cards.filter(c=>c==='FOX').length,distinct=new Set(cards).size;
 if(distinct===1)return {rule:5,points:[0,0,0]};
 if(foxes===2)return {rule:4,points:cards.map(c=>c==='FOX'?0:5)};
 if(foxes===1)return {rule:3,points:cards.map(c=>c==='FOX'?5:0)};
 if(distinct===3)return {rule:1,points:[2,2,2]};
 return {rule:2,points:cards.map(c=>cards.filter(x=>x===c).length===2?3:1)};
}
export const FARM_RULE_LABELS={1:'三种小动物，各得2分',2:'双同小动物得3，异牌得1',3:'单狐独吞5，小动物0',4:'双狐互咬0，单动物反杀5',5:'三张全同，全屋0分'};
/** A regular triple schedule: 2N complete rooms, every seat has exactly six appearances. */
export function createFarmSchedule(ids:readonly string[],human:string,seed:number):FarmRoom[]{
 if(ids.length<4||ids.length>8||new Set(ids).size!==ids.length||!ids.includes(human))throw Error('农场需要4至8个不同编号。');
 const others=shuffle(ids.filter(id=>id!==human),createSeededRng(`${seed}:farm-partners`));
 if(ids.length===6)return Array.from({length:6},(_,i)=>{const rotated=others.map((_,j)=>others[(i+j)%5]!);return [{id:`${i+1}:main`,members:[human,...rotated.slice(0,2)],batch:i+1,primary:true},{id:`${i+1}:bg`,members:rotated.slice(2),batch:i+1,primary:false}];}).flat();
 const ring=[human,...others],triples=Array.from({length:2},(_,cycle)=>ring.map((_,i)=>({id:`${cycle}:${i}`,members:[ring[i]!,ring[(i+1)%ring.length]!,ring[(i+2)%ring.length]!]}))).flat(),main=shuffle(triples.filter(r=>r.members.includes(human)),createSeededRng(`${seed}:farm-main`)),background=shuffle(triples.filter(r=>!r.members.includes(human)),createSeededRng(`${seed}:farm-background`));
 return [...main.map((r,i)=>({...r,batch:i+1,primary:true})),...background.map((r,i)=>({...r,batch:1+Math.floor(i*6/background.length),primary:false}))].sort((a,b)=>a.batch-b.batch||Number(b.primary)-Number(a.primary));
}
export const currentFarmRoom=(s:FarmState)=>s.schedule.find(r=>r.batch===s.round&&r.primary)!;
function resetIfNeeded(s:FarmState,id:string){if(s.played[id]===4&&s.hands[id]!.length===0)s.hands[id]=[...FARM_CARDS];}
export function buildFarmObservation(s:FarmState,id:string,room:FarmRoom=currentFarmRoom(s)){
 const p=person(s,id);return {actor:copy(p),actorId:id,round:s.round,difficulty:s.difficulty,room:{id:room.id,members:[...room.members]},ownHand:[...s.hands[id]!],scores:{...s.scores},history:s.rooms.filter(r=>r.members.includes(id)).map(r=>({members:[...r.members],cards:[...r.cards],rule:r.rule,delta:{...r.delta}})),offer:s.offer&&room.members.includes(s.offer.targetId)?{...s.offer}:null,relationships:copy(s.relationships[id]??{})};
}
export type FarmObservation=ReturnType<typeof buildFarmObservation>;
export function farmUtilityCandidates(o:FarmObservation):AiCandidate<FarmCard>[] {
 const collapse=mentalPolicy(o.actor,{gameId:'farmBattle',round:o.round})?.collapse;if(collapse==='ALL_IN'&&o.ownHand.includes('FOX'))return [{action:'FOX',baseScore:100,tags:['offense'],label:'高压孤注',decisive:true}];
 const others=o.room.members.filter(id=>id!==o.actorId),trend=(id:string)=>{const seen=o.history.flatMap(h=>{const i=h.members.indexOf(id);return i<0?[]:[h.cards[i]!];});return FARM_CARDS.map(c=>(1+seen.filter(v=>v===c).length)/(4+seen.length));},a=trend(others[0]!),b=trend(others[1]!);
 return [...new Set(o.ownHand)].filter(c=>collapse!=='FOLLOW'||c!=='FOX'||o.ownHand.every(v=>v==='FOX')).map(card=>{let gain=0;for(let i=0;i<4;i++)for(let j=0;j<4;j++)gain+=a[i]!*b[j]!*farmMatrix([card,FARM_CARDS[i]!,FARM_CARDS[j]!]).points[0]!;const pact=o.offer?.accepted&&o.offer.targetId===o.actorId,loyalty=pact?(card==='FOX'?-o.actor.personality.loyalty*3:o.actor.personality.loyalty*1.5):0;return {action:card,baseScore:Math.max(0,10+(gain+loyalty)*6),tags:card==='FOX'?['offense','betray']:['cooperate','defense'],label:card==='FOX'?'争夺单屋收益':'守住互利分配'};});
}
export function chooseFarmCard(o:FarmObservation,rng:RandomSource):FarmCard{
 if(o.actor.aiBrain?.enabled)return chooseUtilityAction({gameId:'farmBattle',actor:o.actor,difficulty:o.difficulty,round:o.round},farmUtilityCandidates(o),rng);
 const policy=mentalPolicy(o.actor,{gameId:'farmBattle',round:o.round}),cards=o.ownHand;
 if(!cards.length)throw Error('该席本屋无牌。');
 const foxRate=o.history.length?o.history.flatMap(h=>h.cards).filter(c=>c==='FOX').length/(3*o.history.length):.25;
 const rows=cards.map(c=>{let value=c==='FOX'?5*(1-foxRate)**2:2+foxRate*foxRate*3;
  if(o.offer?.accepted&&o.offer.targetId===o.actorId&&c==='FOX')value-=o.actor.personality.loyalty*4;
  const mem=mentalMemory(o.actor);if(c==='FOX')value+=mem.betrayal/80;
  if(o.difficulty==='rookie')value=rng()*4+(c==='FOX'?o.actor.personality.risk:0);else value+=rng()*(o.difficulty==='god'?.3:1.5);
  if(o.difficulty==='god'&&foxRate>.45&&c!=='FOX')value+=2;if(policy?.collapse==='ALL_IN'&&c==='FOX')value+=20;if(policy?.collapse==='FOLLOW'&&c==='FOX')value-=20;return {c,value};});
 return rows.sort((a,b)=>b.value-a.value)[0]!.c;
}
function prepareFarm(s:FarmState):FarmState{const next=copy(s),room=currentFarmRoom(next);for(const id of room.members)resetIfNeeded(next,id);next.sealed=Object.fromEntries(room.members.filter(id=>id!==humanId(next)).map(id=>[id,chooseFarmCard(buildFarmObservation(next,id,room),createSeededRng(`${next.rngSeed}:farm-seal:${next.round}:${id}`))]));next.commands.push({kind:'SEAL',cards:{...next.sealed}});return next;}
export function createFarmBattle(ctx:MainMatchInitContext,seal=true):FarmState{
 if(!validM3Players(ctx.players,[4,8])||ctx.players.filter(p=>p.isHuman).length>1||!Array.isArray(ctx.contracts)||!record(ctx.relationships)||!Array.isArray(ctx.socialSignals))throw Error('农场需要4至8席完整卷宗。');
 const players=copy(ctx.players),ids=players.map(p=>p.id),seed=ctx.rngSeed??0;if(!integer(seed,0,0xffffffff))throw Error('本局编号无效。');
 const state:FarmState={gameId:'farmBattle',rulesVersion:1,players,contracts:copy(ctx.contracts),relationships:copy(ctx.relationships),socialSignals:copy(ctx.socialSignals),day:ctx.day,matchId:ctx.matchId,rngSeed:seed,difficulty:ctx.difficulty??'pro',...(ctx.modifier?{modifier:copy(ctx.modifier)}:{}),round:1,maxRounds:6,status:'PREPARE',schedule:createFarmSchedule(ids,players.find(p=>p.isHuman)?.id??ids[0]!,seed),hands:Object.fromEntries(ids.map(id=>[id,[...FARM_CARDS]])),played:Object.fromEntries(ids.map(id=>[id,0])),scores:Object.fromEntries(ids.map(id=>[id,0])),sealed:{},offer:null,peek:null,burnRounds:[],rooms:[],history:[],commands:[]};return seal?prepareFarm(state):state;
}
export function offerFarmAlliance(s:FarmState,targetId:string,give?:FarmCard,want?:FarmCard,recorded?:boolean,seal=true):FarmState{
 const human=humanId(s),room=currentFarmRoom(s);if(s.status!=='PREPARE'||s.offer?.round===s.round||s.peek?.round===s.round||!room.members.includes(targetId)||targetId===human)throw Error('每轮仅能向同屋一席提出一次协商。');
 if((give===undefined)!==(want===undefined)||give&&!s.hands[human]!.includes(give)||want&&!FARM_CARDS.includes(want))throw Error('换牌请求无效。');
 const target=person(s,targetId),edge=s.relationships[targetId]?.[human],rng=createSeededRng(`${s.rngSeed}:farm-offer:${s.round}:${targetId}`),hasCard=!want||s.hands[targetId]!.includes(want),accept=hasCard&&(recorded??rng()<Math.max(.08,Math.min(.92,.45+(edge?.trust??0)/220-(edge?.grudge??0)/220+target.personality.loyalty*.2+mentalMemory(target).alliance/100)));
 let next=copy(s);if(accept&&give&&want){next.hands[human]!.splice(next.hands[human]!.indexOf(give),1,want);next.hands[targetId]!.splice(next.hands[targetId]!.indexOf(want),1,give);}
 next.offer={round:s.round,targetId,accepted:accept,swap:!!give};next.commands.push({kind:'OFFER',targetId,give,want,accepted:accept});if(seal)next=prepareFarm(next);return next;
}
export function canPeekFarm(s:FarmState,targetId:string){const human=humanId(s);return s.status==='PREPARE'&&currentFarmRoom(s).members.includes(targetId)&&targetId!==human&&!s.burnRounds.includes(s.round)&&!s.modifier?.disablePieceBurn&&person(s,human).pieces.length>0;}
export function burnFarmPeek(s:FarmState,targetId:string){if(!canPeekFarm(s,targetId))throw Error('本轮不可探测，未收匹斯。');const next=copy(s),id=humanId(s);next.players=next.players.map(p=>p.id===id?{...p,pieces:p.pieces.slice(1)}:p);next.peek={round:s.round,targetId,fox:s.sealed[targetId]==='FOX'};next.burnRounds.push(s.round);next.commands.push({kind:'PEEK',targetId});return next;}
export function planFarmTrap(s:FarmState){if(s.status!=='PREPARE'||s.loopholes?.uses.some(u=>u.round===s.round))throw Error('本轮已登记或已封盘。');return {...copy(s),loopholes:{version:1 as const,uses:[...(s.loopholes?.uses??[]),{gameId:'farmBattle',round:s.round,humanId:humanId(s),accepted:true}]},commands:[...s.commands,{kind:'TRAP' as const}]};}
export function resolveFarmRound(s:FarmState,card:FarmCard,npcCards?:Record<string,Record<string,FarmCard>>):FarmState{
 const human=humanId(s);if(s.status!=='PREPARE'||!s.hands[human]!.includes(card))throw Error('只能打出自己仍持有的一张牌。');const next=copy(s),before={...s.scores},recorded:Record<string,Record<string,FarmCard>>={};let main:FarmOutcome|undefined;
 for(const room of s.schedule.filter(r=>r.batch===s.round)){
  for(const id of room.members)resetIfNeeded(next,id);
  const cards=room.members.map(id=>id===human?card:npcCards?.[room.id]?.[id]??(room.primary?s.sealed[id]:chooseFarmCard(buildFarmObservation(next,id,room),createSeededRng(`${s.rngSeed}:farm-bg:${room.id}:${id}`)))!);
  if(room.primary&&room.members.some((id,i)=>id!==human&&cards[i]!==s.sealed[id]))throw Error('已封存的本屋意向不得改换。');
  if(cards.some((c,i)=>!next.hands[room.members[i]!]!.includes(c)))throw Error('同屋有已耗尽的牌，未结算。');
  recorded[room.id]=Object.fromEntries(room.members.filter(id=>id!==human).map(id=>[id,cards[room.members.indexOf(id)]!]));
  const result=farmMatrix(cards),delta=Object.fromEntries(room.members.map((id,i)=>[id,result.points[i]!]));
  const row:FarmOutcome={id:room.id,batch:s.round,members:[...room.members],cards,rule:result.rule,delta};
  for(const id of room.members){next.hands[id]!.splice(next.hands[id]!.indexOf(cards[room.members.indexOf(id)]!),1);next.played[id]!++;next.scores[id]!+=delta[id]!;if(next.played[id]===4)resetIfNeeded(next,id);}
  next.rooms.push(row);if(room.primary)main=row;
 }
 if(s.offer?.accepted&&!s.offer.swap&&s.offer.round===s.round){
  const target=s.offer.targetId,parties=[human,target];for(const betrayer of parties){if(main!.cards[main!.members.indexOf(betrayer)]!=='FOX')continue;const victimId=parties.find(id=>id!==betrayer)!;
   next.relationships=adjustRelationship(next.relationships,victimId,betrayer,{trust:-25,grudge:30});next.players=next.players.map(p=>p.id!==victimId?p:{...p,emotion:'tilt' as const,...(!p.isHuman?{psyche:evolvePsyche(readPsyche(p.psyche,p),p,{id:`${s.matchId}:farm-betray:${s.round}:${betrayer}:${victimId}`,kind:'BETRAYED',targetId:betrayer,day:s.day,round:s.round,gameId:'farmBattle',gameName:'决战农场',severity:75})}:{}),memory:{...p.memory,observedPlayerBetrayals:p.memory.observedPlayerBetrayals+Number(betrayer===human),grudgeByTarget:{...p.memory.grudgeByTarget,[betrayer]:next.relationships[victimId]![betrayer]!.grudge}}});
  }
 }
 if(next.loopholes)next.loopholes={version:1,uses:next.loopholes.uses.map(u=>u.round===s.round?{...u,fulfilled:true,benefit:main!.delta[human]===5&&main!.rule===4}:u)};
 next.history.push({round:s.round,room:main!,backgroundRooms:s.schedule.filter(r=>r.batch===s.round&&!r.primary).length,scores:{...next.scores},delta:Object.fromEntries(next.players.map(p=>[p.id,next.scores[p.id]!-before[p.id]!])),played:{...next.played}});next.status=s.round===6?'FINISHED':'ROUND_RESULT';next.commands.push({kind:'RESOLVE',card,npcCards:recorded});return next;
}
export function advanceFarmRound(s:FarmState,seal=true){if(s.status!=='ROUND_RESULT')throw Error('本轮尚未结算。');const next:FarmState={...copy(s),round:s.round+1,status:'PREPARE',offer:null,peek:null,sealed:{},commands:[...s.commands,{kind:'NEXT'}]};return seal?prepareFarm(next):next;}
export function getFarmPublicView(s:FarmState,id=humanId(s)){const room=currentFarmRoom(s);return {gameId:s.gameId,round:s.round,status:s.status,ownHand:[...s.hands[id]!],room:{id:room.id,members:room.members.map(id=>({id,name:person(s,id).name}))},offer:s.offer?{...s.offer}:null,peek:id===humanId(s)&&s.peek?{...s.peek}:null,actors:s.players.map(p=>({id:p.id,name:p.name,score:s.scores[p.id]!,played:s.played[p.id]!})),history:s.history.map(h=>({round:h.round,room:copy(h.room),backgroundRooms:h.backgroundRooms,scores:{...h.scores},delta:{...h.delta}}))};}
export function getFarmLedger(s:FarmState):LedgerFrame{return {gameId:s.gameId,matchId:s.matchId,round:s.round,actors:s.players.map(p=>({id:p.id,name:p.name})),events:s.history.flatMap(h=>[
 ...h.room.members.map(id=>({id:`${h.round}:${id}:played`,actorId:id,round:h.round,kind:'play' as const,label:'本屋已完成出牌'})),
 ...s.players.map(p=>({id:`${h.round}:${p.id}`,actorId:p.id,round:h.round,kind:'chips' as const,value:h.delta[p.id]!,label:'公开累计积分变动（含补局）'}))])};}
export function getFarmResult(s:FarmState):MainMatchResult{if(s.status!=='FINISHED')throw Error('六间主回合尚未全部完成。');const rankingIds=[...s.players].sort((a,b)=>s.scores[b.id]!-s.scores[a.id]!||a.codename.localeCompare(b.codename)).map(p=>p.id),id=humanId(s);return {gameId:s.gameId,matchId:s.matchId,rankingIds,winnerIds:[rankingIds[0]!],loserId:rankingIds.at(-1)!,detainedPlayerId:rankingIds.at(-2),pieceRewards:{},breaches:[],playerStatsDelta:{bluffsAttempted:s.commands.filter(c=>c.kind==='OFFER').length,bluffsCaught:0,betrayalsCommitted:s.commands.filter((c,i)=>c.kind==='OFFER'&&c.accepted&&!c.give&&s.commands.slice(i+1).find(n=>n.kind==='RESOLVE')?.kind==='RESOLVE'&&(s.commands.slice(i+1).find(n=>n.kind==='RESOLVE') as {card:FarmCard}).card==='FOX').length,piecesBurned:s.burnRounds.length},profileDelta:{farmRounds:6,farmFoxes:s.history.filter(h=>h.room.cards[h.room.members.indexOf(id)]==='FOX').length,farmDoubleFoxWins:s.history.filter(h=>h.room.rule===4&&h.room.delta[id]===5).length,farmOffers:s.commands.filter(c=>c.kind==='OFFER').length,farmPeeks:s.burnRounds.length},summaryLog:s.history.map(h=>`第${h.round}屋：${FARM_RULE_LABELS[h.room.rule]}；后台补${h.backgroundRooms}屋。`)};}
export function getFarmRecap(runtime:PluginRuntimeSnapshot,_players:readonly Player[],id='human'):RoundRecap|null{const s=runtime.state as FarmState,h=s.history.at(-1);if(!h)return null;const best=Math.max(...Object.values(h.room.delta)),winners=h.room.members.filter(p=>h.room.delta[p]===best),rows=s.players.map(p=>highlight(p.id,p.name,h.delta[p.id]!,h.scores[p.id]!,'分',winners.includes(p.id)));return {id:recapId(runtime,h.round),gameId:s.gameId,round:h.round,roundLabel:`第 ${h.round} 间屋结算`,winnerTitle:best===0?'本屋全员零分':winners.map(id=>person(s,id).name).join('、')+' 本屋领先',reasonSummary:FARM_RULE_LABELS[h.room.rule],playerDelta:rows.find(r=>r.actorId===id)!.text,highlights:prioritizeHighlights(rows,id,rows.length),mode:'popup',details:[h.room.members.map((id,i)=>`${person(s,id).name}：${FARM_NAMES[h.room.cards[i]!]} ${h.room.delta[id]!>=0?'+':''}${h.room.delta[id]}分`).join('／'),`本轮另完成${h.backgroundRooms}间纯NPC补局，仅更新公开总分，不公开其手牌。`]};}
export function validateFarmRuntime(value:unknown,players?:readonly Player[],matchId?:string):value is FarmState{try{if(!record(value))return false;const s=value as unknown as FarmState;if(s.gameId!=='farmBattle'||s.rulesVersion!==1||!validM3Players(s.players,[4,8],players)||!Array.isArray(s.contracts)||!record(s.relationships)||!Array.isArray(s.socialSignals)||!integer(s.rngSeed,0,0xffffffff)||!integer(s.day,1,100)||!['rookie','pro','god'].includes(s.difficulty)||!Array.isArray(s.commands)||s.commands.length>60||typeof s.matchId!=='string'||matchId&&s.matchId!==matchId)return false;
 let r=createFarmBattle(s,false);for(const c of s.commands){if(c.kind==='SEAL'){if(r.status!=='PREPARE'||r.peek)return false;const ids=currentFarmRoom(r).members.filter(id=>id!==humanId(r));for(const id of currentFarmRoom(r).members)resetIfNeeded(r,id);if(!record(c.cards)||Object.keys(c.cards).length!==ids.length||ids.some(id=>!r.hands[id]!.includes(c.cards[id]!)))return false;r={...r,sealed:{...c.cards},commands:[...r.commands,c]};}else if(c.kind==='OFFER')r=offerFarmAlliance(r,c.targetId,c.give,c.want,c.accepted,false);else if(c.kind==='PEEK'){r.players=r.players.map(p=>({...p,pieces:[{id:'audit',source:'TRADE',glyphId:'NONE',isFlipped:false,rotation:0}]}));r=burnFarmPeek(r,c.targetId);}else if(c.kind==='TRAP')r=planFarmTrap(r);else if(c.kind==='RESOLVE')r=resolveFarmRound(r,c.card,c.npcCards);else if(c.kind==='NEXT')r=advanceFarmRound(r,false);else return false;}
 const fields=['round','maxRounds','status','schedule','hands','played','scores','sealed','offer','peek','burnRounds','rooms','history'] as const;return fields.every(k=>JSON.stringify(r[k])===JSON.stringify(s[k]))&&JSON.stringify((r.loopholes?.uses??[]).map(u=>[u.round,u.fulfilled,u.benefit]))===JSON.stringify((s.loopholes?.uses??[]).map(u=>[u.round,u.fulfilled,u.benefit]));
 }catch{return false;}}







