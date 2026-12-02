import type {Player} from '../types/game';
import type {PluginRuntimeSnapshot} from '../v2/pluginTypes';
import type {LimitedRpsState} from '../minigames/limitedRps/engine';
import type {LiarsDiceState} from '../minigames/liarsDice/engine';
import type {DualCipherState,CipherGuess} from '../minigames/dualCipher/engine';
import type {TwelveShogiState,ShogiPosition,ShogiKind} from '../minigames/twelveShogi/engine';
import type {NineGridFlipState} from '../minigames/nineGridFlip/engine';
import type {SiegeState} from '../minigames/siegeBlockade/engine';
import type {UnknownState} from '../minigames/unknownLaw/engine';
import {highlight,prioritizeHighlights,recapId,type RoundRecap,type RecapHighlight} from './recapTypes';

const name=(players:readonly Player[],id:string|null|undefined)=>players.find(p=>p.id===id)?.name??'参赛者';
const number=(value:unknown)=>typeof value==='number'&&Number.isFinite(value)?value:0;
const array=<T,>(value:readonly T[]|undefined):readonly T[]=>Array.isArray(value)?value:[];
const plainWinner=(players:readonly Player[],id:string|null|undefined)=>id?`${name(players,id)}胜出`:'本轮流局';
const rpsNames:Record<string,string>={ROCK:'石头',SCISSORS:'剪刀',PAPER:'布'};
const shogiNames:Record<ShogiKind,string>={KING:'将',ROOK:'车',BISHOP:'相',PAWN:'兵',HEN:'侯'};
function result(runtime:PluginRuntimeSnapshot,round:number,roundLabel:string,winnerTitle:string,reasonSummary:string,rows:RecapHighlight[],viewer:string,mode:RoundRecap['mode'],event:string,details?:string[]):RoundRecap {
 return {id:recapId(runtime,round,event),gameId:runtime.pluginId,round,roundLabel,winnerTitle,reasonSummary,playerDelta:rows.find(h=>h.actorId===viewer)?.text??'±0 → 0',highlights:prioritizeHighlights(rows,viewer),mode,...(details?.length?{details}:{})};
}
function limited(runtime:PluginRuntimeSnapshot,s:LimitedRpsState,players:readonly Player[],viewer:string):RoundRecap|null {
 const history=array(s.history),last=history.at(-1);if(!last)return null;
 const initial=Math.max(2,Math.min(100,Math.floor(20*number(s.modifier?.resourceMultiplier??1)))),balances=Object.fromEntries(players.map(p=>[p.id,initial]));
 let before={...balances};
 for(const h of history){before={...balances};const paid=Object.fromEntries(players.map(p=>[p.id,1]));for(const a of array(h.actions))paid[a.actorId]=number(paid[a.actorId])+number(a.amount);
  for(const p of players)balances[p.id]=number(balances[p.id])-number(paid[p.id]);
  if(h.winnerId)balances[h.winnerId]=number(balances[h.winnerId])+number(h.pot);else for(const p of players)balances[p.id]=number(balances[p.id])+number(paid[p.id]);
 }
 const draw=s.status==='FINISHED'?s.tiebreakDraws:undefined,champion=s.status==='FINISHED'?s.winnerId:null;
 const rows=players.map(p=>highlight(p.id,p.name,number(balances[p.id])-number(before[p.id]),number(balances[p.id]),'筹码',p.id===(draw?champion:last.winnerId)));
 const loser=players.find(p=>p.id!==last.winnerId)?.id;
 let reason=last.foldedId?`${name(players,last.foldedId)}弃牌，${name(players,last.winnerId)}收取底池 ${last.pot} 筹码。`:last.winnerId?`${name(players,last.winnerId)}的${rpsNames[last.cards[last.winnerId]!]??'牌'}克制${name(players,loser)}的${rpsNames[last.cards[loser!]!]??'牌'}，收取底池 ${last.pot} 筹码。`:`双方同出${rpsNames[last.cards[players[0]!.id]!]??'相同花色'}，各自退回本手下注。`;
 if(draw)reason+=`终场筹码相同，公开加赛抽牌 ${players.map(p=>`${p.name} [${draw[p.id]}]`).join('／')}，${name(players,champion)}胜出；加赛不另增减筹码。`;
 else if(s.status==='TIEBREAK')reason+='终场筹码相同，待公开抽牌加赛。';
 else if(champion)reason+=`终场按累计筹码由${name(players,champion)}胜出。`;
 const terminal=s.status==='FINISHED'?['FINISHED',champion,draw]:s.status==='TIEBREAK'?'TIEBREAK':null;
 return result(runtime,last.round,draw?`第 ${last.round} 轮公开加赛结算`:`第 ${last.round} 轮结算`,draw?`${name(players,champion)}赢得公开加赛`:last.winnerId?`${name(players,last.winnerId)}赢得本手`:'双方平局，退回下注',reason,rows,viewer,'popup',JSON.stringify([last.round,last.winnerId,last.foldedId,last.pot,last.actions,terminal]));
}
function dice(runtime:PluginRuntimeSnapshot,s:LiarsDiceState,players:readonly Player[],viewer:string):RoundRecap|null {
 const history=array(s.history),last=history.at(-1);if(!last)return null;
 const winner=players.find(p=>p.id!==last.loserId)?.id,counts=Object.fromEntries(players.map(p=>[p.id,5-history.filter(h=>h.loserId===p.id).length]));
 const rows=players.map(p=>highlight(p.id,p.name,p.id===last.loserId?-1:0,number(counts[p.id]),'骰',p.id===winner));
 const success=last.loserId===last.bid.actorId;
 const reason=`${name(players,last.bid.actorId)}叫 ${last.bid.quantity} 个 ${last.bid.face} 点，开盅实有 ${last.matches} 个；${name(players,last.challengerId)}质疑${success?'成功':'失败'}，${name(players,last.loserId)}失去 1 骰。`;
 const details=players.map(p=>`${p.name}本盅公开骰面：${last.dice[p.id]!.join('、')}。`);
 return result(runtime,last.round,`第 ${last.round} 盅结算`,`${name(players,winner)}赢得本盅`,reason,rows,viewer,'popup',JSON.stringify([last.round,last.bid,last.matches,last.loserId]),details);
}
function cipherHidden(s:DualCipherState,id:string,a:CipherGuess){return s.status==='PLAYING'&&a.obscuredUntilRound!==undefined&&s.round<=a.obscuredUntilRound&&!array(s.attempts[id]).some(next=>next.round>a.round);}
/** The public tie-break score, calculated only after terminal feedback has been released. */
function cipherEvidence(attempts:readonly CipherGuess[]){
 let pool:number[][]=[];for(let a=0;a<6;a++)for(let b=0;b<6;b++)for(let c=0;c<6;c++)for(let d=0;d<6;d++)if(new Set([a,b,c,d]).size===4)pool.push([a,b,c,d]);
 let score=0;for(const attempt of attempts){pool=pool.filter(code=>{const bulls=code.filter((n,i)=>n===attempt.guess[i]).length,cows=code.filter(n=>attempt.guess.includes(n)).length-bulls;return bulls===attempt.bulls&&cows===attempt.cows;});score+=360-pool.length;}return score;
}
function cipher(runtime:PluginRuntimeSnapshot,s:DualCipherState,players:readonly Player[],viewer:string):RoundRecap|null {
 const submissions=players.flatMap((p,seat)=>array(s.attempts[p.id]).map((a,index)=>({a,id:p.id,seat,index}))).sort((a,b)=>a.a.round-b.a.round||a.seat-b.seat);
 const latest=submissions.at(-1),reaction=array(s.tactics?.reactions).at(-1);
 const latestOrder=latest?latest.a.round*2+latest.seat:-1,reactionSeat=players.findIndex(p=>p.id===reaction?.actorId),reactionOrder=reaction?reaction.round*2+reactionSeat:-1;
 if(reaction&&reactionOrder>latestOrder){
  const rows=players.map(p=>{const total=number(s.tactics?.remaining[p.id]);return highlight(p.id,p.name,p.id===reaction.actorId?-1:0,total,'战术点');});
  return result(runtime,reaction.round,`第 ${reaction.round} 轮战术回执`,`${name(players,reaction.actorId)}已${reaction.kind==='JAM'?'干扰信号':'发出施压'}`,reaction.kind==='JAM'?`${name(players,reaction.targetId)}下次猜测反馈暂封一轮，破译判定仍照常。`:`${name(players,reaction.targetId)}回应：“${reaction.text}”`,rows,viewer,'banner',JSON.stringify([reaction.round,reaction.actorId,reaction.kind,array(s.tactics?.reactions).length]));
 }
 if(!latest)return null;
 const {a,id}=latest,hidden=cipherHidden(s,id,a),winner=s.status==='FINISHED'?s.winnerId:null;
 const rows=players.map(p=>highlight(p.id,p.name,p.id===id?1:0,array(s.attempts[p.id]).length,'次提交',p.id===winner));
 let reason=hidden?`${name(players,id)}第 ${a.round} 轮提交完成：[信号受扰]，黑／白钉反馈暂封，下一次提交后恢复。`:`${name(players,id)}第 ${a.round} 轮反馈：${a.bulls} 黑钉（位置与符号全对）／${a.cows} 白钉（仅符号对）${a.bulls===4?'，四位全部破译。':'。'}`;
 if(winner){const solved=players.filter(p=>array(s.attempts[p.id]).some(g=>g.bulls===4));
  if(solved.length===1)reason+=`${name(players,winner)}四位全对，同轮追平核对后胜出。`;
  else {const scores=players.map(p=>cipherEvidence(array(s.attempts[p.id])));reason+=`${solved.length===2?'双方同轮破译':'八轮未分胜负'}，有效线索 ${scores.join(' 比 ')}${scores[0]===scores[1]?` 相同，公开抽牌由${name(players,winner)}胜出。`:`，${name(players,winner)}领先。`}`;}}
 if(s.status==='TIEBREAK')reason+='双方尚未分出胜负，待按累计有效线索终裁；相同则公开抽牌。';
 return result(runtime,a.round,`第 ${a.round} 轮推演回执`,winner?plainWinner(players,winner):`${name(players,id)}${hidden?'提交已封存':'推演已记录'}`,reason,rows,viewer,'banner',JSON.stringify([a.round,id,a.guess,hidden,...(hidden?[]:[a.bulls,a.cows]),s.status==='FINISHED'?['FINISHED',winner]:s.status==='TIEBREAK'?'TIEBREAK':null]),['黑钉与白钉不是积分；双方提交次数单独计数，尚未揭示的密码不在回执中。']);
}
function material(p:ShogiPosition,side:0|1){return array(p.board).filter(piece=>piece?.owner===side).length+(['ROOK','BISHOP','PAWN'] as const).reduce((n,kind)=>n+number(p.hands[side]?.[kind]),0);}
function shogi(runtime:PluginRuntimeSnapshot,s:TwelveShogiState,players:readonly Player[],viewer:string):RoundRecap|null {
 const h=array(s.history).at(-1);if(!h)return null;
 const rows=players.map((p,i)=>{const seat=i as 0|1,total=material(s,seat);return highlight(p.id,p.name,total-material(h.before,seat),total,'子',s.status==='FINISHED'&&p.id===s.winnerId);});
 const moved=h.action.kind==='MOVE'?`${name(players,h.actorId)}将${shogiNames[h.before.board[h.action.from]!.kind]}从 ${h.action.from+1} 移至 ${h.action.to+1}`:`${name(players,h.actorId)}在 ${h.action.to+1} 格打入${shogiNames[h.action.piece]}`;
 const reason=`${moved}${h.captured?`，吃掉${shogiNames[h.captured]}`:''}${h.promoted?'，兵升侯':''}${s.status==='FINISHED'?`；${s.reason==='TRY'?'安全突入成立':s.reason==='CAPTURE'?'敌将被吃':s.reason==='IMMOBILE'?'对手无合法落点':s.reason==='REPETITION'?'重复局面按公开物力裁决':'达到手数上限，按公开物力裁决'}`:''}。`;
 return result(runtime,h.round,`第 ${h.round} 步战报`,s.status==='FINISHED'?plainWinner(players,s.winnerId):`${name(players,h.actorId)}落子完成`,reason,rows,viewer,'banner',JSON.stringify([h.round,h.actorId,h.action,h.captured,h.promoted,array(s.undoUsedIds).length]),['子数包含棋盘与俘虏；打入只是从俘虏区移入棋盘，不重复增加子数。']);
}
function flip(runtime:PluginRuntimeSnapshot,s:NineGridFlipState,players:readonly Player[],viewer:string):RoundRecap|null {
 const h=array(s.history).at(-1);if(!h)return null;
 const rows=players.map(p=>highlight(p.id,p.name,p.id===h.actorId?1+h.flippedCells.length:-h.flippedCells.length,array(s.board).filter(cell=>cell?.ownerId===p.id).length,'格',s.status==='FINISHED'&&p.id===s.winnerId));
 const reason=`${name(players,h.actorId)}在 ${h.cell+1} 格落牌，接边严格大于对方，翻转 ${h.flippedCells.length} 个敌格，归属净增 ${1+h.flippedCells.length} 格${s.status==='FINISHED'?'；九格填满，按归属格数终裁':''}。`;
 return result(runtime,h.round,`第 ${h.round} 步战报`,s.status==='FINISHED'?plainWinner(players,s.winnerId):`${name(players,h.actorId)}落牌完成`,reason,rows,viewer,'banner',JSON.stringify([h.round,h.actorId,h.cell,h.card.id,h.flippedCells]));
}
/** A blast changes only the already visible graph. Keep this tiny projection engine-independent. */
function siegePublicTerritory(board:readonly (0|1|null)[],walls:readonly string[]):[number,number]{
 const blocked=new Set(walls),seen=new Set<number>(),scores:[number,number]=[0,0];
 for(let cell=0;cell<49;cell++){
  if(seen.has(cell))continue;const component=[cell],owners=new Set<0|1>();seen.add(cell);
  for(const current of component){const owner=board[current];if(owner===0||owner===1)owners.add(owner);
   const x=current%7,y=Math.floor(current/7),neighbors=[...(x>0?[current-1]:[]),...(x<6?[current+1]:[]),...(y>0?[current-7]:[]),...(y<6?[current+7]:[])];
   for(const next of neighbors)if(!seen.has(next)&&!blocked.has(`${Math.min(current,next)}:${Math.max(current,next)}`)){seen.add(next);component.push(next);}
  }
  if(owners.size===1)scores[[...owners][0]!] += component.length;
 }
 return scores;
}
function siege(runtime:PluginRuntimeSnapshot,s:SiegeState,players:readonly Player[],viewer:string):RoundRecap|null {
 const h=array(s.history).at(-1),blast=array(s.blasts).at(-1);
 if(blast&&blast.round>(h?.round??0)){
  const after=siegePublicTerritory(s.board,s.walls),before=siegePublicTerritory(s.board,[...s.walls,blast.wall]);
  const rows=players.map((p,i)=>highlight(p.id,p.name,after[i]!-before[i]!,after[i]!,'独占格'));
  const ends=blast.wall.split(':').map(n=>Number(n)+1);
  return result(runtime,blast.round,`第 ${blast.round} 步爆破回执`,`${name(players,blast.actorId)}爆破完成`,`${name(players,blast.actorId)}拆除 ${ends[0]} 与 ${ends[1]} 格之间的内墙；独占领地 ${players.map((p,i)=>`${p.name} ${after[i]} 格`).join('／')}，本步仍须移动或原地筑墙。`,rows,viewer,'banner',JSON.stringify(['BLAST',blast,array(s.blasts).length,after]),['拆墙只改变公开连通区域，尚未形成下一手筑墙结算。']);
 }
 if(!h)return null;
 const rows=players.map((p,i)=>highlight(p.id,p.name,number(h.territoryAfter[i])-number(h.territoryBefore[i]),number(h.territoryAfter[i]),'独占格',s.status==='FINISHED'&&p.id===s.winnerId));
 const reason=`${name(players,h.actorId)}${h.zeroMove?'原地封墙':`从 ${h.from+1} 移至 ${h.to+1} 格后筑墙`}；独占领地 ${players.map((p,i)=>`${p.name} ${h.territoryAfter[i]} 格`).join('／')}${s.status==='FINISHED'?`；${s.reason==='SEPARATED'?'各阵营已隔开':s.reason==='IMMOBILE'?'一方无合法筑墙步':'到达手数上限'}，总格相同比最大块，再同后手胜`:''}。`;
 return result(runtime,h.round,`第 ${h.round} 步战报`,s.status==='FINISHED'?plainWinner(players,s.winnerId):`${name(players,h.actorId)}筑墙完成`,reason,rows,viewer,'banner',JSON.stringify([h.round,h.actorId,h.from,h.to,h.wall,h.territoryAfter]));
}
function unknown(runtime:PluginRuntimeSnapshot,s:UnknownState,players:readonly Player[],viewer:string):RoundRecap|null {
 const h=array(s.history).at(-1);if(!h)return null;
 const events=array(s.triggers).filter(t=>t.action<=h.round),rows=players.map(p=>highlight(p.id,p.name,events.filter(t=>t.action===h.round&&t.actorId===p.id).length,events.filter(t=>t.actorId===p.id).length,'次法则触发',s.status==='FINISHED'&&p.id===s.winnerId));
 const labels=h.triggerSlots.map(slot=>`#${slot+1}`).join('、'),push=h.pushedIds.length?`；推移 ${h.pushedIds.map(id=>name(players,id)).join('、')}`:'',exile=h.exiledIds.length?`；${h.exiledIds.map(id=>name(players,id)).join('、')}被放逐，退回外圈起点`:'';
 const reason=`${name(players,h.actorId)}从 ${h.from+1} 至 ${h.to+1} 格，${labels?`触发未知法则 ${labels}`:'本步未触发法则'}${push}${exile}${s.status==='FINISHED'?`；${players.find(p=>p.id===s.winnerId)&&s.positions[s.winnerId!]===24?'法则结算后抵达中心':'按中心距离、触发次数与开局优先编号终裁'}`:''}。`;
 const details=players.map(p=>{const cell=number(s.positions[p.id]),distance=Math.abs(Math.floor(cell/7)-3)+Math.abs(cell%7-3);return `${p.name}当前第 ${cell+1} 格，距中心 ${distance} 格。`;});
 const recap=result(runtime,h.round,`第 ${h.round} 步战报`,s.status==='FINISHED'?plainWinner(players,s.winnerId):`${name(players,h.actorId)}翻滚完成`,reason,rows,viewer,'banner',JSON.stringify([h.round,h.actorId,h.from,h.to,h.direction,h.distance,h.triggerSlots,h.pushedIds,h.exiledIds]),details);
 recap.playerDelta+=`；${details[players.findIndex(p=>p.id===viewer)]??'当前位置已记录'}`;
 return recap;
}

/** Public history adapters deliberately never enumerate a raw state or concealed pools. */
export function buildBoardRecap(runtime:PluginRuntimeSnapshot,players:readonly Player[],viewerId='human'):RoundRecap|null {
 try{
  if(!runtime.state||typeof runtime.state!=='object')return null;
  const own=(runtime.state as {players?:Player[]}).players,roster=Array.isArray(own)?own:players;
  if(roster.length!==2)return null;
  switch(runtime.pluginId){
   case 'limitedRps':return limited(runtime,runtime.state as LimitedRpsState,roster,viewerId);
   case 'liarsDice':return dice(runtime,runtime.state as LiarsDiceState,roster,viewerId);
   case 'dualCipher':return cipher(runtime,runtime.state as DualCipherState,roster,viewerId);
   case 'twelveShogi':return shogi(runtime,runtime.state as TwelveShogiState,roster,viewerId);
   case 'nineGridFlip':return flip(runtime,runtime.state as NineGridFlipState,roster,viewerId);
   case 'siegeBlockade':return siege(runtime,runtime.state as SiegeState,roster,viewerId);
   case 'unknownLaw':return unknown(runtime,runtime.state as UnknownState,roster,viewerId);
   default:return null;
  }
 }catch{return null;}
}
