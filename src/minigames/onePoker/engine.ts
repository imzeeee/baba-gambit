import {chefResourceMap} from '../../season/chefModifiers';
import {selectLegacyUtility} from '../../ai/kernel/legacy';
import {chooseCfrOne} from '../../ai/cfr/games/onePoker';
import type {DeathMatchInitContext,PluginRuntimeSnapshot} from '../../v2/pluginTypes';
import type {Player} from '../../types/game';
import type {MinigameResult} from '../../types/minigame';
import type {LedgerFrame} from '../../v3/ledger';
import type {LoopholeRuntime} from '../../v3/intrigue/loopholeTypes';
import {createSeededRng,shuffle,type RandomSource} from '../../utils/rng';
import {validM3Players,record} from '../../m3/validation';
import {mentalPolicy,mentalPersonality} from '../../v3/psychology/decision';
import {highlight,prioritizeHighlights,recapId,type RoundRecap} from '../../v341/recapTypes';
export type OneBet={kind:'CHECK'|'CALL'|'FOLD'}|{kind:'RAISE';amount:number};
export type OneCommand={kind:'SELECT';actorId:string;index:0|1}|{kind:'BET';actorId:string;action:OneBet}|{kind:'PEEK'|'PLAN';actorId:string}|{kind:'NEXT'};
export interface OneAction {actorId:string;kind:OneBet['kind'];amount:number}
export interface OneRound {round:number;winnerId:string|null;foldedId?:string;revealed?:Record<string,number>;pot:number;carryOut:number;terminalCarryAward:string|null;delta:Record<string,number>;balances:Record<string,number>;actions:OneAction[];counts:Record<string,{up:number;down:number}>;twoAce:boolean;bluffActorId?:string}
export interface OneState {gameId:'onePoker';rulesVersion:1;players:Player[];contracts:DeathMatchInitContext['contracts'];matchId:string;day:number;rngSeed:number;difficulty:'rookie'|'pro'|'god';modifier?:DeathMatchInitContext['modifier'];
 round:number;maxRounds:10;status:'SELECT'|'BETTING'|'ROUND_RESULT'|'FINISHED';turn:string;firstId:string;tiePriorityId:string;winnerId:string|null;
 deck:number[];discard:number[];recycles:number;hands:Record<string,number[]>;counts:Record<string,{up:number;down:number}>;selected:Record<string,0|1>;chips:Record<string,number>;roundStart:Record<string,number>;pot:number;carryIn:number;paid:Record<string,number>;currentBet:number;raises:number;checks:number;
 peekInfo:Record<string,{round:number;band:OneBand}>;peekRounds:Record<string,number[]>;actions:OneAction[];history:OneRound[];commands:OneCommand[];loopholes?:LoopholeRuntime;
}
export type OneBand='2–4'|'5–7'|'8–10'|'J–A';
const clone=<T,>(v:T):T=>structuredClone(v),ints=(n:unknown,a=0,b=1000):n is number=>Number.isSafeInteger(n)&&Number(n)>=a&&Number(n)<=b;
const tableMap=(ids:string[],n:number)=>Object.fromEntries(ids.map(id=>[id,n]));
const foe=(s:Pick<OneState,'players'>,id:string)=>{if(!s.players.some(p=>p.id===id))throw Error('本桌没有该席位。');return s.players.find(p=>p.id!==id)!.id;};
export const cardLabel=(n:number)=>n===14?'A':n===13?'K':n===12?'Q':n===11?'J':String(n);
export const oneBand=(n:number):OneBand=>n<=4?'2–4':n<=7?'5–7':n<=10?'8–10':'J–A';
export const upDown=(cards:readonly number[])=>({up:cards.filter(n=>n>=8).length,down:cards.filter(n=>n<8).length});
export const createOneDeck=()=>Array.from({length:13},(_,i)=>Array<number>(4).fill(i+2)).flat();
/** 2 beats only A; every other comparison follows ordinary rank. */
export function compareOneCards(a:number,b:number){if(!ints(a,2,14)||!ints(b,2,14))throw Error('牌面必须为2至A。');return a===b?0:a===2&&b===14?1:a===14&&b===2?-1:Math.sign(a-b);}
export function createOnePoker(ctx:DeathMatchInitContext):OneState {
 if(!validM3Players(ctx.players,2)||ctx.players.filter(p=>p.isHuman).length>1)throw Error('单张扑克需要两名不同参赛者。');const players=clone(ctx.players).sort((a,b)=>Number(b.isHuman)-Number(a.isHuman)),ids=players.map(p=>p.id),seed=ctx.rngSeed??1,deck=shuffle(createOneDeck(),createSeededRng(`${seed}:one:deal:0`)),first=ids[createSeededRng(`${seed}:one:first`)()<.5?0:1]!;
 const hands={[ids[0]!]:deck.splice(0,2),[ids[1]!]:deck.splice(0,2)};
 return {gameId:'onePoker',rulesVersion:1,players,contracts:clone(ctx.contracts),matchId:ctx.matchId,day:ctx.day,rngSeed:seed,difficulty:ctx.difficulty??'pro',...(ctx.modifier?{modifier:clone(ctx.modifier)}:{}),round:1,maxRounds:10,status:'SELECT',turn:first,firstId:first,tiePriorityId:ids[createSeededRng(`${seed}:one:priority`)()<.5?0:1]!,winnerId:null,
 hands,counts:Object.fromEntries(ids.map(id=>[id,upDown(hands[id]!)])),deck,discard:[],recycles:0,selected:{},chips:chefResourceMap(players,20,2,1),roundStart:chefResourceMap(players,20),pot:2,carryIn:0,paid:tableMap(ids,0),currentBet:0,raises:0,checks:0,peekInfo:{},peekRounds:{},actions:[],history:[],commands:[]};
}
export function selectOneCard(s:OneState,id:string,index:0|1):OneState {
 if(s.status!=='SELECT'||s.turn!==id||s.selected[id]!==undefined||!ints(index,0,1))throw Error('请在自己的暗扣窗口选一张牌。');const selected={...s.selected,[id]:index},both=Object.keys(selected).length===2;
 return {...s,selected,status:both?'BETTING':'SELECT',turn:both?s.firstId:foe(s,id),commands:[...s.commands,{kind:'SELECT',actorId:id,index}]};
}
export function oneLimits(s:OneState,id:string){const enemy=foe(s,id),toCall=s.currentBet-s.paid[id]!;return {toCall,maxRaise:Math.max(0,Math.min(5,s.chips[id]!-toCall,s.chips[enemy]!+s.paid[enemy]!-s.currentBet))};}
function settleOne(s:OneState,foldedId?:string):OneState {
 const ids=s.players.map(p=>p.id),revealed=foldedId?undefined:Object.fromEntries(ids.map(id=>[id,s.hands[id]![s.selected[id]!]!])),cmp=revealed?compareOneCards(revealed[ids[0]!]!,revealed[ids[1]!]!):0,winner=foldedId?foe(s,foldedId):cmp===0?null:ids[cmp>0?0:1]!,chips={...s.chips};if(winner)chips[winner]!+=s.pot;
 const terminal=s.round===10||ids.some(id=>chips[id]===0),terminalCarryAward=terminal&&!winner?s.tiePriorityId:null;let carry=winner?0:s.pot;if(terminalCarryAward){chips[terminalCarryAward]!+=carry;carry=0;}
 const counts=clone(s.counts),twoAce=!!revealed&&Object.values(revealed).includes(2)&&Object.values(revealed).includes(14),use=s.loopholes?.uses.find(u=>u.round===s.round),benefit=!!use&&winner===use.humanId&&(!!foldedId||twoAce&&revealed?.[use.humanId]===2);
 const row:OneRound={round:s.round,winnerId:winner,...(foldedId?{foldedId}:{revealed}),pot:s.pot,carryOut:carry,terminalCarryAward,delta:Object.fromEntries(ids.map(id=>[id,chips[id]!-s.roundStart[id]!])),balances:{...chips},actions:clone(s.actions),counts,twoAce,...(use?{bluffActorId:use.humanId}:{})};
 const champion=terminal?(chips[ids[0]!]===chips[ids[1]!] ? s.tiePriorityId:ids[chips[ids[0]!]!>chips[ids[1]!]!?0:1]!):null;
 return {...s,chips,pot:carry,history:[...s.history,row],status:terminal?'FINISHED':'ROUND_RESULT',winnerId:champion,...(use?{loopholes:{version:1,uses:s.loopholes!.uses.map(u=>u===use?{...u,fulfilled:true,benefit}:u)}}:{})};
}
export function applyOneBet(s:OneState,id:string,action:OneBet):OneState {
 if(s.status!=='BETTING'||s.turn!==id)throw Error('尚未轮到本席下注。');const enemy=foe(s,id),limit=oneLimits(s,id),command:OneCommand={kind:'BET',actorId:id,action:clone(action)},base={...s,commands:[...s.commands,command]},acts=(amount=0)=>[...s.actions,{actorId:id,kind:action.kind,amount}];
 if(action.kind==='FOLD')return settleOne({...base,actions:acts()},id);
 if(action.kind==='CHECK'){if(limit.toCall)throw Error('先跟注，不能免费过牌。');const next={...base,turn:enemy,checks:s.checks+1,actions:acts()};return next.checks===2?settleOne(next):next;}
 if(action.kind==='CALL'){if(limit.toCall<=0||limit.toCall>s.chips[id]!)throw Error('当前跟注金额不合法。');return settleOne({...base,chips:{...s.chips,[id]:s.chips[id]!-limit.toCall},pot:s.pot+limit.toCall,paid:{...s.paid,[id]:s.currentBet},actions:acts(limit.toCall)});}
 if(action.kind!=='RAISE'||!ints(action.amount,1,limit.maxRaise)||s.raises>=4)throw Error('加注须为1至5且双方均可匹配，每手最多四次。');const debit=limit.toCall+action.amount;
 return {...base,chips:{...s.chips,[id]:s.chips[id]!-debit},paid:{...s.paid,[id]:s.currentBet+action.amount},pot:s.pot+debit,currentBet:s.currentBet+action.amount,turn:enemy,checks:0,raises:s.raises+1,actions:acts(debit)};
}
/** Held cards stay in the hand; only the expended card enters the discard before refilling. */
export function advanceOneRound(s:OneState):OneState {
 if(s.status!=='ROUND_RESULT'||s.round>=10)throw Error('本手尚未结清或已是终手。');let deck=[...s.deck],discard=[...s.discard],recycles=s.recycles;const hands:Record<string,number[]>={};
 for(const p of s.players){const index=s.selected[p.id]!;hands[p.id]=s.hands[p.id]!.filter((_,i)=>i!==index);discard.push(s.hands[p.id]![index]!);}
 for(const p of s.players){if(!deck.length){recycles++;deck=shuffle(discard,createSeededRng(`${s.rngSeed}:one:recycle:${recycles}`));discard=[];}const next=deck.shift();if(next===undefined)throw Error('当前没有可补牌。');hands[p.id]!.push(next);}
 const round=s.round+1,firstId=foe(s,s.firstId),ids=s.players.map(p=>p.id),ante=Math.min(1,...ids.map(id=>s.chips[id]!));if(!ante)throw Error('筹码归零后不能续局。');
 return {...s,round,status:'SELECT',firstId,turn:firstId,hands,counts:Object.fromEntries(ids.map(id=>[id,upDown(hands[id]!)])),deck,discard,recycles,selected:{},roundStart:{...s.chips},chips:Object.fromEntries(ids.map(id=>[id,s.chips[id]!-ante])),pot:s.pot+ante*2,carryIn:s.pot,paid:tableMap(ids,0),currentBet:0,raises:0,checks:0,actions:[],peekInfo:{},commands:[...s.commands,{kind:'NEXT'}]};
}
export function canPeekOne(s:OneState,id:string){return !!s.players.find(p=>p.id===id)?.pieces.length&&!s.modifier?.disablePieceBurn&&!s.peekRounds[id]?.includes(s.round)&&['SELECT','BETTING'].includes(s.status)&&s.turn===id;}
export function burnOnePeek(s:OneState,id:string):OneState {
 if(!canPeekOne(s,id))throw Error('本手已探测、无匹斯或错过窗口，未收费。');const target=foe(s,id),index=createSeededRng(`${s.rngSeed}:one:peek:${s.round}:${id}`)()<.5?0:1,band=oneBand(s.hands[target]![index]!);
 return {...s,players:s.players.map(p=>p.id===id?{...p,pieces:p.pieces.slice(1)}:p),peekInfo:{...s.peekInfo,[id]:{round:s.round,band}},peekRounds:{...s.peekRounds,[id]:[...(s.peekRounds[id]??[]),s.round]},commands:[...s.commands,{kind:'PEEK',actorId:id}]};
}
export function planOneBluff(s:OneState,id:string):OneState {
 if(!['SELECT','BETTING'].includes(s.status)||s.turn!==id||upDown(s.hands[id]!).down!==2||s.loopholes?.uses.some(u=>u.round===s.round))throw Error('需要双Down手牌、本人行动窗口且每手仅可声明一次。');
 return {...s,loopholes:{version:1,uses:[...(s.loopholes?.uses??[]),{gameId:'onePoker',round:s.round,humanId:id,targetId:foe(s,id),accepted:true}]},commands:[...s.commands,{kind:'PLAN',actorId:id}]};
}
const historyView=(s:OneState):OneRound[]=>s.history.map(h=>({round:h.round,winnerId:h.winnerId,...(h.foldedId?{foldedId:h.foldedId}:h.revealed?{revealed:{...h.revealed}}:{}),pot:h.pot,carryOut:h.carryOut,terminalCarryAward:h.terminalCarryAward,actions:h.actions.map(a=>({actorId:a.actorId,kind:a.kind,amount:a.amount})),counts:clone(h.counts),balances:{...h.balances},delta:{...h.delta},twoAce:h.foldedId?false:h.twoAce,...(h.bluffActorId?{bluffActorId:h.bluffActorId}:{})}));
/** No access to the opponent's cards or committed index is needed for this observation. */
export function buildOneObservation(s:OneState,id:string){
 const actor=s.players.find(p=>p.id===id);if(!actor)throw Error('观察席位不存在。');const enemy=foe(s,id),peek=s.peekInfo[id];
 return {actorId:id,opponentId:enemy,status:s.status,round:s.round,turn:s.turn,ownCards:[...s.hands[id]!],ownSelected:s.selected[id]??null,opponentCounts:{...s.counts[enemy]!},ownCounts:{...s.counts[id]!},chips:{...s.chips},pot:s.pot,limits:oneLimits(s,id),raises:s.raises,history:historyView(s),peek:peek?.round===s.round?{band:peek.band}:null,bluffDeclared:s.loopholes?.uses.some(u=>u.round===s.round&&u.humanId===enemy)??false,difficulty:s.difficulty,aiBrain:actor.aiBrain,personality:{...actor.personality},...(actor.psyche?{psyche:clone(actor.psyche)}:{})};
}
export type OneObservation=ReturnType<typeof buildOneObservation>;
function inferredRanks(o:OneObservation){const raw=Array.from({length:13},(_,i)=>i+2);return raw.flatMap(n=>Array<number>(n>=8?o.opponentCounts.up:o.opponentCounts.down).fill(n));}
function chance(rank:number,pool:readonly number[]){return pool.reduce((n,v)=>n+(compareOneCards(rank,v)>0?1:compareOneCards(rank,v)===0?.5:0),0)/Math.max(1,pool.length);}
export function chooseOneActionLegacyV40(o:OneObservation,rng:RandomSource=()=>.5):OneBet|{kind:'SELECT';index:0|1} {
 let pool=inferredRanks(o);if(o.difficulty!=='rookie')for(const n of o.ownCards){const i=pool.indexOf(n);if(i>=0)pool.splice(i,1);}if(o.difficulty==='god'&&o.peek){const narrowed=pool.filter(n=>oneBand(n)===o.peek!.band);if(narrowed.length)pool=[...pool,...narrowed,...narrowed];}
 if(o.status==='SELECT'){
  const strength=o.ownCards.map(n=>chance(n,pool));if(o.difficulty==='rookie'&&rng()<.25)return {kind:'SELECT',index:rng()<.5?0:1};const candidate=strength[0]!>=strength[1]!?0:1;
  // A shown two-Down hand makes A less safe, even if no one actually holds 2.
  const index=o.difficulty==='god'&&o.opponentCounts.down===2&&o.ownCards[candidate]===14&&o.ownCards[1-candidate]!==14?1-candidate:candidate;
  return {kind:'SELECT',index:index as 0|1};
 }
 const model={id:o.actorId,personality:o.personality,psyche:o.psyche},policy=mentalPolicy(model,{gameId:'onePoker',round:o.round,opponentId:o.opponentId,leading:o.chips[o.actorId]!>o.chips[o.opponentId]!}),risk=mentalPersonality(model,{gameId:'onePoker',round:o.round}).risk;
 if(policy?.collapse==='FOLLOW')return {kind:o.limits.toCall?'FOLD':'CHECK'};
 if(policy?.collapse==='ALL_IN'&&o.raises<4&&o.limits.maxRaise)return {kind:'RAISE',amount:o.limits.maxRaise};
 const rank=o.ownCards[o.ownSelected??0]!,noise=(rng()-.5)*(o.difficulty==='rookie'?.35:o.difficulty==='pro'?.12:.04),strength=chance(rank,pool)+noise-(o.bluffDeclared&&rank===14&&o.difficulty!=='rookie'?.2:0),price=o.limits.toCall/Math.max(1,o.pot+o.limits.toCall);
 if(o.limits.toCall&&strength+Math.min(.15,risk*.15)<price+.08)return {kind:'FOLD'};
 const bluff=o.ownCounts.down===2&&rng()<(o.difficulty==='god'?.24:risk*.13);
 if(o.raises<4&&o.limits.maxRaise&&(strength>.7||bluff))return {kind:'RAISE',amount:Math.min(o.limits.maxRaise,o.difficulty==='god'?3:1+Math.floor(rng()*3))};
 return {kind:o.limits.toCall?'CALL':'CHECK'};
}
export function getOnePublicView(s:OneState,id=s.players.find(p=>p.isHuman)?.id??s.players[0]!.id){
 const o=buildOneObservation(s,id),last=s.history.at(-1),settled=['ROUND_RESULT','FINISHED'].includes(s.status),own=s.players.find(p=>p.id===id)!,enemy=s.players.find(p=>p.id===o.opponentId)!;
 return {gameId:s.gameId,matchId:s.matchId,round:s.round,status:s.status,turn:s.turn,firstId:s.firstId,tiePriorityId:s.tiePriorityId,pot:s.pot,carryIn:s.carryIn,actors:s.players.map(p=>({id:p.id,name:p.name,chips:s.chips[p.id]!,counts:{...s.counts[p.id]!}})),own:{id:own.id,name:own.name,cards:o.ownCards,selected:o.ownSelected},enemy:{id:enemy.id,name:enemy.name,cards:settled&&last&&!last.foldedId&&last.revealed?[last.revealed[enemy.id]!,null]:[null,null]},peek:o.peek,history:o.history,revealed:settled&&last&&!last.foldedId&&last.revealed?{...last.revealed}:null,bluffDeclared:s.loopholes?.uses.some(u=>u.round===s.round)??false};
}
export function getOneLedger(s:OneState,_viewerId?:string):LedgerFrame {return {gameId:s.gameId,matchId:s.matchId,round:s.round,actors:s.players.map(p=>({id:p.id,name:p.name})),events:s.history.flatMap(h=>[...h.actions.map((a,i)=>({id:`${h.round}:bet:${i}`,actorId:a.actorId,round:h.round,kind:a.kind==='FOLD'?'fold' as const:a.kind==='RAISE'?'raise' as const:'bet' as const,value:a.amount,label:a.kind==='FOLD'?'弃牌未摊暗牌':'公开下注'})),...s.players.map(p=>({id:`${h.round}:${p.id}:balance`,actorId:p.id,round:h.round,kind:'chips' as const,value:h.balances[p.id]!,label:'结算后筹码'}))])};}
export function getOneRecap(runtime:PluginRuntimeSnapshot,players:readonly Player[],viewerId='human'):RoundRecap|null {
 if(runtime.pluginId!=='onePoker')return null;const s=runtime.state as OneState,h=s.history?.at(-1);if(!h)return null;const name=(id:string|null)=>players.find(p=>p.id===id)?.name??'公开优先席',winner=h.winnerId??h.terminalCarryAward,rows=players.map(p=>highlight(p.id,p.name,h.delta[p.id]??0,h.balances[p.id]??0,'筹码',p.id===winner));
 const details=h.foldedId?['未摊开的手牌继续封存。']:players.map(p=>`${p.name} 亮出 ${cardLabel(h.revealed![p.id]!)}。`);
 const reason=h.foldedId?`${name(h.foldedId)}弃牌，${name(h.winnerId)}收走${h.pot}筹码；未摊暗牌不公开。`:h.twoAce?`最小牌2反杀A，${name(h.winnerId)}收走${h.pot}筹码。`:h.winnerId?`${name(h.winnerId)}的${cardLabel(h.revealed![h.winnerId]!)}大于${cardLabel(h.revealed![foe(s,h.winnerId)]!)}，收走${h.pot}筹码。`:`双方同点，${h.pot}筹码${h.terminalCarryAward?`依终手公开优先席归${name(h.terminalCarryAward)}`:'滚存下手'}。`;
 return {id:recapId(runtime,h.round),gameId:s.gameId,round:h.round,roundLabel:`第 ${h.round} 手牌结算`,winnerTitle:winner?`${name(winner)} 赢得底池`:'同点平局 · 底池滚存',reasonSummary:reason,playerDelta:rows.find(r=>r.actorId===viewerId)?.text??'±0 筹码 → 0 筹码',highlights:prioritizeHighlights(rows,viewerId),mode:'popup',details};
}
export function getOneResult(s:OneState):MinigameResult {
 if(s.status!=='FINISHED'||!s.winnerId)throw Error('单张扑克尚未终裁。');const human=s.players.find(p=>p.isHuman),acts=s.history.flatMap(h=>h.actions).filter(a=>a.actorId===human?.id),peeks=human?s.peekRounds[human.id]?.length??0:0;
 return {winnerIds:[s.winnerId],loserId:foe(s,s.winnerId),pieceRewards:{},playerStatsDelta:{bluffsAttempted:acts.filter(a=>a.kind==='RAISE').length,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:peeks},profileDelta:{onePokerHands:s.history.length,onePokerRaises:acts.filter(a=>a.kind==='RAISE').length,onePokerFolds:acts.filter(a=>a.kind==='FOLD').length,onePokerPeeks:peeks,onePokerTwoAceWins:s.history.filter(h=>h.twoAce&&h.winnerId===human?.id).length,onePokerDownBluffs:s.loopholes?.uses.filter(u=>u.humanId===human?.id).length??0} as MinigameResult['profileDelta'],summaryLog:s.history.map(h=>`单张扑克第${h.round}手：${h.foldedId?'弃牌':h.twoAce?'2反杀A':h.winnerId?'亮牌胜出':'同点滚池'}，底池${h.pot}。`)};
}
export function validateOneRuntime(raw:unknown,players?:readonly Player[],matchId?:string):raw is OneState {
 try{
  if(!record(raw))return false;const s=raw as unknown as OneState;
  if(s.gameId!=='onePoker'||s.rulesVersion!==1||!validM3Players(s.players,2,players)||typeof s.matchId!=='string'||matchId&&s.matchId!==matchId||!ints(s.day,1,100)||!ints(s.rngSeed,0,0xffffffff)||!['rookie','pro','god'].includes(s.difficulty)||!Array.isArray(s.commands)||s.commands.length>300)return false;
  let replay=createOnePoker({players:s.players.map(p=>({...p,pieces:Array.from({length:12},(_,i)=>({id:`validate:${p.id}:${i}`,source:'TRADE' as const,glyphId:'NONE' as const,isFlipped:false,rotation:0 as const}))})),contracts:s.contracts,day:s.day,matchId:s.matchId,rngSeed:s.rngSeed,difficulty:s.difficulty,modifier:s.modifier});
  for(const c of s.commands){if(!record(c)||typeof c.kind!=='string')return false;if(c.kind==='NEXT')replay=advanceOneRound(replay);else if(c.kind==='SELECT')replay=selectOneCard(replay,c.actorId,c.index);else if(c.kind==='BET')replay=applyOneBet(replay,c.actorId,c.action);else if(c.kind==='PEEK')replay=burnOnePeek(replay,c.actorId);else if(c.kind==='PLAN')replay=planOneBluff(replay,c.actorId);else return false;}
  for(const field of ['round','maxRounds','status','turn','firstId','tiePriorityId','winnerId','deck','discard','recycles','hands','counts','selected','chips','roundStart','pot','carryIn','paid','currentBet','raises','checks','peekInfo','peekRounds','actions','history','commands'] as const)if(JSON.stringify(s[field])!==JSON.stringify(replay[field]))return false;
  const ownUses=(v:LoopholeRuntime|undefined)=>(v?.uses??[]).map(({gameId,round,humanId,targetId,accepted,fulfilled,benefit})=>({gameId,round,humanId,targetId,accepted,fulfilled,benefit}));
  return JSON.stringify(ownUses(s.loopholes))===JSON.stringify(ownUses(replay.loopholes));
 }catch{return false;}
}

export function chooseOneAction(o:OneObservation,rng:RandomSource=()=>.5):OneBet|{kind:'SELECT';index:0|1}{
 const policy=mentalPolicy({id:o.actorId,personality:o.personality,psyche:o.psyche},{gameId:'onePoker',round:o.round,opponentId:o.opponentId});
 if(o.aiBrain?.enabled&&o.difficulty!=='rookie'&&(!policy||policy.collapse==='NONE')&&!o.peek)return chooseCfrOne(o,rng);
 return selectLegacyUtility("onePoker",o,rng,brainRng=>chooseOneActionLegacyV40(o,brainRng));
}
