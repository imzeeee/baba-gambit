import {getFoodPreset} from '../../story/foodRoster';
import {createSeededRng} from '../../utils/rng';
import type {SeasonState} from '../../types/season';
import {readCinematicEvent,readPresentationProgress,markPresentationSeen,type CinematicEvent} from './visualState';
import {readComicStory,type ComicStoryState} from './comicState';

export interface CampaignPresentation {version:1;seenIds:string[];queue:CinematicEvent[];comic?:ComicStoryState}
export function readCampaignPresentation(value:unknown):CampaignPresentation {
  const progress=readPresentationProgress(value),raw=value&&typeof value==='object'?value as {queue?:unknown}:{};
  const queue:CinematicEvent[]=[];
  for(const item of Array.isArray(raw.queue)?raw.queue:[]){const event=readCinematicEvent(item);if(event&&!progress.seenIds.includes(event.id)&&!queue.some(e=>e.id===event.id))queue.push(event);}
  return {...progress,queue:queue.slice(0,32),...('comic' in raw?{comic:readComicStory((raw as {comic?:unknown}).comic)}:{})};
}
const skips=(season:SeasonState)=>Boolean(season.config?.skipStory||season.config?.playMode==='pure');
function enqueue(season:SeasonState,events:CinematicEvent[]):SeasonState {
  let progress=readCampaignPresentation(season.presentation);
  const fresh=events.filter(e=>!progress.seenIds.includes(e.id)&&!progress.queue.some(q=>q.id===e.id));
  if(skips(season)){for(const event of [...progress.queue,...fresh])progress={...progress,...markPresentationSeen(progress,event.id),queue:[]};}
  else progress={...progress,queue:[...progress.queue,...fresh].slice(-32)};
  return {...season,presentation:progress};
}
/** Only a new season opts into the comic. Loading a v2/M1–M3 save never fabricates an opening. */
export function startCampaignPresentation(season:SeasonState):SeasonState {
  if(!season.config)return season;
  return enqueue(season,[{id:`${season.sessionId}:opening-comic`,kind:'INTRO',title:'黑箱豁免协议',codename:season.players.find(p=>p.isHuman)?.codename}]);
}
export function syncCampaignPresentation(previous:SeasonState,next:SeasonState):SeasonState {
  if(!next.config||next===previous)return next;
  const events:CinematicEvent[]=[];
  for(const player of next.players.filter(p=>!p.isAlive&&!next.fate&&!next.lastNight?.afterOverride&&!next.lastNight?.held?.includes(p.id)&&previous.players.some(old=>old.id===p.id&&old.isAlive))){events.push({id:`${next.sessionId}:stamp:${next.duelId}:${player.id}`,kind:'ELIMINATION',codename:player.codename,name:player.isHuman?'黄皮土豆':player.name,title:next.coldroom?'执行风味处理':'债务清算注销',detail:next.coldroom?`正在送往风味处理。${player.isHuman?'筛选不合格。':getFoodPreset(player.id)?.lastWords[Math.floor(createSeededRng(`${next.rngSeed}:${next.duelId}:${player.id}:lastword`)()*2)]??'编号已注销。'}`:'参赛编号已冻结。未偿债务记录转入终止档案。'});}
  const transitioned=next.phase!==previous.phase||next.phase==='DEATH_MATCH'&&next.duelId!==previous.duelId;
  if(transitioned&&['MAIN_MATCH','DEATH_MATCH','NIGHT_SHIFT','OVERRIDE'].includes(next.phase))events.push({id:`${next.sessionId}:broadcast:${next.phase}:${next.day}:${next.duelId}`,kind:'BROADCAST',title:next.phase==='MAIN_MATCH'?'主赛协议载入':next.phase==='DEATH_MATCH'?'淘汰协议载入':next.phase==='NIGHT_SHIFT'?'夜间监控接管':'系统覆写 / OVERRIDE',detail:`DAY ${String(next.day).padStart(2,'0')} · 局次 ${next.duelId} · ${next.phase}`});
  return enqueue({...next,presentation:readCampaignPresentation(next.presentation??previous.presentation)},events);
}
export function finishCampaignPresentation(season:SeasonState,id:string):SeasonState {
  const progress=readCampaignPresentation(season.presentation),event=progress.queue.find(e=>e.id===id);
  if(!event)return season;
  const seen=markPresentationSeen(progress,id);
  let next:SeasonState={...season,presentation:{...progress,...seen,queue:progress.queue.filter(e=>e.id!==id)}};
  if(event.kind==='INTRO'&&next.m2){const stories=next.m2.storyQueue??[],openings=stories.filter(story=>story.kind==='opening');next={...next,m2:{...next.m2,storyQueue:stories.filter(story=>story.kind!=='opening'),seenStoryIds:[...new Set([...(next.m2.seenStoryIds??[]),...openings.map(story=>story.id)])]}};}
  return next;
}
