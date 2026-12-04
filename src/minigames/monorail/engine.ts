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

export type Direction=0|1|2|3; // N E S W
export interface RailTile {cell:number;ports:[Direction,Direction];station?:boolean}
export const RAIL_SHAPES:readonly [Direction,Direction][]=[[0,2],[1,3],[0,1],[1,2],[2,3],[0,3]];
export interface RailPosition {tiles:RailTile[];remaining:number}
export interface RailEvent {round:number;actorId:string;kind:'LAY'|'IMPOSSIBLE';laid:RailTile[];remaining:number;openEnds:number;outcome:'CONTINUE'|'CLOSED'|'EXHAUSTED'|'TRUE'|'REFUTED';winnerId:string|null;totals:Record<string,number>}
type RailCommand={kind:'LAY';actorId:string;tiles:RailTile[]}|{kind:'IMPOSSIBLE'|'DIAG'|'PLAN';actorId:string};
export interface RailState extends RailPosition {
 gameId:'monorail';rulesVersion:1;players:Player[];contracts:DeathMatchInitContext['contracts'];day:number;matchId:string;rngSeed:number;difficulty:'rookie'|'pro'|'god';modifier?:DeathMatchInitContext['modifier'];
 status:'PLAYING'|'FINISHED';round:number;turn:string;firstId:string;winnerId:string|null;proof:RailTile[]|null;history:RailEvent[];totals:Record<string,number>;diagnoses:Record<string,{round:number;possible:boolean}>;burnRounds:Record<string,number[]>;commands:RailCommand[];loopholes?:LoopholeRuntime;
}
const copy=<T,>(v:T):T=>structuredClone(v);
const square=(v:unknown):v is number=>Number.isInteger(v)&&Number(v)>=0&&Number(v)<49;
export function railNeighbor(cell:number,d:Direction):number|null {if(!square(cell))return null;const x=cell%7,y=Math.floor(cell/7),nx=x+[0,1,0,-1][d]!,ny=y+[-1,0,1,0][d]!;return nx<0||nx>6||ny<0||ny>6?null:ny*7+nx;}
const opposite=(d:Direction)=>(d+2)%4 as Direction;
const direction=(a:number,b:number):Direction=>{const d=([0,1,2,3] as Direction[]).find(d=>railNeighbor(a,d)===b);if(d===undefined)throw Error('轨道必须正交相邻。');return d;};
function cleanTile(t:RailTile):RailTile {if(!square(t.cell)||!Array.isArray(t.ports)||t.ports.length!==2||!t.ports.every(d=>Number.isInteger(d)&&d>=0&&d<=3)||t.ports[0]===t.ports[1])throw Error('轨道必须恰有两个不同开口。');return {cell:t.cell,ports:[...t.ports].sort((a,b)=>a-b) as [Direction,Direction],...(t.station?{station:true}:{})};}
/** Every legal board is one connected path (two open ports) or one cycle. */
export function railTopology(tiles:readonly RailTile[]){
 const map=new Map<number,RailTile>(),ends:{cell:number;direction:Direction;target:number}[]=[];let valid=true;
 try{for(const raw of tiles){const t=cleanTile(raw);if(map.has(t.cell))return{valid:false,closed:false,ends:[]};map.set(t.cell,t);}}catch{return {valid:false,closed:false,ends:[]};}
 for(const t of map.values())for(const d of t.ports){const n=railNeighbor(t.cell,d);if(n===null){valid=false;continue;}const other=map.get(n);if(other&&!other.ports.includes(opposite(d)))valid=false;else if(!other)ends.push({cell:t.cell,direction:d,target:n});}
 const seen=new Set<number>(),queue=tiles.length?[tiles[0]!.cell]:[];while(queue.length){const c=queue.pop()!;if(seen.has(c))continue;seen.add(c);const t=map.get(c)!;for(const d of t.ports){const n=railNeighbor(c,d);if(n!==null&&map.has(n)&&!seen.has(n))queue.push(n);}}
 valid=valid&&seen.size===tiles.length&&(ends.length===0||ends.length===2)&&tiles.length>=2;
 return {valid,closed:valid&&ends.length===0,ends};
}
/** Exact bounded backtracking: a legal path needs only join its two free ends.
 * BFS supplies a reachability/lower-bound oracle; DFS reconstructs a shortest
 * simple connector, pruning budget and checkerboard parity without timeouts. */
