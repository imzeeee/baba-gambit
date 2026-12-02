import {activeBackground,backgroundId} from '../v32/backgrounds';
import { adjustRelationship, attachContract, syncPlayerMemories } from '../ai/relationships';
import { getMainMetadata } from '../minigames/catalog';
import type { Player } from '../types/game';
import type { SeasonState } from '../types/season';
import type { SecretContract } from '../types/social';
import { createTrackedRng, deriveRngSeed } from '../v2/random';
import { shuffle, type RandomSource } from '../utils/rng';
import { evaluateNegotiation } from './negotiation';
import { buildRoomLayout, getRoomName, getRoomOccupants, isRoomId, secludedRoom } from './rooms';
import {mentalPolicy} from '../v3/psychology/decision';
import {emotionBand,evolvePsyche,readPsyche} from '../v3/psychology/engine';
import {generateModularDialogue} from '../v3/psychology/dialogue';
import type { M2State, NegotiationRecord, NegotiationResponse, PoachInput, ProposalOption, ProposeTacticInput, RoomId,
  TacticalProposal, TacticalProposalType, TemporarySquad } from './types';

function human(state: SeasonState): Player {
  const player = state.players.find((entry) => entry.isHuman && entry.isAlive);
  if (!player) throw new Error('玩家已不在赛场，不能执行密谋行动。');
  return player;
}
function currentGameId(state: SeasonState): string { return state.mainSchedule?.[Math.min(state.day, state.config?.days ?? 3) - 1] ?? (state.day === 2 ? 'minorityGame' : 'blindAuction'); }
function matchId(state: SeasonState): string { return state.mainMatchId || `${state.sessionId}-main-${state.day}`; }
function assertSocial(state: SeasonState): void {
  if (!state.config || state.phase !== 'PRE_MATCH_SOCIAL') throw new Error('房间行动只在赛前密谋期开放。');
  human(state);
}
function assertAp(state: SeasonState): void { if (!Number.isInteger(state.actionPoints) || state.actionPoints < 1) throw new Error('行动点不足。'); }
function getScope(type: TacticalProposalType): SecretContract['scope'] { return type.startsWith('vote_') || type === 'target_focus' ? 'COOP_VOTE' : 'NO_ATTACK'; }

/** A two/three-person squad is represented by genuine pairwise promises for existing plugins. */
function linkContract(state: SeasonState, members: [string, string], proposal: TacticalProposal, squadId: string, betrayers: string[]): SeasonState {
  const id = `m2-${state.day}-${squadId}-${[...members].sort().join('-')}-${proposal.type}`;
  if (state.contracts.some((entry) => entry.id === id)) return state;
  const contract: SecretContract = {id, members, dayCreated: state.day, scope: getScope(proposal.type), isBroken: false,
    plannedBetrayerIds: betrayers.filter((id) => members.includes(id)), tactical: {proposalId: proposal.id, type: proposal.type,
      roundsCovered: proposal.roundsCovered, squadId, ...(proposal.targetId ? {targetId: proposal.targetId} : {}),
      ...(proposal.assignedSide ? {assignedSide: proposal.assignedSide} : {}),
      ...(proposal.trackIndex !== undefined ? {trackIndex: proposal.trackIndex} : {}),
      ...(proposal.operator !== undefined ? {operator:proposal.operator} : {})}};
  return {...state, contracts: [...state.contracts, contract], relationships: attachContract(state.relationships, contract)};
}

export function makeNpcSquads(state: SeasonState, rng: RandomSource): TemporarySquad[] {
  const npcs = shuffle(state.players.filter((player) => player.isAlive && !player.isHuman), rng);
  if (npcs.length < 2) return [];
  const count = npcs.length >= 4 && rng() >= .45 ? 2 : 1;
  const groups: TemporarySquad[] = [];
  const remaining = [...npcs];
  for (let index = 0; index < count && remaining.length >= 2; index++) {
    const leader = remaining.shift()!;
    remaining.sort((a, b) => {
      const score = (target: Player) => (state.relationships[leader.id]?.[target.id]?.trust ?? 0)
        - (state.relationships[leader.id]?.[target.id]?.grudge ?? 0) * .6 + target.personality.loyalty * 12
        + Math.max(0, target.pieces.length - leader.pieces.length) * 3;
      return score(b) - score(a);
    });
    const members = [leader.id, remaining.shift()!.id];
    if (remaining.length > (count - index - 1) * 2 && (leader.id === 'su-wan' || rng() > .58)) members.push(remaining.shift()!.id);
    const target = state.players.filter((player) => player.isAlive && !members.includes(player.id))
      .sort((a, b) => b.pieces.length - a.pieces.length)[0];
    groups.push({id: `npc-squad-${state.day}-${index}`, day: state.day, members, leaderId: leader.id,
      roomId: secludedRoom(leader.id), goal: currentGameId(state) === 'minorityGame' ? members.length === 3 ? 'vote_sync' : 'vote_split' : getMainMetadata(currentGameId(state)).proposalTemplates?.[0]?.type ?? 'auction_yield',
      ...(target ? {targetId: target.id} : {}), discovered: false});
  }
  // These are concurrent recruitment offers, before any private betrayal intentions are drawn.
  // Bai can compare the headcounts of invitations made to her, not other people's sealed plans.
  const bai=npcs.find(p=>p.id==='su-wan'&&mentalPolicy(p,{gameId:currentGameId(state)})?.preferLargestGroup);
  if(bai&&groups.length){
    const largest=[...groups].sort((a,b)=>b.members.length-a.members.length||a.id.localeCompare(b.id))[0]!;
    const previous=groups.find(g=>g.members.includes(bai.id));
    if(previous!==largest){
      const swapped=largest.members.length===3?[...largest.members].reverse().find(id=>id!==largest.leaderId):undefined;
      largest.members=swapped?largest.members.map(id=>id===swapped?bai.id:id):[...largest.members,bai.id];
      if(previous){previous.members=previous.members.filter(id=>id!==bai.id);if(swapped)previous.members.push(swapped);
        if(previous.leaderId===bai.id){previous.leaderId=previous.members[0]!;previous.roomId=secludedRoom(previous.leaderId);}}
      for(const group of groups)if(group.targetId&&group.members.includes(group.targetId))group.targetId=state.players.filter(p=>p.isAlive&&!group.members.includes(p.id)).sort((a,b)=>b.pieces.length-a.pieces.length)[0]?.id;
    }
  }
  return groups.filter(group=>group.members.length>=2);
}

