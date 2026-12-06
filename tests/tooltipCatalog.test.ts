import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import ts from 'typescript';
import {GAME_CATALOGUE} from '../src/v40/catalog';
import {TOOLTIP_CATALOG,GAME_TOOLTIP_COVERAGE,TOOLTIP_GLOBAL_COVERAGE,createTooltipCatalog,getGameTooltip} from '../src/data/tooltipCatalog';
import {BUCKSHOT_ITEMS,ITEM_NAMES} from '../src/minigames/buckshotRoulette/engine';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import GameTooltip from '../src/components/GameTooltip';

test('all sixty registered games have an explicit nonempty mechanism inventory and real UI source files',()=>{
 assert.equal(GAME_TOOLTIP_COVERAGE.length,60);assert.equal(new Set(GAME_TOOLTIP_COVERAGE.map(x=>x.gameId)).size,60);
 assert.deepEqual(GAME_TOOLTIP_COVERAGE.map(x=>x.gameId).sort(),GAME_CATALOGUE.map(x=>x.id).sort());
 for(const row of GAME_TOOLTIP_COVERAGE){assert.ok(row.tooltipKeys.length>=2,row.gameId);assert.ok(row.elements.length>=2,row.gameId);assert.ok(row.sourceFiles.length,row.gameId);for(const file of row.sourceFiles)assert.ok(existsSync(file),file);for(const key of row.tooltipKeys)assert.ok(getGameTooltip(key),key);}
});
test('every public tooltip is immutable, structured text rather than a hidden-state callback',()=>{
 assert.ok(Object.keys(TOOLTIP_CATALOG).length>200);assert.ok(Object.isFrozen(TOOLTIP_CATALOG));
 for(const[key,entry]of Object.entries(TOOLTIP_CATALOG)){assert.ok(Object.isFrozen(entry),key);for(const name of ['title','tag','effect'] as const){assert.equal(typeof entry[name],'string');assert.ok(entry[name].trim().length>0,key);}assert.ok(Object.keys(entry).every(k=>['title','tag','effect','tip'].includes(k)),key);assert.doesNotMatch(JSON.stringify(entry),/\$\{|s\.chamber|opponent\.hand|hiddenValue|secretIntent/);}
 assert.equal(getGameTooltip('__proto__'),undefined);assert.equal(getGameTooltip('missing'),undefined);
});
test('tooltip data modules cannot import engines or obtain hidden runtime values',()=>{for(const file of ['gamesA','gamesB','global','shared']){const source=readFileSync(`src/data/tooltips/${file}.ts`,'utf8');assert.doesNotMatch(source,/from\s+['"][^'"]*\/engine|runtime\.state|chamber\[|privateChecks|opponent\.hand/);}});
test('duplicate keys and missing rule copy fail catalog construction',()=>{const good={title:'手锯',tag:'局内道具',effect:'下一发实弹伤害加倍。'};assert.throws(()=>createTooltipCatalog([{x:good},{x:good}]),/重复/);assert.throws(()=>createTooltipCatalog([{x:{...good,effect:' '}}]),/缺少/);});
test('all nine buckshot tools have individual effect descriptions, including medicine risk and full-health smoke restriction',()=>{
 const entries=Object.values(TOOLTIP_CATALOG);for(const item of BUCKSHOT_ITEMS)assert.ok(entries.some(e=>e.title===ITEM_NAMES[item]&&e.effect.length>6),item);
 const medicine=entries.find(e=>e.title===ITEM_NAMES.MEDICINE)!;assert.match(medicine.effect+(medicine.tip??''),/50%|一半|随机/);assert.match(medicine.effect+(medicine.tip??''),/损失|扣|减少/);
 const smoke=entries.find(e=>e.title===ITEM_NAMES.CIGARETTE)!;assert.match(smoke.effect+(smoke.tip??''),/4|满/);
});
test('disabled anchors remain focusable and explain restrictions without enabling or replacing the real button',()=>{
 const html=renderToStaticMarkup(createElement(GameTooltip,{tooltip:'hud.pieces',unavailable:'匹斯不足',children:createElement('button',{disabled:true,onClick:()=>assert.fail('SSR must not act')},'烧匹斯')}));
 assert.match(html,/data-game-tooltip="hud.pieces"/);assert.match(html,/data-tooltip-unavailable="匹斯不足"/);assert.match(html,/tabindex="0"/);assert.match(html,/<button disabled=""/);assert.doesNotMatch(html,/\stitle=/);
});
test('annotated native DOM controls never retain a conflicting browser title and all literal keys are registered',()=>{
 const files=new Set([...GAME_TOOLTIP_COVERAGE,...TOOLTIP_GLOBAL_COVERAGE].flatMap(row=>[...row.sourceFiles]));let bindings=0;
 for(const file of files){const source=readFileSync(file,'utf8'),tree=ts.createSourceFile(file,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);const walk=(node:ts.Node)=>{
  if(ts.isJsxOpeningElement(node)||ts.isJsxSelfClosingElement(node)){const tag=node.tagName.getText(tree),attrs=node.attributes.properties.filter(ts.isJsxAttribute),custom=attrs.find(a=>a.name.getText(tree)==='data-game-tooltip'||a.name.getText(tree)==='tooltip'&&tag==='GameTooltip');
   if(custom){bindings++;if(/^[a-z]/.test(tag))assert.ok(!attrs.some(a=>a.name.getText(tree)==='title'),`${file}: native title collision`);if(custom.initializer&&ts.isStringLiteral(custom.initializer))assert.ok(getGameTooltip(custom.initializer.text),`${file}: ${custom.initializer.text}`);}
  }ts.forEachChild(node,walk);
 };walk(tree);}
 assert.ok(bindings>=150,`Only ${bindings} real UI bindings`);
});
