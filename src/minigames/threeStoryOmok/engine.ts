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

export type ThreeSeat=0|1;
export interface HexPoint {q:number;r:number}
export const THREE_POINTS:readonly HexPoint[]=Array.from({length:7},(_,i)=>i-3).flatMap(r=>Array.from({length:7},(_,i)=>i-3).filter(q=>Math.max(Math.abs(q),Math.abs(r),Math.abs(q+r))<=3).map(q=>({q,r})));
export const THREE_DIRS:readonly HexPoint[]=[{q:1,r:0},{q:0,r:1},{q:-1,r:1},{q:-1,r:0},{q:0,r:-1},{q:1,r:-1}];
export const THREE_AXES=THREE_DIRS.slice(0,3);
export const THREE_CENTER=THREE_POINTS.findIndex(p=>p.q===0&&p.r===0);
const indexByCoordinate=new Map(THREE_POINTS.map((p,i)=>[`${p.q},${p.r}`,i]));
export const threeIndex=(q:number,r:number)=>indexByCoordinate.get(`${q},${r}`)??-1;
export const threeNeighbors=(cell:number)=>{const p=THREE_POINTS[cell];return p?THREE_DIRS.map(d=>threeIndex(p.q+d.q,p.r+d.r)).filter(n=>n>=0):[];};
export interface ThreePosition {board:ThreeSeat[][];reserve:[number,number]}
export type ThreeAction={kind:'PUT';to:number}|{kind:'STACK';from:number;to:number};
export type ThreeWin='FIVE'|'FIVE_TOWERS'|'TRIANGLE';
export interface ThreeRadar {round:number;dangerCells:number[];keySources:number[]}
export interface ThreeHistory {round:number;actorId:string;kind:'PUT'|'STACK';from:number|null;to:number;beforeHeight:number;afterHeight:number;beforeMetrics:Record<string,ThreeMetrics>;afterMetrics:Record<string,ThreeMetrics>;winnerId:string|null;winKind:ThreeWin|'LIMIT'|'IMMOBILE'|null;skippedIds:string[]}
type ThreeCommand={kind:'ACT';actorId:string;action:ThreeAction}|{kind:'RADAR'|'PLAN';actorId:string};
export interface ThreeMetrics {towers:number;twos:number;longest:number;visible:number}
export interface ThreeState extends ThreePosition {
 gameId:'threeStoryOmok';rulesVersion:1;players:Player[];contracts:DeathMatchInitContext['contracts'];day:number;matchId:string;rngSeed:number;difficulty:'rookie'|'pro'|'god';modifier?:DeathMatchInitContext['modifier'];
 status:'SETUP'|'PLAYING'|'FINISHED';round:number;ply:number;setupIndex:number;firstId:string;priorityId:string;turn:string;winnerId:string|null;reason:ThreeWin|'LIMIT'|'IMMOBILE'|null;
 history:ThreeHistory[];commands:ThreeCommand[];radars:Record<string,ThreeRadar>;burnRounds:Record<string,number[]>;loopholes?:LoopholeRuntime;
}
const copy=<T,>(v:T):T=>structuredClone(v),seatOf=(s:Pick<ThreeState,'players'>,id:string)=>s.players.findIndex(p=>p.id===id) as ThreeSeat;
const cell=(n:unknown):n is number=>Number.isInteger(n)&&Number(n)>=0&&Number(n)<37;
const top=(stack:readonly ThreeSeat[])=>stack.at(-1);
const other=(n:ThreeSeat):ThreeSeat=>n===0?1:0;
const setupOrder:readonly ThreeSeat[]=[0,1,1,0,0,1];
function orderedSetup(s:Pick<ThreeState,'players'|'firstId'>){const first=seatOf(s,s.firstId);return setupOrder.map(v=>v===0?first:other(first));}
export function legalThreePlacements(p:ThreePosition,seat:ThreeSeat,setup=false):number[]{if(p.reserve[seat]<=0)return [];return p.board.flatMap((stack,n)=>stack.length||setup&&(n===THREE_CENTER||threeNeighbors(n).some(q=>p.board[q]!.includes(seat)))?[]:[n]);}
export function legalThreeStacks(p:ThreePosition,seat:ThreeSeat):ThreeAction[]{return p.board.flatMap((s,from)=>top(s)===seat&&s.length>=1&&s.length<=2?threeNeighbors(from).filter(to=>p.board[to]!.length>=s.length&&p.board[to]!.length<=2).map(to=>({kind:'STACK' as const,from,to})):[]);}
export function legalThreeActions(p:ThreePosition,seat:ThreeSeat,setup=false):ThreeAction[]{return [...legalThreePlacements(p,seat,setup).map(to=>({kind:'PUT' as const,to})),...(setup?[]:legalThreeStacks(p,seat))];}
/** Moves only the exposed stone; destination must be occupied and never lower. */
export function applyThreePosition(p:ThreePosition,seat:ThreeSeat,a:ThreeAction,setup=false):ThreePosition {
 if(!cell(a.to))throw Error('请选择37点盘内交点。');const board=p.board.map(s=>[...s]),reserve=[...p.reserve] as [number,number];
 if(a.kind==='PUT'){if(!legalThreePlacements(p,seat,setup).includes(a.to))throw Error(setup?'开局禁中心、禁邻己子，只能落空点。':'须有余子并放在空白点。');board[a.to]!.push(seat);reserve[seat]--;}
 else if(a.kind==='STACK'){if(setup||!cell(a.from)||!legalThreeStacks(p,seat).some(v=>v.kind==='STACK'&&v.from===a.from&&v.to===a.to))throw Error('仅己顶1/2层可移到相邻不低于自己的1/2层格。');board[a.from]!.pop();board[a.to]!.push(seat);}
 else throw Error('未识别的落子动作。');return {board,reserve};
}
function straightCount(p:ThreePosition,seat:ThreeSeat,n:number,d:HexPoint,height:number){let count=0;const start=THREE_POINTS[n]!;for(let k=1;k<=6;k++){const next=threeIndex(start.q+d.q*k,start.r+d.r*k);if(next<0||p.board[next]!.length!==height||top(p.board[next]!)!==seat)break;count++;}return count;}
export function threeMetrics(p:ThreePosition,seat:ThreeSeat):ThreeMetrics {let towers=0,twos=0,longest=0,visible=0;for(let n=0;n<37;n++){const stack=p.board[n]!;if(top(stack)!==seat)continue;visible++;if(stack.length===3)towers++;if(stack.length===2)twos++;for(const d of THREE_AXES)longest=Math.max(longest,1+straightCount(p,seat,n,d,stack.length)+straightCount(p,seat,n,{q:-d.q,r:-d.r},stack.length));}return {towers,twos,longest,visible};}
/** Three towers must form a unit triangle: every pair has an edge. */
export function threeTriangle(p:ThreePosition,seat:ThreeSeat):number[]|null {for(let a=0;a<37;a++){if(p.board[a]!.length!==3||top(p.board[a]!)!==seat)continue;const candidates=threeNeighbors(a).filter(b=>b>a&&p.board[b]!.length===3&&top(p.board[b]!)===seat);for(let i=0;i<candidates.length;i++)for(let j=i+1;j<candidates.length;j++)if(threeNeighbors(candidates[i]!).includes(candidates[j]!))return [a,candidates[i]!,candidates[j]!];}return null;}
export function threeWinCondition(p:ThreePosition,seat:ThreeSeat):ThreeWin|null {const m=threeMetrics(p,seat);return m.longest>=5?'FIVE':m.towers>=5?'FIVE_TOWERS':threeTriangle(p,seat)?'TRIANGLE':null;}
/** Radar only needs winning formations through the new destination. */
function localThreats(p:ThreePosition,seat:ThreeSeat,dest:number):{kind:'FIVE'|'TRIANGLE';keys:number[]}[] {
 const h=p.board[dest]!.length;if(top(p.board[dest]!)!==seat)return [];const center=THREE_POINTS[dest]!,fives=new Set<number>(),triangles=new Set<number>();
 for(const d of THREE_AXES){const left=straightCount(p,seat,dest,{q:-d.q,r:-d.r},h),right=straightCount(p,seat,dest,d,h);if(1+left+right>=5)for(let i=-left;i<=right;i++)fives.add(threeIndex(center.q+d.q*i,center.r+d.r*i));}
 if(h===3){const ns=threeNeighbors(dest).filter(n=>p.board[n]!.length===3&&top(p.board[n]!)===seat);for(let i=0;i<ns.length;i++)for(let j=i+1;j<ns.length;j++)if(threeNeighbors(ns[i]!).includes(ns[j]!))for(const n of [dest,ns[i]!,ns[j]!])triangles.add(n);}
 return [...(fives.size?[{kind:'FIVE' as const,keys:[...fives]}]:[]),...(triangles.size?[{kind:'TRIANGLE' as const,keys:[...triangles]}]:[])];
}
/** Exact 1/2 consecutive-opponent-action threats, assuming no intervening defence.
 * Every input is a fully public stack; no psychology or concealed plans enter. */