/** Only the reporter's attested EXPOSE result counts. An unverified false rumor is not knowledge. */
export function applyVerifiedReporterMemories(state:SeasonState):SeasonState {
  const reporter=state.players.find(p=>p.id==='xia-zhi'&&p.psyche);if(!reporter?.psyche)return state;
  let psyche=reporter.psyche;
  for(const signal of state.socialSignals.filter(s=>s.observerId===reporter.id&&s.subjectId==='human'&&s.kind==='RUMOR'&&s.stance==='DECEPTIVE'&&s.truthful===true&&s.id.startsWith(`exposed-${s.day}-${reporter.id}-human-`))){
    const gameId=state.mainSchedule?.[signal.day-1]??(signal.day===2?'minorityGame':'blindAuction');
    psyche=evolvePsyche(psyche,reporter,{id:`verified-rumor:${signal.id}`,kind:'CAUGHT_LIE',day:signal.day,gameId,gameName:getMainMetadata(gameId).name,severity:85,targetId:'human'});
  }
  return psyche===reporter.psyche?state:{...state,players:state.players.map(p=>p.id===reporter.id?{...p,psyche}:p)};
}

/** Language has a separate deterministic stream; it must never re-evaluate an agreed contract. */
function recordNegotiationSpeech(state:SeasonState,record:NegotiationRecord,concrete=record.outcome.dialogueLine):SeasonState {
  const target=state.players.find(p=>p.id===record.targetId);if(!target?.psyche)return state;
  concrete=concrete.split('\n').at(-1)??concrete;
  const gameId=currentGameId(state),memory=target.psyche.memoryTags;
  const alreadyNamesMemory=memory.some(m=>concrete.includes(`第${m.day}天《${m.gameName}》`));
  const spoken=generateModularDialogue(target,emotionBand(target.psyche),'NEGOTIATION',alreadyNamesMemory?[]:memory,{day:state.day,round:state.m2!.interactionCount,gameId,gameName:getMainMetadata(gameId).name,targetId:human(state).id,seed:state.m2!.rngSeed});
  const outcome={...record.outcome,dialogueLine:`${spoken.line}\n${concrete}`};
  return {...state,players:state.players.map(p=>p.id===target.id?{...p,psyche:spoken.psyche}:p),m2:{...state.m2!,negotiations:state.m2!.negotiations.map(r=>r.id===record.id?{...r,outcome}:r)},log:[...state.log,`${target.name}：${outcome.dialogueLine}`]};
}

