import {chefResourceMap} from '../../season/chefModifiers';
import {resolveIsmctsAction} from '../../ai/ismcts/resolve';
import {roulette24Ismcts} from '../../ai/ismcts/games/roulette24';
import {selectLegacyUtility} from '../../ai/kernel/legacy';
import type {DeathMatchInitContext,PluginRuntimeSnapshot} from '../../v2/pluginTypes';
import type {Player} from '../../types/game';
import type {MinigameResult} from '../../types/minigame';
import type {LedgerFrame} from '../../v3/ledger';
import type {LoopholeRuntime} from '../../v3/intrigue/loopholeTypes';
import {createSeededRng,shuffle,type RandomSource} from '../../utils/rng';
import {record,validM3Players} from '../../m3/validation';
import {mentalPolicy,mentalPersonality} from '../../v3/psychology/decision';
import {highlight,prioritizeHighlights,recapId,type RoundRecap} from '../../v341/recapTypes';

export type Roulette24Action='PULL'|'SKIP';
export interface Roulette24Event {serial:number;step:number;actorId:string;kind:Roulette24Action;result:'EMPTY'|'HIT'|'PASS'|'CONFISCATED';cost:number;paidHit:number;poolBefore:number;poolAfter:number;streak:number;winnerId:string|null;balances:Record<string,number>;delta:Record<string,number>;bank:number}
export type Roulette24Command={kind:'PLANT';actorId:string;positions:number[]}|{kind:'ACT';actorId:string;action:Roulette24Action}|{kind:'SCAN'|'PLAN';actorId:string};
export interface Roulette24State {
 gameId:'roulette24';rulesVersion:1;players:Player[];contracts:DeathMatchInitContext['contracts'];day:number;matchId:string;rngSeed:number;difficulty:'rookie'|'pro'|'god';modifier?:DeathMatchInitContext['modifier'];
 status:'PLANTING'|'PLAYING'|'FINISHED';round:number;step:number;serial:number;turn:string;firstId:string;tiePriorityId:string;winnerId:string|null;terminalReason:null|'SIX_SHOTS'|'ALL_SLOTS'|'ZERO_CHIPS';
 /** Private physical coordinates. Never pass these to a renderer or an AI. */
 plants:Record<string,number[]>;bullets:boolean[];offset:number;
 chips:Record<string,number>;pot:number;streak:number;bank:number;firedHits:number;hits:Record<string,number>;history:Roulette24Event[];
 scans:Record<string,{step:number;danger:boolean}>;scanSteps:Record<string,number[]>;commands:Roulette24Command[];loopholes?:LoopholeRuntime;
}
const copy=<T,>(value:T):T=>structuredClone(value),int=(v:unknown,a=0,b=1000):v is number=>Number.isSafeInteger(v)&&Number(v)>=a&&Number(v)<=b;
const person=(s:Pick<Roulette24State,'players'>,id:string)=>{const p=s.players.find(p=>p.id===id);if(!p)throw Error('本桌没有这个编号。');return p;};
const opponent=(s:Pick<Roulette24State,'players'>,id:string)=>{person(s,id);return s.players.find(p=>p.id!==id)!.id;};
export const roulette24SkipCost=(streak:number)=>2**streak;
export function validRoulette24Plants(values:unknown):values is number[]{return Array.isArray(values)&&values.length===3&&values.every(n=>int(n,0,23))&&new Set(values).size===3;}
export function seededRoulette24Plants(seed:number,id:string):number[]{return shuffle(Array.from({length:24},(_,i)=>i),createSeededRng(`${seed}:r24-plant:${id}`)).slice(0,3).sort((a,b)=>a-b);}
/** The later planter keeps legal slots; only its collisions are deterministically reassigned. */
export function reconcileRoulette24Plants(first:readonly number[],later:readonly number[],seed:number):number[]{
 if(!validRoulette24Plants([...first])||!validRoulette24Plants([...later]))throw Error('双方各需三个不同弹槽。');const kept=later.filter(p=>!first.includes(p)),free=shuffle(Array.from({length:24},(_,i)=>i).filter(p=>!first.includes(p)&&!kept.includes(p)),createSeededRng(`${seed}:r24-conflicts`));return [...kept,...free.slice(0,3-kept.length)].sort((a,b)=>a-b);
}
export function createRoulette24(ctx:DeathMatchInitContext):Roulette24State{
 if(!validM3Players(ctx.players,2)||ctx.players.filter(p=>p.isHuman).length>1||!int(ctx.rngSeed??0,0,0xffffffff)||!Array.isArray(ctx.contracts))throw Error('二十四发需要两份完整席位卷宗。');
 const players=copy(ctx.players).sort((a,b)=>Number(b.isHuman)-Number(a.isHuman)),ids=players.map(p=>p.id),seed=ctx.rngSeed??0,firstId=ids[createSeededRng(`${seed}:r24-first`)()<.5?0:1]!,human=players.find(p=>p.isHuman),proposals=Object.fromEntries(ids.map(id=>[id,seededRoulette24Plants(seed,id)]));
 const plants={...proposals,[ids[1]!]:reconcileRoulette24Plants(proposals[ids[0]!]!,proposals[ids[1]!]!,seed)},s:Roulette24State={gameId:'roulette24',rulesVersion:1,players,contracts:copy(ctx.contracts),day:ctx.day,matchId:ctx.matchId,rngSeed:seed,difficulty:ctx.difficulty??'pro',...(ctx.modifier?{modifier:copy(ctx.modifier)}:{}),status:human?'PLANTING':'PLAYING',round:1,step:0,serial:0,turn:human?.id??firstId,firstId,tiePriorityId:ids[createSeededRng(`${seed}:r24-priority`)()<.5?0:1]!,winnerId:null,terminalReason:null,plants,bullets:Array.from({length:24},(_,i)=>Object.values(plants).some(p=>p.includes(i))),offset:Math.floor(createSeededRng(`${seed}:r24-offset`)()*24),chips:chefResourceMap(players,150,24),pot:0,streak:0,bank:0,firedHits:0,hits:Object.fromEntries(ids.map(id=>[id,0])),history:[],scans:{},scanSteps:{},commands:[]};return s;
}
export function plantRoulette24(s:Roulette24State,id:string,positions:number[]):Roulette24State{
 if(s.status!=='PLANTING'||s.turn!==id||!person(s,id).isHuman||!validRoulette24Plants(positions))throw Error('封存三个不同的1至24号弹槽后方可开局。');
 const ids=s.players.map(p=>p.id),plants={...s.plants,[id]:[...positions].sort((a,b)=>a-b)},later=ids.find(p=>p!==id)!;plants[later]=reconcileRoulette24Plants(plants[id]!,seededRoulette24Plants(s.rngSeed,later),s.rngSeed);
 return {...s,status:'PLAYING',turn:s.firstId,plants,bullets:Array.from({length:24},(_,i)=>Object.values(plants).some(p=>p.includes(i))),commands:[...s.commands,{kind:'PLANT',actorId:id,positions:[...positions]}]};
}
export function canActRoulette24(s:Roulette24State,id:string,action:Roulette24Action){return s.status==='PLAYING'&&s.turn===id&&(action==='PULL'||action==='SKIP'&&s.chips[id]!>=roulette24SkipCost(s.streak));}
export function actRoulette24(s:Roulette24State,id:string,action:Roulette24Action):Roulette24State{
 if(!canActRoulette24(s,id,action))throw Error('当前行动不可用，未扣筹码。');const enemy=opponent(s,id),n=copy(s),before={...s.chips},pool=s.pot,serial=s.serial+1;let result:Roulette24Event['result'],cost=0,paidHit=0,winner:string|null=null;
 if(action==='SKIP'){
  cost=roulette24SkipCost(s.streak);n.chips[id]!-=cost;n.pot+=cost;n.streak++;
  if(n.streak===5){n.bank+=n.pot;n.pot=0;n.streak=0;n.step++;result='CONFISCATED';}else result='PASS';
 }else{
  const live=s.bullets[(s.offset+s.step)%24]!;n.step++;n.streak=0;
  if(live){result='HIT';paidHit=Math.min(50,n.chips[id]!);n.chips[id]!-=paidHit;n.chips[enemy]!+=paidHit+n.pot;n.hits[id]!++;n.firedHits++;winner=enemy;}else{result='EMPTY';n.chips[id]!+=n.pot;winner=id;}n.pot=0;
 }
 const zero=s.players.some(p=>n.chips[p.id]===0);n.terminalReason=zero?'ZERO_CHIPS':n.firedHits===6?'SIX_SHOTS':n.step===24?'ALL_SLOTS':null;
 if(n.terminalReason){if(n.pot){const recipient=n.chips[id]===0?enemy:id;n.chips[recipient]!+=n.pot;n.pot=0;}n.status='FINISHED';n.winnerId=[...n.players].sort((a,b)=>n.chips[b.id]!-n.chips[a.id]!||n.hits[a.id]!-n.hits[b.id]!||Number(b.id===n.tiePriorityId)-Number(a.id===n.tiePriorityId))[0]!.id;}
 n.serial=serial;n.round=Math.min(24,n.step+1);n.turn=enemy;
 const row:Roulette24Event={serial,step:s.step,actorId:id,kind:action,result,cost,paidHit,poolBefore:pool,poolAfter:n.pot,streak:n.streak,winnerId:winner,balances:{...n.chips},delta:Object.fromEntries(n.players.map(p=>[p.id,n.chips[p.id]!-before[p.id]!])),bank:n.bank};n.history.push(row);n.commands.push({kind:'ACT',actorId:id,action});
 if(n.loopholes)n.loopholes={version:1,uses:n.loopholes.uses.map(u=>u.round===s.step+1&&action==='PULL'?{...u,fulfilled:true,benefit:id===u.humanId&&result==='EMPTY'&&pool>=15&&row.delta[id]!>0}:u)};
 return n;
}
export function canScanRoulette24(s:Roulette24State,id:string){return s.status==='PLAYING'&&s.turn===id&&!s.scanSteps[id]?.includes(s.step)&&!s.modifier?.disablePieceBurn&&person(s,id).pieces.length>0;}
export function scanRoulette24(s:Roulette24State,id:string):Roulette24State{
 if(!canScanRoulette24(s,id))throw Error('当前格已扫、非本人行动或匹斯不足，未收费用。');
 const danger=Array.from({length:Math.min(3,24-s.step)},(_,i)=>s.bullets[(s.offset+s.step+i)%24]).some(Boolean);
 return {...s,players:s.players.map(p=>p.id===id?{...p,pieces:p.pieces.slice(1)}:p),scans:{...s.scans,[id]:{step:s.step,danger}},scanSteps:{...s.scanSteps,[id]:[...(s.scanSteps[id]??[]),s.step]},commands:[...s.commands,{kind:'SCAN',actorId:id}]};
}
export function planRoulette24Fish(s:Roulette24State,id:string){if(s.status!=='PLAYING'||s.turn!==id||s.loopholes?.uses.some(u=>u.round===s.step+1))throw Error('每格本人行动时仅能登记一次安全窗。');return {...s,loopholes:{version:1 as const,uses:[...(s.loopholes?.uses??[]),{gameId:'roulette24',round:s.step+1,humanId:id,accepted:true}]},commands:[...s.commands,{kind:'PLAN' as const,actorId:id}]};}
export function buildRoulette24Observation(s:Roulette24State,id:string){
 const self=person(s,id),peek=s.scans[id];return {actorId:id,opponentId:opponent(s,id),actor:copy(self),difficulty:s.difficulty,status:s.status,turn:s.turn,step:s.step,round:s.round,serial:s.serial,ownPlants:[...s.plants[id]!],chips:{...s.chips},pot:s.pot,streak:s.streak,cost:roulette24SkipCost(s.streak),history:s.history.map(h=>({...h,balances:{...h.balances},delta:{...h.delta}})),peek:peek?.step===s.step?{danger:peek.danger}:null,ownScan:peek?{step:peek.step,danger:peek.danger}:null};
}
export type Roulette24Observation=ReturnType<typeof buildRoulette24Observation>;
function combinations(n:number,k:number):number{if(k<0||n<k)return 0;let x=1;for(let i=1;i<=k;i++)x=x*(n-k+i)/i;return x;}
/** Marginalize all 24 starting orientations and unknown opposing triples. No true offset enters. */
export function roulette24Risk(o:Pick<Roulette24Observation,'ownPlants'|'history'|'step'>):number{
 let weight=0,hit=0;
 for(let offset=0;offset<24;offset++){
  const required=new Set<number>(),excluded=new Set<number>();let valid=true;
  for(const row of o.history){if(row.result!=='HIT'&&row.result!=='EMPTY')continue;const slot=(offset+row.step)%24,own=o.ownPlants.includes(slot);if(row.result==='EMPTY'){if(own){valid=false;break;}excluded.add(slot);}else if(!own)required.add(slot);}
  if(!valid||required.size>3||[...required].some(p=>excluded.has(p)))continue;
  const slots=Array.from({length:24},(_,i)=>i).filter(p=>!o.ownPlants.includes(p)&&!excluded.has(p)&&!required.has(p)),left=3-required.size,w=combinations(slots.length,left);if(!w)continue;const current=(offset+o.step)%24,prob=o.ownPlants.includes(current)||required.has(current)?1:excluded.has(current)?0:left/slots.length;
  weight+=w;hit+=w*prob;
 }
 return weight?hit/weight:Math.max(0,(6-o.history.filter(h=>h.result==='HIT').length)/(24-o.step));
}
export function chooseRoulette24ActionLegacyV40(o:Roulette24Observation,rng:RandomSource):Roulette24Action{
 const p=mentalPolicy(o.actor,{gameId:'roulette24',round:o.round,opponentId:o.opponentId}),risk=mentalPersonality(o.actor,{gameId:'roulette24',round:o.round}).risk;
 if(o.chips[o.actorId]!<o.cost)return 'PULL';if(p?.collapse==='ALL_IN')return 'PULL';if(p?.collapse==='FOLLOW')return 'SKIP';
 if(o.difficulty==='rookie')return rng()<.25?'SKIP':'PULL';
 const probability=roulette24Risk(o),guard=o.peek?.danger===false?0:probability,expected=(1-guard)*o.pot-guard*50;
 const skipValue=-o.cost+(o.streak===4?-o.pot*.1:0),threshold=(risk-.5)*(o.difficulty==='god'?5:9)+(rng()-.5)*(o.difficulty==='god'?1:7);
 return expected+threshold>=skipValue?'PULL':'SKIP';
}
export function getRoulette24PublicView(s:Roulette24State,id=s.players.find(p=>p.isHuman)?.id??s.players[0]!.id){const o=buildRoulette24Observation(s,id),slots=Array.from({length:24},(_,index)=>({index,result:s.history.find(h=>h.step===index&&['EMPTY','HIT','CONFISCATED'].includes(h.result))?.result??null}));return {gameId:s.gameId,status:s.status,turn:s.turn,step:s.step,serial:s.serial,round:s.round,slots,ownPlants:o.ownPlants,peek:o.peek,pot:s.pot,streak:s.streak,cost:o.cost,bank:s.bank,firedHits:s.firedHits,actors:s.players.map(p=>({id:p.id,name:p.name,chips:s.chips[p.id]!,hits:s.hits[p.id]!})),tiePriorityId:s.tiePriorityId,winnerId:s.winnerId,history:o.history,planned:s.loopholes?.uses.some(u=>u.round===s.step+1&&u.humanId===id)??false};}
export function getRoulette24Ledger(s:Roulette24State):LedgerFrame{return {gameId:s.gameId,matchId:s.matchId,round:s.round,actors:s.players.map(p=>({id:p.id,name:p.name})),events:s.history.flatMap(h=>[
 ...s.players.map(p=>({id:`${h.serial}:${p.id}`,round:h.step+1,actorId:p.id,kind:'chips' as const,value:h.delta[p.id]!,label:h.result==='HIT'?'公开响枪赔付':h.result==='EMPTY'?'公开空枪收池':h.result==='CONFISCATED'?'公开五跳没收':'公开跳过付费'})),
 {id:`${h.serial}:action`,round:h.step+1,actorId:h.actorId,kind:h.kind==='SKIP'?'fold' as const:'play' as const,label:h.kind==='SKIP'?'公开付费跳过':'公开扣动扳机'}
 ])};}
