import type {Player, PieceItem} from '../types/game';
import type {SeasonState} from '../types/season';
import {createSeededRng,shuffle} from '../utils/rng';
import {adjustRelationship,syncPlayerMemories} from '../ai/relationships';
import {observedEvidence} from './judasCase';
import {eventCard} from './coldroomEvents';
import {nightKnock} from './nightKnocks';

export interface BeatContext {
  s:SeasonState; me:Player; npcs:Player[]; innocents:Player[]; judas?:Player;
  top:Player; returning:boolean; alibis?:string[];
}
export interface BeatEffect {
  pcs?:{from?:string;to?:string;amount:number}[];
  relations?:{id:string;target?:string;trust?:number;grudge?:number;panic?:number;aggression?:number}[];
  alibis?:string[];
  flags?:Record<string,string|boolean>;
  hint?:string;
}
export interface BeatCard {
  id:string;title:string;body:string;note?:string;actors:string[];
  choices:{label:string;reply:string;effect?:BeatEffect;disabled?:string}[];
}
export interface BeatReceipt {
  id:string;day:number;title:string;body:string;note?:string;
  choice:number;label:string;reply:string;hint?:string;alibis:string[];changes:string[];
}
export interface BeatBook {
  returning:boolean;
  pending?:string;
  history:BeatReceipt[];
  flags:Record<string,string|boolean>;
}

const isEvent=(id:string)=>/^E(0[1-9]|1\d|20)$/.test(id);
const isKnock=(id:string)=>/^N([1-4]-[AB]|4-C)$/.test(id);
const events=Array.from({length:20},(_,i)=>'E'+String(i+1).padStart(2,'0'));
const storms=events.slice(5,10);
const witnesses=['E01','E11','E12','E15'];
const random=(s:SeasonState,salt:string)=>createSeededRng([s.rngSeed??s.config?.rngSeed??1,'coldroom',s.config?.days,s.day,salt].join(':'));

export function knockNumber(days:number,day:number){
  return (days===3?[1,3,4]:[1,2,3,4])[day-1];
}

export function beatContext(s:SeasonState):BeatContext {
  const alive=s.players.filter(p=>p.isAlive);
  const top=[...alive].sort((a,b)=>b.pieces.length-a.pieces.length||a.codename.localeCompare(b.codename))[0]!;
  const me=alive.find(p=>p.isHuman)!;
  const npcs=shuffle(alive.filter(p=>!p.isHuman),random(s,'seats'));
  const judas=npcs.find(p=>p.id===s.judas?.judasId&&!s.judas?.judasEliminatedEarly);
  const innocents=npcs.filter(p=>p.id!==s.judas?.judasId);
  return {s,me,npcs,top,judas,innocents,returning:s.beats?.returning===true,alibis:observedEvidence(s).alibis};
}

function eligible(s:SeasonState){
  return !!s.coldroom&&!!s.judas?.judasId&&s.config?.playMode!=='pure'&&!s.developerSkipMain&&
    !s.developerOverridePreview&&s.finalStage==='NONE'&&s.players.some(p=>p.isHuman&&p.isAlive);
}

// Reserve the last slots for missing guarantees. Randomness never touches the
// campaign stream. A failed cast only moves down this day's shuffled list.
export function drawBeat(s:SeasonState):BeatCard|undefined {
  if(!eligible(s))return;
  const days=s.config?.days??5;
  const morning=s.phase==='PRE_MATCH_SOCIAL';
  if(!morning&&s.phase!=='NIGHT_SHIFT')return;
  const history=s.beats?.history??[];
  if(history.some(h=>h.day===s.day&&isEvent(h.id)===morning))return;
  const c=beatContext(s);
  if(!c.npcs.length)return;
  if(!morning){
    const n=knockNumber(days,s.day);
    if(!n)return;
    for(const suffix of [...shuffle(['A','B'],random(s,'night')),'C']){
      const card=nightKnock('N'+n+'-'+suffix,c);
      if(card)return card;
    }
    return;
  }
  if(s.day<=1||s.day>days)return;
  const required=[storms,witnesses].filter(pool=>!history.some(r=>pool.includes(r.id)));
  const shuffled=shuffle(events,random(s,'morning')).filter(id=>!history.some(r=>r.id===id));
  const needed=days-s.day+1<=required.length;
  // The two short-season slots must cover both guarantees. Put the money
  // storm first, leaving the last morning for its alibi and cross-check.
  const priority=(id:string)=>{
    if(needed&&!required.some(pool=>pool.includes(id)))return 2;
    return days===3&&!storms.includes(id)&&id<'E16'?1:0;
  };
  for(const id of shuffled.sort((a,b)=>priority(a)-priority(b))){
    const card=eventCard(id,c);
    if(card)return card;
  }
}