export function calculateThreeRadar(p:ThreePosition,enemy:ThreeSeat):Omit<ThreeRadar,'round'> {
 const danger=new Set<number>(),keys=new Set<number>(),actions=legalThreeActions(p,enemy);
 if(threeMetrics(p,enemy).visible+2<3)return {dangerCells:[],keySources:[]};
 const record=(q:ThreePosition,a:ThreeAction)=>{const wins=localThreats(q,enemy,a.to);if(!wins.length)return false;danger.add(a.to);for(const win of wins)for(const n of win.keys)if(top(p.board[n]!)===enemy)keys.add(n);if(a.kind==='STACK')keys.add(a.from);return true;};
 for(const a of actions){const q=applyThreePosition(p,enemy,a);if(record(q,a))continue;for(const b of legalThreeActions(q,enemy)){const r=applyThreePosition(q,enemy,b);record(r,b);}}
 return {dangerCells:[...danger].sort((a,b)=>a-b),keySources:[...keys].sort((a,b)=>a-b)};
}
const metricsMap=(s:Pick<ThreeState,'players'>&ThreePosition)=>Object.fromEntries(s.players.map((p,i)=>[p.id,threeMetrics(s,i as ThreeSeat)]));
function adjudicate(s:ThreeState):string {const [a,b]=s.players.map((p,i)=>({id:p.id,...threeMetrics(s,i as ThreeSeat)}));for(const key of ['towers','twos','longest'] as const)if(a![key]!==b![key])return a![key]>b![key]?a!.id:b!.id;return s.priorityId;}
export function createThreeStoryOmok(ctx:DeathMatchInitContext):ThreeState {if(!validM3Players(ctx.players,2))throw Error('三层五子棋须两名参赛者。');const players=copy(ctx.players).sort((a,b)=>Number(b.isHuman)-Number(a.isHuman)),rngSeed=ctx.rngSeed??0,firstId=players[createSeededRng(`${rngSeed}:three-omok:first`)()<.5?0:1]!.id,priorityId=players[createSeededRng(`${rngSeed}:three-omok:priority`)()<.5?0:1]!.id;return {gameId:'threeStoryOmok',rulesVersion:1,players,contracts:copy(ctx.contracts),day:ctx.day,matchId:ctx.matchId,rngSeed,difficulty:ctx.difficulty??'pro',...(ctx.modifier?{modifier:copy(ctx.modifier)}:{}),board:Array.from({length:37},()=>[]),reserve:[25,25],status:'SETUP',round:1,ply:0,setupIndex:0,firstId,priorityId,turn:firstId,winnerId:null,reason:null,history:[],commands:[],radars:{},burnRounds:{}};}
export function applyThreeAction(s:ThreeState,id:string,a:ThreeAction):ThreeState {
 if(s.status==='FINISHED'||s.turn!==id)throw Error('尚未轮到本席落子。');const seat=seatOf(s,id);if(seat<0)throw Error('无此席位。');const beforeMetrics=metricsMap(s),p=applyThreePosition(s,seat,a,s.status==='SETUP'),setupIndex=s.setupIndex+(s.status==='SETUP'?1:0),ply=s.ply+1,n:ThreeState={...s,...p,setupIndex,ply,round:ply+1,status:setupIndex<6?'SETUP':'PLAYING'};
 let winnerId:string|null=null,reason:ThreeState['reason']=null;const actorWin=threeWinCondition(n,seat),enemyWin=threeWinCondition(n,other(seat)),skippedIds:string[]=[];
 if(actorWin){winnerId=id;reason=actorWin;}else if(enemyWin){winnerId=s.players[other(seat)]!.id;reason=enemyWin;}
 let turn=n.status==='SETUP'?s.players[orderedSetup(s)[setupIndex]!]!.id:setupIndex===6&&s.status==='SETUP'?s.firstId:s.players[other(seat)]!.id;
 if(!winnerId&&n.status==='PLAYING'){
  const next=seatOf(s,turn);if(!legalThreeActions(n,next).length){skippedIds.push(turn);if(!legalThreeActions(n,other(next)).length){winnerId=adjudicate(n);reason='IMMOBILE';}else turn=s.players[other(next)]!.id;}
  if(!winnerId&&ply>=80){winnerId=adjudicate(n);reason='LIMIT';}
 }
 n.turn=turn;n.winnerId=winnerId;n.reason=reason;if(winnerId)n.status='FINISHED';
 n.history=[...s.history,{round:s.round,actorId:id,kind:a.kind,from:a.kind==='STACK'?a.from:null,to:a.to,beforeHeight:s.board[a.to]!.length,afterHeight:n.board[a.to]!.length,beforeMetrics,afterMetrics:metricsMap(n),winnerId,winKind:reason,skippedIds}];n.commands=[...s.commands,{kind:'ACT',actorId:id,action:copy(a)}];
 if(s.loopholes?.uses.some(u=>u.humanId===id&&u.round===s.round)){const fork=n.status==='PLAYING'?winningThreeActions(n,seat):[],forked=new Set(fork.map(v=>v.kind)).has('FIVE')&&new Set(fork.map(v=>v.kind)).has('TRIANGLE');n.loopholes={version:1,uses:s.loopholes.uses.map(u=>u.humanId===id&&u.round===s.round?{...u,fulfilled:true,benefit:winnerId===id&&reason==='TRIANGLE'||forked}:u)};}
 return n;
}
export function winningThreeActions(p:ThreePosition,seat:ThreeSeat){return legalThreeActions(p,seat).flatMap(a=>{const q=applyThreePosition(p,seat,a);return localThreats(q,seat,a.to).map(win=>({action:a,kind:win.kind}));});}
export function canRadarThree(s:ThreeState,id:string){return s.status==='PLAYING'&&s.turn===id&&!!s.players.find(p=>p.id===id)?.pieces.length&&!s.modifier?.disablePieceBurn&&!s.burnRounds[id]?.includes(s.round);}
export function burnThreeRadar(s:ThreeState,id:string):ThreeState {if(!canRadarThree(s,id))throw Error('仅本回合行动前可开雷达，重复、无币或禁烧不收费。');const enemy=other(seatOf(s,id));return {...s,players:s.players.map(p=>p.id===id?{...p,pieces:p.pieces.slice(1)}:p),radars:{...s.radars,[id]:{round:s.round,...calculateThreeRadar(s,enemy)}},burnRounds:{...s.burnRounds,[id]:[...(s.burnRounds[id]??[]),s.round]},commands:[...s.commands,{kind:'RADAR',actorId:id}]};}
export function planThreeFork(s:ThreeState,id:string):ThreeState {if(s.status!=='PLAYING'||s.turn!==id||s.loopholes?.uses.some(u=>u.humanId===id&&u.round===s.round))throw Error('本回合只登记一次平塔双将。');return {...s,loopholes:{version:1,uses:[...(s.loopholes?.uses??[]),{gameId:'threeStoryOmok',round:s.round,humanId:id,accepted:true}]},commands:[...s.commands,{kind:'PLAN',actorId:id}]};}
export function buildThreeObservation(s:ThreeState,id:string){const actor=s.players.find(p=>p.id===id);if(!actor)throw Error('无此参赛者。');return {actor:copy(actor),actorId:id,seat:seatOf(s,id),board:copy(s.board),reserve:[...s.reserve]as[number,number],round:s.round,ply:s.ply,status:s.status,turn:s.turn,difficulty:s.difficulty,priorityId:s.priorityId,radar:s.radars[id]?.round===s.round?copy(s.radars[id]!):null};}
function evaluateThree(p:ThreePosition,seat:ThreeSeat){const a=threeMetrics(p,seat),b=threeMetrics(p,other(seat));return 50*(a.towers-b.towers)+12*(a.twos-b.twos)+6*(a.longest*a.longest-b.longest*b.longest)+a.visible-b.visible;}
export function chooseThreeActionLegacyV40(o:ReturnType<typeof buildThreeObservation>,rng:RandomSource):ThreeAction {
 const setup=o.status==='SETUP',legal=legalThreeActions(o,o.seat,setup);if(!legal.length)throw Error('本席无合法步，应先跳过。');const policy=mentalPolicy(o.actor,{gameId:'threeStoryOmok',round:o.round});
 if(setup){const scored=legal.map(a=>({a,value:Math.abs(THREE_POINTS[a.to]!.q)+Math.abs(THREE_POINTS[a.to]!.r)}));const best=Math.min(...scored.map(v=>v.value)),pool=scored.filter(v=>v.value===best);return pool[Math.floor(rng()*pool.length)]!.a;}
 const scored=legal.map(a=>{const p=applyThreePosition(o,o.seat,a),win=threeWinCondition(p,o.seat);return {a,p,value:win?100000:evaluateThree(p,o.seat)};});
 const wins=scored.filter(v=>v.value===100000);if(wins.length)return wins[Math.floor(rng()*wins.length)]!.a;
 if(o.difficulty==='rookie'||policy?.collapse==='ALL_IN'){const pool=[...scored].sort((a,b)=>b.value-a.value).slice(0,Math.min(8,scored.length));return pool[Math.floor(rng()*pool.length)]!.a;}
 // All immediate enemy wins are checked; god also compares a bounded reply beam.
 for(const v of scored){if(winningThreeActions(v.p,other(o.seat)).length)v.value-=50000;}
 const beam=[...scored].sort((a,b)=>b.value-a.value).slice(0,o.difficulty==='god'?8:4);
 if(o.difficulty==='god')for(const v of beam){const replies=legalThreeActions(v.p,other(o.seat));let worst=Infinity;for(const b of replies)worst=Math.min(worst,evaluateThree(applyThreePosition(v.p,other(o.seat),b),o.seat));if(Number.isFinite(worst))v.value+=worst*.65;}
 const best=Math.max(...beam.map(v=>v.value)),pool=beam.filter(v=>v.value===best);return pool[Math.floor(rng()*pool.length)]!.a;
}
export function getThreePublicView(s:ThreeState,id=s.players.find(p=>p.isHuman)?.id??s.players[0]!.id){const actorSeat=seatOf(s,id);return {gameId:s.gameId,status:s.status,turn:s.turn,round:s.round,ply:s.ply,setupIndex:s.setupIndex,board:copy(s.board),reserve:[...s.reserve]as[number,number],actors:s.players.map((p,i)=>({id:p.id,name:p.name,...threeMetrics(s,i as ThreeSeat)})),legal:s.turn===id&&s.status!=='FINISHED'?legalThreeActions(s,actorSeat,s.status==='SETUP'):[],radar:s.radars[id]?.round===s.round?copy(s.radars[id]!):null,winnerId:s.winnerId,reason:s.reason,priorityId:s.priorityId,last:s.history.at(-1)?copy(s.history.at(-1)!):null,planned:s.loopholes?.uses.some(u=>u.humanId===id&&u.round===s.round)??false};}
export function getThreeLedger(s:ThreeState):LedgerFrame {return {gameId:s.gameId,matchId:s.matchId,round:s.round,actors:s.players.map(p=>({id:p.id,name:p.name})),events:s.history.map(h=>({id:`${h.round}:${h.actorId}`,actorId:h.actorId,round:h.round,kind:'play',value:h.afterHeight,label:h.kind==='STACK'?'公开叠塔高度':'公开放置新子'}))};}
const reasonName=(r:ThreeState['reason'])=>r==='FIVE'?'同层五连':r==='FIVE_TOWERS'?'五塔登顶':r==='TRIANGLE'?'三塔联结':r==='LIMIT'?'80步三级终裁':'双方无合法步终裁';
export function getThreeRecap(runtime:PluginRuntimeSnapshot,players:readonly Player[],viewer='human'):RoundRecap|null {const s=runtime.state as ThreeState,h=s.history.at(-1);if(!h)return null;const name=(id:string)=>players.find(p=>p.id===id)?.name??'该席',rows=players.map(p=>highlight(p.id,p.name,h.afterMetrics[p.id]!.towers-h.beforeMetrics[p.id]!.towers,h.afterMetrics[p.id]!.towers,'座三层塔',h.winnerId===p.id));return {id:recapId(runtime,h.round),gameId:s.gameId,round:h.round,roundLabel:`第 ${h.round} 步战报`,winnerTitle:h.winnerId?`${name(h.winnerId)} 胜出`:`${name(h.actorId)} ${h.kind==='PUT'?'放子':'叠塔'}`,reasonSummary:`${h.from===null?'新子':`${h.from+1}点顶子`} → ${h.to+1}点，${h.beforeHeight}→${h.afterHeight}层${h.winKind?`；${reasonName(h.winKind)}`:''}`,playerDelta:rows.find(r=>r.actorId===viewer)?.text??'±0 座三层塔',highlights:prioritizeHighlights(rows,viewer),mode:'banner',details:players.map(p=>{const m=h.afterMetrics[p.id]!;return `${p.name}：三层${m.towers}，两层${m.twos}，同层最长${m.longest}`;})};}
export function getThreeResult(s:ThreeState):MinigameResult {if(s.status!=='FINISHED'||!s.winnerId)throw Error('三层五子棋尚未终裁。');const id=s.players.find(p=>p.isHuman)?.id??'',seat=seatOf(s,id),own=s.history.filter(h=>h.actorId===id),burns=s.burnRounds[id]?.length??0;return {winnerIds:[s.winnerId],loserId:s.players.find(p=>p.id!==s.winnerId)!.id,pieceRewards:{},playerStatsDelta:{bluffsAttempted:0,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:burns},profileDelta:{threeOmokPlays:own.length,threeOmokStacks:own.filter(h=>h.kind==='STACK').length,threeOmokTowers:seat>=0?threeMetrics(s,seat).towers:0,threeOmokRadars:burns,threeOmokForks:s.loopholes?.uses.filter(u=>u.humanId===id&&u.benefit).length??0}as MinigameResult['profileDelta'],summaryLog:s.history.map(h=>`第${h.round}步${h.kind==='PUT'?'放子':'叠塔'}至${h.to+1}点${h.afterHeight}层${h.winKind?`，${reasonName(h.winKind)}`:''}。`)};}
export function validateThreeRuntime(value:unknown,players?:readonly Player[],matchId?:string):value is ThreeState {try{if(!record(value))return false;const s=value as unknown as ThreeState;if(s.gameId!=='threeStoryOmok'||s.rulesVersion!==1||!validM3Players(s.players,2,players)||typeof s.matchId!=='string'||matchId&&s.matchId!==matchId||!Number.isSafeInteger(s.day)||s.day<1||s.day>100||!Number.isSafeInteger(s.rngSeed)||s.rngSeed<0||s.rngSeed>0xffffffff||!['rookie','pro','god'].includes(s.difficulty)||!Array.isArray(s.contracts)||!Array.isArray(s.commands)||s.commands.length>250)return false;let r=createThreeStoryOmok(s);for(const c of s.commands){if(c.kind==='ACT')r=applyThreeAction(r,c.actorId,c.action);else if(c.kind==='PLAN')r=planThreeFork(r,c.actorId);else if(c.kind==='RADAR'){r.players=r.players.map(p=>({...p,pieces:[{id:'audit',source:'TRADE',glyphId:'NONE',isFlipped:false,rotation:0}]}));r=burnThreeRadar(r,c.actorId);}else return false;}
 const fields=['board','reserve','status','round','ply','setupIndex','firstId','priorityId','turn','winnerId','reason','history','commands','radars','burnRounds']as const,uses=(n:ThreeState)=>(n.loopholes?.uses??[]).map(u=>[u.gameId,u.round,u.humanId,u.accepted,u.fulfilled,u.benefit]);return fields.every(k=>JSON.stringify(r[k])===JSON.stringify(s[k]))&&JSON.stringify(uses(r))===JSON.stringify(uses(s));
 }catch{return false;}}

export function chooseThreeAction(o:ReturnType<typeof buildThreeObservation>,rng:RandomSource):ThreeAction{return selectLegacyUtility("threeStoryOmok",o,rng,brainRng=>chooseThreeActionLegacyV40(o,brainRng));}
