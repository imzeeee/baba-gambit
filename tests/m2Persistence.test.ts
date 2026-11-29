import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { createConfiguredSeason, enterMainMatch, completeMainMatch, completeSeasonDuel, nextDay, pickEliminationOpponent, getSeasonMainGameId } from '../src/season/engine';
import { ensureM2, enterRoom, proposeTactic, getAvailableProposals, refreshM2 } from '../src/m2/engine';
import { createSeasonConfig } from '../src/v2/types';
import { createSeededRng } from '../src/utils/rng';
import { isRunSnapshot, createSaveRecord, parseSaveSlots, serializeSaveSlots, emptySaveSlots, type RunSnapshot } from '../src/v2/saves';
import { validateM2State } from '../src/m2/persistence';
import { useSeasonStore } from '../src/store/useSeasonStore';
import { useSaveStore } from '../src/store/useSaveStore';
import { useDossierStore } from '../src/store/useDossierStore';
import type { SeasonState } from '../src/types/season';
import type { MainMatchResult } from '../src/types/mainMatch';
import { createAuction, declareAuctionInterest, prepareAuctionBids, resolveAuctionRound, nextAuctionRound, getAuctionResult } from '../src/minigames/blindAuction/engine';
import { revealedBetrayalLines } from '../src/m2/matchTactics';

const snapshot = (season: SeasonState): RunSnapshot => ({season, runtimeSnapshots: {}, nightAttempts: {}, nightRuntimes: {}, overrideBattle: null, mirrorModel: null, mirrorLog: [], saveRevision: 1});
const flush = async () => {await Promise.resolve(); await Promise.resolve();};
beforeEach(async () => {useSeasonStore.getState().discardRun(); useSaveStore.getState().clearAll(); useDossierStore.getState().resetAllProgress(); await flush();});
afterEach(async () => {useSeasonStore.getState().discardRun(); useSaveStore.getState().clearAll(); await flush();});
function initial(seed = 12) {return ensureM2(createConfiguredSeason('m2-persistence', createSeasonConfig('grand_5d','pro',seed)));}
function offerable(state: SeasonState) {
  const room = Object.values(state.m2!.locations)[0]!;
  return enterRoom(state, room);
}
function counterExample(): SeasonState {
  for (let seed = 0; seed < 200; seed++) {
    const state = offerable(initial(seed));
    const targetId = state.players.find((player) => !player.isHuman && state.m2!.locations[player.id] === state.m2!.currentRoomId)!.id;
    const proposal = getAvailableProposals(state)[0]!;
    const next = proposeTactic(state, {type:proposal.type,targetIds:[targetId],roundsCovered:5,assignedSide:'A'});
    if (next.m2!.pendingNegotiationId) return next;
  }
  throw new Error('No seeded counterexample');
}
function result(state: SeasonState): MainMatchResult {
  const rankingIds = ['human', ...state.players.filter((player) => !player.isHuman && player.isAlive).map((player) => player.id)];
  return {gameId:getSeasonMainGameId(state), matchId:state.mainMatchId, rankingIds, winnerIds:['human'], loserId:rankingIds.at(-1)!,
    pieceRewards:{}, breaches:[],summaryLog:[],playerStatsDelta:{bluffsAttempted:0,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:0}};
}

test('all M2 room, secret squad, pending negotiation and private intention fields round-trip through three manual slots', () => {
  const season = counterExample();
  const slots = emptySaveSlots();
  for (const id of ['slot_1','slot_2','slot_3'] as const) slots[id] = createSaveRecord(id,snapshot(season),'2026-11-30T00:00:00.000Z');
  const restored = parseSaveSlots(serializeSaveSlots(slots));
  assert.equal(restored.notice,null);
  for (const id of ['slot_1','slot_2','slot_3'] as const) {
    assert.equal(JSON.stringify(restored.slots[id]!.snapshot.season.m2),JSON.stringify(season.m2));
    assert.ok(restored.slots[id]!.snapshot.season.m2!.pendingNegotiationId);
  }
});

