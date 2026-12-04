/** Only observable facts enter this boundary. Never pass a Player or engine state. */
export type LedgerKind='bid'|'bet'|'raise'|'fold'|'alone'|'plunder'|'cooperate'|'vote'|'pact_kept'|'pact_broken'|'chips'|'pieces'|'play'|'contact'|'capture'|'guess';
export interface LedgerActor {id:string;name:string;codename?:string}
export interface LedgerEvent {id:string;actorId:string;round:number;kind:LedgerKind;value?:number;max?:number;label?:string;profileProof?:{bluff?:boolean;trap?:boolean}}
export interface LedgerFrame {gameId:string;matchId:string;round:number;actors:LedgerActor[];events:LedgerEvent[]}
export interface LedgerActorSummary {actor:LedgerActor;events:LedgerEvent[];counts:Partial<Record<LedgerKind,number>>;bids:number[];bets:number[];chips:number[];pieces:number[]}
const kinds:LedgerKind[]=['bid','bet','raise','fold','alone','plunder','cooperate','vote','pact_kept','pact_broken','chips','pieces','play','contact','capture','guess'];
export function aggregateLedger(frames:readonly LedgerFrame[]):LedgerActorSummary[]{
  const actors=new Map<string,LedgerActor>(),events=new Map<string,LedgerEvent>();
  for(const frame of frames){
    for(const a of frame.actors)actors.set(a.id,{id:a.id,name:a.name,...(a.codename!==undefined?{codename:a.codename}:{})});
    for(const e of frame.events){
      if(!frame.actors.some(a=>a.id===e.actorId)||!kinds.includes(e.kind)||!Number.isInteger(e.round)||e.round<0||e.round>frame.round||e.value!==undefined&&!Number.isFinite(e.value))continue;
      events.set(`${frame.matchId}:${e.id}`,{id:e.id,actorId:e.actorId,round:e.round,kind:e.kind,...(e.value!==undefined?{value:e.value}:{}),...(e.max!==undefined&&Number.isFinite(e.max)?{max:e.max}:{}),...(e.label!==undefined?{label:e.label}:{})});
    }
  }
  return [...actors.values()].map(actor=>{
    const history=[...events.values()].filter(e=>e.actorId===actor.id),counts:Partial<Record<LedgerKind,number>>={};
    history.forEach(e=>{counts[e.kind]=(counts[e.kind]??0)+1;});
    const values=(kind:LedgerKind)=>history.filter(e=>e.kind===kind&&e.value!==undefined).map(e=>e.value!);
    return {actor,events:history,counts,bids:values('bid'),bets:history.filter(e=>['bet','raise'].includes(e.kind)&&e.value!==undefined).map(e=>e.value!),chips:values('chips'),pieces:values('pieces')};
  });
}
