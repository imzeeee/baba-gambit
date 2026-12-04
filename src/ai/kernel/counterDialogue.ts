import type {RoundRecap} from '../../v341/recapTypes';
import type {Player} from '../../types/game';
import type {TableUtterance} from '../../v3/psychology/tableDialogue';
import type {AiDecisionTrace,ProfilerState} from './types';
import {profileMetrics} from './profiler';
const lines={caught:['这几次虚报都核过了。这次我查到底。','你加码的那套，公开回执已经对上了。','查验单在这。别再把空话当底账。'],guard:['你上次改口的回执还在。我先留一笔。','合作条件不再空签。这次先核对。','违约记录没有注销，这轮我留了退路。'],pressure:['你连续收手，我就按这个口径加码。','前几笔你都撤了，这一池我来收。','你一直压着不动，我先把位置占了。']} as const;
/** A completed public result is mandatory: a secret planned bluff cannot speak early. */
export function counterUtterance(players:readonly Player[],recap:RoundRecap|null,profile:ProfilerState,traces:readonly AiDecisionTrace[],existing:readonly TableUtterance[]):TableUtterance|null{
 if(!recap||existing.filter(l=>l.round===recap.round).length>=2)return null;const metrics=profileMetrics(profile);if(metrics.sampleCount<3)return null;
 for(const trace of [...traces].reverse()){
  const actor=players.find(p=>p.id===trace.actorId&&!p.isHuman),win=recap.highlights.some(h=>h.actorId===trace.actorId&&h.winner);
  if(!actor||!win||trace.gameId!==recap.gameId||trace.round!==recap.round||trace.difficulty==='rookie'||existing.some(l=>l.round===recap.round&&l.actorId===actor.id))continue;
  const kind=metrics.bluffRate>.6&&trace.selectedTags.includes('callBluff')&&/质疑成功|抓|查验成功/.test(recap.reasonSummary)?'caught':metrics.betrayalRate>.55&&trace.selectedTags.some(t=>['defense','retaliate'].includes(t))?'guard':metrics.conservatismRate>.65&&trace.selectedTags.some(t=>['offense','bluff'].includes(t))?'pressure':null;
  if(!kind)continue;const spoken=new Set([...existing.map(l=>l.line),...players.flatMap(p=>p.psyche?.dialogue.spoken??[])]),line=lines[kind].find(l=>!spoken.has(l));if(line)return {id:`${recap.id}:profile:${actor.id}`,actorId:actor.id,round:recap.round,line,emotion:'CALM',event:'RISING'};
 }return null;
}
