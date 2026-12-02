import type {Player} from '../types/game';
import type {PluginRuntimeSnapshot} from '../v2/pluginTypes';
import type {AuctionState} from '../minigames/blindAuction/engine';
import type {MinorityState} from '../minigames/minorityGame/engine';
import type {NewMainState} from '../m3/mainEngine';
import type {DarkHorseState,HorseRound} from '../minigames/darkHorseRace/engine';
import type {SilentContactState} from '../minigames/silentContact/engine';
import type {FormulaRushState} from '../minigames/formulaRush/engine';
import {highlight,deltaText,signedNumber,recapId,recapNumber,prioritizeHighlights,type RoundRecap,type RecapHighlight} from './recapTypes';

const supported=new Set(['blindAuction','minorityGame','commonsPlunder','goldenMean','darkHorseRace','silentContact','formulaRush']);
const n=(v:unknown)=>typeof v==='number'&&Number.isFinite(v)?v:0;
type Roster=readonly Pick<Player,'id'|'name'>[];
const name=(roster:Roster,id:string)=>roster.find(p=>p.id===id)?.name??id;
const names=(roster:Roster,ids:readonly string[])=>ids.map(id=>name(roster,id)).join('、');
const winners=(roster:Roster,gains:Record<string,number>)=>{const maximum=Math.max(0,...roster.map(p=>n(gains[p.id])));return maximum>0?roster.filter(p=>n(gains[p.id])===maximum).map(p=>p.id):[];};
const scoreRows=(roster:Roster,gains:Record<string,number>,totals:Record<string,number>,winnerIds:readonly string[],unit='分')=>roster.map(p=>highlight(p.id,p.name,n(gains[p.id]),n(totals[p.id]),unit,winnerIds.includes(p.id)));
function receipt(r:PluginRuntimeSnapshot,round:number,winnerTitle:string,reasonSummary:string,playerDelta:string,highlights:RecapHighlight[],viewerId:string,details?:string[]):RoundRecap {
 return {id:recapId(r,round),gameId:r.pluginId,round,roundLabel:`第 ${round} 轮结算`,winnerTitle,reasonSummary,playerDelta,highlights:prioritizeHighlights(highlights,viewerId,highlights.length),mode:'popup',...(details?.length?{details}: {})};
}
const scoreTotal=(history:readonly {gains:Record<string,number>}[],roster:Roster)=>Object.fromEntries(roster.map(p=>[p.id,history.reduce((sum,h)=>sum+n(h.gains[p.id]),0)]));

/** The recap boundary reads completed public records, never current sealed inputs or future schedules. */
export function buildMainRecap(runtime:PluginRuntimeSnapshot,players:readonly Player[],viewerId='human'):RoundRecap|null {
 if(!supported.has(runtime.pluginId)||!runtime.state||typeof runtime.state!=='object')return null;
 try{
  const state=runtime.state as {players?:Player[];history?:{round:number}[]};
  const roster:Roster=Array.isArray(state.players)?state.players:players,last=Array.isArray(state.history)?state.history.at(-1):undefined;
  if(!last||!Number.isInteger(last.round)||last.round<1||!roster.some(p=>p.id===viewerId))return null;
  switch(runtime.pluginId){
   case 'blindAuction':return auction(runtime,runtime.state as AuctionState,roster,viewerId);
   case 'minorityGame':return minority(runtime,runtime.state as MinorityState,roster,viewerId);
   case 'commonsPlunder':case 'goldenMean':return choiceMain(runtime,runtime.state as NewMainState,roster,viewerId);
   case 'darkHorseRace':return horse(runtime,runtime.state as DarkHorseState,roster,viewerId);
   case 'silentContact':return contact(runtime,runtime.state as SilentContactState,roster,viewerId);
   case 'formulaRush':return formula(runtime,runtime.state as FormulaRushState,roster,viewerId);
  }
 }catch{/* A partial optional legacy history is unavailable rather than reconstructed from private inputs. */}
 return null;
}

