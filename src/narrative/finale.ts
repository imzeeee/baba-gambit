import type {SeasonState} from '../types/season';
import {adjustRelationship,syncPlayerMemories} from '../ai/relationships';
import {accuseSuspect} from './judasCase';
import {traceFor} from './judasRoster';
import {provenBreaches} from './breaches';

/** Match eligibility and the destination of a rejected crate are independent.
 * A mud recipient leaving a match goes to the loading bay, not the fryer. */
export interface LastNight {
  afterOverride?:FateReceipt;
  sealed?:boolean;
  selected?:string[];
  held?:string[];
  offered?:boolean;
  known?:string[];
}
export interface FateReceipt {
  ending:'A'|'B'|'C'|'D';
  zone:'Z-02'|'Z-06'|'Z-07';
  allies:string[];
  wrongedId?:string;
  judasId?:string;
  topId:string;
  topPcs:number;
  emptySeat:boolean;
  seen:boolean;
  blindSlip?:boolean;
}
export type EveAction={type:'accuse'|'gift'|'ally';id:string}|{type:'sprout'|'trade'|'seal'};
const zone={A:'Z-06',B:'Z-02',C:'Z-07',D:'Z-07'} as const;
export const fateNames={A:'荣耀端盘',B:'第三代犹大',C:'泥坑里的小白花',D:'借厨杀鬼'} as const;
const food=(id:unknown):id is string=>typeof id==='string'&&!!traceFor(id);
const ids=(values:unknown)=>Array.isArray(values)?[...new Set(values.filter(food))]:[];
export function readFateReceipt(raw:unknown):FateReceipt|undefined {
  if(!raw||typeof raw!=='object')return;
  const v=raw as FateReceipt;
  const {ending,topId,topPcs}=v;
  if(!['A','B','C','D'].includes(ending)||!Number.isSafeInteger(topPcs)||topPcs<0||
      !(topId==='human'||food(topId))||v.zone!==zone[ending])return;
  const judasId=!v.emptySeat&&food(v.judasId)?v.judasId:undefined;
  if(ending==='D'&&(!judasId||judasId!==topId))return;
  const wrongedId=ending==='C'&&food(v.wrongedId)&&v.wrongedId===topId&&topId!==judasId?topId:undefined;
  return {ending,topId,topPcs,zone:zone[ending],judasId,wrongedId,emptySeat:!judasId,seen:v.seen===true,
    ...(ending==='A'&&v.blindSlip===true?{blindSlip:true}:{}),
    allies:ending==='C'||ending==='D'?ids(v.allies).filter(id=>id!==judasId&&id!==wrongedId).slice(0,2):[]};
}

const story=(s:SeasonState)=>!!s.coldroom&&!!s.mystery&&!!s.judas?.judasId&&s.config?.playMode!=='pure'&&!s.developerSkipMain&&!s.developerOverridePreview;
export function restoreFinale(s:SeasonState):SeasonState {
  if(!s.lastNight&&!s.fate)return s;
  const v=s.lastNight;
  const fate=story(s)&&s.phase==='SEASON_END'?readFateReceipt(s.fate):undefined;
  if(!v||!story(s))return {...s,lastNight:undefined,fate};
  const selected=ids(v.selected).filter(id=>s.players.some(p=>p.id===id&&!p.isHuman)).slice(0,2);
  return {...s,fate,lastNight:{
    afterOverride:s.phase==='OVERRIDE'?readFateReceipt(v.afterOverride):undefined,
    selected,sealed:v.sealed===true,offered:v.offered===true,
    held:ids(v.held).filter(id=>selected.includes(id)&&s.players.some(p=>p.id===id&&!p.isAlive)),
    known:['coarse','price','elder','swap'].filter(k=>Array.isArray(v.known)&&v.known.includes(k)),
  }};
}

export function eveWindow(s:SeasonState) {
  return story(s)&&s.phase==='NIGHT_SHIFT'&&s.finalStage!=='FINAL'&&
    s.day>=(s.config?.days===3?3:4)&&!s.beats?.pending&&!s.lastNight?.sealed&&!s.fate&&
    s.players.some(p=>p.isAlive&&p.isHuman);
}
/** Day five and the semifinal can undo an earlier gift. A sealed paper
 * cannot be rewritten when the two finalists weigh in a last time. */