/** A receipt is the only thing retained after play. Never execute actions
 * from an imported save or apply cash effects merely by loading a slot. */
export function currentBeat(s:SeasonState){
  const id=s.beats?.pending;
  if(!id||!eligible(s)||s.phase!==(isEvent(id)?'PRE_MATCH_SOCIAL':'NIGHT_SHIFT'))return;
  const receipt=s.beats!.history.find(h=>h.id===id&&h.day===s.day);
  if(receipt){
    const {title,body,note,label,reply}=receipt;
    const card:BeatCard={id,title,body,note,actors:[],choices:[{label,reply}]};
    return {card,resolved:0};
  }
  const card=drawBeat(s);
  return card&&card.id===id?{card,resolved:undefined}:undefined;
}

export function restoreBeats(s:SeasonState):BeatBook {
  const raw=s.beats;
  const history:BeatReceipt[]=[];
  if(Array.isArray(raw?.history))for(const row of raw.history){
    if(!row||typeof row.id!=='string'||!(isEvent(row.id)||isKnock(row.id))
      ||!Number.isInteger(row.day)||row.day<1||row.day>s.day
      ||history.some(h=>h.id===row.id||h.day===row.day&&isEvent(h.id)===isEvent(row.id))
      ||![row.title,row.body,row.label,row.reply,row.note??'',row.hint??''].every(v=>typeof v==='string')
      ||!Array.isArray(row.changes)||!row.changes.every(v=>typeof v==='string')||!Array.isArray(row.alibis))continue;
    history.push({...row,alibis:row.alibis.filter(id=>id!==s.judas?.judasId&&s.players.some(p=>!p.isHuman&&p.id===id))});
  }
  const book:BeatBook={history,returning:raw?.returning===true,
    flags:Object.fromEntries(Object.entries(raw?.flags??{}).filter(([,v])=>typeof v==='boolean'||typeof v==='string'))};
  const id=raw?.pending;
  if(typeof id==='string'&&s.finalStage==='NONE'&&s.judas?.judasId&&
    (s.phase==='PRE_MATCH_SOCIAL'&&isEvent(id)||s.phase==='NIGHT_SHIFT'&&isKnock(id))){
    book.pending=id;
    if(!currentBeat({...s,beats:book}))book.pending=drawBeat({...s,beats:book})?.id;
  }
  return book;
}

/** Schedule only on actual boundaries, not on a render, read, replay or reload. */
export function openBeat(previous:SeasonState,s:SeasonState):SeasonState {
  if(previous.sessionId!==s.sessionId||!eligible(s))return s;
  const dawn=previous.phase==='NIGHT_SHIFT'&&s.phase==='PRE_MATCH_SOCIAL'&&previous.day+1===s.day;
  const night=previous.phase==='DEATH_MATCH'&&s.phase==='NIGHT_SHIFT'&&previous.day===s.day;
  if(!dawn&&!night)return s;
  let beats=s.beats??restoreBeats(s);
  // E07 settles at lights-out, before visitors are cast. No posthumous gift,
  // no recipient chosen from a stale roster, no second transfer on reload.
  const circled=beats.history.find(h=>h.id==='E07'&&h.day===s.day);
  if(night&&circled&&beats.flags.redCircle){
    const {judas,innocents}=beatContext(s);
    const other=innocents.sort((a,b)=>a.pieces.length-b.pieces.length)[0];
    if(other&&judas?.pieces.length&&judas.id===beats.flags.redCircle){
      const result=applyEffect(s,'E07',{pcs:[{from:judas.id,to:other.id,amount:1}]});
      if(result){
        const changes=[...circled.changes,'熄灯后，'+result.changes.join('，')];
        beats={...beats,history:beats.history.map(r=>r===circled?{...r,changes}:r)};
        s={...s,players:result.players,log:[...s.log,changes.at(-1)!]};
      }
    }
    beats={...beats,flags:{...beats.flags,redCircle:false}};
    s={...s,beats};
  }
  const card=drawBeat(s);
  return {...s,beats:{...beats,pending:card?.id}};
}

