import test from 'node:test';
import assert from 'node:assert/strict';
import {createV2SeasonPlayers} from '../src/data/npcs';
import {createRelationshipMatrix} from '../src/ai/relationships';
import {createSeededRng} from '../src/utils/rng';
import {createPsyche} from '../src/v3/psychology/engine';
import {createFarmBattle,buildFarmObservation,chooseFarmCard} from '../src/minigames/farmBattle/engine';
import {createAmbidex,buildAmbidexObservation,ambidexBetrayalChance} from '../src/minigames/ambidex/engine';
const players=createV2SeasonPlayers(8,createSeededRng(5)).slice(0,6),ctx={players,contracts:[],relationships:createRelationshipMatrix(players),socialSignals:[],day:1,matchId:'panic-m4',rngSeed:500,difficulty:'pro' as const};
for(const difficulty of ['rookie','pro','god'] as const){
 test(`farm ${difficulty} aggressive collapse overrides basic scoring and conservative collapse preserves a small animal`,()=>{const s=createFarmBattle({...ctx,difficulty}),o=buildFarmObservation(s,s.players[0]!.id);o.actor.personality={...o.actor.personality,risk:.95};o.actor.psyche={...createPsyche(o.actor),panic:100};assert.equal(chooseFarmCard(o,createSeededRng(7)),'FOX');o.actor.personality={...o.actor.personality,risk:.02};assert.notEqual(chooseFarmCard(o,createSeededRng(7)),'FOX');});
 test(`AB ${difficulty} collapse has priority over rational six-point trap blockade`,()=>{const s=createAmbidex({...ctx,difficulty}),o=buildAmbidexObservation(s,s.players[2]!.id);o.bp[o.opponentId!]=6;o.actor.personality={...o.actor.personality,risk:.95};o.actor.psyche={...createPsyche(o.actor),panic:100};assert.equal(ambidexBetrayalChance(o),1);o.actor.personality={...o.actor.personality,risk:.02};assert.equal(ambidexBetrayalChance(o),0);});
}

