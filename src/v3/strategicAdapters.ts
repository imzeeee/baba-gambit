import type {DarkHorseState} from '../minigames/darkHorseRace/engine';
import {HORSE_TRACKS} from '../v40/publicHelpers/cardFacts';
import type {SilentContactState} from '../minigames/silentContact/engine';
import type {LedgerEvent,LedgerFrame} from './ledger';

export const TRACK_COLORS=['#f0a083','#d9c66d','#74c9e7','#c0b5ef'] as const;
const safe=(v:number|undefined)=>Number.isFinite(v)?v!:0;
export interface StrategicActor {id:string;name:string;codename:string}
export interface HorsePoint {round:number;price:number;position:number;netBuy:number}
export interface HorseTrackReading {
  trackIndex:number;name:string;color:string;position:number;rank:number;markerRemaining:number;
  price:number;change:number;changePercent:number;netBuy:number;holding:number;
  averageCost:number|null;costBasis:number|null;floatingPnl:number|null;realizedPnl:number;
  history:HorsePoint[];
}
export interface HorseIntelReading {round:number;trackIndex:number;delta:number;source:string;certainty:'CONFIRMED'|'CLAIMED'|'DISPROVED'}
export interface HorsePublicRound {round:number;orders:{actorId:string;trade:'BUY'|'SELL'|'HOLD';trackIndex:number;quantity:number;pushTrack:number;push:number}[];prices:number[];positions:number[]}
export interface HorseDashboard {
  gameId:'darkHorseRace';matchId:string;round:number;completedRounds:number;markerEnd:number;remainingRounds:number;
  tracks:HorseTrackReading[];actors:(StrategicActor&{cash:number;pieces:number;marketValue:number;cashHistory:{round:number;value:number}[]})[];
  ownIntel:HorseIntelReading[];history:HorsePublicRound[];
}

/** Whitelist public clearing records and this viewer's legal intel; sealed orders never enter a chart. */
export function buildHorseDashboard(s:DarkHorseState,viewerId:string):HorseDashboard {
  const viewer=s.players.find(p=>p.id===viewerId);if(!viewer)throw new Error('赛马观察者不在场。');
  const history:HorsePublicRound[]=(s.history??[]).map(h=>({round:h.round,prices:h.prices.map(n=>safe(n)),positions:h.positions.map(n=>safe(n)),
    orders:s.players.flatMap(p=>{const o=h.orders[p.id];return o?[{actorId:p.id,trade:o.trade,trackIndex:o.trackIndex,quantity:o.quantity,pushTrack:o.pushTrack,push:o.push}]:[];})}));
  const quantities=[0,0,0,0],costs=[0,0,0,0],realized=[0,0,0,0];
  for(const h of history){const o=h.orders.find(o=>o.actorId===viewerId);if(!o||o.trade==='HOLD')continue;const t=o.trackIndex;
    if(o.trade==='BUY'){quantities[t]!+=o.quantity;costs[t]!+=o.quantity*h.prices[t]!+1;}
    else {const sold=Math.min(quantities[t]!,o.quantity),average=quantities[t]!>0?costs[t]!/quantities[t]!:0;realized[t]!+=sold*(h.prices[t]!-average)-1;costs[t]!-=sold*average;quantities[t]!-=sold;if(quantities[t]===0)costs[t]=0;}
  }
  const rank=[0,1,2,3].sort((a,b)=>safe(s.positions[b])-safe(s.positions[a])||a-b);
  const markerEnd=Math.max(30,Math.ceil(Math.max(...s.positions.map(n=>safe(n)),0)/10)*10);
  const last=history.at(-1),prior=history.at(-2);
  const tracks:HorseTrackReading[]=HORSE_TRACKS.map((name,t)=>{
    const holding=safe(s.shares[viewerId]?.[t]),knownCost=holding===quantities[t],averageCost=holding&&knownCost?costs[t]!/holding:null;
    const price=safe(s.prices[t]),change=last?last.prices[t]!-(prior?.prices[t]??5):0;
    const series=[{round:0,price:5,position:0,netBuy:0},...history.map(h=>({round:h.round,price:h.prices[t]!,position:h.positions[t]!,netBuy:h.orders.reduce((n,o)=>n+(o.trackIndex===t?(o.trade==='BUY'?o.quantity:o.trade==='SELL'?-o.quantity:0):0),0)}))];
    return {trackIndex:t,name,color:TRACK_COLORS[t],position:safe(s.positions[t]),rank:rank.indexOf(t)+1,markerRemaining:Math.max(0,markerEnd-safe(s.positions[t])),price,change,changePercent:change/Math.max(1,prior?.prices[t]??5)*100,
      netBuy:series.at(-1)!.netBuy,holding,averageCost,costBasis:knownCost?costs[t]!:null,floatingPnl:knownCost?holding*price-costs[t]!:null,realizedPnl:realized[t]!,history:series};
  });
  const actors=s.players.map(p=>{
    const moves=history.map(h=>{const o=h.orders.find(o=>o.actorId===p.id);return o?-(o.push+(o.trade==='HOLD'?0:1))+(o.trade==='SELL'?1:o.trade==='BUY'?-1:0)*h.prices[o.trackIndex]!*o.quantity:0;});
    let cash=safe(s.cash[p.id])-moves.reduce((a,b)=>a+b,0);const cashHistory=[{round:0,value:cash},...history.map((h,i)=>({round:h.round,value:cash+=moves[i]!}))];
    return {id:p.id,name:p.name,codename:p.codename,cash:safe(s.cash[p.id]),pieces:p.pieces.length,marketValue:safe(s.cash[p.id])+(s.shares[p.id]??[]).reduce((sum,n,t)=>sum+n*safe(s.prices[t]),0),cashHistory};
  });
  const ownIntel=(s.intel[viewerId]??[]).map(i=>{
    const published=s.history.flatMap(h=>h.events).find(e=>e.round===i.round&&e.trackIndex===i.trackIndex);
    const source=i.sourceId==='SYSTEM'?'系统发放':i.sourceId==='BURN'?'付费核验':s.players.find(p=>p.id===i.sourceId)?.name??'已获传闻';
    return {round:i.round,trackIndex:i.trackIndex,delta:i.delta,source,certainty:published?(published.delta===i.delta?'CONFIRMED':'DISPROVED'):['SYSTEM','BURN'].includes(i.sourceId)?'CONFIRMED':'CLAIMED'} as HorseIntelReading;
  });
  return {gameId:'darkHorseRace',matchId:s.matchId,round:s.round,completedRounds:history.length,markerEnd,remainingRounds:Math.max(0,5-history.length),tracks,actors,ownIntel,history};
}

