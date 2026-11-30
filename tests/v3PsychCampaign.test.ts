import assert from 'node:assert/strict';
import test from 'node:test';
import {createConfiguredSeason,createSeason} from '../src/season/engine';
import {createSeasonConfig} from '../src/v2/types';
import {evolvePsyche} from '../src/v3/psychology/engine';
import {ensureCampaignPsychology,writeCampaignPsyches,takeRuntimePsychology,syncCampaignPsychology,psycheMap} from '../src/v3/psychology/campaign';
import {preparePsychPlayers} from '../src/v3/psychology/runtime';
import {createMatch} from '../src/minigames/blackAndWhite/engine';
import {createSaveStore} from '../src/store/useSaveStore';
import {SAVE_STORAGE_KEY,isRunSnapshot,type RunSnapshot} from '../src/v2/saves';
import type {SeasonState} from '../src/types/season';
import type {PluginRuntimeSnapshot} from '../src/v2/pluginTypes';
import type {PieceItem} from '../src/types/game';

const season=()=>createConfiguredSeason('psych-campaign',createSeasonConfig('grand_5d','pro',191));
const npc=(s:SeasonState)=>s.players.find(p=>!p.isHuman)!;
const piece=(id:string):PieceItem=>({id,source:'TRADE',glyphId:'NONE',isFlipped:false,rotation:0});
const funded=()=>{const s=season();return {...s,players:s.players.map(p=>({...p,pieces:[piece(`piece-${p.id}`)]}))};};
const run=(s:SeasonState):RunSnapshot=>({season:s,runtimeSnapshots:{},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:1});

