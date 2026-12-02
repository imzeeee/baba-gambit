import type {BlackAndWhiteState} from '../minigames/blackAndWhite/engine';
import type {RecapBuilder} from './recapTypes';
import {deltaText,highlight,recapId} from './recapTypes';
/** Black/white history deliberately publishes colors and scores, not private card numbers. */
export const buildBlackWhiteRecap:RecapBuilder=(runtime,players,viewerId='human')=>{
 if(runtime.pluginId!=='blackAndWhite')return null;
 const raw=runtime.state as {match?:BlackAndWhiteState},s=(raw.match??raw) as BlackAndWhiteState;
 if(!Array.isArray(s.history)||!s.history.length)return null;
 const pairIds=Array.isArray(runtime.ui?.participantIds)?runtime.ui.participantIds:undefined;
 const pair=pairIds?pairIds.map(id=>players.find(p=>p.id===id)).filter((p):p is typeof players[number]=>!!p):players;
 const human=pair.find(p=>p.isHuman),npc=pair.find(p=>!p.isHuman);if(!human||!npc)return null;
 const last=s.history.at(-1)!,previous=s.history.at(-2),extra=s.tiebreakHistory?.at(-1),own=viewerId===npc.id?'ai':'human';
 const colors=extra?.colors??last.colors,winner=extra?extra.winner:last.winner;
 const row=(seat:'human'|'ai')=>{const p=seat==='human'?human:npc;const delta=extra?0:last.scores[seat]-(previous?.scores[seat]??0);return highlight(p.id,p.name,delta,last.scores[seat],'分',winner===seat);};
 const highlights=[row('human'),row('ai')],self=highlights.find(h=>h.actorId===(own==='human'?human.id:npc.id))!;
 const winnerName=winner==='human'?human.name:winner==='ai'?npc.name:null;
 return {id:recapId(runtime,last.round,extra?`tiebreak:${extra.attempt}`:''),gameId:runtime.pluginId,round:last.round,
 roundLabel:extra?`加赛第 ${extra.attempt} 次结算`:`第 ${last.round} 轮结算`,winnerTitle:winnerName?`${winnerName} 胜`:'本轮平局',
 reasonSummary:extra?`${winnerName?`${winnerName}以较大抽牌赢下加赛`:'双方抽牌相同，继续加赛'}；常规比分不变。`:winnerName?`${winnerName}的${colors[winner!]==='black'?'黑':'白'}牌按大数胜出，获得1分；对方为${colors[winner==='human'?'ai':'human']==='black'?'黑':'白'}牌。`:'两张牌数值相同，本轮双方均不加分。',
 playerDelta:deltaText(self.delta,self.total,'分'),highlights,mode:'popup',details:[`已公开比分：${human.name} ${last.scores.human} : ${last.scores.ai} ${npc.name}。`,'牌面数字继续遵守原黑白视野，仅报告已公开颜色与裁决。']};
};
