import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import '../src/v40/bootstrap';
import { seasonPixelPlacements, withColdroomFormalContext } from '../src/coldroom/formalActions';
import { readExploreState } from '../src/coldroom/exploreState';
import { ensureM2 } from '../src/m2/engine';
import { readMystery } from '../src/narrative/coldroomMystery';
import { availableTraps, minimumGiftToLead, mysterySocial, physicalEvidence } from '../src/narrative/mysterySocial';
import { JUDAS_SLIPS, trapReply, TRAP_PROMPTS } from '../src/narrative/judasRoster';
import { startColdroom } from '../src/story/campaign';
import { useSeasonStore } from '../src/store/useSeasonStore';
import { publicRelationshipReadout } from '../src/v34m2/publicPacts';
import MysterySocialPanel from '../src/narrative/MysterySocialPanel';
import { createConfiguredSeason } from '../src/season/engine';
import type { PersonalityVector, PieceItem } from '../src/types/game';
import type { SeasonState } from '../src/types/season';
import { createSeasonConfig, type SeasonMode } from '../src/v2/types';

const coin: PieceItem = { id: 'proof-coin', source: 'MAIN_MATCH', isFlipped: true, glyphId: 'C', rotation: 180 };
test('social receipt rounds the display without modifying fractional relationship state',()=>{
  const {s,id}=meeting();
  const edge=s.relationships[id]!.human!;
  edge.trust=31.400000000000006;
  assert.equal(publicRelationshipReadout(s.relationships,[],id).trust,31.4);
  assert.equal(edge.trust,31.400000000000006);
});
function meeting(traits: Partial<PersonalityVector> = {}, mode: SeasonMode = 'grand_5d') {
  const base = ensureM2(createConfiguredSeason('mystery-social', createSeasonConfig(mode, 'pro', 51)));
  const id = base.players.find(p => !p.isHuman)!.id;
  const s: SeasonState = {
    ...base, coldroom: true, mystery: readMystery({ evidence: ['scale'], keys: ['KEY_PRICE'] }),
    m2: { ...base.m2!, currentRoomId: base.m2!.locations[id] },
    players: base.players.map(p => p.isHuman ? { ...p, pieces: [coin] } :
      p.id === id ? { ...p, personality: { logic: .5, loyalty: .9, vengeance: .3, risk: .2, ...traits } } : p),
  };
  return { s, id };
}

for (const mode of ['grand_5d', 'compact_3d'] as const) {
  test(mode + ' · a loyal witness signs a real intel pact once and learns the truth', () => {
    const { s, id } = meeting({}, mode);
    const old = structuredClone(s);
    const next = mysterySocial(s, id, 'show');
    assert.deepEqual(s, old);
    assert.equal(next.rngStep, s.rngStep);
    assert.equal(next.actionPoints, s.actionPoints - 1);
    assert.equal(next.m2!.interactionCount, s.m2!.interactionCount + 1);
    assert.equal(next.mystery?.sharedWith, id);
    assert.deepEqual(next.mystery?.shownTo, [id]);
    assert.deepEqual(next.mystery?.evidence, ['scale']);
    const pact = next.contracts.at(-1)!;
    assert.equal(pact.scope, 'SHARE_INFO');
    assert.equal(pact.dayCreated, next.day);
    assert.ok(next.relationships[id].human.contractIds.includes(pact.id));
    assert.ok(next.relationships.human[id].contractIds.includes(pact.id));
    assert.equal(next.players.find(p => p.id === id)!.memory.trustTowardPlayer, 16);
    assert.equal(mysterySocial(next, id, 'show'), next);
  });

  test(mode + ' · transfer preserves the actual glyph, updates price, cannot be repeated after save', () => {
    const { s, id } = meeting({}, mode);
    const before = structuredClone(s);
    const next = mysterySocial(s, id, 'gift');
    assert.deepEqual(s, before);
    assert.equal(next.players.find(p => p.isHuman)?.pieces.length, 0);
    assert.deepEqual(next.players.find(p => p.id === id)?.pieces, [coin]);
    assert.equal(next.actionPoints, s.actionPoints - 1);
    assert.equal(next.relationships[id].human.trust, 10);
    assert.match(next.log.at(-1)!, /身价升至 1.*后厨/);
    const loaded = { ...next, players: s.players, mystery: readMystery(JSON.parse(JSON.stringify(next.mystery))) };
    assert.deepEqual(loaded.mystery.giftedTo, [id]);
    assert.equal(mysterySocial(loaded, id, 'gift'), loaded);
  });
}

