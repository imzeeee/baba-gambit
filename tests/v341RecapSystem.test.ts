import assert from 'node:assert/strict';
import test from 'node:test';
import type {StateStorage} from 'zustand/middleware';
import '../src/m6/bootstrap';
import {listMainPlugins,listDeathPlugins} from '../src/minigames/registry';
import {buildRoundRecap} from '../src/v341/recaps';
import {buildBlackWhiteRecap} from '../src/v341/blackWhiteRecap';
import {deltaText,highlight,prioritizeHighlights,recapId,signedNumber} from '../src/v341/recapTypes';
import {dismissRecap,isRecapDismissKey,readRecapState,readRoundRecap,shouldAutoRecap,syncRecapState} from '../src/v341/recapState';
import {createRoundRecapPreferences,ROUND_RECAP_SETTINGS_KEY} from '../src/v341/recapPreferences';
import {drawerReducer,emptyDrawerState,readDrawerState} from '../src/v31/drawerState';
import {createMatch,lockCard,resolveRound,advanceRound,resolveTiebreak,type CardValue} from '../src/minigames/blackAndWhite/engine';
import {createConfiguredSeason} from '../src/season/engine';
import {createSeasonConfig} from '../src/v2/types';
import {createSaveStore} from '../src/store/useSaveStore';
import {SAVE_STORAGE_KEY,type RunSnapshot} from '../src/v2/saves';
import {createArena,createEndlessRun} from '../src/m6/modes';
import {emptyModeSaves,parseModeSaves,serializeModeSaves} from '../src/m6/modeSaves';
import type {PluginRuntimeSnapshot} from '../src/v2/pluginTypes';
import {makeMainRecapStates} from './helpers/v341MainStates';
import {makeSealedRecapStates} from './helpers/v341SealedStates';
import {makeBoardRecapStates,boardRecapContext} from './helpers/v341BoardStates';

const pair=boardRecapContext('blackAndWhite').players;
const wrap=(pluginId:string,state:unknown,matchId=`system-${pluginId}`):PluginRuntimeSnapshot=>({pluginId,matchId,state,rngStep:17,profileDelta:{},ui:{participantIds:pair.map(p=>p.id)}});
function playBlackWhite(state=createMatch(),human:CardValue=8,ai:CardValue=0){
  let s=state;
  for(let i=0;i<2;i++)s=lockCard(s,s.turn!,s.turn==='human'?human:ai);
  return resolveRound(s);
}
const blackWhite=playBlackWhite();
const states={...makeMainRecapStates(),...makeSealedRecapStates(),...makeBoardRecapStates(),blackAndWhite:{state:blackWhite,players:pair}};
const receipt=()=>buildRoundRecap(wrap('blackAndWhite',blackWhite),pair)!;
const bannerGames=new Set(['dualCipher','twelveShogi','nineGridFlip','siegeBlockade','unknownLaw']);
class MemoryStorage implements StateStorage {
  values=new Map<string,string>();
  getItem(key:string){return this.values.get(key)??null;}
  setItem(key:string,value:string){this.values.set(key,value);}
  removeItem(key:string){this.values.delete(key);}
}
function forbid(object:object,key:string){Object.defineProperty(object,key,{enumerable:true,configurable:true,get(){throw Error(`Private read: ${key}`);}});}