function auction(r:PluginRuntimeSnapshot,s:AuctionState,roster:Roster,viewer:string){
 const h=s.history.at(-1)!,value=n(h.trueValue??h.gem),winner=h.winnerId,winnerIds=winner?[winner]:[];
 const gains=Object.fromEntries(roster.map(p=>[p.id,p.id===winner?value:0]));
 const totals=Object.fromEntries(roster.map(p=>[p.id,s.history.reduce((sum,h)=>sum+(h.winnerId===p.id?n(h.trueValue??h.gem):0),0)]));
 const chips=(id:string)=>n(s.players.find(p=>p.id===id)?.tempChips),bid=(id:string)=>n(h.bids[id]);
 const rows=roster.map(p=>({...highlight(p.id,p.name,-bid(p.id),chips(p.id),'筹码',winnerIds.includes(p.id)),text:`${deltaText(-bid(p.id),chips(p.id),'筹码')}；${deltaText(gains[p.id]!,totals[p.id]!,'分')}`}));
 const margin=winner?value-bid(winner):0;
 const why=winner?`真值 ${value}，${name(roster,winner)}以 ${bid(winner)} 筹码中标；${margin>=0?'估值盈利':'溢价亏损'} ${Math.abs(margin)}。`:`无唯一正数报价，本件真值 ${value} 流拍；所有已报筹码照付。`;
 return receipt(r,h.round,winner?`${name(roster,winner)} 中标`:'本轮流拍',why,`${deltaText(gains[viewer]!,totals[viewer]!,'分')}；${deltaText(-bid(viewer),chips(viewer),'筹码')}`,rows,viewer,[
  ...(winner?[`中标价 ${bid(winner)} · 拍品真值 ${value} · 价差 ${signedNumber(margin)}`]:[]),
  '真值计入比赛积分；筹码实际变动为本轮全支付出价，价差不额外铸造筹码。',
  ...roster.map(p=>`${p.name}：出价 ${bid(p.id)}，${deltaText(-bid(p.id),chips(p.id),'筹码')}；${deltaText(gains[p.id]!,totals[p.id]!,'分')}`),
 ]);
}

function minority(r:PluginRuntimeSnapshot,s:MinorityState,roster:Roster,viewer:string){
 const h=s.history.at(-1)!,hasChanges=!!h.scoreChanges,gains=Object.fromEntries(roster.map(p=>[p.id,n(h.scoreChanges?.[p.id])])),totals=Object.fromEntries(roster.map(p=>[p.id,n(s.scores[p.id])]));
 const side=h.minoritySide??(h.outcome==='MINORITY'?(h.counts.A<h.counts.B?'A':'B'):null),winnerIds=roster.filter(p=>gains[p.id]!>0).map(p=>p.id),odd=side?n(h.odds?.[side]):0;
 const ownMultiplier=gains[viewer]!>0&&odd>0?gains[viewer]!/odd:Math.abs(gains[viewer]!);
 const ownText=hasChanges?deltaText(gains[viewer]!,totals[viewer]!,'分'):`旧轮次未留精确差额 → 当前 ${totals[viewer]} 分`;
 const rows=scoreRows(roster,gains,totals,winnerIds).map(row=>hasChanges?row:{...row,text:`旧轮次未留差额 → 当前 ${row.total} 分`});
 const why=side?`A ${n(h.counts.A)} / B ${n(h.counts.B)}，少数方 ${side} 按 ${odd||'本轮赔率'} × 信心计分${ownMultiplier===1||ownMultiplier===2?`；你以 ×${ownMultiplier} 结算`:''}。`:`A ${n(h.counts.A)} / B ${n(h.counts.B)}，平票或空边流局，按信心倍率扣分。`;
 return receipt(r,h.round,side?`少数方 ${side} 胜出${winnerIds.length?` · ${names(roster,winnerIds)}`:''}`:'本轮流局',why,ownText,rows,viewer,['只展示公开人数、积分差额与自己的回执；他人的匿名投向和信心选择仍不列出。']);
}

