import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import {GAME_CATALOGUE} from '../src/v40/catalog';
import {TOOLTIP_GAMES_B,TOOLTIP_COVERAGE_B} from '../src/data/tooltips/gamesB';

test('the second inventory covers exactly the final thirty registered games',()=>{
 assert.deepEqual(TOOLTIP_COVERAGE_B.map(row=>row.gameId).sort(),GAME_CATALOGUE.slice(30).map(row=>row.id).sort());
 assert.equal(new Set(TOOLTIP_COVERAGE_B.map(row=>row.gameId)).size,30);
});

for(const row of TOOLTIP_COVERAGE_B){
 test(`${row.gameId}: every inventoried special mechanism has a real public UI trigger`,()=>{
  const source=readFileSync(row.sourceFiles[0]!, 'utf8');
  assert.ok(row.tooltipKeys.length>=4);
  for(const key of row.tooltipKeys){
   const entry=TOOLTIP_GAMES_B[key]!;
   assert.ok(entry.title.trim()&&entry.tag.trim()&&entry.effect.length>=10,key);
   const suffix=key.slice(row.gameId.length+1),family=suffix.includes('.')?suffix.slice(0,suffix.indexOf('.')):null;
   assert.ok(source.includes(key)||(family&&source.includes(`${row.gameId}.${family}.\${`)),`${key} is not bound`);
  }
  const tree=ts.createSourceFile(row.sourceFiles[0]!,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
  assert.equal((tree as ts.SourceFile&{parseDiagnostics:readonly ts.Diagnostic[]}).parseDiagnostics.length,0,row.gameId);
  const walk=(node:ts.Node)=>{
   if(ts.isJsxElement(node)&&node.openingElement.tagName.getText(tree)==='GameTooltip'){
    const children=node.children.filter(child=>!ts.isJsxText(child)||child.text.trim());
    assert.equal(children.length,1,`${row.gameId}: an unavailable control must have its own trigger anchor`);
    assert.ok(ts.isJsxElement(children[0]!)||ts.isJsxSelfClosingElement(children[0]!),row.gameId);
    assert.ok(node.openingElement.attributes.properties.some(attr=>ts.isJsxAttribute(attr)&&attr.name.getText(tree)==='unavailable'),row.gameId);
   }
   if(ts.isJsxOpeningElement(node)||ts.isJsxSelfClosingElement(node)){
    const attrs=node.attributes.properties.filter(ts.isJsxAttribute);
    if(attrs.some(attr=>attr.name.getText(tree)==='data-game-tooltip'))assert.ok(!attrs.some(attr=>attr.name.getText(tree)==='title'),`${row.gameId}: conflicting native title`);
   }
   ts.forEachChild(node,walk);
  };walk(tree);
 });
}

test('fruit due diligence explains a legal price band rather than a private exact quote',()=>{
 const e=TOOLTIP_GAMES_B['fruitStand.peek']!;
 assert.match(e.effect,/区间/);assert.match(e.tip!,/1000.*2000.*3000.*4000.*5000/);assert.match(e.tip!,/不显示精确/);
 assert.match(TOOLTIP_GAMES_B['fruitStand.change']!.tip!,/各自独立一次/);
});
test('bingo coins are paid only by winning bidders and its scout discloses no individual wallet',()=>{
 assert.match(TOOLTIP_GAMES_B['auctionBingo.coin']!.effect,/只有中标.*败标原样取回/);
 assert.match(TOOLTIP_GAMES_B['auctionBingo.bid']!.effect,/同价优先少枚数/);
 assert.match(TOOLTIP_GAMES_B['auctionBingo.peek']!.effect,/正数标人数.*平均剩余币值/);
 assert.match(TOOLTIP_GAMES_B['auctionBingo.peek']!.tip!,/不显示任何单人的/);
});
test('public chamber and deduction tooltips never assert hidden chamber, jar, bead or budget values',()=>{
 for(const key of ['pointRoulette.chamber','roulette24.chamber','gradation.range','dotty.range','blackWhite2.lamps']){
  const e=TOOLTIP_GAMES_B[key]!;assert.equal(typeof e.effect,'string');assert.ok(Object.keys(e).every(key=>['title','tag','effect','tip'].includes(key)));
 }
 const source=readFileSync('src/data/tooltips/gamesB.ts','utf8');
 assert.doesNotMatch(source,/from\s*['"]|runtime\.state|Math\.random|hiddenState|opponent\.hand|chamber\[/);
 assert.match(TOOLTIP_GAMES_B['roulette24.chamber']!.tip!,/越过.*不能当作空弹/);
 assert.match(TOOLTIP_GAMES_B['dotty.range']!.tip!,/塔顶报数不进入/);
});
test('air poker explains survival and future-combination protection without claiming actual opponent cards',()=>{
 assert.match(TOOLTIP_GAMES_B['airPoker.oxygen']!.tip!,/归零立即窒息/);
 assert.match(TOOLTIP_GAMES_B['airPoker.card']!.effect,/所有剩余金属.*不重叠可解组合/);
 assert.match(TOOLTIP_GAMES_B['airPoker.peek']!.tip!,/不是其实际五牌/);
});
test('unavailable roulette fees, dotty tower limits and air scout each have specific public reasons',()=>{
 const roulette=readFileSync('src/minigames/roulette24/View.tsx','utf8');
 assert.match(roulette,/当前跳过罚金\$\{view\.cost\}筹码；本人余额不足/);
 assert.match(roulette,/当前格已经查询过/);
 const dotty=readFileSync('src/minigames/dotty/View.tsx','utf8');assert.match(dotty,/本局塔顶越权已使用，下一局恢复/);
 const air=readFileSync('src/minigames/airPoker/View.tsx','utf8');
 for(const reason of ['匹斯不足，需要1枚匹斯。','本局规则词条禁止烧匹斯。','仅限本人下注行动前查询。','本轮理论牌型已经查询，下一轮恢复。'])assert.ok(air.includes(reason));
});
