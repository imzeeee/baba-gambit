import type {MainMatchInitContext,PluginRuntimeSnapshot} from '../../v2/pluginTypes';
import type {MainMatchResult} from '../../types/mainMatch';
import type {Player} from '../../types/game';
import type {Relationship,RelationshipMatrix} from '../../types/social';
import type {LedgerFrame} from '../../v3/ledger';
import type {WithLoopholes} from '../../v3/intrigue/loopholeTypes';
import {record,validM3Players} from '../../m3/validation';
import {createSeededRng,shuffle,type RandomSource} from '../../utils/rng';
import {mentalMemory,mentalPolicy} from '../../v3/psychology/decision';
import {readPsyche,evolvePsyche} from '../../v3/psychology/engine';
import type {NpcPsyche} from '../../v3/psychology/types';
import {highlight,prioritizeHighlights,recapId,type RoundRecap} from '../../v341/recapTypes';
import {chooseUtilityAction,type AiCandidate} from '../../ai/kernel';

export type AmbidexChoice='ALLY'|'BETRAY';
export type AmbidexStatement='PROMISE'|'SILENT'|'WARN';
export type AmbidexRisk='COOPERATIVE'|'WAVERING'|'BETRAYAL_RISK';
export interface AmbidexPair {id:string;color:'RED'|'GREEN'|'BLUE';members:[string,string]}
export interface AmbidexPairResult extends AmbidexPair {choices:[AmbidexChoice,AmbidexChoice];gains:[number,number];rule:'MUTUAL_ALLY'|'ONE_BETRAY'|'MUTUAL_BETRAY'}
export interface AmbidexBreach {actorId:string;victimId:string;round:number;promised:boolean}
export interface AmbidexReceipt {round:number;pairs:AmbidexPairResult[];byeId:string|null;before:Record<string,number>;bp:Record<string,number>;gains:Record<string,number>;escapedIds:string[];eliminatedIds:string[];breaches:AmbidexBreach[];integrity:Record<string,number>}
export type AmbidexCommand={kind:'STATEMENT';actorId:string;statement:AmbidexStatement}|{kind:'LOCK';actorId:string;choice:AmbidexChoice}|{kind:'PEEK';actorId:string;targetPsyche:NpcPsyche;targetRelation:Relationship|null}|{kind:'PLAN';actorId:string}|{kind:'SETTLE'|'ADVANCE'};
export interface AmbidexState extends MainMatchInitContext,WithLoopholes {
 gameId:'ambidex';rulesVersion:1;rngSeed:number;round:number;status:'PLAYING'|'ROUND_RESULT'|'FINISHED';
 initialRelationships:RelationshipMatrix;seatOrder:string[];activeIds:string[];pairs:AmbidexPair[];byeId:string|null;
 bp:Record<string,number>;integrity:Record<string,number>;eliminatedAt:Record<string,number>;escapedIds:string[];
 statements:Record<string,AmbidexStatement>;choices:Record<string,AmbidexChoice>;
 peeks:Record<string,{round:number;targetId:string;risk:AmbidexRisk;trap:boolean}>;burnRounds:Record<string,number[]>;
 history:AmbidexReceipt[];commands:AmbidexCommand[];
}
const copy=<T,>(v:T):T=>structuredClone(v);
const int=(n:unknown,min:number,max:number):n is number=>Number.isInteger(n)&&Number(n)>=min&&Number(n)<=max;
const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
const person=(s:AmbidexState,id:string)=>{const p=s.players.find(p=>p.id===id);if(!p)throw Error('本场没有这个编号。');return p;};
const validChoice=(v:unknown):v is AmbidexChoice=>v==='ALLY'||v==='BETRAY';
export const inAmbidexTrap=(bp:number)=>bp>=6&&bp<=8;
export function ambidexPayoff(a:AmbidexChoice,b:AmbidexChoice):[number,number]{if(!validChoice(a)||!validChoice(b))throw Error('只能选择合作或背叛。');return a==='ALLY'?b==='ALLY'?[2,2]:[-2,3]:b==='ALLY'?[3,-2]:[0,0];}
/** Public round rotation. A bye yields zero BP and rotates once through each odd-sized roster. */
export function makeAmbidexPairs(ids:readonly string[],round:number):{pairs:AmbidexPair[];byeId:string|null}{
 if(!int(round,1,6)||new Set(ids).size!==ids.length)throw Error('色门轮转记录无效。');
 const byeId=ids.length%2?ids[(round-1)%ids.length]!:null,ring=ids.filter(id=>id!==byeId);
 for(let i=1;i<round;i++)if(ring.length>2)ring.splice(1,0,ring.pop()!);
 return {byeId,pairs:Array.from({length:ring.length/2},(_,i)=>({id:`${round}:${i}`,color:(['RED','GREEN','BLUE'] as const)[(i+round-1)%3]!,members:[ring[i]!,ring[ring.length-1-i]!] as [string,string]}))};
}
function prepareRound(s:AmbidexState):AmbidexState {
 const pairings=makeAmbidexPairs(s.seatOrder.filter(id=>s.activeIds.includes(id)),s.round),n:AmbidexState={...s,...pairings,statements:{},choices:{},status:'PLAYING'};
 for(const id of s.activeIds){const p=person(s,id);if(p.isHuman||id===pairings.byeId)continue;const r=createSeededRng(`${s.rngSeed}:ab-statement:${s.round}:${id}`)();n.statements[id]=r<p.personality.loyalty*.6?'PROMISE':r>.8?'WARN':'SILENT';}
 return n;
}
export function createAmbidex(ctx:MainMatchInitContext):AmbidexState {
 if(!validM3Players(ctx.players,[4,8])||ctx.players.filter(p=>p.isHuman).length>1||!Array.isArray(ctx.contracts)||!record(ctx.relationships)||!Array.isArray(ctx.socialSignals))throw Error('AB博弈需要4至8个有效编号与本局关系记录。');
 const rngSeed=ctx.rngSeed??0;if(!int(rngSeed,0,0xffffffff))throw Error('本局编号无效。');
 const players=copy(ctx.players).map(p=>({...p,tempChips:0,psyche:readPsyche(p.psyche,p)})),ids=players.map(p=>p.id),map=(value:number)=>Object.fromEntries(ids.map(id=>[id,value]));
 return prepareRound({players,relationships:copy(ctx.relationships),initialRelationships:copy(ctx.relationships),contracts:copy(ctx.contracts),socialSignals:copy(ctx.socialSignals),day:ctx.day,matchId:ctx.matchId,difficulty:ctx.difficulty??'pro',profileSnapshot:copy(ctx.profileSnapshot??{}),m2Enabled:ctx.m2Enabled??false,...(ctx.modifier?{modifier:copy(ctx.modifier)}:{}),gameId:'ambidex',rulesVersion:1,rngSeed,round:1,status:'PLAYING',seatOrder:shuffle(ids,createSeededRng(`${rngSeed}:ab-doors`)),activeIds:ids,pairs:[],byeId:null,bp:map(3),integrity:map(0),eliminatedAt:map(0),escapedIds:[],statements:{},choices:{},peeks:{},burnRounds:{},history:[],commands:[]});
}
export function ambidexOpponent(s:Pick<AmbidexState,'pairs'>,id:string):string|null{return s.pairs.find(p=>p.members.includes(id))?.members.find(n=>n!==id)??null;}
function demand(s:AmbidexState,id:string){if(s.status!=='PLAYING'||!s.activeIds.includes(id)||!ambidexOpponent(s,id))throw Error('当前不在隔离投票席；轮空不加BP。');}
export function setAmbidexStatement(s:AmbidexState,id:string,statement:AmbidexStatement):AmbidexState {
 demand(s,id);if(!['PROMISE','SILENT','WARN'].includes(statement)||s.statements[id]!==undefined||s.choices[id]!==undefined)throw Error('本轮只能表态一次，锁票后不可改口。');
 const n=copy(s);n.statements[id]=statement;n.commands.push({kind:'STATEMENT',actorId:id,statement});return n;
}
export function lockAmbidexChoice(s:AmbidexState,id:string,choice:AmbidexChoice):AmbidexState {
 demand(s,id);if(!validChoice(choice)||s.choices[id]!==undefined)throw Error('已锁定的AB暗选不能更改。');const n=copy(s);n.choices[id]=choice;n.commands.push({kind:'LOCK',actorId:id,choice});return n;
}
/** Decisions see public BP/pairings/history/statements and actor-local memory, never any current lock. */
export function buildAmbidexObservation(s:AmbidexState,id:string){
 const actor=person(s,id),opponentId=ambidexOpponent(s,id);return {actor:copy(actor),actorId:id,opponentId,difficulty:s.difficulty??'pro',round:s.round,bp:{...s.bp},integrity:{...s.integrity},activeIds:[...s.activeIds],pairs:copy(s.pairs),byeId:s.byeId,statements:{...s.statements},history:copy(s.history),allied:!!opponentId&&s.contracts.some(c=>!c.isBroken&&c.members.includes(id)&&c.members.includes(opponentId)),relationship:opponentId?copy(s.relationships[id]?.[opponentId]??{trust:0,grudge:0,contractIds:[]}):null};
}
export type AmbidexObservation=ReturnType<typeof buildAmbidexObservation>;
export function ambidexBetrayalChance(o:AmbidexObservation):number {
 const opponent=o.opponentId;if(!opponent)return 0;const p=o.actor.personality,policy=mentalPolicy(o.actor,{gameId:'ambidex',round:o.round,opponentId:opponent,leading:o.bp[o.actorId]!>=Math.max(...Object.values(o.bp))}),memory=mentalMemory(o.actor,opponent);
 if(policy?.collapse==='ALL_IN')return 1;if(policy?.collapse==='FOLLOW')return 0;
 let chance=.36+p.risk*.25-p.loyalty*.28-(o.relationship?.trust??0)/300+(o.relationship?.grudge??0)/180+memory.betrayal*.3-(o.allied ? .18 : 0);
 if(o.statements[opponent]==='PROMISE')chance-=.13;if(o.statements[opponent]==='WARN')chance+=.2;
 if(o.difficulty!=='rookie'){
  if(inAmbidexTrap(o.bp[opponent]!))return o.difficulty==='god'?1:.96;
  const prior=o.history.flatMap(h=>h.pairs).filter(pair=>pair.members.includes(opponent)),betrayals=prior.filter(pair=>pair.choices[pair.members.indexOf(opponent)]==='BETRAY').length;
  if(prior.length)chance+=(betrayals/prior.length-.4)*.55;
  if(inAmbidexTrap(o.bp[o.actorId]!))chance+=.16;
  if(o.bp[o.actorId]!<=2)chance+=.18;
 }
 if(o.difficulty==='god'){if(o.bp[opponent]===5)chance+=.14;if(o.round===6&&o.bp[o.actorId]!>o.bp[opponent]!)chance+=.12;}
 if(policy?.noFirstBetrayal&&!inAmbidexTrap(o.bp[opponent]!))chance=Math.min(chance,.05);

 return clamp(chance,.03,.97);
}
export function ambidexUtilityCandidates(o:AmbidexObservation):AiCandidate<AmbidexChoice>[] {
 if(!o.opponentId)throw Error('轮空没有投票。');const enemy=o.opponentId,prior=o.history.flatMap(h=>h.pairs).filter(pair=>pair.members.includes(enemy)),betray=prior.filter(pair=>pair.choices[pair.members.indexOf(enemy)]==='BETRAY').length;
 let hostile=(betray+1)/(prior.length+3)+(o.relationship?.grudge??0)/350-(o.relationship?.trust??0)/500;if(o.statements[enemy]==='WARN')hostile+=.2;if(o.statements[enemy]==='PROMISE')hostile-=.12;hostile=clamp(hostile,.04,.96);
 const policy=mentalPolicy(o.actor,{gameId:'ambidex',round:o.round,opponentId:enemy}),choices:AmbidexChoice[]=policy?.collapse==='ALL_IN'?['BETRAY']:policy?.collapse==='FOLLOW'||policy?.noFirstBetrayal&&!inAmbidexTrap(o.bp[enemy]!)?['ALLY']:['ALLY','BETRAY'];
 return choices.map(choice=>{let utility=0;for(const [their,p]of [['ALLY',1-hostile],['BETRAY',hostile]]as const){const [ownGain,theirGain]=ambidexPayoff(choice,their),after=o.bp[o.actorId]!+ownGain;utility+=p*(ownGain*4+(after>=9?35:0)-(after<=0?35:0)-(o.bp[enemy]!+theirGain>=9&&after<9?18:0));}if(choice==='ALLY'&&o.allied)utility+=3+o.actor.personality.loyalty*3;if(choice==='BETRAY'&&o.statements[o.actorId]==='PROMISE')utility-=4*o.actor.personality.loyalty;return {action:choice,baseScore:Math.max(0,15+utility),tags:choice==='ALLY'?['cooperate','defense']:['betray','retaliate','offense'],label:choice==='ALLY'?'履行互保':'阻断对手出线'};});
}
export function chooseAmbidexChoice(o:AmbidexObservation,rng:RandomSource):AmbidexChoice{if(o.actor.aiBrain?.enabled)return chooseUtilityAction({gameId:'ambidex',actor:o.actor,difficulty:o.difficulty,round:o.round},ambidexUtilityCandidates(o),rng);return rng()<ambidexBetrayalChance(o)?'BETRAY':'ALLY';}
function updateBetrayal(n:AmbidexState,actorId:string,victimId:string,promised:boolean){
 const victim=person(n,victimId),human=person(n,actorId).isHuman,edge=n.relationships[victimId]?.[actorId];
 if(edge)n.relationships[victimId]![actorId]={...edge,trust:clamp(edge.trust-(promised?32:20),-100,100),grudge:clamp(edge.grudge+(promised?36:25),0,100)};
 if(!victim.isHuman){const eventId=`${n.matchId}:ab:${n.round}:betray:${actorId}:${victimId}`,psyche=evolvePsyche(readPsyche(victim.psyche,victim),victim,{id:eventId,kind:'BETRAYED',day:n.day,round:n.round,gameId:'ambidex',gameName:'AB博弈',targetId:actorId,severity:promised?75:55});n.players=n.players.map(p=>p.id===victimId?{...p,psyche,emotion:'tilt',memory:{...p.memory,observedPlayerBetrayals:p.memory.observedPlayerBetrayals+(human?1:0),grudgeByTarget:{...p.memory.grudgeByTarget,[actorId]:clamp((p.memory.grudgeByTarget[actorId]??0)+(promised?36:25),0,100)}}}:p);}
}
export function resolveAmbidexRound(input:AmbidexState,humanChoice?:AmbidexChoice):AmbidexState {
 if(input.status!=='PLAYING')throw Error('本轮尚未进入隔离投票。');let s=input;const human=s.players.find(p=>p.isHuman);
 if(humanChoice!==undefined){if(!human)throw Error('本场没有本人席位。');s=lockAmbidexChoice(s,human.id,humanChoice);}
 if(human&&s.activeIds.includes(human.id)&&human.id!==s.byeId&&!s.choices[human.id])throw Error('先锁定你的合作或背叛暗选。');
 for(const id of s.activeIds.filter(id=>id!==s.byeId&&!s.choices[id])){const o=buildAmbidexObservation(s,id);s=lockAmbidexChoice(s,id,chooseAmbidexChoice(o,createSeededRng(`${s.rngSeed}:ab-choice:${s.round}:${id}`)));}
 const n=copy(s),before={...s.bp},gains=Object.fromEntries(s.players.map(p=>[p.id,0])),breaches:AmbidexBreach[]=[];
 const pairs:AmbidexPairResult[]=s.pairs.map(pair=>{const [a,b]=pair.members,choices:[AmbidexChoice,AmbidexChoice]=[s.choices[a]!,s.choices[b]!],delta=ambidexPayoff(...choices);gains[a]=delta[0];gains[b]=delta[1];
  for(let i=0;i<2;i++){const id=pair.members[i]!,other=pair.members[1-i]!,choice=choices[i]!;n.bp[id]!+=delta[i]!;if(choice==='ALLY')n.integrity[id]!++;else if(s.statements[id]==='PROMISE')n.integrity[id]!--;
   if(choice==='BETRAY'&&choices[1-i]==='ALLY'){const promised=s.statements[id]==='PROMISE';breaches.push({actorId:id,victimId:other,round:s.round,promised});updateBetrayal(n,id,other,promised);}}
  return {...copy(pair),choices,gains:delta,rule:choices[0]==='ALLY'&&choices[1]==='ALLY'?'MUTUAL_ALLY':choices[0]==='BETRAY'&&choices[1]==='BETRAY'?'MUTUAL_BETRAY':'ONE_BETRAY'};});
 const eliminatedIds=s.activeIds.filter(id=>n.bp[id]!<=0);for(const id of eliminatedIds)n.eliminatedAt[id]=s.round;n.activeIds=n.activeIds.filter(id=>!eliminatedIds.includes(id));n.escapedIds=n.activeIds.filter(id=>n.bp[id]!>=9);
 n.history.push({round:s.round,pairs,byeId:s.byeId,before,bp:{...n.bp},gains,escapedIds:[...n.escapedIds],eliminatedIds,breaches,integrity:{...n.integrity}});
 if(n.loopholes)n.loopholes={...n.loopholes,uses:n.loopholes.uses.map(u=>u.round===s.round?{...u,fulfilled:pairs.some(p=>p.members.includes(u.humanId)&&p.choices[p.members.indexOf(u.humanId)]==='BETRAY'),benefit:before[u.humanId]===5&&gains[u.humanId]===3}:u)};
 n.status=n.escapedIds.length||s.round===6||n.activeIds.length<=1?'FINISHED':'ROUND_RESULT';n.commands.push({kind:'SETTLE'});return n;
}
export function advanceAmbidexRound(s:AmbidexState):AmbidexState {if(s.status!=='ROUND_RESULT'||s.round>=6)throw Error('本轮尚未揭晓或逃生门已经关闭。');const n=prepareRound({...copy(s),round:s.round+1});n.commands.push({kind:'ADVANCE'});return n;}
export function canScanAmbidex(s:AmbidexState,id:string){return s.status==='PLAYING'&&s.activeIds.includes(id)&&!!ambidexOpponent(s,id)&&s.choices[id]===undefined&&!!s.players.find(p=>p.id===id)?.pieces.length&&!s.modifier?.disablePieceBurn&&!s.burnRounds[id]?.includes(s.round);}
export function burnAmbidexScan(s:AmbidexState,id:string):AmbidexState {
 if(!canScanAmbidex(s,id))throw Error('扫描不可用：本轮已扫描、票已锁定、轮空或匹斯不足。');const targetId=ambidexOpponent(s,id)!,target=person(s,targetId),chance=ambidexBetrayalChance(buildAmbidexObservation(s,targetId)),n=copy(s);n.peeks[id]={round:s.round,targetId,risk:chance<.35?'COOPERATIVE':chance<.7?'WAVERING':'BETRAYAL_RISK',trap:inAmbidexTrap(s.bp[id]!)};n.burnRounds[id]=[...(s.burnRounds[id]??[]),s.round];n.players=n.players.map(p=>p.id===id?{...p,pieces:p.pieces.slice(1)}:p);n.commands.push({kind:'PEEK',actorId:id,targetPsyche:readPsyche(target.psyche,target),targetRelation:copy(s.relationships[targetId]?.[id]??null)});return n;
}
export function canPlanAmbidexTrap(s:AmbidexState,id:string){return s.status==='PLAYING'&&!!s.players.find(p=>p.id===id)?.isHuman&&!!ambidexOpponent(s,id)&&s.bp[id]===5&&s.choices[id]===undefined&&(s.statements[id]===undefined||s.statements[id]==='PROMISE')&&!s.loopholes?.uses.some(u=>u.round===s.round);}
export function planAmbidexTrap(s:AmbidexState,id:string):AmbidexState {if(!canPlanAmbidexTrap(s,id))throw Error('仅在5BP、尚未锁票且未警告背叛时可登记。');const n=copy(s.statements[id]===undefined?setAmbidexStatement(s,id,'PROMISE'):s);n.loopholes={version:1,uses:[...(n.loopholes?.uses??[]),{gameId:'ambidex',round:s.round,humanId:id,targetId:ambidexOpponent(s,id)!,accepted:true}]};n.commands.push({kind:'PLAN',actorId:id});return n;}
export function getAmbidexPublicView(s:AmbidexState,id='human'){
 const opponentId=ambidexOpponent(s,id),own=s.choices[id],peek=s.peeks[id];return {gameId:s.gameId,round:s.round,status:s.status,actors:s.players.map(p=>({id:p.id,name:p.name,codename:p.codename,bp:s.bp[p.id]!,integrity:s.integrity[p.id]!,active:s.activeIds.includes(p.id),trap:inAmbidexTrap(s.bp[p.id]!)})),pairs:copy(s.pairs),byeId:s.byeId,opponentId,ownChoice:own??null,ownStatement:s.statements[id]??null,statements:{...s.statements},peek:peek?.round===s.round?{targetId:peek.targetId,risk:peek.risk,trap:peek.trap}:null,history:copy(s.history),escapedIds:[...s.escapedIds],planned:!!s.loopholes?.uses.some(u=>u.round===s.round&&u.humanId===id)};
}
export function getAmbidexLedger(s:AmbidexState,_id='human'):LedgerFrame{return {gameId:s.gameId,matchId:s.matchId,round:s.round,actors:s.players.map(p=>({id:p.id,name:p.name})),events:s.history.flatMap(h=>[...h.pairs.flatMap(pair=>pair.members.map((id,i)=>({id:`ab:${h.round}:${id}:choice`,actorId:id,round:h.round,kind:pair.choices[i]==='ALLY'?'cooperate' as const:'plunder' as const,value:h.gains[id]!,label:pair.choices[i]==='ALLY'?'公开合作':'公开背叛'}))),...s.players.map(p=>({id:`ab:${h.round}:${p.id}:bp`,actorId:p.id,round:h.round,kind:'chips' as const,value:h.bp[p.id]!,label:h.byeId===p.id?'轮空，BP不变':'公开手环BP'}))])};}
export function getAmbidexResult(s:AmbidexState):MainMatchResult {
 if(s.status!=='FINISHED')throw Error('AB投票尚未结束。');const rankingIds=[...s.players].sort((a,b)=>Number(s.escapedIds.includes(b.id))-Number(s.escapedIds.includes(a.id))||Number(s.activeIds.includes(b.id))-Number(s.activeIds.includes(a.id))||s.eliminatedAt[b.id]!-s.eliminatedAt[a.id]!||s.bp[b.id]!-s.bp[a.id]!||s.integrity[b.id]!-s.integrity[a.id]!||a.codename.localeCompare(b.codename)||a.id.localeCompare(b.id)).map(p=>p.id),human=s.players.find(p=>p.isHuman)?.id??'',pairs=s.history.flatMap(h=>h.pairs).filter(p=>p.members.includes(human)),betrayals=s.history.flatMap(h=>h.breaches),ownBetrayals=betrayals.filter(b=>b.actorId===human);
 return {gameId:s.gameId,matchId:s.matchId,rankingIds,winnerIds:[rankingIds[0]!],loserId:rankingIds.at(-1)!,detainedPlayerId:rankingIds.at(-2),pieceRewards:{},breaches:s.contracts.flatMap(c=>betrayals.filter(b=>c.members.includes(b.actorId)&&c.members.includes(b.victimId)).map(b=>({contractId:c.id,betrayerId:b.actorId,round:b.round}))),playerStatsDelta:{bluffsAttempted:s.history.filter(h=>h.breaches.some(b=>b.actorId===human&&b.promised)).length,bluffsCaught:0,betrayalsCommitted:ownBetrayals.length,piecesBurned:s.burnRounds[human]?.length??0},profileDelta:{abRounds:s.history.length,abAlly:pairs.filter(p=>p.choices[p.members.indexOf(human)]==='ALLY').length,abBetray:pairs.filter(p=>p.choices[p.members.indexOf(human)]==='BETRAY').length,abPromisedBetrayals:ownBetrayals.filter(b=>b.promised).length,abEscapes:Number(s.escapedIds.includes(human)),abScans:s.burnRounds[human]?.length??0},summaryLog:s.history.flatMap(h=>h.pairs.map(p=>`第${h.round}轮：${p.members.map(id=>person(s,id).name).join(' / ')}，${p.rule==='MUTUAL_ALLY'?'双方合作各+2BP':p.rule==='MUTUAL_BETRAY'?'双方背叛各0BP':'单方背叛+3BP，合作者−2BP'}。`))};
}
export function getAmbidexRecap(runtime:PluginRuntimeSnapshot,_players:readonly Player[],viewer='human'):RoundRecap|null {
 const s=runtime.state as AmbidexState,h=s.history.at(-1);if(!h)return null;const pair=h.pairs.find(p=>p.members.includes(viewer)),best=Math.max(...Object.values(h.gains)),winners=h.escapedIds.length?h.escapedIds:s.players.filter(p=>h.gains[p.id]===best&&best>0).map(p=>p.id),rows=s.players.map(p=>highlight(p.id,p.name,h.gains[p.id]!,h.bp[p.id]!,'BP',winners.includes(p.id))),own=rows.find(p=>p.actorId===viewer);
 const reasons={MUTUAL_ALLY:'双方合作，各+2BP',MUTUAL_BETRAY:'双方背叛，各0BP',ONE_BETRAY:'单方背叛：背叛方+3BP，合作方−2BP'};
 return {id:recapId(runtime,h.round),gameId:s.gameId,round:h.round,roundLabel:`第 ${h.round} 轮AB结算`,winnerTitle:h.escapedIds.length?`${h.escapedIds.map(id=>person(s,id).name).join('、')} 开启9号门`:winners.length?`${winners.map(id=>person(s,id).name).join('、')} 本轮获益`:'本轮相互封锁，BP未增',reasonSummary:pair?reasons[pair.rule]:h.byeId===viewer?'本轮轮空，0BP变动，不获得合作奖励':'本轮未进入投票室，BP保持原值',playerDelta:own?.text??'±0 BP',highlights:prioritizeHighlights(rows,viewer,rows.length),mode:'popup',details:[...h.pairs.map(p=>`${p.members.map((id,i)=>`${person(s,id).name} ${p.choices[i]==='ALLY'?'合作':'背叛'}`).join(' / ')}：${reasons[p.rule]}`),...(h.byeId?[`${person(s,h.byeId).name}轮空，0BP`]:[]),...(h.eliminatedIds.length?[`${h.eliminatedIds.map(id=>person(s,id).name).join('、')}手环≤0，本场退席`]:[]),...(h.escapedIds.length?['同轮全部色门结算完毕，达9BP者按BP、历史诚信排定逃生顺序。']:[])]};
}
function replayAmbidex(s:AmbidexState):boolean {
 let r=createAmbidex({...s,relationships:s.initialRelationships,players:s.players.map(p=>({...p,pieces:[{id:'audit',source:'TRADE',glyphId:'NONE',isFlipped:false,rotation:0}]}))});if(s.commands.length>300)return false;
 for(const c of s.commands){if(c.kind==='STATEMENT')r=setAmbidexStatement(r,c.actorId,c.statement);else if(c.kind==='LOCK')r=lockAmbidexChoice(r,c.actorId,c.choice);else if(c.kind==='SETTLE')r=resolveAmbidexRound(r);else if(c.kind==='ADVANCE')r=advanceAmbidexRound(r);else if(c.kind==='PLAN')r=planAmbidexTrap(r,c.actorId);else if(c.kind==='PEEK'){const target=ambidexOpponent(r,c.actorId);if(!target||!record(c.targetPsyche)||c.targetRelation!==null&&!validRelation(c.targetRelation))return false;r.players=r.players.map(p=>({...p,...(p.id===target?{psyche:readPsyche(c.targetPsyche,p)}:{}),pieces:[{id:'audit',source:'TRADE',glyphId:'NONE',isFlipped:false,rotation:0}]}));if(c.targetRelation)r.relationships[target]={...r.relationships[target],[c.actorId]:copy(c.targetRelation)};else if(r.relationships[target])delete r.relationships[target]![c.actorId];r=burnAmbidexScan(r,c.actorId);}else return false;}
 // The shared psychology host legitimately rewrites bounded relationship edges
 // between actions. BP, pairings, sealed locks and paid scan receipts still replay exactly.
 const fields=['round','status','seatOrder','activeIds','pairs','byeId','bp','integrity','eliminatedAt','escapedIds','statements','choices','burnRounds','history','peeks'] as const,plans=(v:AmbidexState)=>(v.loopholes?.uses??[]).map(u=>({gameId:u.gameId,round:u.round,humanId:u.humanId,targetId:u.targetId,accepted:u.accepted,fulfilled:u.fulfilled,benefit:u.benefit}));
 return fields.every(k=>JSON.stringify(r[k])===JSON.stringify(s[k]))&&JSON.stringify(plans(r))===JSON.stringify(plans(s));
}
export function validateAmbidexRuntime(value:unknown,players?:readonly Player[],matchId?:string):value is AmbidexState {
 try{if(!record(value))return false;const s=value as unknown as AmbidexState;if(s.gameId!=='ambidex'||s.rulesVersion!==1||!validM3Players(s.players,[4,8],players)||s.players.filter(p=>p.isHuman).length>1||typeof s.matchId!=='string'||matchId&&s.matchId!==matchId||!int(s.day,1,100)||!int(s.rngSeed,0,0xffffffff)||!int(s.round,1,6)||!Array.isArray(s.commands)||!Array.isArray(s.contracts)||!record(s.relationships)||!record(s.initialRelationships)||!Array.isArray(s.socialSignals)||!record(s.peeks)||!['rookie','pro','god'].includes(s.difficulty??'pro')||Object.values(s.relationships).some(row=>!record(row)||Object.values(row).some(edge=>!validRelation(edge))))return false;return replayAmbidex(s);}catch{return false;}
}
function validRelation(value:unknown):value is Relationship{return record(value)&&typeof value.trust==='number'&&Number.isFinite(value.trust)&&value.trust>=-100&&value.trust<=100&&typeof value.grudge==='number'&&Number.isFinite(value.grudge)&&value.grudge>=0&&value.grudge<=100&&Array.isArray(value.contractIds)&&value.contractIds.every(id=>typeof id==='string');}

