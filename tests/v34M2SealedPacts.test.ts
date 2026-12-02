import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createV2SeasonPlayers} from '../src/data/npcs';
import {createSeededRng} from '../src/utils/rng';
import {breakContract,createRelationshipMatrix,getVisibleContracts} from '../src/ai/relationships';
import {canSendSignal,emptySignalUi,sendMatchSignal,signalAllies} from '../src/m2/matchTactics';
import {publiclyAvailablePact,publicPactStatus,publicRelationshipReadout} from '../src/v34m2/publicPacts';
import type {SecretContract} from '../src/types/social';

const players=createV2SeasonPlayers(8,createSeededRng(342)).slice(0,4);
const human=players.find(p=>p.isHuman)!,target=players.find(p=>!p.isHuman)!;
function pact(type:'time_yield'|'time_pressure'|'auction_yield'='time_yield'):SecretContract {
  return {id:'sealed',members:[human.id,target.id],scope:'NO_ATTACK',dayCreated:1,isBroken:false,plannedBetrayerIds:[],tactical:{proposalId:'sealed',type,roundsCovered:5}};
}

test('time pact public projection cannot distinguish kept from broken receipts',()=>{
  for(const type of ['time_yield','time_pressure'] as const){
    const a=pact(type),b={...a,isBroken:true};
    assert.deepEqual(getVisibleContracts([a]),getVisibleContracts([b]));
    assert.equal(publicPactStatus(getVisibleContracts([a])[0]!,[a]),'履约未核实');
    assert.equal(publicPactStatus(getVisibleContracts([b])[0]!,[b]),'履约未核实');
    assert.ok(publiclyAvailablePact(a)&&publiclyAvailablePact(b));
  }
});

test('time receipt projection never reads its private broken flag or precise relationship delta',()=>{
  const contract=pact(),relationships=createRelationshipMatrix(players);
  Object.defineProperty(contract,'isBroken',{get(){throw Error('private receipt read');}});
  Object.defineProperty(relationships[target.id]!,human.id,{get(){throw Error('private relation read');}});
  assert.equal(getVisibleContracts([contract])[0]!.isBroken,false);
  assert.equal(publicPactStatus(getVisibleContracts([contract])[0]!,[contract]),'履约未核实');
  assert.deepEqual(publicRelationshipReadout(relationships,[contract],target.id,human.id),{trust:'未核实',grudge:'未核实'});
  assert.ok(publiclyAvailablePact(contract));
});

test('sealed relationships stay unverified on later days while unaffected relations keep v1 values',()=>{
  const contract=pact(),relationships=createRelationshipMatrix(players),other=players.find(p=>p.id!==human.id&&p.id!==target.id)!;
  relationships[target.id]![human.id]!.trust=63;relationships[target.id]![human.id]!.grudge=49;
  assert.deepEqual(publicRelationshipReadout(relationships,[contract],target.id),{trust:'未核实',grudge:'未核实'});
  assert.deepEqual(publicRelationshipReadout(relationships,[contract],other.id),{trust:0,grudge:0});
  assert.deepEqual(publicRelationshipReadout(relationships,[pact('auction_yield')],target.id),{trust:63,grudge:49});
});

test('private time breach accounting remains authoritative while public rendering stays opaque',()=>{
  const contract=pact(),state={players,relationships:createRelationshipMatrix(players),contracts:[contract],day:1,actionPoints:3};
  const broken=breakContract(state,contract.id,target.id);
  assert.equal(broken.contracts[0]!.isBroken,true);
  assert.equal(broken.relationships[human.id]![target.id]!.trust,-45);
  assert.ok(broken.relationships[human.id]![target.id]!.grudge>0);
  assert.equal(publicPactStatus(getVisibleContracts(broken.contracts)[0]!,broken.contracts),'履约未核实');
  assert.equal(getVisibleContracts(broken.contracts)[0]!.isBroken,false);
});

test('a private time breach cannot remove an ally from the public tabletop signal picker',()=>{
  for(const isBroken of [false,true]){
    const state={gameId:'lifetimeAuction',m2Enabled:true,matchId:'sealed-match',day:1,round:2,players,contracts:[{...pact(),isBroken}],status:'BIDDING',bids:{}};
    assert.deepEqual(signalAllies(state).map(p=>p.id),[target.id]);
    assert.equal(canSendSignal(state,emptySignalUi()),true);
    const sent=sendMatchSignal(state,emptySignalUi(),target.id,'hold',()=>.9);
    assert.equal(sent.state.contracts[0]!.isBroken,isBroken,'a signal must not repair or overwrite private accounting');
    assert.ok(!sent.feedback.dialogueLine.includes('违约'));
  }
});

test('original auction pact status and broken ally availability remain unchanged',()=>{
  const intact=pact('auction_yield'),broken={...intact,isBroken:true};
  assert.equal(publicPactStatus(getVisibleContracts([intact])[0]!,[intact]),'生效中');
  assert.equal(publicPactStatus(getVisibleContracts([broken])[0]!,[broken]),'已违约');
  assert.equal(publiclyAvailablePact(broken),false);
  assert.equal(getVisibleContracts([broken])[0]!.isBroken,true);
});

test('all season and social relationship displays use the sealed readout and pact status boundary',()=>{
  const social=readFileSync('src/m2/SocialPhase.tsx','utf8'),season=readFileSync('src/components/social/SeasonView.tsx','utf8');
  for(const file of [social,season]){
    assert.ok(file.includes('publicRelationshipReadout(season.relationships,season.contracts,id,human.id)'));
    assert.ok(file.includes('publicPactStatus(contract,season.contracts)'));
    assert.ok(!file.includes("contract.isBroken ? '已违约'"));
  }
  assert.ok(!social.includes('season.relationships[targetId]?.[human.id]?.trust'));
  assert.ok(!season.includes('const edge=season.relationships[player.id][human.id]'));
});