test('all twenty-one registered games have actual settlement fixtures, with sixteen popups and five uninterrupted boards',()=>{
  const registered=[...listMainPlugins(),...listDeathPlugins()].map(p=>p.id).sort();
  assert.equal(registered.length,21);
  assert.deepEqual(Object.keys(states).sort(),registered);
  const modes=Object.entries(states).map(([id,f])=>buildRoundRecap(wrap(id,f.state),f.players)!.mode);
  assert.equal(modes.filter(m=>m==='popup').length,16);
  assert.equal(modes.filter(m=>m==='banner').length,5);
});
for(const[id,fixture]of Object.entries(states))test(`${id} dispatcher yields a complete immutable public receipt after a legal settlement`,()=>{
  const before=JSON.stringify(fixture.state),r=buildRoundRecap(wrap(id,fixture.state),fixture.players);
  assert.ok(r,id);assert.equal(r.gameId,id);assert.equal(r.mode,bannerGames.has(id)?'banner':'popup');
  assert.ok(r.id.length>5);assert.ok(r.round>=1);assert.match(r.roundLabel,/\d/);
  assert.ok(r.winnerTitle.trim().length>1);assert.ok(r.reasonSummary.trim().length>8);
  assert.match(r.playerDelta,/[+−±]\d/);assert.match(r.playerDelta,/→/);assert.ok(r.highlights.some(h=>h.actorId==='human'));
  for(const h of r.highlights){assert.ok(Number.isFinite(h.delta));assert.ok(Number.isFinite(h.total));assert.match(h.text,/\d/);assert.equal(h.tone,h.delta>0?'gain':h.delta<0?'loss':'neutral');}
  assert.deepEqual(readRoundRecap(JSON.parse(JSON.stringify(r))),r);
  assert.equal(JSON.stringify(fixture.state),before);
});

test('a blank, unknown or damaged historic checkpoint cannot invent a settlement or crash the match host',()=>{
  for(const id of Object.keys(states))for(const state of [null,{}, {history:[]}])assert.equal(buildRoundRecap(wrap(id,state),pair),null);
  assert.equal(buildRoundRecap(wrap('unregistered',{}),pair),null);
});
test('highlight priorities retain the first winner, the player and the largest loss even with many co-winners',()=>{
  const rows=Array.from({length:8},(_,i)=>highlight(`winner${i}`,`赢家${i}`,3,3,'分',true));
  rows.push(highlight('human','陈砚',0,7,'分'),highlight('loser','失分者',-9,0,'分'));
  const result=prioritizeHighlights(rows);
  assert.equal(result.length,5);assert.equal(result[0]!.actorId,'winner0');
  assert.equal(result[1]!.actorId,'human');assert.equal(result[2]!.actorId,'loser');
  assert.equal(new Set(result.map(r=>r.actorId)).size,result.length);
  assert.equal(rows.length,10);
});
test('exact positive, negative, fractional and zero amounts have distinct numeric receipt labels',()=>{
  assert.equal(deltaText(4,12,'分'),'+4 分 → 12 分');assert.equal(deltaText(-30,70,'筹码'),'−30 筹码 → 70 筹码');
  assert.equal(deltaText(0,480,'秒'),'±0 秒 → 480 秒');assert.equal(deltaText(-2.5,97.5,'万'),'−2.5 万 → 97.5 万');
  assert.equal(signedNumber(-0),'±0');
});
test('receipt identity is stable for one event but separates games, matches and a new legal move after undo',()=>{
  const r=wrap('twelveShogi',{});
  assert.equal(recapId(r,3,'公开吃兵'),recapId(r,3,'公开吃兵'));
  assert.notEqual(recapId(r,3,'公开吃兵'),recapId(r,3,'公开打入'));
  assert.notEqual(recapId(r,3),recapId({...r,matchId:'new-match'},3));
  assert.notEqual(recapId(r,3),recapId({...r,pluginId:'nineGridFlip'},3));
});

