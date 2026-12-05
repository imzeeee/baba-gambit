import type {DifficultyLevel} from '../../v2/types';
import type {NpcPsyche,PsycheActor} from './types';
import {readPsyche,evolvePsyche,emotionBand,getBehaviorPolicy} from './engine';
import {generateModularDialogue} from './dialogue';
import type {BackgroundId} from '../../v32/backgrounds';
export interface MindBackgroundContext {id?:BackgroundId;deathMatch?:boolean}

export type VerbalProbeType='question_hand'|'warn_betrayal'|'taunt_ego';
/** The host may derive these two flags from a sealed intention. No card/identity enters here. */
export interface MindTruth {bluff?:boolean;concealing?:boolean;resourceBand?:'充裕'|'过半'|'告急'}
export interface MindActor extends PsycheActor {name:string;avatarSeed:string;truth?:MindTruth}
export interface PhysicalCue {intensity:'calm'|'uneasy'|'critical';glance:boolean;sweat:boolean;tremble:boolean}
export interface MindClue {
  id:string;actorId:string;actorName:string;round:number;day:number;gameId:string;
  kind:'INSIGHT'|'PROBE';intensity:PhysicalCue['intensity'];estimatedBpm:number;
  physicalTell:string;behavioralHint:string;reply?:string;probeType?:VerbalProbeType;
}
export interface InsightRuntime {version:1;matchId:string;insightRemaining:number;probeRemaining:number;actionIds:string[];clues:MindClue[];riskProbeUsed?:boolean}
export interface MindAction {kind:'INSIGHT'|'PROBE';actorId:string;token:string;round:number;day:number;gameId:string;gameName?:string;seed:number|string;betweenRounds:boolean;probeType?:VerbalProbeType;background?:MindBackgroundContext}
export interface MindChange {runtime:InsightRuntime;actorId:string;psyche?:NpcPsyche}
const types:VerbalProbeType[]=['question_hand','warn_betrayal','taunt_ego'];
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const string=(v:unknown,max=500):v is string=>typeof v==='string'&&v.length>0&&v.length<=max;
const integer=(v:unknown,min=0,max=100000):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max;
export const insightAllowance=(difficulty:DifficultyLevel,background:MindBackgroundContext={})=>(difficulty==='rookie'?3:2)+Number(background.id==='forensic_auditor');
export function createInsightRuntime(matchId:string,difficulty:DifficultyLevel='pro',background:MindBackgroundContext={}):InsightRuntime{return {version:1,matchId,insightRemaining:insightAllowance(difficulty,background),probeRemaining:2,actionIds:[],clues:[]};}
/** Rebuild an optional UI checkpoint field-by-field. Incompatible matches never share resources. */
export function readInsightRuntime(value:unknown,matchId:string,difficulty:DifficultyLevel='pro',background:MindBackgroundContext={}):InsightRuntime {
  const empty=createInsightRuntime(matchId,difficulty,background);
  if(!record(value)||value.version!==1||value.matchId!==matchId)return empty;
  const actionIds=Array.isArray(value.actionIds)?[...new Set(value.actionIds.filter((id):id is string=>string(id,500)))].slice(-64):[];
  const clues:MindClue[]=[];
  for(const c of Array.isArray(value.clues)?value.clues:[]){
    if(!record(c)||!string(c.id)||!string(c.actorId)||!string(c.actorName,80)||!integer(c.round,1)||!integer(c.day,1)||!string(c.gameId,100)||!['INSIGHT','PROBE'].includes(String(c.kind))||!['calm','uneasy','critical'].includes(String(c.intensity))||!integer(c.estimatedBpm,55,160)||!string(c.physicalTell,300)||!string(c.behavioralHint,500)||clues.some(x=>x.id===c.id))continue;
    clues.push({id:c.id,actorId:c.actorId,actorName:c.actorName,round:c.round,day:c.day,gameId:c.gameId,kind:c.kind as MindClue['kind'],intensity:c.intensity as MindClue['intensity'],estimatedBpm:c.estimatedBpm,physicalTell:c.physicalTell,behavioralHint:c.behavioralHint,...(string(c.reply,1000)?{reply:c.reply}:{}),...(types.includes(c.probeType as VerbalProbeType)?{probeType:c.probeType as VerbalProbeType}:{})});
  }
  // Counts are bounded by both the saved balance and existing receipts: pruning cannot refund use.
  const insightUsed=clues.filter(c=>c.kind==='INSIGHT').length,probeUsed=clues.filter(c=>c.kind==='PROBE').length,riskProbeUsed=value.riskProbeUsed===true;
  const freeUsed=Number(background.id==='insolvency_risk'&&background.deathMatch&&riskProbeUsed&&probeUsed>0);
  return {...empty,actionIds,clues:clues.slice(-32),...(riskProbeUsed?{riskProbeUsed:true}:{}),insightRemaining:Math.min(integer(value.insightRemaining,0,empty.insightRemaining)?value.insightRemaining:empty.insightRemaining,Math.max(0,empty.insightRemaining-insightUsed)),probeRemaining:Math.min(integer(value.probeRemaining,0,2)?value.probeRemaining:2,Math.max(0,2-probeUsed+freeUsed))};
}
export function physicalCue(actor:MindActor,truth:MindTruth=actor.truth??{}):PhysicalCue {
  const p=readPsyche(actor.psyche,actor),critical=emotionBand(p)==='PANIC';
  const strained=p.panic>=55||truth.bluff===true||truth.concealing===true;
  return {intensity:critical?'critical':strained?'uneasy':'calm',glance:truth.bluff===true||truth.concealing===true,sweat:p.panic>=55,tremble:critical};
}
function physiology(actor:MindActor,truth:MindTruth):Pick<MindClue,'estimatedBpm'|'physicalTell'|'behavioralHint'|'intensity'> {
  const cue=physicalCue(actor,truth),p=readPsyche(actor.psyche,actor);
  if(cue.intensity==='critical')return {intensity:'critical',estimatedBpm:140,physicalTell:'额角冷汗、呼吸断续，握牌的指节出现细颤。',behavioralHint:'已处于极高压力区间，下一次选择可能明显偏离惯常节奏；激进和退缩都有可能。'};
  if(cue.glance)return {intensity:'uneasy',estimatedBpm:p.panic>=55?125:105,physicalTell:'目光短暂偏向左上方，指尖在回答前收紧。',behavioralHint:'言行存在不一致的可能，也可能只是紧张；应结合公开履历判断，不代表任何具体牌面或身份。'};
  if(cue.intensity==='uneasy')return {intensity:'uneasy',estimatedBpm:120,physicalTell:'吞咽次数增多，呼吸比刚才更浅，额角有汗。',behavioralHint:'承压后更容易追损或依赖他人的公开信号，仍不能据此确定下一手。'};
  return {intensity:'calm',estimatedBpm:75,physicalTell:'呼吸平稳，手指动作规律，目光没有明显游移。',behavioralHint:p.greed>=65?'对收益的关注正在加强；镇定不等于可信。':'目前较能维持原有思考节奏；平稳不代表一定守约。'};
}
/** Resource spending and psychology are deterministic; no game state, private cards or RNG cursor is accepted. */
export function performMindAction(runtime:InsightRuntime,action:MindAction,actor:MindActor,truth:MindTruth=actor.truth??{}):MindChange|null {
  if(action.actorId!==actor.id||!string(action.token)||!integer(action.round,1)||!integer(action.day,1)||!string(action.gameId,100)||runtime.matchId.length===0||runtime.actionIds.includes(action.token)||!['INSIGHT','PROBE'].includes(action.kind))return null;
  if(runtime.clues.some(c=>c.actorId===actor.id&&c.round===action.round&&c.kind===action.kind))return null;
  if(action.kind==='INSIGHT'&&runtime.insightRemaining<=0)return null;
  const freeProbe=action.kind==='PROBE'&&action.background?.id==='insolvency_risk'&&action.background.deathMatch===true&&!runtime.riskProbeUsed&&!runtime.clues.some(c=>c.kind==='PROBE');
  if(action.kind==='PROBE'&&(!action.betweenRounds||runtime.probeRemaining<=0&&!freeProbe||!types.includes(action.probeType!)))return null;
  const id=`${runtime.matchId}:mind:${action.token}`,base={id,actorId:actor.id,actorName:actor.name,round:action.round,day:action.day,gameId:action.gameId};
  let psyche:NpcPsyche|undefined,reply:string|undefined;
  let source=actor;
  if(action.kind==='PROBE'){
    const p=readPsyche(actor.psyche,actor),provocation=action.probeType==='taunt_ego';
    psyche=evolvePsyche(p,actor,{id,kind:'PROBE',day:action.day,round:action.round,gameId:action.gameId,gameName:action.gameName??action.gameId,targetId:'human',severity:provocation?75:truth.bluff||truth.concealing?65:35,amount:provocation?1:0});
    const line=generateModularDialogue({id:actor.id,personality:actor.personality,psyche},emotionBand(psyche),'PROBE',psyche.memoryTags,{seed:`${action.seed}:probe:${action.probeType}`,day:action.day,round:action.round,gameId:action.gameId,gameName:action.gameName});
    psyche=line.psyche;reply=`${emotionBand(psyche)==='PANIC'?'……':emotionBand(psyche)==='TENSE'?'…':''}${line.line}`;
    source={id:actor.id,name:actor.name,avatarSeed:actor.avatarSeed,personality:actor.personality,psyche};
  }
  const clue:MindClue={...base,kind:action.kind,...physiology(source,truth),...(reply?{reply,probeType:action.probeType}: {})};
  if(action.gameId==='lifetimeAuction'&&truth.resourceBand)clue.behavioralHint+=` 寿命耗用判断：${truth.resourceBand}。这是宽泛行为线索，不是精确余额，也不证明本轮是否出价。`;
  if(action.background?.id==='insolvency_risk'&&readPsyche(source.psyche,source).panic>80){
    const mode=getBehaviorPolicy(source,{round:action.round,gameId:action.gameId}).collapse;
    clue.behavioralHint+=mode==='ALL_IN'?' 磕碰警觉：其高压反应偏向追加风险，留意公开加码。':mode==='FOLLOW'?' 磕碰警觉：其高压反应偏向缩减敞口，留意公开退让。':' 磕碰警觉：风险倾向尚未定型，先核对公开加码和退让。';
  }
  return {actorId:actor.id,...(psyche?{psyche}:{}),runtime:{version:1,matchId:runtime.matchId,insightRemaining:runtime.insightRemaining-Number(action.kind==='INSIGHT'),probeRemaining:runtime.probeRemaining-Number(action.kind==='PROBE'&&!freeProbe),...(runtime.riskProbeUsed||freeProbe?{riskProbeUsed:true}:{}),actionIds:[...runtime.actionIds,action.token],clues:[...runtime.clues,clue]}};
}
