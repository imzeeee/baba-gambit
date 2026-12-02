import type {Player} from '../types/game';
import type {PluginRuntimeSnapshot} from '../v2/pluginTypes';
import type {UniqueState} from '../minigames/uniqueMinimum/engine';
import type {LifetimeState} from '../minigames/lifetimeAuction/engine';
import type {AuditState} from '../minigames/auditLedger/engine';
import type {SmugglingState,SmugglingHistory} from '../minigames/smuggling/engine';
import type {SniperState,SniperBest} from '../minigames/sniperPoker/engine';
import type {IndianPokerState,PokerRound} from '../minigames/indianPoker/engine';
import {highlight,deltaText,signedNumber,recapId,prioritizeHighlights,type RoundRecap} from './recapTypes';

const finite=(v:unknown)=>typeof v==='number'&&Number.isFinite(v)?v:0;
const label=(players:readonly Player[],id:string|null|undefined)=>players.find(p=>p.id===id)?.name??'在席编号';
const sum=<T,>(rows:readonly T[],value:(row:T)=>number)=>rows.reduce((n,row)=>n+value(row),0);
const shell=(runtime:PluginRuntimeSnapshot,round:number,hand=false)=>({id:recapId(runtime,round),gameId:runtime.pluginId,round,roundLabel:`第 ${round} ${hand?'手牌':'轮'}结算`,mode:'popup' as const});

function uniqueRecap(runtime:PluginRuntimeSnapshot,s:UniqueState,players:readonly Player[],viewerId:string):RoundRecap|null {
 const h=s.history?.at(-1);if(!h)return null;const rows=s.history.filter(r=>r.round<=h.round);
 const entries=players.map(p=>highlight(p.id,p.name,finite(h.gains[p.id]),sum(rows,r=>finite(r.gains[p.id])),'分',p.id===h.winnerId));
 const own=entries.find(p=>p.actorId===viewerId);if(!own)return null;
 return {...shell(runtime,h.round),winnerTitle:h.winnerId?`${label(players,h.winnerId)} 胜`:'本轮流局',
  reasonSummary:h.winnerId?`唯一最小数 [${h.choices[h.winnerId]}] 独吞 ${signedNumber(h.gains[h.winnerId]!)} 分`:'所有打出数字均撞号，本轮无人得分',
  playerDelta:own.text,highlights:prioritizeHighlights(entries,viewerId),
  details:[`撞号作废：${h.collided.length?h.collided.join('、'):'无'}`,`公开出牌：${players.map(p=>`${p.name} [${h.choices[p.id]}]`).join('；')}`,...(h.resetAfter?['第5轮已结束，全员1—8号牌库恢复。']:[])]};
}

function lifetimeRecap(runtime:PluginRuntimeSnapshot,s:LifetimeState,players:readonly Player[],viewerId:string):RoundRecap|null {
 const h=s.history?.at(-1);if(!h)return null;const rows=s.history.filter(r=>r.round<=h.round);
 // Only index the authorized owner's receipt. Do not enumerate a bid/balance map.
 const receipts=(s.privateRounds??[]).filter(r=>r.round<=h.round),paid=receipts.find(r=>r.round===h.round)?.bids[viewerId]??0;
 const remaining=600-sum(receipts,r=>finite(r.bids[viewerId])),ownPoints=h.winnerId===viewerId?h.points:0,totalPoints=sum(rows,r=>r.winnerId===viewerId?r.points:0);
 const own=highlight(viewerId,label(players,viewerId),-paid,remaining,'秒',h.winnerId===viewerId);
 own.text=`${signedNumber(-paid)} 秒 → 剩余 ${remaining} 秒；${deltaText(ownPoints,totalPoints,'胜点')}`;
 const winner=h.winnerId&&h.winnerId!==viewerId?highlight(h.winnerId,label(players,h.winnerId),h.points,sum(rows,r=>r.winnerId===h.winnerId?r.points:0),'胜点',true):null;
 return {...shell(runtime,h.round),winnerTitle:h.winnerId?`${label(players,h.winnerId)} 获得 ${h.points} 胜点`:'本轮流局',
  reasonSummary:h.winnerId?'最高唯一暗标夺得本轮胜点':'未产生唯一胜者，本轮不发胜点',playerDelta:own.text,
  highlights:prioritizeHighlights(winner?[winner,own]:[own],viewerId),details:['仅公开胜者。未获授权的其他人出价、参与情况与余时继续封存。']};
}