function choiceMain(r:PluginRuntimeSnapshot,s:NewMainState,roster:Roster,viewer:string){
 const h=s.history.at(-1)!,fog=Boolean(s.modifier?.hideMidStats&&s.status!=='FINISHED'),choices=h.choices;
 if(fog){const why=s.gameId==='commonsPlunder'?`公开选择：${Object.values(choices).filter(v=>v==='BUILD').length} 人共筑、${Object.values(choices).filter(v=>v==='RAID').length} 人掠夺；收益按迷雾条款封存。`:`公开目标 ${recapNumber(n(h.target))}；${h.invalidIds.length} 人撞数失效，精确收益按迷雾条款封存。`;return receipt(r,h.round,'本轮已记账 · 比分暂封',why,'本轮积分暂封 → 终场公开',[],viewer);}
 const gains=h.gains,totals=scoreTotal(s.history,roster),winnerIds=winners(roster,gains),rows=scoreRows(roster,gains,totals,winnerIds);
 let why:string;
 if(s.gameId==='commonsPlunder'){
  const raids=roster.filter(p=>choices[p.id]==='RAID'),builds=roster.filter(p=>choices[p.id]==='BUILD');
  why=raids.length>=2?`${raids.length} 人掠夺冲突归零；${builds.length} 人共筑按公共池分配，独耕保底 2 分。`:raids.length===1?`${raids[0]!.name}单人掠夺收割 ${n(gains[raids[0]!.id])} 分；受保护的共筑收益保留。`:`${builds.length} 人共筑分池；${roster.length-builds.length} 人独耕各得 2 分。`;
 }else{
  const target=n(h.target),boundary=h.round>=4&&roster.length===2&&Object.values(choices).includes(0)&&Object.values(choices).includes(100);
  why=boundary?'两人残局 0 对 100，按边界条款由 100 胜出。':winnerIds.length?`均值 ×0.8 为 ${recapNumber(target)}；${winnerIds.map(id=>`${name(roster,id)}报 ${choices[id]}${Math.abs(n(choices[id])-target)<1e-8?'精准命中':`，差 ${recapNumber(Math.abs(n(choices[id])-target))} 最近`}`).join('；')}。`:`目标 ${recapNumber(target)}；撞数作废后无有效得分者。`;
  if(h.invalidIds.length)why+=` ${h.invalidIds.length} 人撞数失效。`;
 }
 return receipt(r,h.round,winnerIds.length?`${names(roster,winnerIds)} 本轮收益最高`:'本轮无人得分',why,deltaText(n(gains[viewer]),n(totals[viewer]),'分'),rows,viewer,roster.map(p=>`${p.name}：${typeof choices[p.id]==='number'?`报 ${choices[p.id]}`:({FARM:'独耕',BUILD:'共筑',RAID:'掠夺'} as const)[choices[p.id] as 'FARM'|'BUILD'|'RAID']}，${deltaText(n(gains[p.id]),n(totals[p.id]),'分')}`));
}

