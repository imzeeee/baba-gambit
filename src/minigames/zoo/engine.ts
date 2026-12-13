import {chefResourceMap} from '../../season/chefModifiers';
import {selectLegacyUtility} from '../../ai/kernel/legacy';
import type {MainMatchInitContext,PluginRuntimeSnapshot} from '../../v2/pluginTypes';
import type {MainMatchResult} from '../../types/mainMatch';
import type {Player} from '../../types/game';
import type {LedgerFrame} from '../../v3/ledger';
import type {WithLoopholes} from '../../v3/intrigue/loopholeTypes';
import {createSeededRng,shuffle,type RandomSource} from '../../utils/rng';
import {record,validM3Players} from '../../m3/validation';
import {mentalPolicy} from '../../v3/psychology/decision';
import {highlight,prioritizeHighlights,recapId,type RoundRecap} from '../../v341/recapTypes';

export const ZOO_ANIMALS=['SNAKE','PARROT','ELEPHANT','LION','MONKEY'] as const;
export type ZooAnimal=typeof ZOO_ANIMALS[number];
export const ZOO_NAMES:Record<ZooAnimal,string>={SNAKE:'蛇',PARROT:'鹦鹉',ELEPHANT:'象',LION:'狮',MONKEY:'猴'};
export type ZooGroup='A'|'B';
export interface ZooCondition {more:ZooAnimal;less:ZooAnimal}
export interface ZooBid {group:ZooGroup;amount:number}
export interface ZooPlacement {actorId:string;animal:ZooAnimal;column:number;row:number}
export interface ZooRound {round:number;groups:Record<ZooGroup,ZooAnimal[]>;bids:Record<string,ZooBid>;totals:Record<ZooGroup,number>;counts:Record<ZooGroup,number>;winnerGroup:ZooGroup;placerId:string;placements:ZooPlacement[];budgets:Record<string,number>;ownLineGains:Record<string,number>}
export type ZooCommand={kind:'BID';actorId:string;bid:ZooBid}|{kind:'PLACE';actorId:string;column:number}|{kind:'PEEK';actorId:string;targetId:string}|{kind:'PLAN';actorId:string}|{kind:'ADVANCE'};
export interface ZooState extends MainMatchInitContext,WithLoopholes {
 gameId:'zoo';rulesVersion:1;rngSeed:number;round:number;status:'BIDDING'|'PLACING'|'ROUND_RESULT'|'FINISHED';turn:string;
 board:(ZooAnimal|null)[];sequences:Record<string,[ZooAnimal,ZooAnimal,ZooAnimal]>;conditions:Record<string,ZooCondition>;budgets:Record<string,number>;
 groups:Record<ZooGroup,ZooAnimal[]>;bids:Record<string,ZooBid>;totals:Record<ZooGroup,number>;groupCounts:Record<ZooGroup,number>;winnerGroup:ZooGroup|null;placerId:string|null;placements:ZooPlacement[];
 peeks:Record<string,{round:number;targetId:string;group:ZooGroup}>;burnRounds:Record<string,number[]>;history:ZooRound[];commands:ZooCommand[];
}
const copy=<T,>(v:T):T=>structuredClone(v);
const int=(v:unknown,min:number,max:number):v is number=>Number.isSafeInteger(v)&&Number(v)>=min&&Number(v)<=max;
const group=(v:unknown):v is ZooGroup=>v==='A'||v==='B';
const person=(s:Pick<ZooState,'players'>,id:string)=>{const p=s.players.find(p=>p.id===id);if(!p)throw Error('本场不存在此席位。');return p;};
export function zooGroups(seed:number,round:number):Record<ZooGroup,ZooAnimal[]>{const rng=createSeededRng(`${seed}:zoo-groups:${round}`);return {A:Array.from({length:4},()=>ZOO_ANIMALS[Math.floor(rng()*5)]!),B:Array.from({length:4},()=>ZOO_ANIMALS[Math.floor(rng()*5)]!)};}
export function zooColumnHeight(board:readonly (ZooAnimal|null)[],column:number):number {if(board.length!==25||!int(column,0,4))throw Error('落盘列无效。');return Array.from({length:5},(_,r)=>board[r*5+column]).filter(Boolean).length;}
export function dropZooAnimal(board:readonly (ZooAnimal|null)[],column:number,animal:ZooAnimal):{board:(ZooAnimal|null)[];row:number}{
 if(!ZOO_ANIMALS.includes(animal))throw Error('动物板块无效。');const height=zooColumnHeight(board,column);if(height===5)throw Error('该列已经堆满，未投放板块。');const next=[...board],row=4-height;next[row*5+column]=animal;return {board:next,row};
}
/** Eight directed rays count each legal ordered window; a palindrome counts both orientations. */
export function zooLines(board:readonly (ZooAnimal|null)[],sequence:readonly ZooAnimal[]):{cells:number[]}[]{
 if(board.length!==25||sequence.length!==3)return [];const lines:{cells:number[]}[]=[];
 for(let r=0;r<5;r++)for(let c=0;c<5;c++)for(const[dr,dc]of [[0,1],[0,-1],[1,0],[-1,0],[1,1],[-1,-1],[1,-1],[-1,1]]){const rr=r+2*dr!,cc=c+2*dc!;if(rr<0||rr>4||cc<0||cc>4)continue;const cells=[r*5+c,(r+dr!)*5+c+dc!,rr*5+cc];if(cells.every((n,i)=>board[n]===sequence[i]))lines.push({cells});}
 return lines;
}
export function zooScore(board:readonly (ZooAnimal|null)[],sequence:readonly ZooAnimal[],condition:ZooCondition):number {const lines=zooLines(board,sequence).length,counts=(animal:ZooAnimal)=>board.filter(a=>a===animal).length;return lines*(counts(condition.more)>counts(condition.less)?2:1);}
export function createZoo(ctx:MainMatchInitContext,prepareNpcs=true):ZooState {
 if(!validM3Players(ctx.players,[4,6])||ctx.players.filter(p=>p.isHuman).length>1)throw Error('动物园需要4至6名不同参赛者。');
 const players=copy(ctx.players).map(p=>({...p,tempChips:0})),rngSeed=ctx.rngSeed??0,ids=players.map(p=>p.id),sequences:ZooState['sequences']={},conditions:ZooState['conditions']={};
 for(const id of ids){const rng=createSeededRng(`${rngSeed}:zoo-goal:${id}`);sequences[id]=Array.from({length:3},()=>ZOO_ANIMALS[Math.floor(rng()*5)]!) as [ZooAnimal,ZooAnimal,ZooAnimal];const pair=shuffle([...ZOO_ANIMALS],rng);conditions[id]={more:pair[0]!,less:pair[1]!};}
 const s:ZooState={gameId:'zoo',rulesVersion:1,players,relationships:copy(ctx.relationships),contracts:copy(ctx.contracts),socialSignals:copy(ctx.socialSignals),day:ctx.day,matchId:ctx.matchId,rngSeed,difficulty:ctx.difficulty??'pro',m2Enabled:ctx.m2Enabled??false,profileSnapshot:copy(ctx.profileSnapshot??{}),...(ctx.modifier?{modifier:copy(ctx.modifier)}:{}),round:1,status:'BIDDING',turn:players.find(p=>p.isHuman)?.id??ids[0]!,board:Array<null>(25).fill(null),sequences,conditions,budgets:chefResourceMap(players,30,2),groups:zooGroups(rngSeed,1),bids:{},totals:{A:0,B:0},groupCounts:{A:0,B:0},winnerGroup:null,placerId:null,placements:[],peeks:{},burnRounds:{},history:[],commands:[]};
 return prepareNpcs?prepareZooNpcs(s):s;
}
export function lockZooBid(s:ZooState,id:string,bid:ZooBid):ZooState {
 person(s,id);if(s.status!=='BIDDING'||s.bids[id]||!group(bid?.group)||!int(bid.amount,0,s.budgets[id]!))throw Error('每席本轮仅可提交一次合法暗标。');
 const next=copy(s);next.bids[id]={...bid};next.budgets[id]!-=bid.amount;next.commands.push({kind:'BID',actorId:id,bid:{...bid}});return next;
}
export function resolveZooAuction(s:ZooState):ZooState {
 if(s.status!=='BIDDING'||Object.keys(s.bids).length!==s.players.length)throw Error('所有暗标封存后才能核价。');
 const totals={A:0,B:0},counts={A:0,B:0};for(const bid of Object.values(s.bids)){totals[bid.group]+=bid.amount;counts[bid.group]++;}
 const order=s.players.map(p=>p.id),rotated=[...order.slice((s.round-1)%order.length),...order.slice(0,(s.round-1)%order.length)];
 // Empty groups never win. Equal nonempty group totals prefer the public rotating first seat's group.
 const winnerGroup:ZooGroup=!counts.A?'B':!counts.B?'A':totals.A<totals.B?'A':totals.B<totals.A?'B':s.bids[rotated[0]!]!.group;
 const candidates=rotated.filter(id=>s.bids[id]!.group===winnerGroup),highest=Math.max(...candidates.map(id=>s.bids[id]!.amount)),placerId=candidates.find(id=>s.bids[id]!.amount===highest)!;
 return {...copy(s),totals,groupCounts:counts,winnerGroup,placerId,turn:placerId,status:'PLACING'};
}
export function submitZooBid(s:ZooState,id:string,bid:ZooBid):ZooState {const next=lockZooBid(s,id,bid);return Object.keys(next.bids).length===next.players.length?resolveZooAuction(next):next;}
export function placeZooAnimal(s:ZooState,id:string,column:number):ZooState {
 if(s.status!=='PLACING'||s.placerId!==id||s.placements.length>=4||!s.winnerGroup)throw Error('尚未获得本轮摆放权。');
 const animal=s.groups[s.winnerGroup][s.placements.length]!,drop=dropZooAnimal(s.board,column,animal),next=copy(s);next.board=drop.board;next.placements.push({actorId:id,animal,column,row:drop.row});next.commands.push({kind:'PLACE',actorId:id,column});
 if(next.placements.length===4){const before=[...s.board];for(const p of s.placements)before[p.row*5+p.column]=null;
  const ownLineGains=Object.fromEntries(s.players.map(p=>[p.id,zooScore(next.board,s.sequences[p.id]!,s.conditions[p.id]!)-zooScore(before,s.sequences[p.id]!,s.conditions[p.id]!)]));
  next.history.push({round:s.round,groups:copy(s.groups),bids:copy(s.bids),totals:{...s.totals},counts:{...s.groupCounts},winnerGroup:s.winnerGroup,placerId:id,placements:copy(next.placements),budgets:{...next.budgets},ownLineGains});
  next.status=s.round===5?'FINISHED':'ROUND_RESULT';
  if(next.loopholes)next.loopholes={version:1,uses:next.loopholes.uses.map(u=>u.round===s.round?{...u,fulfilled:true,benefit:u.humanId===id&&s.bids[id]!.amount<=2&&s.groupCounts[s.winnerGroup!]<s.players.length&&s.totals[s.winnerGroup!]<=s.totals[s.winnerGroup==='A'?'B':'A']&&ownLineGains[id]!>0}:u)};
 }
 return next;
}
export function advanceZooRound(s:ZooState,prepareNpcs=true):ZooState {
 if(s.status!=='ROUND_RESULT')throw Error('本轮尚未完成四块落盘。');const next:ZooState={...copy(s),round:s.round+1,status:'BIDDING',turn:s.players.find(p=>p.isHuman)?.id??s.players[0]!.id,groups:zooGroups(s.rngSeed,s.round+1),bids:{},totals:{A:0,B:0},groupCounts:{A:0,B:0},winnerGroup:null,placerId:null,placements:[],commands:[...s.commands,{kind:'ADVANCE'}]};return prepareNpcs?prepareZooNpcs(next):next;
}
export function canPeekZoo(s:ZooState,id:string,targetId:string):boolean{return s.status==='BIDDING'&&id!==targetId&&!s.bids[id]&&!!s.bids[targetId]&&!!person(s,id).pieces.length&&!s.modifier?.disablePieceBurn&&!s.burnRounds[id]?.includes(s.round);}
export function burnZooPeek(s:ZooState,id:string,targetId:string):ZooState {if(!canPeekZoo(s,id,targetId))throw Error('当前不能窥组，未消耗匹斯。');const next=copy(s);next.players=next.players.map(p=>p.id===id?{...p,pieces:p.pieces.slice(1)}:p);next.peeks[id]={round:s.round,targetId,group:s.bids[targetId]!.group};next.burnRounds[id]=[...(s.burnRounds[id]??[]),s.round];next.commands.push({kind:'PEEK',actorId:id,targetId});return next;}
export function planZooAmbush(s:ZooState,id:string):ZooState {if(s.status!=='BIDDING'||s.bids[id]||!person(s,id).isHuman||s.loopholes?.uses.some(u=>u.round===s.round))throw Error('封存前每轮可登记一次冷门潜伏。');return {...copy(s),loopholes:{version:1,uses:[...(s.loopholes?.uses??[]),{gameId:'zoo',round:s.round,humanId:id,accepted:true}]},commands:[...s.commands,{kind:'PLAN',actorId:id}]};}
const publicRound=(h:ZooRound)=>({round:h.round,groups:copy(h.groups),totals:{...h.totals},counts:{...h.counts},winnerGroup:h.winnerGroup,placerId:h.placerId,placements:copy(h.placements)});
/** Only this seat's private objective/budget; other seats expose the first target animal only. */
export function buildZooObservation(s:ZooState,id:string){const self=person(s,id),peek=s.peeks[id];return {actor:copy(self),actorId:id,round:s.round,status:s.status,difficulty:s.difficulty??'pro',board:[...s.board],groups:copy(s.groups),sequence:[...s.sequences[id]!] as [ZooAnimal,ZooAnimal,ZooAnimal],condition:{...s.conditions[id]!},budget:s.budgets[id]!,actors:s.players.map(p=>({id:p.id,name:p.name,first:s.sequences[p.id]![0]})),history:s.history.map(publicRound),ownBids:s.history.map(h=>({round:h.round,...h.bids[id]!})),ownBid:s.bids[id]?{...s.bids[id]!}:null,placements:copy(s.placements),winnerGroup:s.winnerGroup,placerId:s.placerId,peek:peek?.round===s.round?{...peek}:null};}
export type ZooObservation=ReturnType<typeof buildZooObservation>;
export function chooseZooBidLegacyV40(o:ZooObservation,rng:RandomSource):ZooBid {
 const policy=mentalPolicy(o.actor,{gameId:'zoo',round:o.round});
 if(o.difficulty==='rookie')return {group:rng()<.5?'A':'B',amount:policy?.collapse==='ALL_IN'?o.budget:policy?.collapse==='FOLLOW'?0:Math.min(o.budget,Math.floor(rng()*7))};
 const interest=(g:ZooGroup)=>o.groups[g].filter(a=>o.sequence.includes(a)).length;
 const crowded=(g:ZooGroup)=>o.actors.filter(p=>p.id!==o.actorId&&o.groups[g].includes(p.first)).length;
 const recent=(g:ZooGroup)=>o.history.slice(-2).reduce((n,h)=>n+h.counts[g],0);
 const scores=(['A','B'] as const).map(g=>({g,value:interest(g)*2-crowded(g)*(o.difficulty==='god'?1.4:.7)-recent(g)*.2+rng()})).sort((a,b)=>b.value-a.value);
 let amount=Math.max(0,Math.min(o.budget,Math.floor(o.budget/(6-o.round))+(interest(scores[0]!.g)>2?1:-1)));
 if(policy?.collapse==='ALL_IN')amount=o.budget;else if(policy?.collapse==='FOLLOW')amount=0;
 return {group:scores[0]!.g,amount};
}
export function chooseZooColumnLegacyV40(o:ZooObservation,rng:RandomSource):number {
 if(!o.winnerGroup)throw Error('本轮尚未确定摆放组。');const animal=o.groups[o.winnerGroup][o.placements.length]!;
 const options=Array.from({length:5},(_,c)=>c).filter(c=>zooColumnHeight(o.board,c)<5),score=(board:(ZooAnimal|null)[])=>zooScore(board,o.sequence,o.condition);
 const ranked=options.map(c=>{const after=dropZooAnimal(o.board,c,animal).board;let value=score(after)*10;
  if(o.difficulty!=='rookie')value+=after.reduce((n,a,i)=>n+(a===o.sequence[0]&&i>=15?1:0),0)*.3;
  if(o.difficulty==='god'&&o.placements.length<3){const next=o.groups[o.winnerGroup!][o.placements.length+1]!;value+=Math.max(...options.filter(d=>zooColumnHeight(after,d)<5).map(d=>score(dropZooAnimal(after,d,next).board)))*3;}
  return {c,value:value+rng()*(o.difficulty==='rookie'?20:.6)};});ranked.sort((a,b)=>b.value-a.value);return ranked[0]!.c;
}
export function prepareZooNpcs(s:ZooState):ZooState {let next=s;for(const p of s.players.filter(p=>!p.isHuman&&!s.bids[p.id]))next=lockZooBid(next,p.id,chooseZooBid(buildZooObservation(next,p.id),createSeededRng(`${s.rngSeed}:zoo-bid:${s.round}:${p.id}`)));return Object.keys(next.bids).length===next.players.length?resolveZooAuction(next):next;}
export function getZooPublicView(s:ZooState,id='human'){const o=buildZooObservation(s,id);return {gameId:s.gameId,round:s.round,status:s.status,turn:s.turn,board:o.board,groups:o.groups,ownSequence:o.sequence,ownCondition:o.condition,ownBudget:o.budget,ownBid:o.ownBid,ownScore:zooScore(s.board,o.sequence,o.condition),ownLines:zooLines(s.board,o.sequence),actors:o.actors.map(p=>({...p,placed:s.history.filter(h=>h.placerId===p.id).length*4,score:s.status==='FINISHED'?zooScore(s.board,s.sequences[p.id]!,s.conditions[p.id]!):null})),totals:s.status==='BIDDING'?null:{...s.totals},groupCounts:s.status==='BIDDING'?null:{...s.groupCounts},placerId:o.placerId,winnerGroup:o.winnerGroup,placements:o.placements,history:o.history,peek:o.peek};}
export function getZooLedger(s:ZooState,id='human'):LedgerFrame{return {gameId:s.gameId,matchId:s.matchId,round:s.round,actors:s.players.map(p=>({id:p.id,name:p.name})),events:s.history.flatMap(h=>[{id:`${h.round}:place`,actorId:h.placerId,round:h.round,kind:'play' as const,value:4,label:'公开摆放四块动物'},...(s.players.some(p=>p.id===id)?[{id:`${h.round}:own-bid`,actorId:id,round:h.round,kind:'bid' as const,value:h.bids[id]!.amount,label:'本人已支付竞拍积分'}]:[])])};}
export function getZooResult(s:ZooState):MainMatchResult {
 if(s.status!=='FINISHED')throw Error('五轮二十块尚未落完。');const scores=Object.fromEntries(s.players.map(p=>[p.id,zooScore(s.board,s.sequences[p.id]!,s.conditions[p.id]!)])),rankingIds=[...s.players].sort((a,b)=>scores[b.id]!-scores[a.id]!||a.codename.localeCompare(b.codename)).map(p=>p.id),human=s.players.find(p=>p.isHuman)?.id??'';
 return {gameId:s.gameId,matchId:s.matchId,rankingIds,winnerIds:[rankingIds[0]!],loserId:rankingIds.at(-1)!,detainedPlayerId:rankingIds.at(-2),pieceRewards:{},breaches:[],playerStatsDelta:{bluffsAttempted:0,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:s.burnRounds[human]?.length??0},profileDelta:{zooRounds:s.history.length,zooBids:s.history.filter(h=>h.bids[human]).length,zooBidSpent:s.history.reduce((n,h)=>n+(h.bids[human]?.amount??0),0),zooPlacements:s.history.filter(h=>h.placerId===human).length*4,zooLines:human?zooLines(s.board,s.sequences[human]!).length:0,zooPeeks:s.burnRounds[human]?.length??0},summaryLog:s.history.map(h=>`第${h.round}轮：A总价${h.totals.A}，B总价${h.totals.B}；${h.winnerGroup}组胜出，${person(s,h.placerId).name}摆放4块。`)};
}
export function getZooRecap(runtime:PluginRuntimeSnapshot,_players:readonly Player[],viewer='human'):RoundRecap|null {
 const s=runtime.state as ZooState,h=s.history.at(-1);if(!h)return null;const paid=h.bids[viewer]?.amount??0,own=highlight(viewer,person(s,viewer).name,-paid,h.budgets[viewer]??0,'竞拍积分',h.placerId===viewer),rows=s.players.map(p=>p.id===viewer?own:highlight(p.id,p.name,p.id===h.placerId?4:0,s.history.filter(r=>r.round<=h.round&&r.placerId===p.id).length*4,'摆放块',p.id===h.placerId));
 return {id:recapId(runtime,h.round),gameId:s.gameId,round:h.round,roundLabel:`第 ${h.round} 轮结算`,winnerTitle:`${person(s,h.placerId).name} 获四块摆放权`,reasonSummary:`A总价${h.totals.A} / B总价${h.totals.B}；${h.winnerGroup}组按非空低总价规则胜出，组内最高标取得摆放权`,playerDelta:own.text,highlights:prioritizeHighlights(rows,viewer,rows.length),mode:'popup',details:[`落盘：${h.placements.map(p=>`${ZOO_NAMES[p.animal]}→${p.column+1}列`).join('、')}`,`本人本轮序列得分变化 ${h.ownLineGains[viewer]??0}；其他人的预算、完整目标与条件卡继续封存。`]};
}
function verifyZooReplay(s:ZooState):boolean {let r=createZoo(s,false);if(s.commands.length>100)return false;for(const c of s.commands){if(c.kind==='BID')r=submitZooBid(r,c.actorId,c.bid);else if(c.kind==='PLACE')r=placeZooAnimal(r,c.actorId,c.column);else if(c.kind==='ADVANCE')r=advanceZooRound(r,false);else if(c.kind==='PLAN')r=planZooAmbush(r,c.actorId);else if(c.kind==='PEEK'){r.players=r.players.map(p=>({...p,pieces:[{id:'replay',source:'TRADE',glyphId:'NONE',isFlipped:false,rotation:0}]}));r=burnZooPeek(r,c.actorId,c.targetId);}else return false;}
 const fields=['round','status','turn','board','sequences','conditions','budgets','groups','bids','totals','groupCounts','winnerGroup','placerId','placements','peeks','burnRounds','history'] as const;
 const plans=(v:ZooState)=>(v.loopholes?.uses??[]).map(u=>({round:u.round,humanId:u.humanId,accepted:u.accepted,fulfilled:u.fulfilled,benefit:u.benefit}));return fields.every(k=>JSON.stringify(r[k])===JSON.stringify(s[k]))&&JSON.stringify(plans(r))===JSON.stringify(plans(s));}
export function validateZooRuntime(value:unknown,players?:readonly Player[],matchId?:string):value is ZooState {try{if(!record(value))return false;const s=value as unknown as ZooState;if(s.gameId!=='zoo'||s.rulesVersion!==1||!validM3Players(s.players,[4,6],players)||typeof s.matchId!=='string'||matchId&&s.matchId!==matchId||!int(s.day,1,100)||!int(s.rngSeed,0,0xffffffff)||!int(s.round,1,5)||!Array.isArray(s.commands)||!Array.isArray(s.history)||!Array.isArray(s.contracts)||!record(s.relationships)||!Array.isArray(s.socialSignals)||!['rookie','pro','god'].includes(s.difficulty??'pro'))return false;return verifyZooReplay(s);}catch{return false;}}

export function chooseZooBid(o:ZooObservation,rng:RandomSource):ZooBid{return selectLegacyUtility("zoo",o,rng,brainRng=>chooseZooBidLegacyV40(o,brainRng));}

export function chooseZooColumn(o:ZooObservation,rng:RandomSource):number{return selectLegacyUtility("zoo",o,rng,brainRng=>chooseZooColumnLegacyV40(o,brainRng));}
