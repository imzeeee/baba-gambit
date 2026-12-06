import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {TOOLTIP_GLOBAL,TOOLTIP_GLOBAL_COVERAGE,modifierTooltipId} from '../src/data/tooltips/global';
import QualityIdentity from '../src/story/QualityIdentity';
import {BACKGROUND_IDS,BACKGROUNDS} from '../src/v32/backgrounds';
import IntelInventory from '../src/v3/intrigue/IntelInventory';
import {createConfiguredSeason} from '../src/season/engine';
import {createSeasonConfig} from '../src/v2/types';
import {ensureM2} from '../src/m2/engine';
import {ensureCampaignIntrigue,applyCampaignIntel} from '../src/v3/intrigue/campaign';
import {enableM5Plugins} from '../src/m5/register';

test('global tooltip inventory has public, nonempty explanations and auditable UI coverage',()=>{
  assert.ok(Object.keys(TOOLTIP_GLOBAL).length>=60);
  for(const [key,entry] of Object.entries(TOOLTIP_GLOBAL)){
    assert.ok(entry.title.trim(),key);assert.ok(entry.tag.trim(),key);assert.ok(entry.effect.trim(),key);
    assert.doesNotMatch(Object.values(entry).join(' '),/法务审计员|债务调解掮客|破产清算风控|职业身份/);
  }
  for(const area of TOOLTIP_GLOBAL_COVERAGE){
    assert.ok(area.area&&area.elements.length&&area.sourceFiles.length);
    for(const key of area.tooltipKeys)assert.ok(TOOLTIP_GLOBAL[key],`${area.area}: ${key}`);
    for(const file of area.sourceFiles)assert.ok(existsSync(file),file);
  }
  const source=readFileSync('src/data/tooltips/global.ts','utf8');
  assert.doesNotMatch(source,/^import |getState\(|runtime\.|JSON\.stringify|hiddenCards|opponentHand|actualInfected|bulletOrder/m);
});

test('all original quality IDs keep their exact public passives without a native title tooltip',()=>{
  const originals=['forensic_auditor','debt_broker','insolvency_risk'];
  assert.deepEqual([...BACKGROUND_IDS],originals);
  for(const quality of BACKGROUNDS){
    const markup=renderToStaticMarkup(createElement(QualityIdentity,{value:quality.id}));
    assert.ok(markup.includes(`data-game-tooltip="quality.${quality.id}"`));
    assert.ok(markup.includes('tabindex="0"'));assert.ok(markup.includes('aria-description="'));
    for(const term of [...quality.positive,...quality.negative,quality.specialtyText])assert.ok(markup.includes(term),term);
    assert.doesNotMatch(markup,/\stitle="/);
    assert.equal(TOOLTIP_GLOBAL[`quality.${quality.id}`]!.title,quality.title);
  }
  assert.match(TOOLTIP_GLOBAL['quality.forensic_auditor']!.effect,/洞察\+1/);
  assert.match(TOOLTIP_GLOBAL['quality.debt_broker']!.effect,/\+12%/);
  assert.match(TOOLTIP_GLOBAL['quality.debt_broker']!.tip!,/−10%.*−35%/);
  assert.match(TOOLTIP_GLOBAL['quality.insolvency_risk']!.tip!,/1枚.*\+10/);
});

test('legacy background aliases resolve the same tooltip while a neutral practice seat stays neutral',()=>{
  const aliases={surgery:'insolvency_risk',vindication:'forensic_auditor',inheritance:'debt_broker'};
  for(const [alias,id] of Object.entries(aliases))assert.ok(renderToStaticMarkup(createElement(QualityIdentity,{value:alias})).includes(`data-game-tooltip="quality.${id}"`));
  const neutral=renderToStaticMarkup(createElement(QualityIdentity,{}));
  assert.ok(neutral.includes('data-game-tooltip="quality.plain"'));
  assert.ok(neutral.includes('本场没有额外品相能力'));
});

test('all eight rule modifiers map to their specific effect and unknown names safely use standard rules',()=>{
  const names={'裸装博弈':'no-burn','高压奖池':'high-stakes','资源紧缩':'tight-resources','弹药补给':'generous-resources','盲盘迷雾':'fog','闪电赛制':'lightning','末轮双倍':'last-double','悬赏猎杀':'bounty'};
  for(const [name,id] of Object.entries(names)){
    assert.equal(modifierTooltipId(name),`modifier.${id}`);assert.equal(modifierTooltipId(id),`modifier.${id}`);
    assert.equal(TOOLTIP_GLOBAL[modifierTooltipId(id)]!.title,name);
  }
  assert.equal(modifierTooltipId('unknown'),'modifier.standard');assert.equal(modifierTooltipId(),'modifier.standard');
  assert.match(TOOLTIP_GLOBAL['blackbox.resource']!.effect,/2枚/);
  assert.match(TOOLTIP_GLOBAL['blackbox.endless']!.effect,/2匹斯.*3匹斯/);
});

test('sealed intel retains focusable disabled explanations and never acts while rendering',()=>{
  enableM5Plugins();
  const base=ensureCampaignIntrigue(ensureM2(createConfiguredSeason('tooltip-intel',createSeasonConfig('grand_5d','pro',422))),['lin-mo']);
  const chip=base.intrigue!.intel.chips[0]!,season=applyCampaignIntel(base,{kind:'protect',chipId:chip.id});
  const snapshot=JSON.stringify(season);
  const markup=renderToStaticMarkup(createElement(IntelInventory,{season,initialSelection:chip.id,onUse:()=>{throw Error('Tooltip render cannot act');}}));
  for(const key of ['intel.blackmail','intel.protect','intel.frame']){
    assert.ok(markup.includes(`data-game-tooltip="${key}" data-tooltip-unavailable="该秘密已消耗或封存"`),key);
  }
  assert.equal((markup.match(/<span class="game-tooltip-anchor" tabindex="0"/g)??[]).length,3);
  assert.equal((markup.match(/<button class="button" disabled="" style="pointer-events:none"/g)??[]).length,3);
  assert.equal(JSON.stringify(season),snapshot);
});

test('global status and quality UI carries no leftover browser-native mechanism titles',()=>{
  for(const file of ['src/story/QualityIdentity.tsx','src/v3/intrigue/IntelInventory.tsx','src/m6/HonorShowcase.tsx','src/m6/ModifierBanner.tsx','src/override/OverrideBattleView.tsx']){
    assert.doesNotMatch(readFileSync(file,'utf8'),/<(?:button|span|article|aside|label)\b[^>]*\stitle=/,file);
  }
  const qualityQa=readFileSync('tools/qa/v421-quality.mjs','utf8');
  assert.match(qualityQa,/getAttribute\('aria-description'\)/);assert.doesNotMatch(qualityQa,/node\.title\.includes/);
});
