import {chefResourceMap} from '../../season/chefModifiers';
import {selectLegacyUtility} from '../../ai/kernel/legacy';
import type {MainMatchInitContext,PluginRuntimeSnapshot} from '../../v2/pluginTypes';
import type {MainMatchResult} from '../../types/mainMatch';
import type {Player} from '../../types/game';
import type {RandomSource} from '../../utils/rng';
import {createSeededRng,shuffle} from '../../utils/rng';
import {record,validM3Players} from '../../m3/validation';
import {mentalPolicy} from '../../v3/psychology/decision';
import type {LedgerFrame} from '../../v3/ledger';
import type {WithLoopholes} from '../../v3/intrigue/loopholeTypes';
import {highlight,prioritizeHighlights,recapId,type RoundRecap} from '../../v341/recapTypes';

export const STOCK_CODES=['01','02','03','04','05','06','07'] as const;
export const FORMULAS=['HOLDINGS','MOMENTUM','QUIET','DUMP','NEIGHBOR','PARITY','REVERSION'] as const;
export type StockFormula=typeof FORMULAS[number];
export const FORMULA_TEXT:Record<StockFormula,string>={
 HOLDINGS:'Δ = 100 × (12 − 全场总持股)',MOMENTUM:'Δ = 限幅(净买入 × 300, −3000, +3000)',QUIET:'零交易时 Δ = +2000；否则 Δ = −min(1000, 交易量 × 100)',
 DUMP:'卖出≥5时 Δ = +1800；否则净买入为正 Δ = −600，其余 +300',NEIGHBOR:'Δ = floor((右邻旧价 − 本股旧价) / 4) + 奇轮100／偶轮−100',PARITY:'奇数轮 Δ = +1200；偶数轮 Δ = −900',REVERSION:'Δ = floor((10000 − 旧价) / 5) − 总持股 × 40',
};
const KEYWORDS:Record<StockFormula,readonly string[]>={HOLDINGS:['持股反向','阈值12，持股系数遮蔽','持股每增1，Δ少100；基准项遮蔽'],MOMENTUM:['净买入动量','买卖差驱动，幅度封顶','每份净量系数300；限幅值遮蔽'],QUIET:['零交易异动','零交易上涨，活跃时折价','无交易+2000；活跃折价系数遮蔽'],DUMP:['抛压反转','大额卖出触发上行','卖量阈值5；其余分支数值遮蔽'],NEIGHBOR:['邻股差值','读取右邻旧价差','价差取四分之一；轮次项遮蔽'],PARITY:['奇偶轮交替','奇轮涨，偶轮跌','奇轮+1200；偶轮幅度遮蔽'],REVERSION:['高位均值回归','围绕10000回归，受持仓抑制','价差取五分之一；持仓系数遮蔽']};
export interface StockFill {actorId:string;stock:number;quantity:number;price:number;cashDelta:number}
export interface StockRound {round:number;before:number[];after:number[];buys:number[];sells:number[];totals:number[];masked:boolean[];assets:Record<string,number>;ranks:string[];cash:Record<string,number>;fills:StockFill[]}
export type StockCommand={kind:'PLAN';actorId:string;stock:number;quantity:number}|{kind:'SECRET';actorId:string;stock:number}|{kind:'BURN';actorId:string;route:'FORMULA'|'CASH';stock:number}|{kind:'RESOLVE';npcPlans:Record<string,number[]>}|{kind:'ADVANCE'}|{kind:'TRAP';actorId:string};
export interface StockState extends WithLoopholes {
 gameId:'mysteryStock';rulesVersion:1;players:Player[];contracts:MainMatchInitContext['contracts'];relationships:MainMatchInitContext['relationships'];socialSignals:MainMatchInitContext['socialSignals'];day:number;matchId:string;rngSeed:number;difficulty:'rookie'|'pro'|'god';modifier?:MainMatchInitContext['modifier'];
 round:number;maxRounds:12;status:'TRADING'|'ROUND_RESULT'|'FINISHED';formulas:StockFormula[];prices:number[];knownPrices:number[];
 cash:Record<string,number>;holdings:Record<string,number[]>;plans:Record<string,number[]>;minimumAssets:Record<string,number>;secretUntil:number[];secretUsed:Record<string,boolean>;
 privateStages:Record<string,number[]>;burnRounds:Record<string,number[]>;history:StockRound[];commands:StockCommand[];
}
const copy=<T,>(v:T):T=>structuredClone(v),int=(n:unknown,a:number,b:number):n is number=>Number.isSafeInteger(n)&&Number(n)>=a&&Number(n)<=b;
const seven=(n=0)=>Array<number>(7).fill(n);
const actor=(s:StockState,id:string)=>{const p=s.players.find(p=>p.id===id);if(!p)throw Error('当前市场没有该席位。');return p;};
export const formulaStage=(round:number)=>round>=10?4:round>=9?3:round>=6?2:round>=3?1:0;
export const stockMasked=(s:Pick<StockState,'secretUntil'|'round'>,index:number)=>s.secretUntil[index]!>=s.round;
export function stockPrice(formula:StockFormula,price:number,neighbor:number,holdings:number,buy:number,sell:number,round:number):number{
 const net=buy-sell,volume=buy+sell;let delta=0;
 switch(formula){case'HOLDINGS':delta=100*(12-holdings);break;case'MOMENTUM':delta=Math.max(-3000,Math.min(3000,net*300));break;case'QUIET':delta=volume===0?2000:-Math.min(1000,volume*100);break;case'DUMP':delta=sell>=5?1800:net>0?-600:300;break;case'NEIGHBOR':delta=Math.floor((neighbor-price)/4)+(round%2?100:-100);break;case'PARITY':delta=round%2?1200:-900;break;case'REVERSION':delta=Math.floor((10000-price)/5)-holdings*40;}
 return Math.max(100,price+delta);
}
export function createMysteryStock(ctx:MainMatchInitContext):StockState{
 if(!validM3Players(ctx.players,[4,8])||ctx.players.filter(p=>p.isHuman).length>1||!Array.isArray(ctx.contracts)||!record(ctx.relationships)||!Array.isArray(ctx.socialSignals))throw Error('神秘股市需4至8人。');const players=copy(ctx.players).map(p=>({...p,tempChips:0})),ids=players.map(p=>p.id),seed=ctx.rngSeed??0;
 return {gameId:'mysteryStock',rulesVersion:1,players,contracts:copy(ctx.contracts),relationships:copy(ctx.relationships),socialSignals:copy(ctx.socialSignals),day:ctx.day,matchId:ctx.matchId,rngSeed:seed,difficulty:ctx.difficulty??'pro',...(ctx.modifier?{modifier:copy(ctx.modifier)}:{}),round:1,maxRounds:12,status:'TRADING',formulas:shuffle([...FORMULAS],createSeededRng(`${seed}:stock-formulas`)),prices:seven(10000),knownPrices:seven(10000),cash:chefResourceMap(players,100000,10000),holdings:Object.fromEntries(ids.map(id=>[id,seven()])),plans:Object.fromEntries(ids.map(id=>[id,seven()])),minimumAssets:chefResourceMap(players,100000,10000),secretUntil:seven(-1),secretUsed:Object.fromEntries(ids.map(id=>[id,false])),privateStages:Object.fromEntries(ids.map(id=>[id,seven()])),burnRounds:{},history:[],commands:[]};
}
function trading(s:StockState,id:string){actor(s,id);if(s.status!=='TRADING')throw Error('本轮交易已经封盘。');}
export function planStockTrade(s:StockState,id:string,index:number,quantity:number):StockState{
 trading(s,id);if(!int(index,0,6)||!int(quantity,-s.holdings[id]![index]!,20-s.holdings[id]![index]!))throw Error('单股持仓须在0至20份之间。');
 const plans={...s.plans,[id]:s.plans[id]!.map((q,i)=>i===index?quantity:q)};return {...s,plans,commands:[...s.commands,{kind:'PLAN',actorId:id,stock:index,quantity}]};
}
export function useStockSecret(s:StockState,id:string,index:number):StockState{
 trading(s,id);if(!int(index,0,6)||s.secretUsed[id])throw Error('每人整场仅有一次Secret。');const next=copy(s);next.secretUsed[id]=true;next.secretUntil[index]=Math.max(next.secretUntil[index]!,s.round+1);next.commands.push({kind:'SECRET',actorId:id,stock:index});return next;
}
export function canBurnStock(s:StockState,id:string){return s.status==='TRADING'&&s.round<10&&!!actor(s,id).pieces.length&&!s.modifier?.disablePieceBurn&&!s.burnRounds[id]?.includes(s.round);}
export function burnStock(s:StockState,id:string,route:'FORMULA'|'CASH',index=0):StockState{
 if(!canBurnStock(s,id)||!int(index,0,6)||!['FORMULA','CASH'].includes(route))throw Error('仅前9轮每轮可支付一次特权。');
 if(route==='FORMULA'&&Math.max(formulaStage(s.round),s.privateStages[id]![index]!)>=4)throw Error('该股公式已完整核验，未收费。');
 const next=copy(s);if(route==='CASH')next.cash[id]!+=10000;else next.privateStages[id]![index]=Math.min(4,Math.max(formulaStage(s.round),s.privateStages[id]![index]!)+1);
 next.players=next.players.map(p=>p.id===id?{...p,pieces:p.pieces.slice(1)}:p);next.burnRounds[id]=[...(next.burnRounds[id]??[]),s.round];next.commands.push({kind:'BURN',actorId:id,route,stock:index});return next;
}
export function stockAssets(s:Pick<StockState,'cash'|'holdings'|'prices'>,id:string){return s.cash[id]!+s.holdings[id]!.reduce((n,q,i)=>n+q*s.prices[i]!,0);}
export function stockRanking(s:StockState){return [...s.players].sort((a,b)=>stockAssets(s,b.id)-stockAssets(s,a.id)||s.minimumAssets[b.id]!-s.minimumAssets[a.id]!||a.codename.localeCompare(b.codename)).map(p=>p.id);}
function textFor(s:StockState,id:string,index:number){const stage=Math.max(formulaStage(s.round),s.privateStages[id]![index]!);if(stage===0)return {stage,text:'ΔP = f(•••) · 关键字封存',known:null};const f=s.formulas[index]!;return {stage,text:stage===4?FORMULA_TEXT[f]:`${KEYWORDS[f][stage-1]} · 未解字段•••`,known:stage===4?f:null};}
export function buildStockObservation(s:StockState,id:string){
 const self=actor(s,id),masked=STOCK_CODES.map((_,i)=>stockMasked(s,i)),last=s.history.at(-1);
 return {actor:copy(self),actorId:id,round:s.round,difficulty:s.difficulty,ownCash:s.cash[id]!,ownHoldings:[...s.holdings[id]!],ownPlan:[...s.plans[id]!],secretAvailable:!s.secretUsed[id],masked,prices:STOCK_CODES.map((_,i)=>masked[i]?null:s.prices[i]!),knownPrices:[...s.knownPrices],formula:STOCK_CODES.map((_,i)=>textFor(s,id,i)),ranks:[...(s.history.at(-1)?.ranks??s.players.map(p=>p.id))],history:s.history.map(h=>({round:h.round,prices:STOCK_CODES.map((_,i)=>h.masked[i]?null:h.after[i]!),buys:STOCK_CODES.map((_,i)=>h.masked[i]?null:h.buys[i]!),sells:STOCK_CODES.map((_,i)=>h.masked[i]?null:h.sells[i]!),totals:STOCK_CODES.map((_,i)=>h.masked[i]?null:h.totals[i]!),ranks:[...h.ranks]})),totals:STOCK_CODES.map((_,i)=>masked[i]?null:last?.totals[i]??0),volumes:STOCK_CODES.map((_,i)=>masked[i]?null:(last?.buys[i]??0)+(last?.sells[i]??0))};
}
export type StockObservation=ReturnType<typeof buildStockObservation>;
export function chooseStockPlanLegacyV40(o:StockObservation,rng:RandomSource):number[]{
 const policy=mentalPolicy(o.actor,{gameId:'mysteryStock',round:o.round}),plan=seven();let budget=o.ownCash;
 const estimates=STOCK_CODES.map((_,i)=>{const price=o.prices[i]??o.knownPrices[i]!,old=o.history.at(-2)?.prices[i]??price,last=o.history.at(-1)?.prices[i]??price;let change=Number(last)-Number(old);
  const known=o.formula[i]!.known;if(known)change=stockPrice(known,price,o.prices[(i+1)%7]??o.knownPrices[(i+1)%7]!,o.totals[i]??12,0,0,o.round)-price;
  if(o.difficulty!=='rookie'&&!known){const text=o.formula[i]!.text;if(text.includes('奇偶轮'))change=o.round%2?900:-700;else if(text.includes('净买入'))change+=300;else if(text.includes('高位均值'))change+=(10000-price)/6;else if(text.includes('零交易')&&o.volumes[i]===0)change+=1200;else if(text.includes('持股反向')&&o.totals[i]!==null)change+=(12-o.totals[i]!)*60;}if(o.difficulty==='rookie')change=(rng()-.45)*1500;else change+=rng()*(o.difficulty==='god'?180:800);
  if(policy?.collapse==='ALL_IN')change+=700;if(policy?.collapse==='FOLLOW')change-=500;return {i,price,change};});
 for(const {i,change}of estimates)if(change<0&&o.ownHoldings[i]!>0){plan[i]=-o.ownHoldings[i]!;budget+=o.ownHoldings[i]!*Number(o.prices[i]??o.knownPrices[i]);}
 for(const {i,price,change}of estimates.sort((a,b)=>b.change-a.change||a.i-b.i)){if(change<=0)continue;const q=Math.min(20-o.ownHoldings[i]!,Math.floor(budget/Math.max(100,price)),o.difficulty==='rookie'?2:policy?.collapse==='ALL_IN'?12:5);if(q>0){plan[i]=q;budget-=q*price;}}
 return plan;
}
export function resolveStockRound(s:StockState,npcPlans?:Record<string,number[]>):StockState{
 if(s.status!=='TRADING')throw Error('本轮已结算。');
 // Each opponent may spend its own once-only Secret using only its own portfolio.
 if(!npcPlans){let staged=s;for(const p of s.players.filter(p=>!p.isHuman&&!s.secretUsed[p.id])){const rng=createSeededRng(`${s.rngSeed}:secret:${s.round}:${p.id}`);if(s.round>=4&&s.round<=9&&rng()<.12){const own=buildStockObservation(staged,p.id),index=own.ownHoldings.indexOf(Math.max(...own.ownHoldings));staged=useStockSecret(staged,p.id,index);}}if(staged!==s)return resolveStockRound(staged,{});}
 const next=copy(s),resolvedPlans:Record<string,number[]>={};
 for(const p of s.players){const plan=p.isHuman?s.plans[p.id]!:npcPlans?.[p.id]??chooseStockPlan(buildStockObservation(s,p.id),createSeededRng(`${s.rngSeed}:stock-ai:${s.round}:${p.id}`));if(!Array.isArray(plan)||plan.length!==7||plan.some((q,i)=>!int(q,-s.holdings[p.id]![i]!,20-s.holdings[p.id]![i]!)))throw Error('交易指令不符合持仓上限。');resolvedPlans[p.id]=[...plan];}
 const before=[...s.prices],buys=seven(),sells=seven(),fills:StockFill[]=[];
 for(const p of s.players)for(const side of [-1,1])for(let i=0;i<7;i++){const requested=resolvedPlans[p.id]![i]!;if(Math.sign(requested)!==side)continue;const q=side<0?Math.min(-requested,next.holdings[p.id]![i]!):Math.min(requested,20-next.holdings[p.id]![i]!,Math.floor(next.cash[p.id]!/before[i]!));if(!q)continue;next.cash[p.id]!-=side*q*before[i]!;next.holdings[p.id]![i]!+=side*q;(side>0?buys:sells)[i]!+=q;fills.push({actorId:p.id,stock:i,quantity:side*q,price:before[i]!,cashDelta:-side*q*before[i]!});}
 const totals=seven().map((_,i)=>s.players.reduce((n,p)=>n+next.holdings[p.id]![i]!,0)),masked=seven().map((_,i)=>stockMasked(s,i));
 next.prices=before.map((price,i)=>stockPrice(s.formulas[i]!,price,before[(i+1)%7]!,totals[i]!,buys[i]!,sells[i]!,s.round));
 next.knownPrices=next.prices.map((p,i)=>masked[i]?s.knownPrices[i]!:p);for(const p of s.players)next.minimumAssets[p.id]=Math.min(s.minimumAssets[p.id]!,stockAssets(next,p.id));
 const assets=Object.fromEntries(s.players.map(p=>[p.id,stockAssets(next,p.id)])),ranks=stockRanking(next);
 next.history.push({round:s.round,before,after:[...next.prices],buys,sells,totals,masked,assets,ranks,cash:{...next.cash},fills});next.status=s.round===12?'FINISHED':'ROUND_RESULT';next.commands.push({kind:'RESOLVE',npcPlans:Object.fromEntries(s.players.filter(p=>!p.isHuman).map(p=>[p.id,resolvedPlans[p.id]!]))});
 if(next.loopholes?.uses.some(u=>u.round===s.round)){const owner=s.players.find(p=>p.isHuman)!.id,ownFills=fills.filter(f=>f.actorId===owner),profit=assets[owner]!-stockAssets(s,owner);next.loopholes={version:1,uses:next.loopholes.uses.map(u=>u.round===s.round?{...u,fulfilled:true,benefit:profit>0&&ownFills.some(f=>masked[f.stock]&&f.quantity>0)}:u)};}
 return next;
}
export function advanceStockRound(s:StockState){if(s.status!=='ROUND_RESULT')throw Error('本轮尚未清算。');return {...copy(s),round:s.round+1,status:'TRADING' as const,plans:Object.fromEntries(s.players.map(p=>[p.id,seven()])),commands:[...s.commands,{kind:'ADVANCE' as const}]};}
export function planStockTrap(s:StockState,id:string){trading(s,id);if(!actor(s,id).isHuman||s.loopholes?.uses.some(u=>u.round===s.round))throw Error('本轮已登记。');return {...copy(s),loopholes:{version:1 as const,uses:[...(s.loopholes?.uses??[]),{gameId:'mysteryStock',round:s.round,humanId:id,accepted:true}]},commands:[...s.commands,{kind:'TRAP' as const,actorId:id}]};}
export function getStockPublicView(s:StockState,id='human'){
 const o=buildStockObservation(s,id),hidden=o.masked.some(Boolean),ranks=o.ranks;return {gameId:s.gameId,matchId:s.matchId,round:s.round,status:s.status,prices:o.prices,knownPrices:o.knownPrices,masked:o.masked,formula:o.formula.map(f=>({stage:f.stage,text:f.text})),ownCash:o.ownCash,ownHoldings:o.ownHoldings,ownPlan:o.ownPlan,secretAvailable:o.secretAvailable,totals:o.totals,volumes:o.volumes,history:o.history,actors:ranks.map((actorId,i)=>({id:actorId,name:actor(s,actorId).name,rank:i+1,assets:hidden?null:s.history.at(-1)?.assets[actorId]??100000}))};
}
export function getStockLedger(s:StockState,_id='human'):LedgerFrame{return {gameId:s.gameId,matchId:s.matchId,round:s.round,actors:s.players.map(p=>({id:p.id,name:p.name})),events:s.history.flatMap(h=>h.ranks.map((id,i)=>({id:`${h.round}:${id}`,actorId:id,round:h.round,kind:h.masked.some(Boolean)?'play' as const:'chips' as const,value:h.masked.some(Boolean)?i+1:h.assets[id]!,label:h.masked.some(Boolean)?'公开资产排名（金额封存）':'公开总资产'})))};}
export function getStockResult(s:StockState):MainMatchResult{
 if(s.status!=='FINISHED')throw Error('十二轮尚未完成。');const rankingIds=stockRanking(s),human=s.players.find(p=>p.isHuman)!.id;
 return {gameId:s.gameId,matchId:s.matchId,rankingIds,winnerIds:[rankingIds[0]!],loserId:rankingIds.at(-1)!,detainedPlayerId:rankingIds.at(-2),pieceRewards:{},breaches:[],playerStatsDelta:{bluffsAttempted:0,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:s.burnRounds[human]?.length??0},profileDelta:{stockRounds:12,stockTrades:s.history.flatMap(h=>h.fills).filter(f=>f.actorId===human).length,stockVolume:s.history.flatMap(h=>h.fills).filter(f=>f.actorId===human).reduce((n,f)=>n+Math.abs(f.quantity),0),stockSecrets:Number(s.secretUsed[human]),stockBurns:s.burnRounds[human]?.length??0},summaryLog:s.history.map(h=>`第${h.round}轮：${actor(s,h.ranks[0]!).name}居首${h.masked.some(Boolean)?'，隐匿期金额封存':''}`)};
}
export function getStockRecap(runtime:PluginRuntimeSnapshot,_players:readonly Player[],id='human'):RoundRecap|null{
 const s=runtime.state as StockState,h=s.history.at(-1);if(!h)return null;const hidden=h.masked.some(Boolean),previous=s.history.at(-2),prior=previous?.cash[id]??100000,own=h.cash[id]!,rows=h.ranks.map((p,i)=>highlight(p,actor(s,p).name,hidden?0:h.assets[p]!-(previous?.assets[p]??100000),hidden?i+1:h.assets[p]!,hidden?'排名':'资产',i===0));
 return {id:recapId(runtime,h.round),gameId:s.gameId,round:h.round,roundLabel:`第 ${h.round} 轮收盘`,winnerTitle:`${actor(s,h.ranks[0]!).name} 资产排名第一`,reasonSummary:hidden?'Secret生效：仅公布资产顺位，受遮股票量价与精确资产均封存':`收盘总资产${h.assets[h.ranks[0]!]}居首；七股按本轮公开公式进度重估`,playerDelta:hidden?`${own-prior>=0?'+':''}${own-prior} 现金 → ${own} · 持仓估值封存`:`${h.assets[id]!-(previous?.assets[id]??100000)>=0?'+':''}${h.assets[id]!-(previous?.assets[id]??100000)} 资产 → ${h.assets[id]} · 现金${own}`,highlights:prioritizeHighlights(rows,id,rows.length),mode:'popup',details:STOCK_CODES.map((_,i)=>h.masked[i]?`${STOCK_CODES[i]}号股 · 量价封存`:`${STOCK_CODES[i]}号股 ${h.after[i]} · 买${h.buys[i]}／卖${h.sells[i]} · 总持股${h.totals[i]}`)};
}
export function validateStockRuntime(value:unknown,players?:readonly Player[],matchId?:string):value is StockState{
 try{if(!record(value))return false;const s=value as unknown as StockState;if(s.gameId!=='mysteryStock'||s.rulesVersion!==1||!Array.isArray(s.contracts)||!record(s.relationships)||!Array.isArray(s.socialSignals)||!validM3Players(s.players,[4,8],players)||typeof s.matchId!=='string'||matchId&&s.matchId!==matchId||!int(s.rngSeed,0,0xffffffff)||!int(s.day,1,100)||!['rookie','pro','god'].includes(s.difficulty)||!Array.isArray(s.commands)||s.commands.length>900)return false;
 let r=createMysteryStock({...s,contracts:s.contracts});for(const c of s.commands){if(c.kind==='PLAN')r=planStockTrade(r,c.actorId,c.stock,c.quantity);else if(c.kind==='SECRET')r=useStockSecret(r,c.actorId,c.stock);else if(c.kind==='BURN'){r.players=r.players.map(p=>({...p,pieces:[{id:'audit',source:'TRADE',glyphId:'NONE',isFlipped:false,rotation:0}]}));r=burnStock(r,c.actorId,c.route,c.stock);}else if(c.kind==='RESOLVE')r=resolveStockRound(r,c.npcPlans);else if(c.kind==='ADVANCE')r=advanceStockRound(r);else if(c.kind==='TRAP')r=planStockTrap(r,c.actorId);else return false;}
 const fields=['round','maxRounds','status','formulas','prices','knownPrices','cash','holdings','plans','minimumAssets','secretUntil','secretUsed','privateStages','burnRounds','history'] as const;
 const plans=(v:StockState)=>(v.loopholes?.uses??[]).map(u=>({round:u.round,humanId:u.humanId,accepted:u.accepted,fulfilled:u.fulfilled,benefit:u.benefit}));return fields.every(k=>JSON.stringify(r[k])===JSON.stringify(s[k]))&&JSON.stringify(plans(r))===JSON.stringify(plans(s));
 }catch{return false;}
}






export function chooseStockPlan(o:StockObservation,rng:RandomSource):number[]{return selectLegacyUtility("mysteryStock",o,rng,brainRng=>chooseStockPlanLegacyV40(o,brainRng));}
