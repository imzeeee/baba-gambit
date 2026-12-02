import test from 'node:test';
import assert from 'node:assert/strict';
import {createSeasonPlayers} from '../src/data/npcs';
import {createRelationshipMatrix} from '../src/ai/relationships';
import {createMinorityGame,declareMinorityRound} from '../src/minigames/minorityGame/engine';
import {applyMinorityControl} from '../src/minigames/minorityGame/control';
import {minorityBribeReceipt,transferMinorityBribe,shareNewHedgeRewards} from '../src/v31/minorityPayments';
import {burnModePiece,createArena} from '../src/m6/modes';
import {upgradeTableRuntime} from '../src/v31/runtimeUpgrade';
import {checkpointCampaignComic} from '../src/v31/comicCampaign';
import {createConfiguredSeason} from '../src/season/engine';
import {createSeasonConfig} from '../src/v2/types';
import {emptyComicStory,reduceComicStory} from '../src/v3/presentation/comicState';
import {createSaveRecord,parseSaveSlots,serializeSaveSlots,emptySaveSlots,type RunSnapshot} from '../src/v2/saves';
import type {PieceItem} from '../src/types/game';
import type {PluginRuntimeSnapshot} from '../src/v2/pluginTypes';

const coin=(id:string):PieceItem=>({id,source:'TRADE',glyphId:'A',isFlipped:true,rotation:90});
function setup(){
  const players=createSeasonPlayers().map(p=>({...p,pieces:p.isHuman?[coin('owned')]:[]}));
  const game=declareMinorityRound(createMinorityGame({players,relationships:createRelationshipMatrix(players),contracts:[],socialSignals:[],matchId:'table',day:1}),'A',()=>.4);
  const runtime:PluginRuntimeSnapshot={pluginId:'minorityGame',matchId:'table',state:game,rngStep:1,profileDelta:{}};
  return {players,game,runtime,target:players.find(p=>!p.isHuman)!.id};
}
test('secret payment receipt identifies a target without recording a ballot',()=>{
  assert.deepEqual(minorityBribeReceipt('MINORITY_BRIBE:2:lin-mo'),{round:2,targetId:'lin-mo'});
  for(const text of ['MINORITY_BRIBE:0:x','MINORITY_BRIBE:1:x:A','MINORITY_GHOST','MINORITY_BRIBE:NaN:x'])assert.equal(minorityBribeReceipt(text),null);
});
test('buying a vote transfers the existing special coin, preserving glyph, rotation and total wealth',()=>{
  const {players,target}=setup(),next=transferMinorityBribe(players,'human',`MINORITY_BRIBE:1:${target}`)!;
  assert.deepEqual(next.find(p=>p.id===target)!.pieces,[coin('owned')]);assert.equal(next.find(p=>p.isHuman)!.pieces.length,0);
  assert.equal(next.flatMap(p=>p.pieces).length,players.flatMap(p=>p.pieces).length);assert.equal(players[0]!.pieces.length,1);
});
test('payment cannot target oneself, a dead participant, an unknown person or use an empty wallet',()=>{
  const {players,target}=setup();for(const [from,to] of [['human','human'],['human','missing'],[target,'human']])assert.equal(transferMinorityBribe(players,from!,`MINORITY_BRIBE:1:${to}`),null);
  assert.equal(transferMinorityBribe(players.map(p=>p.id===target?{...p,isAlive:false}:p),'human',`MINORITY_BRIBE:1:${target}`),null);
  assert.equal(transferMinorityBribe(players.map(p=>({...p,pieces:[]})),'human',`MINORITY_BRIBE:1:${target}`),null);
});
test('arena payment authorizes the live preparation window and refuses duplicate, stale and forbidden charges',()=>{
  const {players,runtime,target}=setup(),base=createArena({gameId:'minorityGame',kind:'MAIN_MATCH',count:6,difficulty:'pro',seed:12,archetypes:Array(5).fill('balanced'),modifierId:null},'table');
  const current={...base.current,players,runtime},reason=`MINORITY_BRIBE:1:${target}`,paid=burnModePiece(current,'human',reason);
  assert.equal(paid.players.find(p=>p.id===target)!.pieces.length,1);assert.equal(paid.burnLedger[`human:${reason}`],1);
  assert.throws(()=>burnModePiece(paid,'human',reason));assert.throws(()=>burnModePiece(current,'human',`MINORITY_BRIBE:2:${target}`));
});
test('prepared vote locks survive JSON checkpoints without consuming payment or action points a second time',()=>{
  const {game,runtime,target}=setup(),next=applyMinorityControl(game,{kind:'BRIBE',targetId:target,side:'B',token:'one'},()=>.4);
  const restored=upgradeTableRuntime(JSON.parse(JSON.stringify({...runtime,state:next})));
  assert.equal((restored.state as typeof next).control!.remaining,1);assert.equal((restored.state as typeof next).control!.locks[target],'B');
  assert.throws(()=>applyMinorityControl(restored.state as typeof next,{kind:'BRIBE',targetId:target,side:'A',token:'two'},()=>.4));
});
test('an old ballot snapshot stays unchanged and malformed optional control data cannot destroy its ballot',()=>{
  const {game,runtime}=setup(),legacy={...game};delete legacy.control;
  assert.equal(upgradeTableRuntime({...runtime,state:legacy}).state,legacy);
  const repaired=upgradeTableRuntime({...runtime,state:{...game,control:{remaining:999},votes:{human:'A'},confidence:{human:1}}}).state as typeof game;
  assert.equal(repaired.control!.remaining,2);assert.deepEqual(repaired.votes,{human:'A'});assert.equal(repaired.round,game.round);
});
test('hedge dividends split only newly earned coins, preserve old wealth and never mint currency',()=>{
  const {players,target}=setup(),award=players.map(p=>p.isHuman?{...p,pieces:[...p.pieces,coin('award-1'),coin('award-2')]}:p);
  const split=shareNewHedgeRewards(players,award,[['human',target],['human',target]]);
  assert.deepEqual(split.find(p=>p.isHuman)!.pieces.map(p=>p.id),['owned','award-1']);assert.deepEqual(split.find(p=>p.id===target)!.pieces.map(p=>p.id),['award-2']);
  assert.equal(split.flatMap(p=>p.pieces).length,award.flatMap(p=>p.pieces).length);
});
test('comic checkpoint survives all manual save serialization with a locked motivation and monotone page cursor',()=>{
  const season=createConfiguredSeason('comic-save',createSeasonConfig('grand_5d','pro',55));
  let story=reduceComicStory(emptyComicStory(),{type:'FAST_FORWARD'});story=reduceComicStory(story,{type:'CHOOSE',motivation:'surgery'});story=reduceComicStory(story,{type:'SIGN'});
  const current=checkpointCampaignComic(season,story),stale=checkpointCampaignComic(current,{...story,introStep:1,motivation:'inheritance'});
  assert.equal(stale.presentation!.comic!.motivation,'surgery');assert.equal(stale.presentation!.comic!.introStep,5);
  const snapshot:RunSnapshot={season:current,runtimeSnapshots:{},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:1},slots=emptySaveSlots();
  for(const id of ['autosave','slot_1','slot_2','slot_3'] as const)slots[id]=createSaveRecord(id,snapshot);
  const loaded=parseSaveSlots(serializeSaveSlots(slots));assert.equal(loaded.notice,null);
  for(const id of ['autosave','slot_1','slot_2','slot_3'] as const)assert.deepEqual(loaded.slots[id]!.snapshot.season.presentation!.comic,story);
});
