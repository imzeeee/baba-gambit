import {createSeededRng as deterministicFallback} from '../../utils/rng';
import type {MinorityState,VoteSide} from './engine';
import type {Player} from '../../types/game';
import {adjustRelationship} from '../../ai/relationships';
import {readPsyche} from '../../v3/psychology/engine';
import {latestLoophole} from '../../v3/intrigue/loopholeTypes';
import type {RandomSource} from '../../utils/rng';
import {backgroundId} from '../../v32/backgrounds';

export interface MinorityHedge {id:string;round:number;humanId:string;targetId:string;humanSide:VoteSide;status:'COUNTER'|'ACCEPTED'|'REFUSED'|'TERMINATED';plannedBetrayal:boolean;settled?:'KEPT'|'BROKEN';betrayerId?:string}
export interface MinorityControlEvent {id:string;round:number;kind:'HEDGE'|'BRIBE'|'BLUFF'|'KEPT'|'BROKEN';targetId?:string;line:string;accepted?:boolean;side?:VoteSide;betrayerId?:string;free?:boolean;declinedByPlayer?:boolean}
export interface MinorityControl {version:1;round:number;remaining:number;closed:boolean;actionIds:string[];locks:Record<string,VoteSide>;indications:Record<string,'SWAYING'|'SILENT'>;biases:Record<string,{side:VoteSide;weight:number}>;hedges:MinorityHedge[];events:MinorityControlEvent[]}
export type MinorityControlAction={kind:'HEDGE';targetId:string;humanSide:VoteSide;token:string}|{kind:'COUNTER';accept:boolean;token:string}|{kind:'BRIBE';targetId:string;side:VoteSide;token:string}|{kind:'BLUFF';crowdedSide:VoteSide;token:string};
const isObject=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==='object'&&!Array.isArray(value);
const side=(value:unknown):value is VoteSide=>value==='A'||value==='B';
const opposite=(value:VoteSide):VoteSide=>value==='A'?'B':'A';
const text=(value:unknown):value is string=>typeof value==='string'&&value.length>0&&value.length<500;
const roundNumber=(value:unknown)=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=1&&value<=100;
export const createMinorityControl=(round=1):MinorityControl=>({version:1,round,remaining:2,closed:false,actionIds:[],locks:{},indications:{},biases:{},hedges:[],events:[]});