/** Missing old-save data is initialized once from a private scoped stream, without advancing M1. */
export function ensureM2(state: SeasonState): SeasonState {
  if (!state.config) return state;
  if (state.m2?.version === 1 && state.m2.day === state.day) return state;
  const previous = state.m2;
  const seed = deriveRngSeed(state.rngSeed ?? state.config.rngSeed, `m2:day:${state.day}`);
  const stream = createTrackedRng(seed);
  const npcSquads = ['OVERRIDE', 'DAY6_OVERRIDE', 'SEASON_END'].includes(state.phase) ? [] : makeNpcSquads(state, stream.next);
  const incomeSeenById = Object.fromEntries(state.players.map((player) => [player.id, Boolean(previous?.incomeSeenById[player.id] || player.pieces.length > 0)]));
  const layout = buildRoomLayout(state, npcSquads, incomeSeenById);
  const locatedSquads = npcSquads.map((squad) => ({...squad, roomId: layout.locations[squad.leaderId] ?? squad.roomId}));
  const m2: M2State = {version: 1, day: state.day, rngSeed: seed, rngStep: 0, currentRoomId: null,
    ...layout, incomeSeenById, npcSquads: locatedSquads, playerSquad: null,
    negotiations: [], pendingNegotiationId: null, discoveredSquadIds: [], listenedRoomIds: [], poachedIds: [],
    signalFeedback: [], signalsUsed: 0, interactionCount: 0, storyQueue: previous?.storyQueue ?? [], seenStoryIds: previous?.seenStoryIds ?? []};
  let next = {...state, m2};
  for (const squad of npcSquads) {
    const proposal: TacticalProposal = {id: squad.id, matchId: matchId(state), type: squad.goal,
      proposerId: squad.leaderId, targetIds: squad.members.filter((id) => id !== squad.leaderId), depositPieces: 0,
      roundsCovered: currentGameId(state)==='commonsPlunder'?6:5, targetId: squad.targetId, assignedSide: 'A',
      ...(getMainMetadata(currentGameId(state)).proposalTemplates?.find(t=>t.type===squad.goal)?.requiresTrack ? {trackIndex:Math.floor(stream.next()*4)} : {}),
      ...(getMainMetadata(currentGameId(state)).proposalTemplates?.find(t=>t.type===squad.goal)?.requiresOperator ? {operator:getMainMetadata(currentGameId(state)).proposalTemplates?.find(t=>t.type===squad.goal)?.operatorOptions?.[0]??'+'} : {})};
    const betrayers = squad.members.filter((id) => {
      const player = state.players.find((entry) => entry.id === id)!;
      return player.personality.loyalty < .9 && stream.next() < (1 - player.personality.loyalty) * .32;
    });
    for (let a = 0; a < squad.members.length; a++) for (let b = a + 1; b < squad.members.length; b++) {
      if (['mean_anchor','mean_split','commons_trap','formula_share','unique_escort'].includes(proposal.type) && ![squad.members[a],squad.members[b]].includes(squad.leaderId)) continue;
      next = linkContract(next, [squad.members[a]!, squad.members[b]!], proposal, squad.id, betrayers) as typeof next;
    }
  }
  return {...next, m2: {...next.m2!, rngStep: stream.getStep()}};
}

export function refreshM2(previous: SeasonState, next: SeasonState): SeasonState {
  if (!next.config) return next;
  const initialized = ensureM2(next.m2 ? next : {...next, m2: previous.m2});
  const m2 = initialized.m2!;
  const incomeSeenById = {...m2.incomeSeenById};
  let changed = false;
  for (const player of initialized.players) if (!incomeSeenById[player.id] && (player.pieces.length > 0
    || (previous.players.find((entry) => entry.id === player.id)?.pieces.length ?? 0) > 0)) {incomeSeenById[player.id] = true; changed = true;}
  const activeIds = new Set(initialized.players.filter((player) => player.isAlive).map((player) => player.id));
  const npcSquads = m2.npcSquads.map((squad) => {
    const members = squad.members.filter((id) => activeIds.has(id));
    return {...squad, members, leaderId: members.includes(squad.leaderId) ? squad.leaderId : members[0] ?? squad.leaderId,
      targetId: squad.targetId && activeIds.has(squad.targetId) ? squad.targetId : undefined};
  }).filter((squad) => squad.members.length >= 2);
  const playerSquad = m2.playerSquad ? {...m2.playerSquad, members: m2.playerSquad.members.filter((id) => activeIds.has(id))} : null;
  const relevantChange = previous.players.some((player) => {
    const now = initialized.players.find((entry) => entry.id === player.id);
    return now?.isAlive !== player.isAlive || now?.pieces.length !== player.pieces.length;
  }) || previous.relationships !== initialized.relationships || previous.contracts !== initialized.contracts;
  if (!changed && !relevantChange) return initialized;
  const layout = initialized.phase === 'PRE_MATCH_SOCIAL' ? buildRoomLayout(initialized, npcSquads, incomeSeenById) : {locations: m2.locations, anomalies: m2.anomalies};
  return {...initialized, m2: {...m2, ...layout, incomeSeenById, npcSquads: npcSquads.map((squad) => ({...squad, roomId: layout.locations[squad.leaderId] ?? squad.roomId})),
    discoveredSquadIds: m2.discoveredSquadIds.filter((id) => npcSquads.some((squad) => squad.id === id)),
    playerSquad: playerSquad && playerSquad.members.length >= 2 && playerSquad.members.includes(playerSquad.leaderId) ? playerSquad : null}};
}

export function assertRoomTarget(state: SeasonState, targetId: string): void {
  assertSocial(state);
  const target = state.players.find((player) => player.id === targetId && player.isAlive && !player.isHuman);
  if (!target || !state.m2?.currentRoomId || state.m2.locations[targetId] !== state.m2.currentRoomId) throw new Error('只能与当前房间内的存活参赛者交涉。');
}

