import assert from 'node:assert/strict';
import test from 'node:test';
import type {StateStorage} from 'zustand/middleware';
import {BACKGROUND_IDS,createBackground} from '../src/v32/backgrounds';
import {createPotatoStory} from '../src/story/potatoStory';
import {createFoodSeasonPlayers} from '../src/story/foodRoster';
import {createSeededRng} from '../src/utils/rng';
import {COLDROOM_SECRETS,SECRET_ROOM_NAMES,canDiscoverColdroomSecret,coldroomSecretContext,isSecretId,isSecretStage,resolveColdroomSecret,visibleColdroomSecrets,type SecretContext,type SecretStage} from '../src/coldroom/coldroomSecrets';
import {SECRET_STORAGE_KEY,createSecretStore,emptyColdroomSecrets,readColdroomSecrets} from '../src/coldroom/secretStore';

const expected=[
  ['egg_market_scale','potato_box',0],['egg_damp_soil','potato_box',0],['egg_box_mirror','potato_box',0],
  ['egg_photo_wall','central_hall',0],['egg_rule_poster','central_hall',0],
  ['egg_vent_draft','shelf_alcove',0],['egg_alliance_napkin','shelf_alcove',0],
  ['egg_wall_scratches','waiting_room',0],['egg_lucky_toothpick','waiting_room',0],
  ['egg_torn_menu','kitchen_door',0],['egg_claw_shadow','kitchen_door',0],['egg_sprout_memo','central_hall',0],
] as const;

function memoryStorage(initial:Record<string,string>={}) {
  const bank=new Map(Object.entries(initial)),writes:{key:string;value:string}[]=[],removed:string[]=[];
  const storage:StateStorage={getItem:key=>bank.get(key)??null,setItem:(key,value)=>{writes.push({key,value});bank.set(key,value);},removeItem:key=>{removed.push(key);bank.delete(key);}};
  return {bank,writes,removed,storage};
}

test('twelve authored secrets retain their stable room, stage and unique illustration metadata',()=>{
  assert.deepEqual(COLDROOM_SECRETS.map(secret=>[secret.id,secret.roomId,secret.minStage]),expected);
  assert.equal(new Set(COLDROOM_SECRETS.map(secret=>secret.id)).size,12);
  assert.equal(new Set(COLDROOM_SECRETS.map(secret=>secret.icon)).size,12);
  assert.equal(Object.keys(SECRET_ROOM_NAMES).length,5);
  for(const secret of COLDROOM_SECRETS){
    assert.ok(secret.title.trim());assert.ok(secret.hint.trim());assert.ok(SECRET_ROOM_NAMES[secret.roomId]);
    assert.equal(isSecretId(secret.id),true);
    assert.ok(resolveColdroomSecret(secret.id,{stage:secret.minStage})?.body.trim());
  }
});

for(const stage of [0,1,2] as const)test(`stage ${stage} exposes exactly its authorized secret cards`,()=>{
  const available=visibleColdroomSecrets({stage});
  assert.equal(available.length,12);
  for(const [id,,minimum] of expected){
    assert.equal(canDiscoverColdroomSecret(id,stage),minimum<=stage,id);
    assert.equal(resolveColdroomSecret(id,{stage})!==null,minimum<=stage,id);
    assert.equal(available.some(secret=>secret.id===id),minimum<=stage,id);
  }
});

test('unknown IDs and invalid stages cannot resolve or discover a secret',()=>{
  for(const id of [null,undefined,{},'', 'egg_unknown','__proto__']){
    assert.equal(isSecretId(id),false);assert.equal(canDiscoverColdroomSecret(id,2),false);assert.equal(resolveColdroomSecret(id,{stage:2}),null);
  }
  for(const stage of [-1,3,NaN,Infinity,'2',null,undefined]){
    assert.equal(isSecretStage(stage),false);assert.equal(canDiscoverColdroomSecret('egg_market_scale',stage),false);
    assert.deepEqual(visibleColdroomSecrets({stage:stage as SecretStage}),[]);
    assert.equal(resolveColdroomSecret('egg_box_mirror',{stage:stage as SecretStage}),null);
  }
});

