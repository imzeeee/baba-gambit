import type {MainMatchInitContext,PluginRuntimeSnapshot} from '../../v2/pluginTypes';
import type {MainMatchResult} from '../../types/mainMatch';
import type {Player} from '../../types/game';
import type {RelationshipMatrix} from '../../types/social';
import type {LedgerFrame} from '../../v3/ledger';
import type {WithLoopholes} from '../../v3/intrigue/loopholeTypes';
import type {PublicPsychFact} from '../../v3/psychology/runtime';
import {readPsyche,evolvePsyche} from '../../v3/psychology/engine';
import {mentalPolicy,mentalPersonality,mentalMemory} from '../../v3/psychology/decision';
import {createSeededRng,shuffle,type RandomSource} from '../../utils/rng';
import {record,validM3Players} from '../../m3/validation';
import {highlight,prioritizeHighlights,recapId,type RoundRecap,type RecapHighlight} from '../../v341/recapTypes';
import {fruitMoney,addFruit,compareFruit,formatFruitMoney,numberFruit,type FruitMoney} from './money';
import {FRUIT_NAMES} from './data';
import {chooseUtilityAction,type AiCandidate} from '../../ai/kernel';
export {fruitMoney,addFruit,compareFruit,formatFruitMoney,numberFruit,validFruitMoney} from './money';
export type FruitId=keyof typeof FRUIT_NAMES;
export type FruitPrice=1000|2000|3000|4000|5000;
export type FruitBand='LOW'|'MID'|'HIGH';
export const FRUIT_PRICES:readonly FruitPrice[]=[1000,2000,3000,4000,5000];
export interface FruitShout {round:number;actorId:string;fruit:FruitId;kind:'CARTEL'|'THREAT';members:string[]}
export interface FruitMarketReceipt {fruit:FruitId;hidden:boolean;sellers:string[];minimum:FruitPrice|null;winners:string[];quotes:Record<string,FruitPrice>;income:Record<string,FruitMoney>}
export interface FruitReceipt {round:number;markets:FruitMarketReceipt[];income:Record<string,FruitMoney>;balances:Record<string,FruitMoney>;sealedIds:string[];betrayals:{actorId:string;victimId:string;fruit:FruitId;hidden:boolean}[]}
export type FruitCommand=
 |{kind:'SHOUT';actorId:string;fruit:FruitId;tone:'CARTEL'|'THREAT'}
 |{kind:'SECRET';actorId:string;fruit:FruitId}
 |{kind:'CHANGE';actorId:string;from:FruitId;to:FruitId}
 |{kind:'OPEN'}|{kind:'ADVANCE'}
 |{kind:'QUOTE';actorId:string;prices:Partial<Record<FruitId,FruitPrice>>}
 |{kind:'PEEK';actorId:string;targetId:string;fruit:FruitId}
 |{kind:'PLAN';actorId:string};
