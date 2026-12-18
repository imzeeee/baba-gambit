import test from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {readFileSync} from 'node:fs';
import DossierFolder from '../src/v32/DossierFolder';
import StickerBookPanel from '../src/archive/StickerBookPanel';
import ChallengeSandbox from '../src/season/ChallengeSandbox';
import {ChallengeContext,ChefBadges} from '../src/season/ChallengeHud';
import {createSeasonConfig} from '../src/v2/types';
import {createConfiguredSeason} from '../src/season/engine';
import {encodeSeedCode} from '../src/season/seedCode';
import {CHEF_MODIFIER_IDS} from '../src/season/chefModifiers';
import {findStickerToastPosition} from '../src/archive/stickerPlacement';
import {publicDeficit,publicResult} from '../src/archive/publicStickerFacts';
import {highlight,type RoundRecap} from '../src/v341/recapTypes';
import {legacyPlayedGameIds} from '../src/archive/legacyEvidence';
import {GAME_CATALOGUE} from '../src/v40/catalog';
import {PWA_VERSION,serviceWorkerSource} from '../tools/pwa/offlineBuild';
const config=createSeasonConfig({rngSeed:460046,chefModifiers:[...CHEF_MODIFIER_IDS]});
test('dossier controls expose challenge validation, five opt-in options and a first-run lock without granting progress',()=>{
 const base={config,onStart:()=>{throw Error('render must not start');}};
 const locked=renderToStaticMarkup(createElement(DossierFolder,base));assert.match(locked,/冷库种子码/);assert.match(locked,/v46-chef-lock/);assert.doesNotMatch(locked,/aria-label="顶灯过曝"/);
 const open=renderToStaticMarkup(createElement(DossierFolder,{...base,chefUnlocked:true}));assert.equal((open.match(/type="checkbox" aria-label=/g)??[]).length,5);
 const imported=renderToStaticMarkup(createElement(DossierFolder,{...base,seedCode:encodeSeedCode({...config,backgroundId:'debt_broker'})}));assert.doesNotMatch(imported,/v46-chef-lock/);
});
test('all five HUD stamps are compact and have public-only mechanism tooltips; normal run renders none',()=>{
 assert.equal(renderToStaticMarkup(createElement(ChefBadges)),'');
 const season=createConfiguredSeason('hud',config),html=renderToStaticMarkup(createElement(ChallengeContext.Provider,{value:season},createElement(ChefBadges)));
 for(const id of CHEF_MODIFIER_IDS)assert.ok(html.includes(`data-chef-modifier="${id}"`));assert.doesNotMatch(html,/hiddenCards|shells|infection/);
});
test('gallery has 24 distinct actionable cards and four six-item categories without granting stickers',()=>{
 const html=renderToStaticMarkup(createElement(StickerBookPanel,{preview:true}));assert.equal((html.match(/data-sticker-id=/g)??[]).length,24);assert.match(html,/已收集 0 \/ 24/);assert.equal((html.match(/<small>0 \/ 6<\/small>/g)??[]).length,4);
 assert.match(renderToStaticMarkup(createElement(ChallengeSandbox)),/data-debug-v46/);
});
test('stamp placement stays within all five viewport safe areas and declines to cover a full modal',()=>{
 for(const [width,height]of [[1280,720],[1280,800],[1440,900],[320,844],[390,844]]){const p=findStickerToastPosition({width,height},{width:280,height:58},[]);assert.ok(p);assert.ok(p.left>=8&&p.left+280<=width-8&&p.top>=8&&p.top+58<=height-8);assert.equal(findStickerToastPosition({width,height},{width:280,height:58},[{left:0,top:0,right:width,bottom:height}]),null);}
});
test('public-only deficit compares matching units before this settlement; result ignores hidden properties',()=>{
 const recap={highlights:[highlight('human','NO.09',4,14,'筹码'),highlight('npc','NPC',-4,26,'筹码')]} as RoundRecap;
 assert.equal(publicDeficit(recap),true);assert.equal(publicDeficit({...recap,highlights:[recap.highlights[0]!,highlight('npc','NPC',-4,26,'秒')]}),false);
 const r={winnerIds:['human'],loserId:'npc'};assert.equal(publicResult(r,['human','npc']),'win');assert.equal(publicResult({...r,hiddenCards:[99]},['human','npc']),'win');assert.equal(publicResult({...r,loserId:'fake'},['human','npc']),null);
});
test('legacy aggregate counter evidence covers all sixty IDs, never future schedule or zero counters',()=>{
 const source=readFileSync('src/archive/legacyEvidence.ts','utf8');for(const game of GAME_CATALOGUE)assert.ok(source.includes(game.id),game.id);
 assert.deepEqual(legacyPlayedGameIds({auctionsPlayed:2,cardsPlayed:0,mainSchedule:['airPoker'],airRounds:-1}),['blindAuction']);assert.deepEqual(legacyPlayedGameIds(null),[]);
});
test('v4.6 release, production cache, public README and safe URL entry remain aligned',()=>{
 for(const f of ['package.json','package-lock.json'])assert.equal(JSON.parse(readFileSync(f,'utf8')).version,'4.8.0');assert.equal(PWA_VERSION,'4.8.0');assert.match(serviceWorkerSource(PWA_VERSION,'0123456789abcdef',['index.html']),/VERSION="4\.8\.0"/);
 const readme=readFileSync('README.md','utf8'),publicText=readme.replace(/<details>[\s\S]*?<\/details>/g,'');assert.equal((readme.match(/<details>/g)??[]).length,3);assert.doesNotMatch(readme,/<details[^>]* open/);assert.match(publicText,/主厨特调/);assert.doesNotMatch(publicText.replaceAll('主厨特调',''),/龙葵素|米其林主厨|主厨餐桌|起义|墙角生根|极速薯条/);
 const app=readFileSync('src/App.tsx','utf8');assert.match(app,/data-title-seed-challenge/);assert.match(app,/onStickerPreview/);assert.match(readFileSync('src/store/useSeasonStore.ts','utf8'),/config.seedCodeImported\?EMPTY_PLAYER_PROFILE/);
});
