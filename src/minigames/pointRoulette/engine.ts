import {chefResourceMap} from '../../season/chefModifiers';
import {resolveIsmctsAction} from '../../ai/ismcts/resolve';
import {pointRouletteIsmcts} from '../../ai/ismcts/games/pointRoulette';
import {selectLegacyUtility} from '../../ai/kernel/legacy';
import type {MainMatchInitContext,PluginRuntimeSnapshot} from '../../v2/pluginTypes';
import type {MainMatchResult} from '../../types/mainMatch';
import type {Player} from '../../types/game';
import {createSeededRng,shuffle,type RandomSource} from '../../utils/rng';
import {validM3Players,record} from '../../m3/validation';
import {mentalPolicy} from '../../v3/psychology/decision';
import type {LedgerFrame} from '../../v3/ledger';
import type {WithLoopholes} from '../../v3/intrigue/loopholeTypes';
import {highlight,recapId,type RoundRecap} from '../../v341/recapTypes';
export type PointAction={kind:'PUBLIC';pair:number}|{kind:'PRIVATE';pair:number}|{kind:'ROTATE';steps:1|2}|{kind:'CONTRIBUTE';amount:number};
export interface PointCheck {epoch:number;pair:number;live:number;step:number}
export interface PointEvent {step:number;kind:'PUBLIC'|'PRIVATE'|'ROTATE'|'CONTRIBUTE'|'SWAP'|'SHOT';actorId:string;cost:number;from:number;to:number;charge:number;epoch:number;pair?:number;live?:number;hit?:boolean;barrel?:number;credits:Record<string,number>;ranks?:string[]}
export type PointCommand={kind:'ACT';actorId:string;action:PointAction}|{kind:'SWAP';actorId:string;pair:number}|{kind:'PEEK';actorId:string;targetId:string}|{kind:'SHOT'}|{kind:'TRAP';actorId:string};
export interface PointState extends WithLoopholes {
 gameId:'pointRoulette';rulesVersion:1;players:Player[];contracts:MainMatchInitContext['contracts'];relationships:MainMatchInitContext['relationships'];socialSignals:MainMatchInitContext['socialSignals'];day:number;matchId:string;rngSeed:number;difficulty:'rookie'|'pro'|'god';modifier?:MainMatchInitContext['modifier'];
 round:number;serial:number;exhaustedCount:number;status:'ACTING'|'SWAPPING'|'FIRING'|'FINISHED';seatOrder:string[];turn:string;muzzle:number;charge:number;epoch:number;barrels:boolean[];credits:Record<string,number>;publicChecks:PointCheck[];privateChecks:Record<string,PointCheck[]>;burnSteps:Record<string,number[]>;peeks:Record<string,{step:number;targetId:string;credits:number}>;shotIndex:number;hits:Record<string,boolean>;events:PointEvent[];commands:PointCommand[];
}
const clone=<T,>(v:T):T=>structuredClone(v),int=(v:unknown,a:number,b:number):v is number=>Number.isSafeInteger(v)&&Number(v)>=a&&Number(v)<=b;
const actor=(s:Pick<PointState,'players'>,id:string)=>{const p=s.players.find(p=>p.id===id);if(!p)throw Error('本桌没有该席位。');return p;};
export const pointLiveCount=(n:number)=>n===8?3:n>=6?2:1;
export const pointExhausted=(s:Pick<PointState,'credits'>)=>Object.values(s.credits).filter(n=>n===0).length;
export const pointTrigger=(s:Pick<PointState,'credits'|'players'>)=>pointExhausted(s)>=Math.floor(s.players.length/2);
export function createPointRoulette(ctx:MainMatchInitContext):PointState{
 if(!validM3Players(ctx.players,[4,8])||ctx.players.filter(p=>p.isHuman).length>1||!Array.isArray(ctx.contracts)||!record(ctx.relationships)||!Array.isArray(ctx.socialSignals)||!int(ctx.rngSeed??0,0,0xffffffff))throw Error('点数轮盘需要4至8个完整席位。');
 const players=clone(ctx.players),seed=ctx.rngSeed??0,ids=shuffle(players.map(p=>p.id),createSeededRng(`${seed}:point-seats`)),n=ids.length;
 return {gameId:'pointRoulette',rulesVersion:1,players,contracts:clone(ctx.contracts),relationships:clone(ctx.relationships),socialSignals:clone(ctx.socialSignals),day:ctx.day,matchId:ctx.matchId,rngSeed:seed,difficulty:ctx.difficulty??'pro',...(ctx.modifier?{modifier:clone(ctx.modifier)}:{}),round:1,serial:0,exhaustedCount:0,status:'ACTING',seatOrder:ids,turn:ids[0]!,muzzle:0,charge:0,epoch:0,barrels:shuffle(Array.from({length:n},(_,i)=>i<pointLiveCount(n)),createSeededRng(`${seed}:point-barrels`)),credits:chefResourceMap(players,16,4),publicChecks:[],privateChecks:{},burnSteps:{},peeks:{},shotIndex:0,hits:{},events:[],commands:[]};
}
function nextPointTurn(s:PointState,from:string){if(pointTrigger(s)){s.status='FIRING';return;}const start=s.seatOrder.indexOf(from);for(let i=1;i<=s.seatOrder.length;i++){const id=s.seatOrder[(start+i)%s.seatOrder.length]!;if(s.credits[id]!>0){s.turn=id;s.status='ACTING';return;}}throw Error('无可行动席但未触发开枪。');}
export function actPoint(s:PointState,id:string,action:PointAction):PointState{
 if(s.status!=='ACTING'||s.turn!==id)throw Error('轮到本人时才能支付行动点。');const n=clone(s),size=s.players.length;let cost=0;
 if(action.kind==='PUBLIC'||action.kind==='PRIVATE'){if(!int(action.pair,0,size-1))throw Error('只能检查相邻的两格。');cost=action.kind==='PUBLIC'?1:2;}
 else if(action.kind==='ROTATE'){if(action.steps!==1&&action.steps!==2)throw Error('只可转一格或两格。');cost=action.steps===1?3:4;}
 else if(action.kind==='CONTRIBUTE'){if(!int(action.amount,1,3))throw Error('每次秘密投入1至3点。');cost=action.amount;}else throw Error('未知行动。');
 if(s.credits[id]!<cost)throw Error('本人点数不足，未支付。');n.credits[id]!-=cost;n.exhaustedCount=pointExhausted(n);n.serial++;n.round=n.serial+1;const event:PointEvent={step:n.serial,kind:action.kind,actorId:id,cost,from:s.muzzle,to:s.muzzle,charge:s.charge,epoch:s.epoch,credits:{...n.credits}};
 if(action.kind==='PUBLIC'||action.kind==='PRIVATE'){const live=Number(s.barrels[action.pair])+Number(s.barrels[(action.pair+1)%size]);const check={epoch:s.epoch,pair:action.pair,live,step:n.serial};if(action.kind==='PUBLIC')n.publicChecks.push(check);else n.privateChecks[id]=[...(n.privateChecks[id]??[]),check];event.pair=action.pair;event.live=live;}
 else if(action.kind==='ROTATE'){n.muzzle=(s.muzzle+action.steps)%size;event.to=n.muzzle;}
 else {n.charge=Math.min(6,s.charge+action.amount);event.charge=n.charge;if(n.charge===6)n.status='SWAPPING';}
 n.events.push(event);n.commands.push({kind:'ACT',actorId:id,action:clone(action)});if(n.status!=='SWAPPING')nextPointTurn(n,id);return n;
}
export function swapPoint(s:PointState,id:string,pair:number):PointState{
 if(s.status!=='SWAPPING'||s.turn!==id||!int(pair,0,s.players.length-1))throw Error('仅凑满篡改槽的行动者可秘密互换相邻格。');const n=clone(s),j=(pair+1)%s.players.length;[n.barrels[pair],n.barrels[j]]=[n.barrels[j]!,n.barrels[pair]!];if(n.loopholes)n.loopholes={version:1,uses:n.loopholes.uses.map(u=>u.humanId===id?{...u,fulfilled:s.barrels[pair]!==s.barrels[j]}:u)};n.charge=0;n.epoch++;n.serial++;n.round=n.serial+1;n.events.push({step:n.serial,kind:'SWAP',actorId:id,cost:0,from:s.muzzle,to:s.muzzle,charge:0,epoch:n.epoch,pair,credits:{...n.credits}});n.commands.push({kind:'SWAP',actorId:id,pair});nextPointTurn(n,id);return n;
}
export function pointRanking(s:PointState){return [...s.seatOrder].sort((a,b)=>Number(!!s.hits[a])-Number(!!s.hits[b])||s.credits[b]!-s.credits[a]!||s.seatOrder.indexOf(a)-s.seatOrder.indexOf(b));}
export function firePoint(s:PointState):PointState{
 if(s.status!=='FIRING'||s.shotIndex>=s.players.length)throw Error('尚未进入逐席击发。');const n=clone(s),target=s.seatOrder[(s.muzzle+s.shotIndex)%s.players.length]!,hit=s.barrels[s.shotIndex]!;n.hits[target]=hit;n.serial++;n.round=n.serial+1;n.events.push({step:n.serial,kind:'SHOT',actorId:target,cost:0,from:s.muzzle,to:s.muzzle,charge:0,epoch:s.epoch,hit,barrel:s.shotIndex,credits:{...s.credits}});n.shotIndex++;
 if(n.shotIndex===s.players.length){n.status='FINISHED';n.events.at(-1)!.ranks=pointRanking(n);if(n.loopholes)n.loopholes={version:1,uses:n.loopholes.uses.map(u=>({...u,fulfilled:u.fulfilled===true,benefit:u.fulfilled===true&&!n.hits[u.humanId]&&n.seatOrder.some(id=>id!==u.humanId&&n.hits[id])}))};}n.commands.push({kind:'SHOT'});return n;
}
export function canPeekPoint(s:PointState,id:string,targetId:string){return s.status==='ACTING'&&s.turn===id&&targetId!==id&&s.players.some(p=>p.id===targetId)&&!s.burnSteps[id]?.includes(s.serial)&&!s.modifier?.disablePieceBurn&&!!actor(s,id).pieces.length;}
export function burnPointPeek(s:PointState,id:string,targetId:string){if(!canPeekPoint(s,id,targetId))throw Error('只在本人行动前可查一席余点，同一步不可重复付费。');const n=clone(s);n.peeks[id]={step:s.serial,targetId,credits:s.credits[targetId]!};n.burnSteps[id]=[...(s.burnSteps[id]??[]),s.serial];n.players=n.players.map(p=>p.id===id?{...p,pieces:p.pieces.slice(1)}:p);n.commands.push({kind:'PEEK',actorId:id,targetId});return n;}
export function planPointTrap(s:PointState,id:string){if(s.status!=='ACTING'||s.turn!==id||s.charge<4||s.loopholes?.uses.length)throw Error('仅篡改槽4或5点且本人行动前可登记一次。');return {...clone(s),loopholes:{version:1 as const,uses:[{gameId:'pointRoulette',round:s.round,humanId:id,accepted:true}]},commands:[...s.commands,{kind:'TRAP' as const,actorId:id}]};}
function publicPointEvent(h:PointEvent,id:string){return {step:h.step,kind:h.kind,actorId:['CONTRIBUTE','SWAP'].includes(h.kind)&&h.actorId!==id?null:h.actorId,from:h.from,to:h.to,charge:h.charge,epoch:h.epoch,...(h.kind==='PUBLIC'||h.kind==='PRIVATE'&&h.actorId===id?{pair:h.pair,live:h.live}:{}),...(h.kind==='SHOT'?{hit:h.hit,barrel:h.barrel}:{}),...(h.kind==='SWAP'&&h.actorId===id?{pair:h.pair}:{}),...(h.actorId===id?{ownCost:h.cost}:{}),...(h.ranks?{ranks:[...h.ranks]}:{})};}
export function buildPointObservation(s:PointState,id:string){const self=actor(s,id);return {actor:clone(self),actorId:id,round:s.round,serial:s.serial,status:s.status,turn:s.turn,difficulty:s.difficulty,seatOrder:[...s.seatOrder],names:Object.fromEntries(s.players.map(p=>[p.id,p.name])),muzzle:s.muzzle,charge:s.charge,epoch:s.epoch,ownCredits:s.credits[id]!,liveTotal:pointLiveCount(s.players.length),exhausted:s.exhaustedCount,publicChecks:s.publicChecks.map(c=>({...c})),ownChecks:(s.privateChecks[id]??[]).map(c=>({...c})),history:s.events.map(h=>publicPointEvent(h,id)),hits:{...s.hits},shotIndex:s.shotIndex,peek:s.peeks[id]?{...s.peeks[id]}:null};}
export type PointObservation=ReturnType<typeof buildPointObservation>;
export function pointProbabilities(o:PointObservation):number[]{const size=o.seatOrder.length,clues=[...o.publicChecks,...o.ownChecks].filter(c=>c.epoch===o.epoch),valid:boolean[][]=[];for(let bits=0;bits<2**size;bits++){const row=Array.from({length:size},(_,i)=>!!(bits&(1<<i)));if(row.filter(Boolean).length!==o.liveTotal||clues.some(c=>Number(row[c.pair])+Number(row[(c.pair+1)%size])!==c.live))continue;valid.push(row);}return Array.from({length:size},(_,i)=>valid.length?valid.filter(r=>r[i]).length/valid.length:o.liveTotal/size);}
export function choosePointActionLegacyV40(o:PointObservation,rng:RandomSource):PointAction|{kind:'SWAP';pair:number}{
 const probs=pointProbabilities(o),size=o.seatOrder.length,self=o.seatOrder.indexOf(o.actorId),policy=mentalPolicy(o.actor,{gameId:'pointRoulette',round:o.round}),danger=(muzzle:number)=>probs[(self-muzzle+size)%size]!;
 if(o.status==='SWAPPING'){const desired=(self-o.muzzle+size)%size;return {kind:'SWAP',pair:probs[desired]!>probs[(desired+1)%size]!?desired:(desired-1+size)%size};}
 if(o.ownCredits<1)throw Error('已无行动点。');
 if(o.charge>=4&&o.ownCredits>=6-o.charge&&o.difficulty!=='rookie')return {kind:'CONTRIBUTE',amount:6-o.charge};
 if(policy?.collapse==='ALL_IN'&&o.ownCredits>=3)return {kind:'CONTRIBUTE',amount:3};
 if(o.difficulty!=='rookie'&&o.ownCredits>=3){const steps=([1,2] as const).filter(n=>o.ownCredits>=(n===1?3:4)).sort((a,b)=>danger((o.muzzle+a)%size)-danger((o.muzzle+b)%size));if(steps.length&&danger(o.muzzle)-danger((o.muzzle+steps[0]!)%size)>.15)return {kind:'ROTATE',steps:steps[0]!};}
 if(rng()<.45)return {kind:'CONTRIBUTE',amount:Math.min(o.ownCredits,1+Math.floor(rng()*3))};
 const checks=[...o.publicChecks,...o.ownChecks].filter(c=>c.epoch===o.epoch),unknown=Array.from({length:size},(_,i)=>i).filter(i=>!checks.some(c=>c.pair===i)),pair=unknown[Math.floor(rng()*unknown.length)]??Math.floor(rng()*size);
 return {kind:o.ownCredits>=2&&rng()<o.actor.personality.risk*.5?'PRIVATE':'PUBLIC',pair};
}
export function getPointPublicView(s:PointState,id=s.players.find(p=>p.isHuman)?.id??s.players[0]!.id){const o=buildPointObservation(s,id);return {...o,actor:undefined,players:s.seatOrder.map((p,i)=>({id:p,name:o.names[p]!,seat:i+1,hit:s.hits[p]??null})),ranks:s.status==='FINISHED'?[...s.events.at(-1)!.ranks!]:null};}
export function getPointLedger(s:PointState,id='human'):LedgerFrame{return {gameId:s.gameId,matchId:s.matchId,round:s.round,actors:s.players.map(p=>({id:p.id,name:p.name})),events:s.events.flatMap<LedgerFrame['events'][number]>(h=>h.kind==='PUBLIC'?[{id:`${h.step}:check`,actorId:h.actorId,round:h.step,kind:'play' as const,value:h.live!,label:`公开相邻${h.pair!+1}/${(h.pair!+1)%s.players.length+1}格实弹计数`}]:h.kind==='SHOT'?[{id:`${h.step}:shot`,actorId:h.actorId,round:h.step,kind:'play' as const,value:Number(h.hit),label:h.hit?'公开响枪':'公开空枪'}]:h.actorId===id&&h.cost?[{id:`${h.step}:own`,actorId:id,round:h.step,kind:'bid' as const,value:h.cost,label:'本人行动点支出'}]:[])};}
export function getPointResult(s:PointState):MainMatchResult {if(s.status!=='FINISHED')throw Error('全员尚未依次击发。');const rankingIds=pointRanking(s),human=s.players.find(p=>p.isHuman)?.id??'',own=s.events.filter(h=>h.actorId===human);return {gameId:s.gameId,matchId:s.matchId,rankingIds,winnerIds:[rankingIds[0]!],loserId:rankingIds.at(-1)!,detainedPlayerId:rankingIds.at(-2),pieceRewards:{},breaches:[],playerStatsDelta:{bluffsAttempted:own.filter(h=>h.kind==='CONTRIBUTE').length,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:s.burnSteps[human]?.length??0},profileDelta:{pointTurns:own.filter(h=>!['SWAP','SHOT'].includes(h.kind)).length,pointChecks:own.filter(h=>h.kind==='PUBLIC').length,pointPrivateChecks:own.filter(h=>h.kind==='PRIVATE').length,pointRotations:own.filter(h=>h.kind==='ROTATE').length,pointTampers:own.filter(h=>h.kind==='SWAP').length,pointHits:Number(!!s.hits[human]),pointPeeks:s.burnSteps[human]?.length??0},summaryLog:s.events.filter(h=>h.kind==='SHOT').map(h=>`${actor(s,h.actorId).name}：${h.hit?'响枪':'空枪'}，余点封存。`)};}
export function getPointRecap(runtime:PluginRuntimeSnapshot,_players:readonly Player[],id='human'):RoundRecap|null{const s=runtime.state as PointState,h=s.events.at(-1);if(!h)return null;const prior=[...s.events].reverse().find(e=>e.step<h.step)?.credits[id]??16,total=h.credits[id]!,row=highlight(id,actor(s,id).name,total-prior,total,'行动点',h.kind==='SHOT'&&h.actorId===id&&!h.hit);let reason='';
 if(h.kind==='PUBLIC')reason=`公开检查${h.pair!+1}/${(h.pair!+1)%s.players.length+1}格：共有${h.live}发实弹`;
 if(h.kind==='PRIVATE')reason=h.actorId===id?`本人私查相邻两格：${h.live}发实弹`:'一席完成私密检查，位置与结果封存';
 if(h.kind==='ROTATE')reason=`枪口从${h.from+1}号位转向${h.to+1}号位`;
 if(h.kind==='CONTRIBUTE')reason=h.charge===6?'公共篡改槽已满，等待秘密相邻互换':`公共篡改槽${h.charge}/6；个人出资封存`;
 if(h.kind==='SWAP')reason='相邻弹巢已秘密互换，旧检查线索全部标为过期';
 if(h.kind==='SHOT')reason=`第${h.barrel!+1}孔击发：${actor(s,h.actorId).name}${h.hit?'中弹，列入本场垫底组':'空枪生还'}`;
 return {id:recapId(runtime,h.step),gameId:s.gameId,round:h.step,roundLabel:h.kind==='SHOT'?`第 ${s.shotIndex} 枪结算`:`第 ${h.step} 步回执`,winnerTitle:h.kind==='SHOT'?`${actor(s,h.actorId).name} ${h.hit?'响枪':'生还'}`:h.kind==='PUBLIC'?'公开检查完成':h.kind==='ROTATE'?'枪口方位改变':h.kind==='SWAP'?'篡改完成':h.kind==='PRIVATE'?'私密检查完成':'篡改槽更新',reasonSummary:reason,playerDelta:row.text,highlights:[row],mode:h.kind==='SHOT'?'popup':'banner',details:['其他席的剩余行动点与私密检查、秘密换位继续封存。']};}
