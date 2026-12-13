import {chefResourceMap} from '../../season/chefModifiers';
import {resolveIsmctsAction} from '../../ai/ismcts/resolve';
import {sniperIsmctsAdapter} from '../../ai/ismcts/games/sniperPoker';
import {evaluateSniperHand,compareSniperHands} from './evaluation';
export {evaluateFive,evaluateSniperHand,compareSniperHands} from './evaluation';
import {registerEngineRuntime} from '../../v2/engineRuntimeRegistry';
import type {DeathMatchInitContext} from '../../v2/pluginTypes';
import type {MinigameResult} from '../../types/minigame';
import type {Player} from '../../types/game';
import type {LedgerFrame} from '../../v3/ledger';
import {createSeededRng,shuffle,type RandomSource} from '../../utils/rng';
import {record,validM3Players} from '../../m3/validation';
import {mentalPolicy,mentalPersonality} from '../../v3/psychology/decision';
import {latestLoophole,type WithLoopholes} from '../../v3/intrigue/loopholeTypes';
import {chooseUtilityAction,type AiCandidate} from '../../ai/kernel';

export const SNIPER_KINDS=['HIGH','PAIR','TWO_PAIR','TRIPS','STRAIGHT','FULL_HOUSE','QUADS'] as const;
export type SniperKind=typeof SNIPER_KINDS[number];
export const SNIPER_LABELS:Record<SniperKind,string>={HIGH:'高牌',PAIR:'一对',TWO_PAIR:'两对',TRIPS:'三条',STRAIGHT:'顺子',FULL_HOUSE:'葫芦',QUADS:'四条'};
export interface SniperBest {kind:SniperKind;main:number;kickers:number[];cards:number[]}
export interface SniperTarget {kind:SniperKind;main:number}
export type SniperAction={kind:'CHECK'|'CALL'|'FOLD'}|{kind:'RAISE';amount:number};
export interface SniperActionRow {actorId:string;street:1|2;kind:SniperAction['kind'];amount:number}
export interface SniperRound {round:number;board:number[];hands?:Record<string,number[]>;targets?:Record<string,SniperTarget>;best?:Record<string,SniperBest>;hitIds:string[];winnerId:string|null;foldedId?:string;pot:number;contributions:Record<string,number>;actions:SniperActionRow[];lureBenefit:boolean}
export interface SniperDeal {holes:Record<string,number[]>;board:number[]}
export interface SniperState extends WithLoopholes {
 gameId:'sniperPoker';contracts:[];rulesVersion:1;matchId:string;day:number;players:Player[];difficulty:'rookie'|'pro'|'god';rngSeed:number;modifier?:DeathMatchInitContext['modifier'];
 round:number;street:1|2;status:'BETTING'|'SNIPE'|'AWAITING_REVEAL'|'ROUND_RESULT'|'FINISHED';
 deal:SniperDeal;chips:Record<string,number>;pot:number;contributions:Record<string,number>;streetPaid:Record<string,number>;currentBet:number;checks:number;raises:number;turn:string;
 targets:Record<string,SniperTarget>;peekInfo:Record<string,{round:number;targetId:string;index:0|1;value:number}>;peekRounds:Record<string,number[]>;
 actions:SniperActionRow[];history:SniperRound[];winnerId:string|null;lure:{actorId:string;target:SniperTarget}|null;tiePriorityId:string;
}
const copy=<T,>(v:T):T=>structuredClone(v);
const number=(n:unknown,min=0,max=1000):n is number=>Number.isSafeInteger(n)&&Number(n)>=min&&Number(n)<=max;
const card=(n:unknown):n is number=>number(n,1,10);
const target=(t:unknown):t is SniperTarget=>record(t)&&SNIPER_KINDS.includes(t.kind as SniperKind)&&card(t.main);
const foe=(s:Pick<SniperState,'players'>,id:string)=>s.players.find(p=>p.id!==id)!.id;
export const createSniperDeck=()=>Array.from({length:10},(_,i)=>Array(4).fill(i+1) as number[]).flat();
const rank=(b:SniperBest)=>SNIPER_KINDS.indexOf(b.kind);
export function sniperOutcome(best:Record<string,SniperBest>,targets:Record<string,SniperTarget>):{winnerId:string|null;hitIds:string[]} {
 const ids=Object.keys(best);if(ids.length!==2||!Object.values(targets).every(target))throw Error('摊牌数据无效。');
 const hitIds=ids.filter(id=>Object.values(targets).some(t=>t.kind===best[id]!.kind&&t.main===best[id]!.main)),alive=ids.filter(id=>!hitIds.includes(id));
 if(alive.length===1)return {winnerId:alive[0]!,hitIds};if(!alive.length)return {winnerId:null,hitIds};
 const diff=compareSniperHands(best[ids[0]!]!,best[ids[1]!]!);return {winnerId:diff===0?null:diff>0?ids[0]!:ids[1]!,hitIds};
}
export function dealSniper(players:readonly Pick<Player,'id'>[],seed:number,round:number):SniperDeal {
 const deck=shuffle(createSniperDeck(),createSeededRng(`${seed}:sniper:${round}`));return {holes:Object.fromEntries(players.map((p,i)=>[p.id,deck.slice(i*2,i*2+2)])),board:deck.slice(4,8)};
}
export function createSniperPoker(ctx:DeathMatchInitContext):SniperState {
 if(!validM3Players(ctx.players,2)||ctx.players.filter(p=>p.isHuman).length>1)throw Error('狙击扑克需要两名参赛者。');
 const players=copy(ctx.players).sort((a,b)=>Number(b.isHuman)-Number(a.isHuman)),ids=players.map(p=>p.id),seed=ctx.rngSeed??1,map=(n:number)=>Object.fromEntries(ids.map(id=>[id,n]));
 return {gameId:'sniperPoker',contracts:[],rulesVersion:1,matchId:ctx.matchId,day:ctx.day,players,difficulty:ctx.difficulty??'pro',rngSeed:seed,...(ctx.modifier?{modifier:copy(ctx.modifier)}:{}),round:1,street:1,status:'BETTING',deal:dealSniper(players,seed,1),chips:chefResourceMap(players,20,2,1),pot:2,contributions:map(1),streetPaid:map(0),currentBet:0,checks:0,raises:0,turn:ids[0]!,targets:{},peekInfo:{},peekRounds:{},actions:[],history:[],winnerId:null,lure:null,tiePriorityId:ids[createSeededRng(`${seed}:sniper-tie`)()<.5?0:1]!};
}
export function sniperBetLimits(s:SniperState,id:string){const other=foe(s,id),toCall=s.currentBet-s.streetPaid[id]!;return {toCall,maxRaise:Math.max(0,Math.min(5,s.chips[id]!-toCall,s.chips[other]!+s.streetPaid[other]!-s.currentBet))};}
const publicBest=(v:SniperBest):SniperBest=>({kind:v.kind,main:v.main,kickers:[...v.kickers],cards:[...v.cards]});
const publicTarget=(v:SniperTarget):SniperTarget=>({kind:v.kind,main:v.main});
const publicAction=(a:SniperActionRow):SniperActionRow=>({actorId:a.actorId,street:a.street,kind:a.kind,amount:a.amount});
const publicHistory=(s:SniperState):SniperRound[]=>s.history.map(h=>({round:h.round,board:[...h.board],...(h.hands?{hands:Object.fromEntries(s.players.map(p=>[p.id,[...h.hands![p.id]!]]))}:{}),...(h.targets?{targets:Object.fromEntries(s.players.map(p=>[p.id,publicTarget(h.targets![p.id]!)]))}:{}),...(h.best?{best:Object.fromEntries(s.players.map(p=>[p.id,publicBest(h.best![p.id]!)]))}:{}),hitIds:[...h.hitIds],winnerId:h.winnerId,...(h.foldedId?{foldedId:h.foldedId}:{}),pot:h.pot,contributions:Object.fromEntries(s.players.map(p=>[p.id,h.contributions[p.id]!])),actions:h.actions.map(publicAction),lureBenefit:h.lureBenefit}));
/** No other hole or sealed target is reached here, even when the player has paid for one card. */
export function buildSniperObservation(s:SniperState,id:string){
 const p=s.players.find(p=>p.id===id);if(!p)throw Error('观察者不在桌边。');const other=foe(s,id),peek=s.peekInfo[id];
 return {actorId:id,opponentId:other,round:s.round,street:s.street,status:s.status,turn:s.turn,ownCards:[...s.deal.holes[id]!],publicCards:s.deal.board.slice(0,s.street===1?2:4),peek:peek?.round===s.round?{index:peek.index,value:peek.value}:null,chips:{...s.chips},pot:s.pot,limits:sniperBetLimits(s,id),raises:s.raises,actions:s.actions.map(publicAction),history:publicHistory(s),personality:{...p.personality},...(p.aiBrain?{aiBrain:copy(p.aiBrain),actorName:p.name}:{}),...(p.psyche?{psyche:copy(p.psyche)}:{}),difficulty:s.difficulty,lure:s.lure?{actorId:s.lure.actorId,target:publicTarget(s.lure.target)}:null};
}
export type SniperObservation=ReturnType<typeof buildSniperObservation>;
const sniperActor=(o:SniperObservation)=>({id:o.actorId,name:o.actorName,personality:o.personality,psyche:o.psyche,aiBrain:o.aiBrain});
function possibleOpponents(o:SniperObservation){const deck=createSniperDeck();for(const n of [...o.ownCards,...o.publicCards,...(o.peek?[o.peek.value]:[])])deck.splice(deck.indexOf(n),1);return deck;}
/** Equity samples come only from the legal unseen multiset, never the dealer's hole table. */
export function sniperBetCandidates(o:SniperObservation,rng:RandomSource):AiCandidate<SniperAction>[] {
 const collapse=mentalPolicy(sniperActor(o),{gameId:'sniperPoker',round:o.round,opponentId:o.opponentId})?.collapse;
 if(collapse==='FOLLOW')return [{action:{kind:o.limits.toCall?'FOLD':'CHECK'},baseScore:100,tags:['defense'],label:'止损保留氧量',decisive:true}];
 if(collapse==='ALL_IN')return [{action:o.raises<4&&o.limits.maxRaise>0?{kind:'RAISE',amount:o.limits.maxRaise}:{kind:o.limits.toCall?'CALL':'CHECK'},baseScore:100,tags:['offense'],label:'情绪高压抢攻',decisive:true}];
 let equity=Math.min(.95,Math.max(...o.ownCards)/12+Number(o.ownCards[0]===o.ownCards[1])*.25);
 if(o.publicCards.length===4){const own=evaluateSniperHand([...o.ownCards,...o.publicCards]),deck=possibleOpponents(o),samples=o.difficulty==='rookie'?10:o.difficulty==='pro'?28:64;let wins=0;for(let i=0;i<samples;i++){const index=Math.floor(rng()*deck.length),a=o.peek?.value??deck[index]!,rest=o.peek?deck:deck.filter((_,j)=>j!==index),b=rest[Math.floor(rng()*rest.length)]!,cmp=compareSniperHands(own,evaluateSniperHand([a,b,...o.publicCards]));wins+=cmp>0?1:cmp===0?.5:0;}equity=wins/samples;}
 const rows:AiCandidate<SniperAction>[]=[{action:{kind:'FOLD'},baseScore:5,tags:['defense'],label:'弃牌止损'}],cost=o.limits.toCall;
 if(!cost)rows.push({action:{kind:'CHECK'},baseScore:8+equity*10,tags:['defense','control'],label:'过牌控池'});else if(cost<=o.chips[o.actorId]!)rows.push({action:{kind:'CALL'},baseScore:5+(equity*o.pot-(1-equity)*cost)*3,tags:['callBluff'],label:'跟注核验'});
 if(o.raises<4)for(let amount=1;amount<=o.limits.maxRaise;amount++)rows.push({action:{kind:'RAISE',amount},baseScore:5+(equity*(o.pot+amount)-(1-equity)*(cost+amount))*3+o.personality.risk*2,tags:equity>=.55?['offense']:['bluff','offense'],label:equity>=.55?'加注抢池':'施压抢池'});
 return rows.map(row=>({...row,baseScore:Math.max(0,row.baseScore)}));
}
export function chooseSniperBet(o:SniperObservation,rng:RandomSource):SniperAction {
 if(o.aiBrain?.enabled){const collapse=mentalPolicy(sniperActor(o),{gameId:'sniperPoker',round:o.round})?.collapse;
  if(collapse==='ALL_IN'||collapse==='FOLLOW')return chooseUtilityAction({gameId:'sniperPoker',actor:sniperActor(o),difficulty:o.difficulty,round:o.round},sniperBetCandidates(o,rng),rng);
  const action=resolveIsmctsAction({gameId:'sniperPoker',actor:sniperActor(o),difficulty:o.difficulty,round:o.round},o,sniperIsmctsAdapter,rng);if(action.kind==='SNIPE')throw Error('下注窗口不能锁定准星。');return action;
 }
 const actor={id:o.actorId,personality:o.personality,psyche:o.psyche},policy=mentalPolicy(actor,{gameId:'sniperPoker',round:o.round,opponentId:o.opponentId,leading:o.chips[o.actorId]!>o.chips[o.opponentId]!}),risk=mentalPersonality(actor,{gameId:'sniperPoker',round:o.round}).risk;
 if(policy?.collapse==='FOLLOW')return {kind:o.limits.toCall?'FOLD':'CHECK'};if(policy?.collapse==='ALL_IN')return o.raises<4&&o.limits.maxRaise>0?{kind:'RAISE',amount:o.limits.maxRaise}:{kind:o.limits.toCall?'CALL':'CHECK'};
 let strength=Math.max(...o.ownCards)/12+Number(o.ownCards[0]===o.ownCards[1])*.25;
 if(o.publicCards.length===4){const own=evaluateSniperHand([...o.ownCards,...o.publicCards]),deck=possibleOpponents(o),samples=o.difficulty==='rookie'?6:o.difficulty==='pro'?22:60;let win=0;
  for(let i=0;i<samples;i++){const a=Math.floor(rng()*deck.length),first=o.peek?.value??deck[a]!,remaining=o.peek?deck:deck.filter((_,j)=>j!==a),b=remaining[Math.floor(rng()*remaining.length)]!;const cmp=compareSniperHands(own,evaluateSniperHand([first,b,...o.publicCards]));win+=cmp>0?1:cmp===0?.5:0;}strength=win/samples;
 }
 const noise=(rng()-.5)*(o.difficulty==='rookie'?.55:o.difficulty==='pro'?.18:.06),pressure=o.limits.toCall/(o.pot+o.limits.toCall+1);
 if(o.limits.toCall&&strength+noise+risk*.18<pressure+.08)return {kind:'FOLD'};
 if(o.raises<4&&o.limits.maxRaise>0&&(strength+noise>.65||rng()<risk*.12))return {kind:'RAISE',amount:Math.min(o.limits.maxRaise,1+Math.floor(rng()*4))};
 return {kind:o.limits.toCall?'CALL':'CHECK'};
}
export function chooseSniperTarget(o:SniperObservation,rng:RandomSource):SniperTarget {
 if(o.publicCards.length!==4)throw Error('四张公共牌揭示后才能狙击。');
 if(o.aiBrain?.enabled){const action=resolveIsmctsAction({gameId:'sniperPoker',actor:sniperActor(o),difficulty:o.difficulty,round:o.round},o,sniperIsmctsAdapter,rng);if(action.kind!=='SNIPE')throw Error('请在准星窗口锁定牌型。');return action.target;}
 const deck=possibleOpponents(o),own=evaluateSniperHand([...o.ownCards,...o.publicCards]),counts=new Map<string,{target:SniperTarget;weight:number}>();
 const publicPressure=o.actions.filter(a=>a.actorId===o.opponentId&&a.kind==='RAISE').reduce((n,a)=>n+a.amount,0);
 const add=(a:number,b:number)=>{const best=evaluateSniperHand([a,b,...o.publicCards]),key=`${best.kind}:${best.main}`,entry=counts.get(key)??{target:{kind:best.kind,main:best.main},weight:0};entry.weight+=1+(o.difficulty==='rookie'?0:Math.min(3,publicPressure/4)*rank(best)/6);counts.set(key,entry);};
 if(o.peek)for(const n of deck)add(o.peek.value,n);else for(let i=0;i<deck.length;i++)for(let j=i+1;j<deck.length;j++)add(deck[i]!,deck[j]!);

 if(o.difficulty==='rookie'){const candidates=[...counts.values()];return candidates[Math.floor(rng()*candidates.length)]!.target;}
 const bait=o.lure?.actorId!==o.actorId?o.lure?.target:null,fooled=bait&&rng()<(o.difficulty==='god'?.24:.65);
 const ranked=[...counts.values()].map(e=>({...e,value:e.weight+(fooled&&bait?.kind===e.target.kind&&bait.main===e.target.main?deck.length*3:0)-(e.target.kind===own.kind&&e.target.main===own.main?deck.length*8:0)+rng()*(o.difficulty==='god'?1:12)})).sort((a,b)=>b.value-a.value);
 return ranked[0]!.target;
}
function closeStreet(s:SniperState):SniperState {return s.street===1?{...s,street:2,streetPaid:Object.fromEntries(s.players.map(p=>[p.id,0])),currentBet:0,raises:0,checks:0,turn:s.players[(s.round-1)%2]!.id}:{...s,status:'SNIPE',targets:{}};}
function settle(s:SniperState,foldedId?:string):SniperState {
 const ids=s.players.map(p=>p.id),best=foldedId?undefined:Object.fromEntries(ids.map(id=>[id,evaluateSniperHand([...s.deal.holes[id]!,...s.deal.board])])),out=foldedId?{winnerId:foe(s,foldedId),hitIds:[]}:sniperOutcome(best!,s.targets),chips={...s.chips};
 if(out.winnerId)chips[out.winnerId]!+=s.pot;else {if(s.pot%2)throw Error('平分底池必须为偶数。');for(const id of ids)chips[id]!+=s.pot/2;}
 const use=latestLoophole(s,'sniperPoker',s.round),opponent=use?foe(s,use.humanId):null,benefit=!!use&&!!best&&out.winnerId===use.humanId&&!out.hitIds.includes(use.humanId)&&!!opponent&&s.targets[opponent]?.kind===s.lure?.target.kind&&s.targets[opponent]?.main===s.lure?.target.main&&rank(best[use.humanId]!)<SNIPER_KINDS.indexOf(s.lure!.target.kind);
 const end=s.round===8||ids.some(id=>chips[id]===0),winnerId=end?(chips[ids[0]!]===chips[ids[1]!] ? s.tiePriorityId:chips[ids[0]!]!>chips[ids[1]!]!?ids[0]!:ids[1]!):null;
 return {...s,chips,pot:0,status:end?'FINISHED':'ROUND_RESULT',winnerId,history:[...s.history,{round:s.round,board:s.deal.board.slice(0,s.street===1?2:4),...(foldedId?{foldedId}:{hands:copy(s.deal.holes),targets:copy(s.targets),best}),hitIds:out.hitIds,winnerId:out.winnerId,pot:s.pot,contributions:{...s.contributions},actions:s.actions.map(publicAction),lureBenefit:benefit}],...(s.loopholes?{loopholes:{...s.loopholes,uses:s.loopholes.uses.map(u=>u.gameId==='sniperPoker'&&u.round===s.round?{...u,fulfilled:true,benefit}:u)}}:{})};
}
export function applySniperBet(s:SniperState,id:string,action:SniperAction):SniperState {
 if(s.status!=='BETTING'||s.turn!==id)throw Error('当前不是该席位下注。');const other=foe(s,id),limit=sniperBetLimits(s,id),row=(kind:SniperAction['kind'],n=0)=>[...s.actions,{actorId:id,street:s.street,kind,amount:n}];
 if(action.kind==='FOLD')return settle({...s,actions:row('FOLD')},id);
 if(action.kind==='CHECK'){if(limit.toCall)throw Error('需先跟注。');const next={...s,turn:other,checks:s.checks+1,actions:row('CHECK')};return next.checks>=2?closeStreet(next):next;}
 if(action.kind==='CALL'){if(limit.toCall<=0||limit.toCall>s.chips[id]!)throw Error('跟注额度不合法。');return closeStreet({...s,chips:{...s.chips,[id]:s.chips[id]!-limit.toCall},streetPaid:{...s.streetPaid,[id]:s.currentBet},contributions:{...s.contributions,[id]:s.contributions[id]!+limit.toCall},pot:s.pot+limit.toCall,actions:row('CALL',limit.toCall)});}
 if(action.kind!=='RAISE'||!number(action.amount,1,limit.maxRaise)||s.raises>=4)throw Error('加注需1–5且不超过双方可匹配余额，每段至多4次。');const pay=limit.toCall+action.amount;
 return {...s,turn:other,checks:0,raises:s.raises+1,currentBet:s.currentBet+action.amount,streetPaid:{...s.streetPaid,[id]:s.currentBet+action.amount},chips:{...s.chips,[id]:s.chips[id]!-pay},contributions:{...s.contributions,[id]:s.contributions[id]!+pay},pot:s.pot+pay,actions:row('RAISE',pay)};
}
export function lockSniperTarget(s:SniperState,id:string,t:SniperTarget):SniperState {
 if(s.status!=='SNIPE'||!s.players.some(p=>p.id===id)||s.targets[id]||!target(t))throw Error('每手只能锁定一个合法狙击目标。');const targets={...s.targets,[id]:publicTarget(t)};return {...s,targets,status:s.players.every(p=>targets[p.id])?'AWAITING_REVEAL':'SNIPE'};
}
export function resolveSniperRound(s:SniperState):SniperState {if(s.status!=='AWAITING_REVEAL')throw Error('双方需先锁定准星。');return settle(s);}
export function advanceSniperRound(s:SniperState):SniperState {
 if(s.status!=='ROUND_RESULT'||s.round>=8)throw Error('本手尚未完成。');const round=s.round+1,ids=s.players.map(p=>p.id);if(ids.some(id=>s.chips[id]!<1))throw Error('筹码已归零。');
 return {...s,round,street:1,status:'BETTING',deal:dealSniper(s.players,s.rngSeed,round),chips:Object.fromEntries(ids.map(id=>[id,s.chips[id]!-1])),pot:2,contributions:Object.fromEntries(ids.map(id=>[id,1])),streetPaid:Object.fromEntries(ids.map(id=>[id,0])),currentBet:0,checks:0,raises:0,turn:ids[(round-1)%2]!,targets:{},actions:[],lure:null,peekInfo:{}};
}
export function canPeekSniper(s:SniperState,id:string,index:0|1=0):boolean{return ['BETTING','SNIPE'].includes(s.status)&&!s.modifier?.disablePieceBurn&&!s.targets[id]&&number(index,0,1)&&!s.peekRounds[id]?.includes(s.round)&&!!s.players.find(p=>p.id===id)?.pieces.length;}
export function burnSniperPeek(s:SniperState,id:string,index:0|1=0):SniperState {
 if(!canPeekSniper(s,id,index))throw Error('已用特权、匹斯不足或窗口关闭。');const other=foe(s,id);return {...s,players:s.players.map(p=>p.id===id?{...p,pieces:p.pieces.slice(1)}:p),peekInfo:{...s.peekInfo,[id]:{round:s.round,targetId:other,index,value:s.deal.holes[other]![index]}},peekRounds:{...s.peekRounds,[id]:[...(s.peekRounds[id]??[]),s.round]}};
}
export function declareSniperLure(s:SniperState,id:string,t:SniperTarget={kind:'FULL_HOUSE',main:10}):SniperState {
 if(!['BETTING','SNIPE'].includes(s.status)||s.lure||!s.players.find(p=>p.id===id)?.isHuman||s.targets[id]||!target(t))throw Error('本手只能在封准星前公开诱狙一次。');return {...s,lure:{actorId:id,target:publicTarget(t)},loopholes:{version:1,uses:[...(s.loopholes?.uses??[]),{gameId:'sniperPoker',round:s.round,humanId:id,accepted:true}]}};
}
export function buildSniperPublicView(s:SniperState,id=s.players.find(p=>p.isHuman)?.id??s.players[0]!.id){
 const peek=s.peekInfo[id],settled=s.status==='ROUND_RESULT'||s.status==='FINISHED',last=s.history.at(-1),own=s.deal.holes[id]??[];
 return {gameId:s.gameId,matchId:s.matchId,round:s.round,street:s.street,status:s.status,turn:s.turn,pot:s.pot,actors:s.players.map(p=>({id:p.id,name:p.name,codename:p.codename,chips:s.chips[p.id]!,pieces:p.pieces.length})),publicCards:s.deal.board.slice(0,s.street===1?2:4),ownCards:[...own],opponentCards:settled&&last?.hands?[...last.hands[foe(s,id)]!]:[0,1].map(index=>peek?.round===s.round&&peek.index===index?peek.value:null),ownTarget:s.targets[id]?publicTarget(s.targets[id]!):null,opponentTarget:settled&&last?.targets?publicTarget(last.targets[foe(s,id)]!):null,peek:peek?.round===s.round?{round:peek.round,index:peek.index,value:peek.value}:null,history:publicHistory(s),lure:s.lure?{actorId:s.lure.actorId,target:publicTarget(s.lure.target)}:null,winnerId:s.winnerId};
}
export function getSniperLedger(s:SniperState,id=s.players.find(p=>p.isHuman)?.id??s.players[0]!.id):LedgerFrame {
 const v=buildSniperPublicView(s,id);return {gameId:s.gameId,matchId:s.matchId,round:s.round,actors:v.actors.map(p=>({id:p.id,name:p.name})),events:v.history.flatMap(h=>[...h.actions.map((a,i)=>({id:`${h.round}:${i}:bet`,actorId:a.actorId,round:h.round,kind:a.kind==='FOLD'?'fold' as const:a.kind==='RAISE'?'raise' as const:'bet' as const,value:a.amount,label:a.kind==='FOLD'?'弃牌':`第${a.street}段公开下注`})),...h.hitIds.map(actorId=>({id:`${h.round}:${actorId}:hit`,actorId,round:h.round,kind:'play' as const,label:'最佳牌型被精确狙中'}))])};
}
export function getSniperResult(s:SniperState):MinigameResult {
 if(s.status!=='FINISHED'||!s.winnerId)throw Error('狙击扑克尚未结束。');const human=s.players.find(p=>p.isHuman),acts=human?s.history.flatMap(h=>h.actions).filter(a=>a.actorId===human.id):[];
 return {winnerIds:[s.winnerId],loserId:foe(s,s.winnerId),pieceRewards:{},playerStatsDelta:{bluffsAttempted:s.history.filter(h=>h.lureBenefit).length,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:human?s.peekRounds[human.id]?.length??0:0},profileDelta:human?{sniperHands:s.history.length,sniperRaises:acts.filter(a=>a.kind==='RAISE').length,sniperShots:s.history.filter(h=>h.targets).length,sniperHits:s.history.filter(h=>h.hitIds.includes(foe(s,human.id))).length,sniperPeeks:s.peekRounds[human.id]?.length??0,sniperLures:s.history.filter(h=>h.lureBenefit).length}:{},summaryLog:s.history.map(h=>`狙击第${h.round}手：${h.foldedId?'弃牌收池':h.hitIds.length===2?'双方牌型作废平分':h.winnerId?'胜者收池':'同型平分'}，底池${h.pot}。`)};
}
export function validateSniperRuntime(raw:unknown,players?:readonly Player[],matchId?:string):raw is SniperState {
 try{return validateData(raw,players,matchId);}catch{return false;}
}
function validateData(raw:unknown,players?:readonly Player[],matchId?:string):raw is SniperState {
 if(!record(raw))return false;const s=raw as unknown as SniperState;if(s.gameId!=='sniperPoker'||s.rulesVersion!==1||!validM3Players(s.players,2,players)||typeof s.matchId!=='string'||matchId&&s.matchId!==matchId||!number(s.round,1,8)||!number(s.day,1,100)||!number(s.rngSeed,0,0xffffffff)||![1,2].includes(s.street)||!['BETTING','SNIPE','AWAITING_REVEAL','ROUND_RESULT','FINISHED'].includes(s.status)||!['rookie','pro','god'].includes(s.difficulty))return false;
 const ids=s.players.map(p=>p.id),map=(v:unknown,min=0)=>record(v)&&Object.keys(v).length===2&&ids.every(id=>number(v[id],min,40));
 if(!map(s.chips)||!map(s.contributions,1)||!map(s.streetPaid)||!record(s.deal)||!record(s.deal.holes)||!Array.isArray(s.deal.board)||s.deal.board.length!==4||!ids.every(id=>Array.isArray(s.deal.holes[id])&&s.deal.holes[id]!.length===2)||!number(s.pot,0,40)||Object.values(s.chips).reduce((a,b)=>a+b,0)+s.pot!==Object.values(chefResourceMap(s.players,20)).reduce((a,b)=>a+b,0)||!number(s.currentBet,0,20)||!number(s.checks,0,2)||!number(s.raises,0,4)||!ids.includes(s.turn)||!ids.includes(s.tiePriorityId)||!record(s.targets)||!record(s.peekInfo)||!record(s.peekRounds)||!Array.isArray(s.history)||!Array.isArray(s.actions))return false;
 const dealt=[...s.deal.board,...Object.values(s.deal.holes).flat()];if(!dealt.every(card)||new Set(dealt).size&&dealt.some(n=>dealt.filter(x=>x===n).length>4)||JSON.stringify(s.deal)!==JSON.stringify(dealSniper(s.players,s.rngSeed,s.round)))return false;
 if(Object.keys(s.targets).some(id=>!ids.includes(id)||!target(s.targets[id]))||s.status==='BETTING'&&Object.keys(s.targets).length||['SNIPE','AWAITING_REVEAL'].includes(s.status)&&s.street!==2||s.status==='AWAITING_REVEAL'&&!ids.every(id=>s.targets[id]))return false;
 const done=s.status==='ROUND_RESULT'||s.status==='FINISHED';if(s.history.length!==(done?s.round:s.round-1)||s.status==='ROUND_RESULT'&&s.round>=8||s.status==='FINISHED'&&!ids.includes(s.winnerId??'')||s.status!=='FINISHED'&&s.winnerId!==null)return false;
 const validAction=(a:unknown)=>record(a)&&ids.includes(String(a.actorId))&&[1,2].includes(Number(a.street))&&['CHECK','CALL','RAISE','FOLD'].includes(String(a.kind))&&number(a.amount,0,20);
 if(!s.actions.every(validAction))return false;
 const tally=chefResourceMap(s.players,20);
 for(let i=0;i<s.history.length;i++){const h=s.history[i];if(!record(h)||h.round!==i+1||!Array.isArray(h.board)||![2,4].includes(h.board.length)||!h.board.every(card)||!number(h.pot,2,40)||!record(h.contributions)||!ids.every(id=>number(h.contributions[id],1,40))||Object.values(h.contributions).reduce((a,b)=>a+b,0)!==h.pot||!Array.isArray(h.actions)||!h.actions.every(validAction)||!Array.isArray(h.hitIds)||h.hitIds.some(id=>!ids.includes(id))||h.winnerId!==null&&!ids.includes(h.winnerId))return false;
  const deal=dealSniper(s.players,s.rngSeed,h.round);if(JSON.stringify(h.board)!==JSON.stringify(deal.board.slice(0,h.board.length)))return false;
  if(h.foldedId){if(!ids.includes(h.foldedId)||h.hands||h.targets||h.best||h.winnerId!==foe(s,h.foldedId)||h.hitIds.length)return false;}
  else {if(!record(h.hands)||JSON.stringify(h.hands)!==JSON.stringify(deal.holes)||!record(h.targets)||!ids.every(id=>target(h.targets![id]))||!record(h.best))return false;const best=Object.fromEntries(ids.map(id=>[id,evaluateSniperHand([...deal.holes[id]!,...deal.board])])),out=sniperOutcome(best,h.targets);if(JSON.stringify(best)!==JSON.stringify(h.best)||out.winnerId!==h.winnerId||JSON.stringify(out.hitIds)!==JSON.stringify(h.hitIds))return false;}
  for(const id of ids){tally[id]!-=h.contributions[id]!;if(tally[id]!<0)return false;tally[id]!+=h.winnerId===id?h.pot:h.winnerId===null?h.pot/2:0;}
 }
 for(const id of ids){const expected=tally[id]!-(done?0:s.contributions[id]!);if(s.chips[id]!==expected)return false;}
 if(!Object.entries(s.peekRounds).every(([id,rs])=>ids.includes(id)&&Array.isArray(rs)&&new Set(rs).size===rs.length&&rs.every(r=>number(r,1,s.round)))||!Object.entries(s.peekInfo).every(([id,p])=>ids.includes(id)&&record(p)&&p.round===s.round&&p.targetId===foe(s,id)&&number(p.index,0,1)&&p.value===s.deal.holes[p.targetId]![p.index]&&s.peekRounds[id]?.includes(s.round)))return false;
 if(s.lure!==null&&(!record(s.lure)||!ids.includes(s.lure.actorId)||!target(s.lure.target)))return false;
 if(s.status==='FINISHED'){const expected=s.chips[ids[0]!]===s.chips[ids[1]!] ? s.tiePriorityId:s.chips[ids[0]!]!>s.chips[ids[1]!]!?ids[0]!:ids[1]!;if(s.winnerId!==expected)return false;}
 return true;
}

registerEngineRuntime('sniperPoker', {validate: (state, matchId) => validateSniperRuntime(state, undefined, matchId)});