test('early cards do not reveal either later kitchen object or the sprouting warning',()=>{
  const stage0=visibleColdroomSecrets({stage:0}).map(secret=>resolveColdroomSecret(secret.id,{stage:0}));
  const stage1=visibleColdroomSecrets({stage:1}).map(secret=>resolveColdroomSecret(secret.id,{stage:1}));
  assert.doesNotMatch(JSON.stringify(stage0),/白手套|质检警告|绿斑与新芽|土豆活不到最后/);
  assert.doesNotMatch(JSON.stringify(stage1),/质检警告|绿斑与新芽|土豆活不到最后/);
});

test('the live mirror combines every real potato stage with all three quality stickers',()=>{
  const stageWords=['沾泥的黄皮土豆','表皮悄悄泛出微绿','新芽已经探了头'];
  const qualityWords=['高山带泥薯','菜场特价薯','货架磕碰薯'];
  const outputs=new Set<string>();
  for(const stage of [0,1,2] as const)for(const [index,qualityId] of BACKGROUND_IDS.entries()){
    const mirror=resolveColdroomSecret('egg_box_mirror',{stage,qualityId})!;
    assert.ok(mirror.body.includes(stageWords[stage]));assert.ok(mirror.body.includes(qualityWords[index]));outputs.add(mirror.body);
    for(const other of qualityWords.filter(word=>word!==qualityWords[index]))assert.ok(!mirror.body.includes(other));
    if(stage===0)assert.doesNotMatch(mirror.body,/微绿|绿斑|新芽/);
    if(stage===1)assert.doesNotMatch(mirror.body,/新芽/);
  }
  assert.equal(outputs.size,9);
  assert.match(resolveColdroomSecret('egg_box_mirror',{stage:0})!.body,/NO.09.*品相贴纸还在等核验/);
});

test('the photo wall starts empty and copies only supplied public elimination receipts once',()=>{
  assert.equal(resolveColdroomSecret('egg_photo_wall',{stage:0})!.body,'今日冷库尚未开张，大家都很体面');
  const photos=Object.freeze([
    Object.freeze({id:'lin-mo',name:'霜降和牛',quote:'已经公开的告别。',hiddenIntent:'never display this'}),
    Object.freeze({id:'lin-mo',name:'重复照片',quote:'重复台词'}),
    Object.freeze({id:'su-wan',name:'紫皮洋葱'}),
    Object.freeze({id:'',name:'无效'}),Object.freeze({id:'bad-name',name:'  '}),null,
  ]);
  const context=Object.freeze({stage:0,eliminated:photos}) as unknown as SecretContext;
  const before=JSON.stringify(context),wall=resolveColdroomSecret('egg_photo_wall',context)!;
  assert.deepEqual(wall.photos,[{id:'lin-mo',name:'霜降和牛',quote:'已经公开的告别。'},{id:'su-wan',name:'紫皮洋葱'}]);
  assert.equal(JSON.stringify(context),before);assert.doesNotMatch(JSON.stringify(wall),/hiddenIntent|never display|重复台词/);
});

function seasonContextFixture(){
  const players=createFoodSeasonPlayers(4,createSeededRng(47),['lin-mo','su-wan','chen-yu']);
  const season={players,storyState:createPotatoStory('secrets-47'),background:createBackground('forensic_auditor'),log:[] as string[]};
  return season;
}

