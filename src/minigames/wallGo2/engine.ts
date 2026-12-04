import {selectLegacyUtility} from '../../ai/kernel/legacy';
import type {DeathMatchInitContext,PluginRuntimeSnapshot} from '../../v2/pluginTypes';
import type {Player} from '../../types/game';
import type {MinigameResult} from '../../types/minigame';
import type {LedgerFrame} from '../../v3/ledger';
import type {LoopholeRuntime} from '../../v3/intrigue/loopholeTypes';
import {createSeededRng,type RandomSource} from '../../utils/rng';
import {record,validM3Players} from '../../m3/validation';
import {mentalPolicy} from '../../v3/psychology/decision';
import {highlight,prioritizeHighlights,recapId,type RoundRecap} from '../../v341/recapTypes';

export type WallSeat=0|1;
export type WallShape='SQUARE'|'CIRCLE';
export interface WallPiece {id:string;seat:WallSeat;shape:WallShape}
export interface WallPosition {board:(WallPiece|null)[];walls:string[]}
export interface WallAction {from:number;to:number;wall:string}
export type WallCommand={kind:'PUT';actorId:string;cell:number}|{kind:'MOVE';actorId:string;action:WallAction}|{kind:'BREAK';actorId:string;wall:string}|{kind:'PLAN';actorId:string};
export interface WallHistory {serial:number;round:number;kind:'MOVE'|'BREAK';actorId:string;from:number;to:number;shape:WallShape;wall:string;skippedIds:string[];before:[number,number];after:[number,number];winnerId:string|null}
export interface WallState extends WallPosition {
 gameId:'wallGo2';rulesVersion:1;players:Player[];contracts:DeathMatchInitContext['contracts'];day:number;matchId:string;rngSeed:number;difficulty:'rookie'|'pro'|'god';modifier?:DeathMatchInitContext['modifier'];
 status:'SETUP'|'PLAYING'|'FINISHED';turn:string;round:number;setupIndex:number;priorityId:string;winnerId:string|null;reason:'ISOLATED'|'IMMOBILE'|null;
 history:WallHistory[];commands:WallCommand[];breakUsedIds:string[];loopholes?:LoopholeRuntime;
}
export const WALL_GO_SETUP:readonly WallSeat[]=[0,1,1,0];
export const WALL_GO_SHAPES:readonly WallShape[]=['SQUARE','SQUARE','CIRCLE','CIRCLE'];
const clone=<T,>(v:T):T=>structuredClone(v);
const cell=(v:unknown):v is number=>Number.isSafeInteger(v)&&Number(v)>=0&&Number(v)<49;
const opposite=(seat:WallSeat):WallSeat=>seat===0?1:0;
const seatOf=(s:Pick<WallState,'players'>,id:string)=>s.players.findIndex(p=>p.id===id) as WallSeat;
export const wallKey=(a:number,b:number)=>`${Math.min(a,b)}:${Math.max(a,b)}`;
export function wallNeighbors(n:number):number[]{if(!cell(n))return [];const x=n%7,y=Math.floor(n/7);return [[x,y-1],[x+1,y],[x,y+1],[x-1,y]].filter(([a,b])=>a!>=0&&a!<7&&b!>=0&&b!<7).map(([a,b])=>b!*7+a!);}
export function wallEnds(key:string):[number,number]|null {if(typeof key!=='string'||!/^\d+:\d+$/.test(key))return null;const [a,b]=key.split(':').map(Number);return cell(a)&&cell(b)&&a<b&&wallNeighbors(a).includes(b)?[a,b]:null;}
export const wallOptions=(p:WallPosition,n:number)=>wallNeighbors(n).map(q=>wallKey(n,q)).filter(w=>!p.walls.includes(w));
const openStep=(p:WallPosition,a:number,b:number,walls:Set<string>)=>cell(b)&&wallNeighbors(a).includes(b)&&p.board[b]===null&&!walls.has(wallKey(a,b));
/** Shape-specific physical paths; a round stone turns exactly once, never diagonally jumps. */
export function wallMovePaths(p:WallPosition,from:number):{to:number;via:number[]}[]{
 const piece=p.board[from];if(!cell(from)||!piece)return [];const walls=new Set(p.walls),paths:{to:number;via:number[]}[]=[];
 for(const mid of wallNeighbors(from)){
  if(!openStep(p,from,mid,walls))continue;
  if(piece.shape==='SQUARE'){
   paths.push({to:mid,via:[mid]});
   const dx=mid%7-from%7,dy=Math.floor(mid/7)-Math.floor(from/7),x=mid%7+dx,y=Math.floor(mid/7)+dy;
   if(x>=0&&x<7&&y>=0&&y<7&&openStep(p,mid,y*7+x,walls))paths.push({to:y*7+x,via:[mid,y*7+x]});
  }else for(const to of wallNeighbors(mid)){
   const dx=mid%7-from%7,dy=Math.floor(mid/7)-Math.floor(from/7),ex=to%7-mid%7,ey=Math.floor(to/7)-Math.floor(mid/7);
   if(dx*ex+dy*ey===0&&openStep(p,mid,to,walls))paths.push({to,via:[mid,to]});
  }
 }
 return paths.filter(a=>wallOptions(p,a.to).length>0);
}
export function legalWallMoves(p:WallPosition,from:number):number[]{return [...new Set(wallMovePaths(p,from).map(a=>a.to))];}
export function legalWallActions(p:WallPosition,seat:WallSeat):WallAction[]{const actions:WallAction[]=[];p.board.forEach((piece,from)=>{if(piece?.seat===seat)for(const to of legalWallMoves(p,from))for(const wall of wallOptions(p,to))actions.push({from,to,wall});});return actions;}
export interface WallComponent {cells:number[];owner:WallSeat|null;mixed:boolean;pieces:number}
export function wallTerritory(p:WallPosition){
 const seen=new Set<number>(),walls=new Set(p.walls),components:WallComponent[]=[],scores:[number,number]=[0,0],largest:[number,number]=[0,0],ownerByCell:(WallSeat|null)[]=Array(49).fill(null);
 for(let i=0;i<49;i++){if(seen.has(i))continue;const cells=[i];seen.add(i);for(const n of cells)for(const q of wallNeighbors(n))if(!seen.has(q)&&!walls.has(wallKey(n,q))){seen.add(q);cells.push(q);}
  const owners=new Set(cells.flatMap(n=>p.board[n]?[p.board[n]!.seat]:[])),owner=owners.size===1?[...owners][0]!:null,pieces=cells.filter(n=>p.board[n]).length;
  components.push({cells,owner,mixed:owners.size>1,pieces});if(owner!==null){scores[owner]+=cells.length;largest[owner]=Math.max(largest[owner],cells.length);for(const n of cells)ownerByCell[n]=owner;}
 }
 return {components,scores,largest,ownerByCell,isolated:components.every(c=>!c.mixed)};
}
export function wallWinner(territory:Pick<ReturnType<typeof wallTerritory>,'scores'|'largest'>,priority:WallSeat):WallSeat {return territory.scores[0]!==territory.scores[1]?(territory.scores[0]>territory.scores[1]?0:1):territory.largest[0]!==territory.largest[1]?(territory.largest[0]>territory.largest[1]?0:1):priority;}
export function createWallGo2(ctx:DeathMatchInitContext):WallState {
 if(!validM3Players(ctx.players,2))throw Error('墙壁围棋II需要两名参赛者。');const players=clone(ctx.players).sort((a,b)=>Number(b.isHuman)-Number(a.isHuman)),board:(WallPiece|null)[]=Array(49).fill(null);
 board[0]={id:'0-S0',seat:0,shape:'SQUARE'};board[8]={id:'0-C0',seat:0,shape:'CIRCLE'};board[48]={id:'1-S0',seat:1,shape:'SQUARE'};board[40]={id:'1-C0',seat:1,shape:'CIRCLE'};
 const seed=ctx.rngSeed??1;
 return {gameId:'wallGo2',rulesVersion:1,players,contracts:clone(ctx.contracts),day:ctx.day,matchId:ctx.matchId,rngSeed:seed,difficulty:ctx.difficulty??'pro',...(ctx.modifier?{modifier:clone(ctx.modifier)}:{}),board,walls:[],status:'SETUP',turn:players[0]!.id,round:1,setupIndex:0,priorityId:players[createSeededRng(`${seed}:wall-go-ii:priority`)()<.5?0:1]!.id,winnerId:null,reason:null,history:[],commands:[],breakUsedIds:[]};
}
export function putWallGoPiece(s:WallState,id:string,n:number):WallState {
 if(s.status!=='SETUP'||s.turn!==id||!cell(n)||s.board[n]!==null)throw Error('按甲乙乙甲顺序，在空格补齐一方一圆。');const seat=WALL_GO_SETUP[s.setupIndex]!,shape=WALL_GO_SHAPES[s.setupIndex]!,board=[...s.board];board[n]={id:`${seat}-${shape==='SQUARE'?'S':'C'}1`,seat,shape};const index=s.setupIndex+1;
 return {...s,board,setupIndex:index,status:index===4?'PLAYING':'SETUP',turn:s.players[index===4?0:WALL_GO_SETUP[index]!]!.id,commands:[...s.commands,{kind:'PUT',actorId:id,cell:n}]};
}
const movePosition=(p:WallPosition,a:WallAction):WallPosition=>{const board=[...p.board];board[a.to]=board[a.from]!;board[a.from]=null;return {board,walls:[...p.walls,a.wall]};};
export function planWallChoke(s:WallState,id:string):WallState {
 if(s.status!=='PLAYING'||s.turn!==id||s.loopholes?.uses.some(u=>u.round===s.round))throw Error('每手移动前只可登记一次封喉。');
 return {...s,loopholes:{version:1,uses:[...(s.loopholes?.uses??[]),{gameId:'wallGo2',round:s.round,humanId:id,accepted:true}]},commands:[...s.commands,{kind:'PLAN',actorId:id}]};
}
export function applyWallGoAction(s:WallState,id:string,a:WallAction):WallState {
 const seat=seatOf(s,id);if(s.status!=='PLAYING'||s.turn!==id||!record(a)||s.board[a.from]?.seat!==seat||a.from===a.to||!legalWallMoves(s,a.from).includes(a.to)||!wallOptions(s,a.to).includes(a.wall))throw Error('方子须直走1至2格，圆子须折直角走2格，再筑一面落点内墙。');
 const before=wallTerritory(s),position=movePosition(s,a),territory=wallTerritory(position),foe=opposite(seat),mineMoves=legalWallActions(position,seat).length,foeMoves=legalWallActions(position,foe).length,reason=territory.isolated?'ISOLATED':!mineMoves&&!foeMoves?'IMMOBILE':null,winner=reason?s.players[wallWinner(territory,seatOf(s,s.priorityId))]!.id:null;
 const skippedIds=!reason&&!foeMoves?[s.players[foe]!.id]:[],next=foeMoves?foe:seat;
 const history:WallHistory={serial:s.history.length+1,round:s.round,kind:'MOVE',actorId:id,...a,shape:s.board[a.from]!.shape,skippedIds,before:[...before.scores],after:[...territory.scores],winnerId:winner};
 const beforeMobility=legalWallActions(s,foe).length,benefit=foeMoves<beforeMobility&&(territory.scores[seat]>before.scores[seat]||winner===id||!foeMoves);
 const uses=s.loopholes?.uses.map(u=>u.round===s.round?{...u,fulfilled:true,benefit:u.humanId===id&&benefit}:u);
 return {...s,...position,status:reason?'FINISHED':'PLAYING',reason,winnerId:winner,turn:s.players[next]!.id,round:s.round+1,history:[...s.history,history],commands:[...s.commands,{kind:'MOVE',actorId:id,action:{...a}}],...(uses?{loopholes:{version:1,uses}}:{})};
}
export function wallBreakTargets(s:WallState,id:string):string[]{const seat=seatOf(s,id);return s.walls.filter(w=>wallEnds(w)!.some(n=>s.board[n]?.seat===seat));}
export function canBreakWall(s:WallState,id:string,wall?:string):boolean {return s.status==='PLAYING'&&s.turn===id&&!s.modifier?.disablePieceBurn&&!s.breakUsedIds.includes(id)&&!!s.players.find(p=>p.id===id)?.pieces.length&&(wall?wallBreakTargets(s,id).includes(wall):wallBreakTargets(s,id).length>0);}
export function breakWallGoWall(s:WallState,id:string,wall:string):WallState {
 if(!canBreakWall(s,id,wall))throw Error('本局限一次，只拆紧邻己子的内部墙；未收费。');const before=wallTerritory(s),walls=s.walls.filter(w=>w!==wall),after=wallTerritory({...s,walls}),from=wallEnds(wall)!.find(n=>s.board[n]?.seat===seatOf(s,id))!;
 return {...s,walls,players:s.players.map(p=>p.id===id?{...p,pieces:p.pieces.slice(1)}:p),breakUsedIds:[...s.breakUsedIds,id],history:[...s.history,{serial:s.history.length+1,round:s.round,kind:'BREAK',actorId:id,from,to:from,shape:s.board[from]!.shape,wall,skippedIds:[],before:[...before.scores],after:[...after.scores],winnerId:null}],commands:[...s.commands,{kind:'BREAK',actorId:id,wall}]};
}
export function buildWallGoObservation(s:WallState,id:string){const seat=seatOf(s,id),actor=s.players.find(p=>p.id===id);if(!actor)throw Error('席位无效。');return {actor:clone(actor),actorId:id,seat,board:clone(s.board),walls:[...s.walls],status:s.status,turn:s.turn,round:s.round,setupIndex:s.setupIndex,difficulty:s.difficulty,prioritySeat:seatOf(s,s.priorityId)};}
export type WallObservation=ReturnType<typeof buildWallGoObservation>;
export function chooseWallGoActionLegacyV40(o:WallObservation,rng:RandomSource):WallAction|number {
 if(o.status==='SETUP'){const free=o.board.flatMap((p,i)=>p?[]:[i]);return o.difficulty==='rookie'?free[Math.floor(rng()*free.length)]!:free.map(n=>({n,u:6-Math.abs(n%7-3)-Math.abs(Math.floor(n/7)-3)+rng()*.5})).sort((a,b)=>b.u-a.u)[0]!.n;}
 const actions=legalWallActions(o,o.seat);if(!actions.length)throw Error('本方无合法移动筑墙组合。');const policy=mentalPolicy(o.actor,{gameId:'wallGo2',round:o.round});
 if(o.difficulty==='rookie'&&policy?.collapse!=='FOLLOW')return actions[Math.floor(rng()*actions.length)]!;
 const foe=opposite(o.seat),base=wallTerritory(o),scored=actions.map(a=>{const p=movePosition(o,a),t=wallTerritory(p),mobility=legalWallActions(p,o.seat).length,enemy=legalWallActions(p,foe).length,finish=t.isolated||!mobility&&!enemy;
 let u=finish?(wallWinner(t,o.prioritySeat)===o.seat?100000:-100000):(t.scores[o.seat]-t.scores[foe])*16+(t.largest[o.seat]-t.largest[foe])*3+Math.min(mobility,24)*.12-Math.min(enemy,24)*.1;
 if(policy?.collapse==='FOLLOW')u+=mobility*.25;if(policy?.collapse==='ALL_IN')u-=enemy*.3;
 if(o.difficulty==='god')u+=(t.components.length-base.components.length)*1.3+(t.scores[o.seat]-base.scores[o.seat])*2;
 u+=rng()*(o.difficulty==='god'?.02:.8);return {a,u};});return scored.sort((a,b)=>b.u-a.u)[0]!.a;
}
export function applyWallGoAi(s:WallState,id:string,choice:WallAction|number):WallState {return s.status==='SETUP'?putWallGoPiece(s,id,choice as number):applyWallGoAction(s,id,choice as WallAction);}
export function getWallGoPublicView(s:WallState){const territory=wallTerritory(s);return {gameId:s.gameId,round:s.round,status:s.status,turn:s.turn,setupIndex:s.setupIndex,nextShape:WALL_GO_SHAPES[s.setupIndex]??null,board:clone(s.board),walls:[...s.walls],actors:s.players.map(p=>({id:p.id,name:p.name})),priorityId:s.priorityId,scores:[...territory.scores]as[number,number],largest:[...territory.largest]as[number,number],ownerByCell:[...territory.ownerByCell],winnerId:s.winnerId,reason:s.reason,last:s.history.at(-1)?clone(s.history.at(-1)!):null,planned:s.loopholes?.uses.some(u=>u.round===s.round)??false};}
export function getWallGoLedger(s:WallState):LedgerFrame {return {gameId:s.gameId,matchId:s.matchId,round:s.round,actors:s.players.map(p=>({id:p.id,name:p.name})),events:s.history.map(h=>({id:`wall:${h.serial}`,actorId:h.actorId,round:h.round,kind:'capture' as const,value:h.after[seatOf(s,h.actorId)]!,label:h.kind==='BREAK'?'拆墙后公开领地':`${h.shape==='SQUARE'?'方':'圆'}子移动筑墙后的公开领地`}))};}
export function getWallGoRecap(runtime:PluginRuntimeSnapshot,players:readonly Player[],viewer='human'):RoundRecap|null {
 const s=runtime.state as WallState,h=s.history.at(-1);if(!h)return null;const name=(id:string)=>players.find(p=>p.id===id)?.name??'未知席',rows=s.players.map((p,i)=>highlight(p.id,p.name,h.after[i]!-h.before[i]!,h.after[i]!,'格',s.winnerId===p.id));
 return {id:recapId(runtime,h.round,String(h.serial)),gameId:s.gameId,round:h.round,roundLabel:`第 ${h.round} 步战报`,winnerTitle:s.winnerId?`${name(s.winnerId)} 领地胜出`:h.kind==='BREAK'?`${name(h.actorId)} 拆开内墙`:`${name(h.actorId)} 完成移动筑墙`,reasonSummary:h.kind==='BREAK'?`拆除内墙 ${h.wall}，本手仍须移子并筑墙`:`${h.shape==='SQUARE'?'方形子直行':'圆形子直角转向'} ${h.from+1}→${h.to+1}；筑墙${h.wall}；独占${h.after.join('∶')}格${h.skippedIds.length?'；无合法步者自动跳过':''}`,playerDelta:rows.find(r=>r.actorId===viewer)?.text??'±0 格 → 0 格',highlights:prioritizeHighlights(rows,viewer),mode:'banner',details:[`同总格比最大独占块，再同依开局公示优先席 ${name(s.priorityId)}。`]};
}
export function getWallGoResult(s:WallState):MinigameResult {
 if(s.status!=='FINISHED'||!s.winnerId)throw Error('领地尚未封盘。');const human=s.players.find(p=>p.isHuman),id=human?.id,own=s.history.filter(h=>h.actorId===id),t=wallTerritory(s);
 return {winnerIds:[s.winnerId],loserId:s.players.find(p=>p.id!==s.winnerId)!.id,pieceRewards:{},playerStatsDelta:{bluffsAttempted:0,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:id?Number(s.breakUsedIds.includes(id)):0},profileDelta:{wallGo2Moves:own.filter(h=>h.kind==='MOVE').length,wallGo2Turns:own.filter(h=>h.kind==='MOVE'&&h.shape==='CIRCLE').length,wallGo2Breaks:id?Number(s.breakUsedIds.includes(id)):0,wallGo2Territory:id?t.scores[seatOf(s,id)]:0},summaryLog:[`独占领地 ${t.scores.join('∶')}，最大块${t.largest.join('∶')}。`,`${s.players.find(p=>p.id===s.winnerId)!.name} 完成领地清算。`]};
}
/** Every stored move and payment is replayed; arbitrary board/wall edits cannot become a save. */
export function validateWallGoRuntime(value:unknown,players?:readonly Player[],matchId?:string):value is WallState {
 try{
  if(!record(value))return false;const s=value as unknown as WallState;
  if(s.gameId!=='wallGo2'||s.rulesVersion!==1||!validM3Players(s.players,2,players)||!Array.isArray(s.contracts)||typeof s.matchId!=='string'||matchId&&s.matchId!==matchId||!Number.isSafeInteger(s.rngSeed)||s.rngSeed<0||s.rngSeed>0xffffffff||!Number.isSafeInteger(s.day)||s.day<1||s.day>100||!['rookie','pro','god'].includes(s.difficulty)||!Array.isArray(s.commands)||s.commands.length>184||!Array.isArray(s.breakUsedIds)||new Set(s.breakUsedIds).size!==s.breakUsedIds.length||s.breakUsedIds.length>2||s.breakUsedIds.some(id=>!s.players.some(p=>p.id===id)))return false;
  const initial=s.players.map(p=>({...p,pieces:s.breakUsedIds.includes(p.id)?[{id:`replay-${p.id}`,source:'TRADE' as const,glyphId:'NONE' as const,isFlipped:false,rotation:0 as const},...p.pieces]:p.pieces}));let r=createWallGo2({players:initial,contracts:s.contracts,day:s.day,matchId:s.matchId,rngSeed:s.rngSeed,difficulty:s.difficulty,modifier:s.modifier});
  for(const c of s.commands){if(!record(c))return false;if(c.kind==='PUT')r=putWallGoPiece(r,c.actorId,c.cell);else if(c.kind==='MOVE')r=applyWallGoAction(r,c.actorId,c.action);else if(c.kind==='PLAN')r=planWallChoke(r,c.actorId);else if(c.kind==='BREAK')r=breakWallGoWall(r,c.actorId,c.wall);else return false;}
  // The host owns reaction/inspection annotations; compare only earned game facts.
  const uses=(v:LoopholeRuntime|undefined)=>(v?.uses??[]).map(u=>[u.gameId,u.round,u.humanId,u.accepted,u.fulfilled,u.benefit]);
  return ['board','walls','round','status','turn','setupIndex','priorityId','winnerId','reason','history','breakUsedIds'].every(k=>JSON.stringify(r[k as keyof WallState])===JSON.stringify(s[k as keyof WallState]))&&JSON.stringify(uses(r.loopholes))===JSON.stringify(uses(s.loopholes));
 }catch{return false;}
}

export function chooseWallGoAction(o:WallObservation,rng:RandomSource):WallAction|number{return selectLegacyUtility("wallGo2",o,rng,brainRng=>chooseWallGoActionLegacyV40(o,brainRng));}
