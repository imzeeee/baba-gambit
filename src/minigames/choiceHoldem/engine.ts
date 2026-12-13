import {chefResourceMap} from '../../season/chefModifiers';
import type {DeathMatchInitContext,PluginRuntimeSnapshot} from '../../v2/pluginTypes';
import type {Player} from '../../types/game';
import type {MinigameResult} from '../../types/minigame';
import type {LedgerFrame} from '../../v3/ledger';
import {createSeededRng,shuffle,type RandomSource} from '../../utils/rng';
import {record,validM3Players} from '../../m3/validation';
import {mentalPolicy,mentalPersonality} from '../../v3/psychology/decision';
import {highlight,recapId,prioritizeHighlights,type RoundRecap} from '../../v341/recapTypes';
import {type AiCandidate} from '../../ai/kernel';
import {chooseChoiceCfr} from '../../ai/cfr/games/choiceHoldem';
import {CHOICE_KINDS,evaluateChoiceHand,compareChoiceHands,type ChoiceKind,type ChoiceBest} from '../../v40/publicHelpers/choiceEvaluation';
export {CHOICE_KINDS,evaluateChoiceHand,compareChoiceHands,type ChoiceKind,type ChoiceBest} from '../../v40/publicHelpers/choiceEvaluation';

export const CHOICE_LABELS:Record<ChoiceKind,string>={HIGH:'高牌',PAIR:'一对',TWO_PAIR:'两对',TRIPS:'三条',STRAIGHT:'顺子',FULL_HOUSE:'葫芦',QUADS:'四条'};
export interface ChoiceDeal {initial:Record<string,number>;board:number[];split:[number,number]}
export type ChoiceBet={kind:'CHECK'|'CALL'|'FOLD'}|{kind:'RAISE';amount:number};
export interface ChoiceAction {actorId:string;street:1|2;kind:ChoiceBet['kind'];amount:number}
export interface ChoiceRound {round:number;board:number[];winnerId:string|null;foldedId?:string;hands?:Record<string,number[]>;best?:Record<string,ChoiceBest>;pot:number;carryOut:number;terminalCarryAward:string|null;contributions:Record<string,number>;actions:ChoiceAction[];delta:Record<string,number>;balances:Record<string,number>}
export interface ChoiceState {
 gameId:'choiceHoldem';rulesVersion:1;players:Player[];contracts:DeathMatchInitContext['contracts'];matchId:string;day:number;rngSeed:number;difficulty:'rookie'|'pro'|'god';modifier?:DeathMatchInitContext['modifier'];
 round:number;status:'BETTING'|'ARRANGE'|'CHOOSE'|'ROUND_RESULT'|'FINISHED';street:1|2;firstId:string;turn:string;
 deal:ChoiceDeal;offer:{open:number;hidden:number;openIndex:0|1}|null;second:Record<string,number>;selection:'OPEN'|'HIDDEN'|null;
 chips:Record<string,number>;roundStart:Record<string,number>;pot:number;carryIn:number;contributions:Record<string,number>;streetPaid:Record<string,number>;currentBet:number;checks:number;raises:number;
 peekInfo:Record<string,{round:number;kind:'INITIAL'|'OFFER';value:number}>;peekRounds:Record<string,number[]>;actions:ChoiceAction[];history:ChoiceRound[];winnerId:string|null;tiePriorityId:string;
}
const copy=<T,>(value:T):T=>structuredClone(value);
const integer=(value:unknown,min=0,max=40):value is number=>Number.isSafeInteger(value)&&Number(value)>=min&&Number(value)<=max;
const validCard=(value:unknown):value is number=>integer(value,1,5);
const other=(s:Pick<ChoiceState,'players'>,id:string)=>{const p=s.players.find(p=>p.id!==id);if(!p||!s.players.some(p=>p.id===id))throw Error('该席位不在牌桌。');return p.id;};
const map=(ids:string[],value:number)=>Object.fromEntries(ids.map(id=>[id,value]));
export const createChoiceDeck=()=>Array.from({length:5},(_,i)=>Array<number>(4).fill(i+1)).flat();
export function dealChoice(players:readonly Pick<Player,'id'>[],seed:number,round:number):ChoiceDeal {
 const deck=shuffle(createChoiceDeck(),createSeededRng(`${seed}:choice:${round}`));return {initial:Object.fromEntries(players.map((p,i)=>[p.id,deck[i]!])),board:deck.slice(2,5),split:[deck[5]!,deck[6]!]};
}
export function createChoiceHoldem(ctx:DeathMatchInitContext):ChoiceState {
 if(!validM3Players(ctx.players,2)||ctx.players.filter(p=>p.isHuman).length>1)throw Error('选择德州需要两名参赛者。');const players=copy(ctx.players).sort((a,b)=>Number(b.isHuman)-Number(a.isHuman)),ids=players.map(p=>p.id),seed=ctx.rngSeed??1;
 return {gameId:'choiceHoldem',rulesVersion:1,players,contracts:copy(ctx.contracts),matchId:ctx.matchId,day:ctx.day,rngSeed:seed,difficulty:ctx.difficulty??'pro',...(ctx.modifier?{modifier:copy(ctx.modifier)}:{}),round:1,status:'BETTING',street:1,firstId:ids[0]!,turn:ids[0]!,deal:dealChoice(players,seed,1),offer:null,second:{},selection:null,chips:chefResourceMap(players,20,2,1),roundStart:chefResourceMap(players,20),pot:2,carryIn:0,contributions:map(ids,1),streetPaid:map(ids,0),currentBet:0,checks:0,raises:0,peekInfo:{},peekRounds:{},actions:[],history:[],winnerId:null,tiePriorityId:ids[createSeededRng(`${seed}:choice-priority`)()<.5?0:1]!};
}
export const choiceAnte=(round:number)=>1+Math.floor((round-1)/3);
export function choiceLimits(s:ChoiceState,id:string){const foe=other(s,id),toCall=s.currentBet-s.streetPaid[id]!;return {toCall,maxRaise:Math.max(0,Math.min(5,s.chips[id]!-toCall,s.chips[foe]!+s.streetPaid[foe]!-s.currentBet))};}
const publicAction=(a:ChoiceAction):ChoiceAction=>({actorId:a.actorId,street:a.street,kind:a.kind,amount:a.amount});
function settle(s:ChoiceState,foldedId?:string):ChoiceState {
 const ids=s.players.map(p=>p.id),hands=foldedId?undefined:Object.fromEntries(ids.map(id=>[id,[s.deal.initial[id]!,s.second[id]!]])),best=hands?Object.fromEntries(ids.map(id=>[id,evaluateChoiceHand([...hands[id]!,...s.deal.board])])):undefined;
 const diff=best?compareChoiceHands(best[ids[0]!]!,best[ids[1]!]!):0,winner=foldedId?other(s,foldedId):diff===0?null:ids[diff>0?0:1]!,chips={...s.chips};if(winner)chips[winner]!+=s.pot;
 const terminal=s.round===8||ids.some(id=>chips[id]===0);let carry=winner?0:s.pot;const terminalCarryAward=terminal&&carry?s.tiePriorityId:null;if(terminalCarryAward){chips[terminalCarryAward]!+=carry;carry=0;}
 const champion=terminal?(chips[ids[0]!]===chips[ids[1]!] ? s.tiePriorityId:ids[chips[ids[0]!]!>chips[ids[1]!]!?0:1]!):null;
 const row:ChoiceRound={round:s.round,board:[...s.deal.board],winnerId:winner,...(foldedId?{foldedId}:{hands,best}),pot:s.pot,carryOut:carry,terminalCarryAward,contributions:{...s.contributions},actions:s.actions.map(publicAction),delta:Object.fromEntries(ids.map(id=>[id,chips[id]!-s.roundStart[id]!])),balances:{...chips}};
 return {...s,chips,pot:carry,status:terminal?'FINISHED':'ROUND_RESULT',winnerId:champion,history:[...s.history,row]};
}
function closeStreet(s:ChoiceState):ChoiceState {return s.street===1?{...s,status:'ARRANGE',turn:s.firstId}:{...settle(s)};}
export function applyChoiceBet(s:ChoiceState,id:string,action:ChoiceBet):ChoiceState {
 if(s.status!=='BETTING'||s.turn!==id)throw Error('当前不是该席位下注。');const foe=other(s,id),limit=choiceLimits(s,id),rows=(amount=0)=>[...s.actions,{actorId:id,street:s.street,kind:action.kind,amount}];
 if(action.kind==='FOLD')return settle({...s,actions:rows()},id);
 if(action.kind==='CHECK'){if(limit.toCall)throw Error('需先跟注。');const next={...s,turn:foe,checks:s.checks+1,actions:rows()};return next.checks>=2?closeStreet(next):next;}
 if(action.kind==='CALL'){if(limit.toCall<=0||limit.toCall>s.chips[id]!)throw Error('跟注额度不合法。');return closeStreet({...s,chips:{...s.chips,[id]:s.chips[id]!-limit.toCall},pot:s.pot+limit.toCall,contributions:{...s.contributions,[id]:s.contributions[id]!+limit.toCall},streetPaid:{...s.streetPaid,[id]:s.currentBet},actions:rows(limit.toCall)});}
 if(action.kind!=='RAISE'||!integer(action.amount,1,limit.maxRaise)||s.raises>=4)throw Error('加注须1至5且双方可匹配，每段最多四次。');const paid=limit.toCall+action.amount;
 return {...s,turn:foe,currentBet:s.currentBet+action.amount,raises:s.raises+1,checks:0,chips:{...s.chips,[id]:s.chips[id]!-paid},streetPaid:{...s.streetPaid,[id]:s.currentBet+action.amount},contributions:{...s.contributions,[id]:s.contributions[id]!+paid},pot:s.pot+paid,actions:rows(paid)};
}
export function arrangeChoiceCards(s:ChoiceState,id:string,openIndex:0|1):ChoiceState {
 if(s.status!=='ARRANGE'||id!==s.firstId||!integer(openIndex,0,1))throw Error('仅本手先手可摆出一明一暗。');return {...s,status:'CHOOSE',turn:other(s,id),offer:{open:s.deal.split[openIndex],hidden:s.deal.split[openIndex===0?1:0],openIndex}};
}
export function chooseChoiceCard(s:ChoiceState,id:string,selection:'OPEN'|'HIDDEN'):ChoiceState {
 if(s.status!=='CHOOSE'||id===s.firstId||s.turn!==id||!s.offer||!['OPEN','HIDDEN'].includes(selection))throw Error('仅后手可二选一，且只能选择一次。');const own=selection==='OPEN'?s.offer.open:s.offer.hidden,first=selection==='OPEN'?s.offer.hidden:s.offer.open;
 return {...s,status:'BETTING',street:2,turn:s.firstId,selection,second:{[id]:own,[s.firstId]:first},streetPaid:map(s.players.map(p=>p.id),0),currentBet:0,checks:0,raises:0};
}
export function advanceChoiceRound(s:ChoiceState):ChoiceState {
 if(s.status!=='ROUND_RESULT'||s.round>=8)throw Error('本手尚未结清，不能发下一手。');const round=s.round+1,ids=s.players.map(p=>p.id),ante=Math.min(choiceAnte(round),...ids.map(id=>s.chips[id]!));if(ante<=0)throw Error('余额归零，不能继续。');
 return {...s,round,status:'BETTING',street:1,firstId:ids[(round-1)%2]!,turn:ids[(round-1)%2]!,deal:dealChoice(s.players,s.rngSeed,round),offer:null,second:{},selection:null,roundStart:{...s.chips},chips:Object.fromEntries(ids.map(id=>[id,s.chips[id]!-ante])),carryIn:s.pot,pot:s.pot+ante*2,contributions:map(ids,ante),streetPaid:map(ids,0),currentBet:0,checks:0,raises:0,actions:[],peekInfo:{}};
}
export function canPeekChoice(s:ChoiceState,id:string):boolean {
 return s.players.some(p=>p.id===id&&p.pieces.length>0)&&!s.modifier?.disablePieceBurn&&!s.peekRounds[id]?.includes(s.round)&&(id===s.firstId&&['BETTING','ARRANGE'].includes(s.status)&&s.street===1||s.status==='CHOOSE'&&s.turn===id);
}
export function burnChoicePeek(s:ChoiceState,id:string):ChoiceState {
 if(!canPeekChoice(s,id))throw Error('本手已透视、匹斯不足或分牌窗口已关闭。');const kind=id===s.firstId?'INITIAL':'OFFER',value=kind==='INITIAL'?s.deal.initial[other(s,id)]!:s.offer!.hidden;
 return {...s,players:s.players.map(p=>p.id===id?{...p,pieces:p.pieces.slice(1)}:p),peekRounds:{...s.peekRounds,[id]:[...(s.peekRounds[id]??[]),s.round]},peekInfo:{...s.peekInfo,[id]:{round:s.round,kind,value}}};
}
function publicHistory(s:ChoiceState):ChoiceRound[]{return s.history.map(h=>({round:h.round,board:[...h.board],winnerId:h.winnerId,...(h.foldedId?{foldedId:h.foldedId}:{hands:copy(h.hands!),best:copy(h.best!)}),pot:h.pot,carryOut:h.carryOut,terminalCarryAward:h.terminalCarryAward,contributions:{...h.contributions},actions:h.actions.map(publicAction),delta:{...h.delta},balances:{...h.balances}}));}
/** Only owned cards, public cards and this actor's paid receipts cross this boundary. */
export function buildChoiceObservation(s:ChoiceState,id:string){
 const p=s.players.find(p=>p.id===id);if(!p)throw Error('观察席位不存在。');const peek=s.peekInfo[id],ownCards=[s.deal.initial[id]!,...(s.second[id]!==undefined?[s.second[id]!]:[])];
 const knownBack=s.offer&&id===s.firstId?s.deal.split[1-s.offer.openIndex]!:peek?.round===s.round&&peek.kind==='OFFER'?peek.value:null;
 const publicSecond=s.offer&&s.selection&&(id===s.firstId?s.selection==='OPEN':s.selection==='HIDDEN')?s.offer.open:null,opponentKnownSecond=publicSecond??(s.selection&&(id===s.firstId||s.selection==='OPEN')?knownBack:null);
 return {actorId:id,opponentId:other(s,id),round:s.round,street:s.street,status:s.status,turn:s.turn,firstId:s.firstId,ownCards,opponentKnownSecond,publicCards:[...s.deal.board],splitCandidates:s.status==='ARRANGE'&&id===s.firstId?[...s.deal.split]:null,offer:s.offer?{open:s.offer.open,hidden:knownBack}:null,peek:peek?.round===s.round?{kind:peek.kind,value:peek.value}:null,chips:{...s.chips},pot:s.pot,limits:choiceLimits(s,id),raises:s.raises,history:publicHistory(s),personality:{...p.personality},...(p.aiBrain?{aiBrain:copy(p.aiBrain),actorName:p.name}:{}),...(p.psyche?{psyche:copy(p.psyche)}:{}),difficulty:s.difficulty};
}
export type ChoiceObservation=ReturnType<typeof buildChoiceObservation>;
function unseen(o:ChoiceObservation){const deck=createChoiceDeck();const known=[...o.ownCards,...o.publicCards,...(o.offer&&o.ownCards.length<2?[o.offer.open]:[]),...(o.splitCandidates??[])];if(o.peek?.kind==='INITIAL')known.push(o.peek.value);if(o.peek?.kind==='OFFER'&&o.ownCards.length<2)known.push(o.peek.value);if(o.ownCards.length===2&&o.opponentKnownSecond!==null)known.push(o.opponentKnownSecond);for(const n of known){const i=deck.indexOf(n);if(i>=0)deck.splice(i,1);}return deck;}
export type ChoiceDecision=ChoiceBet|{kind:'ARRANGE';openIndex:0|1}|{kind:'PICK';selection:'OPEN'|'HIDDEN'};
export function choiceUtilityCandidates(o:ChoiceObservation,rng:RandomSource):AiCandidate<ChoiceDecision>[] {
 const strength=(card:number)=>{const b=evaluateChoiceHand([...o.ownCards.slice(0,1),card,...o.publicCards]);return CHOICE_KINDS.indexOf(b.kind)*6+b.main;};
 if(o.status==='ARRANGE'){if(!o.splitCandidates)throw Error('未获授权检视候选牌。');return ([0,1]as const).map(i=>({action:{kind:'ARRANGE',openIndex:i},baseScore:10+strength(o.splitCandidates![i===0?1:0])-strength(o.splitCandidates![i]!)*.25,tags:['bluff','control'],label:'摆出明暗报价'}));}
 if(o.status==='CHOOSE'){if(!o.offer)throw Error('尚未摆牌。');const deck=unseen(o),open=strength(o.offer.open),hidden=o.offer.hidden!==null?strength(o.offer.hidden):deck.reduce((sum,c)=>sum+strength(c),0)/Math.max(1,deck.length);return [{action:{kind:'PICK',selection:'OPEN'},baseScore:5+open,tags:['defense','callBluff'],label:'接明牌核验'},{action:{kind:'PICK',selection:'HIDDEN'},baseScore:5+hidden,tags:['offense','callBluff'],label:'接暗牌反制'}];}
 const collapse=mentalPolicy({id:o.actorId,personality:o.personality,psyche:o.psyche},{gameId:'choiceHoldem',round:o.round,opponentId:o.opponentId})?.collapse;if(collapse==='FOLLOW')return [{action:{kind:o.limits.toCall?'FOLD':'CHECK'},baseScore:100,tags:['defense'],label:'情绪止损',decisive:true}];if(collapse==='ALL_IN')return [{action:o.raises<4&&o.limits.maxRaise>0?{kind:'RAISE',amount:o.limits.maxRaise}:{kind:o.limits.toCall?'CALL':'CHECK'},baseScore:100,tags:['offense'],label:'情绪抢攻',decisive:true}];
 const pool=unseen(o),samples=o.difficulty==='rookie'?10:o.difficulty==='pro'?30:72;let wins=0;for(let i=0;i<samples;i++){const deck=[...pool],draw=()=>deck.splice(Math.floor(rng()*deck.length),1)[0]!,own=o.ownCards.length===2?o.ownCards:[o.ownCards[0]!,draw()],enemyA=o.peek?.kind==='INITIAL'?o.peek.value:draw(),enemyB=o.opponentKnownSecond??draw(),cmp=compareChoiceHands(evaluateChoiceHand([...own,...o.publicCards]),evaluateChoiceHand([enemyA,enemyB,...o.publicCards]));wins+=cmp>0?1:cmp===0?.5:0;}
 const equity=wins/samples,cost=o.limits.toCall,rows:AiCandidate<ChoiceDecision>[]=[{action:{kind:'FOLD'},baseScore:5,tags:['defense'],label:'弃牌止损'}];if(!cost)rows.push({action:{kind:'CHECK'},baseScore:9+equity*7,tags:['defense','control'],label:'过牌保留选择'});else if(cost<=o.chips[o.actorId]!)rows.push({action:{kind:'CALL'},baseScore:5+(equity*o.pot-(1-equity)*cost)*3,tags:['callBluff'],label:'跟注核验'});
 if(o.raises<4)for(let amount=1;amount<=o.limits.maxRaise;amount++)rows.push({action:{kind:'RAISE',amount},baseScore:5+(equity*(o.pot+amount)-(1-equity)*(cost+amount))*3,tags:equity>=.55?['offense']:['bluff','offense'],label:equity>=.55?'加注争池':'加注施压'});return rows.map(row=>({...row,baseScore:Math.max(0,row.baseScore)}));
}
export function chooseChoiceAction(o:ChoiceObservation,rng:RandomSource=()=>.5):ChoiceBet|{kind:'ARRANGE';openIndex:0|1}|{kind:'PICK';selection:'OPEN'|'HIDDEN'} {
 if(o.aiBrain?.enabled)return chooseChoiceCfr(o,choiceUtilityCandidates(o,rng),rng);
 if(o.status==='ARRANGE'){
  const cards=o.splitCandidates;if(!cards)throw Error('未获授权检视候选牌。');if(o.difficulty==='rookie')return {kind:'ARRANGE',openIndex:rng()<.5?0:1};
  const strength=cards.map(n=>evaluateChoiceHand([...o.ownCards.slice(0,1),n,...o.publicCards])),better=compareChoiceHands(strength[0]!,strength[1]!)>=0?0:1;
  // Hide our preferred card. A strong opponent may still choose the back: this is a plan, not foresight.
  return {kind:'ARRANGE',openIndex:(o.difficulty==='god'&&rng()<.25?better:better===0?1:0) as 0|1};
 }
 if(o.status==='CHOOSE'){
  if(!o.offer)throw Error('尚未摆牌。');const visible=evaluateChoiceHand([...o.ownCards,o.offer.open,...o.publicCards]);if(o.offer.hidden!==null){const hidden=evaluateChoiceHand([...o.ownCards,o.offer.hidden,...o.publicCards]);return {kind:'PICK',selection:compareChoiceHands(hidden,visible)>0?'HIDDEN':'OPEN'};}
  if(o.difficulty==='rookie')return {kind:'PICK',selection:rng()<.5?'OPEN':'HIDDEN'};
  const deck=unseen(o),beat=deck.reduce((n,card)=>n+Number(compareChoiceHands(evaluateChoiceHand([...o.ownCards,card,...o.publicCards]),visible)>0),0)/deck.length;
  return {kind:'PICK',selection:beat+(o.difficulty==='god'?.12:0)>.5?'HIDDEN':'OPEN'};
 }
 const model={id:o.actorId,personality:o.personality,psyche:o.psyche},policy=mentalPolicy(model,{gameId:'choiceHoldem',round:o.round,opponentId:o.opponentId,leading:o.chips[o.actorId]!>o.chips[o.opponentId]!}),risk=mentalPersonality(model,{gameId:'choiceHoldem',round:o.round}).risk;
 if(policy?.collapse==='FOLLOW')return {kind:o.limits.toCall?'FOLD':'CHECK'};if(policy?.collapse==='ALL_IN')return o.limits.maxRaise>0&&o.raises<4?{kind:'RAISE',amount:o.limits.maxRaise}:{kind:o.limits.toCall?'CALL':'CHECK'};
 const pool=unseen(o),samples=o.difficulty==='rookie'?8:o.difficulty==='pro'?30:90;let wins=0;
 for(let i=0;i<samples;i++){const deck=[...pool],draw=()=>deck.splice(Math.floor(rng()*deck.length),1)[0]!;const own=o.ownCards.length===2?o.ownCards:[o.ownCards[0]!,draw()],foeInitial=o.peek?.kind==='INITIAL'?o.peek.value:draw(),foeSecond=o.opponentKnownSecond??draw();const a=evaluateChoiceHand([...own,...o.publicCards]),b=evaluateChoiceHand([foeInitial,foeSecond,...o.publicCards]),cmp=compareChoiceHands(a,b);wins+=cmp>0?1:cmp===0?.5:0;}
 const strength=wins/samples+(rng()-.5)*(o.difficulty==='rookie'?.45:o.difficulty==='pro'?.16:.04),price=o.limits.toCall/Math.max(1,o.pot+o.limits.toCall);
 if(o.limits.toCall&&strength+risk*.1<price+.06)return {kind:'FOLD'};if(o.raises<4&&o.limits.maxRaise>0&&(strength>.67||rng()<risk*.09))return {kind:'RAISE',amount:Math.min(o.limits.maxRaise,1+Math.floor(rng()*4))};return {kind:o.limits.toCall?'CALL':'CHECK'};
}
export function getPublicView(s:ChoiceState,id=s.players.find(p=>p.isHuman)?.id??s.players[0]!.id){
 const o=buildChoiceObservation(s,id),last=s.history.at(-1),shown=['ROUND_RESULT','FINISHED'].includes(s.status)&&last&&!last.foldedId;
 return {gameId:s.gameId,matchId:s.matchId,round:s.round,street:s.street,status:s.status,turn:s.turn,firstId:s.firstId,actors:s.players.map(p=>({id:p.id,name:p.name,chips:s.chips[p.id]!,pieces:p.pieces.length})),publicCards:o.publicCards,ownCards:o.ownCards,opponentCards:shown?[...last.hands![o.opponentId]!]:[o.peek?.kind==='INITIAL'?o.peek.value:null,...(s.selection!==null?[o.opponentKnownSecond]:[])],splitCandidates:o.splitCandidates,offer:o.offer,selection:s.selection,peek:o.peek,pot:s.pot,carryIn:s.carryIn,tiePriorityId:s.tiePriorityId,history:o.history};
}
export function getPublicLedger(s:ChoiceState,_viewerId?:string):LedgerFrame {
 return {gameId:s.gameId,matchId:s.matchId,round:s.round,actors:s.players.map(p=>({id:p.id,name:p.name})),events:s.history.flatMap(h=>[...h.actions.map((a,i)=>({id:`${h.round}:action:${i}`,actorId:a.actorId,round:h.round,kind:a.kind==='FOLD'?'fold' as const:a.kind==='RAISE'?'raise' as const:'bet' as const,value:a.amount,label:`第${a.street}段${a.kind==='FOLD'?'弃牌':'下注'}`})),...s.players.map(p=>({id:`${h.round}:${p.id}:balance`,actorId:p.id,round:h.round,kind:'chips' as const,value:h.balances[p.id]!,label:'结算后筹码'}))])};
}
export function getRecap(runtime:PluginRuntimeSnapshot,players:readonly Player[],viewerId='human'):RoundRecap|null {
 if(runtime.pluginId!=='choiceHoldem')return null;const s=runtime.state as ChoiceState,h=s.history?.at(-1);if(!h)return null;const name=(id:string|null)=>players.find(p=>p.id===id)?.name??'公开优先席',winner=h.winnerId??h.terminalCarryAward,rows=players.map(p=>highlight(p.id,p.name,h.delta[p.id]??0,h.balances[p.id]??0,'筹码',p.id===winner));
 let reason:string;if(h.foldedId)reason=`${name(h.foldedId)}弃牌，${name(h.winnerId)}收走 ${h.pot} 筹码底池；未摊暗牌继续封存。`;else {const ids=players.map(p=>p.id),best=h.best!;reason=h.winnerId?`${name(h.winnerId)}以${CHOICE_LABELS[best[h.winnerId]!.kind]}·${best[h.winnerId]!.main}击败${CHOICE_LABELS[best[ids.find(id=>id!==h.winnerId)!]!.kind]}，收走 ${h.pot} 筹码。`:`双方成牌完全相同，${h.carryOut||h.pot} 筹码滚存${h.terminalCarryAward?`；终手依公开优先席归${name(h.terminalCarryAward)}`:'到下一手'}。`;}
 return {id:recapId(runtime,h.round),gameId:s.gameId,round:h.round,roundLabel:`第 ${h.round} 手牌结算`,winnerTitle:winner?`${name(winner)} 赢得底池`:'本手平局 · 底池滚存',reasonSummary:reason,playerDelta:rows.find(p=>p.actorId===viewerId)?.text??'±0 筹码 → 0 筹码',highlights:prioritizeHighlights(rows,viewerId),mode:'popup',details:h.foldedId?['仅公布弃牌与底池资金，未公开牌面继续封存。']:players.map(p=>`${p.name}：私牌 ${h.hands![p.id]!.join('／')}，公共牌 ${h.board.join('／')}，${CHOICE_LABELS[h.best![p.id]!.kind]}·${h.best![p.id]!.main}。`)};
}
export function getChoiceResult(s:ChoiceState):MinigameResult {
 if(s.status!=='FINISHED'||!s.winnerId)throw Error('选择德州尚未结束。');const human=s.players.find(p=>p.isHuman),acts=human?s.history.flatMap(h=>h.actions).filter(a=>a.actorId===human.id):[];
 return {winnerIds:[s.winnerId],loserId:other(s,s.winnerId),pieceRewards:{},playerStatsDelta:{bluffsAttempted:acts.filter(a=>a.kind==='RAISE').length,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:human?s.peekRounds[human.id]?.length??0:0},profileDelta:{choiceHands:s.history.length,choiceRaises:acts.filter(a=>a.kind==='RAISE').length,choiceFolds:acts.filter(a=>a.kind==='FOLD').length,choicePeeks:human?s.peekRounds[human.id]?.length??0:0},summaryLog:s.history.map(h=>`选择德州第${h.round}手：${h.foldedId?'弃牌收池':h.winnerId?'摊牌收池':'同型滚池'}，底池${h.pot}。`)};
}
export function validateChoiceRuntime(raw:unknown,players?:readonly Player[],matchId?:string):raw is ChoiceState {
 try{return validateData(raw,players,matchId);}catch{return false;}
}
function validateData(raw:unknown,players?:readonly Player[],matchId?:string):raw is ChoiceState {
 if(!record(raw))return false;const s=raw as unknown as ChoiceState;if(s.gameId!=='choiceHoldem'||s.rulesVersion!==1||!validM3Players(s.players,2,players)||typeof s.matchId!=='string'||matchId&&s.matchId!==matchId||!integer(s.round,1,8)||!integer(s.day,1,100)||!integer(s.rngSeed,0,0xffffffff)||!['rookie','pro','god'].includes(s.difficulty)||!['BETTING','ARRANGE','CHOOSE','ROUND_RESULT','FINISHED'].includes(s.status)||![1,2].includes(s.street))return false;
 const ids=s.players.map(p=>p.id),validMap=(v:unknown,min=0)=>record(v)&&Object.keys(v).length===2&&ids.every(id=>integer(v[id],min,40));if(!validMap(s.chips)||!validMap(s.roundStart)||!validMap(s.contributions)||!validMap(s.streetPaid)||!integer(s.pot)||!integer(s.carryIn)||!integer(s.currentBet)||!integer(s.checks,0,2)||!integer(s.raises,0,4)||!ids.includes(s.turn)||s.firstId!==ids[(s.round-1)%2]||!ids.includes(s.tiePriorityId)||!record(s.peekInfo)||!record(s.peekRounds)||!Array.isArray(s.actions)||!Array.isArray(s.history)||!record(s.second)||!ids.every(id=>s.second[id]===undefined||validCard(s.second[id])))return false;
 if(ids.reduce((n,id)=>n+s.chips[id]!,0)+s.pot!==Object.values(chefResourceMap(s.players,20)).reduce((a,b)=>a+b,0)||JSON.stringify(s.deal)!==JSON.stringify(dealChoice(s.players,s.rngSeed,s.round)))return false;
 if(s.offer!==null&&(!record(s.offer)||!integer(s.offer.openIndex,0,1)||s.offer.open!==s.deal.split[s.offer.openIndex]||s.offer.hidden!==s.deal.split[1-s.offer.openIndex]))return false;
 if(s.selection!==null&&!['OPEN','HIDDEN'].includes(s.selection)||s.selection&&(!s.offer||s.second[other(s,s.firstId)]!==(s.selection==='OPEN'?s.offer.open:s.offer.hidden)||s.second[s.firstId]!==(s.selection==='OPEN'?s.offer.hidden:s.offer.open)))return false;
 if(['ARRANGE','CHOOSE'].includes(s.status)&&s.street!==1||s.status==='CHOOSE'&&!s.offer||s.street===2&&!s.selection||s.status==='ARRANGE'&&s.offer)return false;
 const settled=s.status==='ROUND_RESULT'||s.status==='FINISHED';if(s.history.length!==(settled?s.round:s.round-1)||s.status==='ROUND_RESULT'&&s.round>=8||s.status==='FINISHED'&&(!ids.includes(s.winnerId??'')||s.pot!==0)||s.status!=='FINISHED'&&s.winnerId!==null)return false;
 const validAction=(a:unknown)=>record(a)&&ids.includes(String(a.actorId))&&[1,2].includes(Number(a.street))&&['CHECK','CALL','FOLD','RAISE'].includes(String(a.kind))&&integer(a.amount);
 if(!s.actions.every(validAction))return false;
 let balances=chefResourceMap(s.players,20),carry=0;for(let i=0;i<s.history.length;i++){const h=s.history[i]!;if(!record(h)||h.round!==i+1||JSON.stringify(h.board)!==JSON.stringify(dealChoice(s.players,s.rngSeed,h.round).board)||!validMap(h.contributions)||!validMap(h.balances)||!record(h.delta)||!ids.every(id=>integer(h.delta[id],-40,40))||!integer(h.pot,0,40)||h.pot!==carry+ids.reduce((n,id)=>n+h.contributions[id]!,0)||!integer(h.carryOut)||!Array.isArray(h.actions)||!h.actions.every(validAction)||h.winnerId!==null&&!ids.includes(h.winnerId)||h.terminalCarryAward!==null&&!ids.includes(h.terminalCarryAward))return false;
  if(h.foldedId){if(!ids.includes(h.foldedId)||h.hands||h.best||h.winnerId!==other(s,h.foldedId))return false;}else {if(!record(h.hands)||!record(h.best)||!ids.every(id=>Array.isArray(h.hands![id])&&h.hands![id]!.length===2&&h.hands![id]![0]===dealChoice(s.players,s.rngSeed,h.round).initial[id]&&JSON.stringify(h.best![id])===JSON.stringify(evaluateChoiceHand([...h.hands![id]!,...h.board]))))return false;const secondCards=ids.map(id=>h.hands![id]![1]).sort(),expected=[...dealChoice(s.players,s.rngSeed,h.round).split].sort();if(JSON.stringify(secondCards)!==JSON.stringify(expected))return false;const diff=compareChoiceHands(h.best[ids[0]!]!,h.best[ids[1]!]!);if(h.winnerId!==(diff===0?null:ids[diff>0?0:1]))return false;}
  const awarded=h.winnerId??h.terminalCarryAward;for(const id of ids){const expected=balances[id]!-h.contributions[id]!+(id===awarded?h.pot:0);if(expected!==h.balances[id]||h.delta[id]!==expected-balances[id]!)return false;}if(h.carryOut!==(awarded?0:h.pot))return false;balances={...h.balances};carry=h.carryOut;
 }
 for(const id of ids){if(settled?s.chips[id]!==balances[id]:s.chips[id]!==balances[id]!-s.contributions[id]!)return false;}
 if(!Object.entries(s.peekRounds).every(([id,rs])=>ids.includes(id)&&Array.isArray(rs)&&new Set(rs).size===rs.length&&rs.every(r=>integer(r,1,s.round)))||!Object.entries(s.peekInfo).every(([id,p])=>ids.includes(id)&&record(p)&&p.round===s.round&&['INITIAL','OFFER'].includes(p.kind)&&s.peekRounds[id]?.includes(s.round)&&p.value===(p.kind==='INITIAL'?s.deal.initial[other(s,id)]:s.offer?.hidden)))return false;
 if(s.status==='FINISHED'){const expected=s.chips[ids[0]!]===s.chips[ids[1]!] ? s.tiePriorityId:ids[s.chips[ids[0]!]!>s.chips[ids[1]!]!?0:1]!;if(expected!==s.winnerId)return false;}
 return validateActionReplay(s);
}
/** Re-run only submitted public decisions; no AI invocation or new random draw occurs. */
function validateActionReplay(s:ChoiceState):boolean {
 let replay=createChoiceHoldem({players:s.players,contracts:s.contracts,day:s.day,matchId:s.matchId,rngSeed:s.rngSeed,difficulty:s.difficulty,modifier:s.modifier});
 const secondFor=(row:ChoiceRound)=>row.foldedId?undefined:Object.fromEntries(s.players.map(p=>[p.id,row.hands![p.id]![1]!]));
 const arrange=(r:ChoiceState,second:Record<string,number>|undefined,openIndex:0|1=0,selection?:"OPEN"|"HIDDEN"|null)=>{const stage=arrangeChoiceCards(r,r.firstId,openIndex),follower=stage.turn;return chooseChoiceCard(stage,follower,selection??(second?.[follower]===stage.offer!.hidden?'HIDDEN':'OPEN'));};
 for(const row of s.history){
  for(const a of row.actions){if(replay.status==='ARRANGE')replay=arrange(replay,secondFor(row));if(replay.street!==a.street||replay.turn!==a.actorId)return false;replay=applyChoiceBet(replay,a.actorId,a.kind==='RAISE'?{kind:a.kind,amount:a.amount-choiceLimits(replay,a.actorId).toCall}:{kind:a.kind});if(JSON.stringify(replay.actions.at(-1))!==JSON.stringify(a))return false;}
  if(!['ROUND_RESULT','FINISHED'].includes(replay.status))return false;const actual=replay.history.at(-1)!;
  for(const field of ['round','board','winnerId','foldedId','hands','best','pot','carryOut','terminalCarryAward','contributions','delta','balances'] as const)if(JSON.stringify(actual[field])!==JSON.stringify(row[field]))return false;
  if(row.round===s.round)break;if(replay.status==='FINISHED')return false;replay=advanceChoiceRound(replay);
 }
 if(s.history.length===s.round-1){
  for(const a of s.actions){if(replay.status==='ARRANGE')replay=arrange(replay,s.second,s.offer?.openIndex??0,s.selection);if(replay.street!==a.street||replay.turn!==a.actorId)return false;replay=applyChoiceBet(replay,a.actorId,a.kind==='RAISE'?{kind:a.kind,amount:a.amount-choiceLimits(replay,a.actorId).toCall}:{kind:a.kind});if(JSON.stringify(replay.actions.at(-1))!==JSON.stringify(a))return false;}
  if(replay.status==='ARRANGE'&&s.offer){replay=arrangeChoiceCards(replay,replay.firstId,s.offer.openIndex);if(s.selection)replay=chooseChoiceCard(replay,replay.turn,s.selection);}
 }
 // The arrangement history does not disclose orientation; current orientation remains private and is checked separately.
 for(const field of ['round','status','street','firstId','turn','chips','roundStart','pot','carryIn','contributions','streetPaid','currentBet','checks','raises','winnerId','tiePriorityId'] as const)if(JSON.stringify(replay[field])!==JSON.stringify(s[field]))return false;
 if(s.history.length===s.round-1)for(const field of ['offer','second','selection'] as const)if(JSON.stringify(replay[field])!==JSON.stringify(s[field]))return false;
 return true;
}