test('season context shows only announced eliminated NPCs and their actual last public receipt',()=>{
  const season=seasonContextFixture();
  season.players=season.players.map(player=>({...player,isAlive:player.id!=='lin-mo'&&player.id!=='su-wan'&&player.id!=='human'}));
  season.log=[
    'NO.01 霜降和牛 · 正在送往风味处理。早先公开的告别。',
    'NO.04 朝天椒 · 正在送往风味处理。存活者的旧句不能成为照片。',
    'NO.01 霜降和牛 · 正在送往风味处理。最后确认的告别。',
  ];
  const before=JSON.stringify(season),context=coldroomSecretContext(season);
  assert.deepEqual(context.eliminated,[{id:'lin-mo',name:'霜降和牛',quote:'最后确认的告别。'},{id:'su-wan',name:'紫皮洋葱'}]);
  assert.equal(context.qualityId,'forensic_auditor');assert.equal(context.stage,0);
  assert.equal(JSON.stringify(season),before);
  assert.doesNotMatch(JSON.stringify(context),/human|朝天椒|旧句|personality|grudge|pieces|contracts|rng/);
});

test('appearance context uses the saved evolution stage and quality without inferring from elimination counts',()=>{
  const season=seasonContextFixture();
  season.players=season.players.map(player=>({...player,isAlive:player.isHuman,...(player.isHuman?{background:createBackground('debt_broker')}:{})}));
  assert.equal(coldroomSecretContext(season).stage,0);
  assert.equal(coldroomSecretContext(season).qualityId,'debt_broker');
  for(const stage of [0,1,2] as const){season.storyState.potatoStage=stage;assert.equal(coldroomSecretContext(season).stage,stage);}
  assert.equal(coldroomSecretContext({...season,storyState:undefined}).stage,0);
  assert.equal(coldroomSecretContext({...season,storyState:{...season.storyState,potatoStage:99 as SecretStage}}).stage,0);
});

test('legacy and absent collection data become a fresh empty journal without mutating the old save',()=>{
  const old=Object.freeze({version:4,nodes:['prologue'],roster:{human:{appearances:3}},slots:{autosave:{stage:2}},rngStep:45});
  const before=JSON.stringify(old);
  for(const value of [undefined,null,'old archive',0,[],old])assert.deepEqual(readColdroomSecrets(value),emptyColdroomSecrets());
  assert.equal(JSON.stringify(old),before);
  const first=emptyColdroomSecrets(),second=emptyColdroomSecrets();first.discoveredColdroomSecrets.push('egg_market_scale');assert.deepEqual(second.discoveredColdroomSecrets,[]);
});

test('collection migration rejects unknown IDs and invalid dates, deduplicates and keeps authored order',()=>{
  const old={version:1,discoveredColdroomSecrets:['egg_sprout_memo','unknown','egg_market_scale','egg_market_scale',42,'egg_damp_soil'],discoveredAt:{egg_sprout_memo:100,egg_market_scale:0,egg_damp_soil:-1,unknown:12}};
  const data=readColdroomSecrets(old);
  assert.deepEqual(data.discoveredColdroomSecrets,['egg_market_scale','egg_damp_soil','egg_sprout_memo']);
  assert.deepEqual(data.discoveredAt,{egg_market_scale:0,egg_sprout_memo:100});
  assert.deepEqual(readColdroomSecrets(JSON.parse(JSON.stringify(data))),data);
  for(const invalid of [NaN,Infinity,'123',null])assert.deepEqual(readColdroomSecrets({discoveredColdroomSecrets:['egg_market_scale'],discoveredAt:{egg_market_scale:invalid}}).discoveredAt,{});
});

test('discovery persists once, reloads all stages and never rewrites unrelated storage namespaces',()=>{
  const unrelated={'black-box-protocol-v2-saves':'original autosave and three slots','black-box-coldroom-library-v1':'original chapters','black-box-meta':'original profile'};
  const memory=memoryStorage(unrelated),store=createSecretStore({storage:memory.storage,now:()=>47_000});
  assert.equal(memory.writes.length,0);
  for(const secret of [...COLDROOM_SECRETS].reverse()){
    assert.equal(store.getState().discover(secret.id,secret.minStage),true);
    assert.equal(store.getState().discover(secret.id,2),false);
  }
  assert.equal(memory.writes.length,12);assert.ok(memory.writes.every(write=>write.key===SECRET_STORAGE_KEY));
  assert.deepEqual(store.getState().data.discoveredColdroomSecrets,COLDROOM_SECRETS.map(secret=>secret.id));
  assert.equal(Object.keys(store.getState().data.discoveredAt).length,12);
  assert.ok(Object.values(store.getState().data.discoveredAt).every(time=>time===47_000));
  assert.deepEqual(createSecretStore({storage:memory.storage}).getState().data,store.getState().data);
  for(const [key,value] of Object.entries(unrelated))assert.equal(memory.bank.get(key),value);
  store.getState().reset();assert.deepEqual(store.getState().data,emptyColdroomSecrets());assert.deepEqual(memory.removed,[SECRET_STORAGE_KEY]);
  for(const [key,value] of Object.entries(unrelated))assert.equal(memory.bank.get(key),value);
});