test('a schema-v2 M1 checkpoint with no M2 fields remains readable and upgrades once without moving the M1 RNG cursor', async () => {
  const season = createConfiguredSeason('old-m1',createSeasonConfig('compact_3d','pro',812));
  assert.equal(season.m2,undefined); assert.equal(isRunSnapshot(snapshot(season)),true);
  useSaveStore.getState().save('slot_1',snapshot(season));
  assert.equal(useSeasonStore.getState().loadRun('slot_1'),true); await flush();
  const restored = useSeasonStore.getState().season;
  assert.equal(restored.rngStep,season.rngStep); assert.equal(restored.rngSeed,812); assert.equal(restored.players.length,6);
  assert.ok(restored.m2); assert.strictEqual(ensureM2(restored),restored);
  assert.equal(useSaveStore.getState().slots.autosave!.snapshot.season.m2!.rngStep,restored.m2!.rngStep);
});

test('bad optional M2 data is isolated to its damaged save slot while old M1 slots stay usable', () => {
  const good = createSaveRecord('slot_1',snapshot(createConfiguredSeason('good',createSeasonConfig('grand_5d','pro',1))));
  const bad = createSaveRecord('slot_2',snapshot(initial()));
  const file = {schemaVersion:2,slots:{...emptySaveSlots(),slot_1:good,slot_2:bad}};
  (file.slots.slot_2!.snapshot.season.m2!.locations as Record<string,unknown>)['lin-mo'] = 'nonexistent';
  const read = parseSaveSlots(JSON.stringify(file));
  assert.ok(read.slots.slot_1); assert.equal(read.slots.slot_2,null); assert.match(read.notice!,/slot_2/);
});

test('M2 validator rejects malformed negotiation, signal and story records instead of crashing resumed React', () => {
  const state = counterExample(), ids=state.players.map((player) => player.id);
  assert.equal(validateM2State(state.m2,ids,state.day),true);
  const mutations = [
    (m: Record<string,unknown>) => {m.pendingNegotiationId='orphan';},
    (m: Record<string,unknown>) => {m.signalsUsed=3;},
    (m: Record<string,unknown>) => {m.storyQueue=[{id:'x',lines:[]}];},
    (m: Record<string,unknown>) => {m.npcSquads=[{id:'x',members:['lin-mo']}];},
  ];
  for (const mutate of mutations) {const copy=JSON.parse(JSON.stringify(state.m2)); mutate(copy); assert.equal(validateM2State(copy,ids,state.day),false);}
});

test('room actions auto-save and pending talks restore the exact AP, layout, hidden intention and private RNG', async () => {
  const season=counterExample(); useSeasonStore.setState({season,hasRun:true,saveRevision:1}); await flush();
  assert.equal(useSeasonStore.getState().saveRun('slot_1'),true);
  const before=JSON.stringify(useSeasonStore.getState().season.m2);
  useSeasonStore.getState().respondNegotiation('walk'); await flush();
  assert.equal(useSeasonStore.getState().season.m2!.pendingNegotiationId,null);
  assert.equal(useSeasonStore.getState().loadRun('slot_1'),true); await flush();
  assert.equal(JSON.stringify(useSeasonStore.getState().season.m2),before);
  assert.equal(useSeasonStore.getState().season.actionPoints,season.actionPoints);
});