export function finalGiftWindow(s:SeasonState) {
  return story(s)&&s.phase==='NIGHT_SHIFT'&&s.finalStage==='SEMIFINAL'&&s.lastNight?.sealed===true&&
    !s.beats?.pending&&!s.fate&&s.players.filter(p=>p.isAlive).length===2&&
    s.players.some(p=>p.isAlive&&p.isHuman)&&s.mystery!.keys.includes('KEY_PRICE');
}
export function eveOptions(s:SeasonState) {
  const m=s.mystery,flags=s.beats?.flags;
  const actors=s.players.filter(p=>!p.isHuman&&p.isAlive)
    .sort((a,b)=>b.pieces.length-a.pieces.length||a.codename.localeCompare(b.codename));
  const me=s.players.find(p=>p.isHuman)!;
  const deal=flags?.ultimatum==='deal'||!!s.lastNight?.offered;
  const sprouted=m?.sprout==='timely';
  const shared=new Set([m?.sharedWith,...m?.confidants??[],flags?.mudAlly]);
  // The signed promise on N4-A includes sharing the escape route in person.
  // Do not consult the culprit's identity when listing possible companions.
  const allies=actors.filter(p=>shared.has(p.id)&&
    (flags?.mudAlly===p.id||(s.relationships[p.id]?.[me.id]?.trust??0)>=60));
  const selected=(s.lastNight?.selected??[]).filter(id=>allies.some(p=>p.id===id));
  const fast=!!s.lastNight?.known?.includes('elder');
  const canSprout=!deal&&m?.sprout==='none'&&
    (fast||m.revisited.includes('egg_damp_soil')||m.keys.includes('KEY_SOL12'));
  const canTrade=!deal&&!sprouted&&!!m&&(flags?.ultimatum==='feign'||
    (m.seen.includes('egg_vent_draft')||fast)&&(m.evidence.length>0||m.collectedMenu===true||m.revisited.includes('egg_torn_menu')));
  const canGift=!deal&&!!m?.keys.includes('KEY_PRICE')&&me.pieces.length>0;
  return {actors,allies,canSprout,canTrade,canGift,deal,sprouted,accusedId:s.judas?.accusedId,selected,fast};
}

/** All choices commit to this particular night. No did-you-guess-right result
 * exists until settlement, including in the journal and in the archive. */
export function chooseEve(s:SeasonState,action:EveAction):SeasonState {
  if(!eveWindow(s)&&!(action.type==='gift'&&finalGiftWindow(s)))return s;
  const o=eveOptions(s),n=s.lastNight??{},me=s.players.find(p=>p.isHuman)!;
  const log=(line:string)=>[...s.log,'纸箱交接 · '+line];
  if(action.type==='seal'){
    const lastNight={...n,selected:o.sprouted?o.selected:[],sealed:true};
    return o.deal?{...s,lastNight,phase:'SEASON_END',mystery:{...s.mystery!,decision:'report'},
      log:log('风口画在纸背。新一卷条码送到九号箱。')}:{...s,lastNight,log:log('封好纸角，等收牌。')};
  }
  if(o.deal)return s;
  switch(action.type){
    case 'accuse':{
      const target=o.actors.find(p=>p.id===action.id);
      if(!target)return s;
      const written=accuseSuspect(s,target.id);
      return written===s?s:{...written,log:log('给风口的纸上只写了一个名字。'+target.name+'。')};
    }
    case 'ally':{
      if(!o.sprouted||!o.allies.some(p=>p.id===action.id))return s;
      const selected=o.selected.includes(action.id)?o.selected.filter(id=>id!==action.id):[...o.selected,action.id];
      if(selected.length>2)return s;
      return {...s,lastNight:{...n,selected}};
    }
    case 'gift':{
      const target=o.actors.find(p=>p.id===action.id);
      if(!o.canGift||!target)return s;
      const relationships=adjustRelationship(s.relationships,target.id,me.id,target.personality.logic>=.8?{trust:-3,grudge:8}:{trust:10,grudge:-3});
      const players=s.players.map(p=>p===me?{...p,pieces:p.pieces.slice(1)}:p===target?{...p,pieces:[...p.pieces,me.pieces[0]!]}:p);
      return {...s,players:syncPlayerMemories(players,relationships),relationships,
        mystery:{...s.mystery!,giftedTo:[...new Set([...s.mystery!.giftedTo,target.id])]},
        log:log('匀给'+target.name+'一枚。它的签上写着 '+(target.pieces.length+1)+' PCS。')};
    }
    case 'sprout':return o.canSprout?{...s,mystery:{...s.mystery!,sprout:'timely'},log:log('泥捂紧了，芽眼朝上。')}:s;
    case 'trade':return o.canTrade?{...s,lastNight:{...n,offered:true},log:log('收条按了手印，门那头接了过去。')}:s;
    default:return s;
  }
}

