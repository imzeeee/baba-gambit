import {chefInitialResource,chefResourceMap} from '../../season/chefModifiers';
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

export const OMOK_SIZE=9;
export const OMOK_ROUND_LIMIT=54;
export type OmokBid=[number,number,number];
export type OmokClue='A'|'B'|'C'|'NONE';
export type OmokBoard=(string|null)[];
export interface OmokRound {round:number;candidates:number[];bids:Record<string,OmokBid>;spent:Record<string,number>;balances:Record<string,number>;placements:(string|null)[];gained:Record<string,number>;longest:Record<string,number>;stones:Record<string,number>;winnerId:string|null;reason:string}
export type OmokCommand={kind:'BID';actorId:string;bid:OmokBid}|{kind:'PEEK'|'PLAN';actorId:string}|{kind:'NEXT'};
export interface OmokState {
 gameId:'pointOmok';rulesVersion:1;players:Player[];contracts:DeathMatchInitContext['contracts'];day:number;matchId:string;rngSeed:number;difficulty:'rookie'|'pro'|'god';modifier?:DeathMatchInitContext['modifier'];
 humanId:string;round:number;maxRounds:54;status:'BIDDING'|'ROUND_RESULT'|'FINISHED';turn:string;tiePriorityId:string;winnerId:string|null;board:OmokBoard;chips:Record<string,number>;candidates:number[];sealedBids:Record<string,OmokBid|null>;peeks:Record<string,{round:number;clue:OmokClue}>;burnRounds:Record<string,number[]>;history:OmokRound[];commands:OmokCommand[];loopholes?:LoopholeRuntime;
}
const clone=<T,>(v:T):T=>structuredClone(v);
const integer=(v:unknown,min:number,max:number):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max;
const total=(bid:readonly number[])=>bid.reduce((n,x)=>n+x,0);
const foe=(s:Pick<OmokState,'players'>,id:string)=>s.players.find(p=>p.id!==id)!.id;
const playerIds=(s:Pick<OmokState,'players'>)=>s.players.map(p=>p.id);
export const omokCoordinate=(cell:number)=>`${String.fromCharCode(65+cell%9)}${Math.floor(cell/9)+1}`;
export const omokLabel=(index:number)=>['A','B','C'][index]??'?';