test('room-scoped basic interactions cannot bypass visiting but retain the original one-AP social cost', async () => {
  useSeasonStore.getState().startSeason(createSeasonConfig('grand_5d','pro',17)); await flush();
  const state=useSeasonStore.getState().season;
  const target=state.players.find((player)=>!player.isHuman)!;
  useSeasonStore.getState().roomAct({kind:'PROBE',targetId:target.id,paid:false});
  assert.equal(useSeasonStore.getState().season.actionPoints,4); assert.ok(useSeasonStore.getState().error);
  useSeasonStore.getState().visitRoom(state.m2!.locations[target.id]!);
  useSeasonStore.getState().roomAct({kind:'PROBE',targetId:target.id,paid:false}); await flush();
  assert.equal(useSeasonStore.getState().season.actionPoints,2);
  assert.equal(useSaveStore.getState().slots.autosave!.snapshot.season.actionPoints,2);
});

test('ironman room decisions overwrite only autosave and preserve locked seed and M2 random stream', async () => {
  useSeasonStore.getState().startSeason(createSeasonConfig('grand_5d','god',18)); await flush();
  const before=useSaveStore.getState().slots.autosave!;
  useSeasonStore.getState().visitRoom('hall'); await flush();
  const after=useSaveStore.getState().slots.autosave!;
  assert.ok(after.meta.revision>before.meta.revision); assert.equal(after.snapshot.season.rngSeed,18);
  assert.equal(after.snapshot.season.m2!.currentRoomId,'hall'); assert.equal(after.snapshot.season.actionPoints,3);
  assert.equal(useSeasonStore.getState().saveRun('slot_1'),false);
});

test('story dismissals and dossier unlocks survive reload without replaying an opening or losing permanent character progress', async () => {
  useSeasonStore.getState().startSeason(createSeasonConfig('grand_5d','pro',19)); await flush();
  const story=useSeasonStore.getState().season.m2!.storyQueue![0]!;
  const epoch=useSeasonStore.getState().loadEpoch;
  useSeasonStore.getState().finishStory(story.id,epoch); await flush();
  useSeasonStore.getState().saveRun('slot_1');
  const saved=useSeasonStore.getState().season;
  const room=saved.m2!.npcSquads[0]!.roomId;
  useSeasonStore.getState().visitRoom(room); useSeasonStore.getState().listenRoom(); await flush();
  assert.ok(Object.values(useDossierStore.getState().entries).some((entry)=>entry.weakness));
  assert.equal(useSeasonStore.getState().loadRun('slot_1'),true); await flush();
  assert.ok(useSeasonStore.getState().season.m2!.seenStoryIds!.includes(story.id));
  assert.equal(useSeasonStore.getState().season.m2!.storyQueue!.some((entry)=>entry.id===story.id),false);
  assert.ok(Object.values(useDossierStore.getState().entries).some((entry)=>entry.weakness));
});

test('M2 five-day state remains serializable after every elimination, surviving leader changes and three-person finals', () => {
  let state=initial(22);
  const step=(next:SeasonState)=>{state=refreshM2(state,next); assert.equal(isRunSnapshot(snapshot(state)),true,`${state.day}/${state.phase}`);};
  const duel=()=>{const pair=state.eliminationPair!; const winner=pair.includes('human')?'human':pair[0];
    step(completeSeasonDuel(state,{winnerIds:[winner],loserId:pair.find(id=>id!==winner)!,pieceRewards:{},summaryLog:[],playerStatsDelta:{bluffsAttempted:0,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:0}},state.duelId));};
  for(let day=1;day<=5;day++) {
    step(enterMainMatch(state,createSeededRng(day))); step(completeMainMatch(state,result(state),state.mainMatchId));
    step(pickEliminationOpponent(state,undefined,createSeededRng(day))); duel();
    if(day<5) step(nextDay(state));
  }
  step(nextDay(state)); duel(); step(nextDay(state)); duel();
  assert.equal(state.phase,'SEASON_END'); assert.equal(state.championId,'human');
});

