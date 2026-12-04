import {selectLegacyUtility} from '../../ai/kernel/legacy';
import {chooseGradationCfr,chooseGradationConstruction} from '../../ai/cfr/games/gradation';
import {profileMetrics} from '../../ai/kernel/profiler';
import type {DeathMatchInitContext,PluginRuntimeSnapshot} from '../../v2/pluginTypes';
import type {Player} from '../../types/game';
import type {MinigameResult} from '../../types/minigame';
import type {LedgerFrame} from '../../v3/ledger';
import type {LoopholeRuntime} from '../../v3/intrigue/loopholeTypes';
import {createSeededRng,type RandomSource} from '../../utils/rng';
import {record,validM3Players} from '../../m3/validation';
import {mentalPolicy,mentalPersonality} from '../../v3/psychology/decision';
import {highlight,prioritizeHighlights,recapId,type RoundRecap} from '../../v341/recapTypes';

export const GRADATION_PRESETS=[{name:'均衡阶梯',values:[1,2,3,4,5,6,7]},{name:'弃浅冲顶',values:[0,1,2,3,4,9,11]},{name:'中段压制',values:[0,1,3,5,6,7,8]}] as const;
const int=(v:unknown,min=0,max=1000):v is number=>Number.isSafeInteger(v)&&Number(v)>=min&&Number(v)<=max;
const clone=<T,>(v:T):T=>structuredClone(v);
export function isGradationLoadout(values:unknown):values is number[]{return Array.isArray(values)&&values.length===7&&values.every((n,i)=>int(n,0,30)&&(i===0||n>values[i-1]!))&&values.reduce((a,b)=>a+b,0)<=30;}
let legalCache:readonly (readonly number[])[]|undefined;
/** Exhaustive legal allocations depend on the printed constraints, never an opponent's loadout. */
export function legalGradationLoadouts():readonly (readonly number[])[]{
 if(!legalCache){const out:number[][]=[];const visit=(values:number[],sum:number)=>{if(values.length===7){out.push(values);return;}const left=7-values.length,start=values.length?values.at(-1)!+1:0;for(let n=start;sum+left*n+left*(left-1)/2<=30;n++)visit([...values,n],sum+n);};visit([],0);legalCache=Object.freeze(out.map(v=>Object.freeze(v)));}return legalCache;
}
export interface GradationRange {level:number;min:number;max:number;known:boolean;used:boolean}
export function gradationBounds(known:Readonly<Record<number,number>>={},used:readonly number[]=[]):{ranges:GradationRange[];candidates:number}{
 const entries=Object.entries(known);if(entries.some(([k,v])=>!int(Number(k),0,6)||!int(v,0,30)))throw Error('公开罐号或数字无效。');
 const candidates=legalGradationLoadouts().filter(values=>entries.every(([k,v])=>values[Number(k)]===v));if(!candidates.length)throw Error('公开线索与递增、总和约束矛盾。');
 return {ranges:Array.from({length:7},(_,level)=>({level,min:Math.min(...candidates.map(a=>a[level]!)),max:Math.max(...candidates.map(a=>a[level]!)),known:Object.hasOwn(known,level),used:used.includes(level)})),candidates:candidates.length};
}
export type GradationCommand={kind:'DRAFT'|'FILL';actorId:string;values:number[]}|{kind:'SELECT';actorId:string;level:number}|{kind:'PEEK';actorId:string;level:number}|{kind:'PLAN';actorId:string}|{kind:'NEXT'};
export interface GradationRound {round:number;levels:Record<string,number>;values:Record<string,number>;winnerId:string|null;wins:Record<string,number>;gains:Record<string,number>;openedSums:Record<string,number>}
export interface GradationState {
 constructionPolicy?:'CFR1';initialPlayers?:Player[];
 gameId:'gradation';rulesVersion:1;players:Player[];contracts:DeathMatchInitContext['contracts'];day:number;matchId:string;rngSeed:number;difficulty:'rookie'|'pro'|'god';modifier?:DeathMatchInitContext['modifier'];
 round:number;maxRounds:7;status:'FILLING'|'SELECT'|'ROUND_RESULT'|'FINISHED';turn:string;firstId:string;tiePriorityId:string;winnerId:string|null;tieReason:'WINS'|'LOW_SUM'|'REMAINING_MAX'|'PUBLIC_PRIORITY'|null;
 drafts:Record<string,number[]>;loadouts:Record<string,number[]>;filled:Record<string,boolean>;used:Record<string,number[]>;selected:Record<string,number>;wins:Record<string,number>;openedSums:Record<string,number>;peeks:Record<string,Record<number,number>>;burnRounds:Record<string,number[]>;history:GradationRound[];commands:GradationCommand[];loopholes?:LoopholeRuntime;
}
const foe=(s:Pick<GradationState,'players'>,id:string)=>{if(!s.players.some(p=>p.id===id))throw Error('本桌没有该席位。');return s.players.find(p=>p.id!==id)!.id;};
function npcLoadout(ctx:DeathMatchInitContext,id:string):number[]{const rng=createSeededRng(`${ctx.rngSeed??0}:gradation:fill:${id}`),difficulty=ctx.difficulty??'pro';if(difficulty==='rookie')return [...GRADATION_PRESETS[Math.floor(rng()*3)]!.values];const pool=legalGradationLoadouts().filter(v=>v.reduce((a,b)=>a+b,0)>=28&&(difficulty!=='god'||v[3]!>=3&&v[5]!>=6));return [...pool[Math.floor(rng()*pool.length)]!];}
export function createGradation(ctx:DeathMatchInitContext,useCfr=ctx.players.some(p=>p.aiBrain?.enabled),constructionPlayers?:Player[]):GradationState {
 if(!validM3Players(ctx.players,2)||ctx.players.filter(p=>p.isHuman).length>1||!int(ctx.rngSeed??0,0,0xffffffff))throw Error('渐变需要两名不同参赛者与有效局号。');
 const players=clone(ctx.players).sort((a,b)=>Number(b.isHuman)-Number(a.isHuman)),ids=players.map(p=>p.id),seed=ctx.rngSeed??0,first=ids[createSeededRng(`${seed}:gradation:first`)()<.5?0:1]!,human=players.find(p=>p.isHuman);
 const initialPlayers=useCfr?clone(constructionPlayers??players).map(p=>({...p,...(p.aiBrain?{aiBrain:{...p.aiBrain,profilesByRound:{...p.aiBrain.profilesByRound,'0':p.aiBrain.profilesByRound?.['0']??profileMetrics(p.aiBrain.profile)}}}:{})})):undefined;
 const loadouts=Object.fromEntries(players.map(p=>[p.id,p.isHuman?[...GRADATION_PRESETS[0].values]:useCfr?chooseGradationConstruction(initialPlayers!.find(a=>a.id===p.id)!,ctx.difficulty??'pro',createSeededRng(`${seed}:gradation:fill:${p.id}`)):npcLoadout(ctx,p.id)]));
 return {gameId:'gradation',rulesVersion:1,players,...(initialPlayers?{constructionPolicy:'CFR1' as const,initialPlayers}:{}),contracts:clone(ctx.contracts),day:ctx.day,matchId:ctx.matchId,rngSeed:seed,difficulty:ctx.difficulty??'pro',...(ctx.modifier?{modifier:clone(ctx.modifier)}:{}),round:1,maxRounds:7,status:human?'FILLING':'SELECT',turn:human?.id??first,firstId:first,tiePriorityId:ids[createSeededRng(`${seed}:gradation:priority`)()<.5?0:1]!,winnerId:null,tieReason:null,drafts:clone(loadouts),loadouts,filled:Object.fromEntries(players.map(p=>[p.id,!p.isHuman])),used:Object.fromEntries(ids.map(id=>[id,[]])),selected:{},wins:Object.fromEntries(ids.map(id=>[id,0])),openedSums:Object.fromEntries(ids.map(id=>[id,0])),peeks:{},burnRounds:{},history:[],commands:[]};
}
export function draftGradation(s:GradationState,id:string,values:number[]):GradationState {if(s.status!=='FILLING'||s.turn!==id||s.filled[id]||!Array.isArray(values)||values.length!==7||values.some(v=>!int(v,0,30)))throw Error('装填编辑仅接受七个0至30的整数。');return {...s,drafts:{...s.drafts,[id]:[...values]},commands:[...s.commands,{kind:'DRAFT',actorId:id,values:[...values]}]};}
export function fillGradation(s:GradationState,id:string,values:readonly number[]=s.drafts[id]!):GradationState {
 if(s.status!=='FILLING'||s.turn!==id||s.filled[id]||!isGradationLoadout(values))throw Error('七罐须为非负严格递增整数，且总和不超过30。');
 return {...s,status:'SELECT',turn:s.firstId,drafts:{...s.drafts,[id]:[...values]},loadouts:{...s.loadouts,[id]:[...values]},filled:{...s.filled,[id]:true},commands:[...s.commands,{kind:'FILL',actorId:id,values:[...values]}]};
}
export function publicGradationKnown(s:Pick<GradationState,'history'>,targetId:string):Record<number,number>{return Object.fromEntries(s.history.map(h=>[h.levels[targetId]!,h.values[targetId]!]));}
function knownFor(s:GradationState,id:string,target:string){return {...publicGradationKnown(s,target),...(s.peeks[id]??{})};}
export function gradationWinner(s:Pick<GradationState,'players'|'wins'|'openedSums'|'loadouts'|'used'|'tiePriorityId'>):{winnerId:string;tieReason:NonNullable<GradationState['tieReason']>}{
 const [a,b]=s.players.map(p=>p.id) as [string,string];if(s.wins[a]!==s.wins[b])return {winnerId:s.wins[a]!>s.wins[b]!?a:b,tieReason:'WINS'};
 if(s.openedSums[a]!==s.openedSums[b])return {winnerId:s.openedSums[a]!<s.openedSums[b]!?a:b,tieReason:'LOW_SUM'};
 const remaining=(id:string)=>Math.max(-1,...s.loadouts[id]!.filter((_,i)=>!s.used[id]!.includes(i))),x=remaining(a),y=remaining(b);if(x!==y)return {winnerId:x>y?a:b,tieReason:'REMAINING_MAX'};
 return {winnerId:s.tiePriorityId,tieReason:'PUBLIC_PRIORITY'};
}
export function selectGradation(s:GradationState,id:string,level:number):GradationState {
 if(s.status!=='SELECT'||s.turn!==id||s.selected[id]!==undefined||!int(level,0,6)||s.used[id]!.includes(level))throw Error('轮到本人时才能秘密派出一个未用色阶。');
 const selected={...s.selected,[id]:level},base={...s,selected,commands:[...s.commands,{kind:'SELECT' as const,actorId:id,level}]};if(Object.keys(selected).length<2)return {...base,turn:foe(s,id)};
 const ids=s.players.map(p=>p.id),values=Object.fromEntries(ids.map(p=>[p,s.loadouts[p]![selected[p]!]!])),winner=values[ids[0]!]===values[ids[1]!] ? null:ids[values[ids[0]!]!>values[ids[1]!]!?0:1]!,wins=Object.fromEntries(ids.map(p=>[p,s.wins[p]!+Number(p===winner)])),openedSums=Object.fromEntries(ids.map(p=>[p,s.openedSums[p]!+values[p]!])),used=Object.fromEntries(ids.map(p=>[p,[...s.used[p]!,selected[p]!]])),row:GradationRound={round:s.round,levels:{...selected},values,winnerId:winner,wins:{...wins},gains:Object.fromEntries(ids.map(p=>[p,Number(p===winner)])),openedSums:{...openedSums}};
 const terminal=s.round===7||Math.max(wins[ids[0]!]!,wins[ids[1]!]!)>=4&&Math.abs(wins[ids[0]!]!-wins[ids[1]!]!)>7-s.round;
 const uses=s.loopholes?.uses.map(u=>{if(u.round!==s.round)return u;const enemy=foe(s,u.humanId),our=selected[u.humanId]!,their=selected[enemy]!,bound=gradationBounds(knownFor(s,u.humanId,enemy),s.used[enemy]).ranges[their]!,minimal=s.loadouts[u.humanId]!.filter((_,i)=>!s.used[u.humanId]!.includes(i)).filter(v=>v>bound.max).sort((a,b)=>a-b)[0];return {...u,fulfilled:true,benefit:winner===u.humanId&&(our<their||values[u.humanId]===minimal)};});
 const next:GradationState={...base,wins,openedSums,used,history:[...s.history,row],status:terminal?'FINISHED':'ROUND_RESULT',...(uses?{loopholes:{version:1,uses}}:{})};return terminal?{...next,...gradationWinner(next)}:next;
}
export function advanceGradation(s:GradationState):GradationState {if(s.status!=='ROUND_RESULT'||s.round>=7)throw Error('当前揭晓尚未结算或已终裁。');const first=foe(s,s.firstId);return {...s,round:s.round+1,status:'SELECT',firstId:first,turn:first,selected:{},commands:[...s.commands,{kind:'NEXT'}]};}
export function canPeekGradation(s:GradationState,id:string,level:number){return s.status==='SELECT'&&s.turn===id&&s.selected[id]===undefined&&int(level,0,6)&&!s.used[foe(s,id)]!.includes(level)&&s.peeks[id]?.[level]===undefined&&!s.burnRounds[id]?.includes(s.round)&&!!s.players.find(p=>p.id===id)?.pieces.length&&!s.modifier?.disablePieceBurn;}
export function burnGradationPeek(s:GradationState,id:string,level:number):GradationState {
 if(!canPeekGradation(s,id,level))throw Error('本轮已透视、该罐已开或已知、匹斯不足，未收费。');const value=s.loadouts[foe(s,id)]![level]!;
 return {...s,players:s.players.map(p=>p.id===id?{...p,pieces:p.pieces.slice(1)}:p),peeks:{...s.peeks,[id]:{...(s.peeks[id]??{}),[level]:value}},burnRounds:{...s.burnRounds,[id]:[...(s.burnRounds[id]??[]),s.round]},commands:[...s.commands,{kind:'PEEK',actorId:id,level}]};
}
export function planGradationCounter(s:GradationState,id:string):GradationState {if(s.status!=='SELECT'||s.turn!==id||s.selected[id]!==undefined||s.loopholes?.uses.some(u=>u.round===s.round))throw Error('派罐前每轮仅登记一次田忌反制。');return {...s,loopholes:{version:1,uses:[...(s.loopholes?.uses??[]),{gameId:'gradation',round:s.round,humanId:id,targetId:foe(s,id),accepted:true}]},commands:[...s.commands,{kind:'PLAN',actorId:id}]};}
/** Only own loadout + public opened numbers + this viewer's paid receipt enter the DTO. */
export function buildGradationObservation(s:GradationState,id:string){
 const self=s.players.find(p=>p.id===id);if(!self)throw Error('观察席位不存在。');const enemy=foe(s,id),known=knownFor(s,id,enemy),deduction=gradationBounds(known,s.used[enemy]);
 return {actorId:id,opponentId:enemy,round:s.round,status:s.status,turn:s.turn,difficulty:s.difficulty,ownValues:[...s.loadouts[id]!],ownUsed:[...s.used[id]!],ownSelected:s.selected[id]??null,opponentUsed:[...s.used[enemy]!],opponentKnown:known,ranges:deduction.ranges,candidates:deduction.candidates,wins:{...s.wins},openedSums:{...s.openedSums},history:s.history.map(h=>({...h,levels:{...h.levels},values:{...h.values},wins:{...h.wins},gains:{...h.gains},openedSums:{...h.openedSums}})),aiBrain:self.aiBrain,personality:{...self.personality},...(self.psyche?{psyche:clone(self.psyche)}:{})};
}
export type GradationObservation=ReturnType<typeof buildGradationObservation>;
export function chooseGradationJarLegacyV40(o:GradationObservation,rng:RandomSource=()=>.5):number {
 const own=o.ownValues.map((value,level)=>({level,value})).filter(v=>!o.ownUsed.includes(v.level)),enemy=o.ranges.filter(r=>!r.used),model={id:o.actorId,personality:o.personality,psyche:o.psyche},policy=mentalPolicy(model,{gameId:'gradation',round:o.round,opponentId:o.opponentId,leading:o.wins[o.actorId]!>o.wins[o.opponentId]!}),risk=mentalPersonality(model,{gameId:'gradation',round:o.round}).risk;
 if(policy?.collapse==='ALL_IN')return [...own].sort((a,b)=>b.value-a.value)[0]!.level;if(policy?.collapse==='FOLLOW')return [...own].sort((a,b)=>a.value-b.value)[0]!.level;
 if(o.difficulty==='rookie')return own[Math.min(own.length-1,Math.floor(rng()*own.length))]!.level;
 const candidates=legalGradationLoadouts().filter(v=>Object.entries(o.opponentKnown).every(([i,n])=>v[Number(i)]===n));
 const ranking=own.map(card=>{let win=0,spent=0,total=0;for(const allocation of candidates)for(const target of enemy){const n=allocation[target.level]!,prior=o.difficulty==='god'?1+(7-target.level)*.05+Number(n>card.value)*risk*.2:1;win+=(card.value>n?1:card.value===n?.32:0)*prior;total+=prior;}spent=card.value/(Math.max(1,...own.map(c=>c.value)));const safe=enemy.some(r=>card.value>r.max)?1:0;return {level:card.level,value:(win/Math.max(1,total))*8-spent*(o.round<5?1.25:.35)+(o.difficulty==='god'?safe*.4:0)+(rng()-.5)*(o.difficulty==='god'?.04:.25)};});
 return ranking.sort((a,b)=>b.value-a.value||a.level-b.level)[0]!.level;
}
export function getGradationPublicView(s:GradationState,id=s.players.find(p=>p.isHuman)?.id??s.players[0]!.id){const o=buildGradationObservation(s,id);return {gameId:s.gameId,round:s.round,status:s.status,turn:s.turn,tiePriorityId:s.tiePriorityId,own:{id,values:o.ownValues,draft:[...s.drafts[id]!],used:o.ownUsed,selected:o.ownSelected,filled:s.filled[id]!},opponent:{id:o.opponentId,ranges:o.ranges,used:o.opponentUsed},candidateCount:o.candidates,actors:s.players.map(p=>({id:p.id,name:p.name,wins:s.wins[p.id]!,openedSum:s.openedSums[p.id]!,remaining:7-s.used[p.id]!.length})),history:o.history,last:o.history.at(-1)??null,planned:s.loopholes?.uses.some(u=>u.round===s.round)??false};}
export function getGradationLedger(s:GradationState,_id='human'):LedgerFrame{return {gameId:s.gameId,matchId:s.matchId,round:s.round,actors:s.players.map(p=>({id:p.id,name:p.name})),events:s.history.flatMap(h=>s.players.flatMap(p=>[{id:`${h.round}:${p.id}:play`,actorId:p.id,round:h.round,kind:'play' as const,value:h.values[p.id]!,label:`第${h.levels[p.id]!+1}阶公开开盖`},{id:`${h.round}:${p.id}:score`,actorId:p.id,round:h.round,kind:'chips' as const,value:h.wins[p.id]!,label:'累计公开胜场'}]))};}
export function getGradationRecap(runtime:PluginRuntimeSnapshot,players:readonly Player[],viewer='human'):RoundRecap|null {if(runtime.pluginId!=='gradation')return null;const s=runtime.state as GradationState,h=s.history?.at(-1);if(!h)return null;const name=(id:string)=>players.find(p=>p.id===id)?.name??'未知席',rows=players.map(p=>highlight(p.id,p.name,h.gains[p.id]!,h.wins[p.id]!,'胜点',p.id===h.winnerId)),open=players.map(p=>`${name(p.id)}第${h.levels[p.id]!+1}阶=${h.values[p.id]}`).join(' 对 ');return {id:recapId(runtime,h.round),gameId:s.gameId,round:h.round,roundLabel:`第 ${h.round} 轮开盖结算`,winnerTitle:h.winnerId?`${name(h.winnerId)} 数字较大获胜`:'同数平局 · 双方0分',reasonSummary:`${open}；${h.winnerId?`${name(h.winnerId)}+1胜点`:'双方不加分'}。`,playerDelta:rows.find(r=>r.actorId===viewer)?.text??'±0 胜点 → 0 胜点',highlights:prioritizeHighlights(rows,viewer),mode:'popup',details:players.map(p=>`${p.name}：已开数字合计 ${h.openedSums[p.id]}，累计 ${h.wins[p.id]} 胜。`)};}
export function getGradationResult(s:GradationState):MinigameResult {if(s.status!=='FINISHED'||!s.winnerId)throw Error('渐变尚未终裁。');const human=s.players.find(p=>p.isHuman)?.id??'',peeks=s.burnRounds[human]?.length??0;return {winnerIds:[s.winnerId],loserId:foe(s,s.winnerId),pieceRewards:{},playerStatsDelta:{bluffsAttempted:0,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:peeks},profileDelta:{gradationRounds:s.history.length,gradationWins:s.wins[human]??0,gradationTies:s.history.filter(h=>!h.winnerId).length,gradationPeeks:peeks,gradationUpsets:s.loopholes?.uses.filter(u=>u.humanId===human&&u.benefit).length??0,gradationLowSums:s.openedSums[human]??0} as MinigameResult['profileDelta'],summaryLog:s.history.map(h=>`渐变第${h.round}轮：${s.players.map(p=>`${p.name}第${h.levels[p.id]!+1}阶开${h.values[p.id]}`).join('，')}；${h.winnerId?'较大者得1胜点':'同数不加分'}。`)};}
export function validateGradationRuntime(raw:unknown,players?:readonly Player[],matchId?:string):raw is GradationState {
 try{if(!record(raw))return false;const s=raw as unknown as GradationState;if(s.gameId!=='gradation'||s.rulesVersion!==1||!validM3Players(s.players,2,players)||typeof s.matchId!=='string'||matchId&&s.matchId!==matchId||!int(s.day,1,100)||!int(s.rngSeed,0,0xffffffff)||!['rookie','pro','god'].includes(s.difficulty)||!Array.isArray(s.contracts)||!Array.isArray(s.commands)||s.commands.length>1000)return false;
 if(s.constructionPolicy!==undefined&&s.constructionPolicy!=='CFR1'||s.constructionPolicy==='CFR1'&&(!s.initialPlayers||!validM3Players(s.initialPlayers,2,s.players)))return false;
 let replay=createGradation({players:s.players.map(p=>({...p,pieces:Array.from({length:7},(_,i)=>({id:`audit:${p.id}:${i}`,source:'TRADE' as const,glyphId:'NONE' as const,isFlipped:false,rotation:0 as const}))})),contracts:s.contracts,day:s.day,matchId:s.matchId,rngSeed:s.rngSeed,difficulty:s.difficulty,modifier:s.modifier},s.constructionPolicy==='CFR1',s.initialPlayers);
 for(const c of s.commands){if(!record(c))return false;if(c.kind==='DRAFT')replay=draftGradation(replay,c.actorId,c.values);else if(c.kind==='FILL')replay=fillGradation(replay,c.actorId,c.values);else if(c.kind==='SELECT')replay=selectGradation(replay,c.actorId,c.level);else if(c.kind==='PEEK')replay=burnGradationPeek(replay,c.actorId,c.level);else if(c.kind==='PLAN')replay=planGradationCounter(replay,c.actorId);else if(c.kind==='NEXT')replay=advanceGradation(replay);else return false;}
 const fields=['round','maxRounds','status','turn','firstId','tiePriorityId','winnerId','tieReason','drafts','loadouts','filled','used','selected','wins','openedSums','peeks','burnRounds','history','commands'] as const;
 const uses=(v:LoopholeRuntime|undefined)=>(v?.uses??[]).map(({gameId,round,humanId,targetId,accepted,fulfilled,benefit})=>({gameId,round,humanId,targetId,accepted,fulfilled,benefit}));return fields.every(k=>JSON.stringify(s[k])===JSON.stringify(replay[k]))&&JSON.stringify(uses(s.loopholes))===JSON.stringify(uses(replay.loopholes));
 }catch{return false;}
}


export function chooseGradationJar(o:GradationObservation,rng:RandomSource=()=>.5):number{if(o.aiBrain?.enabled)return chooseGradationCfr(o,rng);return selectLegacyUtility("gradation",o,rng,brainRng=>chooseGradationJarLegacyV40(o,brainRng));}