test('a vindictive witness takes the photo as a threat while an analytical one will cross-check', () => {
  const { s, id } = meeting({ vengeance: 1 });
  s.mystery = readMystery({ evidence: ['photo'] });
  const angry = mysterySocial(s, id, 'show');
  assert.equal(angry.mystery?.sharedWith, undefined);
  assert.equal(angry.relationships[id].human.grudge, 16);
  assert.equal(angry.players.find(p => p.id === id)?.memory.grudgeByTarget.human, 16);
  const { s: careful } = meeting({ loyalty: .3, logic: .9 });
  const checked = mysterySocial(careful, id, 'show');
  assert.equal(checked.relationships[id].human.trust, 9);
  assert.equal(checked.mystery?.sharedWith, undefined);
  assert.equal(mysterySocial(careful, id, 'gift').relationships[id].human.grudge, 8);
});

test('sharing with an existing ally never duplicates or inspects hidden pact intentions', () => {
  const { s, id } = meeting({ loyalty: .2 });
  s.contracts.push({ id: 'pact', members: ['human', id], dayCreated: s.day, isBroken: false,
    scope: 'NO_ATTACK', plannedBetrayerIds: [id] });
  const shared = mysterySocial(s, id, 'show');
  assert.equal(shared.contracts, s.contracts);
  assert.equal(shared.mystery?.sharedWith, id);
  const pact = s.contracts.at(-1)!;
  const honest = mysterySocial({ ...s, contracts: [{ ...pact, plannedBetrayerIds: [] }] }, id, 'show');
  assert.deepEqual(shared.log, honest.log);
  assert.deepEqual(shared.mystery, honest.mystery);
  assert.equal(mysterySocial({ ...s, contracts: [{ ...pact, isBroken: true }] }, id, 'show').mystery?.sharedWith, undefined);
});

test('formal guards reject unavailable actions without modifying any season state', () => {
  const { s, id } = meeting();
  for (const invalid of [
    { ...s, mystery: undefined }, { ...s, mystery: readMystery() }, { ...s, actionPoints: 0 },
    { ...s, phase: 'NIGHT_SHIFT' }, { ...s, config: { ...s.config!, playMode: 'pure' } },
    { ...s, players: s.players.map(p => p.id === id ? { ...p, isAlive: false } : p) },
    { ...s, m2: { ...s.m2!, pendingNegotiationId: 'unresolved' } },
    { ...s, m2: { ...s.m2!, locations: {} } },
  ] satisfies SeasonState[]) {
    for (const action of ['gift', 'show'] as const) assert.equal(mysterySocial(invalid, id, action), invalid);
  }
  const broke = { ...s, players: s.players.map(p => ({ ...p, pieces: [] })) };
  assert.equal(mysterySocial(broke, id, 'gift'), broke);
  assert.equal(mysterySocial(s, 'human', 'gift'), s);
});

test('pixel conversations project a nearby witness only for the duration of the action', () => {
  const { s, id } = meeting();
  const { roomId, position } = seasonPixelPlacements(s).find(p => p.id === id)!;
  s.exploration = { ...readExploreState(undefined, s.sessionId), pixel: { roomId, position } };
  const next = withColdroomFormalContext(s, id, context => mysterySocial(context, id, 'gift'));
  assert.equal(next.actionPoints, s.actionPoints - 1);
  assert.equal(next.m2?.currentRoomId, s.m2?.currentRoomId);
  assert.deepEqual(next.m2?.locations, s.m2?.locations);
  assert.deepEqual(next.mystery?.giftedTo, [id]);
});

