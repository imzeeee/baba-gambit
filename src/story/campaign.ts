import {getBackgroundPresentation} from '../v32/backgrounds';
import type {SeasonState} from '../types/season';
import {createSeededRng} from '../utils/rng';
import {createRelationshipMatrix} from '../ai/relationships';
import {createFoodSeasonPlayers,getFoodPreset,FOOD_PROTAGONIST} from './foodRoster';
import {createPotatoStory,readPotatoStory,syncPotatoStory,type PotatoStoryContext} from './potatoStory';
import {resolveSeasonEnding} from './seasonEndings';
import {generateJudasRoster,resolveMysteryEnding,syncMystery} from '../narrative/coldroomMystery';
import {mysteryNode} from './mysteryEndings';

export function potatoContext(s:SeasonState):PotatoStoryContext {
  const human=s.players.find(p=>p.isHuman),alive=s.players.filter(p=>p.isAlive).length;
  const mystery=resolveMysteryEnding(s);
  return {sessionId:s.sessionId,initialCount:s.players.length,aliveCount:alive,humanAlive:human?.isAlive??false,
    scope:s.config?.playMode==='pure'?'pure':'season',skipStory:Boolean(s.config?.skipStory),
    outcome:s.phase==='SEASON_END'?(human?.isAlive&&s.championId===human.id?'win':human?.isAlive?null:'loss'):null,
    endingId:mystery?mysteryNode(mystery,s.mystery?.sharedWith):resolveSeasonEnding(s)??undefined};
}
/** A presentation migration never replaces a saved identity, hand, wallet or personality. */
export function coldroomNames(s:SeasonState):SeasonState {
  if(!s.coldroom)return s;
  return {...s,players:s.players.map(p=>{const food=p.isHuman?FOOD_PROTAGONIST:getFoodPreset(p.id);return food?{...p,name:food.name,codename:p.foodNumber?food.number:p.codename,roleTitle:p.isHuman?(getBackgroundPresentation(p.background??s.background)?.title??food.archetype):food.archetype,...(p.isHuman?{debtLabel:`NO.09 · ${getBackgroundPresentation(p.background??s.background)?.title??'品相待核验'}`}:{})}:p;})};
}
export function syncColdroom(s:SeasonState):SeasonState {
  if(!s.coldroom)return s;
  const next=coldroomNames(s);
  if(next.fate&&next.phase==='SEASON_END'){
    // New receipts have their own replay path. In particular, an escape
    // without the culprit must never grant a legacy dock permit.
    const story=readPotatoStory(s.storyState);
    story.queue=[];
    story.seenEnding=true;
    if(next.fate.ending==='B'&&!story.unlockedStoryNodes.includes('mystery_inspector'))
      story.unlockedStoryNodes.push('mystery_inspector');
    return {...next,storyState:story};
  }
  return {...next,storyState:syncPotatoStory(next.storyState,potatoContext(next)),
    prologue:{version:1,stage:'complete',panel:7},
    presentation:next.presentation?{...next.presentation,queue:next.presentation.queue.filter(e=>e.kind!=='INTRO')}:undefined};
}
export function coldroomFarewells(previous:SeasonState,next:SeasonState):SeasonState {
  if(!next.coldroom||next.fate||next.lastNight?.afterOverride)return next;
  const lines=next.players.filter(p=>!p.isHuman&&!p.isAlive&&!next.lastNight?.held?.includes(p.id)&&previous.players.some(old=>old.id===p.id&&old.isAlive)).map(p=>{
    const food=getFoodPreset(p.id),rng=createSeededRng(`${next.rngSeed}:${next.duelId}:${p.id}:lastword`);
    return `NO.${food?.number??p.codename} ${food?.name??p.name} · 正在送往风味处理。${food?.lastWords[Math.floor(rng()*2)]??''}`;
  });
  return lines.length?{...next,log:[...next.log,...lines],lastDuelResult:next.lastDuelResult?{...next.lastDuelResult,summaryLog:[...next.lastDuelResult.summaryLog,...lines]}:null}:next;
}
export function startColdroom(s:SeasonState):SeasonState {
  const plan=s.config?.playMode==='pure'?undefined:generateJudasRoster(s.rngSeed??1,s.players.length===6?3:5);
  const players=createFoodSeasonPlayers(s.players.length,createSeededRng(`${s.rngSeed}:food-roster`),plan?.opponentIds);
  const judas=plan?{judasId:plan.judasId,ledger:[],statements:[]}:undefined;
  return syncMystery(undefined,syncColdroom({...s,coldroom:true,players,judas,relationships:createRelationshipMatrix(players),storyState:createPotatoStory(s.sessionId)}));
}
export function migrateColdroom(s:SeasonState):SeasonState {
  const themed={...s,coldroom:true as const};
  return syncColdroom({...themed,storyState:readPotatoStory(s.storyState,potatoContext(themed))});
}
