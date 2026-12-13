import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/v40/bootstrap';
import {GAME_CATALOGUE} from '../src/v40/catalog';
import {ensureGameRuntime,getMainPlugin,getDeathPlugin} from '../src/v40/registry';
import {getRuntimeContract} from '../src/v34/runtimeRegistry';
import {createConfiguredSeason,completeSeasonDuel,enterMainMatch,completeMainMatch} from '../src/season/engine';
import {createSeasonConfig} from '../src/v2/types';
import {createRelationshipMatrix,adjustRelationship} from '../src/ai/relationships';
import {createPsyche,evolvePsyche} from '../src/v3/psychology/engine';
import {CHEF_MODIFIER_IDS,CHEF_MODIFIERS,chefAiDifficulty,chefInitialResource,chefPresentationStage,chefStakeAmount} from '../src/season/chefModifiers';
import {drawDeathCandidates} from '../src/v2/season';
import {createSeededRng} from '../src/utils/rng';
import {createLifetimeAuction,lockLifetimeBid,resolveLifetimeRound,advanceLifetimeRound,validateLifetimeRuntime} from '../src/minigames/lifetimeAuction/engine';
import {createChoiceHoldem,applyChoiceBet,advanceChoiceRound,validateChoiceRuntime} from '../src/minigames/choiceHoldem/engine';

