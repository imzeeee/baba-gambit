import assert from 'node:assert/strict';
import test from 'node:test';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {createV2SeasonPlayers} from '../src/data/npcs';
import {createSeededRng} from '../src/utils/rng';
import type {PluginRuntimeSnapshot} from '../src/v2/pluginTypes';
import {createInsightRuntime,performMindAction,type MindActor} from '../src/v3/psychology/mindReading';
import ReadbackProvider,{projectMindReadback} from '../src/v3/psychology/ReadbackProvider';
import {MindReadingProvider,useMindReading} from '../src/v3/psychology/context';
import PixelAvatar from '../src/components/pixel/PixelAvatar';

const roster=()=>createV2SeasonPlayers(8,createSeededRng(78));
test('nested live mind context keeps previous match receipts and lets current actors supersede stale cognition',()=>{
  const p=roster().find(p=>!p.isHuman)!,actor:MindActor={id:p.id,name:p.name,avatarSeed:p.avatarSeed,personality:p.personality};
  const old=performMindAction(createInsightRuntime('past'),{kind:'INSIGHT',actorId:actor.id,token:'previous',round:1,day:1,gameId:'indianPoker',seed:1,betweenRounds:true},actor)!.runtime.clues;
  const current=performMindAction(createInsightRuntime('live'),{kind:'INSIGHT',actorId:actor.id,token:'current',round:1,day:2,gameId:'liarsDice',seed:2,betweenRounds:true},actor)!.runtime.clues;
  function Read(){const value=useMindReading();return createElement('p',null,`${value.clues.length}:${value.actors.find(a=>a.id===actor.id)?.name}`);}
  const html=renderToStaticMarkup(createElement(MindReadingProvider,{actors:[actor],clues:old,active:false,children:createElement(MindReadingProvider,{actors:[{...actor,name:'当前对手'}],clues:[...old,...current],active:false,children:createElement(Read)})}));
  assert.match(html,/2:当前对手/);
});
function saved(){const players=roster(),p=players.find(p=>p.id==='lu-xiao')!,actor:MindActor={id:p.id,name:p.name,avatarSeed:p.avatarSeed,personality:p.personality};
  const mind=performMindAction(createInsightRuntime('readback'),{kind:'INSIGHT',actorId:actor.id,token:'one',round:1,day:1,gameId:'liarsDice',seed:1,betweenRounds:true},actor)!.runtime;
  const runtime:PluginRuntimeSnapshot={pluginId:'liarsDice',matchId:'readback',state:{},rngStep:29,profileDelta:{},ui:{mindReading:mind}};return {players,runtime};}

test('readback projects old missing UI and unknown actors safely without touching engine state',()=>{
  const {players,runtime}=saved(),old={...runtime,ui:undefined};Object.defineProperty(old,'state',{get(){throw new Error('opaque state');}});
  const projected=projectMindReadback([old],players);assert.equal(projected.clues.length,0);assert.equal(projected.actors.length,7);
  assert.ok(projected.actors.every(a=>!('cards'in a)&&!('pieces'in a)&&!('infected'in a)));
});
test('repeated readback receipts deduplicate clues and cannot refund or spend insight or RNG',()=>{
  const {players,runtime}=saved(),before=JSON.stringify(runtime),first=projectMindReadback([runtime,runtime],players),again=projectMindReadback([runtime],players);
  assert.equal(first.clues.length,1);assert.deepEqual(first,again);assert.equal(JSON.stringify(runtime),before);assert.equal(runtime.rngStep,29);assert.equal((runtime.ui!.mindReading as {insightRemaining:number}).insightRemaining,1);
});
test('readback refuses hidden getters and reconstructs only the explicit psyche metadata whitelist',()=>{
  const {players,runtime}=saved();Object.defineProperty(runtime,'state',{get(){throw new Error('never inspect engine');}});
  const savedActor={id:'lu-xiao',psyche:{panic:95}};for(const key of ['cards','dice','secret','infected'])Object.defineProperty(savedActor,key,{enumerable:true,get(){throw new Error(key);}});
  runtime.ui!.psycheActors=[savedActor];const projected=projectMindReadback([runtime],players);assert.equal(projected.actors.find(a=>a.id==='lu-xiao')!.psyche!.panic,95);assert.equal(projected.clues.length,1);
});
test('readonly provider renders saved clues and portrait bands without hidden numbers or callbacks',()=>{
  const {players,runtime}=saved();runtime.ui!.psycheActors=[{id:'lu-xiao',psyche:{panic:95}}];const p=players.find(p=>p.id==='lu-xiao')!;
  function Receipt(){const value=useMindReading();return createElement('p',null,value.clues.map(c=>`${c.actorName}：${c.physicalTell}`).join(' '));}
  const html=renderToStaticMarkup(createElement(ReadbackProvider,{players,runtimes:[runtime],scopeId:'readonly',children:createElement('div',null,createElement(Receipt),createElement(PixelAvatar,{seed:p.avatarSeed,name:p.name,emotion:'calm'}))}));
  assert.match(html,/老K/);assert.match(html,/mind-critical/);assert.match(html,/data-food-mood="panic"/);assert.doesNotMatch(html,/data-panic=|["']panic["']\s*:/);assert.ok(!html.replace(/<svg[\s\S]*?<\/svg>/g,'').includes('95'));assert.ok(!html.includes('button'));
});
