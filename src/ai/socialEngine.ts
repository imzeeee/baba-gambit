import {createSeededRng as deterministicFallback} from '../utils/rng';
import type { Player } from '../types/game';
import type { UtilityCandidate } from '../types/ai';
import type {
  ContractScope, Relationship, SecretContract, SocialAction, SocialContext, SocialDecision, SocialOutcome, MainSocialSignal,
} from '../types/social';
import type { RandomSource } from '../utils/rng';
import { socialReply } from './dialoguePool';
import { adjustRelationship, attachContract, syncPlayerMemories } from './relationships';
import { evaluateTilt, sampleSoftmax } from './utilityCore';
import {mentalPolicy,mentalMemory} from '../v3/psychology/decision';

const SCOPES: readonly ContractScope[] = ['NO_ATTACK', 'COOP_VOTE', 'SHARE_INFO'];
const SCOPE_NAMES: Record<ContractScope, string> = { NO_ATTACK: '互不攻击', COOP_VOTE: '联合投票', SHARE_INFO: '共享情报' };

type ProposalKind = 'ALLIANCE' | 'GIVE' | 'REQUEST';

/** Scores remain engine-side so a fake acceptance is indistinguishable in the player's view. */
export function getSocialResponseCandidates(
  actor: Player,
  target: Player,
  relation: Relationship,
  kind: ProposalKind,
): UtilityCandidate<SocialDecision>[] {
  const { logic, risk, loyalty } = target.personality;
  const policy=mentalPolicy(target,{alliedWithPlayer:actor.isHuman}),memory=mentalMemory(target,actor.id);
  const wealthGap = actor.pieces.length - target.pieces.length;
  const acceptance = 42 + loyalty * 28 + relation.trust * 0.30 - relation.grudge * 0.35
    + (kind === 'GIVE' ? 18 : kind === 'REQUEST' ? -25 + Math.max(0, -wealthGap) * 3 : Math.max(0, wealthGap) * 3);
  const refusal = 25 + logic * 18 - relation.trust * 0.30 + relation.grudge * 0.50
    + (actor.isHuman ? target.memory.observedPlayerBetrayals * 12 : 0)
    + (kind === 'REQUEST' ? 18 : kind === 'GIVE' ? -8 : 0);
  const deception = 6 + (1 - loyalty) * 48 + risk * 10 + logic * 8
    + Math.max(0, wealthGap) * 6 + relation.grudge * 0.22 - relation.trust * 0.05;
  const candidates: UtilityCandidate<SocialDecision>[] = [
    { action: 'ACCEPT', utility: acceptance+(policy?memory.alliance*40:0) },
    { action: 'REFUSE', utility: refusal+(policy?memory.targetBias*40:0) },
  ];
  if(policy?.rejectPlayerOffers&&actor.isHuman)return [{action:'REFUSE',utility:100}];
  // A strongly principled character never deliberately signs a promise they intend to break.
  if (loyalty < 0.90&&!policy?.noFirstBetrayal) candidates.push({ action: 'DECEIVE', utility: deception+(policy?memory.betrayal*35:0) });
  return candidates;
}

function proposalDecision(context: SocialContext, actor: Player, target: Player, kind: ProposalKind, rng: RandomSource): SocialDecision {
  const effective = evaluateTilt(target.personality, {
    day: context.day,
    pieceCount: target.pieces.length,
    betrayedThisRound: target.isTilted && target.emotion === 'tilt',
  });
  return sampleSoftmax(
    getSocialResponseCandidates(actor, { ...target, personality: effective.personality }, context.relationships[target.id]![actor.id]!, kind),
    effective.personality.logic,
    rng,
  );
}

function movePiece(players: readonly Player[], fromId: string, toId: string): Player[] {
  const piece = players.find((player) => player.id === fromId)?.pieces[0];
  if (!piece) throw new Error('匹斯不足，无法完成支付。');
  return players.map((player) => player.id === fromId
    ? { ...player, pieces: player.pieces.slice(1) }
    : player.id === toId ? { ...player, pieces: [...player.pieces, piece] } : player);
}

function establishContract(
  context: SocialContext,
  actorId: string,
  targetId: string,
  scope: ContractScope,
  decision: Exclude<SocialDecision, 'REFUSE'>,
): Pick<SocialContext, 'contracts' | 'relationships'> {
  const existing = context.contracts.find((contract) => contract.dayCreated === context.day
    && contract.scope === scope && contract.members.includes(actorId) && contract.members.includes(targetId));
  if (existing) {
    // A trade can reinforce an existing promise, but cannot silently revive a broken one.
    if (existing.isBroken) throw new Error('这份契约今日已违约，无法重新签订。');
    return {
      contracts: decision === 'DECEIVE' ? context.contracts.map((contract) => contract.id === existing.id
        ? { ...contract, plannedBetrayerIds: [...new Set([...contract.plannedBetrayerIds, targetId])] } : contract) : context.contracts,
      relationships: context.relationships,
    };
  }
  const members = [actorId, targetId].sort() as [string, string];
  const contract: SecretContract = {
    id: `contract-${context.day}-${members.join('-')}-${scope}`,
    members,
    dayCreated: context.day,
    scope,
    isBroken: false,
    plannedBetrayerIds: decision === 'DECEIVE' ? [targetId] : [],
  };
  return {
    contracts: [...context.contracts, contract],
    relationships: attachContract(context.relationships, contract),
  };
}