function auditRecap(runtime:PluginRuntimeSnapshot,s:AuditState,players:readonly Player[],viewerId:string):RoundRecap|null {
 const h=s.history?.at(-1);if(!h)return null;const rows=s.history.filter(r=>r.round<=h.round),ownGain=finite(h.gains[viewerId]);
 // The just-settled dossier is authorized by the reveal. Never read current/future briefs.
 const fakerIds=s.briefs?.[h.round-1]?.fakerIds??h.exposedFakerIds,success=h.checkerWrong>h.checkerCount/2,standoff=h.checkerWrong===h.checkerCount/2;
 const entries=players.map(p=>highlight(p.id,p.name,finite(h.gains[p.id]),sum(rows,r=>finite(r.gains[p.id])),'分',h.winnerIds.includes(p.id))),own=entries.find(p=>p.actorId===viewerId);if(!own)return null;
 const multiplier=ownGain>=6||ownGain===-2?2:1,bonus=ownGain===4||ownGain===7;
 return {...shell(runtime,h.round),winnerTitle:h.winnerIds.length?`${h.winnerIds.map(id=>label(players,id)).join('、')} 本轮领先`:'本轮流局',
  reasonSummary:`简报为${h.truth?'真账':'假账'} · ${standoff?'核查票数持平':success?'内鬼诱导成功':'内鬼诱导失败'}`,
  playerDelta:`${own.text}（你的信心 ×${multiplier}${bonus?'，含核查奖励':''}）`,highlights:prioritizeHighlights(entries,viewerId),
  details:[`本轮做账内鬼：${fakerIds.map(id=>label(players,id)).join('、')||'未留存身份记录'}`,`内鬼分红：${fakerIds.map(id=>`${label(players,id)} ${signedNumber(h.gains[id]??0)} 分`).join('；')}`,`核查押对 ${h.checkerCount-h.checkerWrong}/${h.checkerCount} 人；你${ownGain>0?'押对':'押错'}，按 ×${multiplier} 结算。`]};
}

function publicContribution(h:SmugglingHistory,id:string):number {
 if(id===h.smugglerId)return h.outcome==='SEIZED'?-h.amount:h.amount+h.compensation;
 if(id===h.inspectorId)return h.outcome==='SEIZED'?h.amount:-h.compensation;
 return 0;
}
function smugglingRecap(runtime:PluginRuntimeSnapshot,s:SmugglingState,players:readonly Player[],viewerId:string):RoundRecap|null {
 const h=s.history?.at(-1);if(!h)return null;const rows=s.history.filter(r=>r.round<=h.round),prior=rows.at(-2);
 const ownRebate=(round:number)=>sum((s.tips??[]).filter(t=>t.round===round&&(t.sellerId===viewerId||t.inspectorId===viewerId)),t=>t.accepted&&t.kind==='REBATE'?(t.sellerId===viewerId?10:-10):0);
 const ownDelta=publicContribution(h,viewerId)+ownRebate(h.round),ownTotal=sum(rows,r=>publicContribution(r,viewerId)+ownRebate(r.round));
 const own=highlight(viewerId,label(players,viewerId),ownDelta,ownTotal,'万净贡献',h.smugglerId===viewerId&&h.outcome!=='SEIZED'||h.inspectorId===viewerId&&h.outcome==='SEIZED');own.text=`净贡献 ${deltaText(ownDelta,ownTotal,'万')}`;
 const winningTeam=h.outcome==='SEIZED'?(h.attackTeam==='A'?'B':'A'):h.attackTeam;
 const teams=(['A','B'] as const).map(team=>{const before=prior?.safeTotals[team]??players.filter(p=>s.teamById[p.id]===team).length*100;return highlight(`team:${team}`,`${team==='A'?'甲':'乙'}组安全金库`,h.safeTotals[team]-before,h.safeTotals[team],'万',winningTeam===team);});
 const winnerId=h.outcome==='SEIZED'?h.inspectorId:h.smugglerId,smug=label(players,h.smugglerId),guard=label(players,h.inspectorId);
 const duties=[h.smugglerId,h.inspectorId].filter(id=>id!==viewerId).map(id=>{const row=highlight(id,label(players,id),publicContribution(h,id),sum(rows,r=>publicContribution(r,id)),'万货运贡献',id===winnerId);row.text=`公开货运贡献 ${deltaText(row.delta,row.total,'万')}`;return row;});
 const reason=h.decision==='PASS'?`${smug}装箱 ${h.amount} 万，${guard}放行`:
  h.outcome==='SEIZED'?`查扣成功：怀疑额 ${h.suspicion} ≥ 箱额 ${h.amount} 万，全额没收入稽查方`:
  `${h.amount===0?'空箱钓鱼':'怀疑额不足'}：稽查方反赔 ${h.compensation} 万（0.5 × ${h.suspicion}）`;
 return {...shell(runtime,h.round),winnerTitle:`${winningTeam==='A'?'甲':'乙'}组 · ${label(players,winnerId)} ${h.outcome==='SEIZED'?'查扣得手':'安全过关'}`,reasonSummary:reason,
  playerDelta:own.text,highlights:prioritizeHighlights([...duties,...teams,own],viewerId),details:[`走私者：${smug}；稽查官：${guard}`,`开箱 ${h.amount} 万；${h.decision==='PASS'?'Pass 放行':`Doubt 怀疑 ${h.suspicion} 万`}`,h.outcome==='SEIZED'?`${h.amount} 万从走私待运账户划入稽查方安全账户。`:`${h.amount} 万运入走私者安全账户；稽查阵营赔付 ${h.compensation} 万。`,...(h.round===8?['本单记录当轮净贡献；终局另按阵营胜负和未运余额分摊排名。']:[])]};
}