export interface FruitState extends MainMatchInitContext,WithLoopholes {
 gameId:'fruitStand';rulesVersion:1;rngSeed:number;round:number;
 status:'PREPARE'|'PRICING'|'ROUND_RESULT'|'FINISHED';turn:string;
 fruits:FruitId[];rights:Record<string,FruitId[]>;balances:Record<string,FruitMoney>;
 /** Private sealed orders, never passed to a renderer or another actor's AI. */
 quotes:Record<string,Partial<Record<FruitId,FruitPrice>>>;
 shouts:FruitShout[];secrets:{round:number;actorId:string;fruit:FruitId}[];
 changes:{round:number;actorId:string;from:FruitId;to:FruitId}[];
 secretUsed:string[];changeUsed:string[];history:FruitReceipt[];
 /** Once a secret market affects a seat, its running asset balance stays private. */
 sealedIds:string[];peeks:Record<string,{round:number;targetId:string;fruit:FruitId;band:FruitBand}>;
 burnRounds:Record<string,number[]>;commands:FruitCommand[];startRelationships:RelationshipMatrix;
}
const copy=<T,>(v:T):T=>structuredClone(v);
const integer=(n:unknown,min:number,max:number):n is number=>Number.isInteger(n)&&Number(n)>=min&&Number(n)<=max;
const clamp=(n:number)=>Math.max(0,Math.min(100,n));
const person=(s:FruitState,id:string)=>{const p=s.players.find(p=>p.id===id);if(!p)throw Error('本场没有这个编号。');return p;};
const owner=(s:FruitState)=>s.players.find(p=>p.isHuman)?.id??s.players[0]!.id;
const zeroes=(ids:readonly string[]):Record<string,FruitMoney>=>Object.fromEntries(ids.map(id=>[id,fruitMoney(0)]));
export const fruitBand=(price:FruitPrice):FruitBand=>price<=2000?'LOW':price===3000?'MID':'HIGH';
export function createFruitRights(ids:readonly string[],seed:number){
 const fruits=(Object.keys(FRUIT_NAMES) as FruitId[]).slice(0,ids.length<=5?4:5),order=shuffle([...ids],createSeededRng(`${seed}:fruit-seats`)),cycle=shuffle(fruits,createSeededRng(`${seed}:fruit-rights`));
 return {fruits,rights:Object.fromEntries(order.map((id,i)=>[id,[cycle[i%cycle.length]!,cycle[(i+1)%cycle.length]!]]))};
}
export function createFruitStand(ctx:MainMatchInitContext):FruitState {
 if(!validM3Players(ctx.players,[4,8])||ctx.players.filter(p=>p.isHuman).length>1)throw Error('水果摊需要4至8个不同编号。');
 const rngSeed=ctx.rngSeed??0;if(!integer(rngSeed,0,0xffffffff))throw Error('本局编号无效。');
 const players=copy(ctx.players),ids=players.map(p=>p.id),{fruits,rights}=createFruitRights(ids,rngSeed);
 return {players,relationships:copy(ctx.relationships),startRelationships:copy(ctx.relationships),contracts:copy(ctx.contracts),socialSignals:copy(ctx.socialSignals),day:ctx.day,matchId:ctx.matchId,difficulty:ctx.difficulty??'pro',profileSnapshot:copy(ctx.profileSnapshot??{}),m2Enabled:ctx.m2Enabled??false,...(ctx.modifier?{modifier:copy(ctx.modifier)}:{}),gameId:'fruitStand',rulesVersion:1,rngSeed,round:1,status:'PREPARE',turn:players.find(p=>p.isHuman)?.id??ids[0]!,fruits,rights,balances:zeroes(ids),quotes:{},shouts:[],secrets:[],changes:[],secretUsed:[],changeUsed:[],history:[],sealedIds:[],peeks:{},burnRounds:{},commands:[]};
}
function demandWindow(s:FruitState,id:string){person(s,id);if(!['PREPARE','PRICING'].includes(s.status)||s.status==='PRICING'&&(s.turn!==id||s.quotes[id]))throw Error('须在本人封价之前操作。');if(s.status==='PREPARE'&&id!==s.turn)throw Error('当前准备窗口不属于此席。');}
function pactEdge(s:FruitState,observerId:string,actorId:string){
 // Host observations may annotate the live psyche between commands. Cartel responses
 // use only replayable match evidence; those annotations still affect the AI's price.
 let trust=s.startRelationships[observerId]?.[actorId]?.trust??0,grudge=s.startRelationships[observerId]?.[actorId]?.grudge??0;
 for(const h of s.history)for(const b of h.betrayals)if(b.actorId===actorId&&b.victimId===observerId){const m=h.markets.find(m=>m.fruit===b.fruit)!;if(!m.hidden||m.sellers.length===2&&compareFruit(m.income[observerId]??fruitMoney(0),fruitMoney(0))===0){trust=Math.max(-100,trust-32);grudge=clamp(grudge+40);}}
 return {trust,grudge};
}
export function shoutFruit(s:FruitState,id:string,fruit:FruitId,tone:'CARTEL'|'THREAT'):FruitState {
 demandWindow(s,id);if(!s.rights[id]!.includes(fruit)||!['CARTEL','THREAT'].includes(tone)||s.shouts.some(p=>p.round===s.round&&p.actorId===id))throw Error('每轮只可对自有水果喊话一次。');
 const n=copy(s),rng=createSeededRng(`${s.rngSeed}:fruit-pact:${s.round}:${id}:${fruit}`),members=[id];
 if(tone==='CARTEL')for(const p of s.players.filter(p=>p.id!==id&&s.rights[p.id]!.includes(fruit))){const edge=pactEdge(s,p.id,id),chance=Math.max(.05,Math.min(.95,.38+p.personality.loyalty*.4+edge.trust/350-edge.grudge/250));if(rng()<chance)members.push(p.id);}
 n.shouts.push({round:s.round,actorId:id,fruit,kind:tone,members});n.commands.push({kind:'SHOUT',actorId:id,fruit,tone});return n;
}
export function canSecretFruit(s:FruitState,id:string,fruit:FruitId):boolean {try{demandWindow(s,id);return s.rights[id]!.includes(fruit)&&!s.secretUsed.includes(id);}catch{return false;}}
export function secretFruit(s:FruitState,id:string,fruit:FruitId):FruitState {
 if(!canSecretFruit(s,id,fruit))throw Error('Secret整局一次，仅能封存本人当前经营水果。');const n=copy(s);n.secretUsed.push(id);n.secrets.push({round:s.round,actorId:id,fruit});n.commands.push({kind:'SECRET',actorId:id,fruit});return n;
}
export function canChangeFruit(s:FruitState,id:string,from:FruitId,to:FruitId):boolean {try{demandWindow(s,id);return !s.changeUsed.includes(id)&&!s.secrets.some(v=>v.round===s.round&&v.actorId===id)&&s.rights[id]!.includes(from)&&s.fruits.includes(to)&&!s.rights[id]!.includes(to);}catch{return false;}}
export function changeFruit(s:FruitState,id:string,from:FruitId,to:FruitId):FruitState {
 if(!canChangeFruit(s,id,from,to))throw Error('Change整局一次，须换成未持有水果；同轮先Secret则须等下轮换果。');const n=copy(s);n.rights[id]=n.rights[id]!.map(f=>f===from?to:f);n.changeUsed.push(id);n.changes.push({round:s.round,actorId:id,from,to});n.commands.push({kind:'CHANGE',actorId:id,from,to});return n;
}
export function openFruitPricing(s:FruitState):FruitState {if(s.status!=='PREPARE')throw Error('本轮已经开价。');const n=copy(s);n.status='PRICING';n.turn=s.players.find(p=>p.id!==owner(s))!.id;n.commands.push({kind:'OPEN'});return n;}
/** No floating point is used for a three-way customer split. */
export function settleFruitMarket(fruit:FruitId,quotes:Record<string,FruitPrice>,hidden=false):FruitMarketReceipt {
 const sellers=Object.keys(quotes);if(sellers.some(id=>!FRUIT_PRICES.includes(quotes[id]!)))throw Error('售价只能取1000至5000的千元整数档。');
 const minimum=sellers.length?Math.min(...sellers.map(id=>quotes[id]!)) as FruitPrice:null,winners=sellers.filter(id=>quotes[id]===minimum),income=zeroes(sellers);
 for(const id of winners)income[id]=fruitMoney(minimum!*10,winners.length);
 return {fruit,hidden,sellers,minimum,winners,quotes:{...quotes},income};
}
function resolveFruit(s:FruitState):FruitState {
 const n=copy(s),ids=s.players.map(p=>p.id),income=zeroes(ids),markets=s.fruits.map(fruit=>settleFruitMarket(fruit,Object.fromEntries(ids.filter(id=>s.rights[id]!.includes(fruit)).map(id=>[id,s.quotes[id]![fruit]!])),s.secrets.some(v=>v.round===s.round&&v.fruit===fruit)));
 for(const market of markets){for(const id of market.sellers)income[id]=addFruit(income[id]!,market.income[id]!);if(market.hidden)n.sealedIds=[...new Set([...n.sealedIds,...market.sellers])];}
 for(const id of ids)n.balances[id]=addFruit(n.balances[id]!,income[id]!);
 const betrayals:FruitReceipt['betrayals']=[];
 for(const pact of s.shouts.filter(p=>p.round===s.round&&p.kind==='CARTEL'&&p.members.length>1)){
  const market=markets.find(m=>m.fruit===pact.fruit)!;
  for(const actorId of pact.members)if((market.quotes[actorId]??5000)<5000&&compareFruit(market.income[actorId]??fruitMoney(0),fruitMoney(0))>0)for(const victimId of pact.members.filter(id=>id!==actorId)){
   if(betrayals.some(b=>b.actorId===actorId&&b.victimId===victimId&&b.fruit===pact.fruit))continue;
   betrayals.push({actorId,victimId,fruit:pact.fruit,hidden:market.hidden});
   // A third seller's sealed income is not evidence identifying the undercutter.
   // In a two-stall market, own zero income plus the public other stall identifies it.
   if(market.hidden&&(market.sellers.length!==2||compareFruit(market.income[victimId]??fruitMoney(0),fruitMoney(0))!==0))continue;
   const edge=n.relationships[victimId]?.[actorId];if(edge){edge.trust=Math.max(-100,edge.trust-32);edge.grudge=clamp(edge.grudge+40);}
   const victim=n.players.find(p=>p.id===victimId)!;
   if(!victim.isHuman){const psyche=evolvePsyche(readPsyche(victim.psyche,victim),victim,{id:`fruit:${s.matchId}:${s.round}:${actorId}:${victimId}:${pact.fruit}`,kind:'BETRAYED',day:s.day,round:s.round,gameId:'fruitStand',gameName:'水果摊',severity:75,targetId:actorId});victim.psyche={...psyche,grudge:Math.max(psyche.grudge,edge?.grudge??0)};}
  }
 }
 n.history.push({round:s.round,markets,income,balances:{...n.balances},sealedIds:[...n.sealedIds],betrayals});
 if(n.loopholes)n.loopholes={...n.loopholes,uses:n.loopholes.uses.map(u=>{if(u.round!==s.round)return u;const earned=markets.some(m=>m.hidden&&m.winners.length===1&&m.winners[0]===u.humanId&&m.minimum!<5000&&s.shouts.some(p=>p.round===s.round&&p.fruit===m.fruit&&p.kind==='CARTEL'&&p.members.includes(u.humanId)&&p.members.length>1));return {...u,fulfilled:earned,benefit:earned};})};
 n.status=s.round===4?'FINISHED':'ROUND_RESULT';n.turn='';return n;
}
export function quoteFruit(s:FruitState,id:string,prices:Partial<Record<FruitId,FruitPrice>>):FruitState {
 if(s.status!=='PRICING'||s.turn!==id||s.quotes[id])throw Error('尚未轮到此席封价。');const rights=s.rights[id]!;
 if(!record(prices)||Object.keys(prices).length!==2||Object.keys(prices).some(k=>!rights.includes(k as FruitId))||rights.some(f=>!FRUIT_PRICES.includes(prices[f]!)))throw Error('两种自有水果都须各填一个合法价格。');
 const n=copy(s);n.quotes[id]=copy(prices);n.commands.push({kind:'QUOTE',actorId:id,prices:copy(prices)});
 const next=s.players.find(p=>p.id!==owner(s)&&!n.quotes[p.id])??s.players.find(p=>!n.quotes[p.id]);if(next){n.turn=next.id;return n;}return resolveFruit(n);
}
export function advanceFruitRound(s:FruitState):FruitState {if(s.status!=='ROUND_RESULT'||s.round>=4)throw Error('本轮尚未结清。');const n=copy(s);n.round++;n.status='PREPARE';n.turn=owner(s);n.quotes={};n.commands.push({kind:'ADVANCE'});return n;}
export function canPeekFruit(s:FruitState,id:string,targetId?:string,fruit?:FruitId):boolean {
 try{demandWindow(s,id);if(s.status!=='PRICING'||!person(s,id).pieces.length||s.modifier?.disablePieceBurn||s.burnRounds[id]?.includes(s.round))return false;
  return s.players.some(p=>p.id!==id&&(!targetId||p.id===targetId)&&s.rights[id]!.some(f=>(!fruit||f===fruit)&&s.rights[p.id]!.includes(f)&&s.quotes[p.id]?.[f]!==undefined));
 }catch{return false;}
}
export function burnFruitDue(s:FruitState,id:string,targetId:string,fruit:FruitId):FruitState {if(!canPeekFruit(s,id,targetId,fruit))throw Error('尽调须在本人封价前，核查已封价同果对手；每轮一次且须有匹斯。');const n=copy(s);n.peeks[id]={round:s.round,targetId,fruit,band:fruitBand(s.quotes[targetId]![fruit]!)};n.burnRounds[id]=[...(n.burnRounds[id]??[]),s.round];n.players=n.players.map(p=>p.id===id?{...p,pieces:p.pieces.slice(1)}:p);n.commands.push({kind:'PEEK',actorId:id,targetId,fruit});return n;}
export function planFruitCartel(s:FruitState,id:string):FruitState {demandWindow(s,id);if(!person(s,id).isHuman||s.loopholes?.uses.some(u=>u.round===s.round))throw Error('本轮已登记。');const n=copy(s);n.loopholes={version:1,uses:[...(n.loopholes?.uses??[]),{gameId:'fruitStand',round:s.round,humanId:id,accepted:true}]};n.commands.push({kind:'PLAN',actorId:id});return n;}