export function solveRail(p:RailPosition):{possible:boolean;solution:RailTile[];visited:number}{
 const top=railTopology(p.tiles);if(!top.valid)return {possible:false,solution:[],visited:0};if(top.closed)return {possible:true,solution:[],visited:0};
 if(!Number.isInteger(p.remaining)||p.remaining<1)return {possible:false,solution:[],visited:0};
 const [a,b]=top.ends as [typeof top.ends[number],typeof top.ends[number]],blocked=new Set(p.tiles.map(t=>t.cell)),dist=new Map<number,number>([[b.target,0]]),queue=[b.target];
 for(let i=0;i<queue.length;i++)for(const d of [0,1,2,3] as Direction[]){const n=railNeighbor(queue[i]!,d);if(n!==null&&!blocked.has(n)&&!dist.has(n)){dist.set(n,dist.get(queue[i]!)!+1);queue.push(n);}}
 const length=(dist.get(a.target)??Infinity)+1;if(length>p.remaining||(p.tiles.length+length)%2!==0)return {possible:false,solution:[],visited:dist.size};
 const cells:number[]=[];const backtrack=(c:number):boolean=>{cells.push(c);if(c===b.target)return true;for(const d of [0,1,2,3] as Direction[]){const n=railNeighbor(c,d);if(n!==null&&dist.get(n)===dist.get(c)!-1&&backtrack(n))return true;}cells.pop();return false;};
 if(!backtrack(a.target))return {possible:false,solution:[],visited:dist.size};
 const solution=cells.map((c,i)=>cleanTile({cell:c,ports:[direction(c,i?cells[i-1]!:a.cell),direction(c,i<cells.length-1?cells[i+1]!:b.cell)]}));
 if(!railTopology([...p.tiles,...solution]).closed)throw Error('闭环反证校验未通过。');return {possible:true,solution,visited:dist.size};
}
export function validRailBatch(p:RailPosition,raw:readonly RailTile[]):boolean {try{
 if(raw.length<1||raw.length>3||raw.length>p.remaining||raw.some(t=>t.station))return false;const batch=raw.map(cleanTile),cells=batch.map(t=>t.cell);if(new Set(cells).size!==cells.length||cells.some(c=>p.tiles.some(t=>t.cell===c)))return false;
 const row=cells.every(c=>Math.floor(c/7)===Math.floor(cells[0]!/7)),col=cells.every(c=>c%7===cells[0]!%7);if(!row&&!col)return false;
 const sorted=[...cells].sort((a,b)=>a-b);if(sorted.some((c,i)=>i>0&&c-sorted[i-1]! !== (row?1:7)))return false;
 return railTopology([...p.tiles,...batch]).valid;
 }catch{return false;}}