export interface ContactLink {a:string;b:string;count:number;rounds:number[];playerLinked:boolean}
export interface ContactNode extends StrategicActor {
  x:number;y:number;isViewer:boolean;contacts:number;score:number;pieces:number;aloneRounds:number[];byeRounds:number[];
  ownState?:'HEALTHY'|'INFECTED';test?:{round:number;positive:boolean;stale:boolean};
}
export interface ContactPublicRound {round:number;pairs:[string,string][];aloneIds:string[];byes:string[];gains:{actorId:string;value:number}[]}
export interface ContactDashboard {
  gameId:'silentContact';matchId:string;round:number;completedRounds:number;initialCarrierCount:number;nodes:ContactNode[];links:ContactLink[];history:ContactPublicRound[];
}
/** Only the settled public contact chain plus this viewer's receipt/test ledger can color a node. */
export function buildContactDashboard(s:SilentContactState,viewerId:string):ContactDashboard {
  if(!s.players.some(p=>p.id===viewerId))throw new Error('接触观察者不在场。');
  const ids=new Set(s.players.map(p=>p.id));
  const history:ContactPublicRound[]=(s.history??[]).map(h=>({round:h.round,pairs:h.pairs.filter(p=>p.length===2&&p.every(id=>ids.has(id))).map(p=>[p[0],p[1]]),aloneIds:h.aloneIds.filter(id=>ids.has(id)),byes:h.byes.filter(id=>ids.has(id)),gains:s.players.map(p=>({actorId:p.id,value:safe(h.gains[p.id])}))}));
  const pairMap=new Map<string,ContactLink>();
  for(const h of history)for(const pair of h.pairs){const [a,b]=[...pair].sort() as [string,string],key=JSON.stringify([a,b]),existing=pairMap.get(key);if(existing){existing.count++;existing.rounds.push(h.round);}else pairMap.set(key,{a,b,count:1,rounds:[h.round],playerLinked:pair.includes(viewerId)});}
  const links=[...pairMap.values()].sort((a,b)=>a.a.localeCompare(b.a)||a.b.localeCompare(b.b));
  const nodes=s.players.map((p,i):ContactNode=>{
    const angle=-Math.PI/2+i*Math.PI*2/s.players.length,test=s.tests[viewerId]?.[p.id];
    return {id:p.id,name:p.name,codename:p.codename,x:180+Math.cos(angle)*118,y:165+Math.sin(angle)*118,isViewer:p.id===viewerId,pieces:p.pieces.length,
      contacts:history.reduce((n,h)=>n+Number(h.pairs.some(pair=>pair.includes(p.id))),0),score:history.reduce((n,h)=>n+(h.gains.find(g=>g.actorId===p.id)?.value??0),0),
      aloneRounds:history.filter(h=>h.aloneIds.includes(p.id)).map(h=>h.round),byeRounds:history.filter(h=>h.byes.includes(p.id)).map(h=>h.round),
      ...(p.id===viewerId?{ownState:s.knownInfected[viewerId]?'INFECTED' as const:'HEALTHY' as const}:{}),
      ...(test?{test:{round:test.round,positive:test.infected,stale:test.round<s.round}}:{})};
  });
  return {gameId:'silentContact',matchId:s.matchId,round:s.round,completedRounds:history.length,initialCarrierCount:s.players.length>=7?2:1,nodes,links,history};
}