/** Secret markets are projected without even touching their prices/winners/income. */
function projectMarket(m:FruitMarketReceipt){if(m.hidden)return{fruit:m.fruit,hidden:true as const,sellers:[...m.sellers]};return{fruit:m.fruit,hidden:false as const,sellers:[...m.sellers],minimum:m.minimum,winners:[...m.winners],quotes:{...m.quotes},income:{...m.income}};}
export function getFruitPublicHistory(s:FruitState,viewerId:string){return s.history.map(h=>({round:h.round,markets:h.markets.map(projectMarket),ownIncome:h.income[viewerId]??fruitMoney(0),ownBalance:h.balances[viewerId]??fruitMoney(0),betrayals:h.betrayals.filter(b=>!b.hidden).map(b=>({actorId:b.actorId,victimId:b.victimId,fruit:b.fruit}))}));}
export function getFruitPublicView(s:FruitState,viewerId='human') {
 const viewer=person(s,viewerId),peek=s.peeks[viewerId],latest=getFruitPublicHistory(s,viewerId).at(-1);
 return {gameId:s.gameId,round:s.round,status:s.status,turn:s.turn,fruits:[...s.fruits],ownId:viewerId,ownRights:[...s.rights[viewerId]!],ownBalance:s.balances[viewerId]!,ownQuotes:{...(s.quotes[viewerId]??{})},
  actors:s.players.map(p=>({id:p.id,name:p.name,codename:p.codename,rights:[...s.rights[p.id]!],ready:!!s.quotes[p.id],balance:p.id===viewerId||!s.sealedIds.includes(p.id)?s.balances[p.id]!:null})),
  shouts:s.shouts.filter(p=>p.round===s.round).map(p=>copy(p)),secrets:s.secrets.filter(p=>p.round===s.round).map(p=>({...p})),changes:s.changes.filter(p=>p.round===s.round).map(p=>({...p})),
  peek:peek&&peek.round===s.round?{...peek}:null,canDue:canPeekFruit(s,viewerId),secretUsed:s.secretUsed.includes(viewerId),changeUsed:s.changeUsed.includes(viewerId),changeAfterSecret:s.secrets.some(p=>p.round===s.round&&p.actorId===viewerId),planned:!!s.loopholes?.uses.some(u=>u.round===s.round&&u.humanId===viewerId),history:getFruitPublicHistory(s,viewer.id),latest,
  rankingIds:s.status==='FINISHED'?fruitRanking(s):null};
}
/** The actor owns this cognition and its own aggregate assets. No opponent private field is copied. */
export function buildFruitObservation(s:FruitState,id:string) {
 const actor=person(s,id),peek=s.peeks[id];return {actor:copy(actor),actorId:id,difficulty:s.difficulty??'pro',round:s.round,rights:[...s.rights[id]!],fruits:[...s.fruits],ownBalance:s.balances[id]!,actors:s.players.map(p=>({id:p.id,name:p.name,rights:[...s.rights[p.id]!],balance:p.id===id||!s.sealedIds.includes(p.id)?s.balances[p.id]!:null})),history:getFruitPublicHistory(s,id),shouts:s.shouts.filter(v=>v.round===s.round).map(p=>copy(p)),relationships:copy(s.relationships[id]??{}),peek:peek?.round===s.round?{...peek}:null,secretUsed:s.secretUsed.includes(id),changeUsed:s.changeUsed.includes(id),secretThisRound:s.secrets.some(p=>p.actorId===id&&p.round===s.round)};
}
export type FruitObservation=ReturnType<typeof buildFruitObservation>;
export interface FruitDecision {kind:'QUOTE';prices:Partial<Record<FruitId,FruitPrice>>}
export function fruitUtilityCandidates(o:FruitObservation):AiCandidate<FruitDecision>[] {
 const collapse=mentalPolicy(o.actor,{gameId:'fruitStand',round:o.round})?.collapse;if(collapse==='ALL_IN'||collapse==='FOLLOW'){const prices=Object.fromEntries(o.rights.map(fruit=>[fruit,collapse==='ALL_IN'?1000:o.shouts.some(p=>p.kind==='CARTEL'&&p.fruit===fruit&&p.members.includes(o.actorId)&&p.members.length>1)?5000:2000])) as Partial<Record<FruitId,FruitPrice>>;return [{action:{kind:'QUOTE',prices},baseScore:100,tags:[collapse==='ALL_IN'?'offense':'defense'],label:'高压既定报价',decisive:true}];}
 const quotes:Partial<Record<FruitId,FruitPrice>>[]=o.rights.reduce<Partial<Record<FruitId,FruitPrice>>[]>((rows,fruit)=>rows.flatMap(row=>FRUIT_PRICES.map(price=>({...row,[fruit]:price}))),[{}]);
 return quotes.map(prices=>{let gain=0,cooperation=0,low=false,breach=false;for(const fruit of o.rights){const price=prices[fruit]!,rivals=o.actors.filter(p=>p.id!==o.actorId&&p.rights.includes(fruit));let survive=1,ties=0;
  for(const rival of rivals){const history=o.history.flatMap(h=>h.markets).filter(m=>m.fruit===fruit&&!m.hidden),known=history.flatMap(m=>!m.hidden&&m.quotes[rival.id]!==undefined?[m.quotes[rival.id]!]:[]);let distribution=FRUIT_PRICES.map(p=>1+known.filter(v=>v===p).length*2);if(o.peek?.targetId===rival.id&&o.peek.fruit===fruit)distribution=distribution.map((v,i)=>fruitBand(FRUIT_PRICES[i]!)===o.peek!.band?v:0);const total=distribution.reduce((a,b)=>a+b,0);survive*=distribution.reduce((n,p,i)=>n+(FRUIT_PRICES[i]!>=price?p:0),0)/Math.max(1,total);ties+=distribution[FRUIT_PRICES.indexOf(price)]!/Math.max(1,total);}
  gain+=price*10*survive/(1+ties);const pact=o.shouts.find(s=>s.fruit===fruit&&s.kind==='CARTEL'&&s.members.includes(o.actorId));if(pact){if(price===5000)cooperation+=o.actor.personality.loyalty*7;else breach=true;}low||=price<=2000;
 }
 return {action:{kind:'QUOTE',prices},baseScore:12+gain/1200+cooperation,tags:breach?['betray','bluff','offense']:cooperation?['cooperate','control']:low?['offense','control']:['defense'],label:breach?'重报价格争客流':cooperation?'维持高价协定':'封存经营报价'};});
}
export function chooseFruitAction(o:FruitObservation,rng:RandomSource=createSeededRng(0)):FruitDecision {
 if(o.actor.aiBrain?.enabled)return chooseUtilityAction({gameId:'fruitStand',actor:o.actor,difficulty:o.difficulty,round:o.round},fruitUtilityCandidates(o),rng);
 const policy=mentalPolicy(o.actor,{round:o.round,gameId:'fruitStand'}),traits=mentalPersonality(o.actor,{round:o.round,gameId:'fruitStand'}),memory=mentalMemory(o.actor),prices:Partial<Record<FruitId,FruitPrice>>={};
 for(const fruit of o.rights){const sellers=o.actors.filter(p=>p.rights.includes(fruit)),pact=o.shouts.find(p=>p.kind==='CARTEL'&&p.fruit===fruit&&p.members.includes(o.actorId)&&p.members.length>1),threat=o.shouts.some(p=>p.fruit===fruit&&p.kind==='THREAT'&&p.actorId!==o.actorId);let price:FruitPrice;
  if(policy?.collapse==='ALL_IN')price=1000;
  else if(policy?.collapse==='FOLLOW')price=pact?5000:2000;
  else if(o.difficulty==='rookie')price=FRUIT_PRICES[Math.floor(rng()*5)]!;
  else if(pact){const edge=o.relationships[pact.actorId],chance=policy?.noFirstBetrayal&&!(edge&&edge.grudge>=35)?0:Math.max(.02,Math.min(.9,.15+(1-traits.loyalty)*.42+traits.risk*.15+(edge?.grudge??0)/350+memory.betrayal*.08));price=rng()<chance?(o.difficulty==='god'&&sellers.length>2?3000:4000):5000;}
  else {const publicRounds=o.history.flatMap(h=>h.markets).filter(m=>m.fruit===fruit&&!m.hidden),mins=publicRounds.map(m=>m.hidden?3000:m.minimum??3000),average=mins.length?mins.reduce((a,b)=>a+b,0)/mins.length:4000,base=o.difficulty==='god'?Math.max(1000,average-1000):Math.max(1000,average+(rng()<.45?-1000:0));price=FRUIT_PRICES.reduce((a,b)=>Math.abs(b-base)<Math.abs(a-base)?b:a);if(threat&&rng()<.65)price=Math.max(1000,price-1000) as FruitPrice;}
  if(sellers.some(p=>p.id!==o.actorId&&(o.relationships[p.id]?.grudge??0)>=35))price=o.difficulty==='god'?1000:2000;
  if(o.peek?.fruit===fruit){const limit=o.peek.band==='LOW'?1000:o.peek.band==='MID'?2000:3000;if(o.difficulty!=='rookie')price=Math.min(price,limit) as FruitPrice;}
  prices[fruit]=price;
 }
 return {kind:'QUOTE',prices};
}
/** Skills use the same fair observation as prices, never sealed rival orders. */
export function applyFruitAiTurn(s:FruitState):FruitState|null {
 if(s.status==='PREPARE')return person(s,s.turn).isHuman?null:openFruitPricing(s);
 if(s.status!=='PRICING'||person(s,s.turn).isHuman)return null;
 let n=s;const id=s.turn,rng=createSeededRng(`${s.rngSeed}:fruit-ai:${s.round}:${id}`),o=buildFruitObservation(s,id),traits=mentalPersonality(o.actor,{round:o.round,gameId:'fruitStand'});
 if(o.actor.aiBrain?.enabled){
  type ChangePlan={kind:'HOLD'}|{kind:'CHANGE';from:FruitId;to:FruitId};const changes:AiCandidate<ChangePlan>[]=[{action:{kind:'HOLD'},baseScore:15,tags:['defense'],label:'保留经营权'}];
  if(!o.changeUsed&&!o.secretThisRound&&o.round>=2)for(const from of o.rights)for(const to of o.fruits.filter(f=>!o.rights.includes(f))){const before=o.actors.filter(p=>p.rights.includes(from)).length,after=o.actors.filter(p=>p.rights.includes(to)).length+1;changes.push({action:{kind:'CHANGE',from,to},baseScore:15+(before-after)*5,tags:['control','defense'],label:'转移经营拥挤市场'});}
  const change=chooseUtilityAction({gameId:'fruitStand',actor:o.actor,difficulty:o.difficulty,round:o.round},changes,rng);if(change.kind==='CHANGE')n=changeFruit(n,id,change.from,change.to);
  type SecretPlan={kind:'PUBLIC'}|{kind:'SECRET';fruit:FruitId};const after=buildFruitObservation(n,id),secretPlans:AiCandidate<SecretPlan>[]=[{action:{kind:'PUBLIC'},baseScore:18,tags:['cooperate','defense'],label:'保留市场公开'}];
  if(!after.secretUsed&&after.round>=2)for(const fruit of after.rights){const pact=after.shouts.some(p=>p.fruit===fruit&&p.kind==='CARTEL'&&p.members.includes(id));secretPlans.push({action:{kind:'SECRET',fruit},baseScore:16+(pact?5:0)+after.actor.personality.risk*5,tags:['bluff','control'],label:'封存市场信息'});}
  const secret=chooseUtilityAction({gameId:'fruitStand',actor:after.actor,difficulty:after.difficulty,round:after.round},secretPlans,rng);if(secret.kind==='SECRET')n=secretFruit(n,id,secret.fruit);
  return quoteFruit(n,id,chooseFruitAction(buildFruitObservation(n,id),rng).prices);
 }
 if(!o.changeUsed&&!o.secretThisRound&&o.round>=2&&rng()<.35){const from=[...o.rights].sort((a,b)=>o.actors.filter(p=>p.rights.includes(b)).length-o.actors.filter(p=>p.rights.includes(a)).length)[0]!,to=o.fruits.filter(f=>!o.rights.includes(f)).sort((a,b)=>o.actors.filter(p=>p.rights.includes(a)).length-o.actors.filter(p=>p.rights.includes(b)).length)[0];if(to)n=changeFruit(n,id,from,to);}
 if(!o.secretUsed&&o.round>=2&&rng()<.2+traits.risk*.35){const rights=n.rights[id]!,fruit=rights.find(f=>o.shouts.some(p=>p.fruit===f&&p.kind==='CARTEL'&&p.members.includes(id)))??rights[0]!;n=secretFruit(n,id,fruit);}
 return quoteFruit(n,id,chooseFruitAction(buildFruitObservation(n,id),rng).prices);
}
export function fruitRanking(s:FruitState):string[]{return [...s.players].sort((a,b)=>compareFruit(s.balances[b.id]!,s.balances[a.id]!)||a.codename.localeCompare(b.codename)||a.id.localeCompare(b.id)).map(p=>p.id);}
export function getFruitLedger(s:FruitState,viewerId='human'):LedgerFrame {
 const events:LedgerFrame['events']=[];
 for(const shout of s.shouts)events.push({id:`shout:${shout.round}:${shout.actorId}`,actorId:shout.actorId,round:shout.round,kind:'cooperate',label:`${FRUIT_NAMES[shout.fruit]}${shout.kind==='CARTEL'?'高价联盟公开邀约':'压价警告'}`});
 for(const h of s.history){for(const m of h.markets){if(m.hidden)continue;for(const id of m.sellers){events.push({id:`quote:${h.round}:${m.fruit}:${id}`,actorId:id,round:h.round,kind:'bid',value:m.quotes[id]!,label:`${FRUIT_NAMES[m.fruit]}公开售价`},{id:`income:${h.round}:${m.fruit}:${id}`,actorId:id,round:h.round,kind:'chips',value:numberFruit(m.income[id]!),label:`${FRUIT_NAMES[m.fruit]}营收${formatFruitMoney(m.income[id]!)}元`});}}if(h.markets.some(m=>m.hidden))events.push({id:`own:${h.round}:${viewerId}`,actorId:viewerId,round:h.round,kind:'chips',value:numberFruit(h.income[viewerId]??fruitMoney(0)),label:'本人收到的封存账款合计（仅本人）'});for(const b of h.betrayals.filter(b=>!b.hidden))events.push({id:`breach:${h.round}:${b.actorId}:${b.victimId}:${b.fruit}`,actorId:b.actorId,round:h.round,kind:'pact_broken',label:`${FRUIT_NAMES[b.fruit]}背离高价约定`});}
 return {gameId:s.gameId,matchId:s.matchId,round:s.round,actors:s.players.map(p=>({id:p.id,name:p.name})),events};
}
/** Host-wide psychology facts are deliberately stricter than a viewer's own receipt. */
export function getFruitPsychFacts(s:FruitState):PublicPsychFact[]{return s.history.map(h=>{const markets=h.markets.filter(m=>!m.hidden),profit:Record<string,number>={},wins:string[]=[];for(const m of markets)for(const id of m.sellers){profit[id]=(profit[id]??0)+numberFruit(m.income[id]!);if(m.winners.includes(id))wins.push(id);}return {round:h.round,wins:[...new Set(wins)],losses:[],profit,heavy:[],cooperative:[],...(h.markets.some(m=>m.hidden)?{scoringHidden:true}:{})};});}
export function getFruitResult(s:FruitState):MainMatchResult {
 if(s.status!=='FINISHED')throw Error('四轮市场尚未清算。');const rankingIds=fruitRanking(s),human=owner(s),ownBetrayals=s.history.flatMap(h=>h.betrayals).filter(b=>b.actorId===human),ownSecrets=s.secrets.filter(p=>p.actorId===human).length;
 return {gameId:s.gameId,matchId:s.matchId,rankingIds,winnerIds:[rankingIds[0]!],loserId:rankingIds.at(-1)!,detainedPlayerId:rankingIds.at(-2),pieceRewards:{},breaches:[],playerStatsDelta:{bluffsAttempted:ownBetrayals.length,bluffsCaught:0,betrayalsCommitted:ownBetrayals.length,piecesBurned:s.burnRounds[human]?.length??0},profileDelta:{fruitRounds:s.history.length,fruitUndercuts:new Set(ownBetrayals.map(p=>p.fruit)).size,fruitCartels:s.shouts.filter(p=>p.actorId===human&&p.kind==='CARTEL').length,fruitSecrets:ownSecrets,fruitChanges:s.changes.filter(p=>p.actorId===human).length,fruitDueChecks:s.burnRounds[human]?.length??0,fruitRevenue:numberFruit(s.balances[human]!)},summaryLog:[`四轮清算：${person(s,rankingIds[0]!).name}营收位列第一。`,...s.history.map(h=>`第${h.round}轮完成${h.markets.length}种水果分账${h.markets.some(m=>m.hidden)?'；部分成交账款封存。':'。'}`)]};
}
export function getFruitRecap(runtime:PluginRuntimeSnapshot,_players:readonly Player[],viewerId='human'):RoundRecap|null {
 const s=runtime.state as FruitState,h=s.history.at(-1);if(!h)return null;const hidden=h.markets.some(m=>m.hidden),publicMarkets=h.markets.filter(m=>!m.hidden),publicWinners=[...new Set(publicMarkets.flatMap(m=>m.winners))],winnerTitle=hidden?'市场已结清 · 部分账款封存':publicWinners.length?`${publicWinners.map(id=>person(s,id).name).join('、')} 分得客流`:'本轮无人经营';
 const rows=s.players.map(p=>{if(p.id!==viewerId&&(h.sealedIds.includes(p.id)||h.markets.some(m=>m.hidden&&m.sellers.includes(p.id))))return{actorId:p.id,name:p.name,delta:0,total:0,unit:'元',text:'账款封存',tone:'neutral',winner:false} satisfies RecapHighlight;const delta=h.income[p.id]!,total=h.balances[p.id]!,r=highlight(p.id,p.name,numberFruit(delta),numberFruit(total),'元',!hidden&&publicWinners.includes(p.id));return{...r,text:`+${formatFruitMoney(delta)} 元 → ${formatFruitMoney(total)} 元`};});
 const own=rows.find(r=>r.actorId===viewerId)!;return {id:recapId(runtime,h.round),gameId:s.gameId,round:h.round,roundLabel:`第 ${h.round} 轮水果分账`,winnerTitle,reasonSummary:publicMarkets.map(m=>`${FRUIT_NAMES[m.fruit]}${m.minimum??0}元最低，${m.winners.length}席${m.winners.length===1?'独享':'均分'}10客流`).join('；')+(hidden?'；隐价市场成交细节封存':''),playerDelta:own?.text??'本轮未经营',highlights:prioritizeHighlights(rows,viewerId,rows.length),mode:'popup',details:h.markets.map(m=>m.hidden?`${FRUIT_NAMES[m.fruit]}：成交价、赢家与他人入账封存`:`${FRUIT_NAMES[m.fruit]}：${m.winners.map(id=>person(s,id).name).join('、')||'无人'}，${m.minimum??0}元×10客流${m.winners.length>1?`÷${m.winners.length}`:''}`)};
}
function replayFruit(s:FruitState):boolean {
 if(s.commands.length>256)return false;let r=createFruitStand({...s,relationships:s.startRelationships,players:s.players.map(p=>({...p,pieces:[{id:'audit',source:'TRADE',glyphId:'NONE',isFlipped:false,rotation:0}]}))});
 for(const c of s.commands){if(c.kind==='OPEN')r=openFruitPricing(r);else if(c.kind==='ADVANCE')r=advanceFruitRound(r);else if(c.kind==='QUOTE')r=quoteFruit(r,c.actorId,c.prices);else if(c.kind==='SHOUT')r=shoutFruit(r,c.actorId,c.fruit,c.tone);else if(c.kind==='SECRET')r=secretFruit(r,c.actorId,c.fruit);else if(c.kind==='CHANGE')r=changeFruit(r,c.actorId,c.from,c.to);else if(c.kind==='PLAN')r=planFruitCartel(r,c.actorId);else if(c.kind==='PEEK'){r.players=r.players.map(p=>({...p,pieces:[{id:'audit',source:'TRADE',glyphId:'NONE',isFlipped:false,rotation:0}]}));r=burnFruitDue(r,c.actorId,c.targetId,c.fruit);}else return false;}
 const fields=['round','status','turn','fruits','rights','balances','quotes','shouts','secrets','changes','secretUsed','changeUsed','history','sealedIds','peeks','burnRounds'] as const,plans=(v:FruitState)=>(v.loopholes?.uses??[]).map(u=>({gameId:u.gameId,round:u.round,humanId:u.humanId,accepted:u.accepted,fulfilled:u.fulfilled,benefit:u.benefit}));
 return fields.every(k=>JSON.stringify(r[k])===JSON.stringify(s[k]))&&JSON.stringify(plans(r))===JSON.stringify(plans(s));
}
export function validateFruitRuntime(value:unknown,players?:readonly Player[],matchId?:string):value is FruitState {try{if(!record(value))return false;const s=value as unknown as FruitState;if(s.gameId!=='fruitStand'||s.rulesVersion!==1||!validM3Players(s.players,[4,8],players)||s.players.filter(p=>p.isHuman).length>1||typeof s.matchId!=='string'||matchId&&s.matchId!==matchId||!integer(s.rngSeed,0,0xffffffff)||!integer(s.day,1,100)||!integer(s.round,1,4)||!record(s.startRelationships)||!record(s.relationships)||!Array.isArray(s.commands)||!Array.isArray(s.contracts)||!Array.isArray(s.socialSignals)||!['rookie','pro','god'].includes(s.difficulty??'pro'))return false;return replayFruit(s);}catch{return false;}}
