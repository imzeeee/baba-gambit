import {chefResourceMap} from '../../season/chefModifiers';
import {selectLegacyUtility} from '../../ai/kernel/legacy';
import {chooseCfrDouble} from '../../ai/cfr/games/doubleSidedPoker';
import type {DeathMatchInitContext,PluginRuntimeSnapshot} from '../../v2/pluginTypes';
import type {Player} from '../../types/game';
import type {MinigameResult} from '../../types/minigame';
import type {LedgerFrame} from '../../v3/ledger';
import type {WithLoopholes} from '../../v3/intrigue/loopholeTypes';
import {createSeededRng,shuffle,type RandomSource} from '../../utils/rng';
import {record,validM3Players} from '../../m3/validation';
import {mentalPolicy,mentalPersonality} from '../../v3/psychology/decision';
import {highlight,prioritizeHighlights,recapId,type RoundRecap} from '../../v341/recapTypes';

export type DoubleFace='FRONT'|'BACK';
export interface DoubleCard {front:number;back:number}
export type DoubleBet={kind:'CHECK'|'CALL'|'FOLD'|'DOUBLE'}|{kind:'RAISE';amount:number};
export interface DoubleAction {actorId:string;kind:DoubleBet['kind'];amount:number}
export interface DoubleRound {round:number;face:DoubleFace;fronts:Record<string,number>;shownBacks:Record<string,number>;winnerId:string|null;foldedId?:string;claimantId:string|null;doubleSuccess:boolean|null;pot:number;bonus:number;penalty:number;actions:DoubleAction[];delta:Record<string,number>;balances:Record<string,number>;summary:string}
export type DoubleCommand={kind:'FACE';actorId:string;face:DoubleFace}|{kind:'BET';actorId:string;bet:DoubleBet}|{kind:'PEEK';actorId:string}|{kind:'TRAP';actorId:string}|{kind:'NEXT'};
export interface DoubleState extends WithLoopholes {
 gameId:'doubleSidedPoker';rulesVersion:1;players:Player[];contracts:DeathMatchInitContext['contracts'];matchId:string;day:number;rngSeed:number;difficulty:'rookie'|'pro'|'god';modifier?:DeathMatchInitContext['modifier'];
 round:number;status:'SELECT_FACE'|'BETTING'|'ROUND_RESULT'|'FINISHED';firstId:string;turn:string;face:DoubleFace|null;cards:Record<string,DoubleCard>;
 chips:Record<string,number>;roundStart:Record<string,number>;contributions:Record<string,number>;paid:Record<string,number>;pot:number;currentBet:number;checks:number;raises:number;claimantId:string|null;
 peeks:Record<string,{round:number;value:number}>;peekRounds:Record<string,number[]>;actions:DoubleAction[];history:DoubleRound[];commands:DoubleCommand[];winnerId:string|null;tiePriorityId:string;
}
const clone=<T,>(v:T):T=>structuredClone(v);
const int=(v:unknown,min=0,max=60):v is number=>Number.isSafeInteger(v)&&Number(v)>=min&&Number(v)<=max;
const map=(ids:string[],n:number)=>Object.fromEntries(ids.map(id=>[id,n]));
const foe=(s:Pick<DoubleState,'players'>,id:string)=>{const other=s.players.find(p=>p.id!==id);if(!other||!s.players.some(p=>p.id===id))throw Error('该席位不在牌桌。');return other.id;};
export function createDoubleDeck():DoubleCard[]{return Array.from({length:10},(_,i)=>Array.from({length:5},(_,j)=>({front:i+1,back:(i%2===0?2:1)+j*2}))).flat();}
export function dealDoubleCards(players:readonly Pick<Player,'id'>[],seed:number,round:number):Record<string,DoubleCard>{const cards=shuffle(createDoubleDeck(),createSeededRng(`${seed}:double-sided:${round}`));return Object.fromEntries(players.map((p,i)=>[p.id,cards[i]!]));}
export function compareDoubleCards(own:DoubleCard,other:DoubleCard,face:DoubleFace,claim=false):number {
 const target=face==='FRONT'?other.front:other.back;
 return claim?(own.front>target&&own.back>target?1:-1):Math.sign((face==='FRONT'?own.front:own.back)-target);
}
export function createDoubleSidedPoker(ctx:DeathMatchInitContext):DoubleState {
 if(!validM3Players(ctx.players,2)||ctx.players.filter(p=>p.isHuman).length>1)throw Error('双面扑克需要两名不同参赛者。');
 const players=clone(ctx.players).sort((a,b)=>Number(b.isHuman)-Number(a.isHuman)),ids=players.map(p=>p.id),seed=ctx.rngSeed??1,rng=createSeededRng(`${seed}:double-priority`),first=ids[rng()<.5?0:1]!;
 return {gameId:'doubleSidedPoker',rulesVersion:1,players,contracts:clone(ctx.contracts),matchId:ctx.matchId,day:ctx.day,rngSeed:seed,difficulty:ctx.difficulty??'pro',...(ctx.modifier?{modifier:clone(ctx.modifier)}:{}),round:1,status:'SELECT_FACE',firstId:first,turn:first,face:null,cards:dealDoubleCards(players,seed,1),chips:chefResourceMap(players,30,2,1),roundStart:chefResourceMap(players,30),contributions:map(ids,1),paid:map(ids,0),pot:2,currentBet:0,checks:0,raises:0,claimantId:null,peeks:{},peekRounds:{},actions:[],history:[],commands:[],winnerId:null,tiePriorityId:first};
}
export function selectDoubleFace(s:DoubleState,id:string,face:DoubleFace):DoubleState {
 if(s.status!=='SELECT_FACE'||s.turn!==id||!['FRONT','BACK'].includes(face))throw Error('仅本手先手可以宣告对决面。');
 return {...s,status:'BETTING',face,commands:[...s.commands,{kind:'FACE',actorId:id,face}]};
}
export function doubleLimits(s:DoubleState,id:string){
 const other=foe(s,id),toCall=Math.max(0,s.currentBet-s.paid[id]!),maxRaise=Math.max(0,Math.min(5,s.chips[id]!-toCall,s.chips[other]!+s.paid[other]!-s.currentBet)),doubleRaise=2*Math.max(1,s.currentBet),doubleCost=toCall+doubleRaise,finalPot=s.pot+toCall+2*doubleRaise;
 const canDouble=s.status==='BETTING'&&s.turn===id&&!s.claimantId&&s.raises<4&&doubleRaise<=Math.min(s.chips[id]!-toCall,s.chips[other]!+s.paid[other]!-s.currentBet)&&s.chips[id]!-doubleCost>=finalPot&&s.chips[other]!-doubleRaise>=10;
 return {toCall,maxRaise,doubleRaise,doubleCost,finalPot,canDouble};
}
function settle(s:DoubleState,foldedId?:string):DoubleState {
 const ids=s.players.map(p=>p.id),claim=s.claimantId,face=s.face!,doubleSuccess=claim?(foldedId?foldedId!==claim:compareDoubleCards(s.cards[claim]!,s.cards[foe(s,claim)]!,face,true)>0):null;
 const cmp=compareDoubleCards(s.cards[ids[0]!]!,s.cards[ids[1]!]!,face),winner=foldedId?foe(s,foldedId):claim?(doubleSuccess?claim:foe(s,claim)):cmp===0?null:ids[cmp>0?0:1]!;
 const chips={...s.chips};if(winner)chips[winner]!+=s.pot;else for(const id of ids)chips[id]!+=s.pot/2;
 let bonus=0,penalty=0;
 if(claim){const loser=foe(s,claim);if(doubleSuccess){bonus=10;if(chips[loser]!<bonus)throw Error('赏金准备金不足，不能清算。');chips[claim]!+=bonus;chips[loser]!-=bonus;}else{penalty=s.pot;if(chips[claim]!<penalty)throw Error('双倍底池准备金不足，不能清算。');chips[loser]!+=penalty;chips[claim]!-=penalty;}}
 const backs:Record<string,number>={};if(!foldedId){if(face==='BACK')for(const id of ids)backs[id]=s.cards[id]!.back;if(claim)backs[claim]=s.cards[claim]!.back;}
 const label=(id:string)=>s.players.find(p=>p.id===id)!.name;
 const summary=foldedId?`${label(foldedId)}弃牌，${label(winner!)}收池${s.pot}${bonus?`并获${bonus}赏金`:''}；背面未摊。`:claim?doubleSuccess?`${label(claim)}正反两数均严格大于所选面，收池${s.pot}另取10赏金。`:`${label(claim)}至少一面未胜（平局也算失败），${label(winner!)}收池${s.pot}并获等额赔款${penalty}。`:winner?`${face==='FRONT'?'正':'背'}面对决：${label(winner)}的${face==='FRONT'?s.cards[winner]!.front:s.cards[winner]!.back}更大，收池${s.pot}。`:`${face==='FRONT'?'正':'背'}面同点，双方平分${s.pot}筹码底池。`;
 const row:DoubleRound={round:s.round,face,fronts:Object.fromEntries(ids.map(id=>[id,s.cards[id]!.front])),shownBacks:backs,winnerId:winner,...(foldedId?{foldedId}:{}),claimantId:claim,doubleSuccess,pot:s.pot,bonus,penalty,actions:clone(s.actions),delta:Object.fromEntries(ids.map(id=>[id,chips[id]!-s.roundStart[id]!])),balances:{...chips},summary};
 const terminal=s.round===8||ids.some(id=>chips[id]===0),champion=terminal?(chips[ids[0]!]===chips[ids[1]!] ? s.tiePriorityId:ids[chips[ids[0]!]!>chips[ids[1]!]!?0:1]!):null;
 const loopholes=s.loopholes?{...s.loopholes,uses:s.loopholes.uses.map(u=>u.round===s.round?{...u,fulfilled:true,benefit:u.humanId===winner&&claim===u.humanId&&doubleSuccess===true&&row.delta[u.humanId]!>0}:u)}:undefined;
 return {...s,chips,pot:0,status:terminal?'FINISHED':'ROUND_RESULT',winnerId:champion,history:[...s.history,row],...(loopholes?{loopholes}:{})};
}
export function applyDoubleBet(s:DoubleState,id:string,bet:DoubleBet):DoubleState {
 if(s.status!=='BETTING'||s.turn!==id)throw Error('当前不是该席位下注。');const other=foe(s,id),limits=doubleLimits(s,id),command:DoubleCommand={kind:'BET',actorId:id,bet:clone(bet)};
 const action=(amount=0)=>[...s.actions,{actorId:id,kind:bet.kind,amount}],base={...s,commands:[...s.commands,command]};
 if(bet.kind==='FOLD'){if(s.claimantId===id)throw Error('双面宣告已锁定，不能撤回弃牌。');return settle({...base,actions:action()},id);}
 if(bet.kind==='CHECK'){if(limits.toCall||s.claimantId)throw Error('需先响应当前下注。');const next={...base,turn:other,checks:s.checks+1,actions:action()};return next.checks>=2?settle(next):next;}
 if(bet.kind==='CALL'){if(limits.toCall<=0||limits.toCall>s.chips[id]!)throw Error('当前不能跟注。');return settle({...base,chips:{...s.chips,[id]:s.chips[id]!-limits.toCall},paid:{...s.paid,[id]:s.currentBet},pot:s.pot+limits.toCall,contributions:{...s.contributions,[id]:s.contributions[id]!+limits.toCall},actions:action(limits.toCall)});}
 if(bet.kind==='DOUBLE'){
  if(!limits.canDouble)throw Error('双面下注须预留双倍底池赔款与10筹码赏金；当前不足或已有宣告。');
  return {...base,turn:other,claimantId:id,currentBet:s.currentBet+limits.doubleRaise,raises:s.raises+1,checks:0,chips:{...s.chips,[id]:s.chips[id]!-limits.doubleCost},paid:{...s.paid,[id]:s.currentBet+limits.doubleRaise},contributions:{...s.contributions,[id]:s.contributions[id]!+limits.doubleCost},pot:s.pot+limits.doubleCost,actions:action(limits.doubleCost)};
 }
 if(bet.kind!=='RAISE'||s.claimantId||s.raises>=4||!int(bet.amount,1,limits.maxRaise))throw Error('普通加注须1至5、双方可匹配且最多四次。');const paid=limits.toCall+bet.amount;
 return {...base,turn:other,currentBet:s.currentBet+bet.amount,raises:s.raises+1,checks:0,chips:{...s.chips,[id]:s.chips[id]!-paid},paid:{...s.paid,[id]:s.currentBet+bet.amount},contributions:{...s.contributions,[id]:s.contributions[id]!+paid},pot:s.pot+paid,actions:action(paid)};
}
export function advanceDoubleRound(s:DoubleState):DoubleState {
 if(s.status!=='ROUND_RESULT'||s.round>=8)throw Error('本手未结清或已终裁。');const round=s.round+1,ids=s.players.map(p=>p.id),first=foe(s,s.firstId);if(Math.min(...ids.map(id=>s.chips[id]!))<1)throw Error('余额归零，不能重新发牌。');
 return {...s,round,status:'SELECT_FACE',firstId:first,turn:first,face:null,cards:dealDoubleCards(s.players,s.rngSeed,round),roundStart:{...s.chips},chips:Object.fromEntries(ids.map(id=>[id,s.chips[id]!-1])),contributions:map(ids,1),paid:map(ids,0),pot:2,currentBet:0,checks:0,raises:0,claimantId:null,actions:[],peeks:{},commands:[...s.commands,{kind:'NEXT'}]};
}
export function canPeekDouble(s:DoubleState,id:string):boolean{return ['SELECT_FACE','BETTING'].includes(s.status)&&s.players.some(p=>p.id===id&&p.pieces.length>0)&&!s.modifier?.disablePieceBurn&&!s.peekRounds[id]?.includes(s.round);}
export function burnDoublePeek(s:DoubleState,id:string):DoubleState {
 if(!canPeekDouble(s,id))throw Error('本手已读、匹斯不足或已封盘，未扣费。');return {...s,peeks:{...s.peeks,[id]:{round:s.round,value:s.cards[foe(s,id)]!.back}},peekRounds:{...s.peekRounds,[id]:[...(s.peekRounds[id]??[]),s.round]},commands:[...s.commands,{kind:'PEEK',actorId:id}]};
}
export function planDoubleTrap(s:DoubleState,id:string):DoubleState {
 if(s.status!=='BETTING'||s.turn!==id||s.loopholes?.uses.some(u=>u.round===s.round))throw Error('只可在自己下注前登记一次。');
 return {...s,loopholes:{version:1,uses:[...(s.loopholes?.uses??[]),{gameId:s.gameId,round:s.round,humanId:id}]},commands:[...s.commands,{kind:'TRAP',actorId:id}]};
}
/** The observer never reads the opponent back unless this actor has a paid receipt. */
export function buildDoubleObservation(s:DoubleState,id:string){
 const p=s.players.find(p=>p.id===id);if(!p)throw Error('观察席位不存在。');const other=foe(s,id),peek=s.peeks[id];
 return {actorId:id,opponentId:other,round:s.round,status:s.status,turn:s.turn,firstId:s.firstId,face:s.face,own:{...s.cards[id]!},opponentFront:s.cards[other]!.front,opponentBack:peek?.round===s.round?peek.value:null,chips:{...s.chips},pot:s.pot,claimantId:s.claimantId,limits:doubleLimits(s,id),raises:s.raises,history:s.history.map(h=>clone(h)),personality:{...p.personality},...(p.aiBrain?{aiBrain:clone(p.aiBrain)}:{}),...(p.psyche?{psyche:clone(p.psyche)}:{}),difficulty:s.difficulty};
}
export type DoubleObservation=ReturnType<typeof buildDoubleObservation>;
export function chooseDoubleActionLegacyV40(o:DoubleObservation,rng:RandomSource=()=>.5):DoubleBet|{kind:'FACE';face:DoubleFace}{
 const backs=o.opponentBack!==null?[o.opponentBack]:Array.from({length:5},(_,i)=>(o.opponentFront%2===0?1:2)+i*2),average=(values:number[])=>values.reduce((a,b)=>a+b,0)/values.length;
 const normal=(face:DoubleFace)=>average(backs.map(back=>{const d=(face==='FRONT'?o.own.front:o.own.back)-(face==='FRONT'?o.opponentFront:back);return d>0?1:d===0?.5:0;}));
 if(o.status==='SELECT_FACE')return {kind:'FACE',face:o.difficulty==='rookie'?(rng()<.5?'FRONT':'BACK'):normal('FRONT')>=normal('BACK')?'FRONT':'BACK'};
 const actor={id:o.actorId,personality:o.personality,psyche:o.psyche},policy=mentalPolicy(actor,{gameId:'doubleSidedPoker',round:o.round,opponentId:o.opponentId}),risk=mentalPersonality(actor,{gameId:'doubleSidedPoker',round:o.round}).risk;
 let win=normal(o.face!);if(o.claimantId&&o.claimantId!==o.actorId)win=average(backs.map(back=>{const selected=o.face==='FRONT'?o.own.front:o.own.back;return o.opponentFront>selected&&back>selected?0:1;}));
 const noise=o.difficulty==='rookie'?.5:o.difficulty==='pro'?.16:.04;win=Math.max(0,Math.min(1,win+(rng()-.5)*noise));
 if(policy?.collapse==='FOLLOW')return {kind:o.limits.toCall?'FOLD':'CHECK'};
 if(!o.claimantId&&o.limits.canDouble){const doubleWin=average(backs.map(back=>Number(o.own.front>(o.face==='FRONT'?o.opponentFront:back)&&o.own.back>(o.face==='FRONT'?o.opponentFront:back))));if(doubleWin>(o.difficulty==='god'?.72:.85)||policy?.collapse==='ALL_IN'||rng()<risk*(o.difficulty==='rookie'?.13:.055))return {kind:'DOUBLE'};}
 if(o.limits.toCall&&win<(o.claimantId?.38:o.limits.toCall/Math.max(1,o.pot+o.limits.toCall))-.02)return {kind:'FOLD'};
 if(!o.claimantId&&o.raises<4&&o.limits.maxRaise>0&&(win>.7||policy?.collapse==='ALL_IN'||rng()<risk*.12))return {kind:'RAISE',amount:Math.min(o.limits.maxRaise,policy?.collapse==='ALL_IN'?o.limits.maxRaise:1+Math.floor(rng()*4))};
 return {kind:o.limits.toCall?'CALL':'CHECK'};
}
export function getDoublePublicView(s:DoubleState,id=s.players.find(p=>p.isHuman)?.id??s.players[0]!.id){
 const o=buildDoubleObservation(s,id),last=['ROUND_RESULT','FINISHED'].includes(s.status)?s.history.at(-1):undefined;
 return {gameId:s.gameId,round:s.round,status:s.status,face:s.face,turn:s.turn,firstId:s.firstId,claimantId:s.claimantId,pot:s.pot,tiePriorityId:s.tiePriorityId,actors:s.players.map(p=>({id:p.id,name:p.name,chips:s.chips[p.id]!,front:s.cards[p.id]!.front,back:p.id===id?s.cards[id]!.back:last?.shownBacks[p.id]??o.opponentBack,own:p.id===id})),peek:o.opponentBack,history:o.history};
}
export function getDoubleLedger(s:DoubleState):LedgerFrame {return {gameId:s.gameId,matchId:s.matchId,round:s.round,actors:s.players.map(p=>({id:p.id,name:p.name})),events:s.history.flatMap(h=>[...h.actions.map((a,i)=>({id:`${h.round}:a:${i}`,actorId:a.actorId,round:h.round,kind:a.kind==='FOLD'?'fold' as const:a.kind==='RAISE'||a.kind==='DOUBLE'?'raise' as const:'bet' as const,value:a.amount,label:a.kind==='DOUBLE'?'双面下注':a.kind==='FOLD'?'弃牌':'下注'})),...s.players.map(p=>({id:`${h.round}:${p.id}:balance`,actorId:p.id,round:h.round,kind:'chips' as const,value:h.balances[p.id],label:'结算后筹码'}))])};}
export function getDoubleRecap(runtime:PluginRuntimeSnapshot,players:readonly Player[],viewerId='human'):RoundRecap|null {
 if(runtime.pluginId!=='doubleSidedPoker')return null;const s=runtime.state as DoubleState,h=s.history.at(-1);if(!h)return null;const name=(id:string)=>players.find(p=>p.id===id)?.name??id,highlights=players.map(p=>highlight(p.id,p.name,h.delta[p.id]!,h.balances[p.id]!,'筹码',p.id===h.winnerId));
 return {id:recapId(runtime,h.round),gameId:s.gameId,round:h.round,roundLabel:`第 ${h.round} 手牌结算`,winnerTitle:h.winnerId?`${name(h.winnerId)} 赢得底池`:'本手平局 · 平分底池',reasonSummary:h.summary,playerDelta:highlights.find(p=>p.actorId===viewerId)?.text??'±0 筹码 → 0 筹码',highlights:prioritizeHighlights(highlights,viewerId),mode:'popup',details:[`对决面：${h.face==='FRONT'?'正面':'背面'}；底池${h.pot}，赏金${h.bonus}，额外赔款${h.penalty}。`,...(h.foldedId?['未摊背面继续封存。']:players.map(p=>`${p.name}：正面${h.fronts[p.id]}${h.shownBacks[p.id]!==undefined?`／背面${h.shownBacks[p.id]}`:'／背面未使用，继续封存'}`))]};
}
export function getDoubleResult(s:DoubleState):MinigameResult {
 if(s.status!=='FINISHED'||!s.winnerId)throw Error('双面扑克尚未终裁。');const human=s.players.find(p=>p.isHuman)?.id??s.players[0]!.id,actions=s.history.flatMap(h=>h.actions),hands=s.history.length,doubles=s.history.filter(h=>h.claimantId===human);
 return {winnerIds:[s.winnerId],loserId:foe(s,s.winnerId),pieceRewards:{},playerStatsDelta:{bluffsAttempted:doubles.length,bluffsCaught:doubles.filter(h=>h.doubleSuccess===false).length,betrayalsCommitted:0,piecesBurned:s.peekRounds[human]?.length??0},profileDelta:{doublePokerHands:hands,doublePokerRaises:actions.filter(a=>a.actorId===human&&a.kind==='RAISE').length,doublePokerFolds:actions.filter(a=>a.actorId===human&&a.kind==='FOLD').length,doublePokerDoubleBets:doubles.length,doublePokerDoubleWins:doubles.filter(h=>h.doubleSuccess).length,doublePokerPeeks:s.peekRounds[human]?.length??0} as MinigameResult['profileDelta'],summaryLog:[`双面扑克${hands}手结清，${s.players.find(p=>p.id===s.winnerId)!.name}以${s.chips[s.winnerId]}筹码胜出。`,...s.history.slice(-3).map(h=>h.summary)]};
}
export function validateDoubleRuntime(value:unknown,players?:readonly Player[],matchId?:string):value is DoubleState {
 try{
  if(!record(value)||value.gameId!=='doubleSidedPoker'||value.rulesVersion!==1||!validM3Players(value.players,2,players)||typeof value.matchId!=='string'||matchId!==undefined&&value.matchId!==matchId||!int(value.rngSeed,0,4294967295)||!int(value.day,1,999)||!['rookie','pro','god'].includes(String(value.difficulty))||!Array.isArray(value.contracts)||!Array.isArray(value.commands)||value.commands.length>180)return false;
  const s=value as unknown as DoubleState;let replay=createDoubleSidedPoker({players:s.players,contracts:s.contracts,day:s.day,matchId:s.matchId,rngSeed:s.rngSeed,difficulty:s.difficulty,modifier:s.modifier});
  for(const c of s.commands){if(!record(c))return false;
   if(c.kind==='FACE')replay=selectDoubleFace(replay,c.actorId,c.face);
   else if(c.kind==='BET')replay=applyDoubleBet(replay,c.actorId,c.bet);
   else if(c.kind==='NEXT')replay=advanceDoubleRound(replay);
   else if(c.kind==='TRAP')replay=planDoubleTrap(replay,c.actorId);
   else if(c.kind==='PEEK'){const p=replay.players.find(p=>p.id===c.actorId);if(!p)return false;const pieces=p.pieces;if(!pieces.length)p.pieces=[{id:'replay-receipt',source:'TRADE',glyphId:'NONE',isFlipped:false,rotation:0}];replay=burnDoublePeek(replay,c.actorId);replay.players.find(p=>p.id===c.actorId)!.pieces=pieces;}
   else return false;
  }
  for(const key of ['round','status','firstId','turn','face','cards','chips','roundStart','contributions','paid','pot','currentBet','checks','raises','claimantId','peeks','peekRounds','actions','history','commands','winnerId','tiePriorityId'] as const)if(JSON.stringify(s[key])!==JSON.stringify(replay[key]))return false;
  const uses=(state:DoubleState)=>state.loopholes?.uses.map(({gameId,round,humanId,fulfilled,benefit})=>({gameId,round,humanId,fulfilled,benefit}));if(JSON.stringify(uses(s))!==JSON.stringify(uses(replay)))return false;
  return Object.values(s.chips).every(n=>int(n))&&Object.values(s.chips).reduce((a,b)=>a+b,0)+s.pot===Object.values(chefResourceMap(s.players,30)).reduce((a,b)=>a+b,0);
 }catch{return false;}
}

export function chooseDoubleAction(o:DoubleObservation,rng:RandomSource=()=>.5):DoubleBet|{kind:'FACE';face:DoubleFace}{
 const policy=mentalPolicy({id:o.actorId,personality:o.personality,psyche:o.psyche},{gameId:'doubleSidedPoker',round:o.round,opponentId:o.opponentId});
 if(o.aiBrain?.enabled&&o.difficulty!=='rookie'&&(!policy||policy.collapse==='NONE')&&o.opponentBack===null)return chooseCfrDouble(o,rng);
 return selectLegacyUtility("doubleSidedPoker",o,rng,brainRng=>chooseDoubleActionLegacyV40(o,brainRng));
}
