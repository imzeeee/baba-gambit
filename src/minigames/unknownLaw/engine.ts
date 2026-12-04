import {selectLegacyUtility} from '../../ai/kernel/legacy';
import {registerEngineRuntime} from '../../v2/engineRuntimeRegistry';
import type {Player} from '../../types/game';
import type {MinigameResult} from '../../types/minigame';
import type {DeathMatchInitContext} from '../../v2/pluginTypes';
import type {DifficultyLevel} from '../../v2/types';
import type {LedgerFrame} from '../../v3/ledger';
import {validM3Players,record} from '../../m3/validation';
import {createSeededRng,shuffle,type RandomSource} from '../../utils/rng';
import {mentalPolicy} from '../../v3/psychology/decision';
import {latestLoophole,changeLoophole,type WithLoopholes} from '../../v3/intrigue/loopholeTypes';
import {LAW_IDS,LAW_DEFINITIONS,type LawId} from './data';
export type CubeColor='RED'|'BLUE'|'GREEN'|'YELLOW'|'PURPLE'|'WHITE';
export type BoardColor=CubeColor|'BLACK';
export type Direction='UP'|'RIGHT'|'DOWN'|'LEFT';
export interface Cube {top:CubeColor;bottom:CubeColor;front:CubeColor;back:CubeColor;left:CubeColor;right:CubeColor}
export interface UnknownMove {direction:Direction;distance:1|2}
export interface LawTrigger {action:number;slot:number;actorId:string;effect:string}
export interface UnknownHistory {round:number;actorId:string;from:number;to:number;direction:Direction;distance:1|2;pushedIds:string[];exiledIds:string[];triggerSlots:number[];winnerId:string|null}
export interface UnknownState extends WithLoopholes {
 gameId:'unknownLaw';contracts:[];rulesVersion:1;matchId:string;players:Player[];day:number;difficulty:DifficultyLevel;rngSeed:number;modifier?:DeathMatchInitContext['modifier'];
 status:'PLAYING'|'FINISHED';round:number;actionCount:number;turn:string;board:BoardColor[];positions:Record<string,number>;starts:Record<string,number>;cubes:Record<string,Cube>;
 secretLaws:LawId[];revealedSlots:number[];triggers:LawTrigger[];history:UnknownHistory[];dashReady:Record<string,boolean>;extraChain:number;triggerCounts:Record<string,number>;exileCounts:Record<string,number>;
 decodeRounds:Record<string,number[]>;decodeSlots:Record<string,number[]>;winnerId:string|null;priorityId:string;
}
const copy=<T,>(v:T):T=>structuredClone(v);
export const DIRECTIONS:readonly Direction[]=['UP','RIGHT','DOWN','LEFT'];
const COLORS:readonly CubeColor[]=['RED','BLUE','GREEN','YELLOW','PURPLE','WHITE'];
const delta:Record<Direction,[number,number]>={UP:[-1,0],RIGHT:[0,1],DOWN:[1,0],LEFT:[0,-1]};
const integer=(v:unknown,min=0,max=10000):v is number=>Number.isSafeInteger(v)&&Number(v)>=min&&Number(v)<=max;
export const initialCube=():Cube=>({top:'RED',bottom:'BLUE',front:'GREEN',back:'YELLOW',left:'PURPLE',right:'WHITE'});
export function rollCube(c:Cube,d:Direction):Cube {
 if(!DIRECTIONS.includes(d))throw Error('方向无效。');
 if(d==='UP')return {...c,top:c.front,back:c.top,bottom:c.back,front:c.bottom};
 if(d==='DOWN')return {...c,top:c.back,front:c.top,bottom:c.front,back:c.bottom};
 if(d==='RIGHT')return {...c,top:c.left,right:c.top,bottom:c.right,left:c.bottom};
 return {...c,top:c.right,left:c.top,bottom:c.left,right:c.bottom};
}
export const centerDistance=(cell:number)=>Math.abs(Math.floor(cell/7)-3)+Math.abs(cell%7-3);
export const inInnerRing=(cell:number)=>Math.max(Math.abs(Math.floor(cell/7)-3),Math.abs(cell%7-3))<=1;
export function nextCell(cell:number,d:Direction):number|null {const[dr,dc]=delta[d],r=Math.floor(cell/7)+dr,c=cell%7+dc;return r>=0&&r<7&&c>=0&&c<7?r*7+c:null;}
export function unknownBoard():BoardColor[]{return Array.from({length:49},(_,i)=>{const r=Math.floor(i/7),c=i%7,ring=Math.max(Math.abs(r-3),Math.abs(c-3));return ring===0?'BLACK':ring===3?'WHITE':ring===2?'RED':r===3?'PURPLE':c===3?'YELLOW':r===c?'BLUE':'GREEN';});}
const other=(s:Pick<UnknownState,'players'>,id:string)=>s.players.find(p=>p.id!==id)!.id;
export function createUnknownLaw(ctx:DeathMatchInitContext):UnknownState {
 if(!validM3Players(ctx.players,2))throw Error('未知法则需要两名不同参赛者。');
 const players=copy(ctx.players).sort((a,b)=>Number(b.isHuman)-Number(a.isHuman)),ids=players.map(p=>p.id),rng=createSeededRng(`${ctx.rngSeed??1}:unknown`);
 return {gameId:'unknownLaw',contracts:[],rulesVersion:1,matchId:ctx.matchId,players,day:ctx.day,difficulty:ctx.difficulty??'pro',rngSeed:ctx.rngSeed??1,...(ctx.modifier?{modifier:copy(ctx.modifier)}:{}),status:'PLAYING',round:1,actionCount:0,turn:ids[0]!,board:unknownBoard(),positions:{[ids[0]!]:45,[ids[1]!]:3},starts:{[ids[0]!]:45,[ids[1]!]:3},cubes:Object.fromEntries(ids.map(id=>[id,initialCube()])),secretLaws:shuffle(LAW_IDS,rng).slice(0,4),revealedSlots:[],triggers:[],history:[],dashReady:Object.fromEntries(ids.map(id=>[id,false])),extraChain:0,triggerCounts:Object.fromEntries(ids.map(id=>[id,0])),exileCounts:Object.fromEntries(ids.map(id=>[id,0])),decodeRounds:{},decodeSlots:{},winnerId:null,priorityId:ids[rng()<.5?0:1]!};
}
interface PhysicalState {players:readonly Pick<Player,'id'>[];positions:Record<string,number>;cubes:Record<string,Cube>;dashReady:Record<string,boolean>}
export function unknownPhysicalMove(s:PhysicalState,id:string,move:UnknownMove){
 if(!s.players.some(p=>p.id===id)||!DIRECTIONS.includes(move.direction)||![1,2].includes(move.distance)||move.distance===2&&!s.dashReady[id])throw Error('这一步不在合法翻滚路径内。');
 const positions={...s.positions},cubes=Object.fromEntries(Object.entries(s.cubes).map(([id,c])=>[id,{...c}])),foe=s.players.find(p=>p.id!==id)!.id,pushedIds:string[]=[];
 for(let i=0;i<move.distance;i++){const dest=nextCell(positions[id]!,move.direction);if(dest===null)throw Error('不能滚出边界。');if(dest===positions[foe]){const push=nextCell(dest,move.direction);if(push===null)throw Error('对手身后没有可推空间。');positions[foe]=push;if(!pushedIds.includes(foe))pushedIds.push(foe);}positions[id]=dest;cubes[id]=rollCube(cubes[id]!,move.direction);}
 return {positions,cubes,pushedIds};
}
export function legalUnknownMoves(s:PhysicalState,id:string):UnknownMove[]{const out:UnknownMove[]=[];for(const direction of DIRECTIONS)for(const distance of [1,2] as const){try{unknownPhysicalMove(s,id,{direction,distance});out.push({direction,distance});}catch{/* Illegal public physics is excluded. */}}return out;}
function adjacentColors(board:readonly BoardColor[],cell:number):BoardColor[]{const r=Math.floor(cell/7),c=cell%7,out:BoardColor[]=[];for(let dr=-1;dr<=1;dr++)for(let dc=-1;dc<=1;dc++)if((dr||dc)&&r+dr>=0&&r+dr<7&&c+dc>=0&&c+dc<7)out.push(board[(r+dr)*7+c+dc]!);return out;}
export function hasColorLine(board:readonly BoardColor[],cell:number,color:CubeColor):boolean {
 const r=Math.floor(cell/7),c=cell%7;for(const[dr,dc]of [[1,0],[0,1],[1,1],[1,-1]])for(let start=-2;start<=0;start++){let ok=true;for(let k=0;k<3;k++){const rr=r+(start+k)*dr!,cc=c+(start+k)*dc!;if(rr<0||rr>=7||cc<0||cc>=7||board[rr*7+cc]!==color)ok=false;}if(ok)return true;}return false;
}
function returnCell(s:Pick<UnknownState,'starts'|'positions'>,id:string):number {const occupied=new Set(Object.entries(s.positions).filter(([who])=>who!==id).map(([,p])=>p)),start=s.starts[id]!;if(!occupied.has(start))return start;return Array.from({length:49},(_,i)=>i).filter(i=>(i<7||i>=42||i%7===0||i%7===6)&&!occupied.has(i)).sort((a,b)=>Math.abs(Math.floor(a/7)-Math.floor(start/7))+Math.abs(a%7-start%7)-Math.abs(Math.floor(b/7)-Math.floor(start/7))-Math.abs(b%7-start%7)||a-b)[0]!;}
/** Bounded rule evaluation is shared with known-rule AI prediction. No recursive remote moves. */
export function evaluateUnknownLaws(input:UnknownState,id:string,from:number,physical:ReturnType<typeof unknownPhysicalMove>,laws:readonly LawId[]=input.secretLaws){
 const positions={...physical.positions},cubes=copy(physical.cubes),triggers:LawTrigger[]=[],exiledIds:string[]=[],pushedIds=[...physical.pushedIds],foe=other(input,id),dashReady={...input.dashReady,[id]:false};let extra=false;
 const trigger=(law:LawId,actorId:string,effect:string)=>{const slot=laws.indexOf(law);if(slot>=0&&!triggers.some(t=>t.slot===slot&&t.actorId===actorId))triggers.push({action:input.actionCount+1,slot,actorId,effect});};
 const exile=(who:string,whiteTop:boolean)=>{if(!laws.includes('EXILE')||!(input.board[positions[who]!] ==='WHITE'||whiteTop&&cubes[who]!.top==='WHITE'))return false;positions[who]=returnCell({...input,positions},who);if(!exiledIds.includes(who))exiledIds.push(who);trigger('EXILE',who,'退回起点');return true;};
 // Physical pushes trigger only the destination white-cell condition, never a new roll.
 for(const who of physical.pushedIds)exile(who,false);
 const exiled=exile(id,true);
 if(!exiled){
  if(laws.includes('SWAP')&&!adjacentColors(input.board,positions[id]!).includes(cubes[id]!.top)){const c=cubes[id]!;cubes[id]={...c,top:c.bottom,bottom:c.top};trigger('SWAP',id,'顶底互换');}
  if(laws.includes('REMOTE')&&(cubes[id]!.top==='YELLOW'||adjacentColors(input.board,positions[id]!).filter(c=>c===cubes[id]!.top).length>=2)){
   const dest=DIRECTIONS.map((d,i)=>({cell:nextCell(positions[foe]!,d),i})).filter((x):x is {cell:number;i:number}=>x.cell!==null&&x.cell!==positions[id]&&centerDistance(x.cell)>centerDistance(positions[foe]!)).sort((a,b)=>centerDistance(b.cell)-centerDistance(a.cell)||a.i-b.i)[0];
   if(dest){positions[foe]=dest.cell;if(!pushedIds.includes(foe))pushedIds.push(foe);trigger('REMOTE',id,'对手被推离中心');exile(foe,false);}
  }
  if(laws.includes('EXTRA')&&input.extraChain===0&&hasColorLine(input.board,positions[id]!,cubes[id]!.top)){extra=true;trigger('EXTRA',id,'获得一次再动');}
  if(laws.includes('DASH')&&input.board[positions[id]!]===cubes[id]!.top){dashReady[id]=true;trigger('DASH',id,'下次可直线冲刺');}
  if(laws.includes('BOUNCE')&&inInnerRing(from)&&input.board[positions[id]!] ==='RED'&&cubes[id]!.top!=='RED'&&positions[foe]!==from){positions[id]=from;trigger('BOUNCE',id,'位置弹回，朝向保留');}
 }
 return {positions,cubes,triggers,pushedIds,exiledIds,dashReady,extra};
}
function adjudicateUnknown(s:UnknownState):string {return [...s.players].sort((a,b)=>centerDistance(s.positions[a.id]!)-centerDistance(s.positions[b.id]!)||s.triggerCounts[b.id]!-s.triggerCounts[a.id]!||(a.id===s.priorityId?-1:1))[0]!.id;}
export function applyUnknownMove(s:UnknownState,id:string,direction:Direction,distance:1|2=1):UnknownState {
 if(s.status!=='PLAYING'||s.turn!==id)throw Error('当前不是你的翻滚行动。');
 const from=s.positions[id]!,physical=unknownPhysicalMove(s,id,{direction,distance}),out=evaluateUnknownLaws(s,id,from,physical),actionCount=s.actionCount+1,triggerCounts={...s.triggerCounts},exileCounts={...s.exileCounts};
 for(const t of out.triggers)triggerCounts[t.actorId]!++;for(const who of out.exiledIds)exileCounts[who]!++;
 const revealedSlots=[...s.revealedSlots];if(actionCount%3===0){const slot=s.secretLaws.findIndex((_,i)=>!revealedSlots.includes(i));if(slot>=0)revealedSlots.push(slot);}
 let next:UnknownState={...s,positions:out.positions,cubes:out.cubes,dashReady:out.dashReady,triggerCounts,exileCounts,actionCount,round:actionCount+1,revealedSlots:revealedSlots.sort((a,b)=>a-b),triggers:[...s.triggers,...out.triggers],extraChain:out.extra?1:0,turn:out.extra?id:other(s,id)};
 const center=next.players.find(p=>next.positions[p.id]===24);const winnerId=center?.id??(actionCount>=30?adjudicateUnknown(next):null);
 next={...next,status:winnerId?'FINISHED':'PLAYING',winnerId,history:[...s.history,{round:s.round,actorId:id,from,to:next.positions[id]!,direction,distance,pushedIds:out.pushedIds,exiledIds:out.exiledIds,triggerSlots:[...new Set(out.triggers.map(t=>t.slot))],winnerId}],players:s.players.map(p=>({...p,emotion:winnerId?(p.id===winnerId?'smirk':'tilt'):out.exiledIds.includes(p.id)?'sweat':p.emotion}))};
 const use=latestLoophole(next,'unknownLaw',s.round);if(use)next=changeLoophole(next,'unknownLaw',s.round,{fulfilled:true,benefit:out.pushedIds.includes(other(s,id))&&out.exiledIds.includes(other(s,id))});return next;
}
export function planUnknownExile(s:UnknownState,id:string):UnknownState {if(s.status!=='PLAYING'||s.turn!==id||latestLoophole(s,'unknownLaw',s.round))throw Error('只能在己方行动前登记一次推子计划。');return {...s,loopholes:{version:1,uses:[...(s.loopholes?.uses??[]),{gameId:'unknownLaw',round:s.round,humanId:id,targetId:other(s,id),accepted:true}]}};}
export function canDecodeUnknown(s:UnknownState,id:string):boolean {return s.status==='PLAYING'&&s.turn===id&&!s.modifier?.disablePieceBurn&&!s.decodeRounds[id]?.includes(s.round)&&s.revealedSlots.length<4&&!!s.players.find(p=>p.id===id)?.pieces.length;}
export function burnUnknownDecode(s:UnknownState,id:string,slot?:number):UnknownState {if(!canDecodeUnknown(s,id))throw Error('本步已解、未知条目已清空或匹斯不足。');const chosen=slot??s.secretLaws.findIndex((_,i)=>!s.revealedSlots.includes(i));if(!integer(chosen,0,3)||s.revealedSlots.includes(chosen))throw Error('该条已公开，不收重复解密费。');return {...s,players:s.players.map(p=>p.id===id?{...p,pieces:p.pieces.slice(1)}:p),revealedSlots:[...s.revealedSlots,chosen].sort((a,b)=>a-b),decodeRounds:{...s.decodeRounds,[id]:[...(s.decodeRounds[id]??[]),s.round]},decodeSlots:{...s.decodeSlots,[id]:[...(s.decodeSlots[id]??[]),chosen]}};}
const publicHistory=(s:UnknownState)=>s.history.map(h=>({round:h.round,actorId:h.actorId,from:h.from,to:h.to,direction:h.direction,distance:h.distance,pushedIds:[...h.pushedIds],exiledIds:[...h.exiledIds],triggerSlots:[...h.triggerSlots],winnerId:h.winnerId}));
export function getUnknownPublicView(s:UnknownState,viewerId=s.players.find(p=>p.isHuman)?.id??s.players[0]!.id){
 return {gameId:s.gameId,matchId:s.matchId,status:s.status,round:s.round,actionCount:s.actionCount,turn:s.turn,viewerId,board:[...s.board],actors:s.players.map(p=>({id:p.id,name:p.name,codename:p.codename,position:s.positions[p.id]!,start:s.starts[p.id]!,cube:{...s.cubes[p.id]!},triggers:s.triggerCounts[p.id]!,exiles:s.exileCounts[p.id]!,pieces:p.pieces.length})),
 rules:Array.from({length:4},(_,slot)=>{const revealed=s.revealedSlots.includes(slot);return {slot,revealed,...(revealed?{name:LAW_DEFINITIONS[s.secretLaws[slot]!]!.name,text:LAW_DEFINITIONS[s.secretLaws[slot]!]!.text}:{}),events:s.triggers.filter(t=>t.slot===slot).map(t=>({action:t.action,actorId:t.actorId,effect:t.effect}))};}),
 legalMoves:s.status==='PLAYING'&&s.turn===viewerId?legalUnknownMoves(s,viewerId):[],dash:s.dashReady[viewerId]??false,history:publicHistory(s),winnerId:s.winnerId,priorityId:s.priorityId,canDecode:canDecodeUnknown(s,viewerId)};
}
export function buildUnknownObservation(s:UnknownState,id:string){const p=s.players.find(p=>p.id===id);if(!p)throw Error('观察席位无效。');const view=getUnknownPublicView(s,id);return {...view,actorId:id,difficulty:s.difficulty,knownLaws:view.rules.filter(r=>r.revealed).map(r=>({slot:r.slot,law:s.secretLaws[r.slot]!})),personality:{...p.personality},...(p.aiBrain?{aiBrain:copy(p.aiBrain)}:{}),...(p.psyche?{mentalActor:{id:p.id,personality:{...p.personality},psyche:copy(p.psyche),...(p.aiBrain?{aiBrain:copy(p.aiBrain)}:{})}}:{})};}
export type UnknownObservation=ReturnType<typeof buildUnknownObservation>;
/** Learn only effects already witnessed on the public board; an unopened slot is never consulted. */
export function inferObservedLaws(o:UnknownObservation):LawId[]{
 const clues:Record<string,LawId>={'退回起点':'EXILE','顶底互换':'SWAP','对手被推离中心':'REMOTE','获得一次再动':'EXTRA','下次可直线冲刺':'DASH','位置弹回，朝向保留':'BOUNCE'};
 return [...new Set([...o.knownLaws.map(l=>l.law),...(o.difficulty==='rookie'?[]:o.rules.flatMap(r=>r.events.map(e=>clues[e.effect]).filter((law):law is LawId=>!!law)))])];
}
/** Scoring uses public geometry and revealed rules, never the hidden judge array. */
export function chooseUnknownMoveLegacyV40(o:UnknownObservation,rng:RandomSource):UnknownMove {
 const mine=o.actors.find(p=>p.id===o.actorId)!,foe=o.actors.find(p=>p.id!==o.actorId)!,positions=Object.fromEntries(o.actors.map(p=>[p.id,p.position])),cubes=Object.fromEntries(o.actors.map(p=>[p.id,p.cube])),dashReady={[o.actorId]:o.dash},policy=o.mentalActor?mentalPolicy(o.mentalActor,{gameId:'unknownLaw',round:o.round}):null;
 const learned=new Set(inferObservedLaws(o));
 const ranked=o.legalMoves.map(move=>{const physical=unknownPhysicalMove({players:o.actors,positions,cubes,dashReady},o.actorId,move),cell=physical.positions[o.actorId]!,top=physical.cubes[o.actorId]!.top;
 let u=(12-centerDistance(cell))*10+(physical.pushedIds.length?8:0)+(cell===24?500:0);
 if(learned.has('EXILE')&&(top==='WHITE'||o.board[cell]==='WHITE'))u-=150;
 if(learned.has('BOUNCE')&&inInnerRing(mine.position)&&o.board[cell]==='RED'&&top!=='RED')u-=40;
 if(o.difficulty==='god'){if(learned.has('REMOTE')&&(top==='YELLOW'||adjacentColors(o.board,cell).filter(c=>c===top).length>=2))u+=18;if(learned.has('DASH')&&o.board[cell]===top)u+=12;u-=Math.max(0,3-centerDistance(foe.position))*3;if(learned.has('EXILE')&&physical.pushedIds.includes(foe.id)&&o.board[physical.positions[foe.id]!]==='WHITE')u+=55;}
 if(policy?.collapse==='ALL_IN')u+=physical.pushedIds.length*15;return {move,u:u+rng()*(o.difficulty==='rookie'?65:o.difficulty==='pro'?12:2)};
 }).sort((a,b)=>b.u-a.u);if(!ranked[0])throw Error('没有合法方向。');return ranked[0].move;
}
export function getUnknownLedger(s:UnknownState,_viewerId?:string):LedgerFrame{return {gameId:s.gameId,matchId:s.matchId,round:s.round,actors:s.players.map(p=>({id:p.id,name:p.name})),events:publicHistory(s).flatMap(h=>[{id:`${h.round}:move`,actorId:h.actorId,round:h.round,kind:'play' as const,value:h.distance,label:`翻滚至${h.to+1}格`},...h.pushedIds.map(actorId=>({id:`${h.round}:pushed:${actorId}`,actorId,round:h.round,kind:'play' as const,label:'公开推移'})),...h.exiledIds.map(actorId=>({id:`${h.round}:exiled:${actorId}`,actorId,round:h.round,kind:'play' as const,label:'公开退回起点'}))])};}
export function getUnknownResult(s:UnknownState):MinigameResult {if(s.status!=='FINISHED'||!s.winnerId)throw Error('竞速尚未裁决。');const human=s.players.find(p=>p.isHuman),id=human?.id;return {winnerIds:[s.winnerId],loserId:other(s,s.winnerId),pieceRewards:{},playerStatsDelta:{bluffsAttempted:0,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:id?s.decodeRounds[id]?.length??0:0},summaryLog:[...s.history.map(h=>`未知法则第${h.round}步：${s.players.find(p=>p.id===h.actorId)!.name}翻滚，触发${h.triggerSlots.length}条编号规则。`),`${s.players.find(p=>p.id===s.winnerId)!.name}完成清算。`],profileDelta:id?{unknownMoves:s.history.filter(h=>h.actorId===id).length,unknownTriggers:s.triggerCounts[id],unknownPushes:s.history.filter(h=>h.actorId===id).reduce((n,h)=>n+h.pushedIds.length,0),unknownExiles:s.exileCounts[id],unknownDecodes:s.decodeRounds[id]?.length??0}:{}};}
export function validateUnknownRuntime(raw:unknown,expected?:readonly Player[],matchId?:string):raw is UnknownState {
 try{return validateData(raw,expected,matchId);}catch{return false;}
}
function validateData(raw:unknown,expected?:readonly Player[],matchId?:string):raw is UnknownState {
 if(!record(raw))return false;const s=raw as unknown as UnknownState;
 if(s.gameId!=='unknownLaw'||s.rulesVersion!==1||!validM3Players(s.players,2,expected)||typeof s.matchId!=='string'||matchId&&s.matchId!==matchId||!integer(s.day,1,100)||!integer(s.rngSeed,0,0xffffffff)||!['rookie','pro','god'].includes(s.difficulty)||!['PLAYING','FINISHED'].includes(s.status)||!integer(s.actionCount,0,30)||s.round!==s.actionCount+1||!Array.isArray(s.board)||s.board.length!==49||!s.board.every(c=>c==='BLACK'||COLORS.includes(c))||s.board[24]!=='BLACK'||!Array.isArray(s.secretLaws)||s.secretLaws.length!==4||new Set(s.secretLaws).size!==4||!s.secretLaws.every(l=>LAW_IDS.includes(l)))return false;
 const ids=s.players.map(p=>p.id),map=(v:unknown)=>record(v)&&Object.keys(v).length===2&&ids.every(id=>Object.hasOwn(v,id));
 if(![s.positions,s.starts,s.cubes,s.dashReady,s.triggerCounts,s.exileCounts].every(map)||!ids.every(id=>integer(s.positions[id],0,48)&&integer(s.starts[id],0,48)&&record(s.cubes[id])&&new Set(Object.values(s.cubes[id]!)).size===6&&['top','bottom','front','back','left','right'].every(k=>COLORS.includes(s.cubes[id]![k as keyof Cube]))&&typeof s.dashReady[id]==='boolean'&&integer(s.triggerCounts[id],0,180)&&integer(s.exileCounts[id],0,60))||s.positions[ids[0]!]===s.positions[ids[1]!]||!ids.includes(s.turn)||!ids.includes(s.priorityId)||!integer(s.extraChain,0,1)||!Array.isArray(s.history)||s.history.length!==s.actionCount||!Array.isArray(s.triggers)||!Array.isArray(s.revealedSlots)||new Set(s.revealedSlots).size!==s.revealedSlots.length||!s.revealedSlots.every(v=>integer(v,0,3))||!record(s.decodeRounds)||!record(s.decodeSlots))return false;
 for(const id of Object.keys(s.decodeRounds)){if(!ids.includes(id)||!Array.isArray(s.decodeRounds[id])||!Array.isArray(s.decodeSlots[id])||s.decodeRounds[id]!.length!==s.decodeSlots[id]!.length||new Set(s.decodeRounds[id]).size!==s.decodeRounds[id]!.length||new Set(s.decodeSlots[id]).size!==s.decodeSlots[id]!.length||!s.decodeRounds[id]!.every(r=>integer(r,1,s.round))||!s.decodeSlots[id]!.every(slot=>integer(slot,0,3)&&s.revealedSlots.includes(slot)))return false;}
 if(Object.keys(s.decodeSlots).some(id=>!s.decodeRounds[id]))return false;
 const base=createUnknownLaw({players:s.players,contracts:[],day:s.day,matchId:s.matchId,rngSeed:s.rngSeed,difficulty:s.difficulty,modifier:s.modifier});
 if(JSON.stringify(base.board)!==JSON.stringify(s.board)||JSON.stringify(base.starts)!==JSON.stringify(s.starts)||JSON.stringify(base.secretLaws)!==JSON.stringify(s.secretLaws)||base.priorityId!==s.priorityId)return false;
 let replay=base;for(const h of s.history){for(const id of ids){const indices=(s.decodeRounds[id]??[]).map((r,i)=>({r,slot:s.decodeSlots[id]![i]!})).filter(x=>x.r===replay.round);for(const x of indices){if(replay.turn!==id||replay.revealedSlots.includes(x.slot))return false;replay={...replay,revealedSlots:[...replay.revealedSlots,x.slot].sort((a,b)=>a-b)};}}if(!record(h)||h.round!==replay.round||!ids.includes(h.actorId)||!DIRECTIONS.includes(h.direction)||![1,2].includes(h.distance))return false;
  replay=applyUnknownMove(replay,h.actorId,h.direction,h.distance);const last=replay.history.at(-1)!;if(JSON.stringify(last)!==JSON.stringify(h))return false;
 }
 for(const key of ['positions','cubes','dashReady','triggerCounts','exileCounts','triggers'] as const)if(JSON.stringify(replay[key])!==JSON.stringify(s[key]))return false;
 if(replay.status!==s.status||replay.winnerId!==s.winnerId||replay.turn!==s.turn||replay.extraChain!==s.extraChain)return false;
 for(const id of ids)for(const [i,r]of(s.decodeRounds[id]??[]).entries())if(r===s.round){const slot=s.decodeSlots[id]![i]!;if(s.status!=='PLAYING'||s.turn!==id||replay.revealedSlots.includes(slot))return false;replay={...replay,revealedSlots:[...replay.revealedSlots,slot]};}
 const publicSlots=new Set(replay.revealedSlots);return s.revealedSlots.length===publicSlots.size&&s.revealedSlots.every(slot=>publicSlots.has(slot));
}

registerEngineRuntime('unknownLaw', {validate: (state, matchId) => validateUnknownRuntime(state, undefined, matchId)});

export function chooseUnknownMove(o:UnknownObservation,rng:RandomSource):UnknownMove{return selectLegacyUtility("unknownLaw",o,rng,brainRng=>chooseUnknownMoveLegacyV40(o,brainRng));}
