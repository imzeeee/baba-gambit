import {readChefModifiers,validChefModifiers} from '../season/chefModifiers';
export type DifficultyLevel = 'rookie' | 'pro' | 'god';
/** Campaign length is independent of the story/pure presentation and standalone modes. */
export type SeasonMode = 'grand_5d' | 'compact_3d';

export interface SeasonConfig {
  /** Optional in historical saves; all challenge effects are opt-in. */
  chefModifiers?: import('../season/chefModifiers').ChefModifierId[];
  seedCodeImported?: boolean;
  mode: SeasonMode;
  difficulty: DifficultyLevel;
  rngSeed: number;
  days: number;
  initialPlayerCount: number;
  ruleModifiers?:boolean;
  /** Missing on M1–M5 saves: keep the original rules, including optional M3 modifiers. */
  modifierMode?:'off'|'random';
  skipStory?:boolean;
  playMode?:'story'|'pure';
}

export interface SeededRngState { seed: number; step: number }

export interface MatchModifier {
  id: string;
  name: string;
  description: string;
  appliesTo: 'main' | 'death' | 'both';
  disablePieceBurn?: boolean;
  doubleFinalRound?: boolean;
  openFirstRound?: boolean;
  /** Explicit M6 allowlist; absent on legacy M3 rule descriptors. */
  compatibleGameIds?: readonly string[];
  resourceMultiplier?: number;
  roundLimit?: number;
  hideMidStats?: boolean;
  rewardMultiplier?: number;
  winnerBonus?: number;
}

export const SEASON_MODE_LABELS: Record<SeasonMode, string> = {
  grand_5d: '5日 8人大赛季', compact_3d: '3日 6人小赛季',
};
export const DIFFICULTY_LABELS: Record<DifficultyLevel, string> = {
  rookie: '菜鸟级', pro: '高手级', god: '赌神级',
};

export function createSeasonConfig(mode?: SeasonMode, difficulty?: DifficultyLevel, rngSeed?: number): SeasonConfig;
export function createSeasonConfig(input?: Partial<SeasonConfig>): SeasonConfig;
export function createSeasonConfig(inputOrMode: Partial<SeasonConfig> | SeasonMode = {}, selectedDifficulty: DifficultyLevel = 'pro', selectedSeed = 1): SeasonConfig {
  const input = typeof inputOrMode === 'string' ? {mode: inputOrMode, difficulty: selectedDifficulty, rngSeed: selectedSeed} : inputOrMode;
  const mode = input.mode ?? 'grand_5d';
  const difficulty = input.difficulty ?? 'pro';
  if (mode !== 'grand_5d' && mode !== 'compact_3d') throw new Error('请选择五日大赛季或三日经典赛季。');
  if (!['rookie', 'pro', 'god'].includes(difficulty)) throw new Error('难度配置无效。');
  const seed = input.rngSeed ?? 1;
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new Error('随机种子必须为 32 位无符号整数。');
  if(input.ruleModifiers!==undefined&&typeof input.ruleModifiers!=='boolean')throw new Error('词条配置无效。');
  if(input.modifierMode!==undefined&&!['off','random'].includes(input.modifierMode))throw new Error('规则词条模式无效。');
  if(input.skipStory!==undefined&&typeof input.skipStory!=='boolean')throw new Error('剧情开关无效。');
  if(input.playMode!==undefined&&!['story','pure'].includes(input.playMode))throw new Error('赛季玩法无效。');
  if(!validChefModifiers(input.chefModifiers))throw new Error('主厨特调词条配置无效。');
  if(input.seedCodeImported!==undefined&&typeof input.seedCodeImported!=='boolean')throw new Error('种子导入标记无效。');
  return { mode, difficulty, rngSeed: seed >>> 0, days: mode === 'grand_5d' ? 5 : 3, initialPlayerCount: mode === 'grand_5d' ? 8 : 6,...(input.ruleModifiers?{ruleModifiers:true}:{}),
    ...(input.modifierMode!==undefined?{modifierMode:input.modifierMode}:{}),...(input.skipStory!==undefined?{skipStory:input.skipStory}:{}),...(input.playMode!==undefined?{playMode:input.playMode}:{}),
    ...(input.chefModifiers!==undefined?{chefModifiers:readChefModifiers(input.chefModifiers)}:{}),...(input.seedCodeImported?{seedCodeImported:true}:{}),
    ...(input.playMode==='pure'?{skipStory:true}:{}) };
}