const horseFlow=(h:HorseRound,id:string)=>{const o=h.orders[id];return o?-n(o.push)-(o.trade==='HOLD'?0:1)+(o.trade==='SELL'?1:o.trade==='BUY'?-1:0)*n(h.prices[o.trackIndex])*n(o.quantity):0;};
const horseValues=(h:HorseRound)=>{if(h.round!==5)return h.prices;const rank=[0,1,2,3].sort((a,b)=>n(h.positions[b])-n(h.positions[a])||a-b);return [0,1,2,3].map(t=>[14,9,5,2][rank.indexOf(t)]!);};
function horse(r:PluginRuntimeSnapshot,s:DarkHorseState,roster:Roster,viewer:string){
 const h=s.history.at(-1)!,gains:Record<string,number>={},totals:Record<string,number>={},cashAfter:Record<string,number>={},holdingAfter:Record<string,number>={};
 for(const p of roster){let cash=n(s.cash[p.id])-s.history.reduce((sum,row)=>sum+horseFlow(row,p.id),0),prior=cash;const shares=[0,0,0,0];
  for(const row of s.history){prior=cash+shares.reduce((sum,q,t)=>sum+q*n(row===s.history[0]?5:horseValues(s.history[s.history.indexOf(row)-1]!)[t]),0);cash+=horseFlow(row,p.id);const o=row.orders[p.id];if(o&&o.trade!=='HOLD')shares[o.trackIndex]!+=(o.trade==='BUY'?1:-1)*o.quantity;}
  const stock=shares.reduce((sum,q,t)=>sum+q*n(horseValues(h)[t]),0);gains[p.id]=cash+stock-prior;totals[p.id]=cash+stock;cashAfter[p.id]=cash;holdingAfter[p.id]=stock;
 }
 const highest=Math.max(...roster.map(p=>gains[p.id]!)),winnerIds=roster.filter(p=>gains[p.id]===highest).map(p=>p.id),rank=[0,1,2,3].sort((a,b)=>n(h.positions[b])-n(h.positions[a])||a-b),lead=rank[0]!+1;
 const rows=scoreRows(roster,gains,totals,winnerIds,'净值').map(row=>({...row,text:`${row.text}；现金 ${cashAfter[row.actorId]}，持股估值 ${holdingAfter[row.actorId]}`}));
 return receipt(r,h.round,`${names(roster,winnerIds)} 本轮净值变动领先`,`${lead} 号赛道目前领先；${h.round===5?'按赛道终场名次兑付股份':'按已公开股价重估持仓'}，交易费与推马支出已计入净值。`,rows.find(row=>row.actorId===viewer)!.text,rows,viewer,[`你的现金 ${signedNumber(horseFlow(h,viewer))} → ${cashAfter[viewer]} 筹码；持股${h.round===5?'兑付':'估值'} ${holdingAfter[viewer]}。`,...h.prices.map((price,t)=>`${t+1} 号轨：股价 ${price}，推进至 ${h.positions[t]} 格${h.round===5?`，每股兑付 ${horseValues(h)[t]}`:''}。`)]);
}

function contact(r:PluginRuntimeSnapshot,s:SilentContactState,roster:Roster,viewer:string){
 const h=s.history.at(-1)!,gains=h.gains,totals=scoreTotal(s.history,roster),winnerIds=winners(roster,gains),rows=scoreRows(roster,gains,totals,winnerIds);
 const penalties=roster.filter(p=>n(gains[p.id])<0),why=`${h.pairs.length} 组达成接触各得 3 分；${h.byes.length} 人轮空、${h.aloneIds.length} 人独处${penalties.length?`，${names(roster,penalties.map(p=>p.id))}因连续独处或终场低接触被扣分`:''}。`;
 return receipt(r,h.round,winnerIds.length?`${names(roster,winnerIds)} 本轮收益最高`:'本轮无人取得接触分',why,deltaText(n(gains[viewer]),n(totals[viewer]),'分'),rows,viewer,[...h.pairs.map(([a,b])=>`${name(roster,a)} ↔ ${name(roster,b)}：公开接触成立，各基础 +3 分。`),'接触记录不能证明感染状态；新状态通知与合法检测仍按原窗口提供。']);
}

function formula(r:PluginRuntimeSnapshot,s:FormulaRushState,roster:Roster,viewer:string){
 const h=s.history.at(-1)!,gains=Object.fromEntries(roster.map(p=>[p.id,n(h.expressions[p.id]?.gain)])),totals=Object.fromEntries(roster.map(p=>[p.id,s.history.reduce((sum,row)=>sum+n(row.expressions[p.id]?.gain),0)])),winnerIds=winners(roster,gains),rows=scoreRows(roster,gains,totals,winnerIds);
 const closest=roster.slice().sort((a,b)=>n(h.expressions[a.id]?.distance)-n(h.expressions[b.id]?.distance))[0]!,e=h.expressions[closest.id]!;
 const why=`目标 ${h.target}；${closest.name}的 ${e.text} = ${recapNumber(e.value)}，${e.distance<1e-8?`精准命中，得 ${e.gain} 分`:`距离 ${recapNumber(e.distance)}，得 ${e.gain} 分`}。`;
 return receipt(r,h.round,winnerIds.length?`${names(roster,winnerIds)} 本轮得分最高`:'本轮无人得分',why,deltaText(gains[viewer]!,totals[viewer]!,'分'),rows,viewer,roster.map(p=>{const e=h.expressions[p.id]!;return `${p.name}：${e.text} = ${recapNumber(e.value)}，差 ${recapNumber(e.distance)}；${deltaText(gains[p.id]!,totals[p.id]!,'分')}`;}));
}
