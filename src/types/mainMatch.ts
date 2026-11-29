import type { MinigamePluginProps, MinigameResult } from './minigame';
import type { RelationshipMatrix, SecretContract, MainSocialSignal } from './social';
import type { TableSignalFeedback } from '../m2/types';

/** Built-in spellings remain stable; future registered plugins may supply their own IDs. */
export type MainGameId = 'blindAuction' | 'minorityGame' | (string & {});
export type { MainSocialSignal } from './social';

export interface ContractBreach {
  severity?: 'severe';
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
  /** M2 fulfilled pair/round facts; host applies each unique fact once. */
  keptPacts?: {contractId: string; round: number}[];
}

export interface MainMatchPluginProps extends Omit<MinigamePluginProps, 'onComplete'> {
  matchId: string;
  relationships: RelationshipMatrix;
  /** Private rule input. Never render hidden betrayal plans or other parties' secrets. */
  secretContracts: SecretContract[];
  socialSignals: MainSocialSignal[];
  /** Explicitly opt in; legacy and independent practice keep their original rules. */
  m2Enabled?: boolean;
  onTableSignal?: (feedback: TableSignalFeedback) => void;
  onComplete: (result: MainMatchResult) => void;
}
