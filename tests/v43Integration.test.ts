import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import PixelAvatar from '../src/components/pixel/PixelAvatar';
import {PotatoAppearanceContext} from '../src/story/appearance';
import {createConfiguredSeason} from '../src/season/engine';
import {createSeasonConfig} from '../src/v2/types';
import {startColdroom} from '../src/story/campaign';
import {createSaveRecord,emptySaveSlots,parseSaveSlots,serializeSaveSlots,SAVE_SLOT_IDS,type RunSnapshot} from '../src/v2/saves';
import FoodPortrait from '../src/story/FoodPortrait';
import {FOOD_NPC_PRESETS} from '../src/story/foodRoster';
import {activateBackground} from '../src/v32/backgroundCampaign';

test('v4.3 active release badges and documentation agree; spoiler folds stay closed',()=>{
 for(const file of ['package.json','src/App.tsx','src/v33/TitleMenu.tsx','src/v33/PhaseFrame.tsx','src/m2/SocialPhase.tsx','src/release/GlobalDebugOverlay.tsx','PRD_BlackBox_v4_3.md','README.md'])assert.ok(readFileSync(file,'utf8').includes('4.3.0'),file);
 const readme=readFileSync('README.md','utf8');assert.equal([...readme.matchAll(/<details\b/g)].length,3);assert.doesNotMatch(readme,/<details[^>]*\bopen\b/);assert.match(readme,/https:\/\/imzeeee.github.io\/baba-gambit\//);
 assert.equal(JSON.parse(readFileSync('package-lock.json','utf8')).packages[''].version,'4.3.0');
});

test('all current and old avatar seeds use the same numbered printed food API',()=>{
 for(const p of FOOD_NPC_PRESETS){const html=renderToStaticMarkup(createElement(PixelAvatar,{seed:p.id,name:p.name,emotion:'calm'}));assert.match(html,new RegExp(`data-food-number="${p.number}"`));assert.match(html,/data-riso-art="portrait"/);}
 const html=renderToStaticMarkup(createElement(PixelAvatar,{seed:'unknown-old-seed',emotion:'calm'}));assert.match(html,/data-riso-art="portrait"/);assert.equal(html,renderToStaticMarkup(createElement(PixelAvatar,{seed:'unknown-old-seed',emotion:'calm'})));
});

test('live public win, danger and elimination props dispatch visible expressions without hidden payloads',()=>{
 for(const [signals,mood]of [[{won:true},'smug'],[{isNominated:true},'panic'],[{chips:0},'panic'],[{eliminated:true},'eliminated']] as const){const html=renderToStaticMarkup(createElement(PixelAvatar,{seed:'human',emotion:'calm',...signals}));assert.match(html,new RegExp(`data-food-mood="${mood}"`));assert.doesNotMatch(html,/data-panic=|["']panic["']\s*:/);}
});

test('avatar appearance context forwards the saved potato stage and original quality ID',()=>{
 const html=renderToStaticMarkup(createElement(PotatoAppearanceContext.Provider,{value:{stage:2,qualityId:'debt_broker'}},createElement(PixelAvatar,{seed:'human',name:'黄皮土豆',emotion:'calm'})));
 assert.match(html,/data-potato-stage="2"/);assert.match(html,/data-quality-mark="price"/);
});

test('art rendering leaves old-save game state, PRNG, psychology and all four slots unchanged',()=>{
 const season=startColdroom(activateBackground(createConfiguredSeason('riso-save',createSeasonConfig({mode:'grand_5d',difficulty:'pro',rngSeed:43})),'forensic_auditor'));
 const snapshot:RunSnapshot={season,runtimeSnapshots:{},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:1};
 const slots=emptySaveSlots();for(const id of SAVE_SLOT_IDS)slots[id]=createSaveRecord(id,snapshot,'2026-12-10T00:00:00.000Z');
 const before=serializeSaveSlots(slots),read=parseSaveSlots(before);assert.equal(read.notice,null);
 for(const id of SAVE_SLOT_IDS){const state=read.slots[id]!.snapshot.season;for(const actor of state.players)for(const mood of ['idle','smug','panic','eliminated'] as const)renderToStaticMarkup(createElement(FoodPortrait,{actorId:actor.id,mood,stage:2,qualityId:state.background?.id}));}
 assert.equal(serializeSaveSlots(read.slots),before);assert.equal(serializeSaveSlots(slots),before);
});

test('story scripts retain their authoritative text and art modules never access game or storage engines',()=>{
 const story=readFileSync('src/story/potatoStory.ts','utf8');assert.match(story,/prologue_fall/);assert.match(story,/ending_dealer/);
 for(const file of ['src/art/risoArt.tsx','src/art/foodDesigns.tsx','src/art/storyScenes.tsx'])assert.doesNotMatch(readFileSync(file,'utf8'),/localStorage|useSeasonStore|runtime\.state|Math\.random|rngSeed|fetch\(/);
 const vite=readFileSync('vite.config.ts','utf8');assert.match(vite,/base: '\.\/'/);assert.match(vite,/riso-story-views/);assert.match(vite,/riso-portrait-views/);assert.match(readFileSync('src/components/StoryOverlay.tsx','utf8'),/lazy\(\(\)=>import\('\.\.\/story\/StorySceneArt'\)\)/);
});

test('title cover preserves complete food tickets on narrow screens instead of cropping the SVG',()=>{
 assert.match(readFileSync('src/v33/TitleArt.tsx','utf8'),/preserveAspectRatio="xMidYMid meet"/);
 const css=readFileSync('src/v33/title.css','utf8');assert.match(css,/@media\(max-width:440px\)\{\.v33-title-art>svg\{width:100%;max-width:100%;margin-left:0\}\}/);
});
