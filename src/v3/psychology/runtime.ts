import {getGameExtension} from '../../v40/extensions';
import {listDeathMetadata} from '../../minigames/catalog';
import {backgroundId} from '../../v32/backgrounds';
import {evolveBackgroundPsyche} from '../../v32/psychePerks';
import type {Player} from '../../types/game';
import type {RelationshipMatrix} from '../../types/social';
import type {PluginRuntimeSnapshot} from '../../v2/pluginTypes';
import {readPsyche,getBehaviorPolicy,recordTellObservation,psycheRelationship,GAME_NAMES} from './engine';
import {readTableLog,selectTableDialogue,type TableEvent} from './tableDialogue';
import type {NpcPsyche,PsycheEvent} from './types';
import type {MindActor} from './mindReading';

const object=(v:unknown):Record<string,unknown>=>v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:{};
const rows=(v:unknown):Record<string,unknown>[]=>Array.isArray(v)?v.map(object):[];
const num=(v:unknown,fallback=0)=>typeof v==='number'&&Number.isFinite(v)?v:fallback;
// Some public wallets preserve exact fractional payouts as JSON-safe n/d.
// Coerce only for psychological thresholds; the game retains its exact ledger.
const resourceNumber=(v:unknown,fallback:number)=>{
  if(typeof v==='string'&&/^-?\d+\/[1-9]\d*$/.test(v)){
    const [n,d]=v.split('/').map(Number),value=n!/d!;
    if(Number.isFinite(value))return value;
  }
  return num(v,fallback);
};
const ids=(v:unknown):string[]=>Array.isArray(v)?v.filter((x):x is string=>typeof x==='string'):[];
export interface PsychMatchContext {players:readonly Player[];matchId:string;gameId:string;day:number;seed:number;relationships?:RelationshipMatrix;chefModifiers?:import('../../season/chefModifiers').ChefModifierId[]}
export interface PublicPsychFact {round:number;wins:string[];losses:string[];profit:Record<string,number>;heavy:string[];cooperative:string[];scoringHidden?:boolean}
export interface PsychLog {id:string;actorId:string;round:number;line:string;emotion:string}