/** Only the public board affects the seeded weighted draw. Sampling is without replacement. */
export function drawOmokCandidates(board:readonly (string|null)[],seed:number,round:number):number[]{
 const empty=board.flatMap((v,i)=>v===null?[i]:[]),rng=createSeededRng(`${seed}:point-omok:candidates:${round}`),out:number[]=[];
 while(empty.length&&out.length<3){
  const weights=empty.map(cell=>{const x=cell%9,y=Math.floor(cell/9);let near=0;for(let q=0;q<81;q++)if(board[q]!==null&&Math.max(Math.abs(q%9-x),Math.abs(Math.floor(q/9)-y))<=2)near++;return 1+Math.max(0,5-Math.max(Math.abs(x-4),Math.abs(y-4)))*2+Math.min(near,6)*5;});
  let threshold=rng()*total(weights),index=weights.length-1;for(let i=0;i<weights.length;i++){threshold-=weights[i]!;if(threshold<0){index=i;break;}}
  out.push(empty[index]!);empty.splice(index,1);
 }
 return out;
}
export function omokBoardMetrics(board:readonly (string|null)[],id:string){
 let longest=0,stones=0;for(let cell=0;cell<81;cell++)if(board[cell]===id){stones++;const x=cell%9,y=Math.floor(cell/9);for(const[dx,dy]of [[1,0],[0,1],[1,1],[1,-1]]){let run=0;for(let a=x,b=y;a>=0&&a<9&&b>=0&&b<9&&board[b*9+a]===id;a+=dx!,b+=dy!)run++;longest=Math.max(longest,run);}}
 return {longest,stones};
}
/** Every candidate is placed before checking lines, so simultaneous fives are genuinely simultaneous. */
export function settleOmokBoard(board:readonly (string|null)[],candidates:readonly number[],bids:Record<string,OmokBid>,balances:Record<string,number>,ids:readonly string[],priority:string,round:number){
 if(ids.length!==2||!ids.includes(priority)||board.length!==81||candidates.length<1||candidates.length>3||new Set(candidates).size!==candidates.length||candidates.some(c=>!integer(c,0,80)||board[c]!==null))throw Error('候选交叉点无效。');
 const [a,b]=ids as [string,string],next=[...board],spent=Object.fromEntries(ids.map(id=>[id,total(bids[id]!)])),placements=candidates.map((cell,i)=>{const av=bids[a]![i]!,bv=bids[b]![i]!,owner=av===bv?null:av>bv?a:b;next[cell]=owner;return owner;}),metrics=Object.fromEntries(ids.map(id=>[id,omokBoardMetrics(next,id)])),five=ids.filter(id=>metrics[id]!.longest>=5);
 let winnerId:string|null=null,reason='本轮开标';
 if(five.length===1){winnerId=five[0]!;reason='FIVE';}
 else if(five.length===2){winnerId=[...ids].sort((x,y)=>spent[y]!-spent[x]!||balances[y]!-balances[x]!||(x===priority?-1:1))[0]!;reason='DOUBLE_FIVE';}
 else if(ids.every(id=>balances[id]===0)||next.every(v=>v!==null)||round>=OMOK_ROUND_LIMIT){winnerId=[...ids].sort((x,y)=>metrics[y]!.longest-metrics[x]!.longest||metrics[y]!.stones-metrics[x]!.stones||balances[y]!-balances[x]!||(x===priority?-1:1))[0]!;reason=round>=OMOK_ROUND_LIMIT?'ROUND_LIMIT':next.every(v=>v!==null)?'FULL_BOARD':'NO_POINTS';}
 return {board:next,placements,spent,metrics,winnerId,reason};
}
export function createPointOmok(ctx:DeathMatchInitContext):OmokState {
 if(!validM3Players(ctx.players,2)||ctx.players.filter(p=>p.isHuman).length>1||!integer(ctx.rngSeed??0,0,0xffffffff)||!Array.isArray(ctx.contracts))throw Error('点数五子棋需要两席完整卷宗。');
 const players=clone(ctx.players).sort((a,b)=>Number(b.isHuman)-Number(a.isHuman)),ids=players.map(p=>p.id),seed=ctx.rngSeed??0,humanId=players.find(p=>p.isHuman)?.id??ids[0]!,board=Array<string|null>(81).fill(null);
 return {gameId:'pointOmok',rulesVersion:1,players,contracts:clone(ctx.contracts),day:ctx.day,matchId:ctx.matchId,rngSeed:seed,difficulty:ctx.difficulty??'pro',...(ctx.modifier?{modifier:clone(ctx.modifier)}:{}),humanId,round:1,maxRounds:54,status:'BIDDING',turn:ids.find(id=>id!==humanId)!,tiePriorityId:ids[createSeededRng(`${seed}:point-omok:priority`)()<.5?0:1]!,winnerId:null,board,chips:chefResourceMap(players,100,6),candidates:drawOmokCandidates(board,seed,1),sealedBids:Object.fromEntries(ids.map(id=>[id,null])),peeks:{},burnRounds:{},history:[],commands:[]};
}
export function validOmokBid(bid:unknown,budget:number,count=3):bid is OmokBid{return Array.isArray(bid)&&bid.length===3&&bid.every((v,i)=>integer(v,0,100)&&(i<count||v===0))&&total(bid)<=budget;}
export function sealOmokBid(s:OmokState,id:string,bid:OmokBid):OmokState {
 if(s.status!=='BIDDING'||s.turn!==id||s.sealedBids[id]!==null||!validOmokBid(bid,s.chips[id]!,s.candidates.length))throw Error('请在本人窗口分配不超过余额的三个整数；未开标不扣点。');
 const bids={...s.sealedBids,[id]:[...bid] as OmokBid},base={...s,sealedBids:bids,commands:[...s.commands,{kind:'BID' as const,actorId:id,bid:[...bid] as OmokBid}]};
 if(Object.values(bids).some(v=>v===null))return {...base,turn:foe(s,id)};
 const publicBids=bids as Record<string,OmokBid>,ids=playerIds(s),balances=Object.fromEntries(ids.map(p=>[p,s.chips[p]!-total(publicBids[p]!)])),result=settleOmokBoard(s.board,s.candidates,publicBids,balances,ids,s.tiePriorityId,s.round),gained=Object.fromEntries(ids.map(p=>[p,result.placements.filter(v=>v===p).length]));
 const h:OmokRound={round:s.round,candidates:[...s.candidates],bids:clone(publicBids),spent:result.spent,balances,placements:result.placements,gained,longest:Object.fromEntries(ids.map(p=>[p,result.metrics[p]!.longest])),stones:Object.fromEntries(ids.map(p=>[p,result.metrics[p]!.stones])),winnerId:result.winnerId,reason:result.reason};
 const uses=s.loopholes?.uses.map(u=>u.round===s.round?{...u,fulfilled:true,benefit:s.candidates.some((_,i)=>publicBids[u.humanId]![i]===1&&publicBids[foe(s,u.humanId)]![i]===0&&result.placements[i]===u.humanId)&&h.spent[foe(s,u.humanId)]!>=8}:u);
 return {...base,board:result.board,chips:balances,status:result.winnerId?'FINISHED':'ROUND_RESULT',winnerId:result.winnerId,history:[...s.history,h],...(uses?{loopholes:{version:1,uses}}:{})};
}
export function advanceOmokRound(s:OmokState):OmokState {
 if(s.status!=='ROUND_RESULT')throw Error('本轮尚未清算或已经终裁。');const round=s.round+1;
 return {...s,round,status:'BIDDING',turn:foe(s,s.humanId),candidates:drawOmokCandidates(s.board,s.rngSeed,round),sealedBids:Object.fromEntries(playerIds(s).map(id=>[id,null])),peeks:{},commands:[...s.commands,{kind:'NEXT'}]};
}
export function highestOmokBid(bid:OmokBid):OmokClue {const max=Math.max(...bid);return max===0?'NONE':(['A','B','C']as const)[bid.indexOf(max)]!;}
export function canPeekOmok(s:OmokState,id:string){return s.status==='BIDDING'&&s.turn===id&&s.sealedBids[id]===null&&s.sealedBids[foe(s,id)]!==null&&!s.burnRounds[id]?.includes(s.round)&&!!s.players.find(p=>p.id===id)?.pieces.length&&!s.modifier?.disablePieceBurn;}
export function burnOmokPeek(s:OmokState,id:string):OmokState {
 if(!canPeekOmok(s,id))throw Error('仅在本人开标前验一项最高投入；每轮一次，本次未收费。');
 return {...s,players:s.players.map(p=>p.id===id?{...p,pieces:p.pieces.slice(1)}:p),peeks:{...s.peeks,[id]:{round:s.round,clue:highestOmokBid(s.sealedBids[foe(s,id)]!)}},burnRounds:{...s.burnRounds,[id]:[...(s.burnRounds[id]??[]),s.round]},commands:[...s.commands,{kind:'PEEK',actorId:id}]};
}
export function planOmokWings(s:OmokState,id:string):OmokState {if(s.status!=='BIDDING'||s.turn!==id||s.loopholes?.uses.some(u=>u.round===s.round))throw Error('每轮开标前只能登记一次分路低价。');return {...s,loopholes:{version:1,uses:[...(s.loopholes?.uses??[]),{gameId:'pointOmok',round:s.round,humanId:id,targetId:foe(s,id),accepted:true}]},commands:[...s.commands,{kind:'PLAN',actorId:id}]};}

