import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ensureGameDocumentation,getQuickLookCard,getRulebookDefinition,isKnownReadingGame,isKnownRuleClause} from '../src/v40/reading';
import {HISTORICAL_CLAUSE_COUNTS} from '../src/v40/docs/clauseIndex';
import {readBookState} from '../src/v3/intrigue/rulebook';
import {readLoopholeProgress} from '../src/v3/intrigue/records';
import {readQuickLookPreferences,shouldShowQuickLook} from '../src/v31/quicklook';

test('cold reading facade knows saved identities without loading any complete rule or quicklook',()=>{
  assert.equal(Object.keys(HISTORICAL_CLAUSE_COUNTS).length,60);
  for(const [id,count]of Object.entries(HISTORICAL_CLAUSE_COUNTS)){
    assert.equal(isKnownReadingGame(id),true,id);assert.equal(isKnownRuleClause(`${id}:clause-${count}`),true,id);
    assert.equal(isKnownRuleClause(`${id}:clause-${count+1}`),false,id);assert.equal(getQuickLookCard(id),undefined,id);assert.equal(getRulebookDefinition(id),undefined,id);
    assert.equal(shouldShowQuickLook(undefined,id,'cold-run'),true,id);
  }
  assert.equal(isKnownReadingGame('foreign-hidden-state'),false);
  assert.equal(isKnownRuleClause('blindAuction:clause-01'),false);
});

test('cold hydration preserves all 36 clause marks, heavy collection and all quicklook receipts',()=>{
  const ids=Object.keys(HISTORICAL_CLAUSE_COUNTS),marks=ids.map(id=>`${id}:clause-1`);
  assert.deepEqual(readBookState({marks:[...marks,'fake:clause-1'],clues:['heavyThirteen','fake']}),{version:1,marks,clues:['heavyThirteen']});
  const record={gameId:'heavyThirteen',firstDay:2,firstMatchId:'old-match',benefit:3,successes:1};
  const progress=readLoopholeProgress({entries:{heavyThirteen:record},processedIds:['heavyThirteen:old-match']});
  assert.deepEqual(progress.entries.heavyThirteen,record);assert.deepEqual(progress.processedIds,['heavyThirteen:old-match']);
  const receipts=ids.map(id=>`old-run\u0000${id}`);assert.deepEqual(readQuickLookPreferences({seen:receipts}).seen,receipts);
});

test('one requested page loads only its authored diagrams and preserves the exact historical wording',async()=>{
  const pending=ensureGameDocumentation('blindAuction');assert.equal(ensureGameDocumentation('blindAuction'),pending);await pending;
  assert.equal(getRulebookDefinition('blindAuction')!.clauses.length,6);assert.equal(getQuickLookCard('blindAuction')!.steps.length,3);
  assert.equal(getRulebookDefinition('minorityGame'),undefined);assert.equal(getQuickLookCard('minorityGame'),undefined);
  await ensureGameDocumentation('not-registered');assert.equal(getRulebookDefinition('not-registered'),undefined);
  const oldBooks=await import('../src/v3/intrigue/rulebookData'),oldCards=await import('../src/v31/quicklookData');
  for(const book of oldBooks.RULEBOOKS){await ensureGameDocumentation(book.gameId);assert.deepEqual(getRulebookDefinition(book.gameId),book);assert.deepEqual(getQuickLookCard(book.gameId),oldCards.getQuickLookCard(book.gameId));}
});

test('application readers use the light facade while synchronous archives stay opt-in',()=>{
  const readers=['v3/intrigue/rulebook.ts','v3/intrigue/records.ts','v3/intrigue/RulebookPanel.tsx','v3/intrigue/LoopholeCollection.tsx','v31/QuickLookPanel.tsx','v31/quicklook.ts','v40/RulesLibrary.tsx','store/useSeasonStore.ts'];
  for(const path of readers){const source=readFileSync(new URL(`../src/${path}`,import.meta.url),'utf8');assert.doesNotMatch(source,/from ['"][^'"]*(?:rulebookData|quicklookData)['"]/);}
  const source=readFileSync(new URL('../src/v40/reading.ts',import.meta.url),'utf8');
  assert.doesNotMatch(source,/import\s+\{[^}]+\}\s+from ['"]\.\/docs\/(?!clauseIndex|loopholeIndex)/);
});

test('M3 all40 authored rulebooks and quicklooks load on demand with stable clause identities',async()=>{
  await import('../src/v40/bootstrap');
  const {GAME_CATALOGUE}=await import('../src/v40/catalog');
  const {ensureGameRuntime}=await import('../src/v40/registry');
  const {quickLookCopyLength}=await import('../src/v31/quicklookData');
  assert.equal(GAME_CATALOGUE.length,60);
  assert.equal(GAME_CATALOGUE.filter(g=>g.kind==='main').length,30);
  assert.equal(GAME_CATALOGUE.filter(g=>g.kind==='knockout').length,30);
  for(const game of GAME_CATALOGUE){
    await ensureGameRuntime(game.id);await ensureGameDocumentation(game.id);
    const book=getRulebookDefinition(game.id),card=getQuickLookCard(game.id);
    assert.ok(book,`${game.id} book`);assert.ok(card,`${game.id} quicklook`);
    assert.equal(book.gameId,game.id);assert.equal(book.clauses.length,HISTORICAL_CLAUSE_COUNTS[game.id],`${game.id} historical count`);
    assert.equal(book.kind,game.kind==='main'?'main':'death');
    for(const [i,clause]of book.clauses.entries()){
      assert.equal(clause.id,`${game.id}:clause-${i+1}`);assert.ok(clause.text.trim().length>=10,clause.id);assert.equal(isKnownRuleClause(clause.id),true);
    }
    assert.equal(card.gameId,game.id);assert.equal(card.steps.length,3);assert.deepEqual(card.steps.map(step=>step.icon),['①','②','③']);
    const length=quickLookCopyLength(card);assert.ok(length>=60&&length<=80,`${game.id}: ${length} characters`);
    assert.ok(card.goal.trim()&&card.example.left.trim()&&card.example.right.trim()&&card.example.outcome.trim());
  }
});