export function validatePointRuntime(value:unknown,players?:readonly Player[],matchId?:string):value is PointState{try{if(!record(value))return false;const s=value as unknown as PointState;if(s.gameId!=='pointRoulette'||s.rulesVersion!==1||!validM3Players(s.players,[4,8],players)||typeof s.matchId!=='string'||matchId&&s.matchId!==matchId||!int(s.day,1,100)||!int(s.rngSeed,0,0xffffffff)||!['rookie','pro','god'].includes(s.difficulty)||!Array.isArray(s.contracts)||!record(s.relationships)||!Array.isArray(s.socialSignals)||!Array.isArray(s.commands)||s.commands.length>500)return false;
 let r=createPointRoulette(s);for(const c of s.commands){if(c.kind==='ACT')r=actPoint(r,c.actorId,c.action);else if(c.kind==='SWAP')r=swapPoint(r,c.actorId,c.pair);else if(c.kind==='SHOT')r=firePoint(r);else if(c.kind==='PEEK'){r.players=r.players.map(p=>({...p,pieces:[{id:'audit',source:'TRADE',glyphId:'NONE',isFlipped:false,rotation:0}]}));r=burnPointPeek(r,c.actorId,c.targetId);}else if(c.kind==='TRAP')r=planPointTrap(r,c.actorId);else return false;}
 const fields=['round','serial','exhaustedCount','status','seatOrder','turn','muzzle','charge','epoch','barrels','credits','publicChecks','privateChecks','burnSteps','peeks','shotIndex','hits','events','commands'] as const;return fields.every(k=>JSON.stringify(r[k])===JSON.stringify(s[k]))&&JSON.stringify((r.loopholes?.uses??[]).map(u=>[u.round,u.fulfilled,u.benefit]))===JSON.stringify((s.loopholes?.uses??[]).map(u=>[u.round,u.fulfilled,u.benefit]));
 }catch{return false;}}




export function choosePointAction(o:PointObservation,rng:RandomSource):PointAction|{kind:'SWAP';pair:number}{const collapse=mentalPolicy(o.actor,{gameId:'pointRoulette',round:o.round})?.collapse;if(o.actor.aiBrain?.enabled&&(o.actor.aiBrain.legacyThroughRound??0)<o.round&&collapse!=='ALL_IN'&&collapse!=='FOLLOW')return resolveIsmctsAction({gameId:'pointRoulette',actor:o.actor,difficulty:o.difficulty,round:o.round},o,pointRouletteIsmcts,rng);return selectLegacyUtility("pointRoulette",o,rng,brainRng=>choosePointActionLegacyV40(o,brainRng));}