/** No opponent's sealed bids, command tape or undeclared peek ever cross this boundary. */
export function buildOmokObservation(s:OmokState,id:string){const p=s.players.find(p=>p.id===id);if(!p)throw Error('观察席不存在。');return {actor:clone(p),actorId:id,opponentId:foe(s,id),round:s.round,status:s.status,difficulty:s.difficulty,board:[...s.board],chips:{...s.chips},candidates:[...s.candidates],history:clone(s.history),ownBid:s.sealedBids[id]?[...s.sealedBids[id]!]as OmokBid:null,peek:s.peeks[id]?.round===s.round?clone(s.peeks[id]!):null};}
export type OmokObservation=ReturnType<typeof buildOmokObservation>;
/** Lines through the candidate are valued from public stones, with an explicit defensive term. */
export function omokThreat(board:readonly(string|null)[],cell:number,id:string):number {
 if(board[cell]!==null)return 0;let score=0;const x=cell%9,y=Math.floor(cell/9);
 for(const[dx,dy]of [[1,0],[0,1],[1,1],[1,-1]]){let length=1,open=0;for(const sign of [-1,1]){let a=x+dx!*sign,b=y+dy!*sign;while(a>=0&&a<9&&b>=0&&b<9&&board[b*9+a]===id){length++;a+=dx!*sign;b+=dy!*sign;}if(a>=0&&a<9&&b>=0&&b<9&&board[b*9+a]===null)open++;}score+=length>=5?180:length===4?32+open*12:length===3?9+open*4:length===2?3+open:1;}
 return score;
}
export function chooseOmokBidLegacyV40(o:OmokObservation,rng:RandomSource=createSeededRng(`${o.round}:omok-ai`)):OmokBid {
 const budget=o.chips[o.actorId]!,out:OmokBid=[0,0,0];if(budget<=0)return out;
 const policy=mentalPolicy(o.actor,{gameId:'pointOmok',round:o.round,leading:omokBoardMetrics(o.board,o.actorId).stones>omokBoardMetrics(o.board,o.opponentId).stones});
 const values=o.candidates.map(cell=>o.difficulty==='rookie'?3+rng()*4:omokThreat(o.board,cell,o.actorId)+(o.difficulty==='god'?1.2:.85)*omokThreat(o.board,cell,o.opponentId)+rng()*2),rank=values.map((value,i)=>({value,i})).sort((a,b)=>b.value-a.value||a.i-b.i),critical=rank[0]!.value>=100;
 let spend=Math.min(budget,Math.max(1,Math.round((o.difficulty==='rookie'?4:o.difficulty==='pro'?6:7)+o.actor.personality.risk*4+(critical?budget*.5:0))));
 if(policy?.collapse==='ALL_IN')spend=budget;else if(policy?.collapse==='FOLLOW')spend=Math.min(budget,1);
 if(o.difficulty==='rookie'){for(let n=0;n<spend;n++)out[Math.floor(rng()*o.candidates.length)]!++;return out;}
 const prior=o.history.slice(-3).map(h=>h.bids[o.opponentId]!).filter(Boolean),average=prior.length?prior.reduce((a,b)=>a+Math.max(...b),0)/prior.length:4;
 const top=rank[0]!.i,major=Math.min(spend,critical?Math.ceil(spend*.85):Math.max(Math.ceil(spend*.62),Math.ceil(average)+(o.difficulty==='god'?1:0)));out[top]=major;let rest=spend-major;
 for(const row of rank.slice(1)){const n=Math.min(rest,Math.max(1,Math.round(rest/(rank.length-1))));out[row.i]=n;rest-=n;}out[top]+=rest;
 return out;
}
export function getOmokPublicView(s:OmokState,id=s.humanId){const o=buildOmokObservation(s,id),last=s.history.at(-1);return {gameId:s.gameId,round:s.round,status:s.status,turn:s.turn,tiePriorityId:s.tiePriorityId,winnerId:s.winnerId,board:o.board,candidates:o.candidates,actors:s.players.map(p=>({id:p.id,name:p.name,chips:s.chips[p.id]!,...omokBoardMetrics(s.board,p.id)})),ownBid:o.ownBid,peek:o.peek,last:last?clone(last):null,history:o.history,planned:s.loopholes?.uses.some(u=>u.round===s.round)??false};}
export function getOmokLedger(s:OmokState):LedgerFrame {return {gameId:s.gameId,matchId:s.matchId,round:s.round,actors:s.players.map(p=>({id:p.id,name:p.name})),events:s.history.flatMap(h=>s.players.flatMap(p=>[{id:`${h.round}:${p.id}:bid`,actorId:p.id,round:h.round,kind:'bid' as const,value:h.spent[p.id]!,label:'本轮公开三路总价'},{id:`${h.round}:${p.id}:chips`,actorId:p.id,round:h.round,kind:'chips' as const,value:-h.spent[p.id]!,label:'本轮全支付扣点'},{id:`${h.round}:${p.id}:play`,actorId:p.id,round:h.round,kind:'play' as const,value:h.gained[p.id]!,label:'本轮落子数'}]))};}
export function getOmokRecap(runtime:PluginRuntimeSnapshot,players:readonly Player[],viewer='human'):RoundRecap|null {
 const s=runtime.state as OmokState,h=s.history.at(-1);if(!h)return null;const name=(id:string)=>players.find(p=>p.id===id)?.name??'未知席',winners=players.filter(p=>h.gained[p.id]!>0),rows=players.map(p=>highlight(p.id,p.name,-h.spent[p.id]!,h.balances[p.id]!,'点',h.winnerId===p.id||h.winnerId===null&&h.gained[p.id]!>0)),terminal=h.winnerId?`${name(h.winnerId)} ${h.reason==='FIVE'?'连成五子获胜':h.reason==='DOUBLE_FIVE'?'同轮五连终裁胜出':'终盘胜出'}`:winners.length?winners.map(p=>`${p.name}获${h.gained[p.id]}子`).join(' · '):'三点全部平标，本轮无人落子';
 return {id:recapId(runtime,h.round),gameId:s.gameId,round:h.round,roundLabel:`第 ${h.round} 轮开标`,winnerTitle:terminal,reasonSummary:h.candidates.map((cell,i)=>`${omokLabel(i)} ${omokCoordinate(cell)}：${players.map(p=>h.bids[p.id]![i]).join('比')} → ${h.placements[i]?name(h.placements[i]!):'平标留空'}`).join('；'),playerDelta:rows.find(p=>p.actorId===viewer)!.text,highlights:prioritizeHighlights(rows,viewer),mode:'popup',details:players.map(p=>`${p.name} 本轮−${h.spent[p.id]}点，余${h.balances[p.id]}；盘面${h.stones[p.id]}子，最长${h.longest[p.id]}连。`)};
}
export function getOmokResult(s:OmokState):MinigameResult {if(s.status!=='FINISHED'||!s.winnerId)throw Error('点数五子棋尚未终裁。');const human=s.humanId;return {winnerIds:[s.winnerId],loserId:foe(s,s.winnerId),pieceRewards:{},playerStatsDelta:{bluffsAttempted:s.history.filter(h=>h.bids[human]!.filter(v=>v===1).length>=1&&h.spent[foe(s,human)]!>=8).length,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:s.burnRounds[human]?.length??0},profileDelta:{omokRounds:s.history.length,omokPointsSpent:chefInitialResource(s.players.find(p=>p.id===human),100,6)-s.chips[human]!,omokStones:omokBoardMetrics(s.board,human).stones,omokPeeks:s.burnRounds[human]?.length??0}as MinigameResult['profileDelta'],summaryLog:s.history.map(h=>`第${h.round}轮：${s.players.map(p=>`${p.name}付${h.spent[p.id]}得${h.gained[p.id]}子`).join('，')}。`)};}
export function validateOmokRuntime(raw:unknown,players?:readonly Player[],matchId?:string):raw is OmokState {try{
 if(!record(raw))return false;const s=raw as unknown as OmokState;if(s.gameId!=='pointOmok'||s.rulesVersion!==1||!validM3Players(s.players,2,players)||!Array.isArray(s.contracts)||!integer(s.rngSeed,0,0xffffffff)||!integer(s.day,1,100)||typeof s.matchId!=='string'||matchId&&s.matchId!==matchId||!['rookie','pro','god'].includes(s.difficulty)||!Array.isArray(s.commands)||s.commands.length>400)return false;
 let r=createPointOmok(s);for(const c of s.commands){if(c.kind==='BID')r=sealOmokBid(r,c.actorId,c.bid);else if(c.kind==='NEXT')r=advanceOmokRound(r);else if(c.kind==='PLAN')r=planOmokWings(r,c.actorId);else if(c.kind==='PEEK'){r.players=r.players.map(p=>p.id===c.actorId?{...p,pieces:[{id:'audit',source:'TRADE',glyphId:'NONE',isFlipped:false,rotation:0}]}:p);r=burnOmokPeek(r,c.actorId);}else return false;}
 const fields=['humanId','round','maxRounds','status','turn','tiePriorityId','winnerId','board','chips','candidates','sealedBids','peeks','burnRounds','history','commands']as const,uses=(v:LoopholeRuntime|undefined)=>(v?.uses??[]).map(({gameId,round,humanId,targetId,accepted,fulfilled,benefit})=>({gameId,round,humanId,targetId,accepted,fulfilled,benefit}));return fields.every(k=>JSON.stringify(r[k])===JSON.stringify(s[k]))&&JSON.stringify(uses(r.loopholes))===JSON.stringify(uses(s.loopholes));
 }catch{return false;}}

export function chooseOmokBid(o:OmokObservation,rng:RandomSource=createSeededRng(`${o.round}:omok-ai`)):OmokBid{return selectLegacyUtility("pointOmok",o,rng,brainRng=>chooseOmokBidLegacyV40(o,brainRng));}
