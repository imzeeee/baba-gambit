import {createContext} from 'react';
import type {SeasonState} from '../types/season';

export const SkipStoryContext=createContext(false);

/** Skip presentation while retaining the event ledger and every gameplay consequence. */
export function skipCampaignStories(season:SeasonState):SeasonState {
  if(!season.config?.skipStory||!season.m2?.storyQueue?.length)return season;
  return {...season,m2:{...season.m2,seenStoryIds:[...new Set([...(season.m2.seenStoryIds??[]),...season.m2.storyQueue.map(e=>e.id)])],storyQueue:[]}};
}
