import type { MinigamePluginProps, MinigameResult } from './minigame';
import type { RelationshipMatrix, SecretContract, MainSocialSignal } from './social';

export type MainGameId = 'blindAuction' | 'minorityGame';
export type { MainSocialSignal } from './social';

export interface ContractBreach {
  contractId: string;
  betrayerId: string;
  round: number;
}

/** The host owns currency and relationship settlement; plugins report facts, not replacement stores. */
export interface MainMatchResult extends MinigameResult {
  metaFacts?: { lowResourceComeback?: boolean };
  gameId: MainGameId;
  matchId: string;
  rankingIds: string[];
  breaches: ContractBreach[];
}

export interface MainMatchPluginProps extends Omit<MinigamePluginProps, 'onComplete'> {
  matchId: string;
  relationships: RelationshipMatrix;
  /** Private rule input. Never render hidden betrayal plans or other parties' secrets. */
  secretContracts: SecretContract[];
  socialSignals: MainSocialSignal[];
  onComplete: (result: MainMatchResult) => void;
}