test('same-event frozen receipt survives later antes, piece burns and next-round drafts without rewriting its balance',()=>{
  const first=receipt(),state=syncRecapState(undefined,first);
  const changed={...first,playerDelta:'−999 筹码 → 0 筹码',highlights:first.highlights.map(h=>({...h,total:0}))};
  const refreshed=syncRecapState(state,changed);
  assert.deepEqual(refreshed.last,first);assert.equal(refreshed.last!.playerDelta,'+1 分 → 1 分');
  assert.deepEqual(state.last,first);
});
test('a genuinely new settlement replaces the frozen receipt and becomes pending once',()=>{
  const old=receipt(),state=dismissRecap(syncRecapState(undefined,old),old.id),next={...old,id:old.id+':2',round:2};
  const result=syncRecapState(state,next);
  assert.deepEqual(result.last,next);assert.equal(shouldAutoRecap(result,true),true);
  assert.equal(shouldAutoRecap(dismissRecap(result,next.id),true),false);assert.equal(result.dismissedIds.length,1);
});
test('legacy restoration retains the last public bar without ambushing an old save with a new modal',()=>{
  const r=receipt(),legacy=syncRecapState(undefined,r,true);
  assert.deepEqual(legacy.last,r);assert.deepEqual(legacy.dismissedIds,[r.id]);assert.equal(shouldAutoRecap(legacy,true),false);
  const fresh=syncRecapState(undefined,r);assert.equal(shouldAutoRecap(fresh,true),true);
  const pendingRestore=syncRecapState({version:1,last:null,dismissedIds:[]},r,true);
  assert.equal(shouldAutoRecap(pendingRestore,true),true);
});
test('banner steps never auto-open a blocking modal even while round popups are enabled',()=>{
  const r={...receipt(),mode:'banner' as const},state=syncRecapState(undefined,r);
  assert.equal(shouldAutoRecap(state,true),false);assert.equal(shouldAutoRecap(state,false),false);
  assert.deepEqual(readRecapState(JSON.parse(JSON.stringify(state))).last,r);
});
test('popup switch disables interruptions without deleting the receipt needed for manual review',()=>{
  const r=receipt(),state=syncRecapState(undefined,r);
  assert.equal(shouldAutoRecap(state,false),false);assert.equal(state.last!.id,r.id);
  assert.equal(shouldAutoRecap(state,true),true);
});
test('only the current receipt can be acknowledged, and duplicate or stale close events are idempotent',()=>{
  const r=receipt(),state=syncRecapState(undefined,r);
  assert.equal(dismissRecap(state,'some-other-match'),state);
  const done=dismissRecap(state,r.id);assert.deepEqual(done.dismissedIds,[r.id]);assert.equal(dismissRecap(done,r.id),done);
  assert.equal(dismissRecap(readRecapState(null),r.id).last,null);
});
test('acknowledgement history is bounded and deduplicates restored identifiers',()=>{
  const ids=Array.from({length:140},(_,i)=>`round-${i}`),r=receipt();
  const state=readRecapState({version:1,last:r,dismissedIds:[...ids,'round-139',null,12,'']});
  assert.equal(state.dismissedIds.length,128);assert.equal(state.dismissedIds[0],'round-12');
  const done=dismissRecap(state,r.id);assert.equal(done.dismissedIds.length,128);assert.equal(done.dismissedIds.at(-1),r.id);
});
test('the persisted public receipt uses an explicit whitelist, never copying foreign hidden state',()=>{
  const r=receipt(),raw={...r,secretCards:[8,7],highlights:r.highlights.map(h=>({...h,privateBalance:600}))};
  forbid(raw,'unreadPrivatePayload');
  const safe=readRoundRecap(raw)!;
  assert.deepEqual(safe,r);assert.ok(!('secretCards'in safe));assert.ok(!('privateBalance'in safe.highlights[0]!));
});
test('invalid, oversized and non-finite saved receipts fall back safely while preserving valid acknowledgements',()=>{
  const r=receipt();
  const bad:unknown[]=[null,[],{}, {...r,round:0},{...r,round:1.5},{...r,mode:'private'}, {...r,id:'x'.repeat(501)},
    {...r,highlights:Array(17).fill(r.highlights[0])},{...r,highlights:[{...r.highlights[0],delta:Infinity}]},
    {...r,highlights:[{...r.highlights[0],total:NaN}]},{...r,highlights:[{...r.highlights[0],tone:'secret'}]}];
  for(const value of bad){assert.equal(readRoundRecap(value),null);const state=readRecapState({version:1,last:value,dismissedIds:['kept']});assert.equal(state.last,null);assert.deepEqual(state.dismissedIds,['kept']);}
  for(const value of [null,[],{}, {version:99,last:r,dismissedIds:[r.id]}])assert.deepEqual(readRecapState(value),{version:1,last:null,dismissedIds:[]});
});
test('optional receipt details are text-only and bounded independently of the precise summary',()=>{
  const r=receipt(),safe=readRoundRecap({...r,details:['有效明细',null,{} ,'x'.repeat(1201),...Array(30).fill('另一行')]})!;
  assert.equal(safe.details!.length,16);assert.equal(safe.details![0],'有效明细');assert.equal(safe.reasonSummary,r.reasonSummary);
});

