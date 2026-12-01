import type { PersonalityVector, Player } from '../types/game';
import type { PlayerProfile } from '../types/meta';
import type { DifficultyLevel } from './types';
import {backgroundId} from '../v32/backgrounds';

export interface DifficultyConfig {
  level: DifficultyLevel;
  label: string;
  thinkingDepth: 1 | 2 | 3;
  initialChips: number;
  hints: boolean;
  reasoningDepth: 1 | 2 | 3;
  decisionNoise: number;
  leaderPressure: number;
  initialAuctionChips: number;
  ironman: boolean;
  showHints: boolean;
  useCareerProfile: boolean;
}

const CONFIG: Record<DifficultyLevel, Readonly<DifficultyConfig>> = {
  rookie: {level: 'rookie', label: '菜鸟级', thinkingDepth: 1, initialChips: 35, hints: true, reasoningDepth: 1, decisionNoise: 0.32, leaderPressure: 0, initialAuctionChips: 35, ironman: false, showHints: true, useCareerProfile: false},
  pro: {level: 'pro', label: '高手级', thinkingDepth: 2, initialChips: 30, hints: false, reasoningDepth: 2, decisionNoise: 0, leaderPressure: 0.08, initialAuctionChips: 30, ironman: false, showHints: false, useCareerProfile: false},
  god: {level: 'god', label: '赌神级', thinkingDepth: 3, initialChips: 27, hints: false, reasoningDepth: 3, decisionNoise: 0.025, leaderPressure: 0.65, initialAuctionChips: 27, ironman: true, showHints: false, useCareerProfile: true},
};

export function getDifficultyConfig(level: DifficultyLevel = 'pro'): Readonly<DifficultyConfig> {
  if (!Object.hasOwn(CONFIG, level)) throw new Error('难度配置无效。');
  return CONFIG[level];
}

/** Only public wealth and persisted aggregate tendencies enter this policy. */
export function difficultyPersonality(
  personality: PersonalityVector,
  level: DifficultyLevel = 'pro',
  profile: Partial<PlayerProfile> = {},
): PersonalityVector {
  getDifficultyConfig(level);
  if (level === 'pro') return {...personality};
  if (level === 'rookie') return {...personality, logic: Math.max(0.12, personality.logic * 0.48), risk: Math.min(0.75, personality.risk * 0.78)};
  const opportunities = profile.bluffOpportunities;
  const attempted = profile.bluffsAttempted;
  const bluffRate = typeof opportunities === 'number' && Number.isFinite(opportunities) && opportunities > 0
    && typeof attempted === 'number' && Number.isFinite(attempted)
    ? Math.max(0, Math.min(1, attempted / opportunities)) : 0.35;
  return {...personality, logic: Math.min(0.99, 0.92 + personality.logic * 0.06), risk: Math.min(0.95, personality.risk * 0.75 + 0.2 + bluffRate * 0.08)};
}

/** A public leader can attract attention; this does not disclose intentions, ballots or cards. */
export function backgroundLeaderPressure(players:readonly Player[],targetId:string,publicScores:Readonly<Record<string,number>>={}):number {
  const target=players.find(p=>p.id===targetId&&p.isHuman&&p.isAlive);
  if(!target||backgroundId(target)!=='insolvency_risk')return 0;
  const others=players.filter(p=>p.isAlive&&p.id!==targetId);if(!others.length)return 0;
  const wealthMargin=target.pieces.length-Math.max(...others.map(p=>p.pieces.length));
  // An empty/partial scoreboard (including the fog modifier) grants no score-based knowledge.
  const complete=[target,...others].every(p=>Number.isFinite(publicScores[p.id]));
  const scoreMargin=complete?publicScores[targetId]!-Math.max(...others.map(p=>publicScores[p.id]!)):0;
  const margin=Math.max(wealthMargin,scoreMargin);
  return margin>0?.18*(1+Math.min(4,margin)):0;
}
export interface PublicLeaderThreat {targetId:string;weight:number}
/** Only the explicitly active build, public pieces and the supplied public scoreboard are inspected. */
export function publicLeaderThreat(players:readonly Player[],actorId:string,publicScores:Readonly<Record<string,number>>={}):PublicLeaderThreat|undefined {
  const target=players.find(p=>p.isHuman&&p.isAlive);
  if(!target||target.id===actorId)return undefined;
  const weight=backgroundLeaderPressure(players,target.id,publicScores);
  return weight?{targetId:target.id,weight}:undefined;
}
export function leaderPressure(players: readonly Player[], targetId: string, level: DifficultyLevel = 'pro',publicScores:Readonly<Record<string,number>>={}): number {
  const target = players.find((player) => player.id === targetId && player.isAlive);
  if (!target) return 0;
  const others = players.filter((player) => player.isAlive && player.id !== targetId);
  if (!others.length) return 0;
  const nextWealth = Math.max(...others.map((player) => player.pieces.length));
  const margin = target.pieces.length - nextWealth;
  const experiencePressure=backgroundLeaderPressure(players,targetId,publicScores);
  if (level === 'rookie' || margin < (level === 'god' ? 0 : 3)) return experiencePressure;
  return getDifficultyConfig(level).leaderPressure * (1 + Math.max(0, margin))+experiencePressure;
}
