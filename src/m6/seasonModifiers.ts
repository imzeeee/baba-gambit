import type {SeasonState} from '../types/season';
import {drawModifier} from './modifiers';

/** Independent draw stream: visiting rooms or reloading never rerolls a match rule. */
export function mountCampaignModifier(state:SeasonState):SeasonState {
  const policy=state.config?.modifierMode;
  if(policy===undefined)return state;
  const main=state.phase==='PRE_MATCH_SOCIAL'||state.phase==='MAIN_MATCH';
  const death=state.phase==='DEATH_MATCH';
  if(!main&&!death)return state;
  const id=main?state.mainSchedule?.[state.day-1]:state.deathGameId;
  if(!id)return state;
  const modifier=drawModifier(id,main?'main':'death',state.config!.difficulty,state.rngSeed??1,main?`campaign-main-${state.day}`:`campaign-death-${state.duelId}`,policy==='random');
  if(state.activeModifier?.id===modifier?.id)return state;
  return {...state,activeModifier:modifier};
}