export function getRoulette24Recap(runtime:PluginRuntimeSnapshot,players:readonly Player[],id='human'):RoundRecap|null{const s=runtime.state as Roulette24State,h=s.history.at(-1);if(!h)return null;const name=(p:string)=>players.find(a=>a.id===p)?.name??'该席',rows=players.map(p=>highlight(p.id,p.name,h.delta[p.id]!,h.balances[p.id]!,'筹码',p.id===h.winnerId)),reason=h.result==='EMPTY'?`空枪，${name(h.actorId)}收走旧跳过池${h.poolBefore}`:h.result==='HIT'?`响枪，向对手赔${h.paidHit}，对手另收旧池${h.poolBefore}`:h.result==='CONFISCATED'?'连续五跳，荷官没收31筹码并越过当前暗槽，不公开该槽真假':`本次付${h.cost}跳过，弹槽未转动，当前池${h.poolAfter}`;return {id:recapId(runtime,h.step+1,`action:${h.serial}`),gameId:s.gameId,round:h.step+1,roundLabel:`第 ${h.step+1} 格 · 行动 ${h.serial} 回执`,winnerTitle:h.winnerId?`${name(h.winnerId)} 收筹`:'本次跳过 · 无摊弹',reasonSummary:reason,playerDelta:rows.find(r=>r.actorId===id)?.text??'±0 筹码',highlights:prioritizeHighlights(rows,id),mode:'popup',details:[`本步${name(h.actorId)}行动；总没收${h.bank}筹码。`,`未击发暗格不公布真假，不公布任何敌方埋弹坐标或起始朝向。`]};}
export function getRoulette24Result(s:Roulette24State):MinigameResult{if(s.status!=='FINISHED'||!s.winnerId)throw Error('二十四发尚未终裁。');const id=s.players.find(p=>p.isHuman)?.id??'',own=s.history.filter(h=>h.actorId===id),peeks=s.scanSteps[id]?.length??0;return {winnerIds:[s.winnerId],loserId:opponent(s,s.winnerId),pieceRewards:{},playerStatsDelta:{bluffsAttempted:own.filter(h=>h.kind==='SKIP').length,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:peeks},profileDelta:{r24Actions:own.length,r24Pulls:own.filter(h=>h.kind==='PULL').length,r24Skips:own.filter(h=>h.kind==='SKIP').length,r24Hits:s.hits[id]??0,r24Peeks:peeks,r24Pools:own.filter(h=>h.result==='EMPTY').reduce((n,h)=>n+h.poolBefore,0)} as MinigameResult['profileDelta'],summaryLog:s.history.map(h=>`第${h.step+1}格：${h.result==='HIT'?'响枪赔付':h.result==='EMPTY'?'空枪收池':h.result==='CONFISCATED'?'五跳没收31并越过暗格':`跳过付${h.cost}`}。`)};}
export function validateRoulette24Runtime(value:unknown,players?:readonly Player[],matchId?:string):value is Roulette24State{try{if(!record(value))return false;const s=value as unknown as Roulette24State;if(s.gameId!=='roulette24'||s.rulesVersion!==1||!validM3Players(s.players,2,players)||typeof s.matchId!=='string'||matchId&&s.matchId!==matchId||!int(s.rngSeed,0,0xffffffff)||!int(s.day,1,100)||!['rookie','pro','god'].includes(s.difficulty)||!Array.isArray(s.contracts)||!Array.isArray(s.commands)||s.commands.length>512)return false;
 let r=createRoulette24(s);for(const c of s.commands){if(c.kind==='PLANT')r=plantRoulette24(r,c.actorId,c.positions);else if(c.kind==='ACT')r=actRoulette24(r,c.actorId,c.action);else if(c.kind==='PLAN')r=planRoulette24Fish(r,c.actorId);else if(c.kind==='SCAN'){r.players=r.players.map(p=>({...p,pieces:[{id:'audit',source:'TRADE',glyphId:'NONE',isFlipped:false,rotation:0}]}));r=scanRoulette24(r,c.actorId);}else return false;}
 const fields=['status','round','step','serial','turn','firstId','tiePriorityId','winnerId','terminalReason','plants','bullets','offset','chips','pot','streak','bank','firedHits','hits','history','scans','scanSteps','commands'] as const,uses=(v:LoopholeRuntime|undefined)=>(v?.uses??[]).map(u=>[u.gameId,u.round,u.humanId,u.accepted,u.fulfilled,u.benefit]);return fields.every(k=>JSON.stringify(r[k])===JSON.stringify(s[k]))&&JSON.stringify(uses(r.loopholes))===JSON.stringify(uses(s.loopholes));
 }catch{return false;}}


export function chooseRoulette24Action(o:Roulette24Observation,rng:RandomSource):Roulette24Action{const collapse=mentalPolicy(o.actor,{gameId:'roulette24',round:o.round})?.collapse;if(o.actor.aiBrain?.enabled&&(o.actor.aiBrain.legacyThroughRound??0)<o.round&&collapse!=='ALL_IN'&&collapse!=='FOLLOW')return resolveIsmctsAction({gameId:'roulette24',actor:o.actor,difficulty:o.difficulty,round:o.round},o,roulette24Ismcts,rng);return selectLegacyUtility("roulette24",o,rng,brainRng=>chooseRoulette24ActionLegacyV40(o,brainRng));}
