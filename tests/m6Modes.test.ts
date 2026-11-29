import assert from 'node:assert/strict';
import test from 'node:test';
import {enableM5Plugins} from '../src/m5/register';
import {listMainPlugins,listDeathPlugins,getMainPlugin,getDeathPlugin} from '../src/minigames/registry';
import {createRelationshipMatrix} from '../src/ai/relationships';
import {createEndlessRun,startEndlessRound,advanceEndless,useEndlessCard,settleEndless,endlessDraw,endlessDifficulty,burnModePiece,createArena,settleArena,ARCHETYPES,CARD_LABELS,type EndlessRun,type ArenaConfig} from '../src/m6/modes';
import {emptyModeSaves,isEndlessRun,isArenaRun,parseModeSaves,serializeModeSaves,upsertStreak,readModeSaves,writeModeSaves,clearModeSaves,MODE_STORAGE_KEY} from '../src/m6/modeSaves';
import type {MinigameResult} from '../src/types/minigame';
import {createMetaStore} from '../src/store/useMetaStore';

enableM5Plugins();
const stats={bluffsAttempted:0,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:0};
function outcome(run:EndlessRun,win=true):MinigameResult{const human=run.current.players.find(p=>p.isHuman)!.id,npc=run.current.players.find(p=>!p.isHuman)!.id;return {winnerIds:[win?human:npc],loserId:win?npc:human,pieceRewards:{},summaryLog:['真实结算'],playerStatsDelta:stats};}
const arenaConfig=(gameId='nineGridFlip',kind:ArenaConfig['kind']='DEATH_MATCH',count=2):ArenaConfig=>({gameId,kind,count,difficulty:'pro',seed:500,archetypes:Array(count-1).fill('balanced'),modifierId:null});

