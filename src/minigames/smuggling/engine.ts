import {chefResourceMap} from '../../season/chefModifiers';
import {registerEngineRuntime} from '../../v2/engineRuntimeRegistry';
import type {MainMatchInitContext} from '../../v2/pluginTypes';
import type {MainMatchResult,ContractBreach} from '../../types/mainMatch';
import type {Player} from '../../types/game';
import type {LedgerFrame} from '../../v3/ledger';
import {createSeededRng,shuffle,type RandomSource} from '../../utils/rng';
import {validM3Players,record} from '../../m3/validation';
import {validateTacticalTerms} from '../../m2/persistence';
import {adjustRelationship,breakContract} from '../../ai/relationships';
import {mentalPolicy,mentalPersonality} from '../../v3/psychology/decision';
import {readPsyche,evolvePsyche,psycheRelationship} from '../../v3/psychology/engine';
import {resolveIntelDirective} from '../../v3/intrigue/intel';
import {latestLoophole,changeLoophole,type WithLoopholes} from '../../v3/intrigue/loopholeTypes';
import {chooseUtilityAction,type AiCandidate} from '../../ai/kernel';

/** One integer unit is 1/12 ten-thousand yuan. Thirds remain exact at final division. */
export const MONEY_SCALE=12;
export type SmugglingTeam='A'|'B';
export type CargoBand='EMPTY'|'LOW'|'MID'|'HIGH';
export type ScanBand='空箱'|'轻载'|'重载';
export interface SmugglingPlan {round:number;attackTeam:SmugglingTeam;smugglerId:string;inspectorId:string}
export interface SmugglingHistory extends SmugglingPlan {amount:number;decision:'PASS'|'DOUBT';suspicion:number|null;compensation:number;outcome:'PASS'|'SEIZED'|'COMPENSATED';tipExposed?:{sellerId:string;smugglerId:string};safeTotals:{A:number;B:number}}
export interface SmugglingTip {round:number;sellerId:string;smugglerId:string;inspectorId:string;band:CargoBand;kind:'PASS'|'REBATE';accepted:boolean;willHonor:boolean;willExpose:boolean;exposed:boolean;fulfilled:boolean;benefit:boolean;promiseRound:number|null}
export interface SmugglingState extends MainMatchInitContext,WithLoopholes {
  gameId:'smuggling';rulesVersion:1;round:number;actionPoints:number;status:'LOAD'|'INSPECT'|'ROUND_RESULT'|'FINISHED';
  teamById:Record<string,SmugglingTeam>;schedule:SmugglingPlan[];
  safe:Record<string,number>;enemy:Record<string,number>;contribution:Record<string,number>;
  privateLoad:number|null;teamClues:Record<string,CargoBand>;
  scans:Record<string,{round:number;band:ScanBand}>;scanRounds:Record<string,number[]>;
  tips:SmugglingTip[];history:SmugglingHistory[];
  settlement:{winningTeam:SmugglingTeam|null;shares:Record<string,number>;before:{A:number;B:number}}|null;
  breaches:ContractBreach[];keptPacts:{contractId:string;round:number}[];
}
const copy=<T,>(v:T):T=>structuredClone(v);
const int=(v:unknown,min=0,max=1000000):v is number=>Number.isSafeInteger(v)&&Number(v)>=min&&Number(v)<=max;
const amount=(v:unknown,max=100):v is number=>int(v,0,max)&&Number(v)%10===0;
const flip=(t:SmugglingTeam):SmugglingTeam=>t==='A'?'B':'A';
export const money=(units:number)=>units/MONEY_SCALE;
export function cargoBand(n:number):CargoBand {return n===0?'EMPTY':n<=30?'LOW':n<=60?'MID':'HIGH';}
export function scanBand(n:number):ScanBand{return n===0?'空箱':n<=40?'轻载':'重载';}
export const currentSmugglingPlan=(s:SmugglingState)=>s.schedule[s.round-1]!;
const humanId=(s:SmugglingState)=>s.players.find(p=>p.isHuman)!.id;
const actor=(s:SmugglingState,id:string)=>{const p=s.players.find(p=>p.id===id);if(!p)throw Error('该席位不在本场。');return p;};
function teamSum(s:Pick<SmugglingState,'teamById'|'safe'|'enemy'>,field:'safe'|'enemy',team:SmugglingTeam):number {return Object.keys(s.teamById).filter(id=>s.teamById[id]===team).reduce((n,id)=>n+s[field][id]!,0);}
export function createSmuggling(ctx:MainMatchInitContext):SmugglingState {
  if(!validM3Players(ctx.players,[4,8])||ctx.players.filter(p=>p.isHuman).length!==1)throw Error('走私通关需要4至8人，其中一名为核查席。');
  const players=copy(ctx.players).map(p=>({...p,tempChips:0})),human=players.find(p=>p.isHuman)!,rng=createSeededRng(`${ctx.rngSeed??1}:smuggling-seats`),others=shuffle(players.filter(p=>!p.isHuman).map(p=>p.id),rng),a=[human.id,...others.slice(0,Math.ceil(players.length/2)-1)],b=others.slice(a.length-1),mates=a.slice(1);
  const teamById=Object.fromEntries(players.map(p=>[p.id,a.includes(p.id)?'A':'B'])) as Record<string,SmugglingTeam>;
  const schedule:SmugglingPlan[]=Array.from({length:8},(_,i)=>{const k=Math.floor(i/2),odd=i%2===0;return {round:i+1,attackTeam:odd?'A':'B',smugglerId:odd?(k%2===0?human.id:mates[Math.floor(k/2)%mates.length]!):b[k%b.length]!,inspectorId:odd?b[[0,1,1,2][k]!%b.length]!:(k%2===0?human.id:mates[(Math.floor(k/2)+1)%mates.length]!)}});
  const data:MainMatchInitContext={players,contracts:copy(ctx.contracts),relationships:copy(ctx.relationships),socialSignals:copy(ctx.socialSignals),day:ctx.day,matchId:ctx.matchId,difficulty:ctx.difficulty??'pro',rngSeed:ctx.rngSeed??1,m2Enabled:ctx.m2Enabled??false,...(ctx.modifier?{modifier:copy(ctx.modifier)}:{}),...(ctx.profileSnapshot?{profileSnapshot:copy(ctx.profileSnapshot)}:{})};
  const map=(v:number)=>Object.fromEntries(players.map(p=>[p.id,v]));
  return {...data,gameId:'smuggling',rulesVersion:1,round:1,actionPoints:0,status:'LOAD',teamById,schedule,safe:chefResourceMap(players,1200,600),enemy:chefResourceMap(players,3600,1200),contribution:map(0),privateLoad:null,teamClues:{},scans:{},scanRounds:{},tips:[],history:[],settlement:null,breaches:[],keptPacts:[]};
}
/** Every AI consumes exactly this actor-local observation, never the judge's cargo. */
export function buildSmugglingObservation(s:SmugglingState,id:string){
  const p=actor(s,id),plan=currentSmugglingPlan(s),tip=s.tips.find(t=>t.accepted&&t.round===s.round&&t.inspectorId===id);
  return {actor:copy(p),actorId:id,matchId:s.matchId,day:s.day,round:s.round,difficulty:s.difficulty??'pro',role:id===plan.smugglerId?'SMUGGLER':id===plan.inspectorId?'INSPECTOR':'OBSERVER',plan:{...plan},ownEnemy:money(s.enemy[id]!),ownSafe:money(s.safe[id]!),ownTeam:s.teamById[id]!,
    teamSafe:money(teamSum(s,'safe',s.teamById[id]!)),teamById:{...s.teamById},history:s.history.map(h=>({round:h.round,smugglerId:h.smugglerId,inspectorId:h.inspectorId,amount:h.amount,decision:h.decision,suspicion:h.suspicion,outcome:h.outcome})),
    lawfulBand:s.scans[id]?.round===s.round?s.scans[id]!.band:tip?.band??null,
    teamBand:s.teamClues[id]??null,
    promises:s.tips.filter(t=>t.accepted&&t.kind==='PASS'&&t.promiseRound===s.round&&t.inspectorId===id&&t.sellerId===plan.smugglerId).map(t=>({willHonor:t.willHonor})),
    contracts:s.contracts.filter(c=>s.m2Enabled&&!c.isBroken&&c.dayCreated===s.day&&c.members.includes(id)&&s.round<=(c.tactical?.roundsCovered??0)).map(c=>({type:c.tactical?.type,partnerId:c.members.find(n=>n!==id)!,betrays:c.plannedBetrayerIds.includes(id),signal:c.tactical?.signal})),relations:copy(s.relationships[id]??{})};
}
export type SmugglingObservation=ReturnType<typeof buildSmugglingObservation>;
export function chooseSmugglingLoad(o:SmugglingObservation,rng:RandomSource):number {
  const max=Math.min(100,Math.floor(o.ownEnemy/10)*10),policy=mentalPolicy(o.actor,{gameId:'smuggling',round:o.round}),p=mentalPersonality(o.actor,{gameId:'smuggling',round:o.round});if(max<=0)return 0;
  if(policy?.collapse==='FOLLOW')return 0;if(policy?.collapse==='ALL_IN')return max;
  const inspections=o.history.filter(h=>h.inspectorId===o.plan.inspectorId),doubts=inspections.filter(h=>h.decision==='DOUBT'),rate=doubts.length/Math.max(1,inspections.length);
  if(o.actor.aiBrain?.enabled){
    const doubtChance=(doubts.length+1)/(inspections.length+2),guesses=doubts.length?doubts.map(h=>h.suspicion??50):[20,40,60,80,100],options:AiCandidate<number>[]=[];
    for(let load=0;load<=max;load+=10){const againstDoubt=guesses.reduce((n,b)=>n+(load>0&&b>=load?-load:load+b/2),0)/guesses.length,ev=(1-doubtChance)*load+doubtChance*againstDoubt,reserve=(load/Math.max(10,o.ownEnemy))*(9-o.round)*3;options.push({action:load,baseScore:Math.max(2,60+ev*.6-reserve),tags:load===0?['bluff','control']:load>=70?['offense']:['defense'],label:load===0?'空箱诱查':load>=70?'满载突破':'分批转运'});}
    return chooseUtilityAction({gameId:'smuggling',actor:o.actor,difficulty:o.difficulty,round:o.round,matchId:o.matchId},options,rng);
  }
  if(o.difficulty==='rookie')return Math.min(max,Math.floor(rng()*6)*20);
  if(rate>=.5&&rng()<(o.difficulty==='god'?.7:.4))return 0;
  const last=doubts.at(-1)?.suspicion??40;
  if(o.difficulty==='god'&&last<max&&rng()<.65)return Math.min(max,last+10+Math.floor(rng()*Math.max(1,(max-last)/10))*10);
  const choices=[0,20,40,60,80,100].filter(v=>v<=max);return choices[Math.min(choices.length-1,Math.floor((rng()*.7+p.risk*.3)*choices.length))]!;
}
function bandValues(b:SmugglingObservation['lawfulBand']):number[]{
  if(b==='EMPTY'||b==='空箱')return [0];if(b==='LOW')return [10,20,30];if(b==='MID')return [40,50,60];if(b==='HIGH')return [70,80,90,100];if(b==='轻载')return [10,20,30,40];if(b==='重载')return [50,60,70,80,90,100];return [0,10,20,30,40,50,60,70,80,90,100];
}
export function chooseSmugglingInspection(o:SmugglingObservation,rng:RandomSource):{decision:'PASS'|'DOUBT';suspicion:number} {
  const command=resolveIntelDirective(o.actor,'smuggling',o.matchId)?.command as {kind:string}|undefined;
  if(command?.kind==='YIELD_AUCTION'||o.promises.some(p=>p.willHonor)||o.contracts.some(c=>c.type==='smuggle_cover'&&c.partnerId===o.plan.smugglerId&&!c.betrays))return {decision:'PASS',suspicion:0};
  const p=mentalPersonality(o.actor,{gameId:'smuggling',round:o.round});
  if(o.difficulty==='rookie'&&!o.actor.aiBrain?.enabled)return rng()<.4&&o.teamSafe>=25?{decision:'DOUBT',suspicion:50}:{decision:'PASS',suspicion:0};
  let values=bandValues(o.lawfulBand),weights=values.map(()=>1);
  if(!o.lawfulBand&&o.difficulty==='god'){
    const previous=o.history.filter(h=>h.smugglerId===o.plan.smugglerId);weights=values.map(v=>1+previous.filter(h=>h.amount===v).length*3);
  }
  const total=weights.reduce((a,b)=>a+b,0),mean=values.reduce((n,v,i)=>n+v*weights[i]!,0)/total;
  if(o.actor.aiBrain?.enabled){const options:AiCandidate<{decision:'PASS'|'DOUBT';suspicion:number}>[]=[{action:{decision:'PASS',suspicion:0},baseScore:Math.max(2,65-mean*.45),tags:['defense','cooperate'],decisive:!!o.lawfulBand&&values.every(a=>a===0),label:'放行保全金库'}];
    for(let b=10;b<=100;b+=10)if(o.teamSafe>=b/2){const ev=values.reduce((n,a,i)=>n+(a>0&&b>=a?a:-a-b/2)*weights[i]!,0)/total;options.push({action:{decision:'DOUBT',suspicion:b},baseScore:Math.max(2,65+ev*.45),tags:['callBluff',...(b>=70?['offense'as const]:['control'as const]),...((o.relations[o.plan.smugglerId]?.grudge??0)>40?['retaliate'as const]:[])],decisive:!!o.lawfulBand&&values.every(a=>a>0)&&b===Math.max(...values),label:'报额查扣'});}
    return chooseUtilityAction({gameId:'smuggling',actor:o.actor,difficulty:o.difficulty,round:o.round,matchId:o.matchId},options,rng);
  }
  const options=Array.from({length:10},(_,i)=>(i+1)*10).filter(b=>o.teamSafe>=b/2).map(b=>({b,value:values.reduce((n,a,i)=>n+(a>0&&b>=a?a:-a-b/2)*weights[i]!,0)/total+rng()*(o.difficulty==='god'?.2:5)})).sort((a,b)=>b.value-a.value);
  return options[0]&&options[0].value>-mean+(1-p.risk)*3?{decision:'DOUBT',suspicion:options[0].b}:{decision:'PASS',suspicion:0};
}
export function lockSmugglingLoad(s:SmugglingState,id:string,n:number):SmugglingState {
  if(s.status!=='LOAD'||currentSmugglingPlan(s).smugglerId!==id||!amount(n)||n*MONEY_SCALE>s.enemy[id]!)throw Error('装箱额须为余额内的0至100万，按10万递增；封箱后不可重填。');
  return {...s,privateLoad:n,status:'INSPECT',teamClues:Object.fromEntries(s.players.filter(p=>s.teamById[p.id]===s.teamById[id]&&p.id!==id).map(p=>[p.id,cargoBand(n)]))};
}
export function prepareSmugglingRound(s:SmugglingState,rng:RandomSource):SmugglingState {
  if(s.status!=='LOAD')return s;const plan=currentSmugglingPlan(s);return actor(s,plan.smugglerId).isHuman?s:lockSmugglingLoad(s,plan.smugglerId,chooseSmugglingLoad(buildSmugglingObservation(s,plan.smugglerId),rng));
}
function payTeam(safe:Record<string,number>,teamById:Record<string,SmugglingTeam>,team:SmugglingTeam,n:number,preferred:string):Record<string,number>{
  const ids=Object.keys(teamById).filter(id=>teamById[id]===team).sort((a,b)=>a===preferred?-1:b===preferred?1:a.localeCompare(b));if(ids.reduce((sum,id)=>sum+safe[id]!,0)<n)throw Error('阵营安全账户不足以预缴误查风险。');const next={...safe};let left=n;for(const id of ids){const paid=Math.min(left,next[id]!);next[id]!-=paid;left-=paid;}return next;
}
export function smugglingPayoff(a:number,decision:'PASS'|'DOUBT',b=0){
  if(!amount(a)||!['PASS','DOUBT'].includes(decision)||decision==='DOUBT'&&(!amount(b)||b<10))throw Error('查验金额无效。');
  const seized=decision==='DOUBT'&&a>0&&b>=a,compensation=decision==='DOUBT'&&!seized?b/2:0;
  return {outcome:decision==='PASS'?'PASS' as const:seized?'SEIZED' as const:'COMPENSATED' as const,compensation};
}
function transferRound(s:Pick<SmugglingState,'safe'|'enemy'|'contribution'|'teamById'>,plan:SmugglingPlan,a:number,decision:'PASS'|'DOUBT',b:number){
  const {outcome,compensation}=smugglingPayoff(a,decision,b);if(a*MONEY_SCALE>s.enemy[plan.smugglerId]!)throw Error('待运余额不足。');
  if(decision==='DOUBT'&&teamSum(s,'safe',flip(plan.attackTeam))<b/2*MONEY_SCALE)throw Error('误查保证金不足。');
  let safe={...s.safe};const enemy={...s.enemy,[plan.smugglerId]:s.enemy[plan.smugglerId]!-a*MONEY_SCALE},contribution={...s.contribution};
  if(outcome==='SEIZED'){safe[plan.inspectorId]!+=a*MONEY_SCALE;contribution[plan.inspectorId]!+=a*MONEY_SCALE;contribution[plan.smugglerId]!-=a*MONEY_SCALE;}
  else{safe[plan.smugglerId]!+=a*MONEY_SCALE;contribution[plan.smugglerId]!+=a*MONEY_SCALE;if(compensation){safe=payTeam(safe,s.teamById,flip(plan.attackTeam),compensation*MONEY_SCALE,plan.inspectorId);safe[plan.smugglerId]!+=compensation*MONEY_SCALE;contribution[plan.smugglerId]!+=compensation*MONEY_SCALE;contribution[plan.inspectorId]!-=compensation*MONEY_SCALE;}}
  return {safe,enemy,contribution,outcome,compensation};
}
function betrayal(s:SmugglingState,targetId:string,sellerId:string):SmugglingState {
  let relationships=adjustRelationship(s.relationships,targetId,sellerId,{trust:-35,grudge:40});
  const players=s.players.map(p=>{if(p.id!==targetId)return p;let psyche=evolvePsyche(readPsyche(p.psyche,p),p,{id:`${s.matchId}:tip:${s.round}:${targetId}`,kind:'BETRAYED',targetId:sellerId,day:s.day,round:s.round,gameId:'smuggling',gameName:'走私通关',severity:85});if(sellerId===humanId(s))psyche={...psyche,...psycheRelationship(psyche),trust:Math.max(0,((relationships[targetId]?.[sellerId]?.trust??0)+100)/2),grudge:relationships[targetId]?.[sellerId]?.grudge??psyche.grudge};return {...p,emotion:'tilt' as const,psyche,memory:{...p.memory,grudgeByTarget:{...p.memory.grudgeByTarget,[sellerId]:relationships[targetId]![sellerId]!.grudge}}};});return {...s,players,relationships};
}
export function canOfferSmugglingTip(s:SmugglingState,id:string,kind:'PASS'|'REBATE'):boolean {
  const p=currentSmugglingPlan(s);return s.status==='INSPECT'&&!!actor(s,id).isHuman&&id!==p.smugglerId&&id!==p.inspectorId&&s.teamById[id]===p.attackTeam&&!!s.teamClues[id]&&!latestLoophole(s,'smuggling',s.round)&&(kind==='REBATE'||s.schedule.some(next=>next.round>s.round&&next.smugglerId===id&&next.inspectorId===p.inspectorId));
}
export function offerSmugglingTip(s:SmugglingState,id:string,kind:'PASS'|'REBATE',rng:RandomSource):SmugglingState {
  if(!['PASS','REBATE'].includes(kind)||!canOfferSmugglingTip(s,id,kind))throw Error('只能在队友封箱后的旁观位交易；本轮一次，放行承诺须有对应后续当班。');
  const p=currentSmugglingPlan(s),buyer=actor(s,p.inspectorId),trust=s.relationships[buyer.id]?.[id]?.trust??0,roll=rng(),accepted=roll<Math.max(.15,Math.min(.96,.65+trust*.003))&&(kind!=='REBATE'||s.safe[buyer.id]!>=120),willHonor=rng()<Math.max(.12,Math.min(.95,.55+buyer.personality.loyalty*.4+trust*.002-(s.difficulty==='god'?.18:0))),willExpose=rng()<.35;
  const promise=s.schedule.find(next=>next.round>s.round&&next.smugglerId===id&&next.inspectorId===p.inspectorId);
  const tip:SmugglingTip={round:s.round,sellerId:id,smugglerId:p.smugglerId,inspectorId:p.inspectorId,kind,band:s.teamClues[id]!,accepted,willHonor,willExpose,exposed:false,fulfilled:false,benefit:false,promiseRound:kind==='PASS'?promise!.round:null};
  let next={...s,tips:[...s.tips,tip],loopholes:{version:1 as const,uses:[...(s.loopholes?.uses??[]),{gameId:'smuggling',round:s.round,humanId:id,targetId:p.inspectorId,accepted,countered:!accepted}]}};
  if(accepted&&kind==='REBATE')next={...next,safe:{...next.safe,[buyer.id]:next.safe[buyer.id]!-120,[id]:next.safe[id]!+120},contribution:{...next.contribution,[buyer.id]:next.contribution[buyer.id]!-120,[id]:next.contribution[id]!+120}};
  if(accepted){const players=next.players.map(a=>a.id===buyer.id?{...a,emotion:'smirk' as const,psyche:evolvePsyche(readPsyche(a.psyche,a),a,{id:`${s.matchId}:tip-buyer:${s.round}`,kind:'SAVED',day:s.day,round:s.round,gameId:'smuggling',gameName:'走私通关',targetId:id,severity:35})}:a);next={...next,players};}
  return next;
}
export function canScanSmuggling(s:SmugglingState,id:string):boolean{return s.status==='INSPECT'&&currentSmugglingPlan(s).inspectorId===id&&!s.modifier?.disablePieceBurn&&!s.scanRounds[id]?.includes(s.round)&&!!s.players.find(p=>p.id===id)?.pieces.length;}
export function burnSmugglingScan(s:SmugglingState,id:string):SmugglingState {
  if(!canScanSmuggling(s,id))throw Error('只有当班稽查官可扫描；需有匹斯且本轮未使用。');
  return {...s,players:s.players.map(p=>p.id===id?{...p,pieces:p.pieces.slice(1)}:p),scans:{...s.scans,[id]:{round:s.round,band:scanBand(s.privateLoad!)}},scanRounds:{...s.scanRounds,[id]:[...(s.scanRounds[id]??[]),s.round]}};
}
export function resolveSmugglingInspection(s:SmugglingState,id:string,decision:'PASS'|'DOUBT',b=0):SmugglingState {
  if(s.status!=='INSPECT'||currentSmugglingPlan(s).inspectorId!==id||s.privateLoad===null)throw Error('本轮封箱或当班身份不符。');
  const p=currentSmugglingPlan(s),result=transferRound(s,p,s.privateLoad,decision,b),tip=s.tips.find(t=>t.round===s.round&&t.accepted),exposed=!!tip&&(decision==='DOUBT'||tip.willExpose);
  let next:SmugglingState={...s,...result,status:s.round===8?'FINISHED':'ROUND_RESULT',history:[...s.history,{...p,amount:s.privateLoad,decision,suspicion:decision==='DOUBT'?b:null,compensation:result.compensation,outcome:result.outcome,safeTotals:{A:money(Object.keys(s.teamById).filter(id=>s.teamById[id]==='A').reduce((n,id)=>n+result.safe[id]!,0)),B:money(Object.keys(s.teamById).filter(id=>s.teamById[id]==='B').reduce((n,id)=>n+result.safe[id]!,0))},...(exposed?{tipExposed:{sellerId:tip!.sellerId,smugglerId:p.smugglerId}}:{})}],tips:s.tips.map(t=>t.round===s.round?{...t,exposed,fulfilled:t.accepted&&t.kind==='REBATE',benefit:t.accepted&&t.kind==='REBATE'}:t)};
  if(exposed)next=betrayal(next,p.smugglerId,tip!.sellerId);
  for(const t of next.tips.filter(t=>t.accepted&&t.kind==='PASS'&&t.promiseRound===s.round)){const honored=decision==='PASS';next={...next,tips:next.tips.map(x=>x===t?{...x,fulfilled:true,benefit:honored&&s.privateLoad!>0}:x)};if(!honored)next=betrayal(next,t.sellerId,t.inspectorId);}
  for(const t of next.tips){if(t.fulfilled)next=changeLoophole(next,'smuggling',t.round,{fulfilled:true,benefit:t.benefit,exposed:t.exposed,countered:!t.benefit});}
  for(const c of next.contracts.filter(c=>next.m2Enabled&&!c.isBroken&&c.dayCreated===s.day&&c.tactical&&s.round<=c.tactical.roundsCovered)){
    const type=String(c.tactical!.type),breacher=type==='smuggle_cover'&&c.members.includes(p.smugglerId)&&c.members.includes(id)&&decision==='DOUBT'?id:type==='smuggle_tip'&&exposed&&c.members.includes(tip!.sellerId)&&c.members.includes(p.smugglerId)?tip!.sellerId:null;
    if(breacher){next=breakContract(next,c.id,breacher);next={...next,breaches:[...next.breaches,{contractId:c.id,betrayerId:breacher,round:s.round}]};}else if(type==='smuggle_cover'&&c.members.includes(p.smugglerId)&&c.members.includes(id))next={...next,keptPacts:[...next.keptPacts,{contractId:c.id,round:s.round}]};
  }
  if(s.round===8){const before={A:teamSum(next,'safe','A'),B:teamSum(next,'safe','B')},winningTeam=before.A===before.B?null:before.A>before.B?'A' as const:'B' as const,shares=Object.fromEntries(next.players.map(a=>[a.id,teamSum(next,'enemy',flip(next.teamById[a.id]!))/next.players.filter(b=>next.teamById[b.id]===next.teamById[a.id]).length]));next={...next,safe:Object.fromEntries(next.players.map(a=>[a.id,next.safe[a.id]!+shares[a.id]!])),enemy:Object.fromEntries(next.players.map(a=>[a.id,0])),settlement:{before,winningTeam,shares}};}
  return next;
}
export function resolveNpcSmuggling(s:SmugglingState,rng:RandomSource):SmugglingState {const p=currentSmugglingPlan(s);if(actor(s,p.inspectorId).isHuman)throw Error('当班核查席须自行裁决。');const d=chooseSmugglingInspection(buildSmugglingObservation(s,p.inspectorId),rng);return resolveSmugglingInspection(s,p.inspectorId,d.decision,d.suspicion);}
export function advanceSmugglingRound(s:SmugglingState,rng:RandomSource):SmugglingState {if(s.status!=='ROUND_RESULT'||s.round>=8)throw Error('本轮尚未封账。');return prepareSmugglingRound({...s,round:s.round+1,status:'LOAD',privateLoad:null,teamClues:{}},rng);}
function scoreUnits(s:SmugglingState,id:string):number {return s.settlement?(s.settlement.winningTeam===s.teamById[id]?1200:0)+s.contribution[id]!+s.settlement.shares[id]!:s.contribution[id]!;}
const publicPlan=(p:SmugglingPlan):SmugglingPlan=>({round:p.round,attackTeam:p.attackTeam,smugglerId:p.smugglerId,inspectorId:p.inspectorId});
const publicHistory=(s:SmugglingState)=>s.history.map(h=>({...publicPlan(h),amount:h.amount,decision:h.decision,suspicion:h.suspicion,compensation:h.compensation,outcome:h.outcome,safeTotals:{A:h.safeTotals.A,B:h.safeTotals.B},...(h.tipExposed?{tipExposed:{sellerId:h.tipExposed.sellerId,smugglerId:h.tipExposed.smugglerId}}:{})}));
/** Mid-match contribution is reconstructed from revealed transfers. A private
 * rebate must not turn into a public actor-by-actor disclosure before exposure. */
