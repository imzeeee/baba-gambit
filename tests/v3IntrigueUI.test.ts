import assert from 'node:assert/strict';
import test from 'node:test';
import {createElement,type ReactNode} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {createV2SeasonPlayers} from '../src/data/npcs';
import {createRelationshipMatrix} from '../src/ai/relationships';
import {createSeededRng} from '../src/utils/rng';
import {enableM5Plugins} from '../src/m5/register';
import {listMainPlugins,listDeathPlugins} from '../src/minigames/registry';
import type {PluginRuntimeSnapshot,MainMatchInitContext} from '../src/v2/pluginTypes';
import PsychMatchHost from '../src/v3/psychology/PsychMatchHost';
import LoopholePanel from '../src/v3/intrigue/LoopholePanel';
import {markRuleClause,emptyBookState,readBookState} from '../src/v3/intrigue/rulebook';
import {RULEBOOKS} from '../src/v3/intrigue/rulebookData';
import {useLoopholeRecordStore} from '../src/v3/intrigue/records';

enableM5Plugins();
const fixture=(n=6):MainMatchInitContext=>{
  const players=createV2SeasonPlayers(8,createSeededRng(102)).slice(0,n),relationships=createRelationshipMatrix(players);
  return {players,relationships,contracts:[],socialSignals:[],day:2,matchId:'intrigue-ui',difficulty:'pro',rngSeed:702,m2Enabled:true};
};
const snapshot=(pluginId:string,state:unknown):PluginRuntimeSnapshot=>({pluginId,matchId:'intrigue-ui',state,rngStep:12,profileDelta:{}});
const renderHost=(pluginId:string,ctx:MainMatchInitContext,runtime?:PluginRuntimeSnapshot)=>renderToStaticMarkup(createElement(PsychMatchHost,{
  players:ctx.players,relationships:ctx.relationships,day:ctx.day,seed:ctx.rngSeed!,matchId:ctx.matchId,gameId:pluginId,difficulty:ctx.difficulty,runtime,
  children:()=>createElement('p',null,'原游戏操作区') as ReactNode,
}));
const poison=(map:unknown,id:string)=>{if(map&&typeof map==='object')Object.defineProperty(map,id,{configurable:true,enumerable:false,get(){throw new Error(`unauthorized private read: ${id}`);}});};

for(const plugin of [...listMainPlugins(),...listDeathPlugins()])test(`M3 common host keeps rulebook and M2 controls for ${plugin.id} without reading current NPC secrets`,()=>{
  const ctx=fixture(plugin.kind==='MAIN_MATCH'?6:2),state=plugin.createInitialState(ctx) as Record<string,unknown>,npc=ctx.players.find(p=>!p.isHuman)!.id;
  // Poison current private entries without changing public players/history or the human's own legal information.
  for(const key of ['cards','dice','secrets','sealed','infected','knownInfected','bids','orders','choices','hands','intel'])poison(state[key],npc);
  if(plugin.id==='blackAndWhite')poison(state.hands,'ai');
  const runtime=snapshot(plugin.id,state),html=renderHost(plugin.id,ctx,runtime);
  assert.match(html,/本局规则书/);assert.match(html,/免费微表情观察窗/);assert.match(html,/主动读心/);assert.match(html,/原游戏操作区/);
  assert.ok(!html.includes('unauthorized private read'));assert.equal(runtime.rngStep,12);assert.equal((runtime.ui as unknown),undefined);
});

test('M3 global rulebook is present before first engine checkpoint without charging insight',()=>{
  const ctx=fixture(),html=renderHost('darkHorseRace',ctx);assert.match(html,/本局规则书/);assert.match(html,/原游戏操作区/);assert.ok(!html.includes('insightRemaining'));
});
test('M3 mark actions and old-book migration do not inspect a hidden game payload',()=>{
  const hidden={marks:['blindAuction:clause-3'],clues:[]};for(const key of ['cards','dice','events','infected','votes','hands'])Object.defineProperty(hidden,key,{get(){throw new Error(`rulebook illegally read ${key}`);}});
  const clean=readBookState(hidden),result=markRuleClause(clean,'darkHorseRace','darkHorseRace:clause-2');assert.ok(result.hit);assert.deepEqual(result.state.clues,['darkHorseRace']);assert.ok(!JSON.stringify(result.state).includes('events'));
});
test('M3 inspecting a valid clue or rendering a tactic panel never awards a successful permanent record',()=>{
  const before=JSON.stringify(useLoopholeRecordStore.getState().entries),ctx=fixture(),plugin=listMainPlugins().find(p=>p.id==='formulaRush')!,runtime=snapshot(plugin.id,plugin.createInitialState(ctx));
  const book=markRuleClause(emptyBookState(),'formulaRush','formulaRush:clause-2').state;
  const html=renderToStaticMarkup(createElement(LoopholePanel,{runtime,book,context:{humanId:'human',day:2,seed:702,difficulty:'pro'},notice:'',onExecute:()=>{throw new Error('render must not execute');}}));
  assert.match(html,/弃选顺延垄断/);assert.match(html,/执行/);assert.equal(JSON.stringify(useLoopholeRecordStore.getState().entries),before);assert.equal(runtime.rngStep,12);
});
test('M3 no extra loophole action appears on the other eight games',()=>{
  const six=new Set(['blindAuction','darkHorseRace','minorityGame','commonsPlunder','silentContact','formulaRush']);
  for(const definition of RULEBOOKS.filter(book=>!six.has(book.gameId))){const ctx=fixture(definition.kind==='main'?6:2),plugin=[...listMainPlugins(),...listDeathPlugins()].find(p=>p.id===definition.gameId)!,runtime=snapshot(plugin.id,plugin.createInitialState(ctx));
    const html=renderToStaticMarkup(createElement(LoopholePanel,{runtime,book:emptyBookState(),context:{humanId:'human',day:2,seed:702,difficulty:'pro'},notice:'',onExecute:()=>{throw new Error('render must not execute');}}));assert.equal(html,'',definition.gameId);
  }
});
