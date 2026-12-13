import test from 'node:test';
import assert from 'node:assert/strict';
import type {StateStorage} from 'zustand/middleware';
import {createStickerStore} from '../src/archive/useStickerStore';
import {STICKER_STORAGE_KEY} from '../src/archive/stickerBook';
class MemoryStorage implements StateStorage {values=new Map<string,string>();getItem(key:string){return this.values.get(key)??null;}setItem(key:string,value:string){this.values.set(key,value);}removeItem(key:string){this.values.delete(key);}}
const game={matchId:'public-match',gameId:'blackAndWhite',scope:'arena' as const,stage:'finished' as const,deathMatch:true,outcome:'win' as const};
test('sticker persistence writes its independent namespace and preserves all historic save/meta bytes',()=>{
  const storage=new MemoryStorage();for(const key of ['black-box-protocol-saves-v2','black-box-protocol-meta-v1','black-box-coldroom-library-v1'])storage.values.set(key,`historic:${key}`);
  const original=new Map(storage.values),store=createStickerStore({storage,now:()=>4600});
  store.getState().observeGame(game);assert.equal(store.getState().pending.length,1);assert.ok(storage.values.has(STICKER_STORAGE_KEY));
  for(const [key,value] of original)assert.equal(storage.values.get(key),value);
  const restored=createStickerStore({storage,now:()=>4700});assert.equal(restored.getState().pending.length,0);assert.equal(restored.getState().data.unlocked.deathmatch_survivor?.unlockedAt,4600);
  assert.deepEqual(restored.getState().observeGame(game),[]);assert.equal(restored.getState().data.runs['arena:standalone']?.deathWins,1);
  restored.getState().reset();for(const [key,value] of original)assert.equal(storage.values.get(key),value);assert.equal(storage.values.has(STICKER_STORAGE_KEY),false);
});
test('historical retroactive stamps are silent, preserve original dates and do not queue replay toasts',()=>{
  const store=createStickerStore({storage:new MemoryStorage(),now:()=>4600});
  assert.deepEqual(store.getState().retroactive({library:{unlockedEndingIds:['hidden_forgotten_root']}}),['first_champion','ending_root_stamp']);
  assert.equal(store.getState().pending.length,0);assert.deepEqual(store.getState().retroactive({library:{unlockedEndingIds:['hidden_forgotten_root']}}),[]);
});
test('preview options are a strict no-write path through game, season and migration store methods',()=>{
  const storage=new MemoryStorage(),store=createStickerStore({storage});const before=JSON.stringify(store.getState().data);
  store.getState().observeGame(game,{preview:true});store.getState().retroactive({library:{unlockedEndingIds:['ending_solanine']}},{preview:true});
  assert.equal(JSON.stringify(store.getState().data),before);assert.equal(storage.values.size,0);assert.equal(store.getState().pending.length,0);
});
test('blocked or malformed sticker storage degrades to memory without resetting other namespaces',()=>{
  const store=createStickerStore({storage:{getItem(){throw Error('blocked');},setItem(){throw Error('quota');},removeItem(){throw Error('blocked');}}});
  assert.doesNotThrow(()=>store.getState().observeGame(game));assert.ok(store.getState().data.unlocked.deathmatch_survivor);assert.ok(store.getState().notice);
  const storage=new MemoryStorage();storage.values.set(STICKER_STORAGE_KEY,'{corrupt');const damaged=createStickerStore({storage});assert.deepEqual(damaged.getState().data.unlocked,{});assert.ok(damaged.getState().notice);
});