test('new popup preference defaults on and persists off across independent store reloads',()=>{
  const storage=new MemoryStorage(),first=createRoundRecapPreferences({storage});
  assert.equal(first.getState().popupsEnabled,true);first.getState().setPopupsEnabled(false);
  assert.equal(createRoundRecapPreferences({storage}).getState().popupsEnabled,false);
  assert.deepEqual(JSON.parse(storage.getItem(ROUND_RECAP_SETTINGS_KEY)!),{version:1,state:{popupsEnabled:false}});
});
test('malformed/future popup preferences preserve default-on and never change other saved configuration',()=>{
  const storage=new MemoryStorage();storage.setItem('black-box-protocol-settings-v1','legacy audio');
  for(const raw of ['bad-json',JSON.stringify({version:99,state:{popupsEnabled:false}}),JSON.stringify({version:1,state:{popupsEnabled:'false'}})]){
    storage.setItem(ROUND_RECAP_SETTINGS_KEY,raw);assert.equal(createRoundRecapPreferences({storage}).getState().popupsEnabled,true);
  }
  assert.equal(storage.getItem('black-box-protocol-settings-v1'),'legacy audio');
});
test('preference reset restores only the receipt namespace, leaving archives, audio and manual slots intact',()=>{
  const storage=new MemoryStorage(),oldKeys=['black-box-protocol-meta-v1','black-box-protocol-settings-v1',SAVE_STORAGE_KEY];
  for(const key of oldKeys)storage.setItem(key,`untouched:${key}`);
  const store=createRoundRecapPreferences({storage});store.getState().setPopupsEnabled(false);store.getState().reset();
  assert.equal(store.getState().popupsEnabled,true);assert.equal(storage.getItem(ROUND_RECAP_SETTINGS_KEY),null);
  for(const key of oldKeys)assert.equal(storage.getItem(key),`untouched:${key}`);
});
test('blocked local storage cannot prevent toggling popups in the current match',()=>{
  const storage:StateStorage={getItem(){throw Error('blocked');},setItem(){throw Error('quota');},removeItem(){throw Error('blocked');}};
  const store=createRoundRecapPreferences({storage});store.getState().setPopupsEnabled(false);assert.equal(store.getState().popupsEnabled,false);
  assert.doesNotThrow(()=>store.getState().reset());assert.equal(store.getState().popupsEnabled,true);
});
test('async storage failures are swallowed instead of producing an unhandled rejection',async()=>{
  const storage:StateStorage={getItem:()=>Promise.reject(Error('read')),setItem:()=>Promise.reject(Error('write')),removeItem:()=>Promise.reject(Error('remove'))};
  const store=createRoundRecapPreferences({storage});store.getState().setPopupsEnabled(false);store.getState().reset();
  await new Promise<void>(resolve=>setImmediate(resolve));assert.equal(store.getState().popupsEnabled,true);
});
test('invalid preference setters reject rather than persisting a truthy non-boolean',()=>{
  const storage=new MemoryStorage(),store=createRoundRecapPreferences({storage});
  assert.throws(()=>store.getState().setPopupsEnabled('false' as unknown as boolean));assert.equal(storage.getItem(ROUND_RECAP_SETTINGS_KEY),null);
});
test('Space, Enter and Escape are recognized once, while held keys cannot advance multiple rounds',()=>{
  for(const key of [' ','Enter','Escape']){assert.equal(isRecapDismissKey({key,repeat:false}),true);assert.equal(isRecapDismissKey({key,repeat:true}),false);}
  for(const key of ['Tab','ArrowRight','a','Spacebar'])assert.equal(isRecapDismissKey({key,repeat:false}),false);
});
test('receipt review replaces an existing drawer instead of stacking inaccessible overlays',()=>{
  let s=drawerReducer(emptyDrawerState(),{type:'OPEN',kind:'ledger'});
  s=drawerReducer(s,{type:'OPEN',kind:'recap'});assert.deepEqual(s,{active:'recap'});
  assert.deepEqual(readDrawerState(JSON.parse(JSON.stringify(s))),s);
  s=drawerReducer(s,{type:'TOGGLE',kind:'recap'});assert.deepEqual(s,{active:null});
});