export function enterRoom(input: SeasonState, roomId: RoomId): SeasonState {
  assertSocial(input); assertAp(input);
  if (!isRoomId(roomId)) throw new Error('房间不存在。');
  const state = ensureM2(input);
  if (state.m2!.pendingNegotiationId) throw new Error('请先回应当前谈判，再前往其他房间。');
  return {...state, actionPoints: state.actionPoints - 1, m2: {...state.m2!, currentRoomId: roomId, pendingNegotiationId: null},
    log: [...state.log, `你消耗 1 AP 进入${getRoomName(roomId)}。${getRoomOccupants(state, roomId).length ? '几个人停下了交谈。' : '这里暂时无人。'}`]};
}

export function discoverTargetSquads(input: SeasonState, targetId: string): SeasonState {
  const state = ensureM2(input);
  const discovered = state.m2!.npcSquads.filter((squad) => squad.members.includes(targetId) && !state.m2!.discoveredSquadIds.includes(squad.id));
  if (!discovered.length) return state;
  const ids = new Set([...state.m2!.discoveredSquadIds, ...discovered.map((squad) => squad.id)]);
  return {...state, m2: {...state.m2!, discoveredSquadIds: [...ids], npcSquads: state.m2!.npcSquads.map((squad) => ids.has(squad.id) ? {...squad, discovered: true} : squad)},
    log: [...state.log, ...discovered.map((squad) => `你发现${squad.members.map((id) => state.players.find((player) => player.id === id)!.name).join('、')}在秘密抱团；共同目标：${squad.targetId ? state.players.find((player) => player.id === squad.targetId)?.name ?? '观望' : '共同保命'}。`)]};
}

export function listenRoom(input: SeasonState): SeasonState {
  assertSocial(input); assertAp(input);
  let state = ensureM2(input);
  if (state.m2!.pendingNegotiationId) throw new Error('请先处理正在进行的谈判。');
  const roomId = state.m2!.currentRoomId;
  if (!roomId) throw new Error('请先进入一个房间。');
  const occupants = getRoomOccupants(state, roomId);
  if (!occupants.length) throw new Error('空房间没有可旁听的对象。');
  if (state.m2!.listenedRoomIds.includes(roomId)) throw new Error('本轮已仔细旁听过这个房间。');
  const oldCount = state.m2!.discoveredSquadIds.length;
  for (const target of occupants) state = discoverTargetSquads(state, target.id);
  const signals = occupants.map((target, index) => ({id: `m2-listen-${state.day}-${roomId}-${index}`, day: state.day,
    kind: 'INTEL' as const, observerId: human(state).id, subjectId: target.id,
    stance: target.personality.risk >= .65 ? 'AGGRESSIVE' as const : target.personality.loyalty < .35 ? 'DECEPTIVE' as const : 'COOPERATIVE' as const,
    weight: .85, truthful: true}));
  return {...state, actionPoints: state.actionPoints - 1, socialSignals: [...state.socialSignals, ...signals],
    m2: {...state.m2!, listenedRoomIds: [...state.m2!.listenedRoomIds, roomId], interactionCount: state.m2!.interactionCount + 1},
    log: [...state.log, `你消耗 1 AP 旁听，${state.m2!.discoveredSquadIds.length > oldCount ? '识别了同房密约与目标。' : '核实了在场者的今日倾向。'}`]};
}

export function getAvailableProposals(state: SeasonState): ProposalOption[] {
  const metadata = getMainMetadata(currentGameId(state));
  return (metadata.proposalTemplates ?? []).map((entry) => ({type: entry.type, title: entry.label, description: entry.description}));
}

function validateProposal(state: SeasonState, input: ProposeTacticInput): void {
  if (!getAvailableProposals(state).some((option) => option.type === input.type)) throw new Error('今日主赛不支持这份战术提案。');
  if (!Array.isArray(input.targetIds) || input.targetIds.length < 1 || input.targetIds.length > 2 || new Set(input.targetIds).size !== input.targetIds.length) throw new Error('提案需要一至两名不同的同房 NPC。');
  for (const id of input.targetIds) assertRoomTarget(state, id);
  const members = new Set([human(state).id, ...(state.m2!.playerSquad?.members ?? []), ...input.targetIds]);
  if (members.size > 3) throw new Error('临时同盟最多三人。');
  if (!Number.isInteger(input.depositPieces ?? 0) || (input.depositPieces ?? 0) < 0 || (input.depositPieces ?? 0) > 2) throw new Error('保证金必须为 0–2 枚匹斯。');
  if (human(state).pieces.length < (input.depositPieces ?? 0)) throw new Error('保证金匹斯不足。');
  if (!Number.isInteger(input.roundsCovered ?? 5) || (input.roundsCovered ?? 5) < 1 || (input.roundsCovered ?? 5) > Math.min(100,getMainMetadata(currentGameId(state)).maxRounds)) throw new Error('协议期限超出本场轮数。');
  if (input.assignedSide !== undefined && !['A', 'B'].includes(input.assignedSide)) throw new Error('投票方向无效。');
  if (input.trackIndex !== undefined && (!Number.isInteger(input.trackIndex) || input.trackIndex < 0 || input.trackIndex > 3)) throw new Error('赛道必须为1–4号。');
  const operatorTemplate=getMainMetadata(currentGameId(state)).proposalTemplates?.find(entry=>entry.type===input.type);
  if(input.operator!==undefined&&!['+','-','×','÷'].includes(input.operator))throw new Error('运算符无效。');
  if(operatorTemplate?.requiresOperator&&(input.operator===undefined||!(operatorTemplate.operatorOptions??['+','-','×','÷']).includes(input.operator)))throw new Error('请选择这份提案允许的运算符。');
  if (getMainMetadata(currentGameId(state)).proposalTemplates?.find(entry=>entry.type===input.type)?.requiresTrack && input.trackIndex === undefined) throw new Error('联手坐庄需要指定共同赛道。');
  if (input.targetId !== undefined && !state.players.some((player) => player.id === input.targetId && player.isAlive && !members.has(player.id))) throw new Error('共同目标必须是小队以外的存活参赛者。');
  if (getMainMetadata(currentGameId(state)).proposalTemplates?.find((entry) => entry.type === input.type)?.requiresTarget && !input.targetId) throw new Error('集火或抬价提案需要指定共同目标。');
}