const config=(chefModifiers:typeof CHEF_MODIFIER_IDS[number][]=[] )=>createSeasonConfig({rngSeed:460,chefModifiers,modifierMode:'off',skipStory:true});
const make=(mods:typeof CHEF_MODIFIER_IDS[number][]=[] )=>createConfiguredSeason('chef-test',config(mods));
test('five chef entries have unique IDs, default and old configuration stay numerically unchanged',()=>{
 assert.equal(CHEF_MODIFIERS.length,5);assert.deepEqual(make().config?.chefModifiers,[]);assert.deepEqual(make().players,createConfiguredSeason('chef-test',createSeasonConfig({rngSeed:460,modifierMode:'off',skipStory:true})).players);
 assert.equal(chefInitialResource({isHuman:true},35),35);assert.equal(chefAiDifficulty(config()),'pro');assert.equal(chefPresentationStage(config(),0),0);assert.equal(chefStakeAmount(3,config()),3);
 assert.throws(()=>createSeasonConfig({chefModifiers:['broken'] as never}),/词条/);
});
test('overexposure raises presentation floor and only positive panic growth by 35%, retaining event idempotence',()=>{
 const actor=make(['overexposed']).players[1]!,base=createPsyche(actor),plain={...actor,chefModifiers:[]},event={id:'loss',kind:'LOSS' as const,day:1};
 const expected=evolvePsyche(base,plain,event),actual=evolvePsyche(base,actor,event);
 assert.equal(actual.panic-base.panic,(expected.panic-base.panic)*1.35);assert.deepEqual(evolvePsyche(actual,actor,event),actual);
 assert.equal(chefPresentationStage(config(['overexposed']),0),1);assert.equal(chefPresentationStage(config(['overexposed']),2),2);
 assert.equal(evolvePsyche(base,actor,{id:'win',kind:'WIN',day:1}).panic,evolvePsyche(base,plain,{id:'win',kind:'WIN',day:1}).panic);
});
test('double grudge scales directional NPC relationships and psychology; reductions and human rows retain original delta',()=>{
 const state=make(['double_grudge']),npc=state.players[1]!,matrix=adjustRelationship(state.relationships,npc.id,'human',{trust:20,grudge:12});
 assert.equal(matrix[npc.id]!.human!.trust,10);assert.equal(matrix[npc.id]!.human!.grudge,24);
 const human=adjustRelationship(state.relationships,'human',npc.id,{trust:20,grudge:12});assert.equal(human.human![npc.id]!.trust,20);
 const before=createPsyche(npc),plain={...npc,chefModifiers:[]},event={id:'save',kind:'SAVED' as const,day:1};
 assert.equal(evolvePsyche(before,npc,event).trust-before.trust,(evolvePsyche(before,plain,event).trust-before.trust)*.5);
 assert.equal(chefInitialResource({...state.players[0]!,chefModifiers:['tight_pantry']},35),26);
 assert.equal(chefInitialResource({...state.players[0]!,chefModifiers:['tight_pantry']},2,2),2);
});
test('master chef keeps configured permissions but uses god decisions and slightly biases seeded high-intensity candidates',()=>{
 const c=createSeasonConfig({difficulty:'rookie',chefModifiers:['master_chef_ai']});assert.equal(c.difficulty,'rookie');assert.equal(chefAiDifficulty(c),'god');
 const pool=['eCard','nineGridFlip','twelveShogi','dualCipher','blackAndWhite'];let plain=0,strong=0;
 for(let seed=0;seed<1000;seed++){const a=drawDeathCandidates(pool,createSeededRng(seed)),b=drawDeathCandidates(pool,createSeededRng(seed),['master_chef_ai']);plain+=Number(a.includes('eCard'));strong+=Number(b.includes('eCard'));assert.equal(new Set(b).size,3);assert.deepEqual(b,drawDeathCandidates(pool,createSeededRng(seed),['master_chef_ai']));}assert.ok(strong>plain);
});
test('iron stakes applies to authoritative main rewards and duel spoils, preserves transferred IDs, and settles once',()=>{
 let s=enterMainMatch(make(['iron_stakes']),createSeededRng(1));s={...s,mainSchedule:['blindAuction',...s.mainSchedule!.slice(1)]};const ranking=s.players.map(p=>p.id),result={gameId:'blindAuction' as const,matchId:s.mainMatchId,rankingIds:ranking,winnerIds:[ranking[0]!],loserId:ranking.at(-1)!,pieceRewards:{},playerStatsDelta:{bluffsAttempted:0,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:0},summaryLog:[],breaches:[]};
 const settled=completeMainMatch(s,result,s.mainMatchId);assert.equal(settled.players[0]!.pieces.length,3);assert.equal(settled.players[1]!.pieces.length,1);assert.equal(completeMainMatch(settled,result,s.mainMatchId),settled);
 const loser=settled.players[1]!,winner=settled.players[0]!,pieces=Array.from({length:4},(_,i)=>({id:`spoils-${i}`,source:'TRADE' as const,glyphId:'NONE' as const,isFlipped:false,rotation:0 as const}));
 s={...settled,phase:'DEATH_MATCH',eliminationPair:[winner.id,loser.id],duelId:1,players:settled.players.map(p=>p.id===loser.id?{...p,pieces}:p)};
 const duelResult={winnerIds:[winner.id],loserId:loser.id,pieceRewards:{},playerStatsDelta:{bluffsAttempted:0,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:0},summaryLog:[]},done=completeSeasonDuel(s,duelResult,1),own=done.players[0]!.pieces;
 assert.equal(own.length,winner.pieces.length+6);assert.equal(new Set(own.map(p=>p.id)).size,own.length);assert.ok(pieces.every(p=>own.some(a=>a.id===p.id)));assert.equal(done.players[1]!.pieces.length,0);assert.equal(completeSeasonDuel(done,duelResult,1),done);
 for(const n of [-1,Number.POSITIVE_INFINITY,Number.MAX_SAFE_INTEGER])assert.ok(Number.isSafeInteger(chefStakeAmount(n,['iron_stakes']))&&chefStakeAmount(n,['iron_stakes'])>=0);
});
for(const game of GAME_CATALOGUE)test(`chef all 5 stacked: ${game.id} legally initializes, survives JSON and preserves fixed deck/board`,async()=>{
 await ensureGameRuntime(game.id);const season=make([...CHEF_MODIFIER_IDS]),players=season.players.slice(0,game.maxPlayers),ctx={players,contracts:[],relationships:createRelationshipMatrix(players),socialSignals:[],day:1,matchId:`chef-${game.id}`,rngSeed:460,difficulty:chefAiDifficulty(season.config),m2Enabled:true,chefModifiers:[...CHEF_MODIFIER_IDS]},p=game.kind==='main'?getMainPlugin(game.id):getDeathPlugin(game.id),state=p.createInitialState(ctx as never);
 assert.equal(p.validateRuntime(state,ctx as never),true,game.id+' initial');assert.equal(p.validateRuntime(JSON.parse(JSON.stringify(state)),ctx as never),true,game.id+' restore');assert.equal(getRuntimeContract(game.id)?.validate(state,ctx.matchId),true,game.id+' official save');
});
test('tight pantry lifetime full ten-round legal settlement and pre-ante holdem full eight-round folds retain strict validation',()=>{
 const players=make(['tight_pantry']).players,ctx={players,contracts:[],relationships:createRelationshipMatrix(players),socialSignals:[],day:1,matchId:'chef-smoke',rngSeed:460,difficulty:'pro' as const};let time=createLifetimeAuction(ctx);assert.equal(time.balances.human,450);
 for(let r=1;r<=10;r++){for(const p of players)time=lockLifetimeBid(time,p.id,p.isHuman?1:0);time=resolveLifetimeRound(time);assert.equal(validateLifetimeRuntime(time),true);if(r<10)time=advanceLifetimeRound(time);}assert.equal(time.status,'FINISHED');
 let poker=createChoiceHoldem({...ctx,players:players.slice(0,2)});assert.equal(poker.chips.human,14);for(let r=1;r<=8;r++){poker=applyChoiceBet(poker,poker.turn,{kind:'FOLD'});assert.equal(validateChoiceRuntime(poker),true);if(poker.status==='FINISHED')break;poker=advanceChoiceRound(poker);}assert.equal(poker.status,'FINISHED');
});
