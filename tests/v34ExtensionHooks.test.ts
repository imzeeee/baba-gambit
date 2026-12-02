import test from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {gameRegistry} from '../src/minigames/registry';
import {MAIN_GAME_METADATA,DEATH_GAME_METADATA,type MainGameMetadata,type DeathGameMetadata} from '../src/minigames/catalog';
import type {MainMatchPlugin,DeathMatchPlugin,PluginRuntimeSnapshot} from '../src/v2/pluginTypes';
import {getRuntimeContract} from '../src/v34/runtimeRegistry';
import RuntimeDashboard from '../src/v3/RuntimeDashboard';
import {buildRuntimeLedgerFrame} from '../src/v3/adapters';
import {archiveRuntimeLedger,restoreLedgerHistory} from '../src/v3/ledgerPersistence';
import type {LedgerFrame} from '../src/v3/ledger';
import {runtimeValid,createSaveRecord,emptySaveSlots,parseSaveSlots,serializeSaveSlots,type RunSnapshot} from '../src/v2/saves';
import {createConfiguredSeason} from '../src/season/engine';
import {createSeasonConfig} from '../src/v2/types';
import {getQuickLookCard} from '../src/v31/quicklookData';
import {getRulebookDefinition} from '../src/v3/intrigue/rulebookData';

interface OpaqueCheckpoint {matchId:string;revision:number;round:number;publicScores:Record<string,number>;sealed:Record<string,string>}
const stats={bluffsAttempted:0,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:0};
const mainId='extension-hook-main-test',deathId='extension-hook-death-test';
const mains=MAIN_GAME_METADATA as MainGameMetadata[],deaths=DEATH_GAME_METADATA as DeathGameMetadata[];
const mainMetadata:MainGameMetadata={id:mainId,name:'回放测试席',title:'回放测试席',kind:'MAIN_MATCH',minPlayers:3,maxPlayers:8,initialTempChips:0,maxWinners:1,reward:'WINNERS',breachScope:'NO_ATTACK',maxRounds:5,privileges:{},rules:['仅公开累计分数，暗扣凭证继续保密。'],quickLook:{gameId:mainId,name:'回放测试席',kind:'main',goal:'测试扩展公开投影',steps:[{icon:'①',text:'观察'},{icon:'②',text:'选择'},{icon:'③',text:'结算'}],example:{left:'甲3',right:'乙2',outcome:'甲的公开分领先'}}};
const deathMetadata:DeathGameMetadata={id:deathId,name:'履历测试席',title:'履历测试席',kind:'DEATH_MATCH',minPlayers:2,maxPlayers:2,rules:['只记录公开的分数差，未公开凭证不得回放。']};
const wrap=(id:string,state:OpaqueCheckpoint):PluginRuntimeSnapshot=>({pluginId:id,matchId:state.matchId,state,rngStep:13,profileDelta:{},ui:{review:'retained'}});
const state=(matchId:string):OpaqueCheckpoint=>({matchId,revision:0,round:2,publicScores:{human:3,rival:2},sealed:{human:'own-note',rival:'private-rival-code'}});