test('both formal views only expose unlocked actions, their costs and the transaction receipt', () => {
  const { s, id } = meeting();
  for (const roam of [true, false]) {
    const render = (season: SeasonState) => renderToStaticMarkup(createElement(MysterySocialPanel, { season, targetId: id, roam }));
    assert.equal(render({ ...s, mystery: undefined }), '');
    assert.equal(render({ ...s, mystery: readMystery() }), '');
    assert.match(render(s), /亮出证物 · 1 AP/);
    assert.match(render(s), /场外转赠匹斯 · 1 AP \/ ◇1/);
    assert.match(render(mysterySocial(s, id, 'show')), /签下今日情报同盟/);
    assert.match(render(mysterySocial(s, id, 'gift')), /已转赠/);
  }
});

function withTraps(mode:SeasonMode,seed=1) {
  const base=ensureM2(startColdroom(createConfiguredSeason('m2-traps',createSeasonConfig(mode,'pro',seed))));
  const clues=['egg_rule_poster','egg_box_mirror','egg_wall_scratches'] as const;
  const npc=base.judas!.judasId!;
  const s:SeasonState={...base, m2:{...base.m2!,currentRoomId:base.m2!.locations[npc]},
    mystery:readMystery({seen:[...clues],revisited:[...clues],evidence:['scale']})};
  return {s,npc};
}

test('M2 · blue menu must actually be collected before showing it, even after a new price slip arrives',()=>{
  const {s,id}=meeting();
  const menu=readMystery({keys:['KEY_MENU'],seen:['egg_torn_menu']});
  const empty={...s,mystery:menu};
  assert.deepEqual(physicalEvidence(empty),[]);
  assert.equal(mysterySocial(empty,id,'show'),empty);
  const obtained={...s,mystery:readMystery({...menu,revisited:['egg_torn_menu']})};
  assert.deepEqual(physicalEvidence(obtained),['蓝色复写点菜单']);
  const refreshed={...obtained,mystery:readMystery({...obtained.mystery,revisited:[],keys:['KEY_MENU','KEY_PRICE']})};
  assert.deepEqual(physicalEvidence(refreshed),['蓝色复写点菜单']);
  const next=mysterySocial(refreshed,id,'show');
  assert.equal(next.actionPoints,s.actionPoints-1);
  assert.equal(next.mystery!.sharedWith,id);
});

for (const mode of ['grand_5d','compact_3d'] as const) {
  test(mode+' · all eight suspects × three traps use the same one-AP public interview, with no identity hint before asking',()=>{
    const covered=new Set<string>();
    for(let seed=0;seed<200&&covered.size<8;seed++) {
      const {s,npc}=withTraps(mode,seed);
      if(covered.has(npc)) continue;
      covered.add(npc);
      assert.deepEqual(availableTraps(s),['A','B','C']);
      const render=(season:SeasonState)=>renderToStaticMarkup(createElement(MysterySocialPanel,{season,targetId:npc}));
      const decoy=s.players.find(p=>!p.isHuman&&p.id!==npc)!.id;
      const innocent={...s,judas:{...s.judas!,judasId:decoy}};
      assert.equal(render(s),render(innocent));
      const html=render(s);
      assert.doesNotMatch(html,/冷猪油|锈插销|赛前两小时/);
      for(const trap of availableTraps(s)) {
        const action={kind:'trap' as const,trap};
        assert.ok(html.includes(TRAP_PROMPTS[trap]));
        const answer=mysterySocial(s,npc,action);
        assert.equal(answer.actionPoints,s.actionPoints-1);
        assert.equal(answer.m2!.interactionCount,s.m2!.interactionCount+1);
        assert.equal(answer.rngStep,s.rngStep);
        assert.equal(answer.mystery!.testimonyUnread,true);
        assert.equal(answer.judas!.statements[0].mark,'?');
        assert.equal(answer.judas!.statements[0].quote,JUDAS_SLIPS[npc]![trap]);
        assert.ok(render(answer).includes(JUDAS_SLIPS[npc]![trap]));
        assert.equal(mysterySocial(answer,npc,action),answer);
        const normal=mysterySocial(innocent,npc,action);
        assert.equal(normal.judas!.statements[0].mark,'');
        assert.equal(normal.judas!.statements[0].quote,trapReply(npc,trap,false));
      }
    }
    assert.equal(covered.size,8);
  });
  test(mode+' · transfer several pieces once, accounting for both sides of the race to lead',()=>{
    const {s,id}=meeting({},mode);
    const pieces=Array.from({length:8},(_,i)=>({...coin,id:'offer'+i}));
    s.players=s.players.map(p=>({...p,pieces:p.isHuman?pieces:[]}));
    assert.equal(minimumGiftToLead(s,id),5);
    const other=s.players.find(p=>!p.isHuman&&p.id!==id)!;
    other.pieces=Array.from({length:6},(_,i)=>({...coin,id:'other'+i}));
    assert.equal(minimumGiftToLead(s,id),7);
    const next=mysterySocial(s,id,{kind:'gift',amount:7});
    assert.equal(next.actionPoints,s.actionPoints-1);
    assert.deepEqual(next.players.find(p=>p.id===id)!.pieces,pieces.slice(0,7));
    assert.deepEqual(next.players.find(p=>p.isHuman)!.pieces,pieces.slice(7));
    assert.equal(next.relationships[id].human.trust,10);
    assert.match(next.log.at(-1)!,/收下 7 匹斯.*圈了号/);
    assert.equal(minimumGiftToLead(next,id),undefined);
    assert.equal(mysterySocial(next,id,{kind:'gift',amount:1}),next);
    for(const amount of [0,-1,.5,NaN,Infinity,9])assert.equal(mysterySocial(s,id,{kind:'gift',amount}),s);
  });
}

