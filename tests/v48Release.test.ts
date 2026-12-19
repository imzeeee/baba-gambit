import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {serviceWorkerSource,PWA_VERSION} from '../tools/pwa/offlineBuild';
import {GAME_CATALOGUE} from '../src/v40/catalog';
import {createPreferencesStore} from '../src/store/usePreferencesStore';
import {parseSaveSlots,serializeSaveSlots,emptySaveSlots} from '../src/v2/saves';

const read=(file:string)=>readFileSync(file,'utf8');
test('v4.8 release keeps every visible version trigger, lock and PWA namespace in sync',()=>{
 const version=JSON.parse(read('package.json')).version,lock=JSON.parse(read('package-lock.json'));
 assert.equal(version,'4.9.0');assert.equal(lock.version,version);assert.equal(lock.packages[''].version,version);assert.equal(PWA_VERSION,version);
 for(const file of ['src/App.tsx','src/v33/TitleMenu.tsx','src/v33/PhaseFrame.tsx','src/m2/SocialPhase.tsx','src/coldroom/ColdroomExploreView.tsx','src/release/GlobalDebugOverlay.tsx']){
  const triggers=[...read(file).matchAll(/aria-label="版本 v?([\d.]+)"/g)];assert.ok(triggers.length,file);assert.ok(triggers.every(m=>m[1]===version),file);
 }
 assert.match(read('README.md'),/BLACKBOX PROTOCOL · v4\.9\.0/);assert.match(read('PRD_BlackBox_v4_9.md'),/^# v4\.9\.0/m);
});
test('v4.8 README retains the public URL and three closed spoiler boundaries',()=>{
 const readme=read('README.md');assert.match(readme,/https:\/\/imzeeee.github.io\/baba-gambit\//);
 assert.equal((readme.match(/<details>/g)??[]).length,3);assert.equal((readme.match(/<\/details>/g)??[]).length,3);assert.doesNotMatch(readme,/<details[^>]*\bopen\b/);
 const visible=readme.replace(/<details>[\s\S]*?<\/details>/g,'');
 assert.doesNotMatch(visible,/米其林主厨|龙葵素|被遗忘的真梦|极速薯条优等生|The End\?/);
});
test('v4.8 art remains deployment-relative and the optional asset whitelist is independent of game state',()=>{
 const vite=read('vite.config.ts');assert.match(vite,/base: '\.\/'/);assert.match(vite,/__PIXEL_PUBLIC_ART__/);assert.match(vite,/\['title','story','origins'\]/);
 assert.match(read('tools/pwa/offlineBuild.ts'),/\.\/art\/title\//);assert.match(read('tools/pwa/offlineBuild.ts'),/\.\/art\/story\//);
 assert.match(read('.gitignore'),/^artifacts\/$/m);assert.match(read('.github/workflows/deploy.yml'),/npm ci/);
 const entries=readdirSync('public/art/title');assert.ok(entries.some(name=>/^title_bg\.jpe?g$/.test(name)));
});
test('PWA precaches only supplied title and story files and preserves repository scope',()=>{
 const files=['index.html','manifest.webmanifest','art/title/title_bg.jpeg','art/story/story_01.jpg'];
 const worker=serviceWorkerSource(PWA_VERSION,'0123456789abcdef',files);
 assert.match(worker,/VERSION="4\.9\.0"/);assert.ok(worker.includes('"./art/title/title_bg.jpeg"'));assert.ok(worker.includes('"./art/story/story_01.jpg"'));
 assert.ok(!worker.includes('story_02.jpg'));assert.match(worker,/self\.registration\.scope/);assert.doesNotMatch(worker,/skipWaiting\s*\(|localStorage|Math\.random/);
 assert.equal(worker,serviceWorkerSource(PWA_VERSION,'0123456789abcdef',files));
});
test('all sixty registered game descriptors retain shared-host coverage and their original split',()=>{
 assert.equal(GAME_CATALOGUE.length,60);assert.equal(GAME_CATALOGUE.filter(g=>g.kind==='main').length,30);assert.equal(GAME_CATALOGUE.filter(g=>g.kind==='knockout').length,30);
 assert.match(read('src/v3/psychology/PsychMatchHost.tsx'),/<BattleFrame/);
 assert.match(read('src/v40/RuntimeBoundary.tsx'),/PsychMatchHost|children|Suspense/);
});
test('old audio preferences and empty legacy save slots remain lossless across the visual release',()=>{
 const memory=new Map<string,string>(),storage={getItem:(key:string)=>memory.get(key)??null,setItem:(key:string,value:string)=>{memory.set(key,value);},removeItem:(key:string)=>{memory.delete(key);}};
 memory.set('v48-old',JSON.stringify({version:1,state:{soundEnabled:false}}));const prefs=createPreferencesStore({storage,storageKey:'v48-old'});
 assert.equal(prefs.getState().soundEnabled,false);assert.equal(prefs.getState().aiSpeed,'1x');prefs.getState().setAiSpeed('fast');prefs.getState().setReducedMotion(true);
 const restored=createPreferencesStore({storage,storageKey:'v48-old'});assert.equal(restored.getState().soundEnabled,false);assert.equal(restored.getState().aiSpeed,'fast');assert.equal(restored.getState().reducedMotion,true);
 const serialized=serializeSaveSlots(emptySaveSlots());assert.equal(serializeSaveSlots(parseSaveSlots(serialized).slots),serialized);
});
