import type {SeasonState} from '../types/season';
import {readCampaignPresentation} from '../v3/presentation/campaign';
import {mergeComicStory,type ComicStoryState} from '../v3/presentation/comicState';

export function checkpointCampaignComic(season:SeasonState,incoming:ComicStoryState):SeasonState {
  const presentation=readCampaignPresentation(season.presentation),comic=mergeComicStory(presentation.comic,incoming);
  if(JSON.stringify(presentation.comic)===JSON.stringify(comic))return season;
  return {...season,presentation:{...presentation,comic}};
}
