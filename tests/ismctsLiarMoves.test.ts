import assert from 'node:assert/strict';
import test from 'node:test';
import {liarIsmctsAdapter} from '../src/ai/ismcts/games/liarsDeck';
import {searchIsmcts} from '../src/ai/ismcts/search';
import {createRelationshipMatrix} from '../src/ai/relationships';
import {createV2SeasonPlayers} from '../src/data/npcs';
import {buildLiarObservation,createLiarsDeck,playLiarCards} from '../src/minigames/liarsDeck/engine';
import {createSeededRng} from '../src/utils/rng';

for (const count of [4,5,6]) {
  test(`Liars Deck · ${count} seats · legal move reuse matches full enumeration in every sampled world`,()=>{
    const players=createV2SeasonPlayers(8,createSeededRng(21)).slice(0,count);
    const initial=createLiarsDeck({
      players,relationships:createRelationshipMatrix(players),contracts:[],socialSignals:[],
      day:1,matchId:'move-reuse',rngSeed:414,difficulty:'god',
    });
    const next=playLiarCards(initial,initial.turn,[initial.hands[initial.turn]![0]!.id]);
    for(const state of [initial,next]){
      const obs=buildLiarObservation(state,state.turn);
      const rootMoves=new Set<string>();
      for(let i=0;i<12;i++){
        const world=liarIsmctsAdapter.determinize(obs,createSeededRng(i));
        const keys=liarIsmctsAdapter.getLegalActions(world,state.turn).map(liarIsmctsAdapter.actionKey);
        assert.equal(new Set(keys).size,keys.length);
        rootMoves.add(JSON.stringify(keys));
      }
      assert.equal(rootMoves.size,1);
      const opts=()=>({actorId:state.turn,rng:createSeededRng(99),difficulty:'god' as const,collectWorlds:true});
      const exhaustive={...liarIsmctsAdapter};
      delete exhaustive.fixedRootLegalSet;
      delete exhaustive.uniqueLegalActions;
      assert.deepEqual(searchIsmcts(obs,liarIsmctsAdapter,opts()),searchIsmcts(obs,exhaustive,opts()));
    }
  });
}
