import test from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {readFileSync} from 'node:fs';
import {readColdroomLibrary,useColdroomLibrary,COLDROOM_LIBRARY_KEY} from '../src/story/library';
import {ENDING_GALLERY} from '../src/story/endingGallery';
import {IngredientBanterContext,IngredientBanterSlot} from '../src/story/BanterContext';
import {INGREDIENT_BANTER} from '../src/story/ingredientBanter';
import ColdroomArchive,{EndingCollection} from '../src/story/ColdroomArchive';
import {PWA_VERSION,serviceWorkerSource} from '../tools/pwa/offlineBuild';

test('old coldroom library keeps chapters, appearance counts and receipts while adding empty banter progress',()=>{
 const old={nodes:['prologue','victory','eliminated'],roster:{human:{appearances:5,eliminations:2}},receipts:['old-entry']};
 const next=readColdroomLibrary(old);assert.deepEqual(next.nodes,old.nodes);assert.deepEqual(next.roster,old.roster);assert.deepEqual(next.receipts,old.receipts);
 assert.deepEqual(next.unlockedBanterIds,[]);assert.deepEqual(next.unlockedEndingIds,['ending_solanine','ending_eliminated']);assert.deepEqual(readColdroomLibrary(JSON.parse(JSON.stringify(next))),next);
});
test('malformed or unknown permanent IDs never create gallery entries',()=>{
 const data=readColdroomLibrary({nodes:['debug-secret'],unlockedBanterIds:['wagyu_radish','wagyu_radish','unknown'],unlockedEndingIds:['hidden_uprising','unknown']});
 assert.deepEqual(data.unlockedBanterIds,['wagyu_radish']);assert.deepEqual(data.unlockedEndingIds,['hidden_uprising']);assert.deepEqual(data.nodes,[]);
 assert.deepEqual(readColdroomLibrary(null).unlockedEndingIds,[]);
});
test('real banter receipts persist once, preview collection is inert, reset clears all new fields',()=>{
 const descriptor=Object.getOwnPropertyDescriptor(globalThis,'localStorage'),bank=new Map<string,string>();
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:(k:string)=>bank.get(k)??null,setItem:(k:string,v:string)=>bank.set(k,v),removeItem:(k:string)=>bank.delete(k)}});
 const before=useColdroomLibrary.getState().data;
 try{
  useColdroomLibrary.setState({data:readColdroomLibrary(null)});
  useColdroomLibrary.getState().collectBanter('wagyu_radish',true);assert.equal(bank.size,0);
  useColdroomLibrary.getState().collectBanter('wagyu_radish');const raw=bank.get(COLDROOM_LIBRARY_KEY)!;assert.ok(raw);
  useColdroomLibrary.getState().collectBanter('wagyu_radish');assert.equal(bank.get(COLDROOM_LIBRARY_KEY),raw);
  assert.deepEqual(readColdroomLibrary(JSON.parse(raw)).unlockedBanterIds,['wagyu_radish']);
  useColdroomLibrary.getState().reset();assert.equal(bank.size,0);assert.deepEqual(useColdroomLibrary.getState().data.unlockedBanterIds,[]);assert.deepEqual(useColdroomLibrary.getState().data.unlockedEndingIds,[]);
 }finally{useColdroomLibrary.setState({data:before});if(descriptor)Object.defineProperty(globalThis,'localStorage',descriptor);else Reflect.deleteProperty(globalThis,'localStorage');}
});
test('five ending slots mask all undiscovered titles and use the confirmed regular-death-match hint',()=>{
 const before=useColdroomLibrary.getState().data;useColdroomLibrary.setState({data:readColdroomLibrary(null)});
 try{const html=renderToStaticMarkup(createElement(ColdroomArchive,{onReplay:()=>assert.fail('SSR must never replay')}));assert.equal((html.match(/data-ending-slot=/g)??[]).length,5);for(const ending of ENDING_GALLERY)assert.ok(!html.includes(ending.title),ending.id);assert.match(html,/常规阶段避开全部淘汰赛/);assert.match(html,/终局决赛不计/);assert.match(html,/冷库冤家实录/);}finally{useColdroomLibrary.setState({data:before});}
});
test('a discovered ending is replayable and hidden slots keep their masks',()=>{
 const before=useColdroomLibrary.getState().data;useColdroomLibrary.setState({data:readColdroomLibrary({nodes:['hidden_uprising']})});
 try{const html=renderToStaticMarkup(createElement(EndingCollection,{unlockedIds:['hidden_uprising'],onReplay:()=>assert.fail('render only')}));assert.match(html,/冷库大起义：掀翻油锅/);assert.ok(!html.includes('墙角生根：被遗忘的真梦'));assert.ok(!html.includes('极速薯条优等生'));}finally{useColdroomLibrary.setState({data:before});}
});
test('banter slot is inert without presentation context and renders public data without collection during SSR',()=>{
 const empty=renderToStaticMarkup(createElement(IngredientBanterSlot));assert.match(empty,/data-ingredient-banter-slot/);assert.ok(!empty.includes('data-ingredient-banter='));
 let calls=0;const html=renderToStaticMarkup(createElement(IngredientBanterContext.Provider,{value:{banter:INGREDIENT_BANTER[0],onShown:()=>calls++,onDismiss:()=>calls++}},createElement(IngredientBanterSlot)));
 assert.match(html,/data-ingredient-banter="wagyu_radish"/);assert.match(html,/霜降和牛/);assert.equal(calls,0);
 for(const file of ['src/v31/BattleFrame.tsx','src/v33/PhaseFrame.tsx','src/m2/SocialPhase.tsx'])assert.match(readFileSync(file,'utf8'),/<IngredientBanterSlot\/>/);
});
test('v4.5 release, PWA and five badges are consistent and all hidden art imports stay dynamic',()=>{
 for(const file of ['package.json','package-lock.json'])assert.equal(JSON.parse(readFileSync(file,'utf8')).version,'4.5.0');assert.equal(PWA_VERSION,'4.5.0');
 const sw=serviceWorkerSource(PWA_VERSION,'0123456789abcdef',['index.html']);assert.match(sw,/VERSION="4\.5\.0"/);assert.ok(sw.includes("CACHE=PREFIX+'v'+VERSION"));
 for(const file of ['src/App.tsx','src/m2/SocialPhase.tsx','src/v33/TitleMenu.tsx','src/v33/PhaseFrame.tsx','src/release/GlobalDebugOverlay.tsx'])assert.ok(readFileSync(file,'utf8').includes('4.5.0'),file);
 const source=readFileSync('src/story/StorySceneArt.tsx','utf8');for(const name of ['UprisingRiot','UprisingEscape','RootRejected','RootSprout','SpeedrunFries'])assert.ok(source.includes(`lazy(()=>import('../art/hidden/${name}'))`));
 assert.match(readFileSync('.gitignore','utf8'),/^artifacts\/$/m);assert.match(readFileSync('vite.config.ts','utf8'),/base: '\.\/'/);
});