test('black-and-white emits no receipt before reveal, then reports the exact score change without private card reads',()=>{
  assert.equal(buildBlackWhiteRecap(wrap('blackAndWhite',createMatch()),pair),null);
  const s=structuredClone(blackWhite);for(const key of ['hands','committed','peekInfo'])forbid(s,key);
  const r=buildBlackWhiteRecap(wrap('blackAndWhite',s),pair)!;
  assert.equal(r.winnerTitle,`${pair[0]!.name} 胜`);assert.equal(r.playerDelta,'+1 分 → 1 分');assert.match(r.reasonSummary,/白牌按大数胜出/);
  assert.ok(!JSON.stringify(r).includes('committed'));assert.ok(!JSON.stringify(r).includes('hands'));
});
test('black-and-white a tied regular round adds zero and cannot inherit the preceding winner',()=>{
  const first=playBlackWhite(createMatch(),8,0),second=playBlackWhite(advanceRound(first),4,4);
  const r=buildBlackWhiteRecap(wrap('blackAndWhite',second),pair)!;
  assert.equal(r.winnerTitle,'本轮平局');assert.equal(r.playerDelta,'±0 分 → 1 分');assert.ok(r.highlights.every(h=>!h.winner));
});
test('black-and-white public recap accepts the hosted wrapper and respects the actual participant pair',()=>{
  const players=createConfiguredSeason('receipt-pair',createSeasonConfig('grand_5d','pro',17)).players;
  const foe=players.at(-1)!;const runtime=wrap('blackAndWhite',{match:blackWhite});runtime.ui={participantIds:['human',foe.id]};
  const r=buildBlackWhiteRecap(runtime,players)!;
  assert.deepEqual(r.highlights.map(h=>h.actorId),['human',foe.id]);assert.equal(r.highlights[1]!.name,foe.name);
  assert.equal(buildBlackWhiteRecap(wrap('different-game',blackWhite),players),null);
});
test('black-and-white drawn overtime keeps its own null result and a distinct receipt from the last regular winner',()=>{
  let s=createMatch();
  for(let i=0;i<9;i++){if(i)s=advanceRound(s);s=playBlackWhite(s,i as CardValue,(8-i) as CardValue);}
  assert.equal(s.status,'TIEBREAK');assert.equal(s.history.at(-1)!.winner,'human');assert.deepEqual(s.scores,{human:4,ai:4});
  const normal=buildBlackWhiteRecap(wrap('blackAndWhite',s),pair)!;
  s=resolveTiebreak(s,()=>.5);const draw=buildBlackWhiteRecap(wrap('blackAndWhite',s),pair)!;
  assert.notEqual(draw.id,normal.id);assert.equal(draw.winnerTitle,'本轮平局');assert.match(draw.reasonSummary,/双方抽牌相同/);
  assert.ok(draw.highlights.every(h=>h.delta===0&&!h.winner));assert.equal(draw.playerDelta,'±0 分 → 4 分');
  let count=0;s=resolveTiebreak(s,()=>count++===0?.99:0);const win=buildBlackWhiteRecap(wrap('blackAndWhite',s),pair)!;
  assert.notEqual(win.id,draw.id);assert.match(win.roundLabel,/加赛第 2 次/);assert.equal(win.winnerTitle,`${pair[0]!.name} 胜`);
  assert.ok(win.highlights.every(h=>h.delta===0));assert.equal(win.playerDelta,'±0 分 → 4 分');
});

