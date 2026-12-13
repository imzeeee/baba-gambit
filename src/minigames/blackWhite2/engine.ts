import {chefInitialResource,chefResourceMap} from '../../season/chefModifiers';
import {selectLegacyUtility} from '../../ai/kernel/legacy';
import {chooseBw2Cfr} from '../../ai/cfr/games/blackWhite2';
import type {DeathMatchInitContext,PluginRuntimeSnapshot} from '../../v2/pluginTypes';
import type {Player} from '../../types/game';
import type {MinigameResult} from '../../types/minigame';
import type {LedgerFrame} from '../../v3/ledger';
import type {LoopholeRuntime} from '../../v3/intrigue/loopholeTypes';
import {record,validM3Players} from '../../m3/validation';
import {createSeededRng,type RandomSource} from '../../utils/rng';
import {mentalPolicy,mentalPersonality} from '../../v3/psychology/decision';
import {highlight,prioritizeHighlights,recapId,type RoundRecap} from '../../v341/recapTypes';

const integer=(v:unknown,min=0,max=99):v is number=>Number.isSafeInteger(v)&&Number(v)>=min&&Number(v)<=max;
const copy=<T,>(v:T):T=>structuredClone(v);
export type Bw2Color='BLACK'|'WHITE';
export type Bw2Band='0–9'|'10–19'|'20–39'|'40+';
export interface Bw2Signal {color:Bw2Color;lamps:number}
export type Bw2Command={kind:'BID';actorId:string;amount:number}|{kind:'PEEK'|'PLAN';actorId:string}|{kind:'REVEAL'|'NEXT'};
export interface Bw2Round {round:number;leaderId:string;winnerId:string|null;bids:Record<string,number>;balances:Record<string,number>;beforeLamps:Record<string,number>;signals:Record<string,Bw2Signal>;wins:Record<string,number>}
export interface Bw2State {
 gameId:'blackWhite2';rulesVersion:1;players:Player[];contracts:DeathMatchInitContext['contracts'];day:number;matchId:string;rngSeed:number;difficulty:'rookie'|'pro'|'god';modifier?:DeathMatchInitContext['modifier'];
 round:number;maxRounds:9;status:'BIDDING'|'REVEAL'|'ROUND_RESULT'|'FINISHED';turn:string;leaderId:string;tiePriorityId:string;winnerId:string|null;tieReason:'FIVE_WINS'|'WINS'|'BALANCE'|'LAST_WIN'|'PUBLIC_PRIORITY'|null;
 balances:Record<string,number>;bids:Record<string,number>;lamps:Record<string,number>;beforeLamps:Record<string,number>;signals:Record<string,Bw2Signal>;wins:Record<string,number>;
 peeks:Record<string,Record<number,Bw2Band>>;burnRounds:Record<string,number[]>;history:Bw2Round[];commands:Bw2Command[];loopholes?:LoopholeRuntime;
}
export function bw2Lamps(points:number):number {if(!integer(points))throw Error('预算须为0至99的整数。');return points===0?0:points>=80?5:points>=60?4:points>=40?3:points>=20?2:1;}
export function bw2LampRange(lamps:number):[number,number] {const ranges:readonly [number,number][]=[[0,0],[1,19],[20,39],[40,59],[60,79],[80,99]];if(!integer(lamps,0,5))throw Error('灯档不存在。');return [...ranges[lamps]!];}
export function bw2BidBand(amount:number):Bw2Band {if(!integer(amount))throw Error('封存数额无效。');return amount<10?'0–9':amount<20?'10–19':amount<40?'20–39':'40+';}
function opponent(s:Pick<Bw2State,'players'>,id:string){if(!s.players.some(p=>p.id===id))throw Error('不在本桌。');return s.players.find(p=>p.id!==id)!.id;}
export function createBw2(ctx:DeathMatchInitContext):Bw2State {
 if(!validM3Players(ctx.players,2)||ctx.players.filter(p=>p.isHuman).length>1||!integer(ctx.rngSeed??0,0,0xffffffff))throw Error('本桌需两名不同参赛者及有效局号。');
 const players=copy(ctx.players).sort((a,b)=>Number(b.isHuman)-Number(a.isHuman)),ids=players.map(p=>p.id),seed=ctx.rngSeed??0,leader=ids[createSeededRng(`${seed}:bw2:first`)()<.5?0:1]!;
 return {gameId:'blackWhite2',rulesVersion:1,players,contracts:copy(ctx.contracts),day:ctx.day,matchId:ctx.matchId,rngSeed:seed,difficulty:ctx.difficulty??'pro',...(ctx.modifier?{modifier:copy(ctx.modifier)}:{}),round:1,maxRounds:9,status:'BIDDING',turn:leader,leaderId:leader,tiePriorityId:ids[createSeededRng(`${seed}:bw2:priority`)()<.5?0:1]!,winnerId:null,tieReason:null,balances:chefResourceMap(players,99,10),bids:{},lamps:Object.fromEntries(ids.map(id=>[id,5])),beforeLamps:Object.fromEntries(ids.map(id=>[id,5])),signals:{},wins:Object.fromEntries(ids.map(id=>[id,0])),peeks:{},burnRounds:{},history:[],commands:[]};
}
export function sealBw2Bid(s:Bw2State,id:string,amount:number):Bw2State {
 if(s.status!=='BIDDING'||s.turn!==id||s.signals[id]||!integer(amount,0,s.balances[id]!))throw Error('仅当前席位可封存不超过余点的整数。');
 const balance=s.balances[id]!-amount,lamps=bw2Lamps(balance),signals={...s.signals,[id]:{color:amount<10?'BLACK' as const:'WHITE' as const,lamps}},both=Object.keys(signals).length===2;
 return {...s,balances:{...s.balances,[id]:balance},lamps:{...s.lamps,[id]:lamps},bids:{...s.bids,[id]:amount},signals,status:both?'REVEAL':'BIDDING',turn:both?(s.players.find(p=>p.isHuman)?.id??s.leaderId):opponent(s,id),commands:[...s.commands,{kind:'BID',actorId:id,amount}]};
}
export function bw2FinalWinner(s:Pick<Bw2State,'players'|'wins'|'balances'|'history'|'tiePriorityId'>):{winnerId:string;tieReason:NonNullable<Bw2State['tieReason']>} {
 const[a,b]=s.players.map(p=>p.id) as [string,string];
 if(Math.max(s.wins[a]!,s.wins[b]!)>=5)return {winnerId:s.wins[a]!>s.wins[b]!?a:b,tieReason:'FIVE_WINS'};
 if(s.wins[a]!==s.wins[b])return {winnerId:s.wins[a]!>s.wins[b]!?a:b,tieReason:'WINS'};
 if(s.balances[a]!==s.balances[b])return {winnerId:s.balances[a]!>s.balances[b]!?a:b,tieReason:'BALANCE'};
 const last=s.history.at(-1)?.winnerId;return last?{winnerId:last,tieReason:'LAST_WIN'}:{winnerId:s.tiePriorityId,tieReason:'PUBLIC_PRIORITY'};
}
export function revealBw2(s:Bw2State):Bw2State {
 if(s.status!=='REVEAL'||Object.keys(s.signals).length!==2)throw Error('双方尚未封存。');
 const[a,b]=s.players.map(p=>p.id)as[string,string],winner=s.bids[a]===s.bids[b]?null:s.bids[a]!>s.bids[b]!?a:b,wins={...s.wins,...Object.fromEntries([a,b].map(id=>[id,s.wins[id]!+Number(id===winner)]))};
 const row:Bw2Round={round:s.round,leaderId:s.leaderId,winnerId:winner,bids:{...s.bids},balances:{...s.balances},beforeLamps:{...s.beforeLamps},signals:copy(s.signals),wins:{...wins}};
 const uses=s.loopholes?.uses.map(u=>u.round!==s.round?u:{...u,fulfilled:true,benefit:s.bids[u.humanId]!<=9&&s.lamps[u.humanId]!<s.beforeLamps[u.humanId]!&&s.signals[opponent(s,u.humanId)]?.color==='WHITE'&&winner===opponent(s,u.humanId)});
 const next:Bw2State={...s,wins,history:[...s.history,row],commands:[...s.commands,{kind:'REVEAL'}],status:s.round===9||Math.max(...Object.values(wins))>=5?'FINISHED':'ROUND_RESULT',...(uses?{loopholes:{version:1,uses}}:{})};
 return next.status==='FINISHED'?{...next,...bw2FinalWinner(next)}:next;
}
export function advanceBw2(s:Bw2State):Bw2State {if(s.status!=='ROUND_RESULT'||s.round>=9)throw Error('本轮尚未结算或已终裁。');const first=s.history.at(-1)!.winnerId??s.leaderId;return {...s,round:s.round+1,status:'BIDDING',leaderId:first,turn:first,bids:{},signals:{},beforeLamps:{...s.lamps},commands:[...s.commands,{kind:'NEXT'}]};}
export function canPeekBw2(s:Bw2State,id:string):boolean {
 const enemy=opponent(s,id);return (s.status==='BIDDING'&&s.turn===id||s.status==='REVEAL')&&!!s.signals[enemy]&&!s.burnRounds[id]?.includes(s.round)&&!!s.players.find(p=>p.id===id)?.pieces.length&&!s.modifier?.disablePieceBurn;
}
export function burnBw2Range(s:Bw2State,id:string):Bw2State {if(!canPeekBw2(s,id))throw Error('需对方已封存；本轮已查、匹斯不足或禁烧时不收费。');const band=bw2BidBand(s.bids[opponent(s,id)]!);return {...s,players:s.players.map(p=>p.id===id?{...p,pieces:p.pieces.slice(1)}:p),peeks:{...s.peeks,[id]:{...(s.peeks[id]??{}),[s.round]:band}},burnRounds:{...s.burnRounds,[id]:[...(s.burnRounds[id]??[]),s.round]},commands:[...s.commands,{kind:'PEEK',actorId:id}]};}
export function planBw2LampBluff(s:Bw2State,id:string):Bw2State {if(s.status!=='BIDDING'||s.turn!==id||s.signals[id]||s.loopholes?.uses.some(u=>u.round===s.round&&u.humanId===id))throw Error('封存前每轮仅登记一次控灯。');return {...s,loopholes:{version:1,uses:[...(s.loopholes?.uses??[]),{gameId:'blackWhite2',round:s.round,humanId:id,targetId:opponent(s,id),accepted:true}]},commands:[...s.commands,{kind:'PLAN',actorId:id}]};}