/** Validate fully before consuming AP, drawing randomness, charging pieces or modifying relationships. */
function validateAction(context: SocialContext, action: SocialAction): { actor: Player; target: Player } {
  if (!Number.isInteger(context.actionPoints) || context.actionPoints < 1) throw new Error('行动点不足。');
  if (!Number.isInteger(context.day) || context.day < 1) throw new Error('赛季日期无效。');
  const actorId = action.actorId ?? context.players.find((player) => player.isHuman)?.id;
  const actor = context.players.find((player) => player.id === actorId);
  const target = context.players.find((player) => player.id === action.targetId);
  if (!actor?.isAlive || !target?.isAlive || actor.id === target.id) throw new Error('只能与另一名存活参赛者交互。');
  if (!context.relationships[actor.id]?.[target.id] || !context.relationships[target.id]?.[actor.id]) throw new Error('双方关系尚未登记。');
  if (action.kind === 'ALLIANCE' || action.kind === 'TRADE') {
    if (!SCOPES.includes(action.scope)) throw new Error('契约类型无效。');
    const existing = context.contracts.find((contract) => contract.dayCreated === context.day
      && contract.scope === action.scope && contract.members.includes(actor.id) && contract.members.includes(target.id));
    if (existing?.isBroken || action.kind === 'ALLIANCE' && existing) throw new Error('双方今日已有该类契约。');
  }
  if (action.kind === 'TRADE') {
    if (action.direction !== 'GIVE' && action.direction !== 'REQUEST') throw new Error('交易方向无效。');
    const payer = action.direction === 'GIVE' ? actor : target;
    if (!payer.pieces.length) throw new Error(`${payer.name}没有可交易的匹斯。`);
  }
  if (action.kind === 'PROBE') {
    if (typeof action.paid !== 'boolean') throw new Error('情报支付方式无效。');
    if (action.paid && !actor.pieces.length) throw new Error('匹斯不足，无法购买核验情报。');
  }
  if (action.kind === 'RUMOR') {
    const rumorTarget = context.players.find((player) => player.id === action.rumorTargetId);
    if (!rumorTarget?.isAlive || rumorTarget.id === actor.id || rumorTarget.id === target.id) throw new Error('流言必须指向另一名存活参赛者。');
    if (!context.relationships[target.id]?.[rumorTarget.id]) throw new Error('流言涉及的关系尚未登记。');
  }
  if (!['ALLIANCE', 'TRADE', 'PROBE', 'RUMOR'].includes(action.kind)) throw new Error('社交指令无效。');
  return { actor, target };
}

function truthClue(context: SocialContext, target: Player): string {
  const strongestGrudge = Object.entries(context.relationships[target.id] ?? {})
    .filter(([id]) => context.players.some((player) => player.id === id && player.isAlive))
    .sort((left, right) => right[1].grudge - left[1].grudge)[0];
  if (strongestGrudge && strongestGrudge[1].grudge >= 15) {
    const rival = context.players.find((player) => player.id === strongestGrudge[0])!;
    return `对方最在意与${rival.name}的旧账，仇恨 ${Math.round(strongestGrudge[1].grudge)}。`;
  }
  if (target.personality.risk >= 0.65) return '倾向高压争夺，落后时更可能冒险。';
  if (target.personality.loyalty >= 0.85) return '倾向遵守契约，被违约后会追究到底。';
  if (target.personality.loyalty < 0.35) return '倾向保留合作的退路，承诺不代表最终选择。';
  return '倾向计算收益，保留资源等待更好的机会。';
}

