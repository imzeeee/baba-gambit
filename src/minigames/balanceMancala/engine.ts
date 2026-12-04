import {selectLegacyUtility} from '../../ai/kernel/legacy';
import type {MainMatchInitContext,PluginRuntimeSnapshot} from '../../v2/pluginTypes';
import type {MainMatchResult} from '../../types/mainMatch';
import type {Player} from '../../types/game';
import {createSeededRng,type RandomSource} from '../../utils/rng';
import {record,validM3Players} from '../../m3/validation';
import {mentalPolicy} from '../../v3/psychology/decision';
import type {LedgerFrame} from '../../v3/ledger';
import type {WithLoopholes} from '../../v3/intrigue/loopholeTypes';
import {highlight,prioritizeHighlights,recapId,type RoundRecap} from '../../v341/recapTypes';

export type MancalaColor='RED'|'BLUE'|'GREEN';
export type MancalaSlotColor=MancalaColor|'ANGEL'|'DEMON';
export type MancalaScores=Record<string,[number,number,number]>;
export const MANCALA_COLORS:readonly MancalaColor[]=['RED','BLUE','GREEN'];
export const MANCALA_SLOTS:readonly MancalaSlotColor[]=['ANGEL','RED','BLUE','GREEN','RED','BLUE','GREEN','DEMON','RED','BLUE','GREEN','RED','BLUE','GREEN'];
export const mancalaColorName=(color:MancalaSlotColor)=>({RED:'红',BLUE:'蓝',GREEN:'绿',ANGEL:'天使盘',DEMON:'恶魔盘'})[color];
const copy=<T,>(v:T):T=>structuredClone(v),integer=(v:unknown,a:number,b:number):v is number=>Number.isSafeInteger(v)&&Number(v)>=a&&Number(v)<=b;
export const mancalaPiecesPerPlayer=(n:number)=>n===4?4:n<=6?3:2;
export const balanceScore=(s:readonly number[])=>2*Math.min(...s)-Math.max(...s);
export function mancalaScoredColor(slot:number,scores:readonly number[]):number {
 const color=MANCALA_SLOTS[slot];if(!color)throw Error('不存在该槽位。');
 if(color==='ANGEL')return scores.indexOf(Math.min(...scores));
 if(color==='DEMON')return scores.indexOf(Math.max(...scores));
 return MANCALA_COLORS.indexOf(color);
}
export interface MancalaMovePreview {from:number;path:number[];to:number;ownerId:string;amount:number;color:MancalaColor;slotColor:MancalaSlotColor;before:Record<string,number>;after:Record<string,number>;delta:Record<string,number>;board:string[][];scores:MancalaScores}
export interface MancalaEvent {step:number;kind:'PLACE'|'MOVE';actorId:string;from:number;to:number;ownerId:string;amount:number;color:MancalaColor|null;slotColor:MancalaSlotColor;before:Record<string,number>;after:Record<string,number>;scores:MancalaScores;rankBefore:string[];rankAfter:string[]}
export type MancalaCommand={kind:'PLACE';actorId:string;slot:number}|{kind:'AUTO'}|{kind:'SOW';actorId:string;slot:number}|{kind:'PREVIEW';actorId:string}|{kind:'PLAN';actorId:string};
export interface MancalaState extends WithLoopholes {
 gameId:'balanceMancala';rulesVersion:1;players:Player[];contracts:MainMatchInitContext['contracts'];relationships:MainMatchInitContext['relationships'];socialSignals:MainMatchInitContext['socialSignals'];day:number;matchId:string;rngSeed:number;difficulty:'rookie'|'pro'|'god';modifier?:MainMatchInitContext['modifier'];
 status:'SETUP'|'PLAYING'|'FINISHED';round:number;moveCount:number;placementCount:number;maxRounds:60;turn:string;seatOrder:string[];board:string[][];remaining:Record<string,number>;scores:MancalaScores;previewTurns:Record<string,number[]>;events:MancalaEvent[];commands:MancalaCommand[];
}
export function mancalaRanking(s:Pick<MancalaState,'seatOrder'|'scores'>):string[]{return [...s.seatOrder].sort((a,b)=>balanceScore(s.scores[b]!)-balanceScore(s.scores[a]!)||Math.min(...s.scores[b]!)-Math.min(...s.scores[a]!)||s.scores[b]!.reduce((n,v)=>n+v,0)-s.scores[a]!.reduce((n,v)=>n+v,0)||s.seatOrder.indexOf(a)-s.seatOrder.indexOf(b));}
export function createBalanceMancala(ctx:MainMatchInitContext):MancalaState {
 if(!validM3Players(ctx.players,[4,8])||ctx.players.filter(p=>p.isHuman).length>1||!Array.isArray(ctx.contracts)||!record(ctx.relationships)||!Array.isArray(ctx.socialSignals)||!integer(ctx.rngSeed??0,0,0xffffffff))throw Error('平衡播棋需要4至8个完整席位。');
 const players=copy(ctx.players),seatOrder=players.map(p=>p.id),remaining=Object.fromEntries(seatOrder.map(id=>[id,mancalaPiecesPerPlayer(players.length)]));
 return {gameId:'balanceMancala',rulesVersion:1,players,contracts:copy(ctx.contracts),relationships:copy(ctx.relationships),socialSignals:copy(ctx.socialSignals),day:ctx.day,matchId:ctx.matchId,rngSeed:ctx.rngSeed??0,difficulty:ctx.difficulty??'pro',...(ctx.modifier?{modifier:copy(ctx.modifier)}:{}),status:'SETUP',round:1,moveCount:0,placementCount:0,maxRounds:60,turn:seatOrder[0]!,seatOrder,board:Array.from({length:14},()=>[]),remaining,scores:Object.fromEntries(seatOrder.map(id=>[id,[0,0,0]as[number,number,number]])),previewTurns:{},events:[],commands:[]};
}
export function legalMancalaSlots(s:Pick<MancalaState,'board'|'turn'|'status'>,id=s.turn):number[]{return s.status==='PLAYING'?s.board.flatMap((stack,i)=>stack.includes(id)?[i]:[]):s.status==='SETUP'?Array.from({length:14},(_,i)=>i):[];}
export function placeMancala(s:MancalaState,id:string,slot:number):MancalaState {
 if(s.status!=='SETUP'||s.turn!==id||!integer(slot,0,13)||!s.remaining[id])throw Error('轮到本人时可放一枚待布棋子。');
 const n=copy(s),ranks=mancalaRanking(s),totals=Object.fromEntries(s.seatOrder.map(p=>[p,balanceScore(s.scores[p]!)]));n.board[slot]!.push(id);n.remaining[id]!--;n.placementCount++;
 n.events.push({step:0,kind:'PLACE',actorId:id,from:slot,to:slot,ownerId:id,amount:0,color:null,slotColor:MANCALA_SLOTS[slot]!,before:totals,after:{...totals},scores:copy(n.scores),rankBefore:ranks,rankAfter:[...ranks]});
 if(Object.values(n.remaining).every(v=>v===0)){n.status='PLAYING';n.turn=n.seatOrder[0]!;}else {const start=n.seatOrder.indexOf(id);for(let i=1;i<=n.seatOrder.length;i++){const next=n.seatOrder[(start+i)%n.seatOrder.length]!;if(n.remaining[next]!>0){n.turn=next;break;}}}
 n.commands.push({kind:'PLACE',actorId:id,slot});return n;
}
export function recommendedMancalaPlacement(s:Pick<MancalaState,'rngSeed'|'placementCount'|'board'|'turn'>):number {
 const rng=createSeededRng(`${s.rngSeed}:mancala-setup:${s.placementCount}:${s.turn}`),slots=Array.from({length:14},(_,i)=>i).map(slot=>({slot,key:s.board[slot]!.length*2+(MANCALA_SLOTS[slot]==='DEMON'?.5:0)+rng()}));return slots.sort((a,b)=>a.key-b.key)[0]!.slot;
}
export function autoPlaceMancala(s:MancalaState):MancalaState {
 if(s.status!=='SETUP')throw Error('布阵已经结束。');let n=copy(s);while(n.status==='SETUP')n=placeMancala(n,n.turn,recommendedMancalaPlacement(n));return {...n,commands:[...s.commands,{kind:'AUTO'}]};
}
/** All inputs and all returned values are public board information. FIFO is the fixed stack order. */
export function mancalaMovePreview(s:Pick<MancalaState,'board'|'scores'|'seatOrder'>,from:number):MancalaMovePreview {
 if(!integer(from,0,13)||!s.board[from]?.length)throw Error('空格没有可播撒的棋子。');const board=s.board.map(stack=>[...stack]),stack=board[from]!,path:number[]=[];board[from]=[];
 stack.forEach((id,i)=>{const slot=(from+i+1)%14;board[slot]!.push(id);path.push(slot);});
 const to=path.at(-1)!,ownerId=stack.at(-1)!,amount=board[to]!.length,scores=copy(s.scores),color=mancalaScoredColor(to,scores[ownerId]!);scores[ownerId]![color]!+=amount;
 const before=Object.fromEntries(s.seatOrder.map(id=>[id,balanceScore(s.scores[id]!)])),after=Object.fromEntries(s.seatOrder.map(id=>[id,balanceScore(scores[id]!)]));
 return {from,path,to,ownerId,amount,color:MANCALA_COLORS[color]!,slotColor:MANCALA_SLOTS[to]!,before,after,delta:Object.fromEntries(s.seatOrder.map(id=>[id,after[id]!-before[id]!])),board,scores};
}
export function planMancalaTrap(s:MancalaState,id:string):MancalaState {
 if(s.status!=='PLAYING'||s.turn!==id||s.loopholes?.uses.some(u=>u.round===s.round))throw Error('每步只可在本人播撒前登记一次。');
 const leader=mancalaRanking(s).find(p=>p!==id)!;return {...copy(s),loopholes:{version:1,uses:[...(s.loopholes?.uses??[]),{gameId:'balanceMancala',round:s.round,humanId:id,targetId:leader,accepted:true}]},commands:[...s.commands,{kind:'PLAN',actorId:id}]};
}
export function sowMancala(s:MancalaState,id:string,from:number):MancalaState {
 if(s.status!=='PLAYING'||s.turn!==id||!legalMancalaSlots(s,id).includes(from))throw Error('只能抓取含本人棋子的整堆。');
 const move=mancalaMovePreview(s,from),n=copy(s),rankBefore=mancalaRanking(s),step=s.moveCount+1;n.board=move.board;n.scores=move.scores;n.moveCount=step;n.round=step+1;
 const rankAfter=mancalaRanking(n),leader=rankBefore[0]!,attack=move.slotColor==='DEMON'&&move.ownerId===leader&&leader!==id&&move.delta[leader]!<0;
 n.events.push({step,kind:'MOVE',actorId:id,from,to:move.to,ownerId:move.ownerId,amount:move.amount,color:move.color,slotColor:move.slotColor,before:move.before,after:move.after,scores:copy(move.scores),rankBefore,rankAfter});
 const planned=n.loopholes?.uses.find(u=>u.round===s.round&&u.humanId===id);if(planned){planned.fulfilled=attack;planned.benefit=attack;}else if(attack&&n.players.find(p=>p.id===id)?.isHuman)n.loopholes={version:1,uses:[...(n.loopholes?.uses??[]),{gameId:'balanceMancala',round:s.round,humanId:id,targetId:leader,accepted:true,fulfilled:true,benefit:true}]};
 n.status=Object.values(n.scores).some(v=>Math.max(...v)>=30)||step>=60?'FINISHED':'PLAYING';n.turn=n.seatOrder[(n.seatOrder.indexOf(id)+1)%n.seatOrder.length]!;n.commands.push({kind:'SOW',actorId:id,slot:from});return n;
}
export function canPreviewMancala(s:MancalaState,id:string):boolean{return s.status==='PLAYING'&&s.turn===id&&!s.previewTurns[id]?.includes(s.round)&&!s.modifier?.disablePieceBurn&&!!s.players.find(p=>p.id===id)?.pieces.length;}
export function burnMancalaPreview(s:MancalaState,id:string):MancalaState {
 if(!canPreviewMancala(s,id))throw Error('仅本人播撒前可查沙盘，每回合一次；未扣费。');const n=copy(s);n.previewTurns[id]=[...(n.previewTurns[id]??[]),s.round];n.players=n.players.map(p=>p.id===id?{...p,pieces:p.pieces.slice(1)}:p);n.commands.push({kind:'PREVIEW',actorId:id});return n;
}
export function buildMancalaObservation(s:MancalaState,id:string){const actor=s.players.find(p=>p.id===id);if(!actor)throw Error('没有该席位。');return {actor:copy(actor),actorId:id,difficulty:s.difficulty,rngSeed:s.rngSeed,placementCount:s.placementCount,round:s.round,status:s.status,turn:s.turn,seatOrder:[...s.seatOrder],board:s.board.map(stack=>[...stack]),scores:copy(s.scores),legal:legalMancalaSlots(s,id)};}
export type MancalaObservation=ReturnType<typeof buildMancalaObservation>;
const evalMancala=(s:Pick<MancalaState,'scores'>,id:string)=>balanceScore(s.scores[id]!)-Math.max(...Object.keys(s.scores).filter(p=>p!==id).map(p=>balanceScore(s.scores[p]!)))*.55;
export function chooseMancalaActionLegacyV40(o:MancalaObservation,rng:RandomSource):{kind:'PLACE'|'SOW';slot:number} {
 if(o.turn!==o.actorId||o.status==='FINISHED')throw Error('该席当前不能行动。');if(o.status==='SETUP')return {kind:'PLACE',slot:recommendedMancalaPlacement(o)};
 const policy=mentalPolicy(o.actor,{gameId:'balanceMancala',round:o.round,leading:mancalaRanking(o)[0]===o.actorId});
 const options=o.legal.map(slot=>{const m=mancalaMovePreview(o,slot);let utility=evalMancala(m,o.actorId)-evalMancala(o,o.actorId);
  if(policy?.collapse==='ALL_IN')utility=m.ownerId===o.actorId?m.amount:0;
  else if(policy?.collapse==='FOLLOW')utility=m.delta[o.actorId]!-.3*Math.max(...m.scores[o.actorId]!);
  else if(o.difficulty!=='rookie'){
   const next=o.seatOrder[(o.seatOrder.indexOf(o.actorId)+1)%o.seatOrder.length]!,replies=m.board.flatMap((stack,i)=>stack.includes(next)?[i]:[]),replyState={...o,...m};
   const reply=replies.map(from=>mancalaMovePreview(replyState,from)).sort((a,b)=>evalMancala(b,next)-evalMancala(a,next))[0];if(reply)utility+=.6*(evalMancala(reply,o.actorId)-evalMancala(m,o.actorId));
   if(o.difficulty==='god'&&reply){const following=o.seatOrder[(o.seatOrder.indexOf(o.actorId)+2)%o.seatOrder.length]!,after={...o,...reply},third=reply.board.flatMap((stack,i)=>stack.includes(following)?[i]:[]).map(from=>mancalaMovePreview(after,from)).sort((a,b)=>evalMancala(b,following)-evalMancala(a,following))[0];if(third)utility+=.3*(evalMancala(third,o.actorId)-evalMancala(reply,o.actorId));}
  }
  return {slot,utility:utility+(o.difficulty==='rookie'?rng()*2:rng()*.15)};
 });options.sort((a,b)=>b.utility-a.utility||a.slot-b.slot);return {kind:'SOW',slot:options[0]!.slot};
}
export function getMancalaPublicView(s:MancalaState,viewerId=s.players.find(p=>p.isHuman)?.id??s.seatOrder[0]!){
 const ranks=mancalaRanking(s),leader=ranks[0]!,own=s.players.find(p=>p.id===viewerId);if(!own)throw Error('没有该观察席位。');
 return {gameId:s.gameId,round:s.round,moveCount:s.moveCount,status:s.status,turn:s.turn,board:s.board.map(v=>[...v]),slots:[...MANCALA_SLOTS],legal:legalMancalaSlots(s,viewerId),remaining:{...s.remaining},viewerId,leaderId:leader,
  actors:s.players.map((p,i)=>({id:p.id,name:p.name,seat:i+1,scores:[...s.scores[p.id]!]as[number,number,number],total:balanceScore(s.scores[p.id]!),rank:ranks.indexOf(p.id)+1})),
  last:s.events.at(-1)?copy(s.events.at(-1)!):null,previewActive:s.status==='PLAYING'&&s.turn===viewerId&&!!s.previewTurns[viewerId]?.includes(s.round),
  previews:s.status==='PLAYING'&&s.turn===viewerId&&s.previewTurns[viewerId]?.includes(s.round)?legalMancalaSlots(s,viewerId).map(from=>{const m=mancalaMovePreview(s,from);return {from,to:m.to,ownerId:m.ownerId,amount:m.amount,color:m.color,selfDelta:m.delta[viewerId]!,leaderDelta:m.delta[leader]!};}):[],planned:s.loopholes?.uses.some(u=>u.round===s.round&&u.humanId===viewerId)??false};
}
export function getMancalaLedger(s:MancalaState):LedgerFrame{return {gameId:s.gameId,matchId:s.matchId,round:s.round,actors:s.players.map(p=>({id:p.id,name:p.name})),events:s.events.filter(e=>e.kind==='MOVE').flatMap(e=>[{id:`${e.step}:sow`,actorId:e.actorId,round:e.step,kind:'play' as const,value:e.amount,label:`${e.from+1}槽播至${e.to+1}槽，${mancalaColorName(e.slotColor)}`},...s.seatOrder.map(id=>({id:`${e.step}:score:${id}`,actorId:id,round:e.step,kind:'chips' as const,value:e.after[id]!,label:'公开极差积分'}))])};}
export function getMancalaRecap(runtime:PluginRuntimeSnapshot,_players:readonly Player[],viewer='human'):RoundRecap|null {
 const s=runtime.state as MancalaState,h=s.events.at(-1);if(!h)return null;const name=(id:string)=>s.players.find(p=>p.id===id)!.name,rows=s.players.map(p=>highlight(p.id,p.name,h.after[p.id]!-h.before[p.id]!,h.after[p.id]!,'分',h.rankAfter[0]===p.id));
 return {id:recapId(runtime,h.step,h.kind==='PLACE'?`place-${s.placementCount}`:''),gameId:s.gameId,round:h.step,roundLabel:h.kind==='PLACE'?`布阵第 ${s.placementCount} 子`:`第 ${h.step} 步战报`,winnerTitle:h.kind==='PLACE'?`${name(h.actorId)} 已布一子`:`${name(h.ownerId)} ${mancalaColorName(h.color!)}色 +${h.amount}`,
  reasonSummary:h.kind==='PLACE'?`${h.to+1}槽新增一子，公开顺序排入堆尾`:`${name(h.actorId)} 抓${h.from+1}槽 → ${h.to+1}槽${mancalaColorName(h.slotColor)}；末子归${name(h.ownerId)}，落点共${h.amount}子；该席第${h.rankBefore.indexOf(h.ownerId)+1}→${h.rankAfter.indexOf(h.ownerId)+1}位`,
  playerDelta:rows.find(p=>p.actorId===viewer)!.text,highlights:prioritizeHighlights(rows,viewer),mode:'banner',details:s.players.map(p=>`${p.name}：红${h.scores[p.id]![0]}／蓝${h.scores[p.id]![1]}／绿${h.scores[p.id]![2]}；2×最低−最高=${h.after[p.id]}`)};
}
export function getMancalaResult(s:MancalaState):MainMatchResult {
 if(s.status!=='FINISHED')throw Error('本局尚未终裁。');const rankingIds=mancalaRanking(s),human=s.players.find(p=>p.isHuman)?.id??'',own=s.events.filter(h=>h.kind==='MOVE'&&h.actorId===human),attacks=s.loopholes?.uses.filter(u=>u.humanId===human&&u.benefit).length??0;
 return {gameId:s.gameId,matchId:s.matchId,rankingIds,winnerIds:[rankingIds[0]!],loserId:rankingIds.at(-1)!,detainedPlayerId:rankingIds.at(-2),pieceRewards:{},breaches:[],playerStatsDelta:{bluffsAttempted:attacks,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:s.previewTurns[human]?.length??0},profileDelta:{mancalaMoves:own.length,mancalaAngels:own.filter(h=>h.slotColor==='ANGEL').length,mancalaDemons:own.filter(h=>h.slotColor==='DEMON').length,mancalaAttacks:attacks,mancalaPreviews:s.previewTurns[human]?.length??0},summaryLog:rankingIds.map(id=>`${s.players.find(p=>p.id===id)!.name}：${s.scores[id]!.join('/')}，极差积分${balanceScore(s.scores[id]!)}`)};
}
export function validateMancalaRuntime(value:unknown,players?:readonly Player[],matchId?:string):value is MancalaState {try{
 if(!record(value))return false;const s=value as unknown as MancalaState;if(s.gameId!=='balanceMancala'||s.rulesVersion!==1||!validM3Players(s.players,[4,8],players)||typeof s.matchId!=='string'||matchId&&s.matchId!==matchId||!integer(s.day,1,100)||!integer(s.rngSeed,0,0xffffffff)||!['rookie','pro','god'].includes(s.difficulty)||!Array.isArray(s.contracts)||!record(s.relationships)||!Array.isArray(s.socialSignals)||!Array.isArray(s.commands)||s.commands.length>250)return false;
 let r=createBalanceMancala(s);for(const c of s.commands){if(c.kind==='PLACE')r=placeMancala(r,c.actorId,c.slot);else if(c.kind==='AUTO')r=autoPlaceMancala(r);else if(c.kind==='SOW')r=sowMancala(r,c.actorId,c.slot);else if(c.kind==='PLAN')r=planMancalaTrap(r,c.actorId);else if(c.kind==='PREVIEW'){r.players=r.players.map(p=>({...p,pieces:[{id:'audit',source:'TRADE',glyphId:'NONE',isFlipped:false,rotation:0}]}));r=burnMancalaPreview(r,c.actorId);}else return false;}
 const fields=['status','round','moveCount','placementCount','maxRounds','turn','seatOrder','board','remaining','scores','previewTurns','events','commands']as const;
 return fields.every(k=>JSON.stringify(r[k])===JSON.stringify(s[k]))&&JSON.stringify((r.loopholes?.uses??[]).map(u=>[u.round,u.humanId,u.targetId,u.fulfilled,u.benefit]))===JSON.stringify((s.loopholes?.uses??[]).map(u=>[u.round,u.humanId,u.targetId,u.fulfilled,u.benefit]));
 }catch{return false;}}

export function chooseMancalaAction(o:MancalaObservation,rng:RandomSource):{kind:'PLACE'|'SOW';slot:number}{return selectLegacyUtility("balanceMancala",o,rng,brainRng=>chooseMancalaActionLegacyV40(o,brainRng));}