function replaceRecord(state: SeasonState, record: NegotiationRecord): SeasonState {
  return {...state, m2: {...state.m2!, negotiations: state.m2!.negotiations.map((entry) => entry.id === record.id ? record : entry)}};
}
function signAgreement(state: SeasonState, record: NegotiationRecord): SeasonState {
  const proposal = record.proposal;
  validateProposal(state, proposal);
  const payer = human(state);
  const members = [...new Set([payer.id, ...(state.m2!.playerSquad?.members ?? []), ...proposal.targetIds])];
  const squadId = state.m2!.playerSquad?.id ?? `player-squad-${state.day}`;
  const retiredIds = new Set(state.contracts.filter((contract) => contract.dayCreated === state.day
    && contract.tactical?.squadId === squadId).map((contract) => contract.id));
  // A consensual new agreement replaces this squad's previous terms; unrelated NPC promises remain.
  let next: SeasonState = retiredIds.size ? {...state, contracts: state.contracts.filter((contract) => !retiredIds.has(contract.id)),
    relationships: Object.fromEntries(Object.entries(state.relationships).map(([fromId, edges]) => [fromId,
      Object.fromEntries(Object.entries(edges).map(([toId, edge]) => [toId, {...edge, contractIds: edge.contractIds.filter((id) => !retiredIds.has(id))}]))]))} : state;
  // Deposits are transfers of existing physical pieces, never new resources or burns.
  if (proposal.depositPieces) next = {...next, players: next.players.map((player) => player.id === payer.id
    ? {...player, pieces: player.pieces.slice(proposal.depositPieces)} : player.id === record.targetId
      ? {...player, pieces: [...player.pieces, ...payer.pieces.slice(0, proposal.depositPieces)]} : player)};
  const intentions = {...record.privateIntentsById, [record.targetId]: Boolean(record.outcome.secretWillBetray)};
  const betrayers = Object.keys(intentions).filter((id) => intentions[id]);
  for (let a = 0; a < members.length; a++) for (let b = a + 1; b < members.length; b++) {
    // A three-member split is a star: both allies oppose the proposer, never an impossible odd cycle.
    if (['vote_split','mean_anchor','mean_split','commons_trap','formula_share','unique_escort'].includes(proposal.type) && ![members[a], members[b]].includes(payer.id)) continue;
    next = linkContract(next, [members[a]!, members[b]!], proposal, squadId, betrayers);
  }
  for (const targetId of proposal.targetIds) next = {...next, relationships: adjustRelationship(next.relationships, targetId, payer.id, {trust: 9 + proposal.depositPieces * 4, grudge: -2})};
  next = replaceRecord(next, {...record, state: 'signed', outcome: {...record.outcome, status: 'accepted'}});
  const agreed:SeasonState={...next, players: syncPlayerMemories(next.players, next.relationships), m2: {...next.m2!, pendingNegotiationId: null,
    playerSquad: {id: squadId, day: state.day, members, leaderId: payer.id, roomId: state.m2!.currentRoomId!, goal: proposal.type,
      targetId: proposal.targetId, discovered: true, ...(proposal.trackIndex!==undefined?{trackIndex:proposal.trackIndex}:{}),...(proposal.operator!==undefined?{operator:proposal.operator}:{})}},
    log: [...next.log, `战术密约已立：${proposal.targetIds.map((id) => state.players.find((player) => player.id === id)!.name).join('、')}与你组成临时同盟，约定前 ${proposal.roundsCovered} 轮${proposal.depositPieces ? `，${proposal.depositPieces} 枚保证金已转交` : ''}。`]};
  const signed=agreed.m2!.negotiations.find(r=>r.id===record.id)!;
  return recordNegotiationSpeech(agreed,signed,`${record.outcome.dialogueLine.split('\n').at(-1)} 条件已确认：前${proposal.roundsCovered}轮，${proposal.depositPieces}枚保证金，成交。`);
}