export function legalRailSingles(p:RailPosition):RailTile[]{const top=railTopology(p.tiles),cells=[...new Set(top.ends.map(e=>e.target))];return cells.flatMap(cell=>RAIL_SHAPES.map(ports=>({cell,ports:[...ports] as [Direction,Direction]}))).filter(t=>validRailBatch(p,[t]));}
const other=(s:RailState,id:string)=>{if(!s.players.some(p=>p.id===id))throw Error('本桌无此编号。');return s.players.find(p=>p.id!==id)!.id;};
export function createMonorail(ctx:DeathMatchInitContext):RailState {if(!validM3Players(ctx.players,2))throw Error('单轨铁路需要两席。');const players=copy(ctx.players).sort((a,b)=>Number(b.isHuman)-Number(a.isHuman)),seed=ctx.rngSeed??0,firstId=players[createSeededRng(`${seed}:rail-first`)()<.5?0:1]!.id;return {gameId:'monorail',rulesVersion:1,players,contracts:copy(ctx.contracts),day:ctx.day,matchId:ctx.matchId,rngSeed:seed,difficulty:ctx.difficulty??'pro',...(ctx.modifier?{modifier:copy(ctx.modifier)}:{}),tiles:[{cell:23,ports:[1,3],station:true},{cell:24,ports:[1,3],station:true}],remaining:16,status:'PLAYING',round:1,turn:firstId,firstId,winnerId:null,proof:null,history:[],totals:Object.fromEntries(players.map(p=>[p.id,0])),diagnoses:{},burnRounds:{},commands:[]};}
function assertTurn(s:RailState,id:string){if(s.status!=='PLAYING'||s.turn!==id)throw Error('尚未轮到本席铺轨。');}
export function layRail(s:RailState,id:string,raw:readonly RailTile[]):RailState {assertTurn(s,id);if(!validRailBatch(s,raw))throw Error('须1至3块连续同行或同列，开口相接且不顶边。');const laid=raw.map(cleanTile),tiles=[...s.tiles,...laid],remaining=s.remaining-laid.length,top=railTopology(tiles),winnerId=top.closed?id:remaining===0?other(s,id):null,totals={...s.totals,[id]:s.totals[id]!+laid.length},event:RailEvent={round:s.round,actorId:id,kind:'LAY',laid,remaining,openEnds:top.ends.length,outcome:top.closed?'CLOSED':remaining===0?'EXHAUSTED':'CONTINUE',winnerId,totals};return {...s,tiles,remaining,winnerId,totals,status:winnerId?'FINISHED':'PLAYING',round:winnerId?s.round:s.round+1,turn:other(s,id),history:[...s.history,event],commands:[...s.commands,{kind:'LAY',actorId:id,tiles:laid}]};}
export function declareImpossible(s:RailState,id:string):RailState {assertTurn(s,id);const answer=solveRail(s),winnerId=answer.possible?other(s,id):id,event:RailEvent={round:s.round,actorId:id,kind:'IMPOSSIBLE',laid:[],remaining:s.remaining,openEnds:railTopology(s.tiles).ends.length,outcome:answer.possible?'REFUTED':'TRUE',winnerId,totals:{...s.totals}};return {...s,status:'FINISHED',winnerId,proof:answer.possible?answer.solution:null,history:[...s.history,event],commands:[...s.commands,{kind:'IMPOSSIBLE',actorId:id}],...(s.loopholes?{loopholes:{version:1,uses:s.loopholes.uses.map(u=>({...u,fulfilled:true,benefit:!answer.possible&&u.humanId===id}))}}:{})};}
export function canDiagnoseRail(s:RailState,id:string){return s.status==='PLAYING'&&s.turn===id&&!!s.players.find(p=>p.id===id)?.pieces.length&&!s.modifier?.disablePieceBurn&&!s.burnRounds[id]?.includes(s.round);}
export function diagnoseRail(s:RailState,id:string):RailState {if(!canDiagnoseRail(s,id))throw Error('每回合一次拓扑诊断；本次未收费。');return {...s,players:s.players.map(p=>p.id===id?{...p,pieces:p.pieces.slice(1)}:p),diagnoses:{...s.diagnoses,[id]:{round:s.round,possible:solveRail(s).possible}},burnRounds:{...s.burnRounds,[id]:[...(s.burnRounds[id]??[]),s.round]},commands:[...s.commands,{kind:'DIAG',actorId:id}]};}
export function planRailTrap(s:RailState,id:string):RailState {assertTurn(s,id);if(s.loopholes?.uses.some(u=>u.humanId===id))throw Error('本局只登记一次端口逼困。');return {...s,loopholes:{version:1,uses:[...(s.loopholes?.uses??[]),{gameId:'monorail',round:s.round,humanId:id,accepted:true}]},commands:[...s.commands,{kind:'PLAN',actorId:id}]};}
export function buildRailObservation(s:RailState,id:string){const actor=s.players.find(p=>p.id===id);if(!actor)throw Error('无此席。');return {actor:copy(actor),actorId:id,tiles:copy(s.tiles),remaining:s.remaining,round:s.round,turn:s.turn,status:s.status,difficulty:s.difficulty,totals:{...s.totals},history:copy(s.history),peek:s.diagnoses[id]?.round===s.round?{...s.diagnoses[id]!}:null};}
export type RailAction={kind:'LAY';tiles:RailTile[]}|{kind:'IMPOSSIBLE'};
export function chooseRailActionLegacyV40(o:ReturnType<typeof buildRailObservation>,rng:RandomSource):RailAction {const solved=solveRail(o),legal=legalRailSingles(o);if(!solved.possible||!legal.length)return {kind:'IMPOSSIBLE'};const policy=mentalPolicy(o.actor,{gameId:'monorail',round:o.round});
 const closure=legal.find(t=>railTopology([...o.tiles,t]).closed);if(closure)return {kind:'LAY',tiles:[closure]};
 if(o.difficulty==='rookie'||policy?.collapse==='ALL_IN')return {kind:'LAY',tiles:[legal[Math.floor(rng()*legal.length)]!]};
 // Prefer publicly safe continuations, and take a multi-tile finish when possible.
 if(solved.solution.length<=3&&validRailBatch(o,solved.solution))return {kind:'LAY',tiles:solved.solution};
 const safe=legal.filter(t=>solveRail({tiles:[...o.tiles,t],remaining:o.remaining-1}).possible),pool=safe.length?safe:legal;
 const scored=pool.map(t=>({tile:t,score:solveRail({tiles:[...o.tiles,t],remaining:o.remaining-1}).solution.length+(o.difficulty==='god'?legalRailSingles({tiles:[...o.tiles,t],remaining:o.remaining-1}).filter(n=>railTopology([...o.tiles,t,n]).closed).length*100:0)})).sort((a,b)=>a.score-b.score);
 const best=scored.filter(t=>t.score===scored[0]!.score);return {kind:'LAY',tiles:[best[Math.floor(rng()*best.length)]!.tile]};
}
export const applyRailAction=(s:RailState,id:string,a:RailAction)=>a.kind==='LAY'?layRail(s,id,a.tiles):declareImpossible(s,id);
export function getRailPublicView(s:RailState,id=s.players.find(p=>p.isHuman)?.id??s.players[0]!.id){return {gameId:s.gameId,round:s.round,status:s.status,turn:s.turn,tiles:copy(s.tiles),remaining:s.remaining,ends:railTopology(s.tiles).ends,proof:s.proof?copy(s.proof):null,peek:s.diagnoses[id]?.round===s.round?{...s.diagnoses[id]!}:null,actors:s.players.map(p=>({id:p.id,name:p.name,total:s.totals[p.id]!})),winnerId:s.winnerId,last:s.history.at(-1)?copy(s.history.at(-1)!):null,planned:s.loopholes?.uses.some(u=>u.humanId===id)??false};}
export function getRailLedger(s:RailState):LedgerFrame{return {gameId:s.gameId,matchId:s.matchId,round:s.round,actors:s.players.map(p=>({id:p.id,name:p.name})),events:s.history.map(h=>({id:`${h.round}:${h.actorId}`,actorId:h.actorId,round:h.round,kind:'play',value:h.laid.length,label:h.kind==='LAY'?'公开铺轨':h.outcome==='TRUE'?'不可能宣言成立':'闭环反证，宣言失败'}))};}
export function getRailRecap(runtime:PluginRuntimeSnapshot,players:readonly Player[],id='human'):RoundRecap|null {const s=runtime.state as RailState,h=s.history.at(-1);if(!h)return null;const name=(id:string)=>players.find(p=>p.id===id)?.name??'该席',rows=players.map(p=>highlight(p.id,p.name,h.actorId===p.id?h.laid.length:0,h.totals[p.id]??0,'块铺轨',h.winnerId===p.id));return {id:recapId(runtime,h.round),gameId:s.gameId,round:h.round,roundLabel:`第 ${h.round} 步战报`,winnerTitle:h.winnerId?`${name(h.winnerId)} 胜出`:`${name(h.actorId)} 铺设 ${h.laid.length} 块`,reasonSummary:h.outcome==='REFUTED'?`Impossible被反证：虚线${s.proof?.length??0}块可闭环，宣言方落败`:h.outcome==='TRUE'?'剩余轨数内无闭环解，Impossible成立':h.outcome==='CLOSED'?'所有轨道与双站形成唯一无悬口闭环':h.outcome==='EXHAUSTED'?'16块用尽仍未闭环，末次铺轨方落败':`落点${h.laid.map(t=>t.cell+1).join('、')}；剩余${h.remaining}轨，开放端口${h.openEnds}`,playerDelta:rows.find(r=>r.actorId===id)!.text,highlights:prioritizeHighlights(rows,id),mode:'banner'};}
export function getRailResult(s:RailState):MinigameResult {if(s.status!=='FINISHED'||!s.winnerId)throw Error('单轨铁路尚未终裁。');const human=s.players.find(p=>p.isHuman)?.id??'',own=s.history.filter(h=>h.actorId===human),peeks=s.burnRounds[human]?.length??0;return {winnerIds:[s.winnerId],loserId:other(s,s.winnerId),pieceRewards:{},playerStatsDelta:{bluffsAttempted:own.filter(h=>h.kind==='IMPOSSIBLE').length,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:peeks},profileDelta:{monorailTurns:own.length,monorailLaid:s.totals[human],monorailChallenges:own.filter(h=>h.kind==='IMPOSSIBLE').length,monorailFalseChallenges:own.filter(h=>h.outcome==='REFUTED').length,monorailDiagnoses:peeks} as MinigameResult['profileDelta'],summaryLog:s.history.map(h=>`第${h.round}步：${h.kind==='LAY'?`铺${h.laid.length}块，余${h.remaining}`:h.outcome==='TRUE'?'无解宣言成立':'宣言被闭环反证'}。`)};}
export function validateRailRuntime(value:unknown,players?:readonly Player[],matchId?:string):value is RailState {try{if(!record(value))return false;const s=value as unknown as RailState;if(s.gameId!=='monorail'||s.rulesVersion!==1||!validM3Players(s.players,2,players)||typeof s.matchId!=='string'||matchId&&s.matchId!==matchId||!Number.isSafeInteger(s.day)||s.day<1||s.day>100||!Number.isSafeInteger(s.rngSeed)||s.rngSeed<0||s.rngSeed>0xffffffff||!['rookie','pro','god'].includes(s.difficulty)||!Array.isArray(s.commands)||s.commands.length>70||!Array.isArray(s.contracts))return false;let r=createMonorail(s);for(const c of s.commands){if(c.kind==='LAY')r=layRail(r,c.actorId,c.tiles);else if(c.kind==='IMPOSSIBLE')r=declareImpossible(r,c.actorId);else if(c.kind==='PLAN')r=planRailTrap(r,c.actorId);else if(c.kind==='DIAG'){r.players=r.players.map(p=>({...p,pieces:[{id:'audit',source:'TRADE',glyphId:'NONE',isFlipped:false,rotation:0}]}));r=diagnoseRail(r,c.actorId);}else return false;}
 const keys=['tiles','remaining','status','round','turn','firstId','winnerId','proof','history','totals','diagnoses','burnRounds','commands']as const;return keys.every(k=>JSON.stringify(r[k])===JSON.stringify(s[k]))&&JSON.stringify((r.loopholes?.uses??[]).map(u=>[u.gameId,u.round,u.humanId,u.accepted,u.fulfilled,u.benefit]))===JSON.stringify((s.loopholes?.uses??[]).map(u=>[u.gameId,u.round,u.humanId,u.accepted,u.fulfilled,u.benefit]));
 }catch{return false;}}

export function chooseRailAction(o:ReturnType<typeof buildRailObservation>,rng:RandomSource):RailAction{return selectLegacyUtility("monorail",o,rng,brainRng=>chooseRailActionLegacyV40(o,brainRng));}
