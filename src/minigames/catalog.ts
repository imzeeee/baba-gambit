import type { AllianceContract } from '../types/game';
import type { MainGameId } from '../types/mainMatch';
import type { ProposalTemplate } from '../m2/types';
import type {QuickLookCard} from '../v31/quicklookData';

export interface MainGameMetadata {
  quickLook?:QuickLookCard; rules?:readonly string[];
  id: MainGameId; name: string; title: string; kind: 'MAIN_MATCH';
  minPlayers: number; maxPlayers: number; initialTempChips: number; maxWinners: number;
  reward: 'PODIUM' | 'WINNERS'; breachScope: AllianceContract['scope']; maxRounds: number;
  privileges: Record<string, {limit: number; description: string; perRound?: boolean}>;
  ruleSummary?: string;
  severeBreach?: boolean;
  proposalTemplates?: readonly ProposalTemplate[];
}
export interface DeathGameMetadata { quickLook?:QuickLookCard;rules?:readonly string[];id: string; name: string; title: string; kind: 'DEATH_MATCH'; minPlayers: 2; maxPlayers: 2; maxRounds?:number; privileges?:Record<string,{limit:number;description:string}> }

export const MAIN_GAME_METADATA: readonly MainGameMetadata[] = [
  {id: 'blindAuction', name: '盲注竞拍', title: '盲注竞拍', kind: 'MAIN_MATCH', minPlayers: 3, maxPlayers: 8,
    initialTempChips: 30, maxWinners: 1, reward: 'PODIUM', breachScope: 'NO_ATTACK', maxRounds: 5,
    ruleSummary: '五轮盲盒暗标，真值10–50，各持私密线索；唯一高价获积分，撞价抵消。联手抬价以目标的公开争夺意图为触发条件。',
    proposalTemplates: [
      {id: 'auction_yield', type: 'auction_yield', label: '约定轮次避让', description: '约定轮次内，盟友公开争夺时自己报 0；抬价抢夺构成违约。', scope: 'NO_ATTACK', defaultRounds: 3},
      {id: 'auction_pressure', type: 'auction_pressure', label: '联手抬价针对目标', description: '目标公开争夺且仍有筹码时，两人都参与抬价；临阵报 0 构成违约。', scope: 'NO_ATTACK', requiresTarget: true, defaultRounds: 2},
    ],
    privileges: {AUCTION_CHIPS: {limit: 2, description: '兑换 10 枚本场临时筹码'}, AUCTION_PEEK: {limit: 1, description: '建立本轮出价区间透视'}}},
  {id: 'minorityGame', name: '少数决', title: '少数决', kind: 'MAIN_MATCH', minPlayers: 3, maxPlayers: 8,
    initialTempChips: 0, maxWinners: 2, reward: 'WINNERS', breachScope: 'COOP_VOTE', maxRounds: 5,
    ruleSummary: '五轮积分：A/B赔率不同，可选1x/2x。少数加分，多数或平票扣分，中途无人出局。契约可约定同投、分流或针对公开目标误导。',
    proposalTemplates: [
      {id: 'vote_sync', type: 'vote_sync', label: '同投 A / B', description: '约定轮次同投指定阵营，任何一方擅自换边均构成违约。', scope: 'COOP_VOTE', defaultRounds: 2},
      {id: 'vote_split', type: 'vote_split', label: '分流保底', description: '提案人投所选基准阵营，盟友投另一侧，争取至少一人得分。', scope: 'COOP_VOTE', defaultRounds: 2},
      {id: 'target_focus', type: 'target_focus', label: '集火误导 / 假情报', description: '向目标释放同侧表态，盟友按约定侧投票；公开情报改变目标的推断，不读取任何暗票。', scope: 'COOP_VOTE', requiresTarget: true, defaultRounds: 2},
    ],
    privileges: {MINORITY_GHOST: {limit: 1, description: '投放一张匿名幽灵票'}}},
];
export const DEATH_GAME_METADATA: readonly DeathGameMetadata[] = [
  {id: 'blackAndWhite', name: '黑与白', title: '黑与白', kind: 'DEATH_MATCH', minPlayers: 2, maxPlayers: 2},
];
/** Only the global registry publishes new scheduling metadata; isolated registries stay isolated. */
export function registerMainMetadata(metadata: MainGameMetadata): void {
  const entries = MAIN_GAME_METADATA as MainGameMetadata[];
  const index = entries.findIndex((entry) => entry.id === metadata.id);
  if (index < 0) entries.push(metadata); else entries[index] = metadata;
}
export function registerDeathMetadata(metadata: DeathGameMetadata): void {
  const entries = DEATH_GAME_METADATA as DeathGameMetadata[];
  const index = entries.findIndex((entry) => entry.id === metadata.id);
  if (index < 0) entries.push(metadata); else entries[index] = metadata;
}
export const listMainMetadata = () => [...MAIN_GAME_METADATA];
export const listDeathMetadata = () => [...DEATH_GAME_METADATA];
// Old public archives remain readable even before the corresponding legacy plugin is requested.
// New games join through lightweight metadata; no runtime or private state is needed here.
const historicalTelemetryGames = new Set(['blindAuction','minorityGame','commonsRaid','commonsPlunder','goldenMean','darkHorseRace','silentContact','formulaRush','blackAndWhite','indianPoker','dualCipher','limitedRps','liarsDice','twelveShogi','nineGridFlip','sniperPoker','siegeBlockade','unknownLaw','uniqueMinimum','lifetimeAuction','auditLedger','smuggling']);
export function isKnownTelemetryGame(id:string):boolean {
  return historicalTelemetryGames.has(id) || MAIN_GAME_METADATA.some(game=>game.id===id) || DEATH_GAME_METADATA.some(game=>game.id===id);
}
export function getMainMetadata(id: string): MainGameMetadata {
  const game = MAIN_GAME_METADATA.find((entry) => entry.id === id);
  if (!game) throw new Error('未注册的主赛插件。');
  return game;
}
export function getDeathMetadata(id: string): DeathGameMetadata {
  const game = DEATH_GAME_METADATA.find((entry) => entry.id === id);
  if (!game) throw new Error('未注册的淘汰赛插件。');
  return game;
}