export function proposeTactic(input: SeasonState, offer: ProposeTacticInput): SeasonState {
  assertSocial(input); assertAp(input);
  let state = applyVerifiedReporterMemories(ensureM2(input));
  if (state.m2!.pendingNegotiationId) throw new Error('请先处理当前反提条件。');
  validateProposal(state, offer);
  const proposal: TacticalProposal = {id: `proposal-${state.day}-${state.m2!.negotiations.length}`, matchId: matchId(state),
    proposerId: human(state).id, type: offer.type, targetIds: [...offer.targetIds], depositPieces: offer.depositPieces ?? 0,
    roundsCovered: offer.roundsCovered ?? 5, ...(offer.targetId ? {targetId: offer.targetId} : {}),
    ...(offer.trackIndex !== undefined ? {trackIndex:offer.trackIndex} : {}),
    ...(offer.operator !== undefined ? {operator:offer.operator} : {}),
    ...(offer.type.startsWith('vote_') || offer.type === 'target_focus' ? {assignedSide: offer.assignedSide ?? 'A'} : {})};
  const stream = createTrackedRng(state.m2!.rngSeed, state.m2!.rngStep);
  const responses = proposal.targetIds.map((id) => ({target: state.players.find((player) => player.id === id)!,
    outcome: evaluateNegotiation(state, proposal, state.players.find((player) => player.id === id)!, stream.next)}));
  const {target, outcome} = responses.find((entry) => entry.outcome.status === 'rejected')
    ?? responses.find((entry) => entry.outcome.status === 'countered') ?? responses[0]!;
  const privateIntentsById = Object.fromEntries(responses.map((entry) => [entry.target.id, Boolean(entry.outcome.secretWillBetray)]));
  const record: NegotiationRecord = {id: proposal.id, proposal, targetId: target.id, outcome, privateIntentsById,
    state: outcome.status === 'countered' ? 'pending' : outcome.status === 'accepted' ? 'signed' : 'rejected', attempts: 0};
  state = {...state, actionPoints: state.actionPoints - 1, m2: {...state.m2!, rngStep: stream.getStep(),
    negotiations: [...state.m2!.negotiations, record], pendingNegotiationId: record.state === 'pending' ? record.id : null,
    interactionCount: state.m2!.interactionCount + 1}, log: target.psyche?state.log:[...state.log, `${target.name}：${outcome.dialogueLine}`]};
  return outcome.status === 'accepted' ? signAgreement(state, record) : recordNegotiationSpeech(state,record);
}

