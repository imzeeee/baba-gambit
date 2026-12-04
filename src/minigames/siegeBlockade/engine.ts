import {selectLegacyUtility} from '../../ai/kernel/legacy';
import {registerEngineRuntime} from '../../v2/engineRuntimeRegistry';
import type {DeathMatchInitContext} from '../../v2/pluginTypes';
import type {Player} from '../../types/game';
import type {MinigameResult} from '../../types/minigame';
import type {LedgerFrame} from '../../v3/ledger';
import {validM3Players,record} from '../../m3/validation';
import type {RandomSource} from '../../utils/rng';
import type {WithLoopholes} from '../../v3/intrigue/loopholeTypes';

export type SiegeSeat=0|1;
export interface SiegeAction {from:number;to:number;wall:string}
export interface SiegeTurn extends SiegeAction {round:number;actorId:string;zeroMove:boolean;territoryBefore:[number,number];territoryAfter:[number,number]}
export interface SiegePosition {board:(SiegeSeat|null)[];walls:string[]}
export interface SiegeState extends SiegePosition,WithLoopholes {
 gameId:'siegeBlockade';contracts:[];rulesVersion:1;matchId:string;day:number;players:Player[];difficulty:'rookie'|'pro'|'god';rngSeed:number;
 modifier?:DeathMatchInitContext['modifier'];status:'SETUP'|'PLAYING'|'FINISHED';setupIndex:number;setupPlacements:number[];
 turn:SiegeSeat;round:number;history:SiegeTurn[];blastUsedIds:string[];blasts:{round:number;actorId:string;wall:string}[];
 winnerId:string|null;reason:null|'SEPARATED'|'IMMOBILE'|'MOVE_LIMIT';
}
export const SIEGE_SIZE=7,SIEGE_MAX_PLIES=96;
export const SIEGE_SETUP_ORDER:readonly SiegeSeat[]=[0,1,1,0];
const square=(v:unknown):v is number=>Number.isInteger(v)&&Number(v)>=0&&Number(v)<49;
const other=(s:SiegeSeat):SiegeSeat=>s===0?1:0;
const clone=<T,>(v:T):T=>structuredClone(v);
export const siegeWallKey=(a:number,b:number)=>`${Math.min(a,b)}:${Math.max(a,b)}`;
export function siegeNeighbors(n:number):number[]{if(!square(n))return [];const x=n%7,y=Math.floor(n/7);return [[x,y-1],[x+1,y],[x,y+1],[x-1,y]].filter(([x,y])=>x!>=0&&x!<7&&y!>=0&&y!<7).map(([x,y])=>y!*7+x!);}
export function siegeWallEnds(key:string):[number,number]|null {
 if(typeof key!=='string'||!/^\d+:\d+$/.test(key))return null;const [a,b]=key.split(':').map(Number);return square(a)&&square(b)&&a<b&&siegeNeighbors(a).includes(b)?[a,b]:null;
}
export function siegeWallOptions(p:SiegePosition,cell:number):string[]{return siegeNeighbors(cell).map(n=>siegeWallKey(cell,n)).filter(key=>!p.walls.includes(key));}
export function createSiegeBlockade(ctx:DeathMatchInitContext):SiegeState {
 if(!validM3Players(ctx.players,2))throw Error('围城封锁需要两名不同参赛者。');
 const players=clone(ctx.players).sort((a,b)=>Number(b.isHuman)-Number(a.isHuman)),board:(SiegeSeat|null)[]=Array(49).fill(null);board[0]=0;board[8]=0;board[40]=1;board[48]=1;
 return {gameId:'siegeBlockade',contracts:[],rulesVersion:1,matchId:ctx.matchId,day:ctx.day,players,difficulty:ctx.difficulty??'pro',rngSeed:ctx.rngSeed??1,...(ctx.modifier?{modifier:clone(ctx.modifier)}:{}),board,walls:[],status:'SETUP',setupIndex:0,setupPlacements:[],turn:0,round:1,history:[],blastUsedIds:[],blasts:[],winnerId:null,reason:null};
}
export function putSiegePiece(s:SiegeState,actorId:string,cell:number):SiegeState {
 if(s.status!=='SETUP'||s.players[SIEGE_SETUP_ORDER[s.setupIndex]!]!.id!==actorId||!square(cell)||s.board[cell]!==null)throw Error('布阵须按甲乙乙甲顺序落在空格。');
 const index=s.setupIndex+1,board=[...s.board];board[cell]=SIEGE_SETUP_ORDER[s.setupIndex]!;
 return {...s,board,setupIndex:index,setupPlacements:[...s.setupPlacements,cell],turn:index===4?0:SIEGE_SETUP_ORDER[index]!,status:index===4?'PLAYING':'SETUP'};
}
export function legalSiegeMoves(p:SiegePosition,from:number):number[]{
 if(!square(from)||p.board[from]===null)return [];const reached=new Set([from]),queue=[{cell:from,steps:0}],walls=new Set(p.walls);
 for(const at of queue){if(at.steps===2)continue;for(const n of siegeNeighbors(at.cell))if(!walls.has(siegeWallKey(at.cell,n))&&p.board[n]===null&&!reached.has(n)){reached.add(n);queue.push({cell:n,steps:at.steps+1});}}
 return [...reached].filter(n=>siegeWallOptions(p,n).length>0);
}
export function legalSiegeActions(p:SiegePosition,seat:SiegeSeat):SiegeAction[]{
 const actions:SiegeAction[]=[];for(let from=0;from<49;from++)if(p.board[from]===seat)for(const to of legalSiegeMoves(p,from))for(const wall of siegeWallOptions(p,to))actions.push({from,to,wall});return actions;
}
export interface SiegeComponent {cells:number[];owner:SiegeSeat|null;mixed:boolean;pieces:number}
export function siegeTerritory(p:SiegePosition):{components:SiegeComponent[];scores:[number,number];largest:[number,number];isolated:boolean;ownerByCell:(SiegeSeat|null)[]} {
 const seen=new Set<number>(),walls=new Set(p.walls),components:SiegeComponent[]=[],scores:[number,number]=[0,0],largest:[number,number]=[0,0],ownerByCell:(SiegeSeat|null)[]=Array(49).fill(null);
 for(let i=0;i<49;i++){if(seen.has(i))continue;const cells=[i];seen.add(i);for(const n of cells)for(const q of siegeNeighbors(n))if(!seen.has(q)&&!walls.has(siegeWallKey(n,q))){seen.add(q);cells.push(q);}
 const owners=new Set(cells.map(n=>p.board[n]).filter((n):n is SiegeSeat=>n!==null)),owner=owners.size===1?[...owners][0]!:null,pieces=cells.filter(n=>p.board[n]!==null).length;
 components.push({cells,owner,mixed:owners.size>1,pieces});if(owner!==null){scores[owner]+=cells.length;largest[owner]=Math.max(largest[owner],cells.length);for(const n of cells)ownerByCell[n]=owner;}}
 return {components,scores,largest,isolated:components.every(c=>!c.mixed),ownerByCell};
}
const movePosition=(p:SiegePosition,a:SiegeAction):SiegePosition=>{const board=[...p.board],piece=board[a.from]!;board[a.from]=null;board[a.to]=piece;return {board,walls:[...p.walls,a.wall]};};
const winnerSeat=(territory:ReturnType<typeof siegeTerritory>):SiegeSeat=>territory.scores[0]!==territory.scores[1]?(territory.scores[0]>territory.scores[1]?0:1):territory.largest[0]!==territory.largest[1]?(territory.largest[0]>territory.largest[1]?0:1):1;
export function applySiegeAction(s:SiegeState,actorId:string,action:SiegeAction):SiegeState {
 if(s.status!=='PLAYING'||s.players[s.turn]!.id!==actorId||!record(action)||s.board[action.from]!==s.turn||!legalSiegeMoves(s,action.from).includes(action.to)||!siegeWallOptions(s,action.to).includes(action.wall))throw Error('只能移动己子零至两步，并在落点筑一面合法内墙。');
 const before=siegeTerritory(s),position=movePosition(s,action),territory=siegeTerritory(position),nextTurn=other(s.turn),reason=territory.isolated?'SEPARATED':!legalSiegeActions(position,nextTurn).length||!legalSiegeActions(position,s.turn).length?'IMMOBILE':s.round>=SIEGE_MAX_PLIES?'MOVE_LIMIT':null;
 const winner=reason?winnerSeat(territory):null,zeroMove=action.from===action.to,history:SiegeTurn={round:s.round,actorId,from:action.from,to:action.to,wall:action.wall,zeroMove,territoryBefore:[...before.scores],territoryAfter:[...territory.scores]};
 const existing=s.loopholes?.uses??[],benefit=zeroMove&&(territory.scores[s.turn]>before.scores[s.turn]||winner===s.turn),uses=zeroMove?[...existing,{gameId:'siegeBlockade',round:s.round,humanId:actorId,accepted:true,fulfilled:true,benefit}]:existing;
 return {...s,...position,history:[...s.history,history],turn:nextTurn,round:Math.min(SIEGE_MAX_PLIES,s.round+1),status:reason?'FINISHED':'PLAYING',reason,winnerId:winner===null?null:s.players[winner]!.id,...(uses.length?{loopholes:{version:1,uses}}:{})};
}
export function siegeBlastTargets(s:SiegeState,id:string):string[]{
 const side=s.players.findIndex(p=>p.id===id);if(side<0)return [];return s.walls.filter(key=>{const ends=siegeWallEnds(key);return !!ends&&ends.some(cell=>s.board[cell]===side);});
}
export function canBlastSiege(s:SiegeState,id:string,wall?:string):boolean{return s.status==='PLAYING'&&s.players[s.turn]?.id===id&&!s.modifier?.disablePieceBurn&&!s.blastUsedIds.includes(id)&&!!s.players.find(p=>p.id===id)?.pieces.length&&(wall?siegeBlastTargets(s,id).includes(wall):siegeBlastTargets(s,id).length>0);}
export function blastSiegeWall(s:SiegeState,id:string,wall:string):SiegeState {
 if(!canBlastSiege(s,id,wall))throw Error('只能在己方回合爆破紧邻己子的内墙，每局一次；外界不可拆。');
 return {...s,walls:s.walls.filter(k=>k!==wall),players:s.players.map(p=>p.id===id?{...p,pieces:p.pieces.slice(1)}:p),blastUsedIds:[...s.blastUsedIds,id],blasts:[...s.blasts,{round:s.round,actorId:id,wall}]};
}
export function buildSiegeObservation(s:SiegeState,id:string){
 const side=s.players.findIndex(p=>p.id===id);if(side<0)throw Error('对局席位无效。');
 const self=s.players[side]!;
 return {actorId:id,...(self.aiBrain?{actor:clone(self)}:{}),side:side as SiegeSeat,turn:s.turn,status:s.status,round:s.round,difficulty:s.difficulty,board:[...s.board],walls:[...s.walls],setupIndex:s.setupIndex,history:s.history.map(h=>({round:h.round,actorId:h.actorId,from:h.from,to:h.to,wall:h.wall,zeroMove:h.zeroMove,territoryBefore:[...h.territoryBefore],territoryAfter:[...h.territoryAfter]}))};
}
export type SiegeObservation=ReturnType<typeof buildSiegeObservation>;
export function chooseSiegeActionLegacyV40(o:SiegeObservation,rng:RandomSource):SiegeAction|number {
 if(o.status==='SETUP'){
 const free=o.board.map((v,i)=>v===null?i:-1).filter(i=>i>=0);if(!free.length)throw Error('没有布阵空格。');
 if(o.difficulty==='rookie')return free[Math.floor(rng()*free.length)]!;
 const preferred=free.map(cell=>({cell,u:6-(Math.abs(cell%7-3)+Math.abs(Math.floor(cell/7)-3))+rng()*(o.difficulty==='god'?.3:1.5)})).sort((a,b)=>b.u-a.u);return preferred[0]!.cell;
 }
 const actions=legalSiegeActions(o,o.side);if(!actions.length)throw Error('没有合法筑墙步。');
 if(o.difficulty==='rookie')return actions[Math.floor(rng()*actions.length)]!;
 const mine=o.side,foe=other(mine),scores=siegeTerritory(o).scores;
 let best=actions[0]!,bestUtility=-Infinity;
 for(const a of actions){const p=movePosition(o,a),t=siegeTerritory(p),center=6-Math.abs(a.to%7-3)-Math.abs(Math.floor(a.to/7)-3),ownBoundary=siegeWallOptions(p,a.to).length;
 const terminal=t.isolated?(winnerSeat(t)===mine?10000:-10000):0;
 let u=terminal+(t.scores[mine]-t.scores[foe])*12+(t.largest[mine]-t.largest[foe])*2+center*.3+ownBoundary*.3;
 if(o.difficulty==='god'){
  // Cutting a narrow bridge can split a shared component before it becomes owned.
  const beforeSize=siegeTerritory(o).components.length,split=t.components.length-beforeSize;
  const opponentCells=t.components.filter(c=>c.mixed).reduce((n,c)=>n+c.cells.length,0);
  u+=split*1.2+center*.45-opponentCells*.015+(t.scores[mine]-scores[mine])*2;
 }
 u+=rng()*(o.difficulty==='god'?.025:.8);if(u>bestUtility){bestUtility=u;best=a;}}
 return best;
}
export function getSiegePublicView(s:SiegeState){
 const territory=siegeTerritory(s);return {gameId:s.gameId,matchId:s.matchId,status:s.status,turn:s.turn,round:s.round,setupIndex:s.setupIndex,board:[...s.board],walls:[...s.walls],scores:[...territory.scores] as [number,number],largest:[...territory.largest] as [number,number],ownerByCell:[...territory.ownerByCell],winnerId:s.winnerId,reason:s.reason,actors:s.players.map(p=>({id:p.id,name:p.name,codename:p.codename,pieces:p.pieces.length})),last:s.history.at(-1)?{from:s.history.at(-1)!.from,to:s.history.at(-1)!.to,wall:s.history.at(-1)!.wall}:null};
}
export function getSiegeLedger(s:SiegeState):LedgerFrame {return {gameId:s.gameId,matchId:s.matchId,round:s.round,actors:s.players.map(p=>({id:p.id,name:p.name})),events:s.history.map(h=>({id:`${h.round}:wall`,actorId:h.actorId,round:h.round,kind:'capture' as const,value:h.territoryAfter[s.players.findIndex(p=>p.id===h.actorId)]??0,label:h.zeroMove?'原地筑墙后的公开独占领地':'移动筑墙后的公开独占领地'}))};}
export function getSiegeResult(s:SiegeState):MinigameResult {
 if(s.status!=='FINISHED'||!s.winnerId)throw Error('领地尚未清算。');const human=s.players.find(p=>p.isHuman),id=human?.id,moves=s.history.filter(h=>h.actorId===id),territory=siegeTerritory(s),seat=s.players.findIndex(p=>p.id===id);
 return {winnerIds:[s.winnerId],loserId:s.players.find(p=>p.id!==s.winnerId)!.id,pieceRewards:{},playerStatsDelta:{bluffsAttempted:0,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:id?Number(s.blastUsedIds.includes(id)):0},profileDelta:human?{siegeMoves:moves.length,siegeWalls:moves.length,siegeBlasts:Number(s.blastUsedIds.includes(human.id)),siegeTerritory:territory.scores[seat as SiegeSeat],siegeZeroMoves:moves.filter(h=>h.zeroMove).length}:{},summaryLog:[...s.history.map(h=>`围城第${h.round}手：${s.players.find(p=>p.id===h.actorId)!.name}${h.zeroMove?'原地封墙':`从${h.from+1}移至${h.to+1}`}，内墙${h.wall}。`),`独占领地${territory.scores[0]}比${territory.scores[1]}；同分比最大块，再同后手胜。`]};
}
/** Full structural replay checks the board/walls/turn against every committed action. */
export function validateSiegeRuntime(value:unknown,players?:readonly Player[],matchId?:string):value is SiegeState {
 try{
 if(!record(value))return false;const s=value as unknown as SiegeState,integer=(v:unknown,min=0,max=10000)=>Number.isSafeInteger(v)&&Number(v)>=min&&Number(v)<=max;
 if(s.gameId!=='siegeBlockade'||s.rulesVersion!==1||!validM3Players(s.players,2,players)||typeof s.matchId!=='string'||matchId&&s.matchId!==matchId||!integer(s.day,1,6)||!integer(s.rngSeed,0,0xffffffff)||!['rookie','pro','god'].includes(s.difficulty)||!['SETUP','PLAYING','FINISHED'].includes(s.status)||!integer(s.round,1,SIEGE_MAX_PLIES)||!integer(s.setupIndex,0,4)||!Array.isArray(s.setupPlacements)||s.setupPlacements.length!==s.setupIndex||!Array.isArray(s.history)||s.history.length>SIEGE_MAX_PLIES||!Array.isArray(s.walls)||new Set(s.walls).size!==s.walls.length||s.walls.some(w=>!siegeWallEnds(w))||!Array.isArray(s.board)||s.board.length!==49||s.board.some(p=>p!==null&&p!==0&&p!==1)||!Array.isArray(s.blastUsedIds)||new Set(s.blastUsedIds).size!==s.blastUsedIds.length||!Array.isArray(s.blasts)||s.blastUsedIds.length!==s.blasts.length||s.blasts.length>2)return false;
 const ids=s.players.map(p=>p.id);if(s.blastUsedIds.some(id=>!ids.includes(id))||s.blasts.some(b=>!record(b)||!integer(b.round,1,s.round)||!ids.includes(b.actorId)||!s.blastUsedIds.includes(b.actorId)||!siegeWallEnds(b.wall))||new Set(s.blasts.map(b=>b.actorId)).size!==s.blasts.length||s.modifier?.disablePieceBurn&&s.blasts.length)return false;
 let replay=createSiegeBlockade({players:s.players,contracts:[],day:s.day,matchId:s.matchId,rngSeed:s.rngSeed,difficulty:s.difficulty,modifier:s.modifier});
 for(const cell of s.setupPlacements)replay=putSiegePiece(replay,replay.players[replay.turn]!.id,cell);
 for(let i=0;i<=s.history.length;i++){
  for(const b of s.blasts.filter(b=>b.round===i+1)){if(replay.status!=='PLAYING'||replay.players[replay.turn]!.id!==b.actorId||!siegeBlastTargets(replay,b.actorId).includes(b.wall))return false;replay={...replay,walls:replay.walls.filter(w=>w!==b.wall)};}
  const h=s.history[i];if(h){const next=applySiegeAction(replay,h.actorId,h);if(JSON.stringify(next.history.at(-1))!==JSON.stringify(h))return false;replay=next;}}
 return ['board','walls','status','turn','round','setupIndex','setupPlacements','winnerId','reason'].every(k=>JSON.stringify(replay[k as keyof SiegeState])===JSON.stringify(s[k as keyof SiegeState]));
 }catch{return false;}
}

registerEngineRuntime('siegeBlockade', {validate: (state, matchId) => validateSiegeRuntime(state, undefined, matchId)});

export function chooseSiegeAction(o:SiegeObservation,rng:RandomSource):SiegeAction|number{return selectLegacyUtility("siegeBlockade",o,rng,brainRng=>chooseSiegeActionLegacyV40(o,brainRng));}
