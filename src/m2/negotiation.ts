import type { Player } from '../types/game';
import type { SeasonState } from '../types/season';
import type { RandomSource } from '../utils/rng';
import { sampleSoftmax,softmax } from '../ai/utilityCore';
import { leaderPressure } from '../v2/difficulty';
import type { NegotiationOutcome, TacticalProposal } from './types';
import {mentalPolicy,mentalMemory,mentalPersonality,memoryReminder} from '../v3/psychology/decision';
import {activeBackground,backgroundId} from '../v32/backgrounds';

export function negotiationAcceptedWeight(value:number,state:Pick<SeasonState,'players'>,proposer:Player):number {return proposer.isHuman&&backgroundId(state.players)==='debt_broker'?value*1.12:value;}

/** Only personalities, public resources, own directed relations and the proposal are used. */
export function evaluateNegotiation(state: SeasonState, proposal: TacticalProposal, target: Player, rng: RandomSource): NegotiationOutcome {
  const proposer = state.players.find((player) => player.id === proposal.proposerId)!;
  const policy=mentalPolicy(target,{gameId:state.mainSchedule?.[state.day-1]??'blindAuction',round:1,alliedWithPlayer:proposer.isHuman,ownGroupSize:state.m2?.playerSquad?.members.includes(target.id)?state.m2.playerSquad.members.length:1,largestGroupSize:proposal.targetIds.length+1});
  const memory=mentalMemory(target,proposer.id),reminder=memoryReminder(target,proposer.id);
  if(policy?.rejectPlayerOffers&&proposer.isHuman)return {status:'rejected',expression:'tilt',dialogueLine:`${reminder}这份提案，我只会反着听。`};
  const edge = state.relationships[target.id]?.[proposer.id] ?? {trust: 0, grudge: 0};
  const pressure = leaderPressure(state.players, proposer.id, state.config?.difficulty ?? 'pro');
  const {logic, risk, loyalty} = mentalPersonality(target,{gameId:'negotiation',round:1});
  const useful = proposal.type === 'auction_pressure' ? risk * 14 : proposal.type === 'vote_split' ? logic * 12 : loyalty * 10;
  const costs = proposal.type === 'auction_yield' ? (1 - loyalty) * 15 : 0;
  const value = 35 + loyalty * 22 + useful + edge.trust * .38 - edge.grudge * .5
    + proposal.depositPieces * 22 + (proposal.targetIds.length > 1 ? 8 : 0) - costs - pressure * 12
    + (policy?memory.alliance*35+(policy.preferLargestGroup?(proposal.targetIds.length>=2?30:-15):0):0);
  const candidates=[
    {action: 'accepted' as const, utility: value},
    {action: 'countered' as const, utility: 41 + logic * 13 + (1 - loyalty) * 9 + Math.max(0, pressure) * 8 - proposal.depositPieces * 15},
    {action: 'rejected' as const, utility: 17 + edge.grudge * .65 - edge.trust * .25 + target.memory.observedPlayerBetrayals * 13+(policy?memory.targetBias*35:0)},
  ];
  let status:'accepted'|'countered'|'rejected';
  if(proposer.isHuman&&backgroundId(state.players)==='debt_broker'){
    const weighted=softmax(candidates,logic).map(entry=>({...entry,weight:entry.action==='accepted'?negotiationAcceptedWeight(entry.probability,state,proposer):entry.probability}));
    let draw=rng()*weighted.reduce((sum,entry)=>sum+entry.weight,0);status=weighted.at(-1)!.action;
    for(const entry of weighted){draw-=entry.weight;if(draw<=0){status=entry.action;break;}}
  }else status=sampleSoftmax(candidates,logic,rng);
  const secretWillBetray = !policy?.noFirstBetrayal&&loyalty < .9 && rng() < Math.max(.025, Math.min(.85,
    (1 - loyalty) * .43 + risk * .14 + edge.grudge * .003 - edge.trust * .0015 - proposal.depositPieces * .12+(policy?memory.betrayal*.3:0)));
  if (status === 'accepted') return {status, dialogueLine: loyalty >= .85 ? '说定了。你守约，我就守约。' : logic >= .9 ? '目前的收益可以接受，先照这个方案。' : '成交，别让我白等。', expression: loyalty >= .85 ? 'calm' : 'smirk', secretWillBetray};
  if (status === 'rejected') return {status, dialogueLine: reminder||(edge.grudge >= 40 ? '欠我的账还没清，别谈合作。' : risk >= .7 ? '你这点筹码，还不值得我收手。' : '我不想把命押在你的判断上。'), expression: edge.grudge >= 40 ? 'tilt' : 'calm'};
  const room = state.m2?.currentRoomId;
  const third = state.players.find((player) => player.isAlive && !player.isHuman && player.id !== target.id
    && player.id !== proposal.targetId && !proposal.targetIds.includes(player.id) && room && state.m2?.locations[player.id] === room
    && new Set([proposer.id, ...(state.m2?.playerSquad?.members ?? []), ...proposal.targetIds, player.id]).size <= 3);
  const waiver=proposer.isHuman&&backgroundId(state.players)==='debt_broker'&&!activeBackground(state.players)?.brokerWaiverUsed;
  const counterCondition = proposal.depositPieces < 1 && (proposer.pieces.length > 0||waiver) ? 'deposit'
    : third && proposal.targetIds.length < 2 ? 'third_member' : 'shorter';
  if (counterCondition === 'shorter' && proposal.roundsCovered <= 1) return {status: 'rejected',
    dialogueLine: '连可交换的余地都没有，这份约我不接。', expression: 'calm'};
  const counterProposal: TacticalProposal = {...proposal, targetIds: [...proposal.targetIds],
    ...(counterCondition === 'deposit' ? {depositPieces: 1} : counterCondition === 'third_member'
      ? {targetIds: [...proposal.targetIds, third!.id]} : {roundsCovered: Math.min(2, Math.max(1, proposal.roundsCovered - 1))})};
  return {status, counterCondition, counterProposal, secretWillBetray,
    dialogueLine: counterCondition === 'deposit' ? '先放一枚匹斯作保证金，我才接这份约。'
      : counterCondition === 'third_member' ? `把${third!.name}也拉进来，我们三个人一起担风险。` : `我只保前${counterProposal.roundsCovered}轮，后面的账之后再说。`, expression: 'calm'};
}