/** Rebuild optional data. Legacy ballots remain intact and receive a fresh preparation window. */
export function readMinorityControl(value:unknown,round=1,playerIds:readonly string[]=[]):MinorityControl {
  const empty=createMinorityControl(round);if(!isObject(value)||value.version!==1)return empty;
  const validId=(id:unknown):id is string=>text(id)&&(!playerIds.length||playerIds.includes(id));
  const hedges:MinorityHedge[]=Array.isArray(value.hedges)?value.hedges.filter((h):h is Record<string,unknown>=>isObject(h)&&text(h.id)&&roundNumber(h.round)&&validId(h.humanId)&&validId(h.targetId)&&h.humanId!==h.targetId&&side(h.humanSide)&&['COUNTER','ACCEPTED','REFUSED','TERMINATED'].includes(String(h.status))).slice(-100).map(h=>({id:h.id as string,round:h.round as number,humanId:h.humanId as string,targetId:h.targetId as string,humanSide:h.humanSide as VoteSide,status:h.status as MinorityHedge['status'],plannedBetrayal:h.plannedBetrayal===true,...(h.settled==='KEPT'||h.settled==='BROKEN'?{settled:h.settled}:{}),...(validId(h.betrayerId)?{betrayerId:h.betrayerId}:{})})):[];
  const events:MinorityControlEvent[]=Array.isArray(value.events)?value.events.filter((e):e is Record<string,unknown>=>isObject(e)&&text(e.id)&&roundNumber(e.round)&&text(e.line)&&['HEDGE','BRIBE','BLUFF','KEPT','BROKEN'].includes(String(e.kind))).slice(-120).map(e=>({id:e.id as string,round:e.round as number,kind:e.kind as MinorityControlEvent['kind'],line:e.line as string,...(validId(e.targetId)?{targetId:e.targetId}:{}),...(typeof e.accepted==='boolean'?{accepted:e.accepted}:{}),...(side(e.side)?{side:e.side}:{}),...(validId(e.betrayerId)?{betrayerId:e.betrayerId}:{}),...(e.kind==='BLUFF'&&e.free===true?{free:true}:{}),...(e.declinedByPlayer===true?{declinedByPlayer:true}:{})})):[];
  if(value.round!==round)return {...empty,hedges,events};
  const used=Array.isArray(value.actionIds)?[...new Set(value.actionIds.filter(text))].slice(-4):[];
  const locks:Record<string,VoteSide>={},indications:MinorityControl['indications']={},biases:MinorityControl['biases']={};
  if(isObject(value.locks))for(const [id,v] of Object.entries(value.locks))if(validId(id)&&side(v))locks[id]=v;
  if(isObject(value.indications))for(const [id,v] of Object.entries(value.indications))if(validId(id)&&(v==='SWAYING'||v==='SILENT'))indications[id]=v;
  if(isObject(value.biases))for(const [id,v] of Object.entries(value.biases))if(validId(id)&&isObject(v)&&side(v.side)&&typeof v.weight==='number'&&Number.isFinite(v.weight))biases[id]={side:v.side,weight:Math.max(0,Math.min(120,v.weight))};
  return {...empty,remaining:Math.max(0,Math.min(2-used.filter(token=>!events.some(e=>e.id===token&&e.kind==='BLUFF'&&e.free)).length,typeof value.remaining==='number'&&Number.isInteger(value.remaining)?Math.max(0,value.remaining):0)),closed:value.closed===true,actionIds:used,locks,indications,biases,hedges,events};
}
export const minorityControl=(state:MinorityState)=>readMinorityControl(state.control,state.round,state.players.map(p=>p.id));
export function brokerFreeBluffAvailable(state:MinorityState):boolean {
  return backgroundId(state.players)==='debt_broker'&&!minorityControl(state).events.some(e=>e.round===state.round&&e.kind==='BLUFF');
}
export function validateMinorityControl(value:unknown,state:Pick<MinorityState,'round'|'players'>):boolean {if(value===undefined)return true;if(!isObject(value)||value.version!==1||value.round!==state.round||typeof value.remaining!=='number'||!Number.isInteger(value.remaining)||value.remaining<0||value.remaining>2)return false;return JSON.stringify(readMinorityControl(value,state.round,state.players.map(p=>p.id)))===JSON.stringify(value);}
function human(state:MinorityState):Player {const p=state.players.find(p=>p.isHuman&&state.activeIds.includes(p.id));if(!p)throw Error('你已退出本轮，不能操盘。');return p;}
function target(state:MinorityState,id:string):Player {const p=state.players.find(p=>p.id===id&&!p.isHuman&&state.activeIds.includes(p.id));if(!p)throw Error('只能向本轮在场对手提议。');return p;}
function assertWindow(state:MinorityState,allowZero=false){human(state);const c=minorityControl(state);if(state.phase!=='VOTE'||Object.keys(state.votes).length||c.closed||(!allowZero&&c.remaining<1))throw Error('本轮操盘已结束，不能再改动。');return c;}
function usedTarget(c:MinorityControl,id:string){return c.events.some(e=>e.round===c.round&&e.targetId===id&&e.kind==='BRIBE');}
export function previewMinorityBribe(state:MinorityState,targetId:string,_side:VoteSide):{accepted:boolean;reason:string;cost:0|1} {
  assertWindow(state);const c=minorityControl(state),p=target(state,targetId),me=human(state);
  if(!side(_side))throw Error('请选择买入的阵营。');
  if(!me.pieces.length)throw Error('需要一枚匹斯作为买票押金。');
  if(state.modifier?.disablePieceBurn)throw Error('本轮禁止用匹斯干预牌局。');
  if(c.locks[targetId]||usedTarget(c,targetId))throw Error('本轮已向此人报价，不能重复买票。');
  const old=latestLoophole(state,'minorityGame',state.round);
  if(old?.targetId===targetId||c.hedges.some(h=>h.round===state.round&&h.targetId===targetId&&['COUNTER','ACCEPTED'].includes(h.status)))throw Error('此人已有反向分流约定，不能重复锁票。');
  const psy=readPsyche(p.psyche,p),edge=state.relationships[targetId]?.[me.id],grudge=Math.max(psy.grudge,edge?.grudge??0);
  const score=30+(p.pieces.length<2?28:-12)+psy.greed*.34+psy.panic*.2-grudge*.7-p.personality.loyalty*15;
  const accepted=score>=55;
  return {accepted,reason:accepted?`${p.name}收下押金，答应锁住这一票。`:`${p.name}把匹斯推了回来：“这点钱，买不走我的退路。”`,cost:accepted?1:0};
}
/** Host guards the same window before transferring one existing coin; side does not affect acceptance. */
export function canPayMinorityBribe(state:MinorityState,playerId:string,reason:string):boolean {
  try{const parts=reason.split(':');return parts.length===3&&parts[0]==='MINORITY_BRIBE'&&String(state.round)===parts[1]&&human(state).id===playerId&&previewMinorityBribe(state,parts[2]!,'A').accepted;}catch{return false;}
}
function event(c:MinorityControl,entry:MinorityControlEvent):MinorityControl{return {...c,events:[...c.events,entry].slice(-120)};}
function spend(c:MinorityControl,token:string):MinorityControl {if(!text(token)||c.actionIds.includes(token))throw Error('这笔行动已经记账。');return {...c,remaining:c.remaining-1,actionIds:[...c.actionIds,token]};}
function riskControlRefusal(state:MinorityState,targetId:string,receipt:string):MinorityState {
  if(backgroundId(state.players)!=='insolvency_risk')return state;const me=human(state),p=target(state,targetId),before=readPsyche(p.psyche,p);
  if(before.eventIds.includes(receipt))return state;
  const relationships=adjustRelationship(state.relationships,p.id,me.id,{grudge:10}),psyche={...readPsyche(before,p,relationships[p.id]?.[me.id]),eventIds:[...before.eventIds,receipt]};
  return {...state,relationships,players:state.players.map(actor=>actor.id===p.id?{...actor,psyche,memory:{...actor.memory,grudgeByTarget:{...actor.memory.grudgeByTarget,[me.id]:psyche.grudge}}}:actor)};
}

