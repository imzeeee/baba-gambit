import test from 'node:test';
import assert from 'node:assert/strict';
import {useSeasonStore} from '../src/store/useSeasonStore';
import {useSaveStore,createSaveStore} from '../src/store/useSaveStore';
import {createSeasonConfig} from '../src/v2/types';
import {createCaseLibrary} from '../src/v33/library';
import {syncMainline,advanceMainline,createMainlinePreview} from '../src/v33/mainline';
import {createConfiguredSeason} from '../src/season/engine';
import {enableM5Plugins} from '../src/m5/register';
enableM5Plugins();
const flush=async()=>{await Promise.resolve();await Promise.resolve();};

test('manual-slot deletion is durable and cannot remove the automatic record',()=>{
  const storage=new Map<string,string>(),store=createSaveStore({storage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>{storage.set(k,v);},removeItem:k=>{storage.delete(k);}}});
  const season=createConfiguredSeason('delete-case',createSeasonConfig('grand_5d','pro',33)),snapshot={season,runtimeSnapshots:{},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:1};
  for(const slot of ['autosave','slot_1','slot_2'] as const)assert.ok(store.getState().save(slot,snapshot));
  const automatic=JSON.stringify(store.getState().slots.autosave),second=JSON.stringify(store.getState().slots.slot_2);
  assert.equal(store.getState().remove('autosave'),false);assert.ok(store.getState().remove('slot_1'));assert.equal(store.getState().slots.slot_1,null);
  store.getState().refresh();assert.equal(store.getState().slots.slot_1,null);assert.equal(JSON.stringify(store.getState().slots.autosave),automatic);assert.equal(JSON.stringify(store.getState().slots.slot_2),second);
});

test('case library persists unlocked days and skip preference without overwriting other namespaces',()=>{
  const data=new Map([['old-meta','preserve']]),storage={getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>{data.set(k,v);},removeItem:(k:string)=>{data.delete(k);}};
  const library=createCaseLibrary(storage),base=createConfiguredSeason('library-case',createSeasonConfig('grand_5d','pro',33));
  const first=syncMainline(null,{...base,day:1,phase:'NIGHT_SHIFT'});library.getState().observe(first.mainline!.records);library.getState().observe(first.mainline!.records);library.getState().setSkipStory(true);
  const loaded=createCaseLibrary(storage);assert.equal(loaded.getState().records.length,1);assert.equal(loaded.getState().skipStory,true);assert.equal(data.get('old-meta'),'preserve');
  loaded.getState().reset();assert.equal(createCaseLibrary(storage).getState().records.length,0);assert.equal(data.get('old-meta'),'preserve');
});

for(const day of [1,2,3,4,5] as const)test(`Day ${day} isolated script preview restores the original run and all four slots on closing`,async()=>{
  useSeasonStore.getState().exitGlobalDebug();useSaveStore.getState().clearAll();useSeasonStore.getState().startSeason(createSeasonConfig('compact_3d','pro',33));await flush();
  for(const slot of ['slot_1','slot_2','slot_3'] as const)assert.ok(useSeasonStore.getState().saveRun(slot));
  const before=useSeasonStore.getState().season,saved=JSON.stringify(useSaveStore.getState().slots);
  useSeasonStore.getState().previewMainlineDay(day);let state=useSeasonStore.getState();assert.ok(state.debugSession&&state.mainlinePreview);assert.equal(state.season.mainline!.queue[0]!.day,day);assert.equal(state.season.players.length,8);
  state.finishMainline(state.season.mainline!.queue[0]!.id,true,state.loadEpoch);await flush();state=useSeasonStore.getState();assert.equal(state.debugSession,false);assert.equal(state.mainlinePreview,false);assert.deepEqual(state.season,before);assert.equal(JSON.stringify(useSaveStore.getState().slots),saved);
});

test('an obsolete mainline callback cannot consume the next season node',()=>{
  const base=createConfiguredSeason('scene-original',createSeasonConfig('grand_5d','pro',33)),first=createMainlinePreview(base,1),other=createMainlinePreview({...base,sessionId:'scene-next'},1);
  assert.equal(advanceMainline(other,first.mainline!.queue[0]!.id,true),other);
});