export function preparePsychPlayers(players:readonly Player[],relationships?:RelationshipMatrix):Player[]{
  const human=players.find(p=>p.isHuman)?.id??'human';
  return players.map(p=>({...p,psyche:readPsyche(p.psyche,p,p.isHuman||p.psyche?undefined:relationships?.[p.id]?.[human])}));
}
/** Public, settled history only. In particular this never reads cards, hands, dice, votes or infection maps. */
export function publicPsychFacts(runtime:PluginRuntimeSnapshot,players:readonly Player[]):PublicPsychFact[]{
  const custom=getGameExtension(runtime.pluginId)?.publicPsychFacts;if(custom)return custom(runtime,players);
  const s=object(runtime.state),all=players.map(p=>p.id),human=players.find(p=>p.isHuman)?.id??'human',opponent=players.find(p=>!p.isHuman)?.id??'';
  if(runtime.pluginId==='darkHorseRace'){
    const holdings=Object.fromEntries(all.map(id=>[id,[0,0,0,0]]));let lastPrices=[5,5,5,5];
    return rows(s.history).map(h=>{const prices=Array.isArray(h.prices)?h.prices.map(v=>num(v)):lastPrices,orders=object(h.orders),heavy:string[]=[];
      const profit=Object.fromEntries(all.map(id=>{const o=object(orders[id]),before=[...holdings[id]!],track=num(o.trackIndex),quantity=num(o.quantity),push=num(o.push),direction=o.trade==='BUY'?1:o.trade==='SELL'?-1:0;
        holdings[id]![track]!+=direction*quantity;const cashDelta=-direction*quantity*num(prices[track])-(direction?1:0)-push;
        const delta=cashDelta+holdings[id]!.reduce((sum,q,t)=>sum+q*num(prices[t])-before[t]!*num(lastPrices[t]),0);
        if(push>=2||quantity>=2)heavy.push(id);return [id,delta];}));lastPrices=prices;
      return {round:num(h.round,1),wins:all.filter(id=>profit[id]!>0),losses:all.filter(id=>profit[id]!<0),profit,heavy,cooperative:[]};});
  }
  if(runtime.pluginId==='dualCipher'){
    const map=new Map<number,PublicPsychFact>();
    for(const p of players)for(const h of rows(object(s.attempts)[p.id])){if(s.status==='PLAYING'&&typeof h.obscuredUntilRound==='number'&&num(s.round)<=h.obscuredUntilRound&&!rows(object(s.attempts)[p.id]).some(a=>num(a.round)>num(h.round)))continue;const round=num(h.round,1),fact=map.get(round)??{round,wins:[],losses:[],profit:{},heavy:[],cooperative:[]};if(num(h.bulls)===4)fact.wins.push(p.id);else if(num(h.bulls)+num(h.cows)===0)fact.losses.push(p.id);map.set(round,fact);}return [...map.values()].sort((a,b)=>a.round-b.round);
  }
  return rows(s.history).map(h=>{
    const fact:PublicPsychFact={round:num(h.round,1),wins:[],losses:[],profit:{},heavy:[],cooperative:[]};
    if(['commonsPlunder','goldenMean'].includes(runtime.pluginId)&&object(s.modifier).hideMidStats&&s.status!=='FINISHED'){
      fact.scoringHidden=true;if(runtime.pluginId==='commonsPlunder'){fact.heavy=all.filter(id=>object(h.choices)[id]==='RAID');fact.cooperative=all.filter(id=>object(h.choices)[id]==='BUILD');}return fact;
    }
    if(runtime.pluginId==='blackAndWhite'){
      if(h.winner==='human'||h.winner==='ai'){const win=h.winner==='human'?human:opponent;fact.wins=[win];fact.losses=all.filter(id=>id!==win);}return fact;
    }
    if(runtime.pluginId==='uniqueMinimum'){const gains=object(h.gains);fact.profit=Object.fromEntries(all.map(id=>[id,num(gains[id])]));fact.wins=all.filter(id=>num(gains[id])>0);fact.losses=all.filter(id=>!fact.wins.includes(id));fact.heavy=all.filter(id=>num(object(h.choices)[id])===1&&Array.isArray(h.collided)&&h.collided.includes(1));return fact;}
    if(runtime.pluginId==='lifetimeAuction'){/* Public winners only: no private bids, participation, balances or pact receipts. */if(typeof h.winnerId==='string'){fact.wins=[h.winnerId];fact.profit={[h.winnerId]:num(h.points)};}return fact;}
    if(runtime.pluginId==='auditLedger'){const gains=object(h.gains);fact.profit=Object.fromEntries(all.map(id=>[id,num(gains[id])]));fact.wins=ids(h.winnerIds);fact.losses=all.filter(id=>num(gains[id])<0);return fact;}
    if(runtime.pluginId==='smuggling'){const smug=String(h.smugglerId),guard=String(h.inspectorId),amount=num(h.amount),comp=num(h.compensation);if(h.outcome==='SEIZED'){fact.wins=[guard];fact.losses=[smug];fact.profit={[guard]:amount,[smug]:-amount};}else{fact.wins=[smug];fact.losses=comp>0?[guard]:[];fact.profit={[smug]:amount+comp,...(comp>0?{[guard]:-comp}:{})};}return fact;}
    if(runtime.pluginId==='minorityGame'){if(s.rulesVersion===2){/* Score deltas are public; anonymous ballots and confidence remain sealed. */const changes=object(h.scoreChanges);fact.profit=Object.fromEntries(all.filter(id=>typeof changes[id]==='number'&&Number.isFinite(changes[id])).map(id=>[id,num(changes[id])]));fact.wins=all.filter(id=>num(changes[id])>0);fact.losses=all.filter(id=>num(changes[id])<0);if(!Object.keys(changes).length&&h.outcome==='TIE')fact.losses=[...all];}else{fact.wins=h.outcome==='MINORITY'?ids(h.survivorIds):[];fact.losses=ids(h.eliminatedIds);}return fact;}
    if(runtime.pluginId==='liarsDice'){const loser=String(h.loserId);fact.losses=all.filter(id=>id===loser);fact.wins=all.filter(id=>id!==loser);fact.heavy=rows(h.calls).filter(c=>num(c.quantity)>=3).map(c=>String(c.actorId));return fact;}
    if(runtime.pluginId==='siegeBlockade'){const before=Array.isArray(h.territoryBefore)?h.territoryBefore:[],after=Array.isArray(h.territoryAfter)?h.territoryAfter:[];fact.profit=Object.fromEntries(all.map((id,i)=>[id,num(after[i])-num(before[i])]));fact.wins=all.filter(id=>fact.profit[id]!>0);fact.losses=all.filter(id=>fact.profit[id]!<0);return fact;}
    if(runtime.pluginId==='unknownLaw'){fact.losses=ids(h.exiledIds);fact.wins=typeof h.winnerId==='string'?[h.winnerId]:[];return fact;}
    if(runtime.pluginId==='twelveShogi'){if(h.captured){fact.wins=[String(h.actorId)];fact.losses=all.filter(id=>id!==h.actorId);}return fact;}
    if(runtime.pluginId==='nineGridFlip'){if(Array.isArray(h.flippedCells)&&h.flippedCells.length){fact.wins=[String(h.actorId)];fact.losses=all.filter(id=>id!==h.actorId);}return fact;}
    if(typeof h.winnerId==='string'){fact.wins=[h.winnerId];fact.losses=all.filter(id=>id!==h.winnerId);}
    if(runtime.pluginId==='blindAuction'){fact.heavy=all.filter(id=>num(object(h.bids)[id])>=8);return fact;}
    if(runtime.pluginId==='indianPoker'||runtime.pluginId==='limitedRps'){fact.heavy=rows(h.actions).filter(a=>a.kind==='RAISE'&&num(a.amount)>=2).map(a=>String(a.actorId));return fact;}
    const gains=runtime.pluginId==='formulaRush'?Object.fromEntries(all.map(id=>[id,num(object(object(h.expressions)[id]).gain)])):object(h.gains);
    if(Object.keys(gains).length){const max=Math.max(0,...all.map(id=>num(gains[id])));fact.wins=all.filter(id=>max>0&&num(gains[id])===max);fact.losses=all.filter(id=>num(gains[id])<=0&&!ids(h.byes).includes(id));fact.profit=Object.fromEntries(all.map(id=>[id,num(gains[id])]));}
    if(runtime.pluginId==='commonsPlunder'){fact.heavy=all.filter(id=>object(h.choices)[id]==='RAID');fact.cooperative=all.filter(id=>object(h.choices)[id]==='BUILD');}
    if(runtime.pluginId==='silentContact')fact.cooperative=Array.isArray(h.pairs)?h.pairs.flatMap(ids):[];
    if(runtime.pluginId==='formulaRush')fact.heavy=all.filter(id=>num(object(object(h.bids)[id]).amount)>=7);
    return fact;
  });
}

