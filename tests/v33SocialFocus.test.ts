import test from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import IntelInventory from '../src/v3/intrigue/IntelInventory';
import {createConfiguredSeason} from '../src/season/engine';
import {createSeasonConfig} from '../src/v2/types';
import {ensureM2} from '../src/m2/engine';
import {ensureCampaignIntrigue,applyCampaignIntel} from '../src/v3/intrigue/campaign';
import {enableM5Plugins} from '../src/m5/register';

enableM5Plugins();
const prepared=()=>ensureCampaignIntrigue(ensureM2(createConfiguredSeason('social-shortcuts',createSeasonConfig('grand_5d','pro',330340))),['lin-mo','lu-xiao']);

test('a social intel shortcut opens the requested secret without spending AP, pieces or consuming it',()=>{
  const season=prepared(),before=JSON.stringify(season),chosen=season.intrigue!.intel.chips[1]!;
  let calls=0;
  const markup=renderToStaticMarkup(createElement(IntelInventory,{season,initialSelection:chosen.id,onUse:()=>{calls++;}}));
  assert.ok(markup.includes(`value="${chosen.id}" selected=""`));
  assert.ok(markup.includes(chosen.secretSummary));
  assert.equal(JSON.stringify(season),before);assert.equal(calls,0);
});

test('old callers and an outdated shortcut retain the first available secret fallback',()=>{
  const season=prepared(),first=season.intrigue!.intel.chips[0]!;
  for(const initialSelection of [undefined,'no-longer-in-inventory']){
    const markup=renderToStaticMarkup(createElement(IntelInventory,{season,initialSelection,onUse:()=>{}}));
    assert.ok(markup.includes(`value="${first.id}" selected=""`));
    assert.ok(markup.includes(first.secretSummary));
  }
});

test('a shortcut to an already sealed secret cannot bypass the three route payment/consumption guards',()=>{
  const season=prepared(),chosen=season.intrigue!.intel.chips[1]!;
  const sealed=applyCampaignIntel(season,{kind:'protect',chipId:chosen.id});
  assert.equal(sealed.intrigue!.intel.chips.find(chip=>chip.id===chosen.id)!.status,'SEALED');
  const markup=renderToStaticMarkup(createElement(IntelInventory,{season:sealed,initialSelection:chosen.id,onUse:()=>{throw Error('Rendering must not act');}}));
  assert.ok(markup.includes('已封存 · 保密承诺已生效'));
  assert.equal((markup.match(/<button class="button" disabled=""/g)??[]).length,3);
});