test('fulfilled tactical pair-round facts reward both directed trust edges once and the settled match is idempotent', () => {
  let state=initial(1); state={...state,mainSchedule:['blindAuction','minorityGame','blindAuction','minorityGame','blindAuction']};
  const contract={id:'kept',members:['human','lin-mo'] as [string,string],dayCreated:1,scope:'NO_ATTACK' as const,isBroken:false,plannedBetrayerIds:[],
    tactical:{proposalId:'p',type:'auction_yield' as const,roundsCovered:2}};
  state={...state,contracts:[...state.contracts,contract]}; state=enterMainMatch(state,createSeededRng(1));
  const facts=[{contractId:'kept',round:1},{contractId:'kept',round:1},{contractId:'kept',round:2}];
  const settlement={...result(state),keptPacts:facts}; const next=completeMainMatch(state,settlement,state.mainMatchId);
  assert.equal(next.relationships.human!['lin-mo']!.trust,state.relationships.human!['lin-mo']!.trust+6);
  assert.equal(next.relationships['lin-mo']!.human!.trust,state.relationships['lin-mo']!.human!.trust+6);
  assert.strictEqual(completeMainMatch(next,settlement,state.mainMatchId),next);
  assert.throws(()=>completeMainMatch(state,{...settlement,keptPacts:[{contractId:'kept',round:3}]},state.mainMatchId));
  assert.throws(()=>completeMainMatch(state,{...settlement,breaches:[{contractId:'kept',round:1,betrayerId:'lin-mo'}]},state.mainMatchId));
});

test('a betrayal vignette acknowledged inside a real plugin is not replayed at host settlement', async () => {
  let season=initial(1);
  const pact={id:'shown-betrayal',members:['human','lin-mo'] as [string,string],dayCreated:1,scope:'NO_ATTACK' as const,isBroken:false,plannedBetrayerIds:[],
    tactical:{proposalId:'shown',type:'auction_yield' as const,roundsCovered:1}};
  season={...season,contracts:[pact],mainSchedule:['blindAuction','minorityGame','blindAuction','minorityGame','blindAuction']};
  season=enterMainMatch(season,createSeededRng(1));
  let game=createAuction({players:season.players,contracts:season.contracts,relationships:season.relationships,socialSignals:[],
    day:1,matchId:season.mainMatchId,allowExpandedPlayers:true,m2Enabled:true});
  for(let round=1;round<=5;round++) {
    game=prepareAuctionBids(declareAuctionInterest(game,'human',true),createSeededRng(round));
    game={...game,declarations:Object.fromEntries(game.players.map((player)=>[player.id,true])),
      bids:Object.fromEntries(game.players.map((player)=>[player.id,round===1&&player.isHuman?4:0])),status:'AWAITING_REVEAL'};
    game=resolveAuctionRound(game);
    if(round<5) game=nextAuctionRound(game);
  }
  assert.equal(game.status,'FINISHED'); assert.ok(game.breaches.length);
  useSeasonStore.setState({season,hasRun:true,saveRevision:1});
  const epoch=useSeasonStore.getState().loadEpoch;
  const checkpoint={pluginId:'blindAuction',matchId:season.mainMatchId,state:game,rngStep:0,profileDelta:{},
    ui:{tableSignals:{used:0,feedback:[],highlight:revealedBetrayalLines(game,game.breaches)}}};
  useSeasonStore.getState().checkpointRuntime(checkpoint,epoch);
  useSeasonStore.getState().checkpointRuntime({...checkpoint,ui:{tableSignals:{used:0,feedback:[],highlight:[]}}},epoch);
  useSeasonStore.getState().completeMain(getAuctionResult(game),season.sessionId,season.mainMatchId); await flush();
  const next=useSeasonStore.getState();
  assert.equal(next.error,null); assert.equal(next.season.phase,'ELIMINATION_PICK');
  assert.equal(next.season.m2!.storyQueue!.filter((event)=>event.kind==='betrayal').length,0);
  assert.ok(next.season.m2!.seenStoryIds!.includes(`${season.sessionId}:story:betrayal:${pact.id}`));
  assert.equal(useSaveStore.getState().slots.autosave!.meta.phase,'ELIMINATION_PICK');
});
