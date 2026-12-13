import test from 'node:test';
import assert from 'node:assert/strict';
import {createConfiguredSeason} from '../src/season/engine';
import {createSeasonConfig} from '../src/v2/types';
import {createSaveStore} from '../src/store/useSaveStore';
import {useSeasonStore} from '../src/store/useSeasonStore';
import {useMetaStore} from '../src/store/useMetaStore';
import {createSaveRecord,emptySaveSlots,serializeSaveSlots,parseSaveSlots,SAVE_STORAGE_KEY,type RunSnapshot} from '../src/v2/saves';
import {encodeSeedCode,parseSeedCode} from '../src/season/seedCode';
const snapshot=(id:string):RunSnapshot=>({season:createConfiguredSeason(id,createSeasonConfig({rngSeed:460,modifierMode:'off'})),runtimeSnapshots:{},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:1});
test('saving a deliberate new challenge preserves all three legacy manual records exactly, without injecting optional defaults',()=>{
 const slots=emptySaveSlots();for(const id of ['autosave','slot_1','slot_2','slot_3'] as const){slots[id]=createSaveRecord(id,snapshot('old-'+id),'2026-12-13T00:00:00.000Z');delete slots[id]!.snapshot.season.config!.chefModifiers;}
 const manual=JSON.stringify([slots.slot_1,slots.slot_2,slots.slot_3]),data=new Map([[SAVE_STORAGE_KEY,serializeSaveSlots(slots)]]),store=createSaveStore({storage:{getItem:k=>data.get(k)??null,setItem:(k,v)=>{data.set(k,v);},removeItem:k=>{data.delete(k);}}});
 assert.equal(store.getState().save('autosave',snapshot('new-explicit-run')),true);const after=JSON.parse(data.get(SAVE_STORAGE_KEY)!);assert.equal(JSON.stringify([after.slots.slot_1,after.slots.slot_2,after.slots.slot_3]),manual);assert.equal(parseSaveSlots(data.get(SAVE_STORAGE_KEY)!).notice,null);
});
test('same challenge fixes rule salt and neutral historical profile but creates independent physical achievement receipts',()=>{
 const parsed=parseSeedCode(encodeSeedCode({rngSeed:460046,backgroundId:'forensic_auditor'}));if(!parsed.ok)throw Error(parsed.error);
 const previous=useMetaStore.getState().playerProfile;useMetaStore.setState({playerProfile:{...previous,bluffsAttempted:99,bluffOpportunities:100}});
 useSeasonStore.getState().startSeason(parsed.value.config);const one=useSeasonStore.getState().season;
 useSeasonStore.getState().startSeason(parsed.value.config);const two=useSeasonStore.getState().season;
 assert.equal(one.sessionId,two.sessionId);assert.notEqual(one.runInstanceId,two.runInstanceId);assert.equal(one.profileSnapshot?.bluffsAttempted,0);assert.deepEqual(one.players,two.players);assert.deepEqual(one.mainSchedule,two.mainSchedule);
 useSeasonStore.getState().startSeason(createSeasonConfig({rngSeed:460046}));assert.equal(useSeasonStore.getState().season.profileSnapshot?.bluffsAttempted,99);useMetaStore.setState({playerProfile:previous});
});
test('isolated chef trial restores original run and cannot save over any manual slot',()=>{
 const state=useSeasonStore.getState();state.startSeason(createSeasonConfig({rngSeed:460}));const before=JSON.stringify(useSeasonStore.getState().season);state.beginStoryPreview();state.startSeason(createSeasonConfig({rngSeed:46,chefModifiers:['master_chef_ai'],skipStory:true}),true);assert.equal(useSeasonStore.getState().debugSession,true);assert.equal(state.saveRun('slot_1'),false);state.exitGlobalDebug();assert.equal(JSON.stringify(useSeasonStore.getState().season),before);
});

test('a new random next season keeps selected chef conditions but clears the imported-challenge receipt',()=>{
 const config=createSeasonConfig({rngSeed:46,seedCodeImported:true,chefModifiers:['double_grudge'],modifierMode:'off'});useSeasonStore.getState().startSeason(config);useSeasonStore.getState().restart();const next=useSeasonStore.getState().season;assert.notEqual(next.config?.seedCodeImported,true);assert.deepEqual(next.config?.chefModifiers,['double_grudge']);assert.ok(next.sessionId.startsWith('season-'));
});

for(const difficulty of ['pro','god'] as const)test(`repeated ${difficulty} challenge has a fresh autosave identity while same-attempt stale revisions remain blocked`,()=>{
 const data=new Map<string,string>(),store=createSaveStore({storage:{getItem:k=>data.get(k)??null,setItem:(k,v)=>{data.set(k,v);},removeItem:k=>{data.delete(k);}}}),config=createSeasonConfig({rngSeed:46,difficulty,seedCodeImported:true});
 const first={...snapshot('placeholder'),season:createConfiguredSeason('physical-a',config),saveRevision:50},second={...snapshot('placeholder'),season:createConfiguredSeason('physical-b',config),saveRevision:1};assert.equal(first.season.sessionId,second.season.sessionId);
 assert.equal(store.getState().save('autosave',first),true);assert.equal(store.getState().save('autosave',second),true);const saved=parseSaveSlots(data.get(SAVE_STORAGE_KEY)!);assert.equal(saved.slots.autosave?.meta.runId,'physical-b');assert.equal(saved.slots.autosave?.snapshot.season.runInstanceId,'physical-b');
 assert.equal(store.getState().save('autosave',{...second,saveRevision:3}),true);const before=data.get(SAVE_STORAGE_KEY);assert.equal(store.getState().save('autosave',second),false);assert.equal(data.get(SAVE_STORAGE_KEY),before);
});
