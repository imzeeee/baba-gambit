import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import {GAME_CATALOGUE} from '../src/v40/catalog';
import {TOOLTIP_GAMES_A,TOOLTIP_COVERAGE_A} from '../src/data/tooltips/gamesA';
import {BUCKSHOT_ITEMS,ITEM_NAMES} from '../src/minigames/buckshotRoulette/engine';

test('first thirty games have separate public mechanism inventories and real annotated views',()=>{
  assert.deepEqual(TOOLTIP_COVERAGE_A.map(row=>row.gameId),GAME_CATALOGUE.slice(0,30).map(game=>game.id));
  const catalogue:Record<string,{title:string;tag:string;effect:string;tip?:string}>=TOOLTIP_GAMES_A;
  assert.ok(Object.keys(catalogue).length>=175);
  for(const row of TOOLTIP_COVERAGE_A){
    assert.ok(row.tooltipKeys.length>=3,row.gameId);
    assert.equal(new Set(row.tooltipKeys).size,row.tooltipKeys.length);
    const sources=row.sourceFiles.map(file=>readFileSync(file,'utf8'));
    for(const key of row.tooltipKeys){const explanation=catalogue[key];assert.ok(explanation?.title&&explanation.tag&&explanation.effect,key);}
    assert.ok(sources.some(source=>source.includes(`"${row.gameId}.`)||source.includes(`\`${row.gameId}.`)),row.gameId);
  }
});

test('all nine public buckshot items expose distinct accurate explanations and disabled reasons',()=>{
  const catalogue:Record<string,{title:string;tag:string;effect:string;tip?:string}>=TOOLTIP_GAMES_A;
  for(const item of BUCKSHOT_ITEMS){const definition=catalogue[`buckshotRoulette.${item}`];assert.equal(definition?.title,ITEM_NAMES[item]);assert.ok(definition?.effect);assert.ok(definition?.tip);}
  assert.match(catalogue['buckshotRoulette.PHONE']!.tip!,/至少还剩两发/);
  assert.match(catalogue['buckshotRoulette.SAW']!.tip!,/自射实弹同样扣2/);
  assert.match(catalogue['buckshotRoulette.MEDICINE']!.effect,/一半概率/);
  const source=readFileSync('src/minigames/buckshotRoulette/View.tsx','utf8');
  assert.match(source,/unavailable=\{itemUnavailable\(item\)\}/);
  assert.match(source,/电量已满4格/);assert.match(source,/余弹不足两发/);assert.match(source,/不能连续上铐/);
  assert.match(source,/data-game-tooltip=\{`buckshotRoulette\.\$\{item\}`\}/);
});

test('new A-view tooltip markup is parseable and never stacks a native title on an annotated DOM trigger',()=>{
  const files=new Set(TOOLTIP_COVERAGE_A.flatMap(row=>row.sourceFiles));
  let anchors=0;
  for(const file of files){
    const source=readFileSync(file,'utf8'),ast=ts.createSourceFile(file,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
    assert.equal((ast as ts.SourceFile&{parseDiagnostics:readonly ts.Diagnostic[]}).parseDiagnostics.length,0,file);
    function visit(node:ts.Node){
      if(ts.isJsxOpeningElement(node)||ts.isJsxSelfClosingElement(node)){
        const attributes=node.attributes.properties,tag=node.tagName.getText(ast);
        if(attributes.some(a=>a.name?.getText(ast)==='data-game-tooltip')){
          anchors++;
          assert.ok(!attributes.some(a=>a.name?.getText(ast)==='title'),`${file}: ${tag}`);
          const key=attributes.find(a=>a.name?.getText(ast)==='data-game-tooltip')?.getText(ast)??'';
          assert.doesNotMatch(key,/chamber\[|bids\[|infected\[|hiddenLots|secretCode|opponentHand/);
        }
        if(tag==='GameTooltip'){
          anchors++;
          const key=attributes.find(a=>a.name?.getText(ast)==='tooltip')?.getText(ast)??'';
          assert.doesNotMatch(key,/chamber\[|bids\[|infected\[|hiddenLots|secretCode|opponentHand/);
        }
      }
      ts.forEachChild(node,visit);
    }
    visit(ast);
  }
  assert.ok(anchors>=170,`only ${anchors} anchors`);
});

test('public mechanic descriptions retain important information boundaries and do not import runtime states',()=>{
  const definitions=JSON.stringify(TOOLTIP_GAMES_A);
  assert.match(TOOLTIP_GAMES_A['lifetimeAuction.bid'].tip,/对手出价和余额保持封存/);
  assert.match(TOOLTIP_GAMES_A['liarsDeck.burn'].tip,/不展示他人剩余暗手/);
  assert.match(TOOLTIP_GAMES_A['indianPoker.parity'].effect,/自己当前盲牌的奇偶/);
  assert.match(TOOLTIP_GAMES_A['onePoker.peek'].tip,/不公开精确点数/);
  assert.match(TOOLTIP_GAMES_A['doubleSidedPoker.double'].effect,/均须严格大于对方所选对决面/);
  assert.doesNotMatch(definitions,/本轮真实暗牌是|对手密码为|下一发必定/);
  const source=readFileSync('src/data/tooltips/gamesA.ts','utf8');
  assert.doesNotMatch(source,/^import\b/m);
});
