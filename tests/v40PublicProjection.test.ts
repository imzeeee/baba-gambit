import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import {createSeasonPlayers} from '../src/data/npcs';
import {createRelationshipMatrix} from '../src/ai/relationships';
import {createAuction,resolveAuctionRound} from '../src/minigames/blindAuction/engine';
import {createFormulaRush,formulaHand as engineHand} from '../src/minigames/formulaRush/engine';
import {cipherFeedbackHidden as engineCipherMask} from '../src/minigames/dualCipher/engine';
import {flipScores as engineFlipScores} from '../src/minigames/nineGridFlip/engine';
import {shogiDestinations as engineDestinations,isSafeShogiTry as engineTry} from '../src/minigames/twelveShogi/engine';
import {createSeededRng} from '../src/utils/rng';
import {buildAuctionDashboard,buildFormulaDashboard} from '../src/v3/mainAdapters';
import {formulaHand,cipherFeedbackHidden,flipScores} from '../src/v40/publicHelpers/cardFacts';
import {shogiDestinations,isSafeShogiTry} from '../src/v40/publicHelpers/shogiGeometry';

function context(){const players=createSeasonPlayers();return {players,contracts:[],relationships:createRelationshipMatrix(players),socialSignals:[],day:1,matchId:'public-leaf',rngSeed:19,difficulty:'pro' as const};}
function forbid(object:object,key:string){Object.defineProperty(object,key,{configurable:true,get(){throw new Error(`Private ${key} must not be read`);}});}
function runtimeSpecifiers(path:string):string[]{
  const source=ts.createSourceFile(path,readFileSync(new URL(`../src/${path}`,import.meta.url),'utf8'),ts.ScriptTarget.Latest,true);
  return source.statements.flatMap(node=>{
    if(ts.isImportDeclaration(node)&&!node.importClause?.isTypeOnly){
      const clause=node.importClause,binding=clause?.namedBindings;
      if(!clause||clause.name||!binding||!ts.isNamedImports(binding)||binding.elements.some(entry=>!entry.isTypeOnly))return [(node.moduleSpecifier as ts.StringLiteral).text];
    }
    if(ts.isExportDeclaration(node)&&!node.isTypeOnly&&node.moduleSpecifier)return [(node.moduleSpecifier as ts.StringLiteral).text];
    return [];
  });
}

test('dashboard adapters never eagerly import a non-P0 game engine',()=>{
  for(const file of ['v3/mainAdapters.ts','v3/deathAdapters.ts','v3/strategicAdapters.ts']){
    const engineImports=runtimeSpecifiers(file).filter(path=>path.includes('/engine'));
    assert.deepEqual(engineImports,file.includes('deathAdapters')?['../minigames/blackAndWhite/engine']:[],file);
  }
  for(const file of ['cardFacts.ts','auctionLots.ts','shogiGeometry.ts'])assert.deepEqual(runtimeSpecifiers(`v40/publicHelpers/${file}`),[],file);
});

test('rule engines and public adapters share the exact extracted helpers rather than copied rules',()=>{
  assert.equal(engineHand,formulaHand);assert.equal(engineCipherMask,cipherFeedbackHidden);assert.equal(engineFlipScores,flipScores);
  assert.equal(engineDestinations,shogiDestinations);assert.equal(engineTry,isSafeShogiTry);
});

test('auction chart reads settled values without touching the private lot schedule or any clue',()=>{
  const initial=createAuction(context()),settled=resolveAuctionRound({...initial,status:'AWAITING_REVEAL',bids:Object.fromEntries(initial.players.map((p,i)=>[p.id,i+1]))});
  const expected=buildAuctionDashboard(settled);
  forbid(initial,'hiddenLots');forbid(settled,'hiddenLots');
  assert.ok(buildAuctionDashboard(initial).lots.every(lot=>lot.points===null));
  assert.deepEqual(buildAuctionDashboard(settled),expected);
  assert.equal(expected.lots[0]!.points,settled.history[0]!.trueValue);
  assert.ok(expected.lots.slice(1).every(lot=>lot.points===null));
});

test('formula hand projection reads only the viewer hand and its own ultimate',()=>{
  const s=createFormulaRush(context(),createSeededRng(19)),human=s.players.find(p=>p.isHuman)!.id,expected=buildFormulaDashboard(s,human);
  for(const p of s.players.filter(p=>p.id!==human)){forbid(s.hands,p.id);forbid(s.ultimates,p.id);}
  assert.deepEqual(buildFormulaDashboard(s,human),expected);
});