const kindNames:Record<SniperBest['kind'],string>={HIGH:'高牌',PAIR:'一对',TWO_PAIR:'两对',TRIPS:'三条',STRAIGHT:'顺子',FULL_HOUSE:'葫芦',QUADS:'四条'};
function handName(b:SniperBest){return `${kindNames[b.kind]}·${b.kind==='FULL_HOUSE'?'三条':b.kind==='STRAIGHT'?'最高':b.kind==='TWO_PAIR'?'大对':''}${b.main}`;}
function sniperRecap(runtime:PluginRuntimeSnapshot,s:SniperState,players:readonly Player[],viewerId:string):RoundRecap|null {
 const h=s.history?.at(-1);if(!h)return null;const rows=s.history.filter(r=>r.round<=h.round);
 const change=(r:typeof h,id:string)=>-finite(r.contributions[id])+(r.winnerId===id?r.pot:r.winnerId===null?r.pot/2:0);
 const entries=players.map(p=>highlight(p.id,p.name,change(h,p.id),20+sum(rows,r=>change(r,p.id)),'筹码',p.id===h.winnerId)),own=entries.find(p=>p.actorId===viewerId);if(!own)return null;
 // A fold must short-circuit before touching hands, best combinations or targets.
 const details=h.foldedId?[`${label(players,h.foldedId)}弃牌；未摊开的暗牌和准星继续封存。`]:players.map(p=>`${p.name}：${h.best?.[p.id]?handName(h.best[p.id]!):'已公开成牌'}${h.hitIds.includes(p.id)?' · 被狙击作废':' · 未被狙击'}`);
 const reason=h.foldedId?`${label(players,h.foldedId)}弃牌，${label(players,h.winnerId)}收走 ${h.pot} 筹码底池`:
  h.hitIds.length===2?`双方最佳牌型均被狙中，${h.pot} 筹码底池平分`:
  h.winnerId?`${h.best?.[h.winnerId]?handName(h.best[h.winnerId]!):'未作废成牌'}赢池${h.hitIds.length?'，对手最佳牌型被狙击作废':'（未被狙击）'}`:'未作废成牌完全同分，双方平分底池';
 return {...shell(runtime,h.round,true),winnerTitle:h.winnerId?`${label(players,h.winnerId)} 赢得底池`:'双方平分底池',reasonSummary:reason,playerDelta:own.text,highlights:prioritizeHighlights(entries,viewerId),details:[...details,`本手底池 ${h.pot} 筹码；净变动已扣除本手全部底注及跟加注。`]};
}