/** Pure local Utility AI. No UI, network calls or mutation of the supplied snapshot. */
export function executeSocialAction(context: SocialContext, action: SocialAction, rng: RandomSource = deterministicFallback('src/ai/socialEngine.ts')): SocialOutcome {
  const { actor, target } = validateAction(context, action);
  let players = context.players;
  let relationships = context.relationships;
  let contracts = context.contracts;
  let socialSignals = context.socialSignals ?? [];
  let publicLog: string;
  let decision: SocialDecision | undefined;

  if (action.kind === 'ALLIANCE' || action.kind === 'TRADE') {
    decision = proposalDecision(context, actor, target, action.kind === 'TRADE' ? action.direction : 'ALLIANCE', rng);
    if (decision !== 'REFUSE') {
      ({ contracts, relationships } = establishContract(context, actor.id, target.id, action.scope, decision));
      relationships = adjustRelationship(relationships, target.id, actor.id, { trust: action.kind === 'TRADE' && action.direction === 'GIVE' ? 14 : 7, grudge: -2 });
      relationships = adjustRelationship(relationships, actor.id, target.id, { trust: 5 });
      if (action.kind === 'TRADE') {
        players = movePiece(players, action.direction === 'GIVE' ? actor.id : target.id, action.direction === 'GIVE' ? target.id : actor.id);
      }
    } else {
      relationships = adjustRelationship(relationships, target.id, actor.id, { trust: -2 });
    }
    publicLog = `${socialReply(target, decision)} ${decision === 'REFUSE' ? '提议被拒绝，未转移匹斯。' : action.kind === 'TRADE' ? `1 枚匹斯已${action.direction === 'GIVE' ? '交给对方' : '转入你的名下'}，约定：${SCOPE_NAMES[action.scope]}。` : `秘密契约成立：${SCOPE_NAMES[action.scope]}，本轮有效。`}`;
  } else if (action.kind === 'PROBE') {
    const answer = sampleSoftmax([
      { action: 'TRUTH', utility: action.paid ? 95 : 30 + target.personality.loyalty * 45 },
      { action: 'MISLEAD', utility: action.paid ? 10 : 48 + (1 - target.personality.loyalty) * 20 },
    ], target.personality.logic, rng);
    if (action.paid) {
      players = movePiece(players, actor.id, target.id);
      relationships = adjustRelationship(relationships, target.id, actor.id, { trust: 5, grudge: -1 });
    }
    const clue = answer === 'TRUTH' ? truthClue(context, target) : target.personality.risk >= 0.65
      ? '倾向保守观望，不愿率先争夺。' : '倾向突然冒险，可能主动挑起冲突。';
    const trueStance: MainSocialSignal['stance'] = target.personality.risk >= 0.65 ? 'AGGRESSIVE'
      : target.personality.loyalty >= 0.85 ? 'COOPERATIVE' : target.personality.loyalty < 0.35 ? 'DECEPTIVE' : 'CAUTIOUS';
    const signalBase = { day: context.day, kind: 'INTEL' as const, weight: action.paid ? 0.85 : 0.45 };
    socialSignals = [...socialSignals, {
      ...signalBase, id: `intel-${context.day}-${actor.id}-${target.id}-${socialSignals.length}`,
      observerId: actor.id, subjectId: target.id,
      stance: answer === 'TRUTH' ? trueStance : trueStance === 'AGGRESSIVE' ? 'CAUTIOUS' : 'AGGRESSIVE',
      truthful: answer === 'TRUTH',
    }, {
      ...signalBase, id: `awareness-${context.day}-${target.id}-${actor.id}-${socialSignals.length}`,
      observerId: target.id, subjectId: actor.id, stance: 'DECEPTIVE', truthful: true,
    }];
    publicLog = `${target.name}的意图线索（${action.paid ? '已付 1 枚匹斯核验，可靠度提高' : '未经核实，可能误导'}）：${clue}`;
  } else {
    const listenerRelation = relationships[target.id]![actor.id]!;
    const verdict = sampleSoftmax([
      { action: 'EXPOSE', utility: 12 + target.personality.logic * 65 - listenerRelation.trust * 0.25 },
      { action: 'BELIEVE', utility: 25 + (1 - target.personality.logic) * 45 + listenerRelation.trust * 0.30
        + relationships[target.id]![action.rumorTargetId]!.grudge * 0.20 },
    ], target.personality.logic, rng);
    const rumorTarget = players.find((player) => player.id === action.rumorTargetId)!;
    if (verdict === 'EXPOSE') {
      relationships = adjustRelationship(relationships, target.id, actor.id, { trust: -18, grudge: 8 });
      socialSignals = [...socialSignals, {
        id: `exposed-${context.day}-${target.id}-${actor.id}-${socialSignals.length}`, day: context.day,
        kind: 'RUMOR', observerId: target.id, subjectId: actor.id, stance: 'DECEPTIVE', weight: 0.9, truthful: true,
      }];
      publicLog = `${target.name}识破了关于${rumorTarget.name}的假情报。你在对方心中的信用下降。`;
    } else {
      relationships = adjustRelationship(relationships, target.id, rumorTarget.id, { trust: -18, grudge: 10 });
      relationships = adjustRelationship(relationships, target.id, actor.id, { trust: 2 });
      socialSignals = [...socialSignals, {
        id: `rumor-${context.day}-${target.id}-${rumorTarget.id}-${socialSignals.length}`, day: context.day,
        kind: 'RUMOR', observerId: target.id, subjectId: rumorTarget.id, stance: 'DECEPTIVE', weight: 0.8, truthful: false,
      }];
      publicLog = `${target.name}相信了关于${rumorTarget.name}的流言，对其信任下降。`;
    }
  }
  if (!actor.isHuman && !target.isHuman) publicLog = '监控捕捉到一次私下接触，内容未公开。';
  return {
    ...context,
    players: syncPlayerMemories(players, relationships),
    relationships,
    contracts,
    socialSignals,
    actionPoints: context.actionPoints - 1,
    publicLog,
    ...(decision ? { decision } : {}),
  };
}