test('endless alternates seeded main/death pools and covers every registered game in fourteen rounds',()=>{
  const seen=new Set<string>();for(let r=1;r<=14;r++){const a=endlessDraw(45,r),b=endlessDraw(45,r);assert.deepEqual(a,b);assert.equal(a.kind,r%2?'DEATH_MATCH':'MAIN_MATCH');seen.add(a.gameId);}assert.equal(seen.size,14);
  for(let seed=0;seed<10;seed++){const mains=new Set<string>(),deaths=new Set<string>();for(let r=1;r<=14;r++){const a=endlessDraw(seed,r);(a.kind==='MAIN_MATCH'?mains:deaths).add(a.gameId);}assert.equal(mains.size,7);assert.equal(deaths.size,7);}
});
test('endless refuses invalid seed/round and the same seed constructs the same roster and inventory',()=>{
  for(const seed of [-1,NaN,2**32])assert.throws(()=>endlessDraw(seed,1));for(const round of [0,-1,.5])assert.throws(()=>endlessDraw(1,round));
  assert.deepEqual(createEndlessRun(0,'rookie',true),createEndlessRun(0,'rookie',true));assert.equal(createEndlessRun(1).pieces.length,3);
});
test('difficulty rises each three victories and caps at god without hidden-information exceptions',()=>{
  assert.equal(endlessDifficulty('rookie',0),'rookie');assert.equal(endlessDifficulty('rookie',3),'pro');assert.equal(endlessDifficulty('rookie',6),'god');assert.equal(endlessDifficulty('rookie',100),'god');assert.equal(endlessDifficulty('pro',3),'god');assert.equal(endlessDifficulty('god',0),'god');assert.throws(()=>endlessDifficulty('rookie',-1));
});
test('endless starts only from READY and pays each successful layer once',()=>{
  let s=createEndlessRun(4,'rookie',false);assert.throws(()=>advanceEndless(s));s=startEndlessRound(s);assert.throws(()=>startEndlessRound(s));
  const result=outcome(s);s=settleEndless(s,result,s.current.matchId);assert.equal(s.stage,'REWARD');assert.equal(s.streak,1);assert.equal(s.pieces.length,4);assert.equal(s.cards.length,1);
  assert.equal(settleEndless(s,result,s.current.matchId),s);assert.equal(settleEndless(s,result,'stale'),s);
});
test('main safe placement advances even without first place and bottom placement stops the run',()=>{
  let s=startEndlessRound(createEndlessRun(16,'rookie',false));s=advanceEndless(settleEndless(s,outcome(s),s.current.matchId));s=startEndlessRound(s);assert.equal(s.current.kind,'MAIN_MATCH');
  const safe={...outcome(s),winnerIds:[s.current.players[1]!.id],loserId:s.current.players[2]!.id};const next=settleEndless(s,safe,s.current.matchId);assert.equal(next.streak,2);assert.equal(next.stage,'REWARD');
  const lose=settleEndless(s,outcome(s,false),s.current.matchId);assert.equal(lose.stage,'FINISHED');assert.equal(lose.streak,1);assert.equal(lose.cards.length,1);assert.throws(()=>advanceEndless(lose));
});
test('a lost duel grants no pieces or blackbox card and rejects foreign participant results',()=>{
  const s=startEndlessRound(createEndlessRun(77));const failed=settleEndless(s,outcome(s,false),s.current.matchId);assert.equal(failed.pieces.length,3);assert.equal(failed.streak,0);assert.equal(failed.cards.length,0);
  assert.throws(()=>settleEndless(s,{...outcome(s),winnerIds:['outsider']},s.current.matchId));
});
test('seeded blackbox card rewards can actually become currency between rounds and never duplicate',()=>{
  let s=startEndlessRound(createEndlessRun(9,'rookie',false));s=settleEndless(s,outcome(s),s.current.matchId);const card=s.cards[0]!,before=s.pieces.length;
  assert.deepEqual(s.cards,settleEndless(startEndlessRound(createEndlessRun(9,'rookie',false)),outcome(startEndlessRound(createEndlessRun(9,'rookie',false))),s.current.matchId).cards);
  const used=useEndlessCard(s,card.id);assert.equal(used.pieces.length,before+CARD_LABELS[card.kind].amount);assert.throws(()=>useEndlessCard(used,card.id));const ready=advanceEndless(used);assert.equal(ready.current.players.find(p=>p.isHuman)!.pieces.length,used.pieces.length);
  assert.throws(()=>useEndlessCard(startEndlessRound(ready),card.id));
});
test('twenty-eight layers preserve legal rosters, bounded difficulty and non-repeating per-cycle pools',()=>{
  let s=createEndlessRun(77,'rookie',true);for(let r=1;r<=28;r++){assert.equal(s.round,r);assert.ok(isEndlessRun(s));assert.ok(s.current.players.length>=2&&s.current.players.length<=8);s=startEndlessRound(s);s=settleEndless(s,outcome(s),s.current.matchId);assert.ok(isEndlessRun(s));if(r<28)s=advanceEndless(s);}assert.equal(s.streak,28);
});
test('custom arena supports all fourteen games and applies independent opponent archetypes',()=>{
  for(const game of [...listMainPlugins(),...listDeathPlugins()]){const kind=game.kind,count=kind==='MAIN_MATCH'?8:2,config=arenaConfig(game.id,kind,count);config.archetypes=Array.from({length:count-1},(_,i)=>Object.keys(ARCHETYPES)[i%5]!);const a=createArena(config);assert.equal(a.current.players.length,count);for(let i=1;i<count;i++)assert.deepEqual(a.current.players[i]!.personality,ARCHETYPES[config.archetypes[i-1]!]!.personality);assert.ok(isArenaRun(a));}
});
test('custom arena rejects incompatible currency modifiers and invalid rosters or archetypes',()=>{
  assert.throws(()=>createArena({...arenaConfig(),modifierId:'tight-resources'}));assert.throws(()=>createArena({...arenaConfig(),count:3,archetypes:['balanced','balanced']}));assert.throws(()=>createArena({...arenaConfig(),archetypes:['unfair-omniscient']}));assert.throws(()=>createArena({...arenaConfig(),seed:-1}));
});
test('mode burn ledger persists actual payment, once-per-round and per-duel limits',()=>{
  let round=createArena(arenaConfig()).current;round=burnModePiece(round,'human','FLIP_PEEK:1');assert.equal(round.players.find(p=>p.isHuman)!.pieces.length,2);assert.throws(()=>burnModePiece(round,'human','FLIP_PEEK:1'));round=burnModePiece(round,'human','FLIP_PEEK:3');assert.throws(()=>burnModePiece(round,'human','FLIP_PEEK:5'));assert.throws(()=>burnModePiece(round,'human','__proto__:2'));
});
test('no-burn blocks a custom arena privilege without consuming inventory',()=>{
  const round=createArena({...arenaConfig(),modifierId:'no-burn'}).current;assert.throws(()=>burnModePiece(round,'human','FLIP_PEEK:1'));assert.equal(round.players.find(p=>p.isHuman)!.pieces.length,3);
});
test('arena settlement awards real bounty or doubled podium pieces and never settles twice',()=>{
  const duel=createArena({...arenaConfig(),modifierId:'bounty'}),human=duel.current.players[0]!,npc=duel.current.players[1]!;
  const result:MinigameResult={winnerIds:[human.id],loserId:npc.id,pieceRewards:{},summaryLog:[],playerStatsDelta:stats};
  const ended=settleArena(duel,result,duel.id);assert.equal(ended.current.players[0]!.pieces.length,7);assert.equal(ended.current.players[1]!.pieces.length,0);assert.equal(settleArena(ended,result,duel.id),ended);
  const main=createArena({...arenaConfig('formulaRush','MAIN_MATCH',3),modifierId:'high-stakes'}),rankingIds=main.current.players.map(p=>p.id);
  const ranked={...result,rankingIds,winnerIds:[rankingIds[0]!],loserId:rankingIds[2]!};const podium=settleArena(main,ranked,main.id);assert.equal(podium.current.players[0]!.pieces.length,7);assert.equal(podium.current.players[1]!.pieces.length,5);
});
test('in-progress checkpoints for every game roundtrip through the independent mode save format',()=>{
  for(const plugin of [...listMainPlugins(),...listDeathPlugins()]){
    const config=arenaConfig(plugin.id,plugin.kind,plugin.kind==='MAIN_MATCH'?6:2),arena=createArena(config),r=arena.current;
    const context={players:r.players,contracts:[],day:1,matchId:r.matchId,rngSeed:r.seed,difficulty:r.difficulty};
    const initial=plugin.kind==='MAIN_MATCH'?getMainPlugin(plugin.id).createInitialState({...context,relationships:createRelationshipMatrix(r.players),socialSignals:[]}):getDeathPlugin(plugin.id).createInitialState(context);
    const state=plugin.id==='blackAndWhite'?(initial as {match:unknown}).match:initial;
    arena.current.runtime={pluginId:plugin.id,matchId:r.matchId,state,rngStep:0,profileDelta:{}};assert.ok(isArenaRun(arena),plugin.id);
    const saved={...emptyModeSaves(),arena},parsed=parseModeSaves(serializeModeSaves(saved));assert.equal(parsed.notice,null,plugin.id);assert.deepEqual(parsed.state.arena,JSON.parse(JSON.stringify(arena)),plugin.id);
  }
});
test('endless READY/PLAYING/REWARD/FINISHED states serialize safely across refresh',()=>{
  let s=createEndlessRun(22,'rookie',false);const verify=()=>{const parsed=parseModeSaves(serializeModeSaves({...emptyModeSaves(),endless:s}));assert.equal(parsed.notice,null);assert.deepEqual(parsed.state.endless,JSON.parse(JSON.stringify(s)));};verify();s=startEndlessRound(s);verify();s=settleEndless(s,outcome(s),s.current.matchId);verify();s=advanceEndless(s);verify();s=startEndlessRound(s);s=settleEndless(s,outcome(s,false),s.current.matchId);verify();
});
test('corrupt endless snapshot is isolated while valid arena and leaderboard are preserved',()=>{
  const arena=createArena(arenaConfig()),leaderboard=[{runId:'prior',seed:1,streak:8,difficulty:'pro' as const,updatedAt:'2026-11-30T00:00:00Z'}];
  const parsed=parseModeSaves(JSON.stringify({...emptyModeSaves(),endless:{bad:true},arena,leaderboard}));assert.ok(parsed.notice);assert.equal(parsed.state.endless,null);assert.deepEqual(parsed.state.arena,JSON.parse(JSON.stringify(arena)));assert.deepEqual(parsed.state.leaderboard,leaderboard);
});
test('foreign/stale checkpoints, duplicate participants and incompatible saved modifiers are rejected',()=>{
  const a=createArena(arenaConfig());const bad=structuredClone(a);bad.current.players[1]!.id='human';assert.equal(isArenaRun(bad),false);
  const mismatch=structuredClone(a);mismatch.current.modifierId='tight-resources';assert.equal(isArenaRun(mismatch),false);const invalid=structuredClone(a) as unknown as Record<string,unknown>;invalid.current={...a.current,runtime:{pluginId:'nineGridFlip',matchId:'other',rngStep:0,state:{},profileDelta:{}}};assert.equal(isArenaRun(invalid),false);
});
test('leaderboard stores each run once, cannot downgrade its streak and keeps top ten deterministically',()=>{
  let board:ReturnType<typeof upsertStreak>=[];for(let i=0;i<15;i++)board=upsertStreak(board,{runId:`run-${i}`,seed:i,streak:i,difficulty:'rookie',updatedAt:'2026-11-30T00:00:00Z'});assert.equal(board.length,10);assert.equal(board[0]!.streak,14);
  const next=upsertStreak(board,{...board[0]!,streak:2});assert.deepEqual(next,board);assert.equal(upsertStreak(board,{...board[0]!,streak:20}).length,10);
});
test('independent storage survives reload and clearing modes leaves every historical namespace unchanged',()=>{
  const data=new Map<string,string>([['black-box-protocol-meta-v1','archive-and-badge'],['black-box-protocol-settings-v1','muted'],['black-box-protocol-saves-v2','old-slots']]),storage={getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>{data.set(k,v);},removeItem:(k:string)=>{data.delete(k);}};
  const state={...emptyModeSaves(),endless:createEndlessRun(5)};assert.equal(writeModeSaves(state,storage),true);assert.deepEqual(readModeSaves(storage).state,state);assert.ok(data.has(MODE_STORAGE_KEY));clearModeSaves(storage);assert.equal(data.has(MODE_STORAGE_KEY),false);assert.equal(data.get('black-box-protocol-meta-v1'),'archive-and-badge');assert.equal(data.get('black-box-protocol-settings-v1'),'muted');assert.equal(data.get('black-box-protocol-saves-v2'),'old-slots');
});
test('mode storage handles disabled localStorage and rejects non-JSON or cyclic snapshots',()=>{
  const blocked={getItem:()=>{throw new Error('blocked');},setItem:()=>{throw new Error('blocked');},removeItem:()=>{throw new Error('blocked');}};assert.ok(readModeSaves(blocked).notice);assert.equal(writeModeSaves(emptyModeSaves(),blocked),false);assert.doesNotThrow(()=>clearModeSaves(blocked));
  const state=emptyModeSaves() as unknown as Record<string,unknown>;state.extra=state;assert.throws(()=>serializeModeSaves(state as unknown as ReturnType<typeof emptyModeSaves>));
});
test('stable mode completion profile IDs survive reload and never inflate lifetime telemetry',()=>{
  const data=new Map<string,string>(),storage={getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>{data.set(k,v);},removeItem:(k:string)=>{data.delete(k);}},delta={flipMoves:5,flipCaptured:3};createMetaStore({storage}).getState().recordProfile(delta,'endless-5-round-1-profile');const restored=createMetaStore({storage});restored.getState().recordProfile(delta,'endless-5-round-1-profile');assert.equal(restored.getState().playerProfile.flipMoves,5);assert.equal(restored.getState().playerProfile.flipCaptured,3);
});

test('endless rule draws depend on seed and layer rather than wall-clock session identifiers',()=>{
  for(let seed=0;seed<30;seed++){
    const a=createEndlessRun(seed,'pro',true,'first-session'),b=createEndlessRun(seed,'pro',true,'later-session');
    assert.equal(a.current.gameId,b.current.gameId);assert.equal(a.current.modifierId,b.current.modifierId);assert.equal(a.current.seed,b.current.seed);
  }
  assert.throws(()=>createEndlessRun(-1));assert.throws(()=>createEndlessRun(1,'invalid' as never));
});

test('mode privilege ledger rejects missing and stale round tokens before charging',()=>{
  let arena=createArena({...arenaConfig('formulaRush','MAIN_MATCH',3),modifierId:null});
  assert.throws(()=>burnModePiece(arena.current,'human','FORMULA_FLIP'));
  arena={...arena,current:{...arena.current,runtime:{pluginId:'formulaRush',matchId:arena.id,state:{round:2},rngStep:0,profileDelta:{}}}};
  assert.throws(()=>burnModePiece(arena.current,'human','FORMULA_FLIP:1'));assert.equal(arena.current.players.find(p=>p.isHuman)!.pieces.length,3);
});