test('v3 campaign adds defaults to configured old M1 saves without changing money, AP, seed or schedule',()=>{
  const old=season();old.players.forEach(p=>delete p.psyche);const before=JSON.stringify(old),next=ensureCampaignPsychology(old);
  assert.equal(JSON.stringify(old),before);assert.ok(next.players.every(p=>p.psyche?.version===1));assert.deepEqual(next.relationships,old.relationships);assert.deepEqual(next.mainSchedule,old.mainSchedule);assert.equal(next.rngStep,old.rngStep);assert.equal(next.actionPoints,old.actionPoints);assert.deepEqual(next.players.map(p=>p.pieces),old.players.map(p=>p.pieces));
});
test('v3 pure legacy unconfigured fixtures preserve identity and behavior until psychology is enabled',()=>{
  const old=createSeason('legacy-psych');old.players.forEach(p=>delete p.psyche);assert.equal(ensureCampaignPsychology(old),old);assert.equal(syncCampaignPsychology(old,old),old);
});
test('v3 campaign imports signed relationship trust linearly while retaining all other directed edges',()=>{
  const old=season(),target=npc(old).id;old.relationships[target]!.human={...old.relationships[target]!.human!,trust:-70,grudge:37};const before=JSON.stringify(old.relationships),next=ensureCampaignPsychology(old),p=next.players.find(p=>p.id===target)!;
  assert.equal(p.psyche!.trust,15);assert.equal(p.psyche!.grudge,37);assert.equal(JSON.stringify(next.relationships),before);
});
test('v3 campaign exact hidden values are resynchronized from authoritative existing relationship changes',()=>{
  let old=ensureCampaignPsychology(season()),target=npc(old).id;old={...old,relationships:{...old.relationships,[target]:{...old.relationships[target],human:{...old.relationships[target]!.human!,trust:60,grudge:52}}}};
  const next=ensureCampaignPsychology(old),p=next.players.find(p=>p.id===target)!;assert.equal(p.psyche!.trust,80);assert.equal(p.psyche!.grudge,52);assert.equal(p.psyche!.panic,npc(old).psyche!.panic);
});
test('v3 writing psychological outcomes updates only NPC-to-human relationship and legacy memory fields',()=>{
  const old=ensureCampaignPsychology(season()),target=npc(old),before=JSON.stringify(old),psyche={...target.psyche!,trust:25,grudge:81,panic:72},next=writeCampaignPsyches(old,[{...target,psyche}]),saved=next.players.find(p=>p.id===target.id)!;
  assert.equal(next.relationships[target.id]!.human!.trust,-50);assert.equal(next.relationships[target.id]!.human!.grudge,81);assert.equal(saved.memory.trustTowardPlayer,-50);assert.equal(saved.memory.grudgeByTarget.human,81);assert.equal(saved.psyche!.panic,72);
  assert.deepEqual(next.relationships.human,old.relationships.human);assert.deepEqual(next.relationships[target.id]!['lu-xiao'],old.relationships[target.id]!['lu-xiao']);assert.equal(JSON.stringify(old),before);
});
test('v3 human psychology is descriptive metadata and never rewrites the player choices or directional relations',()=>{
  const old=ensureCampaignPsychology(season()),human=old.players.find(p=>p.isHuman)!,next=writeCampaignPsyches(old,[{...human,psyche:{...human.psyche!,trust:0,grudge:100,panic:99}}]);
  assert.equal(next.players.find(p=>p.isHuman)!.psyche!.panic,99);assert.deepEqual(next.relationships,old.relationships);assert.deepEqual(next.players.find(p=>p.isHuman)!.memory,human.memory);assert.deepEqual(next.contracts,old.contracts);assert.equal(next.actionPoints,old.actionPoints);
});
test('v3 old or malformed checkpoint version markers cannot write psychology back to campaign',()=>{
  const old=ensureCampaignPsychology(season()),players=preparePsychPlayers(old.players).map(p=>({...p,psyche:{...p.psyche!,panic:99}}));
  for(const marker of [undefined,0,'1',2]){const r:PluginRuntimeSnapshot={pluginId:'blindAuction',matchId:old.mainMatchId,state:{players},rngStep:0,profileDelta:{},ui:{psychologyVersion:marker}};assert.equal(takeRuntimePsychology(old,r),old);}
});
test('v3 marked checkpoints write only allowlisted matching NPC cognition and preserve sealed gameplay state',()=>{
  const old=ensureCampaignPsychology(season()),target=npc(old),players=old.players.map(p=>p.id===target.id?{...p,psyche:{...p.psyche!,trust:20,grudge:65,panic:91}}:p),state={players,bids:{human:13},cards:{human:8}},r:PluginRuntimeSnapshot={pluginId:'blindAuction',matchId:old.mainMatchId,state,rngStep:17,profileDelta:{},ui:{psychologyVersion:1}},before=JSON.stringify(r),next=takeRuntimePsychology(old,r);
  assert.equal(next.players.find(p=>p.id===target.id)!.psyche!.panic,91);assert.equal(next.relationships[target.id]!.human!.trust,-60);assert.equal(JSON.stringify(r),before);assert.equal(next.rngStep,old.rngStep);assert.equal(next.phase,old.phase);
});
test('v3 bare black-and-white checkpoint uses saved psycheActors without requiring engine player arrays',()=>{
  const old=ensureCampaignPsychology(season()),target=npc(old),psyche=evolvePsyche(target.psyche!,target,{id:'dm-pressure',kind:'DM_PRESSURE',day:1,gameId:'blackAndWhite'}),r:PluginRuntimeSnapshot={pluginId:'blackAndWhite',matchId:`${old.sessionId}-duel-1`,state:createMatch(),rngStep:8,profileDelta:{},ui:{psychologyVersion:1,psycheActors:[{id:target.id,psyche}]}};
  const next=takeRuntimePsychology(old,r);assert.ok(next.players.find(p=>p.id===target.id)!.psyche!.memoryTags.some(m=>m.kind==='humiliated_in_dm'));assert.equal(next.players.find(p=>p.id===target.id)!.psyche!.panic,psyche.panic);assert.equal(next.players.length,8);
});
test('v3 genuine player-to-NPC social transfer records SAVED memory and trust without minting extra currency',()=>{
  const old=ensureCampaignPsychology(funded()),target=npc(old).id,raw={...old,players:old.players.map(p=>p.isHuman?{...p,pieces:[]}:p.id===target?{...p,pieces:[...p.pieces,piece('gift')]}:p)},next=syncCampaignPsychology(old,raw,{kind:'TRADE',targetId:target}),saved=next.players.find(p=>p.id===target)!;
  assert.ok(saved.psyche!.memoryTags.some(m=>m.kind==='saved_by_player'&&m.targetId==='human'));assert.ok(saved.psyche!.trust>50);assert.equal(next.players.reduce((n,p)=>n+p.pieces.length,0),8);assert.equal(next.actionPoints,old.actionPoints);
});
test('v3 NPC prize income or unrelated NPC transfer is not falsely remembered as player rescue',()=>{
  const old=ensureCampaignPsychology(funded()),target=npc(old).id;
  for(const raw of [{...old,phase:'MAIN_MATCH' as const,players:old.players.map(p=>p.id===target?{...p,pieces:[...p.pieces,piece('award')]}:p)},
    {...old,players:old.players.map(p=>p.id===target?{...p,pieces:[...p.pieces,piece('npc-transfer')]}:p.id==='lu-xiao'?{...p,pieces:[]}:p)}]){
    const next=syncCampaignPsychology(old,raw);assert.ok(!next.players.find(p=>p.id===target)!.psyche!.memoryTags.some(m=>m.kind==='saved_by_player'));
  }
});
test('v3 committed social probe adds pressure and a dated memory while unchanged rejected action does not',()=>{
  const old=ensureCampaignPsychology(season()),target=npc(old).id,raw={...old,actionPoints:old.actionPoints-1,rngStep:(old.rngStep??0)+1},next=syncCampaignPsychology(old,raw,{kind:'PROBE',targetId:target}),p=next.players.find(p=>p.id===target)!;
  assert.ok(p.psyche!.panic>old.players.find(p=>p.id===target)!.psyche!.panic);assert.ok(p.psyche!.memoryTags.some(m=>m.kind==='pushed_under_pressure'&&m.day===1));assert.ok(!syncCampaignPsychology(old,old,{kind:'PROBE',targetId:target}).players.find(p=>p.id===target)!.psyche!.memoryTags.length);
});
test('v3 repeated social outcome synchronization is idempotent without relying on returned object identity',()=>{
  const old=ensureCampaignPsychology(season()),target=npc(old).id,raw={...old,actionPoints:old.actionPoints-1},first=syncCampaignPsychology(old,raw,{kind:'PROBE',targetId:target}),sameEvent=syncCampaignPsychology(old,first,{kind:'PROBE',targetId:target}),steady=syncCampaignPsychology(first,first);
  assert.deepEqual(psycheMap(sameEvent.players),psycheMap(first.players));assert.deepEqual(psycheMap(steady.players),psycheMap(first.players));assert.deepEqual(sameEvent.relationships,first.relationships);
});
test('v3 nomination increases only the nominated NPC pressure and leaves player actions unrestricted',()=>{
  const old=ensureCampaignPsychology(season()),target=npc(old).id,raw={...old,phase:'DEATH_MATCH' as const,duelId:1,eliminationPair:['human',target] as [string,string]},next=syncCampaignPsychology(old,raw),n=next.players.find(p=>p.id===target)!;
  assert.ok(n.psyche!.panic>old.players.find(p=>p.id===target)!.psyche!.panic);assert.equal(next.players.find(p=>p.isHuman)!.psyche!.panic,old.players.find(p=>p.isHuman)!.psyche!.panic);assert.equal(next.eliminationPair,raw.eliminationPair);assert.deepEqual(psycheMap(syncCampaignPsychology(next,next).players),psycheMap(next.players));
});
test('v3 immunity calms an NPC and public pieces reaching zero adds resource pressure once',()=>{
  const old=ensureCampaignPsychology(funded()),target=npc(old).id,immune=syncCampaignPsychology(old,{...old,players:old.players.map(p=>p.id===target?{...p,hasImmunity:true}:p)}),zero=syncCampaignPsychology(old,{...old,players:old.players.map(p=>p.id===target?{...p,pieces:[]}:p)});
  assert.ok(immune.players.find(p=>p.id===target)!.psyche!.panic<old.players.find(p=>p.id===target)!.psyche!.panic);assert.ok(zero.players.find(p=>p.id===target)!.psyche!.panic>old.players.find(p=>p.id===target)!.psyche!.panic);
});
test('v3 known broken player alliance creates directional memory and does not repeat on refresh',()=>{
  const old=ensureCampaignPsychology(season()),target=npc(old).id,contract={id:'campaign-pact',members:['human',target] as [string,string],dayCreated:1,scope:'NO_ATTACK' as const,isBroken:false,plannedBetrayerIds:[],revealedTo:['human',target]};old.contracts=[contract];
  const raw={...old,contracts:[{...contract,isBroken:true}],relationships:{...old.relationships,[target]:{...old.relationships[target],human:{...old.relationships[target]!.human!,trust:-30,grudge:30}}}},next=syncCampaignPsychology(old,raw),saved=next.players.find(p=>p.id===target)!;
  assert.ok(saved.psyche!.memoryTags.some(m=>m.kind==='betrayed_by_player'));assert.deepEqual(psycheMap(syncCampaignPsychology(next,next).players),psycheMap(next.players));
});
test('v3 psycheMap excludes unknown player fields and returns fresh saved copies',()=>{
  const old=ensureCampaignPsychology(season()),map=psycheMap(old.players),target=npc(old).id;
  assert.equal(Object.keys(map).length,8);assert.ok(!('name' in map[target]!));map[target]!.panic=99;assert.notEqual(old.players.find(p=>p.id===target)!.psyche!.panic,99);
});
test('v3 campaign cognition round-trips through existing schema slots without touching permanent namespaces',()=>{
  const values=new Map<string,string>([['black-box-protocol-meta-v1','archives-puzzle-profile-badge'],['black-box-protocol-settings-v1','mute'],['black-box-protocol-dossiers-v2','dossiers'],['black-box-protocol-progress-v2','honors']]);
  const storage={getItem:(key:string)=>values.get(key)??null,setItem:(key:string,value:string)=>{values.set(key,value);},removeItem:(key:string)=>{values.delete(key);}};
  const old=ensureCampaignPsychology(season()),target=npc(old),changed=writeCampaignPsyches(old,[{...target,psyche:evolvePsyche(target.psyche!,target,{id:'saved',kind:'SAVED',day:1,gameId:'social'})}]),snapshot=run(changed);assert.equal(isRunSnapshot(snapshot),true);
  const store=createSaveStore({storage});assert.equal(store.getState().save('slot_1',snapshot),true);const restored=createSaveStore({storage}).getState().load('slot_1')!;assert.deepEqual(psycheMap(restored.season.players),psycheMap(changed.players));assert.ok(values.has(SAVE_STORAGE_KEY));
  assert.equal(values.get('black-box-protocol-meta-v1'),'archives-puzzle-profile-badge');assert.equal(values.get('black-box-protocol-settings-v1'),'mute');assert.equal(values.get('black-box-protocol-dossiers-v2'),'dossiers');assert.equal(values.get('black-box-protocol-progress-v2'),'honors');
});