function observedContribution(s:SmugglingState,id:string):number {
  let value=0;
  for(const h of s.history){
    if(h.smugglerId===id)value+=(h.outcome==='SEIZED'?-h.amount:h.amount+h.compensation)*MONEY_SCALE;
    if(h.inspectorId===id)value+=(h.outcome==='SEIZED'?h.amount:-h.compensation)*MONEY_SCALE;
    if(h.tipExposed){const tip=s.tips.find(t=>t.round===h.round&&t.accepted&&t.kind==='REBATE');if(tip){if(tip.sellerId===id)value+=120;if(tip.inspectorId===id)value-=120;}}
  }
  return value;
}
/** Only public pools, own cargo, legal team band and own paid scan are emitted. */
export function buildSmugglingPublicView(s:SmugglingState,id=humanId(s)){
  const p=currentSmugglingPlan(s),settled=s.status==='ROUND_RESULT'||s.status==='FINISHED',own=actor(s,id),team=s.teamById[id]!,receipt=s.scans[id];
  return {gameId:s.gameId,matchId:s.matchId,round:s.round,status:s.status,viewerId:id,role:id===p.smugglerId?'SMUGGLER':id===p.inspectorId?'INSPECTOR':'OBSERVER',plan:publicPlan(p),actors:s.players.map(a=>({id:a.id,name:a.name,codename:a.codename,team:s.teamById[a.id]!,contribution:money(observedContribution(s,a.id)),score:money(s.status==='FINISHED'?scoreUnits(s,a.id):observedContribution(s,a.id))})),
    teams:(['A','B'] as const).map(t=>({id:t,name:t==='A'?'甲组':'乙组',members:s.players.filter(a=>s.teamById[a.id]===t).length,safe:money(teamSum(s,'safe',t)),enemy:money(teamSum(s,'enemy',t))})),
    ownEnemy:money(s.enemy[id]!),ownSafe:money(s.safe[id]!),ownLoad:id===p.smugglerId?s.privateLoad:null,teamBand:s.teamClues[id]??null,
    scan:receipt?.round===s.round?{round:receipt.round,band:receipt.band}:null,history:publicHistory(s),
    ownTips:s.tips.filter(t=>t.sellerId===id).map(t=>({round:t.round,kind:t.kind,accepted:t.accepted,promiseRound:t.promiseRound,fulfilled:t.fulfilled,benefit:t.benefit,exposed:t.exposed,band:t.band})),
    canTip:!settled&&id!==p.smugglerId&&id!==p.inspectorId&&team===p.attackTeam,
    canScan:canScanSmuggling(s,own.id),winningTeam:s.settlement?.winningTeam??null};
}
export function getSmugglingLedger(s:SmugglingState,viewerId=humanId(s)):LedgerFrame {
  const v=buildSmugglingPublicView(s,viewerId);return {gameId:s.gameId,matchId:s.matchId,round:s.round,actors:v.actors.map(a=>({id:a.id,name:a.name})),events:v.history.flatMap(h=>[{id:`${h.round}:cargo`,actorId:h.smugglerId,round:h.round,kind:'bet' as const,value:h.amount,max:100,label:'已开箱货额',profileProof:{trap:h.amount===0&&h.compensation>0}},{id:`${h.round}:check`,actorId:h.inspectorId,round:h.round,kind:'play' as const,value:h.compensation,label:h.decision==='PASS'?'放行':h.outcome==='SEIZED'?'查扣成功':'误查赔付'},...(h.tipExposed?[{id:`${h.round}:tip`,actorId:h.tipExposed.sellerId,round:h.round,kind:'pact_broken' as const,label:'交易来源已曝光'}]:[])])};
}
export function getSmugglingResult(s:SmugglingState):MainMatchResult {
  if(s.status!=='FINISHED'||s.history.length!==8||!s.settlement)throw Error('八轮封账后才能清算。');const rankingIds=[...s.players].sort((a,b)=>scoreUnits(s,b.id)-scoreUnits(s,a.id)||s.safe[b.id]!-s.safe[a.id]!||a.codename.localeCompare(b.codename,undefined,{numeric:true})||a.id.localeCompare(b.id)).map(p=>p.id),human=humanId(s);
  return {gameId:s.gameId,matchId:s.matchId,rankingIds,winnerIds:[rankingIds[0]!],loserId:rankingIds.at(-1)!,pieceRewards:{},breaches:s.breaches,keptPacts:s.keptPacts,
    profileDelta:{smugglingRounds:8,smugglingLoads:s.history.filter(h=>h.smugglerId===human).length,smugglingDoubts:s.history.filter(h=>h.inspectorId===human&&h.decision==='DOUBT').length,smugglingEmptyTraps:s.history.filter(h=>h.smugglerId===human&&h.amount===0&&h.compensation>0).length,smugglingTips:s.tips.filter(t=>t.sellerId===human&&t.accepted).length,smugglingScans:s.scanRounds[human]?.length??0},
    playerStatsDelta:{bluffsAttempted:s.history.filter(h=>h.smugglerId===human&&h.amount===0).length,bluffsCaught:0,betrayalsCommitted:s.tips.filter(t=>t.sellerId===human&&t.accepted).length,piecesBurned:s.scanRounds[human]?.length??0},
    summaryLog:s.history.map(h=>`走私通关第${h.round}轮：${s.players.find(p=>p.id===h.smugglerId)!.name}开箱${h.amount}万，${h.outcome==='SEIZED'?'查扣成功':h.outcome==='COMPENSATED'?`误查赔付${h.compensation}万`:'放行'}。`)};
}
export function validateSmugglingRuntime(raw:unknown,players?:readonly Player[],matchId?:string):raw is SmugglingState {
  try{return validateSmugglingRuntimeData(raw,players,matchId);}catch{return false;}
}
function validateSmugglingRuntimeData(raw:unknown,players?:readonly Player[],matchId?:string):raw is SmugglingState {
  if(!record(raw))return false;const s=raw as unknown as SmugglingState;
  if(s.gameId!=='smuggling'||s.rulesVersion!==1||!validM3Players(s.players,[4,8],players)||s.players.filter(p=>p.isHuman).length!==1||typeof s.matchId!=='string'||matchId&&s.matchId!==matchId||!int(s.round,1,8)||!int(s.day,1,6)||!int(s.rngSeed??1,0,0xffffffff)||!['rookie','pro','god'].includes(s.difficulty??'pro')||!['LOAD','INSPECT','ROUND_RESULT','FINISHED'].includes(s.status)||!record(s.relationships)||!Array.isArray(s.socialSignals)||!record(s.teamById)||!Array.isArray(s.schedule)||s.schedule.length!==8)return false;
  const ids=s.players.map(p=>p.id),map=(m:unknown,signed=false)=>record(m)&&Object.keys(m).length===ids.length&&ids.every(id=>int(m[id],signed?-100000:0));
  if(![s.safe,s.enemy].every(m=>map(m))||!map(s.contribution,true)||!ids.every(id=>['A','B'].includes(s.teamById[id]!))||Math.abs(ids.filter(id=>s.teamById[id]==='A').length-ids.filter(id=>s.teamById[id]==='B').length)>1||!record(s.teamClues)||!record(s.scans)||!record(s.scanRounds)||!Array.isArray(s.history)||!Array.isArray(s.tips)||!Array.isArray(s.breaches)||!Array.isArray(s.keptPacts))return false;
  const expected=createSmuggling({players:s.players,relationships:s.relationships,contracts:[],socialSignals:[],day:s.day,matchId:s.matchId,rngSeed:s.rngSeed,difficulty:s.difficulty});if(JSON.stringify(s.schedule)!==JSON.stringify(expected.schedule)||JSON.stringify(s.teamById)!==JSON.stringify(expected.teamById))return false;
  const done=s.status==='ROUND_RESULT'||s.status==='FINISHED';if(s.history.length!==(done?s.round:s.round-1)||s.status==='FINISHED'&&s.round!==8||s.status==='ROUND_RESULT'&&s.round===8||s.status==='LOAD'&&s.privateLoad!==null||s.status!=='LOAD'&&!amount(s.privateLoad))return false;
  const plan=currentSmugglingPlan(s),clueIds=s.status==='LOAD'?[]:ids.filter(id=>s.teamById[id]===plan.attackTeam&&id!==plan.smugglerId);
  if(Object.keys(s.teamClues).length!==clueIds.length||!clueIds.every(id=>s.teamClues[id]===cargoBand(s.privateLoad!)))return false;
  if(Object.entries(s.scanRounds).some(([id,rounds])=>!ids.includes(id)||!Array.isArray(rounds)||!rounds.length||new Set(rounds).size!==rounds.length||rounds.some(r=>!int(r,1,s.round)||s.schedule[r-1]!.inspectorId!==id||r===s.round&&s.status==='LOAD')||!s.scans[id]||s.scans[id]!.round!==Math.max(...rounds)))return false;
  if(Object.entries(s.scans).some(([id,p])=>!ids.includes(id)||!record(p)||!int(p.round,1,s.round)||s.schedule[p.round-1]!.inspectorId!==id||!s.scanRounds[id]?.includes(p.round)||p.band!==scanBand(p.round===s.round&&!done?s.privateLoad!:s.history[p.round-1]!.amount)))return false;
  if(s.tips.some(t=>!record(t)||!int(t.round,1,s.round)||!ids.includes(t.sellerId)||t.sellerId!==humanId(s)||s.schedule[t.round-1]?.smugglerId!==t.smugglerId||s.schedule[t.round-1]?.inspectorId!==t.inspectorId||s.teamById[t.sellerId]!==s.teamById[t.smugglerId]||t.sellerId===t.smugglerId||!['PASS','REBATE'].includes(t.kind)||!['EMPTY','LOW','MID','HIGH'].includes(t.band)||!['accepted','willHonor','willExpose','exposed','fulfilled','benefit'].every(k=>typeof t[k as keyof SmugglingTip]==='boolean')||t.kind==='PASS'&&!s.schedule.some(p=>p.round===t.promiseRound&&p.round>t.round&&p.smugglerId===t.sellerId&&p.inspectorId===t.inspectorId)||t.kind==='REBATE'&&t.promiseRound!==null)||new Set(s.tips.map(t=>t.round)).size!==s.tips.length)return false;
  for(const t of s.tips){
    const h=s.history[t.round-1],promise=t.promiseRound===null?undefined:s.history[t.promiseRound-1];
    const band=cargoBand(h?h.amount:s.privateLoad!),exposed=!!h&&t.accepted&&(h.decision==='DOUBT'||t.willExpose);
    const fulfilled=t.accepted&&(t.kind==='REBATE'?!!h:!!promise),benefit=fulfilled&&(t.kind==='REBATE'||promise!.decision==='PASS'&&promise!.amount>0);
    if(t.band!==band||t.exposed!==exposed||t.fulfilled!==fulfilled||t.benefit!==benefit||t.round===s.round&&s.status==='LOAD')return false;
    if(h&&!!h.tipExposed!==exposed||h?.tipExposed&&(h.tipExposed.sellerId!==t.sellerId||h.tipExposed.smugglerId!==t.smugglerId))return false;
  }
  try{
    let replay:Pick<SmugglingState,'safe'|'enemy'|'contribution'|'teamById'>={safe:expected.safe,enemy:expected.enemy,contribution:expected.contribution,teamById:s.teamById};
    for(let r=1;r<=s.round;r++){
      const tip=s.tips.find(t=>t.round===r);if(tip?.accepted&&tip.kind==='REBATE'){if(replay.safe[tip.inspectorId]!<120)return false;replay={...replay,safe:{...replay.safe,[tip.inspectorId]:replay.safe[tip.inspectorId]!-120,[tip.sellerId]:replay.safe[tip.sellerId]!+120},contribution:{...replay.contribution,[tip.inspectorId]:replay.contribution[tip.inspectorId]!-120,[tip.sellerId]:replay.contribution[tip.sellerId]!+120}};}
      const h=s.history[r-1];if(!h)continue;
      if(!record(h)||h.round!==r||h.smugglerId!==s.schedule[r-1]!.smugglerId||h.inspectorId!==s.schedule[r-1]!.inspectorId||h.attackTeam!==s.schedule[r-1]!.attackTeam||h.decision==='PASS'&&h.suspicion!==null||h.decision==='DOUBT'&&(!amount(h.suspicion)||h.suspicion!<10)||!record(h.safeTotals)||!tip&&h.tipExposed)return false;
      const result=transferRound(replay,s.schedule[r-1]!,h.amount,h.decision,h.suspicion??0);if(result.outcome!==h.outcome||result.compensation!==h.compensation)return false;replay={...replay,...result};
      if(h.safeTotals.A!==money(teamSum(replay,'safe','A'))||h.safeTotals.B!==money(teamSum(replay,'safe','B')))return false;
    }
    if(!done&&s.status==='INSPECT'&&s.privateLoad!*MONEY_SCALE>replay.enemy[plan.smugglerId]!)return false;
    if(done&&s.privateLoad!==s.history.at(-1)!.amount)return false;
    if(s.status==='FINISHED'){
      const before={A:teamSum(replay,'safe','A'),B:teamSum(replay,'safe','B')},winningTeam=before.A===before.B?null:before.A>before.B?'A':'B',shares=Object.fromEntries(ids.map(id=>[id,teamSum(replay,'enemy',flip(s.teamById[id]!))/ids.filter(x=>s.teamById[x]===s.teamById[id]).length]));
      if(!s.settlement||s.settlement.winningTeam!==winningTeam||JSON.stringify(s.settlement.before)!==JSON.stringify(before)||!map(s.settlement.shares)||ids.some(id=>s.settlement!.shares[id]!==shares[id]))return false;
      replay={...replay,safe:Object.fromEntries(ids.map(id=>[id,replay.safe[id]!+shares[id]!])),enemy:Object.fromEntries(ids.map(id=>[id,0]))};
    }else if(s.settlement!==null)return false;
    if(ids.some(id=>replay.safe[id]!==s.safe[id]||replay.enemy[id]!==s.enemy[id]||replay.contribution[id]!==s.contribution[id]))return false;
  }catch{return false;}
  if(!Array.isArray(s.contracts)||!s.contracts.every(c=>record(c)&&typeof c.id==='string'&&Array.isArray(c.members)&&c.members.length===2&&new Set(c.members).size===2&&c.members.every(id=>ids.includes(id)||c.dayCreated<s.day&&record(s.relationships[id]))&&int(c.dayCreated,1,s.day)&&['NO_ATTACK','COOP_VOTE','SHARE_INFO'].includes(c.scope)&&Array.isArray(c.plannedBetrayerIds)&&c.plannedBetrayerIds.every(id=>c.members.includes(id))&&typeof c.isBroken==='boolean'&&validateTacticalTerms(c.tactical)))return false;
  return s.breaches.every(b=>record(b)&&int(b.round,1,s.round)&&s.contracts.some(c=>c.id===b.contractId&&c.members.includes(b.betrayerId)))&&s.keptPacts.every(k=>record(k)&&int(k.round,1,s.round)&&s.contracts.some(c=>c.id===k.contractId));
}

registerEngineRuntime('smuggling', {validate: (state, matchId) => validateSmugglingRuntime(state, undefined, matchId)});