/** This projection intentionally names no opponent bid/balance slot, even after terminal judgement. */
export function buildBw2Observation(s:Bw2State,id:string){
 const self=s.players.find(p=>p.id===id);if(!self)throw Error('观察席位不存在。');const enemy=opponent(s,id);
 return {actorId:id,opponentId:enemy,round:s.round,status:s.status,turn:s.turn,leaderId:s.leaderId,tiePriorityId:s.tiePriorityId,difficulty:s.difficulty,ownBalance:s.balances[id]!,ownBid:s.signals[id]?s.bids[id]!:null,ownLamps:s.lamps[id]!,opponentLamps:s.lamps[enemy]!,signals:Object.fromEntries(Object.entries(s.signals).map(([key,value])=>[key,{color:value.color,lamps:value.lamps}])),wins:{...s.wins},peek:s.peeks[id]?.[s.round]??null,history:s.history.map(h=>({round:h.round,leaderId:h.leaderId,winnerId:h.winnerId,ownBid:h.bids[id]!,ownBalance:h.balances[id]!,beforeLamps:{...h.beforeLamps},signals:Object.fromEntries(Object.entries(h.signals).map(([key,v])=>[key,{color:v.color,lamps:v.lamps}])),wins:{...h.wins}})),aiBrain:self.aiBrain,personality:{...self.personality},...(self.psyche?{psyche:copy(self.psyche)}:{})};
}
export type Bw2Observation=ReturnType<typeof buildBw2Observation>;
/** Enumerate budgets only from public lamp/color transitions, never the opposing secret state. */
export function inferBw2Enemy(o:Bw2Observation):{balances:number[];bidRange:[number,number]} {
 let candidates=[99],lastBid:number[]=[];
 const transitions=[...o.history.map(h=>h.signals[o.opponentId]),...(o.signals[o.opponentId]&&o.history.at(-1)?.round!==o.round?[o.signals[o.opponentId]]:[])].filter((v):v is Bw2Signal=>!!v);
 for(const signal of transitions){const next=new Set<number>(),bids=new Set<number>();for(const before of candidates)for(let amount=signal.color==='BLACK'?0:10;amount<=Math.min(before,signal.color==='BLACK'?9:99);amount++){if(bw2Lamps(before-amount)===signal.lamps){next.add(before-amount);bids.add(amount);}}candidates=[...next];lastBid=[...bids];}
 let range:[number,number]=lastBid.length?[Math.min(...lastBid),Math.max(...lastBid)]:[0,99];
 if(o.peek){const bounds:Record<Bw2Band,[number,number]>={'0–9':[0,9],'10–19':[10,19],'20–39':[20,39],'40+':[40,99]};range=[Math.max(range[0],bounds[o.peek][0]),Math.min(range[1],bounds[o.peek][1])];}
 return {balances:candidates,bidRange:range};
}
export function chooseBw2BidLegacyV40(o:Bw2Observation,rng:RandomSource=()=>.5):number {
 const actor={id:o.actorId,personality:o.personality,psyche:o.psyche},ctx={gameId:'blackWhite2',round:o.round,opponentId:o.opponentId,leading:o.wins[o.actorId]!>o.wins[o.opponentId]!},policy=mentalPolicy(actor,ctx),risk=mentalPersonality(actor,ctx).risk;
 if(policy?.collapse==='ALL_IN')return o.ownBalance;if(policy?.collapse==='FOLLOW')return 0;if(!o.ownBalance)return 0;
 const left=10-o.round,base=o.ownBalance/Math.max(1,left),behind=o.wins[o.opponentId]!-o.wins[o.actorId]!,pressure=1+Math.max(0,behind)*.14;
 if(o.difficulty==='rookie')return Math.min(o.ownBalance,Math.max(0,Math.round(base*(.4+rng()*1.5))));
 const info=inferBw2Enemy(o),follows=!!o.signals[o.opponentId],expected=follows?(info.bidRange[0]+info.bidRange[1])*.5:info.balances.reduce((a,b)=>a+b,0)/Math.max(1,info.balances.length)/left;
 // A one-to-nine point payment near a lamp boundary can look like an entire tier.
 // This deliberate god-level feint depends only on the actor's own exact ledger.
 const boundaryCost=o.ownBalance-bw2LampRange(o.ownLamps)[0]+1;
 if(o.difficulty==='god'&&!follows&&o.round<8&&o.wins[o.opponentId]!<4&&boundaryCost>=1&&boundaryCost<=9&&boundaryCost<base&&rng()<.38)return boundaryCost;
 let bid=base*(.65+risk*.65)*pressure+(rng()-.5)*(o.difficulty==='god'?3:7);
 if(follows){const safe=info.bidRange[1]+1;if(o.difficulty==='god'&&safe<=base*1.75+2)bid=safe;else if(expected>base*(o.difficulty==='god'?1.7:2))bid=Math.min(2,base*.15);else bid=expected+1+(rng()-.5)*3;}
 if(o.round===9||o.wins[o.opponentId]===4)bid=Math.max(bid,Math.min(o.ownBalance,expected+1));
 return Math.min(o.ownBalance,Math.max(0,Math.round(bid)));
}
export function getBw2PublicView(s:Bw2State,id=s.players.find(p=>p.isHuman)?.id??s.players[0]!.id){const o=buildBw2Observation(s,id);return {gameId:s.gameId,round:s.round,status:s.status,turn:s.turn,leaderId:s.leaderId,tiePriorityId:s.tiePriorityId,winnerId:s.winnerId,tieReason:s.tieReason,own:{id,balance:o.ownBalance,bid:o.ownBid,peek:o.peek,lamps:o.ownLamps},opponent:{id:o.opponentId,lamps:o.opponentLamps,signal:o.signals[o.opponentId]??null},actors:s.players.map(p=>({id:p.id,name:p.name,wins:s.wins[p.id]!,lamps:s.lamps[p.id]!})),signals:o.signals,history:o.history,last:o.history.at(-1)??null,planned:s.loopholes?.uses.some(u=>u.round===s.round&&u.humanId===id)??false};}
export function getBw2Ledger(s:Bw2State,id='human'):LedgerFrame {const o=buildBw2Observation(s,id);return {gameId:s.gameId,matchId:s.matchId,round:s.round,actors:s.players.map(p=>({id:p.id,name:p.name})),events:o.history.flatMap(h=>s.players.flatMap(p=>[{id:`${h.round}:${p.id}:color`,actorId:p.id,round:h.round,kind:'play' as const,label:`${h.signals[p.id]!.color==='BLACK'?'黑':'白'} · ${h.signals[p.id]!.lamps}灯`},{id:`${h.round}:${p.id}:wins`,actorId:p.id,round:h.round,kind:'chips' as const,value:h.wins[p.id]!,label:'累计公开胜场'},...(p.id===id?[{id:`${h.round}:${id}:paid`,actorId:id,round:h.round,kind:'bid' as const,value:h.ownBid,label:'本人已支付点数'}]:[])]))};}
export function getBw2Recap(runtime:PluginRuntimeSnapshot,players:readonly Player[],viewer='human'):RoundRecap|null {if(runtime.pluginId!=='blackWhite2')return null;const s=runtime.state as Bw2State,h=buildBw2Observation(s,viewer).history.at(-1);if(!h)return null;const name=(id:string)=>players.find(p=>p.id===id)?.name??'对席',rows=players.map(p=>p.id===viewer?highlight(p.id,p.name,-h.ownBid,h.ownBalance,'点',p.id===h.winnerId):highlight(p.id,p.name,Number(p.id===h.winnerId),h.wins[p.id]!,'胜',p.id===h.winnerId));return {id:recapId(runtime,h.round),gameId:s.gameId,round:h.round,roundLabel:`第 ${h.round} 轮暗标结算`,winnerTitle:h.winnerId?`${name(h.winnerId)} 赢得本轮`:'同数平局 · 双方不加分',reasonSummary:h.winnerId?'封存点数较大者 +1胜；双方投入均已扣除。':'双方封存数相同，不加胜点，下一轮先手不变。',playerDelta:rows.find(r=>r.actorId===viewer)!.text,highlights:prioritizeHighlights(rows,viewer),mode:'popup',details:players.map(p=>`${p.name}：${h.signals[p.id]!.color==='BLACK'?'黑（0–9）':'白（10以上）'} · ${h.signals[p.id]!.lamps}灯 · 累计${h.wins[p.id]}胜。`)};}
export function getBw2Result(s:Bw2State):MinigameResult {if(s.status!=='FINISHED'||!s.winnerId)throw Error('尚未终裁。');const human=s.players.find(p=>p.isHuman)?.id??s.players[0]!.id,o=buildBw2Observation(s,human),peeks=s.burnRounds[human]?.length??0,bluffs=s.loopholes?.uses.filter(u=>u.humanId===human&&u.benefit).length??0;return {winnerIds:[s.winnerId],loserId:opponent(s,s.winnerId),pieceRewards:{},playerStatsDelta:{bluffsAttempted:s.loopholes?.uses.filter(u=>u.humanId===human).length??0,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:peeks},profileDelta:{bw2Rounds:s.history.length,bw2Wins:s.wins[human]!,bw2Spent:chefInitialResource(s.players.find(p=>p.id===human),99,10)-o.ownBalance,bw2Peeks:peeks,bw2WhiteBids:o.history.filter(h=>h.signals[human]!.color==='WHITE').length,bw2LampBluffs:bluffs}as MinigameResult['profileDelta'],summaryLog:o.history.map(h=>`黑与白II 第${h.round}轮：${h.winnerId?s.players.find(p=>p.id===h.winnerId)!.name+'胜':'平局'}；本人支付${h.ownBid}点，对手${h.signals[o.opponentId]!.lamps}灯。`)};}
export function validateBw2Runtime(raw:unknown,players?:readonly Player[],matchId?:string):raw is Bw2State {
 try{if(!record(raw))return false;const s=raw as unknown as Bw2State;if(s.gameId!=='blackWhite2'||s.rulesVersion!==1||!validM3Players(s.players,2,players)||typeof s.matchId!=='string'||matchId&&s.matchId!==matchId||!integer(s.day,1,100)||!integer(s.rngSeed,0,0xffffffff)||!['rookie','pro','god'].includes(s.difficulty)||!Array.isArray(s.contracts)||!Array.isArray(s.commands)||s.commands.length>100)return false;
 let replay=createBw2({players:s.players.map(p=>({...p,pieces:Array.from({length:9},(_,i)=>({id:`audit:${p.id}:${i}`,source:'TRADE'as const,glyphId:'NONE'as const,isFlipped:false,rotation:0 as const}))})),contracts:s.contracts,day:s.day,matchId:s.matchId,rngSeed:s.rngSeed,difficulty:s.difficulty,modifier:s.modifier});
 for(const c of s.commands){if(!record(c))return false;if(c.kind==='BID')replay=sealBw2Bid(replay,c.actorId,c.amount);else if(c.kind==='REVEAL')replay=revealBw2(replay);else if(c.kind==='NEXT')replay=advanceBw2(replay);else if(c.kind==='PEEK')replay=burnBw2Range(replay,c.actorId);else if(c.kind==='PLAN')replay=planBw2LampBluff(replay,c.actorId);else return false;}
 const fields=['round','maxRounds','status','turn','leaderId','tiePriorityId','winnerId','tieReason','balances','bids','lamps','beforeLamps','signals','wins','peeks','burnRounds','history','commands']as const,uses=(v:LoopholeRuntime|undefined)=>(v?.uses??[]).map(({gameId,round,humanId,targetId,accepted,fulfilled,benefit})=>({gameId,round,humanId,targetId,accepted,fulfilled,benefit}));return fields.every(k=>JSON.stringify(s[k])===JSON.stringify(replay[k]))&&JSON.stringify(uses(s.loopholes))===JSON.stringify(uses(replay.loopholes));
 }catch{return false;}
}

export function chooseBw2Bid(o:Bw2Observation,rng:RandomSource=()=>.5):number{if(o.aiBrain?.enabled)return chooseBw2Cfr(o,rng);return selectLegacyUtility("blackWhite2",o,rng,brainRng=>chooseBw2BidLegacyV40(o,brainRng));}
