import type { ComponentType } from 'react';
import type { MainGameId, MainMatchPluginProps } from '../types/mainMatch';
import BlindAuctionView from './blindAuction/View';
import MinorityGameView from './minorityGame/View';
import { getMainGameId, getMainGameTitle } from './schedule';

export interface MainMatchDefinition {
  id: MainGameId;
  title: string;
  kind: 'MAIN_MATCH';
  View: ComponentType<MainMatchPluginProps>;
}

export const mainMatchRegistry: Record<MainGameId, MainMatchDefinition> = {
  blindAuction: { id: 'blindAuction', title: '盲注竞拍', kind: 'MAIN_MATCH', View: BlindAuctionView },
  minorityGame: { id: 'minorityGame', title: '少数决', kind: 'MAIN_MATCH', View: MinorityGameView },
};

export function getScheduledMainMatch(day: number): MainMatchDefinition {
  return mainMatchRegistry[getMainGameId(day)];
}

export { getMainGameId, getMainGameTitle };