function pokerContribution(h:PokerRound,id:string){return 1+sum(h.actions,a=>a.actorId===id?a.amount:0);}
function indianRecap(runtime:PluginRuntimeSnapshot,s:IndianPokerState,players:readonly Player[],viewerId:string):RoundRecap|null {
 const h=s.history?.at(-1);if(!h)return null;const rows=s.history.filter(r=>r.round<=h.round);
 const change=(r:PokerRound,id:string)=>r.winnerId===null?0:-pokerContribution(r,id)+(r.winnerId===id?r.pot+r.penalty:0)-(r.foldedId===id?r.penalty:0);
 const initial=Math.max(2,Math.min(100,Math.floor(20*(s.modifier?.resourceMultiplier??1)))),entries=players.map(p=>highlight(p.id,p.name,change(h,p.id),initial+sum(rows,r=>change(r,p.id)),'筹码',p.id===h.winnerId)),own=entries.find(p=>p.actorId===viewerId);if(!own)return null;
 if(s.status==='FINISHED'&&s.tiebreakDraws&&s.winnerId){return {...shell(runtime,h.round,true),id:recapId(runtime,h.round,'tiebreak'),roundLabel:'公开抽牌加赛结算',winnerTitle:`${label(players,s.winnerId)} 加赛获胜`,reasonSummary:`公开加赛：${players.map(p=>`${p.name} [${s.tiebreakDraws![p.id]}]`).join(' 对 ')}，大数获胜`,playerDelta:deltaText(0,own.total,'筹码'),highlights:entries.map(p=>({...p,delta:0,text:deltaText(0,p.total,'筹码'),tone:'neutral' as const,winner:p.actorId===s.winnerId})),details:['八手同筹后的公开抽牌只决定胜负，不再转移局内筹码。']};}
 const folded=!!h.foldedId;
 const reason=folded?`${label(players,h.foldedId)}弃牌，底池 ${h.pot} 筹码归${label(players,h.winnerId)}${h.penalty?`；额外赔付 ${h.penalty} 筹码`:''}`:
  h.winnerId?`${players.map(p=>`${p.name} [${h.cards[p.id]}]`).join(' 对 ')}，大点数获胜`:`双方 [${h.cards[viewerId]}] 同点，退还各自下注`;
 return {...shell(runtime,h.round,true),winnerTitle:h.winnerId?`${label(players,h.winnerId)} 赢得底池`:'本轮平局 · 各自退注',reasonSummary:reason,playerDelta:own.text,highlights:prioritizeHighlights(entries,viewerId),details:folded?['本手未摊牌；不公开任何未摊开的暗牌。',`净变动含底注、跟加注${h.penalty?'及弃牌额外赔付':''}。`]:players.map(p=>`${p.name} 摊牌 [${h.cards[p.id]}]`)};
}

/** An explicit public whitelist per game: no raw snapshot spreads, private maps or future plans. */
export function buildSealedRecap(runtime:PluginRuntimeSnapshot,players:readonly Player[],viewerId='human'):RoundRecap|null {
 try{if(!runtime.state||typeof runtime.state!=='object')return null;const value=runtime.state as {players?:Player[];history?:unknown};if(!Array.isArray(value.history)||!value.history.length)return null;const actors=Array.isArray(value.players)?value.players:players;
  if(runtime.pluginId==='uniqueMinimum')return uniqueRecap(runtime,runtime.state as UniqueState,actors,viewerId);
  if(runtime.pluginId==='lifetimeAuction')return lifetimeRecap(runtime,runtime.state as LifetimeState,actors,viewerId);
  if(runtime.pluginId==='auditLedger')return auditRecap(runtime,runtime.state as AuditState,actors,viewerId);
  if(runtime.pluginId==='smuggling')return smugglingRecap(runtime,runtime.state as SmugglingState,actors,viewerId);
  if(runtime.pluginId==='sniperPoker')return sniperRecap(runtime,runtime.state as SniperState,actors,viewerId);
  if(runtime.pluginId==='indianPoker')return indianRecap(runtime,runtime.state as IndianPokerState,actors,viewerId);
 }catch{/* Invalid optional legacy receipts never stop an otherwise valid match. */}return null;
}