function applyEffect(s:SeasonState,id:string,fx:BeatEffect){
  let players=s.players,relationships=s.relationships;
  const me=players.find(p=>p.isHuman)!;
  const changes:string[]=[];
  const live=(who?:string)=>players.find(p=>p.id===who&&p.isAlive);
  const signed=(v:number)=>v>0?'+'+v:String(v);
  for(const [i,{from,to,amount}] of (fx.pcs??[]).entries()){
    const a=live(from),b=live(to);
    if(from===to||from&&!a||to&&!b||!Number.isSafeInteger(amount)||amount<=0||a&&a.pieces.length<amount)return;
    const pieces=a?a.pieces.slice(-amount):Array.from({length:amount},(_,k):PieceItem=>({
      id:[s.sessionId,'paper',s.day,id,i,k].join('-'),source:'TRADE',glyphId:'NONE',rotation:0,isFlipped:false,
    }));
    players=players.map(p=>p===a?{...p,pieces:p.pieces.slice(0,-amount)}
      :p===b?{...p,pieces:[...p.pieces,...pieces]}:p);
  }
  for(const p of players){
    const diff=p.pieces.length-s.players.find(o=>o.id===p.id)!.pieces.length;
    if(diff)changes.push(p.name+' '+signed(diff)+' PCS');
  }
  for(const r of fx.relations??[]){
    const actor=live(r.id),other=live(r.target??me.id);
    if(!actor||!other||actor===other)return;
    const before=relationships[actor.id]?.[other.id];
    if(!before)return;
    relationships=adjustRelationship(relationships,actor.id,other.id,r);
    const edge=relationships[actor.id]![other.id]!;
    const deltas=[edge.trust!==before.trust?'信任'+signed(edge.trust-before.trust):'',
      edge.grudge!==before.grudge?'记仇'+signed(edge.grudge-before.grudge):''].filter(Boolean);
    if(deltas.length)changes.push(actor.name+'对'+(other.isHuman?'你':other.name)+' '+deltas.join(' '));
    if(r.panic||r.aggression)players=players.map(p=>p!==actor?p:{...p,
      psyche:p.psyche&&{...p.psyche,panic:Math.max(0,Math.min(100,p.psyche.panic+(r.panic??0)))},
      personality:{...p.personality,risk:Math.min(1,p.personality.risk+(r.aggression??0))},
      foodPersona:p.foodPersona&&{...p.foodPersona,offense:p.foodPersona.offense+(r.aggression??0)},
    });
  }
  const alibis=[...new Set(fx.alibis??[])];
  if(alibis.some(a=>!live(a)||a===me.id||a===s.judas?.judasId))return;
  return {players:syncPlayerMemories(players,relationships),relationships,changes,alibis};
}

export function answerBeat(s:SeasonState,id:string,index:number):SeasonState {
  const current=currentBeat(s),book=s.beats;
  if(!book||!current||current.card.id!==id||current.resolved!==undefined||!Number.isInteger(index))return s;
  const {card}=current,choice=card.choices[index];
  if(!choice||choice.disabled)return s;
  const fx=choice.effect??{},result=applyEffect(s,id,fx);
  if(!result)return s;
  const {players,relationships,changes,alibis}=result;
  const receipt:BeatReceipt={id,day:s.day,title:card.title,body:card.body,note:card.note,choice:index,
    label:choice.label,reply:choice.reply,hint:fx.hint,changes,alibis};
  const flags={...book.flags,...fx.flags};
  const beats={...book,history:[...book.history,receipt],flags};
  return {...s,beats,players,relationships,log:[...s.log,[card.title,choice.label,choice.reply,...changes].join(' · ')]};
}

export function closeBeat(s:SeasonState,id:string):SeasonState {
  const book=s.beats;
  if(book?.pending!==id||!book.history.some(r=>r.id===id&&r.day===s.day))return s;
  return {...s,beats:{...book,pending:undefined}};
}

