import {chefResourceMap} from '../../season/chefModifiers';
import {selectLegacyUtility} from '../../ai/kernel/legacy';
import {chooseCfrECard} from '../../ai/cfr/games/eCard';
import type {DeathMatchInitContext,PluginRuntimeSnapshot} from '../../v2/pluginTypes';
import type {Player} from '../../types/game';
import type {MinigameResult} from '../../types/minigame';
import type {PlayerProfile} from '../../types/meta';
import type {LedgerFrame} from '../../v3/ledger';
import {createSeededRng,shuffle,type RandomSource} from '../../utils/rng';
import {record,validM3Players} from '../../m3/validation';
import type {WithLoopholes} from '../../v3/intrigue/loopholeTypes';
import {mentalPersonality,mentalPolicy} from '../../v3/psychology/decision';
import {highlight,prioritizeHighlights,recapId,type RoundRecap} from '../../v341/recapTypes';

export type ECard='EMPEROR'|'SLAVE'|'CITIZEN';
export const E_CARD_NAMES:Record<ECard,string>={EMPEROR:'皇帝',SLAVE:'奴隶',CITIZEN:'市民'};
export type ESide='EMPEROR'|'SLAVE';
export interface ECardRow {event:number;round:number;duel:number;stake:number;cards:Record<string,ECard>;winnerId:string|null;slaveId:string;amount:number;delta:Record<string,number>;balances:Record<string,number>;summary:string}
export type ECommand={kind:'STAKE';actorId:string;amount:number}|{kind:'SELECT';actorId:string;index:number}|{kind:'PEEK';actorId:string}|{kind:'AMEND';actorId:string;index:number}|{kind:'PLAN';actorId:string}|{kind:'REVEAL'}|{kind:'ADVANCE'};
export interface ECardState extends WithLoopholes {
 gameId:'eCard';rulesVersion:1;players:Player[];contracts:DeathMatchInitContext['contracts'];matchId:string;day:number;rngSeed:number;difficulty:'rookie'|'pro'|'god';modifier?:DeathMatchInitContext['modifier'];
 round:number;duel:number;status:'STAKE'|'SELECT'|'REVEAL'|'DUEL_RESULT'|'ROUND_RESULT'|'FINISHED';turn:string;initialEmperorId:string;emperorId:string;slaveId:string;stake:number;
 hands:Record<string,ECard[]>;committed:Record<string,number|null>;chips:Record<string,number>;peekInfo:Record<string,{round:number;duel:number;isAce:boolean}>;peekKeys:string[];amendedKeys:string[];
 history:ECardRow[];commands:ECommand[];winnerId:string|null;tiePriorityId:string;
}
const clone=<T,>(v:T):T=>structuredClone(v);
const int=(v:unknown,min=0,max=40):v is number=>Number.isSafeInteger(v)&&Number(v)>=min&&Number(v)<=max;
const ids=(s:Pick<ECardState,'players'>)=>s.players.map(p=>p.id);
export function eCardOpponent(s:Pick<ECardState,'players'>,id:string):string{if(!s.players.some(p=>p.id===id))throw Error('席位不在本场。');return s.players.find(p=>p.id!==id)!.id;}
export const eCardPeekReason=(s:Pick<ECardState,'round'|'duel'>)=>`ECARD_PEEK:${s.round}:${s.duel}`;
export const eCardSide=(s:Pick<ECardState,'emperorId'>,id:string):ESide=>s.emperorId===id?'EMPEROR':'SLAVE';
export function eCardHands(players:readonly Pick<Player,'id'>[],seed:number,round:number,emperorId:string):Record<string,ECard[]>{return Object.fromEntries(players.map(p=>[p.id,shuffle<ECard>([p.id===emperorId?'EMPEROR':'SLAVE','CITIZEN','CITIZEN','CITIZEN','CITIZEN'],createSeededRng(`${seed}:ecard:hand:${round}:${p.id}`))]));}
export function createECard(ctx:DeathMatchInitContext):ECardState{
 if(!validM3Players(ctx.players,2)||ctx.players.filter(p=>p.isHuman).length>1)throw Error('E卡只允许两名不同参赛者。');
 const players=clone(ctx.players).sort((a,b)=>Number(b.isHuman)-Number(a.isHuman)),seed=ctx.rngSeed??1,initialEmperorId=players[createSeededRng(`${seed}:ecard:side`)()<.5?0:1]!.id,slaveId=players.find(p=>p.id!==initialEmperorId)!.id;
 return {gameId:'eCard',rulesVersion:1,players,contracts:clone(ctx.contracts),matchId:ctx.matchId,day:ctx.day,rngSeed:seed,difficulty:ctx.difficulty??'pro',...(ctx.modifier?{modifier:clone(ctx.modifier)}:{}),round:1,duel:1,status:'STAKE',turn:slaveId,initialEmperorId,emperorId:initialEmperorId,slaveId,stake:0,hands:eCardHands(players,seed,1,initialEmperorId),committed:Object.fromEntries(players.map(p=>[p.id,null])),chips:chefResourceMap(players,20),peekInfo:{},peekKeys:[],amendedKeys:[],history:[],commands:[],winnerId:null,tiePriorityId:players[createSeededRng(`${seed}:ecard:priority`)()<.5?0:1]!.id};
}
export const eCardStakeLimit=(s:ECardState)=>Math.min(5,s.chips[s.slaveId]!);
export function setECardStake(s:ECardState,actorId:string,amount:number):ECardState{
 if(s.status!=='STAKE'||actorId!==s.slaveId||!int(amount,1,eCardStakeLimit(s)))throw Error('只有奴隶方可在本轮开牌前押1至5筹码。');
 const turn=s.players.find(p=>!p.isHuman)?.id??s.players[0]!.id;
 return {...s,stake:amount,status:'SELECT',turn,commands:[...s.commands,{kind:'STAKE',actorId,amount}]};
}
export function selectECard(s:ECardState,actorId:string,index:number):ECardState{
 if(s.status!=='SELECT'||s.turn!==actorId||s.committed[actorId]!==null||!int(index,0,s.hands[actorId]!.length-1))throw Error('当前卡槽不可重复封牌。');
 const committed={...s.committed,[actorId]:index},opponent=eCardOpponent(s,actorId),complete=committed[opponent]!==null;
 return {...s,committed,status:complete?'REVEAL':'SELECT',turn:complete?(s.players.find(p=>p.isHuman)?.id??s.players[0]!.id):opponent,commands:[...s.commands,{kind:'SELECT',actorId,index}]};
}
/** No hidden card order is exposed: exactly one current, already sealed slot is authorized. */
export function canPeekECard(s:ECardState,id:string):boolean{
 if(!['SELECT','REVEAL'].includes(s.status)||!s.players.some(p=>p.id===id)||s.modifier?.disablePieceBurn||!s.players.find(p=>p.id===id)?.pieces.length)return false;
 return s.committed[eCardOpponent(s,id)]!==null&&!s.peekKeys.includes(`${id}:${s.round}:${s.duel}`);
}
export function burnECardPeek(s:ECardState,id:string):ECardState{
 if(!canPeekECard(s,id))throw Error('当前槽未封存、已探测、匹斯不足或禁止烧币。');
 const foe=eCardOpponent(s,id),isAce=s.hands[foe]![s.committed[foe]!]!=='CITIZEN';
 return {...s,players:s.players.map(p=>p.id===id?{...p,pieces:p.pieces.slice(1)}:p),peekInfo:{...s.peekInfo,[id]:{round:s.round,duel:s.duel,isAce}},peekKeys:[...s.peekKeys,`${id}:${s.round}:${s.duel}`],commands:[...s.commands,{kind:'PEEK',actorId:id}]};
}
export function amendECard(s:ECardState,id:string,index:number):ECardState{
 const key=`${id}:${s.round}:${s.duel}`,peek=s.peekInfo[id];
 if(s.status!=='REVEAL'||!peek||peek.round!==s.round||peek.duel!==s.duel||s.amendedKeys.includes(key)||!int(index,0,s.hands[id]!.length-1))throw Error('本槽仅允许探测后改选一次。');
 return {...s,committed:{...s.committed,[id]:index},amendedKeys:[...s.amendedKeys,key],commands:[...s.commands,{kind:'AMEND',actorId:id,index}]};
}
export function compareECards(a:ECard,b:ECard):number{if(a===b)return 0;return a==='EMPEROR'&&b==='CITIZEN'||a==='CITIZEN'&&b==='SLAVE'||a==='SLAVE'&&b==='EMPEROR'?1:-1;}
export function eCardPayout(chips:Record<string,number>,winnerId:string,loserId:string,slaveId:string,stake:number){const multiplier=winnerId===slaveId?5:1,amount=Math.min(chips[loserId]!,stake*multiplier);return {amount,multiplier,chips:{...chips,[winnerId]:chips[winnerId]!+amount,[loserId]:chips[loserId]!-amount}};}
export function revealECard(s:ECardState):ECardState{
 if(s.status!=='REVEAL'||!ids(s).every(id=>s.committed[id]!==null))throw Error('双方卡槽尚未封齐。');
 const all=ids(s),cards=Object.fromEntries(all.map(id=>[id,s.hands[id]![s.committed[id]!]!])),diff=compareECards(cards[all[0]!]!,cards[all[1]!]!),winnerId=diff?all[diff>0?0:1]!:null,loserId=winnerId?eCardOpponent(s,winnerId):null;
 const settlement=winnerId?eCardPayout(s.chips,winnerId,loserId!,s.slaveId,s.stake):{amount:0,multiplier:0,chips:{...s.chips}},chips=settlement.chips,terminal=!!winnerId&&(s.round===6||all.some(id=>chips[id]===0)),hands=Object.fromEntries(all.map(id=>[id,s.hands[id]!.filter((_c,i)=>i!==s.committed[id])]));
 const name=(id:string)=>s.players.find(p=>p.id===id)!.name,summary=winnerId?`${name(winnerId)}的${E_CARD_NAMES[cards[winnerId]!]}胜出，${winnerId===s.slaveId?'奴隶5倍':'皇帝1倍'}实收${settlement.amount}筹码${settlement.amount<s.stake*settlement.multiplier?'（输方余额封顶）':''}。`:'双方市民对消，本张筹码不转移，下一张继续。';
 let loopholes=s.loopholes;const use=loopholes?.uses.find(u=>u.gameId==='eCard'&&u.round===s.round);if(use&&winnerId)loopholes={version:1,uses:loopholes!.uses.map(u=>u===use?{...u,fulfilled:true,benefit:winnerId===use.humanId&&winnerId===s.slaveId&&s.history.filter(h=>h.round===s.round&&!h.winnerId).length>=2}:u)};
 const row:ECardRow={event:s.history.length+1,round:s.round,duel:s.duel,stake:s.stake,cards,winnerId,slaveId:s.slaveId,amount:settlement.amount,delta:Object.fromEntries(all.map(id=>[id,chips[id]!-s.chips[id]!])),balances:{...chips},summary};
 const champion=terminal?chips[all[0]!]===chips[all[1]!] ? s.tiePriorityId:all[chips[all[0]!]!>chips[all[1]!]!?0:1]!:null;
 return {...s,hands,chips,...(loopholes?{loopholes}:{}),history:[...s.history,row],status:terminal?'FINISHED':winnerId?'ROUND_RESULT':'DUEL_RESULT',winnerId:champion,commands:[...s.commands,{kind:'REVEAL'}]};
}
export function planECardTrap(s:ECardState,id:string):ECardState {
 if(!s.players.some(p=>p.id===id&&p.isHuman)||!['STAKE','SELECT'].includes(s.status)||s.duel!==1||s.loopholes?.uses.some(u=>u.round===s.round&&u.gameId==='eCard'))throw Error('每轮仅可在首张揭晓前登记一次。');
 return {...s,loopholes:{version:1,uses:[...(s.loopholes?.uses??[]),{gameId:'eCard',round:s.round,humanId:id,accepted:true}]},commands:[...s.commands,{kind:'PLAN',actorId:id}]};
}
export function advanceECard(s:ECardState):ECardState{
 if(!['DUEL_RESULT','ROUND_RESULT'].includes(s.status))throw Error('必须先结算本张或本轮。');
 if(s.status==='DUEL_RESULT'){const turn=s.players.find(p=>!p.isHuman)?.id??s.players[0]!.id;return {...s,duel:s.duel+1,status:'SELECT',turn,committed:Object.fromEntries(ids(s).map(id=>[id,null])),peekInfo:{},commands:[...s.commands,{kind:'ADVANCE'}]};}
 const round=s.round+1,emperorId=round>=4?eCardOpponent(s,s.initialEmperorId):s.initialEmperorId,slaveId=eCardOpponent(s,emperorId);
 return {...s,round,duel:1,emperorId,slaveId,stake:0,status:'STAKE',turn:slaveId,hands:eCardHands(s.players,s.rngSeed,round,emperorId),committed:Object.fromEntries(ids(s).map(id=>[id,null])),peekInfo:{},commands:[...s.commands,{kind:'ADVANCE'}]};
}
/** This object deliberately contains neither an opponent hand nor their current sealed card. */
export function buildECardObservation(s:ECardState,id:string){
 const foe=eCardOpponent(s,id),player=s.players.find(p=>p.id===id)!,last=s.peekInfo[id],peek=last?.round===s.round&&last.duel===s.duel?{isAce:last.isAce}:undefined;
 return {actorId:id,opponentId:foe,player,side:eCardSide(s,id),round:s.round,duel:s.duel,status:s.status,stake:s.stake,stakeLimit:eCardStakeLimit(s),ownHand:[...s.hands[id]!],ownSelection:s.committed[id],opponentRemaining:s.hands[id]!.length,opponentSide:eCardSide(s,foe),chips:{...s.chips},difficulty:s.difficulty,history:s.history.map(h=>clone(h)),...(peek?{peek}:{})};
}
export function chooseECardActionLegacyV40(o:ReturnType<typeof buildECardObservation>,rng:RandomSource=()=>.5):{kind:'STAKE';amount:number}|{kind:'SELECT';index:number}{
 const personality=mentalPersonality(o.player,{round:o.round,gameId:'eCard'}),policy=mentalPolicy(o.player,{round:o.round,gameId:'eCard'});
 if(o.status==='STAKE'){const risk=policy?.collapse==='ALL_IN'?1:policy?.collapse==='FOLLOW'?0:personality.risk;return {kind:'STAKE',amount:Math.min(o.stakeLimit,Math.max(1,Math.round(1+risk*3+(o.difficulty==='god'&&o.chips[o.actorId]!<15?1:0))))};}
 const ace=o.ownHand.findIndex(c=>c!=='CITIZEN'),civilian=o.ownHand.findIndex(c=>c==='CITIZEN');if(ace<0)return {kind:'SELECT',index:0};if(civilian<0)return {kind:'SELECT',index:ace};
 if(o.peek){const winWithAce=o.side==='SLAVE'?o.peek.isAce:!o.peek.isAce;return {kind:'SELECT',index:winWithAce?ace:civilian};}
 let chance=1/o.opponentRemaining;
 if(o.difficulty==='rookie')chance=o.round%2===1?(o.duel===1?.9:.05):(o.ownHand.length===1?1:.04);
 else if(o.difficulty==='pro')chance=Math.max(.12,Math.min(.8,1/o.ownHand.length+(personality.risk-.5)*.15));
 else {const decisive=o.history.filter(h=>h.winnerId&&h.round<o.round&&h.cards[o.opponentId]!=='CITIZEN'),opponentEarly=decisive.length?decisive.filter(h=>h.duel<=2).length/decisive.length:.5;chance=o.side==='SLAVE'?opponentEarly*.7+(o.duel>2?.3:0):.65-opponentEarly*.3+(o.duel>3?.2:0);chance=Math.max(.08,Math.min(.9,chance+(personality.risk-.5)*.12));}
 if(policy?.collapse==='ALL_IN')chance=.9;if(policy?.collapse==='FOLLOW')chance=.08;
 return {kind:'SELECT',index:rng()<chance?ace:civilian};
}
export function getECardPublicView(s:ECardState,viewerId='human'){
 const hasViewer=s.players.some(p=>p.id===viewerId),viewer=hasViewer?viewerId:s.players[0]!.id,foe=eCardOpponent(s,viewer),ownPeek=s.peekInfo[viewer],latest=s.history.at(-1),settled=['DUEL_RESULT','ROUND_RESULT','FINISHED'].includes(s.status);
 return {gameId:s.gameId,round:s.round,duel:s.duel,status:s.status,turn:s.turn,stake:s.stake,stakeLimit:eCardStakeLimit(s),emperorId:s.emperorId,slaveId:s.slaveId,actors:s.players.map(p=>({id:p.id,name:p.name,side:eCardSide(s,p.id),chips:s.chips[p.id]!,remaining:5-s.history.filter(h=>h.round===s.round).length,sealed:s.committed[p.id]!==null})),ownHand:hasViewer?[...s.hands[viewer]!]:[],ownSelection:hasViewer?s.committed[viewer]:null,opponentSlot:hasViewer&&ownPeek?.round===s.round&&ownPeek.duel===s.duel?(ownPeek.isAce?'王牌':'市民'):'封存',peek:hasViewer&&ownPeek?.round===s.round&&ownPeek.duel===s.duel?{isAce:ownPeek.isAce}:undefined,revealed:settled&&latest?{...latest.cards}:null,history:s.history.map(h=>clone(h)),winnerId:s.winnerId,tiePriorityId:s.tiePriorityId,opponentId:foe};
}
export function getECardLedger(s:ECardState,_viewerId='human'):LedgerFrame{return {gameId:'eCard',matchId:s.matchId,round:s.history.length+1,actors:s.players.map(p=>({id:p.id,name:p.name})),events:s.history.flatMap(h=>s.players.flatMap(p=>[{id:`${h.event}:${p.id}:play`,actorId:p.id,round:h.event,kind:'play' as const,label:`第${h.round}轮第${h.duel}张公开${E_CARD_NAMES[h.cards[p.id]!]}`},{id:`${h.event}:${p.id}:chips`,actorId:p.id,round:h.event,kind:'chips' as const,value:h.balances[p.id],label:`${h.delta[p.id]!>=0?'+':''}${h.delta[p.id]}筹码` }]))};}
export function getECardRecap(runtime:PluginRuntimeSnapshot,players:readonly Player[],viewerId='human'):RoundRecap|null{
 const s=runtime.state as ECardState,h=s?.gameId==='eCard'?s.history.at(-1):undefined;if(!h)return null;const rows=players.map(p=>highlight(p.id,p.name,h.delta[p.id]??0,h.balances[p.id]??0,'筹码',h.winnerId===p.id)),mine=rows.find(r=>r.actorId===viewerId);
 return {id:recapId(runtime,h.event),gameId:'eCard',round:h.event,roundLabel:`第${h.round}轮 · 第${h.duel}张结算`,winnerTitle:h.winnerId?`${players.find(p=>p.id===h.winnerId)?.name??h.winnerId}胜出`:'双方市民对消',reasonSummary:h.summary,playerDelta:mine?.text??'±0 筹码',highlights:prioritizeHighlights(rows,viewerId),mode:'popup',details:players.map(p=>`${p.name}亮出${E_CARD_NAMES[h.cards[p.id]!]}`)};
}
export function getECardResult(s:ECardState):MinigameResult{
 if(s.status!=='FINISHED'||!s.winnerId)throw Error('E卡尚未完成清算。');const human=s.players.find(p=>p.isHuman),id=human?.id??s.players[0]!.id,rows=s.history,completed=rows.filter(h=>h.winnerId),peeks=s.peekKeys.filter(k=>k.startsWith(id+':')).length;
 const profileDelta={eCardRounds:completed.length,eCardDuels:rows.length,eCardAcePlays:rows.filter(h=>h.cards[id]!=='CITIZEN').length,eCardSlaveWins:completed.filter(h=>h.slaveId===id&&h.winnerId===id).length,eCardBetTotal:completed.filter(h=>h.slaveId===id).reduce((a,h)=>a+h.stake,0),eCardPeeks:peeks} as Partial<PlayerProfile>;
 return {winnerIds:[s.winnerId],loserId:eCardOpponent(s,s.winnerId),pieceRewards:{},playerStatsDelta:{bluffsAttempted:0,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:peeks},profileDelta,summaryLog:completed.map(h=>`E卡第${h.round}轮：${h.summary}`)};
}
export function validateECardRuntime(raw:unknown,players?:readonly Player[],matchId?:string):raw is ECardState{
 try{
 if(!record(raw))return false;const s=raw as unknown as ECardState;
 if(s.gameId!=='eCard'||s.rulesVersion!==1||!validM3Players(s.players,2,players)||typeof s.matchId!=='string'||(matchId!==undefined&&s.matchId!==matchId)||!int(s.day,1,100)||!int(s.rngSeed,0,0xffffffff)||!['rookie','pro','god'].includes(s.difficulty)||!Array.isArray(s.contracts)||!Array.isArray(s.commands)||s.commands.length>250||!Array.isArray(s.history))return false;
 const all=ids(s);if(!record(s.chips)||Object.keys(s.chips).length!==2||!all.every(id=>int(s.chips[id],0,40))||all.reduce((n,id)=>n+s.chips[id]!,0)!==Object.values(chefResourceMap(s.players,20)).reduce((a,b)=>a+b,0)||!record(s.hands)||!record(s.committed)||!record(s.peekInfo)||!Array.isArray(s.peekKeys)||!Array.isArray(s.amendedKeys))return false;
 let replay=createECard({players:s.players,contracts:s.contracts,day:s.day,matchId:s.matchId,rngSeed:s.rngSeed,difficulty:s.difficulty,modifier:s.modifier});
 for(const command of s.commands){if(!record(command))return false;const c=command as ECommand;switch(c.kind){case 'STAKE':replay=setECardStake(replay,c.actorId,c.amount);break;case 'SELECT':replay=selectECard(replay,c.actorId,c.index);break;case 'PEEK':{const p=replay.players.find(p=>p.id===c.actorId);if(!p)return false;const pieces=p.pieces;if(!pieces.length)p.pieces=[{id:'audit-only',source:'TRADE',glyphId:'NONE',isFlipped:false,rotation:0}];replay=burnECardPeek(replay,c.actorId);replay.players.find(p=>p.id===c.actorId)!.pieces=pieces;break;}case 'PLAN':replay=planECardTrap(replay,c.actorId);break;case 'AMEND':replay=amendECard(replay,c.actorId,c.index);break;case 'REVEAL':replay=revealECard(replay);break;case 'ADVANCE':replay=advanceECard(replay);break;default:return false;}}
 const fields=['round','duel','status','turn','initialEmperorId','emperorId','slaveId','stake','hands','committed','chips','peekInfo','peekKeys','amendedKeys','history','winnerId','tiePriorityId'] as const;
 const uses=(value:ECardState)=>value.loopholes?.uses.map(({gameId,round,humanId,accepted,fulfilled,benefit})=>({gameId,round,humanId,accepted,fulfilled,benefit}));
 return fields.every(key=>JSON.stringify(s[key])===JSON.stringify(replay[key]))&&JSON.stringify(uses(s))===JSON.stringify(uses(replay));
 }catch{return false;}
}

export function chooseECardAction(o:ReturnType<typeof buildECardObservation>,rng:RandomSource=()=>.5):{kind:'STAKE';amount:number}|{kind:'SELECT';index:number}{
 const policy=mentalPolicy(o.player,{gameId:'eCard',round:o.round});
 if(o.player.aiBrain?.enabled&&o.difficulty!=='rookie'&&(!policy||policy.collapse==='NONE')&&!o.peek)return chooseCfrECard(o,rng);
 return selectLegacyUtility("eCard",o,rng,brainRng=>chooseECardActionLegacyV40(o,brainRng));
}
