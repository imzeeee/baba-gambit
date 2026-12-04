import {resolveIsmctsAction} from '../../ai/ismcts/resolve';
import {liarIsmctsAdapter} from '../../ai/ismcts/games/liarsDeck';
import type {MainMatchInitContext,PluginRuntimeSnapshot} from '../../v2/pluginTypes';
import type {MainMatchResult} from '../../types/mainMatch';
import type {Player} from '../../types/game';
import type {LedgerFrame} from '../../v3/ledger';
import type {WithLoopholes} from '../../v3/intrigue/loopholeTypes';
import {createSeededRng,shuffle,type RandomSource} from '../../utils/rng';
import {record,validM3Players} from '../../m3/validation';
import {mentalPolicy} from '../../v3/psychology/decision';
import {highlight,prioritizeHighlights,recapId,type RoundRecap} from '../../v341/recapTypes';
import {chooseUtilityAction,type AiCandidate} from '../../ai/kernel';

export type LiarRank='K'|'Q'|'A'|'Joker';
export interface LiarCard {id:string;rank:LiarRank;devil:boolean}
export interface LiarPile {actorId:string;cards:LiarCard[];serial:number}
export interface LiarShot {actorId:string;before:number;after:number;died:boolean}
export interface LiarRound {round:number;challengerId:string;authorId:string;cards:LiarCard[];truth:boolean;devil:boolean;shots:LiarShot[];activeAfter:string[];winnerId:string;scores:Record<string,number>;declaredDevilTrap:boolean}
export interface LiarPlay {actorId:string;round:number;count:number;serial:number}
export interface LiarState extends MainMatchInitContext,WithLoopholes {
 gameId:'liarsDeck';rulesVersion:1;round:number;status:'PLAYING'|'ROUND_RESULT'|'FINISHED';
 rngSeed:number;activeIds:string[];turn:string;tableRank:Exclude<LiarRank,'Joker'>;
 deck:LiarCard[];hands:Record<string,LiarCard[]>;discard:LiarCard[];lastPlay:LiarPile|null;
 bulletAt:Record<string,number>;pulls:Record<string,number>;eliminatedAt:Record<string,number>;
 scores:Record<string,number>;serial:number;plays:LiarPlay[];history:LiarRound[];
 peeks:Record<string,{round:number;serial:number;hasFake:boolean}>;burnRounds:Record<string,number[]>;
 commands:({kind:'PLAY';actorId:string;cardIds:string[]}|{kind:'CHALLENGE';actorId:string}|{kind:'ADVANCE'}|{kind:'PEEK';actorId:string}|{kind:'TRAP';actorId:string})[];
}
const copy=<T,>(v:T):T=>structuredClone(v);
const person=(s:LiarState,id:string)=>{const p=s.players.find(p=>p.id===id);if(!p)throw Error('本场没有这个编号。');return p;};
const integer=(n:unknown,min:number,max:number):n is number=>Number.isInteger(n)&&Number(n)>=min&&Number(n)<=max;
export const liarHandSize=(players:number)=>{if(!integer(players,4,6))throw Error('骗子牌需要4至6人。');return Math.floor(20/players);};
export function createLiarDeck(seed:number,round:number):{tableRank:Exclude<LiarRank,'Joker'>;cards:LiarCard[]} {
 const rng=createSeededRng(`${seed}:liar-deal:${round}`),tableRank=(['K','Q','A'] as const)[Math.floor(rng()*3)]!;
 const cards:LiarCard[]=(['K','Q','A'] as const).flatMap(rank=>Array.from({length:6},(_,i)=>({id:`${round}:${rank}:${i}`,rank,devil:false})));
 cards.push(...Array.from({length:2},(_,i)=>({id:`${round}:Joker:${i}`,rank:'Joker' as const,devil:false})));
 const devilIndex=Math.floor(rng()*6);cards.find(c=>c.rank===tableRank&&c.id.endsWith(`:${devilIndex}`))!.devil=true;
 return {tableRank,cards:shuffle(cards,rng)};
}
function deal(s:LiarState):LiarState {
 const {tableRank,cards}=createLiarDeck(s.rngSeed,s.round),size=liarHandSize(s.players.length),hands=Object.fromEntries(s.players.map(p=>[p.id,[] as LiarCard[]]));
 s.activeIds.forEach((id,i)=>{hands[id]=copy(cards.slice(i*size,(i+1)*size));});
 return {...s,tableRank,deck:cards,hands,discard:[],lastPlay:null,turn:s.activeIds[(s.round-1)%s.activeIds.length]!,status:'PLAYING'};
}
export function createLiarsDeck(ctx:MainMatchInitContext):LiarState {
 liarHandSize(ctx.players.length);if(new Set(ctx.players.map(p=>p.id)).size!==ctx.players.length||ctx.players.filter(p=>p.isHuman).length>1)throw Error('参赛编号无效。');
 const players=copy(ctx.players).map(p=>({...p,tempChips:0})),ids=players.map(p=>p.id),rngSeed=ctx.rngSeed??0;
 const map=()=>Object.fromEntries(ids.map(id=>[id,0]));
 return deal({players,relationships:copy(ctx.relationships),contracts:copy(ctx.contracts),socialSignals:copy(ctx.socialSignals),day:ctx.day,matchId:ctx.matchId,difficulty:ctx.difficulty??'pro',profileSnapshot:copy(ctx.profileSnapshot??{}),m2Enabled:ctx.m2Enabled??false,...(ctx.modifier?{modifier:copy(ctx.modifier)}:{}),gameId:'liarsDeck',rulesVersion:1,loopholes:undefined,rngSeed,round:1,status:'PLAYING',activeIds:ids,turn:ids[0]!,tableRank:'K',deck:[],hands:{},discard:[],lastPlay:null,
 bulletAt:Object.fromEntries(ids.map(id=>[id,Math.floor(createSeededRng(`${rngSeed}:liar-cylinder:${id}`)()*6)])),pulls:map(),eliminatedAt:map(),scores:map(),serial:0,plays:[],history:[],peeks:{},burnRounds:{},commands:[]});
}
export const isTrueLiarCard=(c:LiarCard,table:LiarRank)=>c.rank===table||c.rank==='Joker';
export const liarDeathRisk=(emptyPulls:number)=>{if(!integer(emptyPulls,0,5))throw Error('弹巢记录无效。');return 1/(6-emptyPulls);};
export function mustChallengeLiar(s:LiarState,id:string):boolean{return !!s.lastPlay&&s.lastPlay.actorId!==id&&s.activeIds.filter(n=>s.hands[n]!.length>0).length<=1;}
function demand(s:LiarState,id:string){if(s.status!=='PLAYING'||s.turn!==id||!s.activeIds.includes(id))throw Error('尚未轮到此席行动。');}
function nextHolding(s:LiarState,id:string):string {
 const index=s.activeIds.indexOf(id);for(let d=1;d<=s.activeIds.length;d++){const candidate=s.activeIds[(index+d)%s.activeIds.length]!;if(s.hands[candidate]!.length&&candidate!==id)return candidate;}
 return s.activeIds.find(n=>n!==id)??id;
}
export function playLiarCards(s:LiarState,id:string,cardIds:string[]):LiarState {
 demand(s,id);if(mustChallengeLiar(s,id))throw Error('其他席位已空手，必须核验上一堆牌。');
 if(!Array.isArray(cardIds)||!integer(cardIds.length,1,3)||new Set(cardIds).size!==cardIds.length)throw Error('每次只能封存1至3张不同手牌。');
 const cards=cardIds.map(key=>s.hands[id]!.find(c=>c.id===key));if(cards.some(c=>!c))throw Error('不能使用手里没有的牌。');
 if(cards.some(c=>c!.devil)&&cards.length!==1)throw Error('恶魔牌只能单张打出。');
 const next=copy(s);next.hands[id]=next.hands[id]!.filter(c=>!cardIds.includes(c.id));next.serial++;
 next.lastPlay={actorId:id,cards:copy(cards as LiarCard[]),serial:next.serial};next.discard.push(...copy(cards as LiarCard[]));next.plays.push({actorId:id,round:s.round,count:cards.length,serial:next.serial});
 next.turn=nextHolding(next,id);next.commands.push({kind:'PLAY',actorId:id,cardIds:[...cardIds]});return next;
}
export function challengeLiar(s:LiarState,id:string):LiarState {
 demand(s,id);const pile=s.lastPlay;if(!pile||pile.actorId===id)throw Error('目前没有可以质疑的上一家。');
 const next=copy(s),truth=pile.cards.every(c=>isTrueLiarCard(c,s.tableRank)),devil=pile.cards.length===1&&pile.cards[0]!.devil;
 const targets=devil?s.activeIds.filter(n=>n!==pile.actorId&&s.hands[n]!.length>0):[truth?id:pile.actorId];
 const shots:LiarShot[]=targets.map(actorId=>{const before=next.pulls[actorId]!,died=before===next.bulletAt[actorId];next.pulls[actorId]=before+1;if(died){next.eliminatedAt[actorId]=s.round;next.activeIds=next.activeIds.filter(n=>n!==actorId);}return {actorId,before,after:before+1,died};});
 const winnerId=devil||truth?pile.actorId:id;next.scores[winnerId]!++;
 const declaredDevilTrap=!!s.loopholes?.uses.some(u=>u.gameId==='liarsDeck'&&u.round===s.round&&u.humanId===pile.actorId);
 if(declaredDevilTrap&&devil)next.loopholes={version:1,uses:next.loopholes!.uses.map(u=>u.round===s.round?{...u,fulfilled:true,benefit:shots.some(shot=>shot.died)}:u)};
 next.history.push({round:s.round,challengerId:id,authorId:pile.actorId,cards:copy(pile.cards),truth,devil,shots,activeAfter:[...next.activeIds],winnerId,scores:{...next.scores},declaredDevilTrap});
 next.status=next.activeIds.length===1?'FINISHED':'ROUND_RESULT';next.commands.push({kind:'CHALLENGE',actorId:id});return next;
}
export function advanceLiarRound(s:LiarState):LiarState {
 if(s.status!=='ROUND_RESULT')throw Error('本轮尚未完成核验。');const next=deal({...copy(s),round:s.round+1});next.commands.push({kind:'ADVANCE'});return next;
}
export function canPeekLiar(s:LiarState,id:string):boolean{return s.status==='PLAYING'&&s.turn===id&&!!s.lastPlay&&s.lastPlay.actorId!==id&&!!person(s,id).pieces.length&&!s.modifier?.disablePieceBurn&&!s.burnRounds[id]?.includes(s.round);}
export function burnLiarCheck(s:LiarState,id:string):LiarState {
 if(!canPeekLiar(s,id))throw Error('本轮已经验牌、匹斯不足或核验窗口已关闭。');const next=copy(s);
 next.peeks[id]={round:s.round,serial:s.lastPlay!.serial,hasFake:s.lastPlay!.cards.some(c=>!isTrueLiarCard(c,s.tableRank))};next.burnRounds[id]=[...(next.burnRounds[id]??[]),s.round];next.players=next.players.map(p=>p.id===id?{...p,pieces:p.pieces.slice(1)}:p);next.commands.push({kind:'PEEK',actorId:id});return next;
}
export function planLiarTrap(s:LiarState,id:string):LiarState {
 demand(s,id);if(!person(s,id).isHuman||!s.hands[id]!.some(c=>c.devil)||s.loopholes?.uses.some(u=>u.round===s.round))throw Error('仅持有恶魔牌且本轮尚未登记时可用。');
 return {...copy(s),loopholes:{version:1,uses:[...(s.loopholes?.uses??[]),{gameId:'liarsDeck',round:s.round,humanId:id,accepted:true}]},commands:[...s.commands,{kind:'TRAP',actorId:id}]};
}
/** Exact opposing hands, discarded sealed contents and live chamber positions never cross this boundary. */
export function buildLiarObservation(s:LiarState,id:string){
 // Recover only cards that this seat has itself held and submitted. The immutable
 // deal is a receipt lookup by those authorized IDs, never a source of rival cards.
 const playedIds=new Set(s.commands.flatMap(c=>c.kind==='PLAY'&&c.actorId===id?c.cardIds.filter(key=>key.startsWith(`${s.round}:`)):[]));
 const ownPlayed=[...playedIds].flatMap(key=>{const card=s.deck.find(c=>c.id===key);return card?[{...card}]:[];});
 const self=person(s,id),peek=s.peeks[id];return {actor:copy(self),actorId:id,round:s.round,difficulty:s.difficulty??'pro',tableRank:s.tableRank,ownHand:copy(s.hands[id]!),...(ownPlayed.length?{ownPlayed}:{}),turn:s.turn,
 actors:s.players.map(p=>({id:p.id,name:p.name,active:s.activeIds.includes(p.id),cards:s.hands[p.id]!.length,pulls:s.pulls[p.id]!,risk:s.activeIds.includes(p.id)?liarDeathRisk(s.pulls[p.id]!):1,score:s.scores[p.id]!})),
 lastPlay:s.lastPlay?{actorId:s.lastPlay.actorId,count:s.lastPlay.cards.length,serial:s.lastPlay.serial}:null,mustChallenge:mustChallengeLiar(s,id),history:copy(s.history),plays:copy(s.plays),peek:peek&&peek.round===s.round&&peek.serial===s.lastPlay?.serial?{hasFake:peek.hasFake}:null};
}
export type LiarObservation=ReturnType<typeof buildLiarObservation>;
export type LiarAction={kind:'PLAY';cardIds:string[]}|{kind:'CHALLENGE'};
export function liarUtilityCandidates(o:LiarObservation):AiCandidate<LiarAction>[] {
 if(o.mustChallenge)return [{action:{kind:'CHALLENGE'},baseScore:200,tags:['callBluff'],label:'核验最后封存',decisive:true}];
 const rows:AiCandidate<LiarAction>[]=[],risk=o.actors.find(p=>p.id===o.actorId)!.risk;
 if(o.lastPlay){const revealed=o.history.filter(h=>h.authorId===o.lastPlay!.actorId),past=(revealed.filter(h=>!h.truth).length+1)/(revealed.length+3),ownTrue=o.ownHand.filter(c=>isTrueLiarCard(c,o.tableRank)).length;
  const fake=o.peek?Number(o.peek.hasFake):Math.max(.05,Math.min(.95,.12+o.lastPlay.count*.12+past*.25+ownTrue*.025));rows.push({action:{kind:'CHALLENGE'},baseScore:20+(fake*2-1)*30-risk*8,tags:['callBluff','retaliate'],label:'质疑公开封存',decisive:o.peek?.hasFake===true});
 }
 // Enumerate all physical subsets; only a lone devil is legal, and no rival hand is consulted.
 for(let mask=1;mask<1<<o.ownHand.length;mask++){const cards=o.ownHand.filter((_,i)=>mask&(1<<i));if(cards.length>3||cards.some(c=>c.devil)&&cards.length!==1)continue;const fake=cards.some(c=>!isTrueLiarCard(c,o.tableRank)),devil=cards[0]!.devil;
  rows.push({action:{kind:'PLAY',cardIds:cards.map(c=>c.id)},baseScore:devil?32+o.actor.personality.risk*6:12+cards.length*7+(fake?o.actor.personality.risk*10-8:3)-risk*(fake?12:2),tags:devil?['bluff','retaliate']:fake?['bluff','offense']:['cooperate','control'],label:devil?'封存反制':'封存公开声明'});
 }
 return rows.map(row=>({...row,baseScore:Math.max(0,row.baseScore)}));
}
export function chooseLiarAction(o:LiarObservation,rng:RandomSource):LiarAction {
 if(o.actor.aiBrain?.enabled){const collapse=mentalPolicy(o.actor,{gameId:'liarsDeck',round:o.round})?.collapse,forced=collapse&&collapse!=='NONE'?chooseLiarAction({...o,actor:{...o.actor,aiBrain:undefined}},rng):null;if(!forced)return resolveIsmctsAction({gameId:'liarsDeck',actor:o.actor,difficulty:o.difficulty,round:o.round},o,liarIsmctsAdapter,rng);return chooseUtilityAction({gameId:'liarsDeck',actor:o.actor,difficulty:o.difficulty,round:o.round},[{action:forced,baseScore:100,tags:[collapse==='FOLLOW'?'defense':'offense'],label:'高压既定反应',decisive:true}],rng);}
 const policy=mentalPolicy(o.actor,{gameId:'liarsDeck',round:o.round}),trueCards=o.ownHand.filter(c=>isTrueLiarCard(c,o.tableRank)),devil=o.ownHand.find(c=>c.devil),risk=o.actors.find(p=>p.id===o.actorId)!.risk;
 if(o.mustChallenge)return {kind:'CHALLENGE'};
 if(o.lastPlay){let chance=.18+o.lastPlay.count*.12+(o.difficulty==='rookie'?0:o.history.filter(h=>h.authorId===o.lastPlay!.actorId&&!h.truth).length*.08)-risk*.24;
  if(o.peek)chance=o.peek.hasFake?1:0;if(policy?.collapse==='ALL_IN')chance+=.15;if(policy?.collapse==='FOLLOW')chance-=.14;
  if(rng()<Math.max(0,Math.min(1,chance)))return {kind:'CHALLENGE'};
 }
 if(devil&&(o.difficulty!=='rookie'||rng()<.3))return {kind:'PLAY',cardIds:[devil.id]};
 let pool=trueCards.filter(c=>!c.devil);const bluff=(policy?.bluffBias??o.actor.personality.risk)>.55&&rng()<.4;
 if(!pool.length||bluff)pool=o.ownHand.filter(c=>!c.devil);if(!pool.length)pool=o.ownHand;
 const count=pool.some(c=>c.devil)?1:Math.min(pool.length,1+Math.floor(rng()*(o.difficulty==='rookie'?2:3)));
 return {kind:'PLAY',cardIds:shuffle(pool,rng).slice(0,count).map(c=>c.id)};
}
export function applyLiarAction(s:LiarState,id:string,a:LiarAction){return a.kind==='CHALLENGE'?challengeLiar(s,id):playLiarCards(s,id,a.cardIds);}
export function getLiarPublicView(s:LiarState,id='human'){const o=buildLiarObservation(s,id);return {gameId:s.gameId,round:s.round,status:s.status,turn:s.turn,tableRank:o.tableRank,actors:o.actors,ownHand:o.ownHand,lastPlay:o.lastPlay,mustChallenge:o.mustChallenge,peek:o.peek,history:o.history};}
export function getLiarLedger(s:LiarState,_id='human'):LedgerFrame{return {gameId:s.gameId,matchId:s.matchId,round:s.round,actors:s.players.map(p=>({id:p.id,name:p.name})),events:[...s.plays.map(p=>({id:`${p.serial}:play`,actorId:p.actorId,round:p.round,kind:'play' as const,value:p.count,label:'公开封存张数'})),...s.history.map(h=>({id:`${h.round}:${h.authorId}:revealed-proof`,actorId:h.authorId,round:h.round,kind:'play' as const,label:'质疑翻牌公开核验',profileProof:{bluff:!h.truth,trap:h.devil&&h.declaredDevilTrap}})),...s.history.flatMap(h=>h.shots.map(shot=>({id:`${h.round}:${shot.actorId}:shot`,actorId:shot.actorId,round:h.round,kind:'play' as const,value:shot.died?-1:0,label:shot.died?'本场退席':'公开空枪'})))]};}
export function getLiarResult(s:LiarState):MainMatchResult {
 if(s.status!=='FINISHED')throw Error('仍有多名参赛者未完成清算。');
 const rankingIds=[...s.players].sort((a,b)=>Number(s.activeIds.includes(b.id))-Number(s.activeIds.includes(a.id))||s.eliminatedAt[b.id]!-s.eliminatedAt[a.id]!||s.scores[b.id]!-s.scores[a.id]!||a.codename.localeCompare(b.codename)).map(p=>p.id),human=s.players.find(p=>p.isHuman)?.id;
 const ownPlays=s.commands.filter(c=>c.kind==='PLAY'&&c.actorId===human) as Extract<LiarState['commands'][number],{kind:'PLAY'}>[];
 return {gameId:s.gameId,matchId:s.matchId,rankingIds,winnerIds:[rankingIds[0]!],loserId:rankingIds.at(-1)!,detainedPlayerId:rankingIds.at(-2),pieceRewards:{},breaches:[],playerStatsDelta:{bluffsAttempted:0,bluffsCaught:s.history.filter(h=>h.challengerId===human&&!h.truth).length,betrayalsCommitted:0,piecesBurned:s.burnRounds[human??'']?.length??0},profileDelta:{liarRounds:s.history.length,liarPlays:ownPlays.length,liarChallenges:s.history.filter(h=>h.challengerId===human).length,liarCorrect:s.history.filter(h=>h.challengerId===human&&!h.truth).length,liarDevils:s.history.filter(h=>h.authorId===human&&h.devil).length,liarPeeks:s.burnRounds[human??'']?.length??0},summaryLog:s.history.map(h=>`第${h.round}轮：${person(s,h.challengerId).name}质疑${person(s,h.authorId).name}，${h.devil?'恶魔牌反制':h.truth?'全真':'含假'}；${h.shots.map(shot=>`${person(s,shot.actorId).name}${shot.died?'中弹退席':'空枪'}`).join('、')}`)};
}
export function getLiarRecap(runtime:PluginRuntimeSnapshot,_players:readonly Player[],viewer='human'):RoundRecap|null {
 const s=runtime.state as LiarState,h=s.history.at(-1);if(!h)return null;
 const rows=s.players.map(p=>highlight(p.id,p.name,h.shots.some(t=>t.actorId===p.id&&t.died)?-1:0,h.activeAfter.includes(p.id)?1:0,'存活席',p.id===h.winnerId)),own=rows.find(p=>p.actorId===viewer)!;
 return {id:recapId(runtime,h.round),gameId:s.gameId,round:h.round,roundLabel:`第 ${h.round} 轮核验`,winnerTitle:`${person(s,h.winnerId).name} ${h.devil?'恶魔反制':'核验占优'}`,reasonSummary:`${person(s,h.challengerId).name}质疑${person(s,h.authorId).name}：${h.devil?'单张恶魔牌，其余持牌者全体扣枪':h.truth?'全真，质疑者扣枪':'含假，出牌者扣枪'}`,playerDelta:own.text,highlights:prioritizeHighlights(rows,viewer,rows.length),mode:'popup',details:[`公开牌堆：${h.cards.map(c=>c.devil?'恶魔'+c.rank:c.rank).join('、')}`,`扣枪回执：${h.shots.map(t=>`${person(s,t.actorId).name} · 第${t.after}枪 · ${t.died?'中弹，本场退席':'空枪'}`).join('；')||'其他席位均空手，无人扣枪'}`]};
}
function replayLiar(s:LiarState):boolean {
 let r=createLiarsDeck({...s,players:s.players.map(p=>({...p,pieces:[{id:'audit',source:'TRADE',glyphId:'NONE',isFlipped:false,rotation:0}]}))});
 if(s.commands.length>900)return false;
 for(const c of s.commands){if(c.kind==='PLAY')r=playLiarCards(r,c.actorId,c.cardIds);else if(c.kind==='CHALLENGE')r=challengeLiar(r,c.actorId);else if(c.kind==='ADVANCE')r=advanceLiarRound(r);else if(c.kind==='TRAP')r=planLiarTrap(r,c.actorId);else if(c.kind==='PEEK'){r.players=r.players.map(p=>({...p,pieces:[{id:'audit',source:'TRADE',glyphId:'NONE',isFlipped:false,rotation:0}]}));r=burnLiarCheck(r,c.actorId);}else return false;}
 const fields=['round','status','activeIds','turn','tableRank','deck','hands','discard','lastPlay','bulletAt','pulls','eliminatedAt','scores','serial','plays','history','peeks','burnRounds'] as const;
 const plans=(v:LiarState)=>(v.loopholes?.uses??[]).map(u=>({round:u.round,humanId:u.humanId,accepted:u.accepted,fulfilled:u.fulfilled,benefit:u.benefit}));
 return fields.every(k=>JSON.stringify(r[k])===JSON.stringify(s[k]))&&JSON.stringify(plans(r))===JSON.stringify(plans(s));
}
export function validateLiarRuntime(value:unknown,players?:readonly Player[],matchId?:string):value is LiarState {
 try{if(!record(value))return false;const s=value as unknown as LiarState;
 if(s.gameId!=='liarsDeck'||s.rulesVersion!==1||!validM3Players(s.players,[4,6],players)||typeof s.matchId!=='string'||matchId&&s.matchId!==matchId||!integer(s.day,1,100)||!integer(s.rngSeed,0,0xffffffff)||!integer(s.round,1,36)||!Array.isArray(s.commands)||!Array.isArray(s.history)||!Array.isArray(s.contracts)||!record(s.relationships)||!Array.isArray(s.socialSignals)||!['rookie','pro','god'].includes(s.difficulty??'pro'))return false;
 return replayLiar(s);
 }catch{return false;}
}
