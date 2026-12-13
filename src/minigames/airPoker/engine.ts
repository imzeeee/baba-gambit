import {chefResourceMap} from '../../season/chefModifiers';
import {resolveIsmctsAction} from '../../ai/ismcts/resolve';
import {airPokerIsmcts} from '../../ai/ismcts/games/airPoker';
import {selectLegacyUtility} from '../../ai/kernel/legacy';
import type {DeathMatchInitContext,PluginRuntimeSnapshot} from '../../v2/pluginTypes';
import type {Player} from '../../types/game';
import type {MinigameResult} from '../../types/minigame';
import type {LedgerFrame} from '../../v3/ledger';
import type {LoopholeRuntime} from '../../v3/intrigue/loopholeTypes';
import {record,validM3Players} from '../../m3/validation';
import {createSeededRng,type RandomSource} from '../../utils/rng';
import {mentalPolicy} from '../../v3/psychology/decision';
import {highlight,prioritizeHighlights,recapId,type RoundRecap} from '../../v341/recapTypes';
import {AIR_PACK,airSum,airCardName,rankAirHand,airCombinations,airSafeSelection,airHighestCategory} from './geometry';
export {AIR_PACK,airSum,airCardName,rankAirHand,airCombinations,airSafeSelection,canCompleteAir} from './geometry';
type Phase='METAL'|'BETTING'|'ASSEMBLE'|'ROUND_RESULT'|'FINISHED';
export interface AirMetal {id:number;sum:number}
export interface AirEvent {round:number;winnerId:string|null;foldedId:string|null;metals:Record<string,number|null>;hands:Record<string,number[]>|null;ranks:Record<string,string>;pot:number;calamity:boolean;penalty:number;penaltyDue:number;before:Record<string,number>;after:Record<string,number>;contributions:Record<string,number>;reason:string;suffocated:string[]}
export type AirCommand={kind:'METAL';actorId:string;metal:number}|{kind:'BET';actorId:string;action:'CHECK'|'CALL'|'RAISE'|'FOLD';raise:number}|{kind:'HAND';actorId:string;cards:number[]}|{kind:'NEXT'}|{kind:'PEEK';actorId:string}|{kind:'PLAN';actorId:string};
export interface AirState {
 gameId:'airPoker';rulesVersion:1;players:Player[];contracts:DeathMatchInitContext['contracts'];day:number;matchId:string;rngSeed:number;difficulty:'rookie'|'pro'|'god';modifier?:DeathMatchInitContext['modifier'];
 status:Phase;round:number;turn:string;priorityId:string;firstId:string;bios:Record<string,number>;wins:Record<string,number>;pools:Record<string,number[]>;metals:Record<string,AirMetal[]>;selected:Record<string,number>;hands:Record<string,number[]>;roundBefore:Record<string,number>;contributions:Record<string,number>;bets:Record<string,number>;pot:number;checks:number;winnerId:string|null;history:AirEvent[];peekRounds:Record<string,number[]>;peeked:Record<string,string>;commands:AirCommand[];loopholes?:LoopholeRuntime;
}
const copy=<T,>(v:T):T=>structuredClone(v),integer=(n:unknown,a:number,b:number):n is number=>Number.isInteger(n)&&Number(n)>=a&&Number(n)<=b;
const opponent=(s:Pick<AirState,'players'>,id:string)=>s.players.find(p=>p.id!==id)!.id;
const ids=(s:Pick<AirState,'players'>)=>s.players.map(p=>p.id);
const map=<T,>(players:readonly Player[],fn:(id:string)=>T)=>Object.fromEntries(players.map(p=>[p.id,fn(p.id)]));
const assertActor=(s:AirState,id:string,phase:Phase)=>{if(s.status!==phase||s.turn!==id)throw Error('不是本席当前操作窗口。');};
const futureTargets=(s:AirState,id:string)=>s.metals[id]!.filter(m=>m.id!==s.selected[id]).map(m=>m.sum);
export const selectedAirTarget=(s:AirState,id:string)=>s.metals[id]?.find(m=>m.id===s.selected[id])?.sum??null;
export function publicAirPool(s:Pick<AirState,'history'>,id:string){const used=s.history.flatMap(h=>h.hands?.[id]??[]);return AIR_PACK.filter(c=>!used.includes(c));}
function finishAir(s:AirState){s.status='FINISHED';s.turn='';const [a,b]=ids(s),deadA=s.bios[a!]!<=0,deadB=s.bios[b!]!<=0;s.winnerId=deadA!==deadB?(deadA?b!:a!):s.bios[a!]!==s.bios[b!]?(s.bios[a!]!>s.bios[b!]!?a!:b!):s.wins[a!]!==s.wins[b!]?(s.wins[a!]!>s.wins[b!]!?a!:b!):s.priorityId;}
function settleAir(s:AirState,winnerId:string|null,foldedId:string|null,reason:string,hands:Record<string,number[]>|null=null){
 const seats=ids(s),pot=s.pot,ranks=hands?Object.fromEntries(seats.map(id=>[id,rankAirHand(hands[id]!).name])):{},calamity=!!hands&&hands[seats[0]!]!.some(c=>hands[seats[1]!]!.includes(c));
 if(winnerId){s.bios[winnerId]!+=pot;s.wins[winnerId]!++;}else for(const id of seats)s.bios[id]!+=pot/2;
 let penalty=0,penaltyDue=0;if(calamity&&winnerId){const loser=opponent(s,winnerId);penaltyDue=s.contributions[loser]!;penalty=Math.min(s.bios[loser]!,penaltyDue);s.bios[loser]!-=penalty;s.bios[winnerId]!+=penalty;}
 const metals=map(s.players,id=>selectedAirTarget(s,id));
 if(hands)for(const id of seats)s.pools[id]=s.pools[id]!.filter(c=>!hands[id]!.includes(c));
 for(const id of seats)s.metals[id]=s.metals[id]!.filter(m=>m.id!==s.selected[id]);
 s.history.push({round:s.round,winnerId,foldedId,metals,hands:hands?copy(hands):null,ranks,pot,calamity,penalty,penaltyDue,before:{...s.roundBefore},after:{...s.bios},contributions:{...s.contributions},reason,suffocated:seats.filter(id=>s.bios[id]!<=0)});
 s.pot=0;s.turn='';s.status='ROUND_RESULT';
 if(s.loopholes)s.loopholes={version:1,uses:s.loopholes.uses.map(u=>{const benefited=!!hands&&winnerId===u.humanId&&calamity&&penalty>0;return {...u,...(s.round===u.round?{fulfilled:benefited,benefit:benefited}:{})};})};
 if(s.round===5||seats.some(id=>s.bios[id]!<=0))finishAir(s);
}
function startAirRound(s:AirState){s.roundBefore={...s.bios};s.selected={};s.hands={};s.bets=map(s.players,()=>0);s.contributions=map(s.players,()=>0);s.pot=0;s.checks=0;s.peeked={};
 for(const id of ids(s)){s.bios[id]=Math.max(0,s.bios[id]!-1);const ante=Math.min(s.round,s.bios[id]!);s.bios[id]!-=ante;s.contributions[id]=ante;s.pot+=ante;}
 if(ids(s).some(id=>s.bios[id]!<=0)){const live=ids(s).filter(id=>s.bios[id]!>0);settleAir(s,live[0]??s.priorityId,null,'呼吸与递增底注后氧量归零，立即窒息终裁');return;}
 s.status='METAL';s.turn=s.players.find(p=>!p.isHuman)!.id;
}
export function createAirPoker(ctx:DeathMatchInitContext):AirState{
 if(!validM3Players(ctx.players,2)||ctx.players.filter(p=>p.isHuman).length>1||!integer(ctx.rngSeed??0,0,0xffffffff)||!Array.isArray(ctx.contracts))throw Error('空气扑克需要两席、有效局号与盟约记录。');const players=copy(ctx.players).sort((a,b)=>Number(b.isHuman)-Number(a.isHuman)),seed=ctx.rngSeed??0,priorityId=players[createSeededRng(`${seed}:air:priority`)()<.5?0:1]!.id,firstId=players[createSeededRng(`${seed}:air:first`)()<.5?0:1]!.id;
 const metals=map(players,id=>{const deck=[...AIR_PACK],rng=createSeededRng(`${seed}:air:metal:${id}`);for(let i=deck.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[deck[i],deck[j]]=[deck[j]!,deck[i]!];}return Array.from({length:5},(_,i)=>({id:i,sum:airSum(deck.slice(i*5,i*5+5))}));});
 const s:AirState={gameId:'airPoker',rulesVersion:1,players,contracts:copy(ctx.contracts),day:ctx.day,matchId:ctx.matchId,rngSeed:seed,difficulty:ctx.difficulty??'pro',...(ctx.modifier?{modifier:copy(ctx.modifier)}:{}),status:'METAL',round:1,turn:'',priorityId,firstId,bios:chefResourceMap(players,25,12),wins:map(players,()=>0),pools:map(players,()=>[...AIR_PACK]),metals,selected:{},hands:{},roundBefore:{},contributions:{},bets:{},pot:0,checks:0,winnerId:null,history:[],peekRounds:{},peeked:{},commands:[]};startAirRound(s);return s;
}
export function sealAirMetal(s:AirState,id:string,metal:number):AirState{assertActor(s,id,'METAL');if(s.selected[id]!==undefined||!s.metals[id]?.some(m=>m.id===metal))throw Error('须锁定一枚尚未消耗的金属牌。');const n=copy(s);n.selected[id]=metal;n.commands.push({kind:'METAL',actorId:id,metal});const waiting=n.players.find(p=>n.selected[p.id]===undefined);if(waiting)n.turn=waiting.id;else{n.status='BETTING';n.turn=n.round%2?n.firstId:opponent(n,n.firstId);}return n;}
export const airOwed=(s:AirState,id:string)=>Math.max(...Object.values(s.bets))-s.bets[id]!;
export const airRaiseCap=(s:AirState)=>Math.max(1,Math.ceil(s.pot/2));
export function betAir(s:AirState,id:string,action:'CHECK'|'CALL'|'RAISE'|'FOLD',raise=0):AirState{
 assertActor(s,id,'BETTING');const owed=airOwed(s,id);if(!['CHECK','CALL','RAISE','FOLD'].includes(action)||action==='CHECK'&&owed>0||action==='RAISE'&&(!integer(raise,1,airRaiseCap(s))||owed+raise>s.bios[id]!)||action==='CALL'&&owed>s.bios[id]!)throw Error('须按差额跟注；加注不超过当前底池一半且不得透支氧量。');
 const n=copy(s);n.commands.push({kind:'BET',actorId:id,action,raise:action==='RAISE'?raise:0});if(action==='FOLD'){settleAir(n,opponent(n,id),id,'弃牌止损；双方金属牌消耗，实体扑克牌不消耗');return n;}
 const paid=action==='RAISE'?owed+raise:action==='CALL'?owed:0;n.bios[id]!-=paid;n.bets[id]!+=paid;n.contributions[id]!+=paid;n.pot+=paid;
 if(n.bios[id]===0){settleAir(n,opponent(n,id),id,'投入最后一口氧气，立即窒息');return n;}
 const closes=action==='CALL'&&owed>0||action!=='RAISE'&&n.checks===1;
 if(closes){n.status='ASSEMBLE';n.turn=n.players.find(p=>!p.isHuman)!.id;}else{n.checks=action==='RAISE'?0:n.checks+1;n.turn=opponent(n,id);}return n;
}
export function sealAirHand(s:AirState,id:string,cards:number[]):AirState{
 assertActor(s,id,'ASSEMBLE');const target=selectedAirTarget(s,id);if(target===null||cards.length!==5||new Set(cards).size!==5||cards.some(c=>!s.pools[id]!.includes(c))||airSum(cards)!==target)throw Error(`须用五张未消耗牌凑出金属和值 ${target}。`);
 if(!airSafeSelection(s.pools[id]!,cards,target,futureTargets(s,id)))throw Error(`该组合会耗尽关键高低点数，导致剩余金属牌 [${futureTargets(s,id).join('、')}] 无法凑出合法五牌，请替换点数或使用备选组合。`);
 const n=copy(s);n.hands[id]=[...cards];n.commands.push({kind:'HAND',actorId:id,cards:[...cards]});const waiting=n.players.find(p=>!n.hands[p.id]);if(waiting){n.turn=waiting.id;return n;}
 const [a,b]=ids(n),rankA=rankAirHand(n.hands[a!]!),rankB=rankAirHand(n.hands[b!]!),winner=rankA.score===rankB.score?null:rankA.score>rankB.score?a!:b!;settleAir(n,winner,null,`${rankA.name} 对 ${rankB.name}${winner?'，按牌型与逐级踢脚判胜':'，完全同级平分底池'}`,n.hands);return n;
}
export function advanceAir(s:AirState):AirState{if(s.status!=='ROUND_RESULT')throw Error('当前不是轮间窗口。');const n=copy(s);n.round++;n.commands.push({kind:'NEXT'});startAirRound(n);return n;}
export function canPeekAir(s:AirState,id:string){return s.status==='BETTING'&&s.turn===id&&!s.modifier?.disablePieceBurn&&!!s.players.find(p=>p.id===id)?.pieces.length&&!s.peekRounds[id]?.includes(s.round);}
export function burnAirCategory(s:AirState,id:string):AirState{if(!canPeekAir(s,id))throw Error('仅下注轮本人行动前可查一次理论牌型；未收费。');const enemy=opponent(s,id),target=selectedAirTarget(s,enemy);if(target===null)throw Error('双方金属牌尚未同时公开。');const n=copy(s);n.peeked[id]=airHighestCategory(publicAirPool(s,enemy),target);n.players=n.players.map(p=>p.id===id?{...p,pieces:p.pieces.slice(1)}:p);n.peekRounds[id]=[...(n.peekRounds[id]??[]),n.round];n.commands.push({kind:'PEEK',actorId:id});return n;}
export function planAirCalamity(s:AirState,id:string):AirState{if(!['BETTING','ASSEMBLE'].includes(s.status)||s.turn!==id||s.loopholes?.uses.some(u=>u.humanId===id&&u.round===s.round))throw Error('本轮只能登记一次同源灾难反制。');return {...s,commands:[...s.commands,{kind:'PLAN',actorId:id}],loopholes:{version:1,uses:[...(s.loopholes?.uses??[]),{gameId:'airPoker',round:s.round,humanId:id,accepted:true}]}};}
export function buildAirObservation(s:AirState,id:string){const enemy=opponent(s,id),visible=s.status!=='METAL';return {actor:copy(s.players.find(p=>p.id===id)!),actorId:id,enemyId:enemy,status:s.status,round:s.round,turn:s.turn,difficulty:s.difficulty,bios:{...s.bios},wins:{...s.wins},pot:s.pot,owed:s.status==='BETTING'?airOwed(s,id):0,raiseCap:airRaiseCap(s),pool:[...s.pools[id]!],metals:copy(s.metals[id]!),ownTarget:selectedAirTarget(s,id),enemyTarget:visible?selectedAirTarget(s,enemy):null,enemyPool:publicAirPool(s,enemy),history:copy(s.history),enemyMetals:copy(s.metals[enemy]!),ownMetalId:s.selected[id]??null,firstId:s.firstId,bets:{...s.bets},contributions:{...s.contributions},checks:s.checks};}
export type AirDecision={kind:'METAL';metal:number}|{kind:'BET';action:'CHECK'|'CALL'|'RAISE'|'FOLD';raise?:number}|{kind:'HAND';cards:number[]};
export function chooseAirDecisionLegacyV40(o:ReturnType<typeof buildAirObservation>,rng:RandomSource=()=>.5):AirDecision{
 if(o.turn!==o.actorId)throw Error('尚未轮到本席。');const policy=mentalPolicy(o.actor,{gameId:'airPoker',round:o.round});
 if(o.status==='METAL'){const candidates=o.metals.map(m=>{const future=o.metals.filter(n=>n.id!==m.id).map(n=>n.sum),cards=airCombinations(o.pool,m.sum,future)[0];return {m,cards,score:cards?rankAirHand(cards).score:-1};}).filter(r=>r.cards);if(!candidates.length)throw Error('无可保全余轮的金属牌。');candidates.sort((a,b)=>b.score-a.score);return {kind:'METAL',metal:candidates[Math.floor(rng()*(o.difficulty==='rookie'?candidates.length:Math.min(2,candidates.length)))]!.m.id};}
 if(o.status==='ASSEMBLE'){
  // Equal-sum metal tokens are distinct; subtract exactly one current token.
  let removed=false;const future=o.metals.filter(m=>{if(!removed&&m.sum===o.ownTarget){removed=true;return false;}return true;}).map(m=>m.sum),predicted=o.difficulty==='rookie'||o.enemyTarget===null?[]:airCombinations(o.enemyPool,o.enemyTarget)[0]??[],legal=airCombinations(o.pool,o.ownTarget!,future,predicted);
  if(!legal.length)throw Error('无可保全余轮的五牌。');return {kind:'HAND',cards:legal[Math.floor(rng()*Math.min(o.difficulty==='rookie'?8:o.difficulty==='pro'?3:1,legal.length))]!};}
 if(o.status!=='BETTING')throw Error('当前没有出牌动作。');
 const own=o.ownTarget===null?null:airCombinations(o.pool,o.ownTarget,[])[0],strength=own?rankAirHand(own).category:0,low=o.bios[o.actorId]!<=o.owed+2,aggressive=policy?.collapse==='ALL_IN'||strength>=4||rng()<o.actor.personality.risk*.16;
 if(o.owed>0&&(low||policy?.collapse==='FOLLOW'&&strength<2))return {kind:'BET',action:'FOLD'};
 if(aggressive&&o.bios[o.actorId]!>o.owed+2&&rng()<.35)return {kind:'BET',action:'RAISE',raise:Math.min(o.raiseCap,Math.max(1,Math.floor(o.bios[o.actorId]!*.1)),o.bios[o.actorId]!-o.owed-1)};
 return {kind:'BET',action:o.owed?'CALL':'CHECK'};
}
export function applyAirDecision(s:AirState,id:string,d:AirDecision){return d.kind==='METAL'?sealAirMetal(s,id,d.metal):d.kind==='HAND'?sealAirHand(s,id,d.cards):betAir(s,id,d.action,d.raise??0);}
export function getAirPublicView(s:AirState,viewer=s.players.find(p=>p.isHuman)?.id??s.players[0]!.id){const o=buildAirObservation(s,viewer),enemy=opponent(s,viewer);return {gameId:s.gameId,status:s.status,round:s.round,turn:s.turn,priorityId:s.priorityId,winnerId:s.winnerId,pot:s.pot,owed:o.owed,raiseCap:o.raiseCap,actors:s.players.map(p=>({id:p.id,name:p.name,bios:s.bios[p.id]!,wins:s.wins[p.id]!,metals:copy(s.metals[p.id]!),selected:s.status==='METAL'?(p.id===viewer?s.selected[p.id]??null:null):s.selected[p.id]??null,target:s.status==='METAL'?(p.id===viewer?selectedAirTarget(s,p.id):null):selectedAirTarget(s,p.id)})),pool:[...o.pool],ownTarget:o.ownTarget,future:futureTargets(s,viewer),enemyPublicPool:publicAirPool(s,enemy),peek:o.status==='BETTING'?s.peeked[viewer]??null:null,planned:!!s.loopholes?.uses.some(u=>u.humanId===viewer&&u.round===s.round),last:s.history.at(-1)?copy(s.history.at(-1)!):null};}
export function getAirLedger(s:AirState):LedgerFrame{return {gameId:s.gameId,matchId:s.matchId,round:s.round,actors:s.players.map(p=>({id:p.id,name:p.name})),events:s.history.flatMap(h=>[
 ...s.players.map(p=>({id:`air:${h.round}:${p.id}`,actorId:p.id,round:h.round,kind:'chips' as const,value:h.after[p.id]!-h.before[p.id]!,label:'公开氧量净变动'})),
 ...s.players.map(p=>({id:`air:${h.round}:${p.id}:action`,actorId:p.id,round:h.round,kind:h.foldedId===p.id?'fold' as const:'bet' as const,value:h.contributions[p.id]!,max:Math.max(1,h.before[p.id]!),label:h.foldedId===p.id?'公开弃牌止损':'本轮公开投入'}))
 ])};}