/** Price slips are printed AFTER actual table costs and refunds but BEFORE
 * compulsory transfer of the loser's wallet. Ties go to the table winner. */
export function settleFate(before:SeasonState,after:SeasonState,allowBlindSlip=true):SeasonState {
  if(before.sessionId!==after.sessionId||!story(after)||before.fate||after.fate||before.phase==='SEASON_END')return after;
  const n=after.lastNight??{},m=after.mystery!,file=after.judas!;
  const rejected=m.sprout==='timely';
  const seated=before.players.filter(p=>p.isAlive);
  const alive=(id:string)=>seated.some(p=>p.id===id);
  if(!seated.some(p=>p.isHuman))return after;
  const leader=file.judasId&&!file.judasEliminatedEarly&&alive(file.judasId)?file.judasId:undefined;
  const held=new Set(n.held??[]);
  if(rejected&&n.sealed&&before.phase==='DEATH_MATCH'&&after.phase==='NIGHT_SHIFT'){
    for(const p of after.players)if(!p.isAlive&&alive(p.id)&&n.selected?.includes(p.id)&&p.id!==leader){
      held.add(p.id);
      return {...after,lastNight:{...n,held:[...held]},log:[...after.log,p.name+'的筐沾了泥，退出牌桌，送去东门等九号。']};
    }
  }
  if(after.phase!=='SEASON_END')return after;
  const deal=m.decision==='report'||after.beats?.flags.ultimatum==='deal'||n.offered;
  const final=before.phase==='DEATH_MATCH'&&before.finalStage==='FINAL';
  if(!deal&&!final)return after;
  const human=seated.find(p=>p.isHuman)!;
  if(!deal&&!rejected&&after.championId!==human.id)return after;
  const old=new Set(before.players.flatMap(a=>a.pieces.map(piece=>piece.id)));
  const scored=seated.map(p=>{
    // Only new chips awarded independently of confiscation are priceable.
    const bonus=after.players.find(a=>a.id===p.id)?.pieces.filter(piece=>!old.has(piece.id)).length??0;
    return {id:p.id,pcs:p.pieces.length+bonus};
  }).sort((a,b)=>b.pcs-a.pcs||Number(b.id===after.championId)-Number(a.id===after.championId)||
    Number(b.id===human.id)-Number(a.id===human.id)||a.id.localeCompare(b.id));
  const {id:topId,pcs:topPcs}=scored[0]!;
  const named=file.accusedId;
  const ending=deal?'B':!rejected?'A':leader&&named===leader&&topId===leader?'D':'C';
  const wrongedId=ending==='C'&&named===topId&&named!==leader&&named!==human.id?named:undefined;
  const allies=rejected&&!deal?ids(n.selected).filter(id=>id!==wrongedId&&id!==leader&&(alive(id)||held.has(id))).slice(0,2):[];
  const fate:FateReceipt={ending,zone:zone[ending],allies,wrongedId,judasId:leader,topId,topPcs,
    emptySeat:!leader,seen:!!after.config?.skipStory};
  // Freeze the first-run clue on the receipt so later discoveries don't alter a replay.
  if(ending==='A'&&allowBlindSlip&&!n.known?.length&&!provenBreaches(after).length)fate.blindSlip=true;
  return {...after,fate,log:[...after.log,deal?'九号留在贴签台。':
    '封秤 · '+seated.find(p=>p.id===topId)!.name+' '+topPcs+' PCS。'+(rejected?'九号装进退筐。':'') ]};
}

// A qualified mirror battle keeps its normal places, moves and rewards.
// Its purchases cannot change the bill the kitchen has already printed.
export function carryFate(s:SeasonState):SeasonState {
  if(s.phase==='OVERRIDE'&&s.fate)
    return {...s,lastNight:{...s.lastNight,afterOverride:s.fate},fate:undefined};
  if(s.phase==='SEASON_END'&&s.lastNight?.afterOverride)
    return {...s,fate:s.lastNight.afterOverride,lastNight:{...s.lastNight,afterOverride:undefined}};
  return s;
}
