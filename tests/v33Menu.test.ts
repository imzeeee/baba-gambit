import test from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import TitleMenu from '../src/v33/TitleMenu';
import TitleArt from '../src/v33/TitleArt';
import DossierFolder from '../src/v32/DossierFolder';
import {TITLE_ACTIONS,TITLE_ART_OVERRIDES,titleContinueSummary,updateDossierConfig} from '../src/v33/menuData';
import {createSeasonConfig} from '../src/v2/types';

const callbacks={onContinue:()=>{},onNew:()=>{},onSaves:()=>{},onModes:()=>{},onArchives:()=>{},onSettings:()=>{}};

test('cold-store title keeps only five primary actions and the quiet global version trigger',()=>{
  const markup=renderToStaticMarkup(createElement(TitleMenu,{canContinue:false,...callbacks}));
  for(const label of ['继续筛选','开始新局','读取存档','纯玩模式','冷库档案'])assert.ok(markup.includes(label),label);
  for(const action of TITLE_ACTIONS)assert.equal((markup.match(new RegExp(`data-title-action="${action}"`,'g'))??[]).length,1);
  assert.ok(markup.includes('aria-label="主菜单"'));assert.ok(markup.includes('data-version-trigger="true"'));assert.ok(markup.includes('4.9.0'));
  assert.equal(markup.includes('v2-save-slots'),false);assert.equal(markup.includes('v2-practice-games'),false);assert.equal(markup.includes('m6-pure-menu'),false);
});

test('continue action stays disabled without a valid save and summarizes only supplied public metadata',()=>{
  const unavailable=renderToStaticMarkup(createElement(TitleMenu,{canContinue:false,...callbacks}));
  assert.match(unavailable,/<button data-title-action="continue"[^>]*disabled=""/);
  const available=renderToStaticMarkup(createElement(TitleMenu,{canContinue:true,continueMeta:{day:3,background:'forensic_auditor',pieces:7},...callbacks}));
  assert.match(available,/<button data-title-action="continue" class="v33-title-primary">/);
  assert.ok(available.includes('第 3 天 · 高山带泥薯 · 7 匹斯'));assert.equal(titleContinueSummary(undefined),'暂无待续筛选记录');
  assert.equal(titleContinueSummary({day:-5,pieces:-3}),'第 1 天 · 品相待核 · 0 匹斯');
});

test('title artwork has a self-contained cold-store fallback and one optional image slot',()=>{
  assert.deepEqual(TITLE_ART_OVERRIDES,{});
  const markup=renderToStaticMarkup(createElement(TitleArt));
  assert.ok(markup.includes('<svg'));assert.ok(markup.includes('NO.09'));assert.equal(markup.includes('<img'),false);assert.equal(markup.includes('http'),false);
  TITLE_ART_OVERRIDES.cover='./art/title-cover.png';
  try{const override=renderToStaticMarkup(createElement(TitleArt));assert.ok(override.includes('src="./art/title-cover.png"'));assert.ok(override.includes('data-title-art="cover"'));}
  finally{delete TITLE_ART_OVERRIDES.cover;}
});

test('title art can disable its ambient motion without changing menu availability',()=>{
  const markup=renderToStaticMarkup(createElement(TitleMenu,{canContinue:true,reducedMotion:true,...callbacks}));
  assert.ok(markup.includes('data-reduced-motion="true"'));assert.equal((markup.match(/data-title-action=/g)??[]).length,5);
});

test('dossier configuration changes normalize duration and roster while retaining the draft seed',()=>{
  const initial=createSeasonConfig({mode:'grand_5d',difficulty:'pro',rngSeed:330,modifierMode:'random'});
  const compact=updateDossierConfig(initial,{mode:'compact_3d',difficulty:'god'});
  assert.equal(compact.days,3);assert.equal(compact.initialPlayerCount,6);assert.equal(compact.difficulty,'god');assert.equal(compact.rngSeed,330);
  assert.equal(initial.mode,'grand_5d');assert.equal(initial.days,5);
  const grand=updateDossierConfig(compact,{mode:'grand_5d',difficulty:'rookie',modifierMode:'off',skipStory:true});
  assert.equal(grand.days,5);assert.equal(grand.initialPlayerCount,8);assert.equal(grand.rngSeed,330);assert.equal(grand.modifierMode,'off');assert.equal(grand.skipStory,true);
});

test('pure tournament dossier cannot re-enable story or change its fixed draft seed',()=>{
  const pure=createSeasonConfig({rngSeed:456,playMode:'pure'});
  assert.equal(updateDossierConfig(pure,{skipStory:false}).skipStory,true);
  assert.equal(updateDossierConfig(pure,{mode:'compact_3d'}).rngSeed,456);
});

test('legacy dossier callers remain unconfigured and do not silently change their initial build',()=>{
  let called=0;const markup=renderToStaticMarkup(createElement(DossierFolder,{onStart:()=>called++}));
  assert.ok(markup.includes('data-dossier-selected="forensic_auditor"'));assert.equal(markup.includes('v33-dossier-config'),false);assert.equal(called,0);
});

test('new dossier includes both lengths, three difficulties, rules and opt-in story preference',()=>{
  const config=createSeasonConfig({mode:'compact_3d',difficulty:'god',rngSeed:330,skipStory:true,modifierMode:'random'});
  const markup=renderToStaticMarkup(createElement(DossierFolder,{config,allowSkipStory:true,onStart:()=>{}}));
  for(const text of ['赛制与难度','5日 8人大赛季','3日 6人小赛季','菜鸟级','高手级','赌神级','附加规则词条','跳过剧情演出','铁人协议'])assert.ok(markup.includes(text),text);
  assert.match(markup,/<button type="button" aria-pressed="true">3日 6人小赛季<\/button>/);assert.match(markup,/<button type="button" aria-pressed="true">赌神级<\/button>/);
});

test('draft options are not a hidden route to skip a locked story setting',()=>{
  const config=createSeasonConfig({rngSeed:330}),markup=renderToStaticMarkup(createElement(DossierFolder,{config,onStart:()=>{}}));
  assert.equal(markup.includes('跳过剧情演出'),false);
  const pure=renderToStaticMarkup(createElement(DossierFolder,{config:createSeasonConfig({rngSeed:330,playMode:'pure'}),onStart:()=>{}}));
  assert.match(pure,/<input type="checkbox" disabled="" checked=""/);
});
