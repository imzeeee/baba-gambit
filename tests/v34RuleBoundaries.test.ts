import test from 'node:test';
import assert from 'node:assert/strict';
import {createV2SeasonPlayers} from '../src/data/npcs';
import {createRelationshipMatrix} from '../src/ai/relationships';
import {createSeededRng} from '../src/utils/rng';
import {createFormulaRush,prepareFormulaDraft,lockFormulaPick,formulaCurrentPicker,availableFormulaPool,canBurnFormula,burnFormulaSymbol,type FormulaRushState} from '../src/minigames/formulaRush/engine';
import {createMinorityGame,declareMinorityRound,burnGhostVote} from '../src/minigames/minorityGame/engine';
import {getModifier} from '../src/m6/modifiers';

function context(){const players=createV2SeasonPlayers(8,createSeededRng(34)).slice(0,3).map(p=>({...p,pieces:[{id:`coin-${p.id}`,source:'TRADE' as const,glyphId:'NONE' as const,isFlipped:false,rotation:0 as const}]}));return {players,relationships:createRelationshipMatrix(players),contracts:[],socialSignals:[],day:1,matchId:'m34-no-burn',rngSeed:34,difficulty:'pro' as const,allowExpandedPlayers:true,modifier:getModifier('no-burn')!};}
function drafted(){const rng=createSeededRng(34);let s:FormulaRushState=prepareFormulaDraft(createFormulaRush(context(),rng),rng);while(s.status==='CHOOSING')s=lockFormulaPick(s,formulaCurrentPicker(s)!,availableFormulaPool(s)[0]!.id,rng);return s;}

test('formula public drafting preserves the no-burn modifier inside the engine and never consumes a forbidden coin',()=>{
  const s=drafted(),before=JSON.stringify(s),card=s.hands.human!.find(c=>c.kind==='OPERATOR')!;assert.equal(canBurnFormula(s,'human'),false);assert.throws(()=>burnFormulaSymbol(s,'human',card.id,'FLIP',createSeededRng(34)));assert.equal(JSON.stringify(s),before);
});

test('five-round minority ghost ballots obey the no-burn modifier even if called outside the UI',()=>{
  const s=declareMinorityRound(createMinorityGame(context()),'A',createSeededRng(34)),before=JSON.stringify(s);assert.throws(()=>burnGhostVote(s,'human','A'),/禁止/);assert.equal(JSON.stringify(s),before);assert.deepEqual(s.ghostUsed,[]);assert.equal(s.players.find(p=>p.isHuman)!.pieces.length,1);
});
