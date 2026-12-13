import test from 'node:test';
import assert from 'node:assert/strict';
import {STICKERS,STICKER_CATEGORIES,emptyStickerBook,readStickerBook,observeStickerGame,observeStickerSeason,retroactiveStickerSync,type StickerGameObservation,type StickerBookState} from '../src/archive/stickerBook';
import {GAME_CATALOGUE} from '../src/v40/catalog';
import {INGREDIENT_BANTER} from '../src/story/ingredientBanter';
import {createConfiguredSeason} from '../src/season/engine';
import {createSeasonConfig} from '../src/v2/types';
import {createSeasonTelemetry} from '../src/story/seasonEndings';
import type {SeasonState} from '../src/types/season';
const now=Date.UTC(2026,11,13),opts={now};
const season=()=>createConfiguredSeason('sticker-season',createSeasonConfig('grand_5d','pro',46));
const game=(change:Partial<StickerGameObservation>={}):StickerGameObservation=>({gameId:'blackAndWhite',matchId:'game-1',scope:'arena',stage:'finished',deathMatch:true,outcome:'win',...change});
const has=(s:StickerBookState,id:string)=>!!s.unlocked[id as keyof typeof s.unlocked];
function champion():SeasonState {const s=season();return {...s,phase:'SEASON_END',endReason:'CHAMPION',championId:'human',day:5,players:s.players.map(p=>({...p,isAlive:p.isHuman}))};}

