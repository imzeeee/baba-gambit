import type { PersonalityVector, Player } from '../types/game';
import type { TableSignalKind } from './types';

export interface DebtPolicyContext {
  game: 'auction' | 'minority'; round: number; participantCount: number;
  maxGrudge: number; hasDeceptiveSignal: boolean; allyCount: number;
  signal?: TableSignalKind; scoreGap?: number; pledgeCost?: number;
}

/** Character weaknesses use public resources/history and this actor's own agreements only. */
export function debtPersonality(actor: Player, context: DebtPolicyContext): PersonalityVector {
  const p = {...actor.personality};
  // Stable IDs protect old saves; ingredient builds must not inherit their old
  // human occupation's forced loyalty/risk overrides.
  if(actor.foodPersona)return p;
  switch (actor.id) {
    case 'human':
      if (actor.pieces.length <= 1) p.risk = Math.min(p.risk, 0.04);
      if (context.allyCount) p.loyalty = Math.max(p.loyalty, 0.98);
      break;
    case 'lin-mo':
      // Public expected resource loss, not an opponent's sealed action.
      if ((context.pledgeCost ?? 0) > 0.35 || (context.scoreGap ?? 0) < -2) p.loyalty *= 0.25;
      p.logic = Math.max(p.logic, 0.95);
      break;
    case 'lu-xiao':
      if (context.round >= 3) p.risk = Math.min(1, p.risk + 0.18);
      if (context.game === 'minority') p.logic = Math.max(0.2, p.logic - 0.12);
      break;
    case 'xia-zhi':
      if (context.hasDeceptiveSignal) p.vengeance = 1;
      break;
    case 'zhou-mingyuan':
      if (context.signal === 'warn' || context.signal === 'name') p.risk = Math.min(1, p.risk + 0.2);
      break;
    case 'su-wan':
      if (context.allyCount >= 2) { p.loyalty = Math.min(p.loyalty, 0.15); p.risk = Math.min(1, p.risk + 0.15); }
      break;
    case 'chen-yu':
      p.loyalty = Math.max(0.95, p.loyalty);
      if (context.maxGrudge >= 30) p.vengeance = 1;
      break;
    case 'gu-an':
      if (context.game === 'minority' && context.participantCount >= 5 && context.allyCount === 0) {
        p.logic = Math.max(0.45, p.logic - 0.22); p.risk = Math.min(1, p.risk + 0.18);
      }
      break;
  }
  return p;
}
