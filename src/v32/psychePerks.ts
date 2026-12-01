import type {Player} from '../types/game';
import type {NpcPsyche,PsycheEvent,PsycheActor} from '../v3/psychology/types';
import {readPsyche,evolvePsyche} from '../v3/psychology/engine';
import {backgroundId} from './backgrounds';

/** The original event receipt is also the receipt for the extra relationship cost. */
export function evolveBackgroundPsyche(previous:NpcPsyche|undefined,actor:PsycheActor,event:PsycheEvent,players:readonly Player[]):NpcPsyche {
  const before=readPsyche(previous,actor),next=evolvePsyche(before,actor,event),human=players.find(p=>p.isHuman);
  if(backgroundId(players)!=='insolvency_risk'||!human||actor.id===human.id||before.eventIds.includes(event.id)||event.kind!=='BETRAYED'||event.targetId!==human.id)return next;
  return {...next,grudge:Math.min(100,next.grudge+10)};
}
