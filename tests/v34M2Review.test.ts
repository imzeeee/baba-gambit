import test from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
// Import the consumer before the expansion, as the app module graph can do.
import SeasonReview from '../src/v3/SeasonReview';
import {createConfiguredSeason} from '../src/season/engine';
import {createSeasonConfig} from '../src/v2/types';
import type {PluginRuntimeSnapshot} from '../src/v2/pluginTypes';

test('season review discovers M2 metadata registered after its module was loaded',async()=>{
  const {enableV34M2Plugins}=await import('../src/v34m2/register');enableV34M2Plugins();
  const season=createConfiguredSeason('late-review',createSeasonConfig('grand_5d','pro',342));
  const runtimes=Object.fromEntries(['uniqueMinimum','lifetimeAuction'].map((pluginId,i)=>{
    const matchId=`${season.sessionId}-main-${i+1}`;
    return [matchId,{pluginId,matchId,state:{},rngStep:0,profileDelta:{}} satisfies PluginRuntimeSnapshot];
  }));
  const html=renderToStaticMarkup(createElement(SeasonReview,{season,runtimes}));
  assert.match(html,/展开本季战场快照（2 场）/);
});