export function applyMinorityControl(state:MinorityState,action:MinorityControlAction,rng:RandomSource=deterministicFallback('src/minigames/minorityGame/control.ts')):MinorityState {
  const freeBluff=action.kind==='BLUFF'&&brokerFreeBluffAvailable(state);
  let c=assertWindow(state,action.kind==='COUNTER'||freeBluff);const me=human(state);if(!text(action.token)||c.actionIds.includes(action.token))throw Error('这笔行动已经记账。');
  if(action.kind==='COUNTER'){
    const pending=c.hedges.find(h=>h.round===state.round&&h.status==='COUNTER');if(!pending)throw Error('桌上没有待答复的反条件。');
    const p=target(state,pending.targetId),updated={...pending,status:action.accept?'ACCEPTED' as const:'TERMINATED' as const};
    c={...c,hedges:c.hedges.map(h=>h.id===pending.id?updated:h)};
    // Answering an already paid-for proposal uses no further AP; the receipt still prevents duplicate answers.
    c=event(c,{id:action.token,round:state.round,kind:'HEDGE',targetId:p.id,accepted:action.accept,...(!action.accept&&backgroundId(state.players)==='insolvency_risk'?{declinedByPlayer:true}:{}),line:action.accept?`${p.name}：“就按这个分法。你先公开保证，赢了再分账。”`:`${p.name}收起了那份未签的约定。`});
    const declarations=action.accept?{...state.declarations,[me.id]:pending.humanSide}:state.declarations;
    const next={...state,declarations,control:c};return action.accept?next:riskControlRefusal(next,p.id,`${action.token}:declined`);
  }
  if(c.hedges.some(h=>h.round===state.round&&h.status==='COUNTER'))throw Error('先接受或终止桌上的反条件。');
  c=freeBluff?{...c,actionIds:[...c.actionIds,action.token]}:spend(c,action.token);
  if(action.kind==='BRIBE'){
    const decision=previewMinorityBribe(state,action.targetId,action.side),p=target(state,action.targetId),coin=me.pieces[0]!;
    c=event({...c,locks:decision.accepted?{...c.locks,[p.id]:action.side}:c.locks},{id:action.token,round:state.round,kind:'BRIBE',targetId:p.id,side:action.side,accepted:decision.accepted,line:decision.reason});
    const players=decision.accepted?state.players.map(v=>v.id===me.id?{...v,pieces:v.pieces.slice(1)}:v.id===p.id?{...v,pieces:[...v.pieces,coin]}:v):state.players;
    return {...state,players,control:c,log:[...state.log,decision.reason]};
  }
  if(action.kind==='HEDGE'){
    const p=target(state,action.targetId);if(!side(action.humanSide))throw Error('请选择自己承诺的阵营。');
    if(c.hedges.some(h=>h.round===state.round&&h.status!=='REFUSED'&&h.status!=='TERMINATED')||c.locks[p.id]||latestLoophole(state,'minorityGame',state.round))throw Error('本轮已有分流或锁票约定。');
    const psy=readPsyche(p.psyche,p),edge=state.relationships[p.id]?.[me.id],grudge=Math.max(psy.grudge,edge?.grudge??0),trust=edge?.trust??0;
    const bad=psy.memoryTags.filter(m=>m.targetId===me.id&&['betrayed_by_player','broken_alliance','blackmailed_by_player','caught_player_lying'].includes(m.kind)).reduce((n,m)=>n+m.severity,0);
    const standing=trust*.55+p.personality.loyalty*40-grudge*.6-bad*.12;
    const status=trust< -25||grudge>72||bad>=90||standing< -5?'REFUSED':standing>=25?'ACCEPTED':'COUNTER';
    const plannedBetrayal=status!=='REFUSED'&&rng()<Math.max(.02,Math.min(.85,(1-p.personality.loyalty)*.28+grudge*.004+bad*.0015-trust*.002));
    const hedge:MinorityHedge={id:`${state.matchId}:hedge:${state.round}:${p.id}`,round:state.round,humanId:me.id,targetId:p.id,humanSide:action.humanSide,status,plannedBetrayal};
    c=event({...c,hedges:[...c.hedges,hedge]},{id:action.token,round:state.round,kind:'HEDGE',targetId:p.id,accepted:status==='ACCEPTED',line:status==='REFUSED'?`${p.name}：“上桌之前的账还没清，别拿分红哄我。”`:status==='COUNTER'?`${p.name}：“你先当众保证投${action.humanSide}，我才肯分开站。赢来的匹斯照约平分。”`:`${p.name}：“你走${action.humanSide}，我走${opposite(action.humanSide)}。赢了再分账。”`});
    return {...state,control:c};
  }
  if(!side(action.crowdedSide))throw Error('请选择要公开施压的阵营。');
  const indications={...c.indications},biases={...c.biases},declarations={...state.declarations};let swayed=0,readers=0;
  for(const p of state.players.filter(p=>!p.isHuman&&state.activeIds.includes(p.id)&&!c.locks[p.id])){
    const psy=readPsyche(p.psyche,p),logic=p.personality.logic;
    const seesThrough=logic>.72&&rng()<(state.difficulty==='god'?.82:state.difficulty==='rookie'?.14:.46);
    if(seesThrough){readers++;biases[p.id]={side:action.crowdedSide,weight:35+logic*25};indications[p.id]='SILENT';continue;}
    const fear=Math.max(.12,Math.min(.93,.25+psy.panic*.005+(1-logic)*.3));
    if(rng()<fear){swayed++;indications[p.id]='SWAYING';biases[p.id]={side:opposite(action.crowdedSide),weight:30+psy.panic*.5};}
  }
  c=event({...c,indications,biases},{id:action.token,round:state.round,kind:'BLUFF',side:action.crowdedSide,...(freeBluff?{free:true}:{}),line:`你放话“${action.crowdedSide}边已经挤满了”。${swayed}人露出迟疑，${readers}人没有接话；这不代表他们的暗票。`});
  return {...state,declarations,control:c,log:[...state.log,c.events.at(-1)!.line]};
}
export function closeMinorityControl(state:MinorityState):MinorityState {
  if(state.phase!=='VOTE'||Object.keys(state.votes).length)throw Error('当前不能封存操盘。');const c=minorityControl(state);
  let next:MinorityState={...state,control:{...c,closed:true,hedges:c.hedges.map(h=>h.round===state.round&&h.status==='COUNTER'?{...h,status:'TERMINATED'}:h)}};
  if(backgroundId(state.players)==='insolvency_risk')for(const h of c.hedges.filter(h=>h.round===state.round&&h.status==='COUNTER')){
    const id=`${h.id}:closed`;next={...next,control:event(next.control!,{id,round:state.round,kind:'HEDGE',targetId:h.targetId,accepted:false,declinedByPlayer:true,line:'你收回了未签的分流约定。对方把这次拒绝记入了账。'})};
    next=riskControlRefusal(next,h.targetId,`${id}:declined`);
  }
  return next;
}
export function ownMinorityControl(state:MinorityState,actorId:string){const c=minorityControl(state),hedge=c.hedges.find(h=>h.round===state.round&&h.targetId===actorId&&h.status==='ACCEPTED');return {lockedSide:c.locks[actorId],hedgeSide:hedge?hedge.plannedBetrayal?hedge.humanSide:opposite(hedge.humanSide):undefined,bias:c.biases[actorId]};}
export function settleMinorityControl(state:MinorityState):MinorityState {
  let c=minorityControl(state),relationships=state.relationships;const events:MinorityControlEvent[]=[];
  const hedges=c.hedges.map((h):MinorityHedge=>{
    if(h.round!==state.round||h.status!=='ACCEPTED'||h.settled)return h;
    const kept=state.votes[h.humanId]===h.humanSide&&state.votes[h.targetId]===opposite(h.humanSide),betrayerId=state.votes[h.humanId]!==h.humanSide?h.humanId:h.targetId,victim=betrayerId===h.humanId?h.targetId:h.humanId;
    if(kept){relationships=adjustRelationship(adjustRelationship(relationships,h.humanId,h.targetId,{trust:6}),h.targetId,h.humanId,{trust:6});}
    else {relationships=adjustRelationship(relationships,victim,betrayerId,{trust:-35,grudge:35});}
    const line=kept?'反向分流约定已兑现，双方实际奖励会按约分账。':'反向分流的承诺落了空。有人撕掉了这份约定。';
    events.push({id:`${h.id}:settled`,round:state.round,kind:kept?'KEPT':'BROKEN',targetId:h.targetId,line,...(!kept?{betrayerId}:{})});
    return {...h,settled:kept?'KEPT':'BROKEN',...(!kept?{betrayerId}:{})};
  });
  c={...c,closed:true,hedges,events:[...c.events,...events]};
  return {...state,control:c,relationships};
}
/** Only real kept promises can share existing rewards. */
export function getMinorityControlHedges(state:MinorityState):[string,string][] {return minorityControl(state).hedges.filter(h=>h.settled==='KEPT').map(h=>[h.humanId,h.targetId]);}
export function getMinorityControlSettlementFacts(state:MinorityState){return minorityControl(state).hedges.filter(h=>h.settled).map(h=>({id:h.id,round:h.round,members:[h.humanId,h.targetId] as [string,string],kept:h.settled==='KEPT',betrayerId:h.betrayerId}));}
/** Explicit whitelist. No planned betrayal, numerical psychology, intended vote or final ballot enters here. */
export function getMinorityControlView(state:MinorityState,viewerId='human'){
  // Deliberately do not call the private controller normalizer: its betrayal plans and
  // intent biases are not inputs to a public board, even when their values are masked.
  const raw=state.control,me=state.players.find(p=>p.isHuman),isViewer=viewerId===me?.id;
  const c=isObject(raw)&&raw.version===1&&raw.round===state.round?raw as unknown as MinorityControl:createMinorityControl(state.round);
  const hedges=isViewer&&Array.isArray(c.hedges)?c.hedges.filter(h=>isObject(h)&&text(h.id)&&text(h.targetId)&&side(h.humanSide)&&h.round===state.round&&['ACCEPTED','COUNTER'].includes(h.status)).map(h=>({id:h.id,targetId:h.targetId,humanSide:h.humanSide,status:h.status,settled:h.settled})):[];
  const events=isViewer&&Array.isArray(c.events)?c.events.filter(e=>isObject(e)&&text(e.id)&&text(e.line)).slice(-4).map(({id,line,kind})=>({id,line,kind})):[];
  return {remaining:typeof c.remaining==='number'&&Number.isFinite(c.remaining)?Math.max(0,Math.min(2,c.remaining)):2,closed:c.closed===true,round:state.round,seats:state.players.filter(p=>state.activeIds.includes(p.id)).map(p=>{const indication=c.indications?.[p.id],declaration=indication==='SWAYING'||indication==='SILENT'?indication:state.declarations[p.id]??'SILENT';return {id:p.id,name:p.name,declaration,...(isViewer&&side(c.locks?.[p.id])?{boughtSide:c.locks[p.id]}:{})};}),hedges,events};
}