function markBrokerWaiver(state:SeasonState):SeasonState {
  const background=activeBackground(state.players);if(!background)return state;
  const updated={...background,brokerWaiverUsed:true};return {...state,background:updated,players:state.players.map(p=>p.isHuman?{...p,background:updated}:p),log:[...state.log,'本季首笔保证金反条件已免除，未转移匹斯。']};
}
function riskRefusal(state:SeasonState,targetId:string):SeasonState {
  if(backgroundId(state.players)!=='insolvency_risk')return state;const me=human(state),relationships=adjustRelationship(state.relationships,targetId,me.id,{grudge:10});
  return {...state,relationships,players:syncPlayerMemories(state.players.map(p=>p.id===targetId&&p.psyche?{...p,psyche:readPsyche(p.psyche,p,relationships[p.id]?.[me.id])}:p),relationships)};
}
export function canWaiveNegotiationDeposit(state:SeasonState,record:NegotiationRecord|undefined):boolean {
  return Boolean(record?.state==='pending'&&record.outcome.counterCondition==='deposit'&&record.outcome.counterProposal?.depositPieces===1&&backgroundId(state.players)==='debt_broker'&&!activeBackground(state.players)?.brokerWaiverUsed);
}
export function respondNegotiation(input: SeasonState, response: NegotiationResponse): SeasonState {
  assertSocial(input);
  if (!['accept', 'raise', 'walk'].includes(response)) throw new Error('谈判回应无效。');
  let state = applyVerifiedReporterMemories(ensureM2(input));
  const record = state.m2!.negotiations.find((entry) => entry.id === state.m2!.pendingNegotiationId && entry.state === 'pending');
  if (!record || !record.outcome.counterProposal) throw new Error('当前没有等待回应的反提条件。');
  if (response === 'walk') {const stopped:SeasonState={...replaceRecord(state, {...record, state: 'walked'}), m2: {...state.m2!,
    negotiations: state.m2!.negotiations.map((entry) => entry.id === record.id ? {...entry, state: 'walked'} : entry), pendingNegotiationId: null},
    log: [...state.log, '你掀桌离场，尚未转移任何保证金。']};return recordNegotiationSpeech(riskRefusal(stopped,record.targetId),{...record,state:'walked'},'谈判到此为止。条件尚未成交，不扣保证金。');}
  let proposal = record.outcome.counterProposal;
  const waived=response==='accept'&&canWaiveNegotiationDeposit(state,record);
  if(waived)proposal={...proposal,depositPieces:0};
  if (response === 'raise') {
    if (record.attempts >= 1) throw new Error('已经还价一次，请成交或离场。');
    proposal = {...proposal, targetIds: [...proposal.targetIds], depositPieces: Math.max(proposal.depositPieces, Math.min(2, record.proposal.depositPieces + 1)),
      roundsCovered: Math.min(2, proposal.roundsCovered)};
    validateProposal(state, proposal);
    const stream = createTrackedRng(state.m2!.rngSeed, state.m2!.rngStep);
    const outcome = evaluateNegotiation(state, proposal, state.players.find((player) => player.id === record.targetId)!, stream.next);
    const updated = {...record, proposal, outcome, attempts: 1, state: outcome.status === 'countered' ? 'pending' as const : outcome.status === 'accepted' ? 'signed' as const : 'rejected' as const};
    state = replaceRecord({...state, m2: {...state.m2!, rngStep: stream.getStep()}}, updated);
    if (outcome.status === 'accepted') {
      const added = proposal.targetIds.some((id) => !record.proposal.targetIds.includes(id) && !Object.hasOwn(record.privateIntentsById ?? {}, id));
      if (added) {
        const pending: NegotiationRecord = {...updated, proposal: record.proposal, state: 'pending',
          outcome: {...outcome, status: 'countered', counterProposal: proposal}};
        const waiting = replaceRecord(state, pending);
        return respondNegotiation({...waiting, m2: {...waiting.m2!, pendingNegotiationId: pending.id}}, 'accept');
      }
      return signAgreement(waived?markBrokerWaiver(state):state, updated);
    }
    const next={...state, m2: {...state.m2!, pendingNegotiationId: outcome.status === 'countered' ? record.id : null}, log: state.players.find(p=>p.id===record.targetId)?.psyche?state.log:[...state.log, `${state.players.find((player) => player.id === record.targetId)!.name}：${outcome.dialogueLine}`]};
    return recordNegotiationSpeech(next,updated);
  }
  validateProposal(state, proposal);
  const extraTargets = proposal.targetIds.filter((id) => !record.proposal.targetIds.includes(id) && !Object.hasOwn(record.privateIntentsById ?? {}, id));
  if (extraTargets.length) {
    const stream = createTrackedRng(state.m2!.rngSeed, state.m2!.rngStep);
    const responses = extraTargets.map((id) => ({id, outcome: evaluateNegotiation(state, proposal, state.players.find((player) => player.id === id)!, stream.next)}));
    const stop = responses.find((entry) => entry.outcome.status === 'rejected') ?? responses.find((entry) => entry.outcome.status === 'countered');
    const privateIntentsById = {...record.privateIntentsById, ...Object.fromEntries(responses.map((entry) => [entry.id, Boolean(entry.outcome.secretWillBetray)]))};
    state = {...state, m2: {...state.m2!, rngStep: stream.getStep()}};
    if (stop) {
      const updated: NegotiationRecord = {...record, proposal, targetId: stop.id, outcome: stop.outcome, privateIntentsById,
        state: stop.outcome.status === 'countered' ? 'pending' : 'rejected'};
      const next = replaceRecord(state, updated);
      const stopped={...next, m2: {...next.m2!, pendingNegotiationId: updated.state === 'pending' ? record.id : null},
        log:state.players.find(p=>p.id===stop.id)?.psyche?next.log:[...next.log, `${state.players.find((player) => player.id === stop.id)!.name}：${stop.outcome.dialogueLine}`]};
      return recordNegotiationSpeech(stopped,updated);
    }
    return signAgreement(waived?markBrokerWaiver(state):state, {...record, proposal, state: 'signed', privateIntentsById});
  }
  return signAgreement(waived?markBrokerWaiver(state):state, {...record, proposal, state: 'signed'});
}

export function getWeakestSquadMember(state: SeasonState, squadId: string): string | null {
  const squad = state.m2?.npcSquads.find((entry) => entry.id === squadId);
  if (!squad || !state.m2?.discoveredSquadIds.includes(squadId)) return null;
  const players = squad.members.map((id) => state.players.find((player) => player.id === id)!).filter((player) => player?.isAlive);
  return players.sort((a, b) => a.pieces.length - b.pieces.length || (
    squad.members.filter((id) => id !== a.id).reduce((sum, id) => sum + (state.relationships[a.id]?.[id]?.trust ?? 0), 0)
    - squad.members.filter((id) => id !== b.id).reduce((sum, id) => sum + (state.relationships[b.id]?.[id]?.trust ?? 0), 0)))[0]?.id ?? null;
}