function savedRun(ui?:Record<string,unknown>):RunSnapshot {
  const season=createConfiguredSeason('receipt-save',createSeasonConfig('grand_5d','pro',341)),matchId=`${season.sessionId}-duel-1`;
  const runtime={...wrap('blackAndWhite',blackWhite,matchId),...(ui?{ui}:{})};
  if(!ui)delete runtime.ui;
  return {season,runtimeSnapshots:{[matchId]:runtime},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:1};
}
test('automatic and three manual slots preserve acknowledged public receipts alongside existing runtime UI and RNG',()=>{
  const storage=new MemoryStorage(),store=createSaveStore({storage}),r=receipt();
  const recap=dismissRecap(syncRecapState(undefined,r),r.id),saved=savedRun({roundRecap:recap,selected:null,existing:'preserved'});
  for(const slot of ['autosave','slot_1','slot_2','slot_3'] as const)assert.equal(store.getState().save(slot,saved),true);
  const loaded=createSaveStore({storage});
  for(const slot of ['autosave','slot_1','slot_2','slot_3'] as const){const run=loaded.getState().load(slot)!;const runtime=Object.values(run.runtimeSnapshots)[0]!;
    assert.equal(runtime.rngStep,17);assert.deepEqual(runtime.state,blackWhite);assert.equal(runtime.ui!.existing,'preserved');assert.deepEqual(readRecapState(runtime.ui!.roundRecap),recap);
  }
});
test('pre-3.4.1 save slots without any receipt field remain readable and are not mutated when preparing the last-round bar',()=>{
  const store=createSaveStore({storage:null}),saved=savedRun();assert.equal(store.getState().save('slot_1',saved),true);
  const loaded=store.getState().load('slot_1')!,runtime=Object.values(loaded.runtimeSnapshots)[0]!,before=JSON.stringify(loaded);
  const recap=syncRecapState(runtime.ui?.roundRecap,buildRoundRecap(runtime,loaded.season.players),true);
  assert.ok(recap.last);assert.equal(shouldAutoRecap(recap,true),false);assert.equal(JSON.stringify(loaded),before);
  assert.deepEqual(store.getState().load('slot_1'),loaded);
});
test('arena and endless checkpoints round-trip the same public receipt and dismissal across refresh',()=>{
  const r=receipt(),recap=dismissRecap(syncRecapState(undefined,r),r.id);
  const arena=createArena({gameId:'blackAndWhite',kind:'DEATH_MATCH',count:2,difficulty:'pro',seed:341,archetypes:['balanced'],modifierId:null},'receipt-arena');
  arena.current.runtime={...wrap('blackAndWhite',blackWhite,arena.current.matchId),ui:{roundRecap:recap}};
  const endless=Array.from({length:100},(_,seed)=>createEndlessRun(seed,'pro',false,`receipt-endless-${seed}`)).find(run=>run.current.gameId==='blackAndWhite')!;
  assert.ok(endless,'deterministic pool includes a black-and-white round');
  endless.current.runtime={...wrap('blackAndWhite',blackWhite,endless.current.matchId),ui:{roundRecap:recap}};
  const result=parseModeSaves(serializeModeSaves({...emptyModeSaves(),arena,endless}));
  assert.equal(result.notice,null);assert.deepEqual(result.state.arena!.current.runtime!.ui!.roundRecap,recap);
  assert.deepEqual(result.state.endless!.current.runtime!.ui!.roundRecap,recap);
});