test('v4.6 sticker inventory is exactly the specified four groups of six with unique nonempty metadata',()=>{
  assert.equal(STICKERS.length,24);assert.equal(new Set(STICKERS.map(s=>s.id)).size,24);
  for(const category of STICKER_CATEGORIES)assert.equal(STICKERS.filter(s=>s.category===category.id).length,6);
  assert.deepEqual(STICKERS.map(s=>s.id),['first_checkin','deathmatch_survivor','deathmatch_hattrick','regular_ghost','promise_keeper','first_champion','ending_solanine_stamp','ending_uprising_stamp','ending_root_stamp','ending_fries_stamp','banter_listener','banter_master','all_origins','games_explorer_15','games_master_30','seeded_challenger','arena_streak','giant_slayer','chef_first_taste','chef_overexposed','chef_double_grudge','chef_tight_pantry','chef_master_ai','chef_full_banquet']);
  for(const sticker of STICKERS){assert.ok(sticker.name.trim());assert.ok(sticker.hint.trim());}
});
test('locked ending sticker names and hints disclose no chef twist, toxin or hidden plot',()=>{
  for(const sticker of STICKERS.filter(s=>s.id.startsWith('ending_')))assert.doesNotMatch(`${sticker.name}${sticker.hint}`,/主厨|龙葵素|反杀|起义|货车|退货|毒素|米其林菜单/);
});
test('empty and malformed legacy data never imply zero-history achievements',()=>{
  const empty=emptyStickerBook();assert.deepEqual(readStickerBook(undefined),empty);
  assert.deepEqual(readStickerBook({version:1,unlocked:{first_champion:{unlockedAt:-1,eventId:'bad'}},playedGameIds:['unknown'],originIds:['ordinary']}),empty);
  const result=retroactiveStickerSync(empty,{library:{},progress:{pureUnlocked:true,pureStats:{wins:300}}},opts);
  assert.deepEqual(result.unlocked,[]);assert.deepEqual(result.state.unlocked,{});
});
test('first checkin requires a real completed main round or main result',()=>{
  const empty=emptyStickerBook();
  assert.equal(has(observeStickerGame(empty,game({stage:'started',main:true}),opts).state,'first_checkin'),false);
  assert.equal(has(observeStickerGame(empty,game({stage:'round',main:false,round:1}),opts).state,'first_checkin'),false);
  assert.equal(has(observeStickerGame(empty,game({stage:'round',main:true,round:0}),opts).state,'first_checkin'),false);
  assert.equal(has(observeStickerGame(empty,game({stage:'round',main:true,round:1}),opts).state,'first_checkin'),true);
  assert.equal(has(observeStickerGame(empty,game({main:true}),opts).state,'first_checkin'),true);
});
test('real death wins are counted once and three wins in separate seasons cannot create a hattrick',()=>{
  let state=emptyStickerBook();const first=game({scope:'season',sessionId:'run-a'});
  state=observeStickerGame(state,first,opts).state;assert.equal(has(state,'deathmatch_survivor'),true);
  for(let i=0;i<5;i++)state=observeStickerGame(readStickerBook(JSON.parse(JSON.stringify(state))),first,opts).state;
  assert.equal(state.runs['season:run-a']?.deathWins,1);assert.equal(has(state,'deathmatch_hattrick'),false);
  state=observeStickerGame(state,game({matchId:'game-2',scope:'season',sessionId:'run-b'}),opts).state;
  state=observeStickerGame(state,game({matchId:'game-3',scope:'season',sessionId:'run-c'}),opts).state;assert.equal(has(state,'deathmatch_hattrick'),false);
  state=observeStickerGame(state,game({matchId:'game-4',scope:'season',sessionId:'run-a'}),opts).state;
  state=observeStickerGame(state,game({matchId:'game-5',scope:'season',sessionId:'run-a'}),opts).state;assert.equal(has(state,'deathmatch_hattrick'),true);
});
test('loss and draw reset win streaks while remounting a result never increments the streak',()=>{
  let state=emptyStickerBook();
  for(const [i,outcome] of ['win','win','loss','win','draw','win','win'].entries())state=observeStickerGame(state,game({matchId:`streak-${i}`,outcome:outcome as 'win'|'loss'|'draw'}),opts).state;
  assert.equal(has(state,'arena_streak'),false);assert.equal(state.runs['arena:standalone']?.streak,2);
  const last=game({matchId:'streak-6'});state=observeStickerGame(state,last,opts).state;assert.equal(has(state,'arena_streak'),false);
  state=observeStickerGame(state,game({matchId:'streak-7'}),opts).state;assert.equal(has(state,'arena_streak'),true);
});
test('giant slayer requires an actual win plus a host-confirmed public disadvantage',()=>{
  for(const outcome of ['loss','draw'] as const)assert.equal(has(observeStickerGame(emptyStickerBook(),game({outcome,underdogWin:true}),opts).state,'giant_slayer'),false);
  assert.equal(has(observeStickerGame(emptyStickerBook(),game({underdogWin:true}),opts).state,'giant_slayer'),true);
  assert.equal(has(observeStickerGame(emptyStickerBook(),game(),opts).state,'giant_slayer'),false);
});
test('game explorer uses all 60 descriptor IDs even before runtime/bootstrap registration',()=>{
  let state=emptyStickerBook();assert.equal(GAME_CATALOGUE.length,60);
  for(const [i,descriptor] of GAME_CATALOGUE.slice(0,30).entries()){
    state=observeStickerGame(state,game({gameId:descriptor.id,matchId:`explore-${i}`,stage:'started'}),opts).state;
    if(i===13)assert.equal(has(state,'games_explorer_15'),false);
    if(i===14)assert.equal(has(state,'games_explorer_15'),true);
  }
  assert.equal(has(state,'games_master_30'),true);assert.equal(state.playedGameIds.length,30);
  const noChange=observeStickerGame(state,game({gameId:'made-up-engine'}),opts);assert.strictEqual(noChange.state,state);
});
test('unknown historical telemetry cannot award promise keeper or regular ghost',()=>{
  const old={...champion(),finalStage:'FINAL' as const,eliminationPair:['human','lin-mo'] as [string,string],seasonTelemetry:{...createSeasonTelemetry(),cooperationCount:5},seasonTelemetryComplete:false};
  const result=observeStickerSeason(emptyStickerBook(),old,opts).state;
  assert.equal(has(result,'promise_keeper'),false);assert.equal(has(result,'regular_ghost'),false);assert.equal(has(result,'first_champion'),true);
});
test('verified cooperation and final entry use regular-phase DM count, not forced final count',()=>{
  const s={...season(),finalStage:'FINAL' as const,phase:'DEATH_MATCH' as const,eliminationPair:['human','lin-mo'] as [string,string],finalDeathMatchCount:2,seasonTelemetry:{...createSeasonTelemetry(),cooperationCount:2}};
  const state=observeStickerSeason(emptyStickerBook(),s,opts).state;assert.equal(has(state,'promise_keeper'),true);assert.equal(has(state,'regular_ghost'),true);
  const hostile=observeStickerSeason(emptyStickerBook(),{...s,seasonTelemetry:{...s.seasonTelemetry,betrayalCount:1,playerDeathMatchCount:1}},opts).state;
  assert.equal(has(hostile,'promise_keeper'),false);assert.equal(has(hostile,'regular_ghost'),false);
});
test('spectating an NPC duel never counts as playing a game or resets the player streak',()=>{
  const s=season();s.lastDuelResult={winnerIds:['lin-mo'],loserId:'lu-xiao',pieceRewards:{},playerStatsDelta:{},summaryLog:[]} as never;s.duelId=1;s.settledDuelIds=[1];s.eliminationPair=['lin-mo','lu-xiao'];
  const state=observeStickerSeason(emptyStickerBook(),s,opts).state;assert.deepEqual(state.playedGameIds,[]);assert.deepEqual(state.runs,{});
});
test('all three origin choices require affirmative selected origins and persist across runs',()=>{
  let state=emptyStickerBook();
  for(const id of ['forensic_auditor','debt_broker','insolvency_risk'])state=observeStickerSeason(state,season(),{...opts,originId:id}).state;
  assert.equal(has(state,'all_origins'),true);
  assert.equal(has(observeStickerSeason(emptyStickerBook(),season(),opts).state,'all_origins'),false);
});
test('seeded challenger requires an imported challenge and certified champion or elimination',()=>{
  assert.equal(has(observeStickerSeason(emptyStickerBook(),season(),{...opts,seededChallenge:true}).state,'seeded_challenger'),false);
  assert.equal(has(observeStickerSeason(emptyStickerBook(),champion(),opts).state,'seeded_challenger'),false);
  assert.equal(has(observeStickerSeason(emptyStickerBook(),champion(),{...opts,seededChallenge:true}).state,'seeded_challenger'),true);
  const dead={...season(),phase:'SEASON_END' as const,players:season().players.map(p=>({...p,isAlive:!p.isHuman}))};
  assert.equal(has(observeStickerSeason(emptyStickerBook(),dead,{...opts,seededChallenge:true}).state,'seeded_challenger'),true);
});
test('chef stickers require a champion and map exactly four specific modifiers plus first/three-stack',()=>{
  const modifiers=['overexposed','double_grudge','tight_pantry','master_chef_ai','iron_stakes'];
  assert.equal(has(observeStickerSeason(emptyStickerBook(),season(),{...opts,chefModifiers:modifiers}).state,'chef_first_taste'),false);
  const all=observeStickerSeason(emptyStickerBook(),champion(),{...opts,chefModifiers:modifiers}).state;
  for(const sticker of STICKERS.filter(s=>s.category==='chef'))assert.equal(has(all,sticker.id),true);
  const onlyIron=observeStickerSeason(emptyStickerBook(),champion(),{...opts,chefModifiers:['iron_stakes','invented','iron_stakes']}).state;
  assert.equal(has(onlyIron,'chef_first_taste'),true);assert.equal(has(onlyIron,'chef_full_banquet'),false);assert.equal(has(onlyIron,'chef_overexposed'),false);
});
test('only actually settled historical main matches count as games, never the rest of the scheduled pool',()=>{
  const s=season();const untouched=observeStickerSeason(emptyStickerBook(),s,opts).state;assert.deepEqual(untouched.playedGameIds,[]);
  s.settledMainMatchIds=[`${s.sessionId}-main-1`];const state=observeStickerSeason(emptyStickerBook(),s,opts).state;
  assert.deepEqual(state.playedGameIds,[s.mainSchedule![0]]);assert.equal(has(state,'first_checkin'),true);
});
test('retroactive sync preserves dates, reads affirmative endings/banters/honors and ignores total wins',()=>{
  const sources={library:{unlockedEndingIds:['ending_solanine','hidden_uprising','hidden_forgotten_root','hidden_speedrun_fries','made-up'],unlockedBanterIds:INGREDIENT_BANTER.map(b=>b.id)},progress:{honors:{normal_clear:{runId:'old-run',unlockedAt:12}},pureStats:{wins:100}},playedGameIds:GAME_CATALOGUE.slice(0,30).map(g=>g.id),originIds:['forensic_auditor','debt_broker','insolvency_risk']};
  const before=structuredClone(sources),result=retroactiveStickerSync(emptyStickerBook(),sources,opts);
  for(const id of ['ending_solanine_stamp','ending_uprising_stamp','ending_root_stamp','ending_fries_stamp','banter_listener','banter_master','first_champion','games_master_30','all_origins'])assert.equal(has(result.state,id),true);
  assert.equal(has(result.state,'arena_streak'),false);assert.deepEqual(sources,before);
  const again=retroactiveStickerSync(result.state,sources,{now:now+10000});assert.deepEqual(again.unlocked,[]);assert.deepEqual(again.state.unlocked,result.state.unlocked);
});
test('same semantic seed session with different runInstanceId never merges per-season streaks',()=>{
  let state=emptyStickerBook();const s=season();const result={winnerIds:['human'],loserId:'lin-mo',pieceRewards:{},playerStatsDelta:{},summaryLog:[]} as never;
  const finished={...s,duelId:1,settledDuelIds:[1],eliminationPair:['human','lin-mo'] as [string,string],lastDuelResult:result};
  for(const id of ['attempt-a','attempt-b','attempt-c'])state=observeStickerSeason(state,{...finished,runInstanceId:id} as SeasonState,opts).state;
  assert.equal(has(state,'deathmatch_hattrick'),false);assert.equal(has(state,'arena_streak'),false);
  for(const id of ['attempt-a','attempt-b','attempt-c'])assert.equal(state.runs[`season:${id}`]?.deathWins,1);
});
test('all pure observation APIs reject isolated preview and never mutate input values',()=>{
  const before=emptyStickerBook(),copy=structuredClone(before);
  assert.strictEqual(observeStickerGame(before,game(),{preview:true}).state,before);
  assert.strictEqual(observeStickerSeason(before,champion(),{preview:true}).state,before);
  assert.strictEqual(retroactiveStickerSync(before,{library:{unlockedEndingIds:['hidden_uprising']}},{preview:true}).state,before);
  observeStickerGame(before,game(),opts);observeStickerSeason(before,champion(),opts);assert.deepEqual(before,copy);
});