export function matchPlayers(runtime:PluginRuntimeSnapshot|undefined,context:PsychMatchContext):Player[]{
  return preparePsychPlayers(runtimePsychPlayers(runtime,context),context.relationships);
}
function visibleLog(runtime:PluginRuntimeSnapshot):PsychLog[]{return readTableLog(runtime.ui?.psycheLog);}
/** The opaque game snapshot is retained privately; only the allowlisted psyche and dialogue are changed. */
export function evolveMatchRuntime(raw:PluginRuntimeSnapshot,context:PsychMatchContext,previous?:PluginRuntimeSnapshot):PluginRuntimeSnapshot{
  const s=object(raw.state),oldPlayers=runtimePsychPlayers(previous,context),source=Array.isArray(s.players)?s.players as Player[]:[...context.players],round=num(s.round,1);
  // M3 actions commit their own bounded psychology (question pressure / private
  // transactions). Keep that change rather than replacing it with the host's last
  // UI copy. Store the normalized input receipt so a repeated checkpoint or reload
  // cannot erase already-applied public events and apply those events twice.
  const enginePsyche=['auditLedger','smuggling','farmBattle','ambidex','eden','fruitStand'].includes(context.gameId);
  const previousSource=Array.isArray(object(previous?.state).players)?object(previous?.state).players as Player[]:[];
  const receipts:Record<string,string>={};
  if(enginePsyche)for(const [id,key]of Object.entries(object(previous?.ui?.m3PsycheInputs??raw.ui?.m3PsycheInputs)))if(source.some(p=>p.id===id)&&typeof key==='string'&&key.length<=200000)receipts[id]=key;
  const inputs=source.map(p=>({player:p,psyche:readPsyche(p.psyche,p),key:enginePsyche&&p.psyche?JSON.stringify(readPsyche(p.psyche,p)):''}));
  const committedIds=new Set(enginePsyche&&previous?inputs.filter(({player:p,key})=>p.psyche&&key!==JSON.stringify(readPsyche(previousSource.find(a=>a.id===p.id)?.psyche,p))&&receipts[p.id]!==key).map(({player:p})=>p.id):[]);
  const oldState=object(previous?.state);
  const newInput=enginePsyche&&(!previous||committedIds.size>0||raw.rngStep!==previous.rngStep||s.round!==oldState.round||s.status!==oldState.status||rows(s.history).length!==rows(oldState.history).length);
  let players:Player[]=inputs.map(({player:p,psyche:incoming,key})=>{
    const old=oldPlayers.find(a=>a.id===p.id);
    if(newInput&&key)receipts[p.id]=key;
    return {...p,psyche:committedIds.has(p.id)?incoming:readPsyche(previous?old?.psyche??p.psyche:p.psyche??old?.psyche,p)};
  });
  const log=previous?visibleLog(previous):visibleLog(raw),events:TableEvent[]=[],facts=publicPsychFacts(raw,players),gameName=GAME_NAMES[context.gameId]??context.gameId;
  const emit=(id:string,event:PsycheEvent)=>{
    players=players.map(p=>{if(p.id!==id||p.isHuman)return p;const before=p.psyche!;if(before.eventIds.includes(event.id))return p;
      let psyche=evolveBackgroundPsyche(before,p,event,context.players);
      if(before.panic<=80&&psyche.panic>80)events.push({id:`${event.id}:collapse`,actorId:id,round:event.round??round,kind:'COLLAPSE',priority:100});
      if(event.kind==='WIN'&&psyche.winStreak===2)events.push({id:`${event.id}:rising`,actorId:id,round:event.round??round,kind:'RISING',priority:50});
      return {...p,psyche};});
  };
  // New public-table games speak only for directly observed winners/losses.
  // Hidden-support scores and sealed fruit revenue never enter these facts.
  if(['predictionRace','horrorRace','fruitStand','auctionBingo','runningMate','secretNumber','zombieHunt','rpsChess','airPoker','handkerchief','dotty','blackWhite2'].includes(context.gameId))for(const fact of facts){
    const winner=fact.wins.find(id=>players.some(p=>p.id===id&&!p.isHuman)),loser=fact.losses.find(id=>players.some(p=>p.id===id&&!p.isHuman));
    if(winner)events.push({id:`${raw.matchId}:${fact.round}:public-rise:${winner}`,actorId:winner,round:fact.round,kind:'RISING',priority:55});
    if(loser)events.push({id:`${raw.matchId}:${fact.round}:public-setback:${loser}`,actorId:loser,round:fact.round,kind:'PRESSURED',priority:60});
  }
  for(const fact of facts)for(const actor of players.filter(p=>!p.isHuman)){
    const observedId=`${raw.matchId}:${fact.round}:observed:${actor.id}:${fact.scoringHidden?'opaque':'public'}`;
    if(actor.psyche!.eventIds.includes(observedId))continue;
    const policy=getBehaviorPolicy(actor,{round:fact.round,gameId:context.gameId,leading:fact.wins.includes(actor.id)});
    const base={day:context.day,round:fact.round,gameId:context.gameId,gameName};
    if(getGameExtension(context.gameId)?.publicPsychFacts&&(fact.profit[actor.id]??0)<=-2)events.push({id:`${raw.matchId}:${fact.round}:resource-shock:${actor.id}`,actorId:actor.id,round:fact.round,kind:'PRESSURED',priority:75});
    if(fact.losses.includes(actor.id))emit(actor.id,{...base,id:`${raw.matchId}:${fact.round}:loss:${actor.id}`,kind:'LOSS'});
    else if(fact.wins.includes(actor.id))emit(actor.id,{...base,id:`${raw.matchId}:${fact.round}:win:${actor.id}`,kind:'WIN'});
    if((fact.profit[actor.id]??0)>=4)emit(actor.id,{...base,id:`${raw.matchId}:${fact.round}:profit:${actor.id}`,kind:'PROFIT',amount:fact.profit[actor.id]});
    const pressers=[...new Set(fact.heavy.filter(id=>id!==actor.id))];
    if(actor.id==='gu-an'&&pressers.length>=2){emit(actor.id,{...base,id:`${raw.matchId}:${fact.round}:public-pressure:${actor.id}`,kind:'PRESSURE',pressureActorIds:pressers,severity:55});players=players.map(p=>p.id===actor.id?{...p,psyche:recordTellObservation(p.psyche!,p,{id:'gu-pressure',day:context.day,gameId:context.gameId,eventId:`${raw.matchId}:${fact.round}:public-pressure`})}:p);}
    if((['blackAndWhite','indianPoker','limitedRps','liarsDice','dualCipher','twelveShogi','nineGridFlip'].includes(context.gameId)||listDeathMetadata().some(game=>game.id===context.gameId))&&fact.losses.includes(actor.id)&&actor.psyche!.lossStreak>=1)emit(actor.id,{...base,id:`${raw.matchId}:dm-pressure:${actor.id}`,kind:'DM_PRESSURE',targetId:players.find(p=>p.isHuman)?.id??'human',severity:55});
    const noteIds=policy.signatureIds.filter(id=>fact.heavy.includes(actor.id)&&['k-loss-bluff','lin-double','zhou-provoked','lu-honest'].includes(id)||id==='lin-control'&&fact.wins.includes(actor.id)&&!fact.heavy.includes(actor.id)||['gu-level','k-logic-leak'].includes(id)&&['goldenMean','formulaRush','dualCipher'].includes(context.gameId));
    players=players.map(p=>{if(p.id!==actor.id)return p;const psyche=noteIds.reduce((value,id)=>recordTellObservation(value,p,{id,day:context.day,gameId:context.gameId,eventId:`${raw.matchId}:${fact.round}:${id}`}),p.psyche!);return {...p,psyche:{...psyche,eventIds:[...psyche.eventIds,observedId].slice(-1024)}};});
  }
  const human=players.find(p=>p.isHuman)?.id??'human';
  for(const breach of rows(s.breaches)){
    const contract=rows(s.contracts).find(c=>c.id===breach.contractId),members=ids(contract?.members),betrayer=String(breach.betrayerId),victim=members.find(id=>id!==betrayer);
    if(!victim)continue;const base={day:context.day,round:num(breach.round,round),gameId:context.gameId,gameName,targetId:betrayer,severity:breach.severity==='severe'?90:65};
    emit(victim,{...base,id:`${raw.matchId}:betrayed:${String(breach.contractId)}:${base.round}:${victim}`,kind:betrayer===human?'BETRAYED':'BROKEN_ALLIANCE'});
    if(context.gameId!=='lifetimeAuction'&&(!previous||!rows(object(previous.state).breaches).some(b=>b.contractId===breach.contractId&&b.round===breach.round&&b.betrayerId===breach.betrayerId)))events.push({id:`${raw.matchId}:betrayal-line:${String(breach.contractId)}:${base.round}`,actorId:players.find(p=>p.id===victim&&!p.isHuman)?.id??betrayer,round:base.round,kind:players.find(p=>p.id===victim)?.isHuman?'BETRAYER':'BETRAYED',priority:95,day:context.day});
    if(betrayer==='human')emit(victim,{...base,id:`${raw.matchId}:broken:${String(breach.contractId)}:${base.round}:${victim}`,kind:'BROKEN_ALLIANCE',severity:50});
  }
  for(const p of players.filter(p=>!p.isHuman)){
    const chips=resourceNumber(object(s.chips)[p.id],num(object(s.cash)[p.id],p.tempChips)),hasChips=Object.keys(object(s.chips)).includes(p.id)||Object.keys(object(s.cash)).includes(p.id)||context.gameId==='blindAuction';
    if(p.pieces.length<=1)emit(p.id,{id:`${raw.matchId}:${round}:resource:${p.id}`,kind:'LOW_RESOURCE',day:context.day,round,gameId:context.gameId,gameName,severity:30});
    if(hasChips&&chips<=4)emit(p.id,{id:`${raw.matchId}:${round}:chip-critical:${p.id}`,kind:'LOW_RESOURCE',day:context.day,round,gameId:context.gameId,gameName,severity:70});
  }
  // A close bid is a public completed result, never a preview of an unopened quote.
  if(context.gameId==='minorityGame'){
    const control=object(s.control),past=rows(object(object(previous?.state).control).events);
    for(const e of rows(control.events)){
      if(past.some(old=>old.id===e.id)||typeof e.id!=='string')continue;
      if(e.declinedByPlayer===true&&typeof e.targetId==='string'&&backgroundId(context.players)==='insolvency_risk'){
        const receipt=`${e.id}:declined`;players=players.map(p=>p.id===e.targetId&&!p.psyche!.eventIds.includes(receipt)?{...p,psyche:{...p.psyche!,grudge:Math.min(100,p.psyche!.grudge+10),eventIds:[...p.psyche!.eventIds,receipt]}}:p);
      }
      if(typeof e.targetId==='string'&&e.kind==='BROKEN'&&e.betrayerId===human)emit(e.targetId,{id:`${e.id}:player-betrayal`,kind:'BETRAYED',targetId:human,day:context.day,round:num(e.round,round),gameId:context.gameId,gameName,severity:65});
      if(typeof e.targetId==='string'&&e.kind==='KEPT')emit(e.targetId,{id:`${e.id}:kept`,kind:'SAVED',targetId:human,day:context.day,round:num(e.round,round),gameId:context.gameId,gameName,severity:20});
      const actorId=e.kind==='BLUFF'?players.find(p=>!p.isHuman&&object(control.indications)[p.id]==='SWAYING')?.id:typeof e.targetId==='string'?e.targetId:undefined;
      if(!actorId||!['BRIBE','BLUFF','BROKEN'].includes(String(e.kind)))continue;
      events.push({id:`${e.id}:response`,actorId,round:num(e.round,round),kind:e.kind==='BROKEN'?(e.betrayerId===human?'BETRAYED':'BETRAYER'):'PRESSURED',priority:e.kind==='BROKEN'?95:80,day:context.day});
    }
  }
  if(context.gameId==='blindAuction')for(const h of rows(s.history)){
    const r=num(h.round,1),winner=typeof h.winnerId==='string'?h.winnerId:'',bids=object(h.bids),price=num(bids[winner],-1);
    if(!winner||rows(object(previous?.state).history).some(old=>old.round===h.round))continue;
    const close=players.find(p=>!p.isHuman&&p.id!==winner&&num(bids[p.id],-3)===price-1);
    if(close)events.push({id:`${raw.matchId}:${r}:outbid:${close.id}`,actorId:close.id,round:r,kind:'OUTBID',priority:75});
  }
  if(context.gameId==='uniqueMinimum')for(const h of rows(s.history)){
    const r=num(h.round,1);if(rows(object(previous?.state).history).some(old=>old.round===h.round))continue;
    const choices=object(h.choices),collided=Array.isArray(h.collided)?h.collided:[];
    if(collided.includes(1))for(const p of players.filter(p=>!p.isHuman&&choices[p.id]===1).slice(0,2))events.push({id:`${raw.matchId}:${r}:collision:${p.id}`,actorId:p.id,round:r,kind:'COLLISION',priority:78});
    if(typeof h.winnerId==='string'&&num(choices[h.winnerId])>=4){const actor=players.find(p=>!p.isHuman&&p.id===h.winnerId)??players.find(p=>!p.isHuman&&collided.includes(choices[p.id]));if(actor)events.push({id:`${raw.matchId}:${r}:upset:${actor.id}`,actorId:actor.id,round:r,kind:'UPSET',priority:82});}
  }
  if(context.gameId==='lifetimeAuction')for(const h of rows(s.history)){
    const actor=players.find(p=>!p.isHuman&&p.id===h.winnerId),r=num(h.round,1);if(actor&&!rows(object(previous?.state).history).some(old=>old.round===h.round))events.push({id:`${raw.matchId}:${r}:winner:${actor.id}`,actorId:actor.id,round:r,kind:'TIME_WIN',priority:62});
  }
  if(context.gameId==='auditLedger')for(const h of rows(s.history)){
    const r=num(h.round,1),old=rows(object(previous?.state).history).some(v=>v.round===h.round);
    for(const actorId of ids(h.forgedActorIds)){
      emit(actorId,{id:`${raw.matchId}:${r}:false-testimony:${actorId}`,kind:'FALSE_TESTIMONY',day:context.day,round:r,gameId:context.gameId,gameName,targetId:human,severity:65});
      if(!old)events.push({id:`${raw.matchId}:${r}:audit-caught:${actorId}`,actorId,round:r,kind:'AUDIT_CAUGHT',priority:91});
    }
    if(!old&&num(h.checkerWrong)>num(h.checkerCount)/2){const actor=players.find(p=>!p.isHuman&&!ids(h.exposedFakerIds).includes(p.id));if(actor)events.push({id:`${raw.matchId}:${r}:audit-deceived`,actorId:actor.id,round:r,kind:'AUDIT_DECEIVED',priority:72});}
  }
  if(context.gameId==='smuggling')for(const h of rows(s.history)){
    const r=num(h.round,1);if(rows(object(previous?.state).history).some(v=>v.round===h.round))continue;
    const smug=players.find(p=>p.id===h.smugglerId),guard=players.find(p=>p.id===h.inspectorId);
    if(num(h.amount)===0&&num(h.compensation)>0&&guard&&!guard.isHuman)events.push({id:`${raw.matchId}:${r}:empty-trap`,actorId:guard.id,round:r,kind:'EMPTY_TRAP',priority:83});
    if(h.outcome==='SEIZED'&&smug&&!smug.isHuman)events.push({id:`${raw.matchId}:${r}:smuggle-caught`,actorId:smug.id,round:r,kind:'SMUGGLE_CAUGHT',priority:78});
    const exposed=object(h.tipExposed),victim=players.find(p=>p.id===exposed.smugglerId&&!p.isHuman);if(victim)events.push({id:`${raw.matchId}:${r}:tip-exposed`,actorId:victim.id,round:r,kind:'TIP_EXPOSED',priority:94});
  }
  if(['sniperPoker','siegeBlockade','unknownLaw'].includes(context.gameId))for(const h of rows(s.history)){
    if(rows(object(previous?.state).history).some(old=>old.round===h.round))continue;
    const r=num(h.round,1),npc=players.find(p=>!p.isHuman);if(!npc)continue;
    if(context.gameId==='sniperPoker'&&ids(h.hitIds).includes(npc.id))events.push({id:`${raw.matchId}:${r}:sniper-hit`,actorId:npc.id,round:r,kind:'SNIPE_HIT',priority:88});
    if(context.gameId==='siegeBlockade'&&Array.isArray(h.territoryAfter)&&h.territoryAfter.some((v,i)=>num(v)>num(Array.isArray(h.territoryBefore)?h.territoryBefore[i]:0)))events.push({id:`${raw.matchId}:${r}:sealed`,actorId:npc.id,round:r,kind:'TERRITORY_SEALED',priority:71});
    if(context.gameId==='unknownLaw'&&ids(h.exiledIds).includes(npc.id))events.push({id:`${raw.matchId}:${r}:exile`,actorId:npc.id,round:r,kind:'LAW_EXILE',priority:86});
  }
  const spoken=selectTableDialogue(players,events,log,context.seed);players=spoken.players;
  let relationships=s.relationships as RelationshipMatrix|undefined??context.relationships;
  if(relationships){relationships={...relationships};for(const p of players.filter(p=>!p.isHuman))if(relationships[p.id]?.[human])relationships[p.id]={...relationships[p.id],[human]:{...relationships[p.id]![human]!,...psycheRelationship(p.psyche!)}};}
  const state=Array.isArray(s.players)?{...s,players,...(s.relationships&&relationships?{relationships}:{})}:raw.state;
  return {...raw,state,ui:{...previous?.ui,...raw.ui,...(enginePsyche?{m3PsycheInputs:receipts}:{}),psychologyVersion:1,psycheActors:players.map(p=>({id:p.id,psyche:p.psyche})),psycheLog:spoken.logs}};
}
export function runtimePsychPlayers(runtime:PluginRuntimeSnapshot|undefined,context:PsychMatchContext):Player[]{
  const saved=rows(runtime?.ui?.psycheActors);
  const source=Array.isArray(object(runtime?.state).players)?object(runtime?.state).players as Player[]:context.players;
  return source.map(p=>({...p,...(runtime&&getGameExtension(runtime.pluginId)?.publicSeatResources?{pieces:context.players.find(a=>a.id===p.id)?.pieces??p.pieces}:{}),psyche:readPsyche(saved.find(a=>a.id===p.id)?.psyche??p.psyche,p)}));
}
export function mindActors(runtime:PluginRuntimeSnapshot|undefined,context:PsychMatchContext):MindActor[]{
  const s=object(runtime?.state),round=num(s.round,1);
  return runtimePsychPlayers(runtime,context).filter(p=>!p.isHuman).map(p=>{
    const policy=getBehaviorPolicy(p,{round,gameId:context.gameId});
    const concealing=rows(s.contracts).some(c=>ids(c.members).includes(p.id)&&ids(c.plannedBetrayerIds).includes(p.id)&&c.isBroken!==true&&(c.dayCreated===undefined||c.dayCreated===context.day)&&(object(c.tactical).roundsCovered===undefined||num(object(c.tactical).roundsCovered)>=round));
    const {logic,risk,loyalty,vengeance}=p.personality;
    return {id:p.id,name:p.name,avatarSeed:p.avatarSeed,personality:{logic,risk,loyalty,vengeance},psyche:p.psyche,truth:{bluff:policy.bluffBias>=.5||policy.collapse==='ALL_IN',concealing:concealing||['auditLedger','smuggling'].includes(context.gameId)&&p.emotion==='sweat',...(context.gameId==='lifetimeAuction'&&typeof object(s.balances)[p.id]==='number'?{resourceBand:num(object(s.balances)[p.id])>300?'充裕' as const:num(object(s.balances)[p.id])>100?'过半' as const:'告急' as const}:{})}};
  });
}
export function betweenPsychRounds(runtime:PluginRuntimeSnapshot|undefined,gameId:string):boolean{
  if(!runtime)return true;const s=object(runtime.state),stage=String(s.status??s.phase);
  if(['predictionRace','horrorRace','fruitStand','auctionBingo'].includes(gameId))return s.turn==='human'&&['PREDICT','BIDDING','VOTING','LOADING','PREPARE','PRICING','MARK','MARKING','ROUND_RESULT'].includes(stage);
  if(gameId==='runningMate')return s.turn==='human'&&['SELECT','BID','GIVE','RETURN','NOMINATE','PLAY','ROUND_RESULT'].includes(stage);
  if(gameId==='secretNumber')return s.turn==='human'&&['PAIRING','ANSWER','ROUND_RESULT'].includes(stage);
  if(gameId==='zombieHunt')return s.turn==='human'&&['PREPARE','LOCK','ROUND_RESULT'].includes(stage);
  if(gameId==='airPoker')return s.turn==='human'&&['METAL','BETTING','ASSEMBLE','ROUND_RESULT'].includes(stage);
  if(gameId==='handkerchief')return s.turn==='human'&&stage==='PLANNING';
  if(gameId==='dotty')return s.turn==='human'&&['SETUP','PLAYING','ROUND_RESULT'].includes(stage);
  if(gameId==='blackWhite2')return (s.turn==='human'&&stage==='BIDDING')||stage==='REVEAL'||stage==='ROUND_RESULT';
  if(gameId==='rpsChess')return s.turn==='human'&&stage==='PLAYING';
  if(gameId==='cardChess')return stage==='ROUND_RESULT'||(s.players as Player[]|undefined)?.[Number(s.turn)]?.isHuman===true&&stage==='PLAYING';
  if(['grassLaying','threeStoryOmok','cardJanggi'].includes(gameId))return s.turn==='human'&&['PLAYING','SETUP','PLAN','ROCK','ROUND_RESULT'].includes(stage);
  if(['balanceMancala','pointOmok','monorail','wallGo2'].includes(gameId))return s.turn==='human'&&['PLAYING','SETUP','BIDDING'].includes(stage);
  if(gameId==='pointRoulette')return s.turn==='human'&&stage==='ACTING';
  if(gameId==='roulette24')return s.turn==='human'&&stage==='PLAYING';
  if(gameId==='hitStay')return s.turn==='human'&&['REVEAL','BETTING_1','DRAWING','BETTING_2'].includes(stage);
  if(gameId==='choicePoker')return s.turn==='human'&&['DRAW','PRE_BID','BIDDING','CHOICE'].includes(stage);
  if(gameId==='farmBattle')return stage==='PREPARE';
  if(gameId==='ambidex')return ['PLAYING','ROUND_RESULT'].includes(stage);
  if(gameId==='eden')return ['SPEECH','VOTING'].includes(stage);
  if(gameId==='gradation')return ['FILLING','SELECT'].includes(stage);
  if(gameId==='mysteryStock')return stage==='TRADING';
  if(gameId==='negativeAuction')return stage==='PLAYING'&&s.turn==='human';
  if(gameId==='zoo')return stage==='BIDDING'||stage==='PLACING'&&s.placerId==='human';
  if(gameId==='zeroNim')return s.turn==='human'&&['BETTING','PLAY'].includes(stage);
  if(gameId==='liarsDeck')return stage==='PLAYING'&&s.turn==='human';
  if(['doubleSidedPoker','onePoker','eCard'].includes(gameId))return s.turn==='human'&&['FACE','SELECT','STAKE','BETTING','REVEAL'].includes(stage);
  if(gameId==='heavyThirteen')return stage==='SUBMIT'||stage==='PLACING'&&Array.isArray(s.queue)&&s.queue[0]==='human';
  if(gameId==='buckshotRoulette')return stage==='PLAYING'&&s.turn==='human';
  if(gameId==='choiceHoldem')return ['BETTING','ARRANGE','CHOOSE'].includes(stage)&&s.turn==='human';
  if(gameId==='auditLedger'&&['QUESTION','BETTING'].includes(stage)||gameId==='smuggling'&&['LOAD','INSPECT'].includes(stage))return true;
  if(gameId==='uniqueMinimum'&&stage==='OFFER'||gameId==='lifetimeAuction'&&stage==='BIDDING'&&Object.keys(object(s.bids)).length===0)return true;
  if(['DECLARE','PREPARE','PREPARING','ROUND_RESULT','SELECT','SETUP'].includes(stage))return true;
  // Alternating duels have a safe player planning window before any current-round wager.
  if(['indianPoker','liarsDice','limitedRps'].includes(gameId))return rows(s.actions??s.calls).length===0&&String(s.turn)==='human'&&['PLAYING','BIDDING'].includes(stage);
  if(gameId==='blackAndWhite')return stage==='PLAYING'&&s.turn==='human'&&object(s.committed).human===null&&object(s.committed).ai===null;
  if(gameId==='twelveShogi')return stage==='PLAYING'&&(s.players as Player[]|undefined)?.[Number(s.turn)]?.isHuman===true;
  if(['sniperPoker','siegeBlockade','unknownLaw'].includes(gameId))return ['SETUP','PLAYING','BETTING','SNIPE'].includes(stage);
  if(['nineGridFlip','dualCipher'].includes(gameId))return stage==='PLAYING'&&s.turn==='human';
  return false;
}
export function patchRuntimePsyche(runtime:PluginRuntimeSnapshot,actorId:string,psyche:NpcPsyche,context:PsychMatchContext):PluginRuntimeSnapshot{
  const s=object(runtime.state),players=runtimePsychPlayers(runtime,context).map(p=>p.id===actorId?{...p,psyche}:p),human=players.find(p=>p.isHuman)?.id??'human';
  const relationships=s.relationships?{...object(s.relationships)} as RelationshipMatrix:undefined;
  if(relationships?.[actorId]?.[human])relationships[actorId]={...relationships[actorId],[human]:{...relationships[actorId]![human]!,...psycheRelationship(psyche)}};
  return {...runtime,state:Array.isArray(s.players)?{...s,players,...(relationships?{relationships}:{})}:runtime.state,ui:{...runtime.ui,psychologyVersion:1,psycheActors:players.map(p=>({id:p.id,psyche:p.psyche}))}};
}