export function poach(input: SeasonState, offer: PoachInput): SeasonState {
  assertSocial(input); assertAp(input);
  const state = ensureM2(input);
  if (state.m2!.pendingNegotiationId) throw new Error('请先处理正在进行的谈判。');
  assertRoomTarget(state, offer.targetId);
  const squad = state.m2!.npcSquads.find((entry) => entry.id === offer.squadId);
  if (!squad || !state.m2!.discoveredSquadIds.includes(squad.id) || !squad.members.includes(offer.targetId)) throw new Error('需要先侦察出这个同盟。');
  if (getWeakestSquadMember(state, squad.id) !== offer.targetId) throw new Error('只有匹斯最少或信任最低的薄弱成员适合秘密策反。');
  if (state.m2!.poachedIds.includes(offer.targetId)) throw new Error('本轮已向此人提出策反。');
  if (!['piece', 'immunity'].includes(offer.offer)) throw new Error('策反条件无效。');
  if (offer.offer === 'piece' && !human(state).pieces.length) throw new Error('没有匹斯可支付策反费用。');
  if (offer.offer === 'immunity' && !human(state).hasImmunity) throw new Error('你尚无豁免保障，无法作出可信的豁免承诺。');
  const stream = createTrackedRng(state.m2!.rngSeed, state.m2!.rngStep);
  const target = state.players.find((player) => player.id === offer.targetId)!;
  const trust = state.relationships[target.id]?.[human(state).id]?.trust ?? 0;
  const grudge = state.relationships[target.id]?.[human(state).id]?.grudge ?? 0;
  const chance = Math.max(.1, Math.min(.95, .45 + (1 - target.personality.loyalty) * .35 + trust * .003 - grudge * .005 + (offer.offer === 'piece' ? .2 : .12)));
  const accepted = stream.next() < chance;
  let next: SeasonState = {...state, actionPoints: state.actionPoints - 1, m2: {...state.m2!, rngStep: stream.getStep(),
    poachedIds: [...state.m2!.poachedIds, target.id], interactionCount: state.m2!.interactionCount + 1}};
  if (accepted) {
    const coin = human(state).pieces[0];
    next = {...next, players: state.players.map((player) => offer.offer !== 'piece' ? player : player.isHuman
      ? {...player, pieces: player.pieces.slice(1)} : player.id === target.id ? {...player, pieces: [...player.pieces, coin!]} : player),
      contracts: state.contracts.map((contract) => contract.dayCreated === state.day && !contract.isBroken
        && contract.members.includes(target.id) && contract.members.some((id) => id !== target.id && squad.members.includes(id))
        ? {...contract, plannedBetrayerIds: [...new Set([...contract.plannedBetrayerIds, target.id])]} : contract)};
    const templates = getMainMetadata(currentGameId(state)).proposalTemplates ?? [];
    const goal = currentGameId(state) === 'minorityGame' ? 'vote_split' : templates.find((template) => template.requiresTarget)?.type ?? templates[0]?.type ?? 'auction_pressure';
    next = linkContract(next, [human(state).id, target.id], {id: `poach-${state.day}-${target.id}`, matchId: matchId(state),
      type: goal, proposerId: human(state).id, targetIds: [target.id], roundsCovered: 5, depositPieces: 0,
      assignedSide: 'A', targetId: squad.members.find((id) => id !== target.id),
      ...(templates.find(t=>t.type===goal)?.requiresOperator?{operator:templates.find(t=>t.type===goal)?.operatorOptions?.[0]??'+'}:{})}, `poached-${target.id}`, []);
  }
  return {...next, log: [...next.log, `${target.name}：${accepted ? '这次我会让他们听见另一种答案。条件收下了。' : '别拿我的同伴做交易。'}${accepted && offer.offer === 'piece' ? ' 1 枚匹斯已转交。' : ''}`]};
}

export function getPublicM2(state: SeasonState) {
  const value = state.m2;
  if (!value) return undefined;
  return {version: value.version, day: value.day, currentRoomId: value.currentRoomId, locations: {...value.locations},
    anomalies: Object.fromEntries(Object.keys(value.anomalies).map((id) => [id, {kind: 'UNUSUAL' as const}])),
    npcSquads: value.npcSquads.filter((squad) => value.discoveredSquadIds.includes(squad.id)).map((squad) => ({...squad,
      roomId: value.locations[squad.members[0]!] ?? squad.roomId, members: [...squad.members]})),
    playerSquad: value.playerSquad ? {...value.playerSquad, members: [...value.playerSquad.members]} : null,
    negotiations: value.negotiations.map((record) => ({id: record.id, targetId: record.targetId, state: record.state, attempts: record.attempts,
      proposal: {...record.proposal, targetIds: [...record.proposal.targetIds]}, outcome: {status: record.outcome.status,
        dialogueLine: record.outcome.dialogueLine, expression: record.outcome.expression, counterCondition: record.outcome.counterCondition,
        counterProposal: record.outcome.counterProposal ? {...record.outcome.counterProposal, targetIds: [...record.outcome.counterProposal.targetIds]} : undefined}})),
    pendingNegotiationId: value.pendingNegotiationId, discoveredSquadIds: [...value.discoveredSquadIds],
    listenedRoomIds: [...value.listenedRoomIds], poachedIds: [...value.poachedIds], signalsUsed: value.signalsUsed,
    signalFeedback: value.signalFeedback.map((entry) => ({...entry}))};
}

/** Suspicion is a fallible public reading, never the engine's hidden betrayal bit. */
export function getSquadSuspicion(state: SeasonState, targetId: string): number {
  const target = state.players.find((player) => player.id === targetId);
  if (!target) return 0;
  const edge = state.relationships[targetId]?.[human(state).id];
  return Math.max(0, Math.min(100, Math.round((1 - target.personality.loyalty) * 50 + (edge?.grudge ?? 0) * .5 - (edge?.trust ?? 0) * .2)));
}