export function getAirRecap(runtime:PluginRuntimeSnapshot,players:readonly Player[],viewer='human'):RoundRecap|null{const s=runtime.state as AirState,h=s.history.at(-1);if(!h)return null;const name=(id:string)=>players.find(p=>p.id===id)?.name??'该席',rows=s.players.map(p=>highlight(p.id,p.name,h.after[p.id]!-h.before[p.id]!,h.after[p.id]!,'氧量',h.winnerId===p.id));return {id:recapId(runtime,h.round),gameId:s.gameId,round:h.round,roundLabel:`第${h.round}轮氧量结算`,winnerTitle:h.winnerId?`${name(h.winnerId)} 收下底池`:'双方平分底池',reasonSummary:h.reason+(h.calamity?`；同源灾难，败方追加${h.penalty}氧量`:'')+(h.suffocated.length?'；氧量归零终裁':''),playerDelta:rows.find(r=>r.actorId===viewer)!.text,highlights:prioritizeHighlights(rows,viewer),mode:'popup',details:[`底池 ${h.pot}；每席先呼吸消耗1，再缴第${h.round}轮底注。`,...s.players.map(p=>`${p.name}：金属和值 ${h.metals[p.id]??'未亮'}${h.hands?'｜'+h.hands[p.id]!.map(airCardName).join(' ')+'｜'+h.ranks[p.id]: '｜未摊牌，实体牌保留'}`),h.calamity?`重复实体牌引发灾难；败方本轮已投${h.penaltyDue}，实际追加${h.penalty}。`:'无同源灾难。']};}
export function getAirResult(s:AirState):MinigameResult{if(s.status!=='FINISHED'||!s.winnerId)throw Error('氧量对决尚未结束。');const human=s.players.find(p=>p.isHuman)?.id??s.players[0]!.id,burns=s.peekRounds[human]?.length??0,own=s.commands.filter(c=>'actorId'in c&&c.actorId===human);return {winnerIds:[s.winnerId],loserId:opponent(s,s.winnerId),pieceRewards:{},playerStatsDelta:{bluffsAttempted:own.filter(c=>c.kind==='BET'&&c.action==='RAISE').length,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:burns},profileDelta:{airRounds:s.history.length,airRaises:own.filter(c=>c.kind==='BET'&&c.action==='RAISE').length,airFolds:own.filter(c=>c.kind==='BET'&&c.action==='FOLD').length,airCalamities:s.history.filter(h=>h.calamity).length,airPeeks:burns,airCalamityWins:s.loopholes?.uses.filter(u=>u.humanId===human&&u.benefit).length??0}as MinigameResult['profileDelta'],summaryLog:[`${s.players.find(p=>p.id===s.winnerId)!.name}胜出，氧量优先、胜轮与公示优先席依次清算。`]};}
export function validateAirRuntime(value:unknown,players?:readonly Player[],matchId?:string):value is AirState{try{if(!record(value))return false;const s=value as unknown as AirState;if(s.gameId!=='airPoker'||s.rulesVersion!==1||!validM3Players(s.players,2,players)||s.players.filter(p=>p.isHuman).length>1||!Array.isArray(s.contracts)||!integer(s.rngSeed,0,0xffffffff)||!integer(s.day,1,100)||typeof s.matchId!=='string'||matchId&&s.matchId!==matchId||!['rookie','pro','god'].includes(s.difficulty)||!Array.isArray(s.commands)||s.commands.length>200)return false;let r=createAirPoker(s);for(const c of s.commands){if(c.kind==='METAL')r=sealAirMetal(r,c.actorId,c.metal);else if(c.kind==='BET')r=betAir(r,c.actorId,c.action,c.raise);else if(c.kind==='HAND')r=sealAirHand(r,c.actorId,c.cards);else if(c.kind==='NEXT')r=advanceAir(r);else if(c.kind==='PLAN')r=planAirCalamity(r,c.actorId);else if(c.kind==='PEEK'){r.players=r.players.map(p=>({...p,pieces:[{id:'audit',source:'TRADE',glyphId:'NONE',isFlipped:false,rotation:0}]}));r=burnAirCategory(r,c.actorId);}else return false;}
 const keys=['status','round','turn','priorityId','firstId','bios','wins','pools','metals','selected','hands','roundBefore','contributions','bets','pot','checks','winnerId','history','peekRounds','peeked','commands']as const,uses=(n:AirState)=>(n.loopholes?.uses??[]).map(u=>[u.gameId,u.round,u.humanId,u.accepted,u.fulfilled,u.benefit]);return keys.every(k=>JSON.stringify(r[k])===JSON.stringify(s[k]))&&JSON.stringify(uses(r))===JSON.stringify(uses(s));
 }catch{return false;}}

export function chooseAirDecision(o:ReturnType<typeof buildAirObservation>,rng:RandomSource=()=>.5):AirDecision{const collapse=mentalPolicy(o.actor,{gameId:'airPoker',round:o.round})?.collapse;if(o.actor.aiBrain?.enabled&&(o.actor.aiBrain.legacyThroughRound??0)<o.round&&collapse!=='ALL_IN'&&collapse!=='FOLLOW')return resolveIsmctsAction({gameId:'airPoker',actor:o.actor,difficulty:o.difficulty,round:o.round},o,airPokerIsmcts,rng);return selectLegacyUtility("airPoker",o,rng,brainRng=>chooseAirDecisionLegacyV40(o,brainRng));}