test('M2 · no dead actor, invalid interview, null case, absent evidence or different room can consume an AP',()=>{
  const {s,npc}=withTraps('grand_5d');
  const legacy={...s,judas:{...s.judas!,judasId:null}};
  const dead={...s,players:s.players.map(p=>p.id===npc?{...p,isAlive:false}:p)};
  assert.equal(renderToStaticMarkup(createElement(MysterySocialPanel,{season:dead,targetId:npc})),'');
  assert.doesNotMatch(renderToStaticMarkup(createElement(MysterySocialPanel,{season:legacy,targetId:npc})),/data-trap/);
  for(const state of [legacy,dead,{...s,actionPoints:0},{...s,mystery:readMystery()},{...s,m2:{...s.m2!,locations:{}}}]) {
    assert.equal(mysterySocial(state,npc,{kind:'trap',trap:'A'}),state);
  }
  assert.equal(mysterySocial(dead,npc,'show'),dead);
  assert.equal(mysterySocial(dead,npc,'gift'),dead);
});

test('M2 · roaming interview through the store persists once and restores the classic room context',()=>{
  const original=useSeasonStore.getState();
  const {s,npc}=withTraps('compact_3d');
  const {roomId,position}=seasonPixelPlacements(s).find(p=>p.id===npc)!;
  s.exploration={...readExploreState(undefined,s.runInstanceId??s.sessionId),pixel:{roomId,position}};
  try {
    useSeasonStore.setState({season:s,hasRun:true});
    const ask=()=>useSeasonStore.getState().mysterySocial(npc,{kind:'trap',trap:'A'},true);
    ask();
    const next=useSeasonStore.getState().season;
    assert.equal(next.actionPoints,s.actionPoints-1);
    assert.equal(next.judas!.statements[0].quote,JUDAS_SLIPS[npc]!.A);
    assert.equal(next.mystery!.testimonyUnread,true);
    assert.deepEqual(next.m2!.locations,s.m2!.locations);
    ask();
    assert.equal(useSeasonStore.getState().season,next);
  } finally {
    useSeasonStore.setState(original,true);
  }
});

test('M2 · gifting changes the public PCS order without moving anyone mid-conversation',()=>{
  for(let seed=0;seed<60;seed++){
    const {s,npc}=withTraps('grand_5d',seed);
    s.mystery=readMystery({keys:['KEY_PRICE']});
    s.players=s.players.map(p=>({...p,pieces:p.isHuman?Array.from({length:10},(_,i)=>({...coin,id:'gift-'+i})):[]}));
    const before=seasonPixelPlacements(s);
    const next=mysterySocial(s,npc,{kind:'gift',amount:5});
    assert.equal(next.actionPoints,s.actionPoints-1);
    assert.deepEqual(seasonPixelPlacements(next),before,'seed '+seed);
  }
});