/** A viewer can audit their own agreements after public settlement, never other secret contracts. */
function visiblePactEvents(s:DarkHorseState|SilentContactState,viewerId:string):LedgerEvent[] {
  const resolved=new Set(s.history.map(h=>h.round)),events:LedgerEvent[]=[];
  for(const c of s.contracts.filter(c=>c.members.includes(viewerId))){
    for(const k of s.keptPacts.filter(k=>k.contractId===c.id&&resolved.has(k.round)))for(const id of c.members){
      events.push({id:`${k.round}:${id}:pact_kept:${c.id}`,actorId:id,round:k.round,kind:'pact_kept',label:'与你的契约已履行'});
    }
    for(const b of s.breaches.filter(b=>b.contractId===c.id&&resolved.has(b.round)))events.push({id:`${b.round}:${b.betrayerId}:pact_broken:${c.id}`,actorId:b.betrayerId,round:b.round,kind:'pact_broken',label:'与你的契约已违约'});
  }
  return events;
}

export function buildHorseLedgerFrame(s:DarkHorseState,viewerId:string):LedgerFrame {
  const d=buildHorseDashboard(s,viewerId),events:LedgerEvent[]=[];
  for(const h of d.history)for(const o of h.orders){
    if(o.trade!=='HOLD')events.push({id:`${h.round}:${o.actorId}:bet:trade`,actorId:o.actorId,round:h.round,kind:'bet',value:o.quantity*h.prices[o.trackIndex]!,label:`${o.trade==='BUY'?'买入':'卖出'}${HORSE_TRACKS[o.trackIndex]} ${o.quantity}股`});
    if(o.push>0)events.push({id:`${h.round}:${o.actorId}:bet:push`,actorId:o.actorId,round:h.round,kind:'bet',value:o.push,max:3,label:`推动${HORSE_TRACKS[o.pushTrack]}`});
  }
  for(const a of d.actors){
    for(const point of a.cashHistory)events.push({id:`${point.round}:${a.id}:chips:cash`,actorId:a.id,round:point.round,kind:'chips',value:point.value,label:'公开现金'});
    events.push({id:`${d.completedRounds}:${a.id}:pieces:current`,actorId:a.id,round:d.completedRounds,kind:'pieces',value:a.pieces});
  }
  return {gameId:d.gameId,matchId:d.matchId,round:d.round,actors:d.actors.map(a=>({id:a.id,name:a.name,codename:a.codename})),events:[...events,...visiblePactEvents(s,viewerId)]};
}

export function buildContactLedgerFrame(s:SilentContactState,viewerId:string):LedgerFrame {
  const d=buildContactDashboard(s,viewerId),events:LedgerEvent[]=[];
  for(const h of d.history){
    for(const [a,b] of h.pairs)for(const id of [a,b])events.push({id:`${h.round}:${id}:contact:${id===a?b:a}`,actorId:id,round:h.round,kind:'contact',value:1,label:`接触${d.nodes.find(n=>n.id===(id===a?b:a))?.name??'参赛者'}`});
    for(const id of h.aloneIds)events.push({id:`${h.round}:${id}:alone:0`,actorId:id,round:h.round,kind:'alone',value:1,label:'主动独处'});
    for(const id of h.byes)events.push({id:`${h.round}:${id}:play:bye`,actorId:id,round:h.round,kind:'play',value:0,label:'未配对轮空'});
  }
  for(const n of d.nodes)events.push({id:`${d.completedRounds}:${n.id}:pieces:current`,actorId:n.id,round:d.completedRounds,kind:'pieces',value:n.pieces});
  return {gameId:d.gameId,matchId:d.matchId,round:d.round,actors:d.nodes.map(n=>({id:n.id,name:n.name,codename:n.codename})),events:[...events,...visiblePactEvents(s,viewerId)]};
}