test('preview discovery and failed stage guards cannot change memory, timestamps or durable storage',()=>{
  const initial=readColdroomSecrets({discoveredColdroomSecrets:['egg_market_scale'],discoveredAt:{egg_market_scale:123}});
  const memory=memoryStorage({[SECRET_STORAGE_KEY]:JSON.stringify(initial)}),store=createSecretStore({storage:memory.storage,now:()=>999});
  const before=store.getState().data,raw=memory.bank.get(SECRET_STORAGE_KEY);
  for(const stage of [0,1,2] as const)for(const secret of COLDROOM_SECRETS)assert.equal(store.getState().discover(secret.id,stage,{preview:true}),false);
  assert.equal(store.getState().discover('egg_claw_shadow',-1 as SecretStage),false);assert.equal(store.getState().discover('egg_sprout_memo',3 as SecretStage),false);
  assert.equal(store.getState().discover('unknown',2),false);assert.equal(store.getState().discover('egg_damp_soil',3 as SecretStage),false);
  assert.strictEqual(store.getState().data,before);assert.equal(memory.bank.get(SECRET_STORAGE_KEY),raw);assert.equal(memory.writes.length,0);
  assert.equal(store.getState().discover('egg_claw_shadow',1),true);assert.equal(store.getState().discover('egg_sprout_memo',2),true);
  assert.equal(store.getState().data.discoveredAt.egg_market_scale,123);
});

test('invalid legacy storage and blocked storage stay usable without inventing discoveries',()=>{
  for(const raw of ['{not json',JSON.stringify({slots:{autosave:'old'}})]){
    const memory=memoryStorage({[SECRET_STORAGE_KEY]:raw}),store=createSecretStore({storage:memory.storage});
    assert.deepEqual(store.getState().data,emptyColdroomSecrets());assert.equal(memory.writes.length,0);
    assert.equal(store.getState().discover('egg_market_scale',0),true);
  }
  const blocked=createSecretStore({storage:{getItem:()=>{throw Error('read unavailable');},setItem:()=>{throw Error('write unavailable');},removeItem:()=>{throw Error('remove unavailable');}},now:()=>123});
  assert.deepEqual(blocked.getState().data,emptyColdroomSecrets());assert.ok(blocked.getState().notice);
  assert.equal(blocked.getState().discover('egg_damp_soil',0),true);assert.match(blocked.getState().notice!,/本次会话/);
  assert.deepEqual(blocked.getState().data.discoveredColdroomSecrets,['egg_damp_soil']);blocked.getState().reset();assert.deepEqual(blocked.getState().data,emptyColdroomSecrets());
});

test('memory-only discovery supports canonical stage progression and stays isolated between stores',()=>{
  const first=createSecretStore({storage:null,now:()=>5}),second=createSecretStore({storage:null});
  assert.equal(first.getState().discover('egg_sprout_memo',0),true);
  assert.equal(first.getState().discover('egg_sprout_memo',2),false);
  assert.equal(first.getState().discover('egg_sprout_memo',0),false);
  assert.deepEqual(first.getState().data.discoveredColdroomSecrets,['egg_sprout_memo']);assert.deepEqual(second.getState().data,emptyColdroomSecrets());
});
