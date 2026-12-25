import type { Player } from '../types/game';
import type { SeasonState } from '../types/season';

/** Only the campaign knows the role. Match plugins receive ordinary actor copies. */
function activeActor(s: SeasonState, debug: boolean) {
  if (debug || !s.coldroom || !s.config || s.config.playMode === 'pure'
    || s.developerSkipMain || s.developerOverridePreview || s.finalStage !== 'NONE'
    || s.phase === 'SEASON_END' || s.phase === 'OVERRIDE') return;
  return s.players.find(p => p.isAlive && !p.isHuman && p.id === s.judas?.judasId);
}

export function isJudasProtected(s: SeasonState, debug = false): boolean {
  return s.day <= (s.config?.days === 3 ? 1 : 2) && !!activeActor(s, debug);
}

/** A small softmax penalty, never vetoing a legal nomination. */
export function nominationAdjustment(s: SeasonState, targetId: string, debug = false): number {
  const bounty=!debug&&s.beats?.flags.bounty===targetId&&s.beats.history.some(r=>r.id==='E09'&&r.day===s.day);
  return (bounty?18:0)-(isJudasProtected(s,debug)&&targetId===s.judas?.judasId?8:0);
}

export function withJudasTactics(s: SeasonState, seats: Player[], debug = false): Player[] {
  if (s.phase !== 'MAIN_MATCH' && s.phase !== 'DEATH_MATCH') return seats;
  const actor = activeActor(s, debug);
  if (!actor || !seats.some(p => p.id === actor.id)) return seats;
  const early = isJudasProtected(s, debug);
  const duel = s.phase === 'DEATH_MATCH';
  if (duel && !early) return seats;

  // A tie spanning the middle band counts as safe. Only public PCS balances matter.
  const alive = s.players.filter(p => p.isAlive);
  const ahead = alive.filter(p => p.pieces.length > actor.pieces.length).length;
  const behind = alive.filter(p => p.pieces.length < actor.pieces.length).length;
  const middle = s.config?.days === 3 ? 3 : 4;
  const tooHigh = s.day >= 2 && alive.length - behind < middle - 1;
  const tooLow = s.day >= 2 && ahead + 1 > middle + 1;

  return seats.map(p => {
    if (p.id !== actor.id) return p;
    const base = p.personality;
    // A duel permits a modest improvement in concentration only. No reroll,
    // immunity, card access or replacement of the game's actual outcome.
    const risk = duel ? base.risk * .88
      : early ? Math.min(base.risk, tooHigh ? .08 : .16)
      : tooHigh ? base.risk * .32
      : tooLow ? Math.min(.78, base.risk + .2) : base.risk * .7;
    const logic = duel ? Math.min(1, base.logic + .08)
      : early ? Math.max(.9, base.logic) : base.logic;
    const food = p.foodPersona;
    return {
      ...p,
      personality: { ...base, risk, logic },
      ...(food && { foodPersona: {
        ...food,
        offense: food.offense * (duel ? 1 : tooHigh ? .55 : early ? .78 : tooLow ? 1.2 : .9),
        defense: food.defense * (duel ? 1.08 : early || tooHigh ? 1.4 : 1),
        temperatureScale: food.temperatureScale * (duel ? .9 : early ? .75 : 1),
      } }),
    };
  });
}
