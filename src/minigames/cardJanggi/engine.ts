import {selectLegacyUtility} from '../../ai/kernel/legacy';
import type {DeathMatchInitContext,PluginRuntimeSnapshot} from '../../v2/pluginTypes';
import type {Player} from '../../types/game';
import type {MinigameResult} from '../../types/minigame';
import type {LedgerFrame} from '../../v3/ledger';
import type {LoopholeRuntime} from '../../v3/intrigue/loopholeTypes';
import {record,validM3Players} from '../../m3/validation';
import {createSeededRng,shuffle,type RandomSource} from '../../utils/rng';
import {mentalPolicy} from '../../v3/psychology/decision';
import {highlight,prioritizeHighlights,recapId,type RoundRecap} from '../../v341/recapTypes';

export const ANIMALS=['MOUSE','HORSE','MONKEY','ELEPHANT','GIRAFFE'] as const;
export type Animal=typeof ANIMALS[number];
export const ANIMAL_NAMES:Record<Animal,string>={MOUSE:'鼠',HORSE:'马',MONKEY:'猴',ELEPHANT:'象',GIRAFFE:'长颈鹿'};
export interface JanggiPiece {id:string;ownerId:string;king:boolean}
export type JanggiBoard=(JanggiPiece|null)[];
export interface JanggiMove {from:number;to:number}
export interface JanggiReveal {hand:number;cycle:number;index:number;cards:Record<string,Animal>}
export interface JanggiEvent {id:number;round:number;hand:number;cycle:number;index:number;actorId:string;kind:'MOVE'|'SKIP';animal:Animal;from:number|null;to:number|null;capturedId:string|null;capturedKing:boolean;handWinner:string|null;reason:'CAPTURE_KING'|'KING_GOAL'|'LIMIT'|'REPEAT'|null;wins:Record<string,number>;captures:Record<string,number>;pieceCounts:Record<string,number>}
export interface JanggiHandResult {hand:number;winnerId:string;reason:NonNullable<JanggiEvent['reason']>;round:number;firstId:string}
export interface JanggiPeek {hand:number;cycle:number;index:number;animal:Animal;round:number}
interface ChainPlan {round:number;actorId:string;hand:number;cycle:number;targetIndex:number|null;reduced:Animal[];before:Partial<Record<Animal,number>>;fulfilled:boolean;benefit:boolean}
export type JanggiCommand={kind:'ORDER'|'DRAFT';actorId:string;order:Animal[]}|{kind:'MOVE';actorId:string;move:JanggiMove}|{kind:'PEEK'|'PLAN';actorId:string}|{kind:'NEXT'};
export interface JanggiState {
 gameId:'cardJanggi';rulesVersion:1;players:Player[];contracts:DeathMatchInitContext['contracts'];day:number;matchId:string;rngSeed:number;difficulty:'rookie'|'pro'|'god';modifier?:DeathMatchInitContext['modifier'];
 status:'PLAN'|'PLAYING'|'ROUND_RESULT'|'FINISHED';round:number;hand:number;handPly:number;cycle:number;index:number;pairTurn:0|1;turn:string;firstId:string;initialFirstId:string;priorityId:string;winnerId:string|null;
 board:JanggiBoard;orders:Record<string,Animal[]|null>;locked:Record<string,boolean>;reveals:JanggiReveal[];handResults:JanggiHandResult[];wins:Record<string,number>;captures:Record<string,number>;events:JanggiEvent[];positions:string[];
 peeks:Record<string,JanggiPeek[]>;peekSlots:Record<string,string[]>;burnRounds:Record<string,number[]>;plans:ChainPlan[];commands:JanggiCommand[];loopholes?:LoopholeRuntime;
}
export const JANGGI_PLY_LIMIT=100;
const clone=<T,>(v:T):T=>structuredClone(v);
const integer=(v:unknown,min:number,max:number):v is number=>Number.isSafeInteger(v)&&Number(v)>=min&&Number(v)<=max;
const animal=(v:unknown):v is Animal=>ANIMALS.includes(v as Animal);
const actor=(s:Pick<JanggiState,'players'>,id:string)=>{const p=s.players.find(p=>p.id===id);if(!p)throw Error('本局无此编号。');return p;};
const enemy=(s:Pick<JanggiState,'players'>,id:string)=>{actor(s,id);return s.players.find(p=>p.id!==id)!.id;};
export function janggiVectors(card:Animal):readonly [number,number][] {
 if(card==='MOUSE')return [[0,-1],[1,0],[0,1],[-1,0]];
 if(card==='HORSE')return [[1,2],[-1,2],[1,-2],[-1,-2],[2,1],[-2,1],[2,-1],[-2,-1]];
 if(card==='MONKEY')return [[0,-1],[1,-1],[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1]];
 if(card==='ELEPHANT')return [[2,2],[-2,2],[2,-2],[-2,-2]];
 return [[0,-2],[2,0],[0,2],[-2,0]];
}
export function initialJanggiBoard(ids:readonly string[]):JanggiBoard {
 if(ids.length!==2)throw Error('暗排棋局需要两席。');const b:JanggiBoard=Array(25).fill(null);
 for(const [seat,king,guards]of [[0,22,[21,23,17]],[1,2,[1,3,7]]] as const){const ownerId=ids[seat]!;b[king]={id:`${ownerId}:king`,ownerId,king:true};for(const [i,c]of guards.entries())b[c]={id:`${ownerId}:guard:${i}`,ownerId,king:false};}return b;
}
export function janggiGoal(players:readonly Pick<Player,'id'>[],id:string){const side=players.findIndex(p=>p.id===id);if(side<0)throw Error('无此目标阵营。');return side===0?2:22;}
export function legalJanggiMoves(board:readonly (JanggiPiece|null)[],id:string,card:Animal):JanggiMove[]{
 if(board.length!==25||!animal(card))return [];const result:JanggiMove[]=[];
 for(let from=0;from<25;from++)if(board[from]?.ownerId===id)for(const [dx,dy]of janggiVectors(card)){const x=from%5+dx,y=Math.floor(from/5)+dy;if(x<0||x>4||y<0||y>4)continue;const to=y*5+x;if(board[to]?.ownerId!==id)result.push({from,to});}return result;
}
export function validJanggiOrder(order:unknown):order is Animal[]{return Array.isArray(order)&&order.length===5&&order.every(animal)&&new Set(order).size===5;}
function nextUnrevealed(s:JanggiState):number|null {if(s.status==='PLAN')return 0;if(s.status==='PLAYING'&&s.index<4)return s.index+1;return null;}
function peekKey(s:Pick<JanggiState,'hand'|'cycle'>,index:number){return `${s.hand}:${s.cycle}:${index}`;}
function currentPair(s:Pick<JanggiState,'reveals'|'hand'|'cycle'|'index'>){return s.reveals.find(r=>r.hand===s.hand&&r.cycle===s.cycle&&r.index===s.index);}
export function currentJanggiCard(s:Pick<JanggiState,'reveals'|'hand'|'cycle'|'index'>,id:string):Animal|null{return currentPair(s)?.cards[id]??null;}
function positionKey(s:JanggiState){return JSON.stringify([s.board.map(p=>p?[p.ownerId,p.king]:null),s.turn,currentPair(s)?.cards??null]);}
function resetHand(s:JanggiState,hand:number):JanggiState {
 const firstId=hand%2===1?s.initialFirstId:enemy(s,s.initialFirstId),ids=s.players.map(p=>p.id),npc=s.players.find(p=>!p.isHuman)?.id??firstId;
 return {...s,hand,handPly:0,cycle:1,index:-1,pairTurn:0,turn:npc,firstId,status:'PLAN',board:initialJanggiBoard(ids),orders:Object.fromEntries(ids.map(id=>[id,null])),locked:Object.fromEntries(ids.map(id=>[id,false])),positions:[]};
}
export function createCardJanggi(ctx:DeathMatchInitContext):JanggiState {
 if(!validM3Players(ctx.players,2))throw Error('卡牌将棋需要两席。');const players=clone(ctx.players).sort((a,b)=>Number(b.isHuman)-Number(a.isHuman)),seed=ctx.rngSeed??0,ids=players.map(p=>p.id),initialFirstId=ids[createSeededRng(`${seed}:janggi-first`)()<.5?0:1]!,priorityId=ids[createSeededRng(`${seed}:janggi-priority`)()<.5?0:1]!;
 return resetHand({gameId:'cardJanggi',rulesVersion:1,players,contracts:clone(ctx.contracts),day:ctx.day,matchId:ctx.matchId,rngSeed:seed,difficulty:ctx.difficulty??'pro',...(ctx.modifier?{modifier:clone(ctx.modifier)}:{}),status:'PLAN',round:1,hand:1,handPly:0,cycle:1,index:-1,pairTurn:0,turn:initialFirstId,firstId:initialFirstId,initialFirstId,priorityId,winnerId:null,board:[],orders:{},locked:{},reveals:[],handResults:[],wins:Object.fromEntries(ids.map(id=>[id,0])),captures:Object.fromEntries(ids.map(id=>[id,0])),events:[],positions:[],peeks:{},peekSlots:{},burnRounds:{},plans:[],commands:[]},1);
}
function markChains(s:JanggiState):JanggiState {
 const pair=currentPair(s)!;const plans=s.plans.map(p=>p.hand===s.hand&&p.cycle===s.cycle&&p.targetIndex===s.index?{...p,fulfilled:true,benefit:p.reduced.includes(pair.cards[enemy(s,p.actorId)]!)&&legalJanggiMoves(s.board,enemy(s,p.actorId),pair.cards[enemy(s,p.actorId)]!).length<(p.before[pair.cards[enemy(s,p.actorId)]!]??0)}:p);
 const uses=s.loopholes?.uses.map(u=>{const p=plans.find(p=>p.round===u.round&&p.actorId===u.humanId);return p?{...u,fulfilled:p.fulfilled,benefit:p.benefit}:u;});return {...s,plans,...(uses?{loopholes:{...s.loopholes!,uses}}:{})};
}
function revealPair(s:JanggiState,index:number):JanggiState {const cards=Object.fromEntries(s.players.map(p=>[p.id,s.orders[p.id]![index]!])) as Record<string,Animal>;return markChains({...s,status:'PLAYING',index,pairTurn:0,turn:s.firstId,reveals:[...s.reveals,{hand:s.hand,cycle:s.cycle,index,cards}]});}
function switchAfterMove(s:JanggiState):JanggiState {
 if(s.pairTurn===0)return {...s,pairTurn:1,turn:enemy(s,s.firstId)};
 if(s.index<4)return revealPair(s,s.index+1);
 const ids=s.players.map(p=>p.id),npc=s.players.find(p=>!p.isHuman)?.id??s.firstId;return {...s,status:'PLAN',cycle:s.cycle+1,index:-1,pairTurn:0,turn:npc,orders:Object.fromEntries(ids.map(id=>[id,null])),locked:Object.fromEntries(ids.map(id=>[id,false]))};
}
export function janggiTiebreak(s:Pick<JanggiState,'board'|'players'|'priorityId'>):string {
 const rank=s.players.map(p=>{const pieces=s.board.filter(q=>q?.ownerId===p.id),kingCell=s.board.findIndex(q=>q?.ownerId===p.id&&q.king),goal=janggiGoal(s.players,p.id),distance=kingCell<0?99:Math.abs(kingCell%5-goal%5)+Math.abs(Math.floor(kingCell/5)-Math.floor(goal/5));return {id:p.id,count:pieces.length,distance};}).sort((a,b)=>b.count-a.count||a.distance-b.distance||Number(b.id===s.priorityId)-Number(a.id===s.priorityId));return rank[0]!.id;
}
function endJanggiHand(s:JanggiState,winnerId:string,reason:NonNullable<JanggiEvent['reason']>):JanggiState {
 const wins={...s.wins,[winnerId]:s.wins[winnerId]!+1},events=[...s.events],last=events.at(-1);if(last)events[events.length-1]={...last,handWinner:winnerId,reason,wins:{...wins}};
 return {...s,wins,events,status:wins[winnerId]!>=2?'FINISHED':'ROUND_RESULT',winnerId:wins[winnerId]!>=2?winnerId:null,handResults:[...s.handResults,{hand:s.hand,winnerId,reason,round:last?.round??s.round,firstId:s.firstId}]};
}
function finishOrSwitch(s:JanggiState):JanggiState {
 if(s.handPly>=JANGGI_PLY_LIMIT)return endJanggiHand(s,janggiTiebreak(s),'LIMIT');
 const next=switchAfterMove(s),key=positionKey(next),positions=[...next.positions,key],n={...next,positions};return positions.filter(p=>p===key).length>=3?endJanggiHand(n,janggiTiebreak(n),'REPEAT'):n;
}
function eventBase(s:JanggiState,id:string,card:Animal):JanggiEvent{return {id:s.events.length+1,round:s.round,hand:s.hand,cycle:s.cycle,index:s.index,actorId:id,kind:'SKIP',animal:card,from:null,to:null,capturedId:null,capturedKing:false,handWinner:null,reason:null,wins:{...s.wins},captures:{...s.captures},pieceCounts:Object.fromEntries(s.players.map(p=>[p.id,s.board.filter(q=>q?.ownerId===p.id).length]))};}
/** Forced no-move passes are derived from the public current card, never hidden orders. */
function automaticPasses(raw:JanggiState):JanggiState {let s=raw;for(let i=0;i<10&&s.status==='PLAYING';i++){const card=currentJanggiCard(s,s.turn)!;if(legalJanggiMoves(s.board,s.turn,card).length)break;const e=eventBase(s,s.turn,card);s=finishOrSwitch({...s,handPly:s.handPly+1,round:s.round+1,events:[...s.events,e]});}return s;}
export function draftJanggiOrder(s:JanggiState,id:string,order:readonly Animal[]):JanggiState {
 if(s.status!=='PLAN'||s.turn!==id||s.locked[id]||!Array.isArray(order)||order.length>5||!order.every(animal)||new Set(order).size!==order.length)throw Error('暗排须由五张不同动物卡组成，已封盘不能更改。');
 return {...s,orders:{...s.orders,[id]:[...order]},commands:[...s.commands,{kind:'DRAFT',actorId:id,order:[...order]}]};
}
export function lockJanggiOrder(s:JanggiState,id:string,order:readonly Animal[]):JanggiState {
 if(s.status!=='PLAN'||s.turn!==id||s.locked[id]||!validJanggiOrder(order))throw Error('只可在暗排窗口锁定五张各不重复的动物卡。');const locked={...s.locked,[id]:true},n:JanggiState={...s,round:s.round+1,orders:{...s.orders,[id]:[...order]},locked,commands:[...s.commands,{kind:'ORDER',actorId:id,order:[...order]}]};
 if(Object.values(locked).every(Boolean))return automaticPasses(revealPair(n,0));return {...n,turn:enemy(s,id)};
}
export function moveJanggi(s:JanggiState,id:string,move:JanggiMove):JanggiState {
 const card=currentJanggiCard(s,id);if(s.status!=='PLAYING'||s.turn!==id||!card||!legalJanggiMoves(s.board,id,card).some(a=>a.from===move.from&&a.to===move.to))throw Error('须按本步已亮动物卡移动，不能落在己子格。');
 const board=s.board.map(p=>p?{...p}:null),piece=board[move.from]!,captured=board[move.to],foe=enemy(s,id);board[move.to]=piece;board[move.from]=null;const captures={...s.captures,[id]:s.captures[id]!+Number(!!captured)},e: JanggiEvent={...eventBase(s,id,card),kind:'MOVE',from:move.from,to:move.to,capturedId:captured?.id??null,capturedKing:!!captured?.king,captures,pieceCounts:Object.fromEntries(s.players.map(p=>[p.id,board.filter(q=>q?.ownerId===p.id).length]))};
 const targetIndex=s.index<4?s.index+1:null,unseen=ANIMALS.filter(a=>!s.reveals.filter(r=>r.hand===s.hand&&r.cycle===s.cycle).map(r=>r.cards[foe]).includes(a)),reduced=captured?unseen.filter(a=>legalJanggiMoves(board,foe,a).length<legalJanggiMoves(s.board,foe,a).length):[];
 const plans=s.plans.map(p=>p.actorId===id&&p.hand===s.hand&&p.cycle===s.cycle&&!p.fulfilled&&captured&&targetIndex!==null?{...p,targetIndex,reduced,before:Object.fromEntries(unseen.map(a=>[a,legalJanggiMoves(s.board,foe,a).length]))}:p),n:JanggiState={...s,board,captures,handPly:s.handPly+1,round:s.round+1,events:[...s.events,e],plans,commands:[...s.commands,{kind:'MOVE',actorId:id,move:{...move}}]};
 if(captured?.king)return endJanggiHand(n,id,'CAPTURE_KING');if(piece.king&&move.to===janggiGoal(s.players,id))return endJanggiHand(n,id,'KING_GOAL');return automaticPasses(finishOrSwitch(n));
}
export function advanceJanggiHand(s:JanggiState):JanggiState {if(s.status!=='ROUND_RESULT')throw Error('本盘尚未结算或整场已结束。');return resetHand({...s,round:s.round+1,commands:[...s.commands,{kind:'NEXT'}]},s.hand+1);}
export function canPeekJanggi(s:JanggiState,id:string):boolean {const index=nextUnrevealed(s);if(index===null||s.turn!==id||!['PLAN','PLAYING'].includes(s.status)||s.modifier?.disablePieceBurn||!actor(s,id).pieces.length||!s.locked[enemy(s,id)]||s.burnRounds[id]?.includes(s.round))return false;return !s.peekSlots[id]?.includes(peekKey(s,index));}
export function burnJanggiPeek(s:JanggiState,id:string):JanggiState {
 if(!canPeekJanggi(s,id))throw Error('仅可读下一张未亮卡，同一暗槽不重复收费。');const index=nextUnrevealed(s)!,value=s.orders[enemy(s,id)]![index]!,peek:JanggiPeek={hand:s.hand,cycle:s.cycle,index,animal:value,round:s.round};
 return {...s,players:s.players.map(p=>p.id===id?{...p,pieces:p.pieces.slice(1)}:p),peeks:{...s.peeks,[id]:[...(s.peeks[id]??[]),peek]},peekSlots:{...s.peekSlots,[id]:[...(s.peekSlots[id]??[]),peekKey(s,index)]},burnRounds:{...s.burnRounds,[id]:[...(s.burnRounds[id]??[]),s.round]},commands:[...s.commands,{kind:'PEEK',actorId:id}]};
}
export function planJanggiChain(s:JanggiState,id:string):JanggiState {
 if(s.status!=='PLAYING'||s.turn!==id||s.plans.some(p=>p.actorId===id&&p.hand===s.hand&&p.cycle===s.cycle))throw Error('每个五步循环本人行棋时只登记一次。');
 return {...s,plans:[...s.plans,{round:s.round,actorId:id,hand:s.hand,cycle:s.cycle,targetIndex:null,reduced:[],before:{},fulfilled:false,benefit:false}],loopholes:{version:1,uses:[...(s.loopholes?.uses??[]),{gameId:'cardJanggi',round:s.round,humanId:id,targetId:enemy(s,id),accepted:true}]},commands:[...s.commands,{kind:'PLAN',actorId:id}]};
}
export function buildJanggiObservation(s:JanggiState,id:string){
 const self=actor(s,id),foe=enemy(s,id),reveals=s.reveals.map(r=>({...r,cards:{...r.cards}})),visible=reveals.filter(r=>r.hand===s.hand&&r.cycle===s.cycle),current=currentPair(s),next=nextUnrevealed(s),peek=(s.peeks[id]??[]).filter(p=>p.hand===s.hand&&p.cycle===s.cycle).map(p=>({...p}));
 return {actor:clone(self),actorId:id,opponentId:foe,players:s.players.map(p=>({id:p.id,name:p.name})),board:s.board.map(p=>p?{...p}:null),round:s.round,hand:s.hand,handPly:s.handPly,cycle:s.cycle,index:s.index,pairTurn:s.pairTurn,status:s.status,turn:s.turn,firstId:s.firstId,priorityId:s.priorityId,difficulty:s.difficulty,ownOrder:s.orders[id]?[...s.orders[id]!]:null,locked:{...s.locked},reveals,current:current?{...current,cards:{...current.cards}}:null,opponentRemaining:ANIMALS.filter(a=>!visible.some(r=>r.cards[foe]===a)),peek,nextUnrevealed:next,wins:{...s.wins},captures:{...s.captures},history:s.events.map(e=>({...e,wins:{...e.wins},captures:{...e.captures},pieceCounts:{...e.pieceCounts}}))};
}
export type JanggiObservation=ReturnType<typeof buildJanggiObservation>;
function appliedBoard(board:readonly (JanggiPiece|null)[],m:JanggiMove):JanggiBoard {const b=board.map(p=>p?{...p}:null);b[m.to]=b[m.from]!;b[m.from]=null;return b;}
function boardValue(board:readonly (JanggiPiece|null)[],o:Pick<JanggiObservation,'actorId'|'opponentId'|'players'>):number {
 const ownKing=board.findIndex(p=>p?.ownerId===o.actorId&&p.king),enemyKing=board.findIndex(p=>p?.ownerId===o.opponentId&&p.king);if(ownKing<0)return -100000;if(enemyKing<0)return 100000;
 const ownGoal=janggiGoal(o.players,o.actorId),enemyGoal=janggiGoal(o.players,o.opponentId);if(ownKing===ownGoal)return 100000;if(enemyKing===enemyGoal)return -100000;
 const distance=(a:number,b:number)=>Math.abs(a%5-b%5)+Math.abs(Math.floor(a/5)-Math.floor(b/5));
 return (board.filter(p=>p?.ownerId===o.actorId).length-board.filter(p=>p?.ownerId===o.opponentId).length)*30+(distance(enemyKing,enemyGoal)-distance(ownKing,ownGoal))*5;
}
export function chooseJanggiOrderLegacyV40(o:JanggiObservation,rng:RandomSource):Animal[] {
 const shuffled=shuffle([...ANIMALS],rng);if(o.difficulty==='rookie')return shuffled;let board=o.board.map(p=>p?{...p}:null),remaining=[...shuffled],order:Animal[]=[];
 while(remaining.length){const options=remaining.map(card=>{const moves=legalJanggiMoves(board,o.actorId,card),best=moves.map(move=>({move,value:boardValue(appliedBoard(board,move),o)})).sort((a,b)=>b.value-a.value);return {card,value:best[0]?.value??-1000,move:best[0]?.move};}).sort((a,b)=>b.value-a.value);const option=options[0]!;order.push(option.card);remaining=remaining.filter(c=>c!==option.card);if(option.move)board=appliedBoard(board,option.move);}return order;
}
export function chooseJanggiMoveLegacyV40(o:JanggiObservation,rng:RandomSource):JanggiMove {
 const card=o.current?.cards[o.actorId];if(!card)throw Error('当前动物卡尚未公开。');const moves=legalJanggiMoves(o.board,o.actorId,card);if(!moves.length)throw Error('本步应自动跳过。');const policy=mentalPolicy(o.actor,{gameId:'cardJanggi',round:o.round,opponentId:o.opponentId});
 if(o.difficulty==='rookie'&&rng()<.55||policy?.collapse==='ALL_IN')return moves[Math.floor(rng()*moves.length)]!;
 const publicReply=o.pairTurn===0?o.current?.cards[o.opponentId]:undefined,known=o.peek.find(p=>p.index===o.index+1)?.animal,possible=publicReply?[publicReply]:known?[known]:o.opponentRemaining;
 const scored=moves.map(move=>{const next=appliedBoard(o.board,move);let value=boardValue(next,o);if(o.difficulty==='god'&&Math.abs(value)<90000){let worst=Infinity;for(const replyCard of possible)for(const reply of legalJanggiMoves(next,o.opponentId,replyCard)){const after=appliedBoard(next,reply);worst=Math.min(worst,boardValue(after,o));}if(Number.isFinite(worst))value=value*.2+worst*.8;}else if(Math.abs(value)<90000){const king=next.findIndex(p=>p?.ownerId===o.actorId&&p.king);if(possible.some(c=>legalJanggiMoves(next,o.opponentId,c).some(m=>m.to===king)))value-=65;}return {move,value:value+(rng()-.5)*(o.difficulty==='god'?.01:2)};}).sort((a,b)=>b.value-a.value);return scored[0]!.move;
}
export type JanggiAiAction={kind:'ORDER';order:Animal[]}|{kind:'MOVE';move:JanggiMove};
export function chooseJanggiActionLegacyV40(o:JanggiObservation,rng:RandomSource):JanggiAiAction{return o.status==='PLAN'?{kind:'ORDER',order:chooseJanggiOrder(o,rng)}:{kind:'MOVE',move:chooseJanggiMove(o,rng)};}
export const applyJanggiAi=(s:JanggiState,id:string,a:JanggiAiAction)=>a.kind==='ORDER'?lockJanggiOrder(s,id,a.order):moveJanggi(s,id,a.move);
export function getJanggiPublicView(s:JanggiState,id=s.players.find(p=>p.isHuman)?.id??s.players[0]!.id){const o=buildJanggiObservation(s,id),pair=o.current,visible=o.reveals.filter(r=>r.hand===s.hand&&r.cycle===s.cycle);return {gameId:s.gameId,round:s.round,hand:s.hand,handPly:s.handPly,cycle:s.cycle,index:s.index,status:s.status,turn:s.turn,firstId:s.firstId,priorityId:s.priorityId,winnerId:s.winnerId,board:o.board,own:{id,order:o.ownOrder,locked:o.locked[id]},opponent:{id:o.opponentId,locked:o.locked[o.opponentId],slots:ANIMALS.map((_,i)=>visible.find(r=>r.index===i)?.cards[o.opponentId]??null)},current:pair,peek:o.peek,actors:s.players.map(p=>({id:p.id,name:p.name,wins:s.wins[p.id]!,captures:s.captures[p.id]!,pieces:o.board.filter(q=>q?.ownerId===p.id).length})),last:s.events.at(-1)?clone(s.events.at(-1)!):null,planned:s.plans.some(p=>p.actorId===id&&p.hand===s.hand&&p.cycle===s.cycle),moves:pair&&s.turn===id?legalJanggiMoves(o.board,id,pair.cards[id]!):[]};}
export function getJanggiLedger(s:JanggiState):LedgerFrame{return {gameId:s.gameId,matchId:s.matchId,round:s.round,actors:s.players.map(p=>({id:p.id,name:p.name})),events:s.events.flatMap(e=>[{id:`${e.id}:play`,actorId:e.actorId,round:e.round,kind:'play' as const,value:e.kind==='MOVE'?1:0,label:`公开${ANIMAL_NAMES[e.animal]}${e.kind==='SKIP'?'无步跳过':'行棋'}`},...(e.capturedId?[{id:`${e.id}:capture`,actorId:e.actorId,round:e.round,kind:'capture' as const,value:1,label:e.capturedKing?'吃大棋':'吃卫'}]:[])])};}
export function getJanggiRecap(runtime:PluginRuntimeSnapshot,players:readonly Player[],id='human'):RoundRecap|null {const s=runtime.state as JanggiState,e=s.events.at(-1);if(!e)return null;const name=(id:string)=>players.find(p=>p.id===id)?.name??'该席',result=!!e.handWinner,rows=players.map(p=>highlight(p.id,p.name,result?Number(e.handWinner===p.id):Number(e.actorId===p.id&&!!e.capturedId),result?e.wins[p.id]!:e.captures[p.id]!,result?'盘':'枚吃子',e.handWinner===p.id)),reason=e.reason==='CAPTURE_KING'?'大棋被吃，单盘结束':e.reason==='KING_GOAL'?'大棋抵达敌方初始王位':e.reason==='LIMIT'?'100步上限，按子数／王距／公示席终裁':e.reason==='REPEAT'?'公开局面第三次重复，按子数／王距／公示席终裁':e.kind==='SKIP'?`${ANIMAL_NAMES[e.animal]}无合法落点，被迫跳过`:`公开${ANIMAL_NAMES[e.animal]}：${e.from!+1}→${e.to!+1}格${e.capturedId?`，吃掉${e.capturedKing?'大棋':'一枚卫'}`:'，未吃子'}`;return {id:recapId(runtime,e.round,`event:${e.id}`),gameId:s.gameId,round:e.round,roundLabel:result?`第 ${e.hand} 盘结算`:`第 ${e.hand} 盘 · 步 ${e.id} 战报`,winnerTitle:result?`${name(e.handWinner!)} 赢下本盘`:`${name(e.actorId)} ${e.kind==='SKIP'?'跳过':'行棋'}`,reasonSummary:reason,playerDelta:rows.find(p=>p.actorId===id)!.text,highlights:prioritizeHighlights(rows,id),mode:result?'popup':'banner',details:[`五步循环${e.cycle}，当前已亮第${e.index+1}对卡；未来暗排仍封存。`,`盘比分 ${players.map(p=>`${p.name} ${e.wins[p.id]}`).join('／')}`]};}
export function getJanggiResult(s:JanggiState):MinigameResult {if(s.status!=='FINISHED'||!s.winnerId)throw Error('尚未决出两盘胜者。');const id=s.players.find(p=>p.isHuman)?.id??'',moves=s.events.filter(e=>e.actorId===id&&e.kind==='MOVE'),peeks=s.peeks[id]?.length??0;return {winnerIds:[s.winnerId],loserId:enemy(s,s.winnerId),pieceRewards:{},playerStatsDelta:{bluffsAttempted:s.plans.filter(p=>p.actorId===id).length,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:peeks},profileDelta:{janggiHands:s.handResults.length,janggiMoves:moves.length,janggiCaptures:s.captures[id]??0,janggiOrders:s.commands.filter(c=>c.kind==='ORDER'&&c.actorId===id).length,janggiPeeks:peeks,janggiRushes:s.handResults.filter(h=>h.winnerId===id&&h.reason==='KING_GOAL').length}as MinigameResult['profileDelta'],summaryLog:s.handResults.map(h=>`第${h.hand}盘：${s.players.find(p=>p.id===h.winnerId)!.name}${h.reason==='CAPTURE_KING'?'吃王':h.reason==='KING_GOAL'?'抵达王位':'依公开终裁'}获胜。`)};}
export function validateJanggiRuntime(value:unknown,players?:readonly Player[],matchId?:string):value is JanggiState {try{if(!record(value))return false;const s=value as unknown as JanggiState;if(s.gameId!=='cardJanggi'||s.rulesVersion!==1||!validM3Players(s.players,2,players)||typeof s.matchId!=='string'||matchId&&s.matchId!==matchId||!integer(s.day,1,100)||!integer(s.rngSeed,0,0xffffffff)||!['rookie','pro','god'].includes(s.difficulty)||!Array.isArray(s.contracts)||!Array.isArray(s.commands)||s.commands.length>4096)return false;
 let r=createCardJanggi(s);for(const c of s.commands){if(!record(c))return false;if(c.kind==='DRAFT')r=draftJanggiOrder(r,c.actorId,c.order);else if(c.kind==='ORDER')r=lockJanggiOrder(r,c.actorId,c.order);else if(c.kind==='MOVE')r=moveJanggi(r,c.actorId,c.move);else if(c.kind==='NEXT')r=advanceJanggiHand(r);else if(c.kind==='PLAN')r=planJanggiChain(r,c.actorId);else if(c.kind==='PEEK'){r.players=r.players.map(p=>p.id===c.actorId?{...p,pieces:[{id:'audit',source:'TRADE',glyphId:'NONE',isFlipped:false,rotation:0}]}:p);r=burnJanggiPeek(r,c.actorId);}else return false;}
 const keys=['status','round','hand','handPly','cycle','index','pairTurn','turn','firstId','initialFirstId','priorityId','winnerId','board','orders','locked','reveals','handResults','wins','captures','events','positions','peeks','peekSlots','burnRounds','plans','commands']as const,uses=(v:LoopholeRuntime|undefined)=>(v?.uses??[]).map(u=>[u.gameId,u.round,u.humanId,u.targetId,u.accepted,u.fulfilled,u.benefit]);return keys.every(k=>JSON.stringify(r[k])===JSON.stringify(s[k]))&&JSON.stringify(uses(r.loopholes))===JSON.stringify(uses(s.loopholes));
 }catch{return false;}}

export function chooseJanggiOrder(o:JanggiObservation,rng:RandomSource):Animal[]{return selectLegacyUtility("cardJanggi",o,rng,brainRng=>chooseJanggiOrderLegacyV40(o,brainRng));}

export function chooseJanggiMove(o:JanggiObservation,rng:RandomSource):JanggiMove{return selectLegacyUtility("cardJanggi",o,rng,brainRng=>chooseJanggiMoveLegacyV40(o,brainRng));}

export function chooseJanggiAction(o:JanggiObservation,rng:RandomSource):JanggiAiAction{return selectLegacyUtility("cardJanggi",o,rng,brainRng=>chooseJanggiActionLegacyV40(o,brainRng));}