test('registered replay and public ledger hooks reach both match kinds, save slots and read-only review without dispatch switches',()=>{
  const beforeMain=[...mains],beforeDeath=[...deaths];let creates=0,decisions=0;
  const common={View:()=>null,createInitialState:(ctx:{matchId:string})=>{creates++;return state(ctx.matchId);},getAiDecision:()=>{decisions++;return null;},validateRuntime:(value:unknown,ctx:{matchId:string})=>{const s=value as OpaqueCheckpoint;return !!s&&s.matchId===ctx.matchId&&[0,1].includes(s.revision)&&Number.isInteger(s.round)&&!!s.publicScores&&Object.values(s.publicScores).every(Number.isFinite);},upgradeRuntime:(value:unknown)=>({...value as OpaqueCheckpoint,revision:1})};
  function Replay({runtime,viewerId}:{runtime:PluginRuntimeSnapshot;viewerId:string}){const s=runtime.state as OpaqueCheckpoint;return createElement('figure',{'aria-label':`${runtime.pluginId}公开回放`},`公开分 ${s.publicScores[viewerId]??0}`);}
  const ledger=(gameId:string)=>(s:OpaqueCheckpoint,viewerId:string):LedgerFrame=>({gameId,matchId:s.matchId,round:s.round,actors:[{id:viewerId,name:'公开席位'}],events:[{id:'score:2',actorId:viewerId,round:s.round,kind:'play',value:s.publicScores[viewerId]??0,label:'已公开分数'}]});
  const main:MainMatchPlugin<OpaqueCheckpoint>={...common,id:mainId,name:mainMetadata.name,title:mainMetadata.title,subtitle:'测试',kind:'MAIN_MATCH',archetype:'math',minPlayers:3,maxPlayers:8,supportedProposals:[],proposalTemplates:[],ruleSummary:'公开计分测试。',metadata:mainMetadata,Replay,getPublicLedger:ledger(mainId),getResult:()=>({gameId:mainId,matchId:'mock',rankingIds:['human','rival','third'],winnerIds:['human'],loserId:'third',pieceRewards:{},breaches:[],playerStatsDelta:stats,summaryLog:[]})};
  const death:DeathMatchPlugin<OpaqueCheckpoint>={...common,id:deathId,name:deathMetadata.name,title:deathMetadata.title,subtitle:'测试',kind:'DEATH_MATCH',archetype:'math',minPlayers:2,maxPlayers:2,metadata:deathMetadata,Replay,getPublicLedger:ledger(deathId),getResult:()=>({winnerIds:['human'],loserId:'rival',pieceRewards:{},playerStatsDelta:stats,summaryLog:[]})};
  try{
    gameRegistry.registerMain(main);gameRegistry.registerDeath(death);
    for(const id of [mainId,deathId]){
      assert.ok(getRuntimeContract(id)?.replay);assert.ok(getRuntimeContract(id)?.ledger);assert.ok(getRulebookDefinition(id));
      const runtime=wrap(id,state(`extension-${id}`)),before=JSON.stringify(runtime);assert.equal(runtimeValid(runtime),true);
      const text=renderToStaticMarkup(createElement(RuntimeDashboard,{runtime,players:[],humanId:'human'}));assert.match(text,/公开分 3/);assert.ok(!text.includes('private-rival-code'));assert.equal(JSON.stringify(runtime),before);
      const frame=buildRuntimeLedgerFrame(runtime,[],'human');assert.equal(frame.gameId,id);assert.equal(frame.matchId,runtime.matchId);assert.equal(frame.events[0]!.value,3);assert.deepEqual(restoreLedgerHistory(JSON.parse(JSON.stringify([frame]))),[frame]);assert.deepEqual(archiveRuntimeLedger([],runtime,[]),[frame]);
      const s=state(`save-${id}`),saved:RunSnapshot={season:createConfiguredSeason('extension-hooks',createSeasonConfig('grand_5d','pro',34)),runtimeSnapshots:{[s.matchId]:wrap(id,s)},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:2};
      const record=createSaveRecord('slot_1',saved),parsed=parseSaveSlots(serializeSaveSlots({...emptySaveSlots(),slot_1:record}));assert.equal(parsed.notice,null);const checkpoint=parsed.slots.slot_1!.snapshot.runtimeSnapshots[s.matchId]!;
      assert.equal((checkpoint.state as OpaqueCheckpoint).revision,1);assert.equal(checkpoint.rngStep,13);assert.deepEqual(checkpoint.ui,{review:'retained'});assert.deepEqual((checkpoint.state as OpaqueCheckpoint).sealed,s.sealed);
      // Even a throwing hidden field cannot be reached by the opt-in public projections.
      Object.defineProperty(s,'sealed',{get(){throw Error('hidden fields read by projection');}});const guarded=wrap(id,s);assert.doesNotThrow(()=>buildRuntimeLedgerFrame(guarded,[]));assert.doesNotThrow(()=>renderToStaticMarkup(createElement(RuntimeDashboard,{runtime:guarded,players:[]})));
    }
    assert.equal(getQuickLookCard(mainId)!.gameId,mainId);assert.equal(creates,0);assert.equal(decisions,0);
    assert.deepEqual(restoreLedgerHistory([{gameId:'not-registered',matchId:'unknown',round:1,actors:[{id:'human',name:'甲'}],events:[]}]),[]);
  }finally{mains.splice(0,mains.length,...beforeMain);deaths.splice(0,deaths.length,...beforeDeath);}
});

test('unregistered runtime review and missing extension hooks remain quiet and never instantiate a match',()=>{
  const runtime=wrap('unregistered-review-test',state('no-hooks'));
  assert.equal(renderToStaticMarkup(createElement(RuntimeDashboard,{runtime,players:[]})),'');assert.deepEqual(buildRuntimeLedgerFrame(runtime,[]),{gameId:runtime.pluginId,matchId:runtime.matchId,round:0,actors:[],events:[]});assert.equal(runtimeValid(runtime),false);
});
