import assert from 'node:assert/strict';
import test from 'node:test';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {enableM5Plugins} from '../src/m5/register';
import {listMainPlugins,listDeathPlugins} from '../src/minigames/registry';
import {createV2SeasonPlayers} from '../src/data/npcs';
import {createRelationshipMatrix} from '../src/ai/relationships';
import {createSeededRng} from '../src/utils/rng';
import {createMinorityGame,type MinorityState} from '../src/minigames/minorityGame/engine';
import {createMatch} from '../src/minigames/blackAndWhite/engine';
import type {PluginRuntimeSnapshot} from '../src/v2/pluginTypes';
import RuntimeDashboard from '../src/v3/RuntimeDashboard';

enableM5Plugins();
const roster=()=>createV2SeasonPlayers(8,createSeededRng(889));
const snapshot=(pluginId:string,state:unknown,ui?:Record<string,unknown>):PluginRuntimeSnapshot=>({pluginId,matchId:'final-dashboard',state,rngStep:17,profileDelta:{},...(ui?{ui}:{})});
function minority():MinorityState{
  const players=roster().slice(0,6),initial=createMinorityGame({players,relationships:createRelationshipMatrix(players),contracts:[],socialSignals:[],day:1,matchId:'final-dashboard',difficulty:'pro',allowExpandedPlayers:true});
  return {...initial,phase:'FINISHED',activeIds:['human'],history:[{round:1,counts:{A:1,B:5},survivorIds:['human'],eliminatedIds:players.filter(p=>!p.isHuman).map(p=>p.id),outcome:'MINORITY'}],votes:Object.fromEntries(players.map((p,i)=>[p.id,i===0?'A':'B']))};
}

test('final minority snapshot retains the final vote-count chart and anonymous matrix after automatic completion',()=>{
  const state=minority(),runtime=snapshot('minorityGame',state,{minorityOwnVotes:[{round:1,side:'A'}]}),before=JSON.stringify(runtime);
  const html=renderToStaticMarkup(createElement(RuntimeDashboard,{runtime,players:state.players}));
  assert.match(html,/少数决战场仪表盘/);assert.match(html,/少数决历史投票矩阵/);assert.match(html,/A 1/);assert.match(html,/B 5/);assert.equal((html.match(/vote-unknown/g)??[]).length,5);assert.equal((html.match(/class="v3-choice vote-A"/g)??[]).length,1);assert.equal(JSON.stringify(runtime),before);
});
test('final minority replay cannot expose anonymous NPC ballots or ghost-vote ownership',()=>{
  const state=minority(),changed=structuredClone(state);changed.votes=Object.fromEntries(state.players.map(p=>[p.id,'A']));changed.ghosts={[state.players[1]!.id]:'B'};
  const view=(s:MinorityState)=>renderToStaticMarkup(createElement(RuntimeDashboard,{runtime:snapshot('minorityGame',s,{minorityOwnVotes:[{round:1,side:'A'}]}),players:s.players}));
  assert.equal(view(state),view(changed));
});
test('legacy final minority snapshots without own ballot UI data retain counts and show all personal ballots as unknown',()=>{
  const state=minority(),html=renderToStaticMarkup(createElement(RuntimeDashboard,{runtime:snapshot('minorityGame',state),players:state.players}));
  assert.match(html,/A 1/);assert.equal((html.match(/vote-unknown/g)??[]).length,6);
});
test('runtime dashboard renders all fourteen registered fair-view adapters without invoking gameplay or advancing RNG',()=>{
  const all=roster();let count=0;
  for(const plugin of [...listMainPlugins(),...listDeathPlugins()]){
    const players=all.slice(0,plugin.kind==='MAIN_MATCH'?6:2),base={players,contracts:[],day:1,matchId:'final-dashboard',difficulty:'pro' as const,rngSeed:77};
    const state=plugin.kind==='MAIN_MATCH'?plugin.createInitialState({...base,relationships:createRelationshipMatrix(players),socialSignals:[]}):plugin.createInitialState(base);
    const runtime=snapshot(plugin.id,state,{participantIds:players.map(p=>p.id),privateNeverRender:'REPLAY_SECRET_SENTINEL'}),before=JSON.stringify(runtime);
    const html=renderToStaticMarkup(createElement(RuntimeDashboard,{runtime,players}));assert.ok(html.length>100,plugin.id);assert.ok(!html.includes('REPLAY_SECRET_SENTINEL'),plugin.id);assert.equal(JSON.stringify(runtime),before,plugin.id);count++;
  }
  assert.equal(count,14);
});
test('partial legacy and unsupported final snapshots safely omit the dashboard instead of crashing a result page',()=>{
  const players=roster();
  for(const plugin of [...listMainPlugins(),...listDeathPlugins()])for(const state of [undefined,null,{}]){
    assert.equal(renderToStaticMarkup(createElement(RuntimeDashboard,{runtime:snapshot(plugin.id,state),players})), '',`${plugin.id} ${String(state)}`);
  }
  assert.equal(renderToStaticMarkup(createElement(RuntimeDashboard,{runtime:snapshot('future-plugin',{}),players})), '');
});
test('black-and-white final replay resolves saved participant IDs and safely falls back only for an unambiguous pair',()=>{
  const all=roster(),pair=all.slice(0,2),state=createMatch(),ids=pair.map(p=>p.id);
  const view=(players:typeof all,ui?:Record<string,unknown>)=>renderToStaticMarkup(createElement(RuntimeDashboard,{runtime:snapshot('blackAndWhite',state,ui),players}));
  assert.match(view(all,{participantIds:ids}),/黑白公开牌色与比分能量/);assert.match(view(pair),/黑白公开牌色与比分能量/);assert.equal(view(all),'');assert.equal(view(all,{participantIds:['human','missing']}),'');assert.equal(view(all,{participantIds:['human','human']}),'');assert.equal(view(pair,{participantIds:['human','human']}),'');
});
