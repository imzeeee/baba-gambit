import assert from 'node:assert/strict';
import test from 'node:test';
import {createConfiguredSeason,enterMainMatch,completeMainMatch,pickEliminationOpponent,chooseDeathGame,burnSeasonPiece,completeSeasonDuel,nextDay,getEligibleOpponents} from '../src/season/engine';
import {createSeasonConfig} from '../src/v2/types';
import {createSeededRng} from '../src/utils/rng';
import {createTrackedRng} from '../src/v2/random';
import {enableM3Plugins} from '../src/m3/register';
import {listMainPlugins,listDeathPlugins,getMainPlugin,getDeathPlugin} from '../src/minigames/registry';
import {createNewMain,prepareNewMain,lockNewMain,resolveNewMain,advanceNewMain,commonsPayoffs,goldenPayoffs,burnNewMain,canBurnNewMain,buildNewMainObservation,chooseNewMain,getNewMainResult,validateNewMainRuntime,type NewMainState} from '../src/m3/mainEngine';
import {createIndianPoker,applyPokerAction,advancePokerRound,resolvePokerTiebreak,getIndianPokerObservation,choosePokerAction,probeIndianPoker,validateIndianPokerRuntime,getIndianPokerResult,type IndianPokerState} from '../src/minigames/indianPoker/engine';
import {createDualCipher,setCipherSecret,submitCipherGuess,resolveCipherTiebreak,revealCipherSymbol,buildCipherObservation,chooseCipherGuess,cipherCandidates,cipherInformationScore,validCipher,validateDualCipherRuntime,ALL_CIPHERS} from '../src/minigames/dualCipher/engine';
import {scoreMastermind} from '../src/meta/puzzles';
import {createSaveRecord,parseSaveSlots,serializeSaveSlots,emptySaveSlots,isRunSnapshot,type RunSnapshot} from '../src/v2/saves';
import {createMetaStore,useMetaStore} from '../src/store/useMetaStore';
import {useSeasonStore} from '../src/store/useSeasonStore';
import {useSaveStore} from '../src/store/useSaveStore';
import {mountM3Modifier} from '../src/m3/modifiers';
import {profileLedgerEventId} from '../src/meta/profileEvents';
import type {MainMatchInitContext,DeathMatchInitContext,PluginRuntimeSnapshot} from '../src/v2/pluginTypes';
import type {SecretContract} from '../src/types/social';
enableM3Plugins();
function ctx(n=6,seed=34):MainMatchInitContext {const s=createConfiguredSeason('m3',createSeasonConfig('grand_5d','pro',seed));return {players:s.players.slice(0,n),relationships:s.relationships,contracts:[],socialSignals:[],day:1,matchId:'m3-main',difficulty:'pro',rngSeed:seed,m2Enabled:true};}
function death(seed=19):DeathMatchInitContext {return {...ctx(2,seed),contracts:[],matchId:'m3-duel'};}
function funded<T extends MainMatchInitContext|DeathMatchInitContext>(input:T):T{return {...input,players:input.players.map(p=>({...p,pieces:[0,1,2].map(n=>({id:`coin-${p.id}-${n}`,source:'TRADE' as const,glyphId:'NONE' as const,isFlipped:false,rotation:0 as const}))}))};}
function seal(s:NewMainState,value:(id:string)=>number|'FARM'|'BUILD'|'RAID'){return {...s,status:'AWAITING_REVEAL' as const,choices:Object.fromEntries(s.players.map(p=>[p.id,value(p.id)]))};}
function fullMain(s:NewMainState){const random=createSeededRng(53);while(s.status!=='FINISHED'){s=prepareNewMain(s,random);s=lockNewMain(s,'human',s.gameId==='commonsPlunder'?'BUILD':31);s=resolveNewMain(s);if(s.status==='ROUND_RESULT')s=advanceNewMain(s);}return s;}
test('M3 explicitly registers seven real games idempotently and the first four main days never repeat',()=>{
  enableM3Plugins();assert.equal(listMainPlugins().length,4);assert.equal(listDeathPlugins().length,3);
  assert.equal(getMainPlugin('commonsPlunder').proposalTemplates?.length,2);
  for(let seed=0;seed<30;seed++){const s=createConfiguredSeason('schedule',createSeasonConfig('grand_5d','pro',seed));assert.equal(new Set(s.mainSchedule!.slice(0,4)).size,4);assert.notEqual(s.mainSchedule![3],s.mainSchedule![4]);}
});
test('all new main plugins complete for every legal size 3–8 and retain exact original inputs',()=>{
  for(const id of ['commonsPlunder','goldenMean'] as const)for(let n=3;n<=8;n++){const input=ctx(n),before=JSON.stringify(input),game=fullMain(createNewMain(id,input));assert.equal(game.history.length,id==='commonsPlunder'?6:5);assert.equal(getNewMainResult(game).rankingIds.length,n);assert.equal(validateNewMainRuntime(game,input.players,input.matchId),true);assert.equal(JSON.stringify(input),before);}
});
test('commons farming is stable, construction pool expands and single raider receives exactly unprotected shares',()=>{
  assert.deepEqual(commonsPayoffs({a:'FARM',b:'FARM',c:'FARM'}),{a:2,b:2,c:2});
  const build=commonsPayoffs({a:'BUILD',b:'BUILD',c:'BUILD'});assert.equal(Object.values(build).reduce((a,b)=>a+b,0),16);
  assert.deepEqual(commonsPayoffs({a:'BUILD',b:'BUILD',c:'RAID'}),{a:0,b:0,c:10});
  assert.deepEqual(commonsPayoffs({a:'BUILD',b:'BUILD',c:'RAID'},['a']),{a:5,b:0,c:5});
});
test('two or more raiders conflict to zero while builders retain the public pool, and an empty pool pays no raid profit',()=>{
  assert.deepEqual(commonsPayoffs({a:'BUILD',b:'RAID',c:'RAID'}),{a:4,b:0,c:0});
  assert.deepEqual(commonsPayoffs({a:'FARM',b:'RAID',c:'FARM'}),{a:2,b:0,c:2});
});
test('commons protection charges one actual piece, blocks a second payment in the round and caps the match at two',()=>{
  let s=prepareNewMain(createNewMain('commonsPlunder',funded(ctx(3))),createSeededRng(1));const before=s.players[0]!.pieces.length;
  s=burnNewMain(s,'human');assert.equal(s.players[0]!.pieces.length,before-1);assert.equal(canBurnNewMain(s,'human'),false);assert.throws(()=>burnNewMain(s,'human'));
  s=advanceNewMain(resolveNewMain(lockNewMain(s,'human','BUILD')));s=prepareNewMain(s,createSeededRng(2));s=burnNewMain(s,'human');s=advanceNewMain(resolveNewMain(lockNewMain(s,'human','BUILD')));s=prepareNewMain(s,createSeededRng(3));assert.equal(canBurnNewMain(s,'human'),false);
});
test('golden mean uses exact integer-scaled distances, collision and precise-hit rules activate at documented rounds',()=>{
  assert.deepEqual(goldenPayoffs({a:10,b:10,c:40},1).invalidIds,[]);
  const collided=goldenPayoffs({a:10,b:10,c:40},2);assert.deepEqual(collided.invalidIds,['a','b']);assert.equal(collided.gains.c,1);
  assert.deepEqual(goldenPayoffs({a:10,b:10,c:10},2).gains,{a:0,b:0,c:0});
  const exact=goldenPayoffs({a:24,b:30,c:36},3);assert.equal(exact.target,24);assert.equal(exact.gains.a,2);
});
test('golden tied nearest numbers both score and two-person 0-vs-100 reverses only after the extra rule activates',()=>{
  const tie=goldenPayoffs({a:15,b:25,c:35},1);assert.equal(tie.gains.a,1);assert.equal(tie.gains.b,1);
  assert.equal(goldenPayoffs({a:0,b:100},1).gains.a,1);assert.equal(goldenPayoffs({a:0,b:100},4).gains.b,1);
});
test('mean legal peek reveals only a band, cannot duplicate or act after final sealing, and never rerolls sealed NPC numbers',()=>{
  let s=prepareNewMain(createNewMain('goldenMean',funded(ctx(3))),createSeededRng(4));const sealed={...s.choices};s=burnNewMain(s,'human',s.players[1]!.id);
  assert.match(s.peek.human!.band,/低位|中位|高位/);assert.deepEqual(s.choices,sealed);assert.throws(()=>burnNewMain(s,'human',s.players[2]!.id));
  s=lockNewMain(s,'human',34);assert.throws(()=>lockNewMain(s,'human',35));assert.equal(canBurnNewMain(s,'human'),false);
});
test('all three levels remain seeded and legal; secret current player choices never reach an NPC observation',()=>{
  for(const game of ['commonsPlunder','goldenMean'] as const)for(const difficulty of ['rookie','pro','god'] as const){const s=createNewMain(game,{...ctx(3),difficulty}),id=s.players[1]!.id;
    const o=buildNewMainObservation(s,id),changed=buildNewMainObservation({...s,choices:{human:game==='commonsPlunder'?'RAID':100}},id);assert.deepEqual(o,changed);assert.deepEqual(chooseNewMain(o,createSeededRng(3)),chooseNewMain(o,createSeededRng(3)));}
});
test('registry AI adapters honour the requested Level-k tier without changing the saved difficulty',()=>{
  const plugin=getMainPlugin('goldenMean'),s=plugin.createInitialState(ctx(3));
  assert.equal(plugin.getAiDecision(s,'lin-mo','rookie',()=>.5),40);
  assert.equal(plugin.getAiDecision(s,'lin-mo','pro',()=>.5),32);
  assert.equal(plugin.getAiDecision(s,'lin-mo','god',()=>.5),26);
  assert.equal((s as NewMainState).difficulty,'pro');
});
function pact(type:'commons_pact'|'mean_anchor'|'mean_split'):SecretContract{return {id:`pact-${type}`,members:['human','lin-mo'],dayCreated:1,scope:'NO_ATTACK',isBroken:false,plannedBetrayerIds:[],tactical:{proposalId:'proposal',type,roundsCovered:2}};}
test('both new mains report actual promise keeping and betrayal and host writes both directed edges exactly once',()=>{
  for(const [id,type]of [['commonsPlunder','commons_pact'],['goldenMean','mean_split']] as const){let host=createConfiguredSeason('m3-host',createSeasonConfig('grand_5d','pro',40));host={...host,mainSchedule:[id,...host.mainSchedule!.slice(1)],contracts:[pact(type)]};host=enterMainMatch(host,createSeededRng(1));
    let s=createNewMain(id,{...ctx(),players:host.players,relationships:host.relationships,contracts:host.contracts,matchId:host.mainMatchId});
    for(let round=1;round<=s.maxRounds;round++){s=resolveNewMain(seal(s,actor=>id==='commonsPlunder'?(actor==='human'&&round===2?'RAID':'BUILD'):actor==='human'?(round===2?90:20):50));if(s.status==='ROUND_RESULT')s=advanceNewMain(s);}
    const result=getNewMainResult(s);assert.ok(result.keptPacts!.some(e=>e.round===1));assert.ok(result.breaches.some(e=>e.betrayerId==='human'&&e.round===2));
    const next=completeMainMatch(host,result,host.mainMatchId);assert.ok(next.relationships['lin-mo']!.human!.grudge>host.relationships['lin-mo']!.human!.grudge);assert.strictEqual(completeMainMatch(next,result,host.mainMatchId),next);}
});
test('lure is delivered as scoped, fallible cooperative information and never discloses any sealed choice',()=>{
  const c:SecretContract={...pact('commons_pact'),tactical:{proposalId:'trap',type:'commons_trap',roundsCovered:2,targetId:'lu-xiao'}};
  const s=prepareNewMain(createNewMain('commonsPlunder',{...ctx(3),contracts:[c]}),createSeededRng(1));
  const target=buildNewMainObservation(s,'lu-xiao'),other=buildNewMainObservation(s,'lin-mo');assert.ok(target.signals.some(sig=>sig.stance==='COOPERATIVE'));assert.equal(other.signals.length,0);assert.equal('choices' in target,false);
});
test('new-main round checkpoints restore the same random stream and commitments',()=>{
  const rng=createTrackedRng(987),s=prepareNewMain(createNewMain('goldenMean',ctx(8)),rng.next),json=JSON.stringify({s,step:rng.getStep()});
  const loaded=JSON.parse(json),copy=advanceNewMain(resolveNewMain(lockNewMain(loaded.s,'human',22))),expected=advanceNewMain(resolveNewMain(lockNewMain(s,'human',22)));
  assert.deepEqual(prepareNewMain(copy,createTrackedRng(987,loaded.step).next),prepareNewMain(expected,rng.next));
});
function forceCard(s:IndianPokerState,id:string,n:number):IndianPokerState{const deck=[...s.decks[id]!],index=deck.indexOf(n),pos=s.round-1;[deck[pos],deck[index]]=[deck[index]!,deck[pos]!];return {...s,decks:{...s.decks,[id]:deck},cards:{...s.cards,[id]:n}};}
test('poker deals two independently seeded unique decks, exact antes and preserves total temporary currency',()=>{
  const s=createIndianPoker(death(),createSeededRng(1));assert.equal(s.pot,2);assert.deepEqual(Object.values(s.chips),[19,19]);assert.equal(new Set(s.decks.human).size,10);assert.deepEqual(s,createIndianPoker(death(),createSeededRng(1)));
});
test('a ten-card fold pays the whole pot plus the extra three-chip penalty; non-ten fold pays no penalty',()=>{
  const s=forceCard(createIndianPoker(death(),createSeededRng(3)),'human',10),next=applyPokerAction(s,'human',{kind:'FOLD'});assert.equal(next.chips.human,16);assert.equal(next.chips['lin-mo'],24);assert.equal(next.history[0]!.penalty,3);
  const normal=applyPokerAction(forceCard(s,'human',9),'human',{kind:'FOLD'});assert.equal(normal.chips.human,19);assert.equal(normal.history[0]!.penalty,0);
});
test('ten-card fold penalty is capped at remaining chips and cannot create negative stacks',()=>{
  let s=forceCard(createIndianPoker(death(),createSeededRng(1)),'human',10);s={...s,chips:{human:2,'lin-mo':36}};
  const n=applyPokerAction(s,'human',{kind:'FOLD'});assert.equal(n.chips.human,0);assert.equal(n.chips['lin-mo'],40);assert.equal(n.history[0]!.penalty,2);assert.equal(n.status,'FINISHED');
});
test('poker checks, calls, raise limits and hidden-card ties settle without negative stacks or side-pot loss',()=>{
  let s=createIndianPoker(death(),createSeededRng(4));s=forceCard(forceCard(s,'human',8),'lin-mo',8);s=applyPokerAction(s,'human',{kind:'CHECK'});s=applyPokerAction(s,'lin-mo',{kind:'CHECK'});assert.deepEqual(Object.values(s.chips),[20,20]);
  s=advancePokerRound(s);for(let i=0;i<4;i++)s=applyPokerAction(s,s.turn,{kind:'RAISE',amount:1});assert.throws(()=>applyPokerAction(s,s.turn,{kind:'RAISE',amount:1}));assert.throws(()=>applyPokerAction(s,s.turn,{kind:'CHECK'}));s=applyPokerAction(s,s.turn,{kind:'CALL'});assert.equal(Object.values(s.chips).reduce((a,b)=>a+b,0),40);
});
test('poker AI invariance: replacing its own hidden card cannot change its observation or seeded action',()=>{
  const s=createIndianPoker(death(),createSeededRng(9)),id='lin-mo';const a=forceCard(s,id,1),b=forceCard(s,id,10);
  assert.deepEqual(getIndianPokerObservation(a,id),getIndianPokerObservation(b,id));assert.deepEqual(choosePokerAction(getIndianPokerObservation(a,id),s.players[1]!,createSeededRng(7)),choosePokerAction(getIndianPokerObservation(b,id),s.players[1]!,createSeededRng(7)));
  assert.equal('decks' in getIndianPokerObservation(a,id),false);assert.equal('cards' in getIndianPokerObservation(a,id),false);
});
test('poker parity or band purchases hide exact points, spend once per round and survive JSON restore',()=>{
  const s=createIndianPoker(funded(death()),createSeededRng(2)),next=probeIndianPoker(s,'human','PARITY');assert.ok(['奇数','偶数'].includes(next.hints.human!.value));assert.equal(next.players[0]!.pieces.length,2);assert.throws(()=>probeIndianPoker(next,'human','BAND'));assert.equal(validateIndianPokerRuntime(JSON.parse(JSON.stringify(next))),true);
});
test('both new death simulations terminate legally for every difficulty and a broad set of seeds',()=>{
  for(const id of ['indianPoker','dualCipher'])for(const difficulty of ['rookie','pro','god'] as const)for(let seed=1;seed<=12;seed++){
    const context={...death(seed),players:ctx(8).players.filter(p=>!p.isHuman).slice(0,2),difficulty};const a=getDeathPlugin(id).simulate!(context,createSeededRng(seed)),b=getDeathPlugin(id).simulate!(context,createSeededRng(seed));assert.deepEqual(a,b);assert.equal(a.winnerIds.length,1);assert.notEqual(a.winnerIds[0],a.loserId);
  }
});
test('human poker play reports folds and bluffs from resolved public history without counting burns twice',()=>{
  const rng=createSeededRng(43);let s=createIndianPoker(death(),rng);
  while(s.status!=='FINISHED'){
    if(s.status==='ROUND_RESULT')s=advancePokerRound(s);
    else if(s.status==='TIEBREAK')s=resolvePokerTiebreak(s,rng);
    else s=applyPokerAction(s,s.turn,choosePokerAction(getIndianPokerObservation(s,s.turn),s.players.find(p=>p.id===s.turn)!,rng));
  }
  const result=getIndianPokerResult(s);assert.equal(result.profileDelta!.pokerHands,s.history.length);assert.ok(result.profileDelta!.pokerFolds!>=0);assert.equal(result.profileDelta!.piecesBurned,undefined);
});
test('poker tied eighth-round stacks resolve using two distinct public draws without a seat-biased default winner',()=>{
  const s={...createIndianPoker(death(),createSeededRng(1)),status:'TIEBREAK' as const};const winners=new Set(Array.from({length:30},(_,n)=>resolvePokerTiebreak(s,createSeededRng(n)).winnerId));assert.equal(winners.size,2);
});
function cipher(){const s=createDualCipher(funded(death()),createSeededRng(21));return setCipherSecret(s,'human',[0,1,2,3]);}
test('cipher secret setting rejects duplicate/out-of-range symbols and cannot be rewritten',()=>{
  const s=createDualCipher(death(),createSeededRng(1));assert.throws(()=>setCipherSecret(s,'human',[0,0,2,3]));assert.throws(()=>setCipherSecret(s,'human',[0,1,2,9]));const n=setCipherSecret(s,'human',[0,1,2,3]);assert.throws(()=>setCipherSecret(n,'human',[1,2,3,4]));
});
test('first-seat decryption preserves the second seat equalising guess and simultaneous solutions require tiebreak',()=>{
  let s=cipher();s=submitCipherGuess(s,'human',s.secrets['lin-mo']!);assert.equal(s.status,'PLAYING');assert.equal(s.turn,'lin-mo');s=submitCipherGuess(s,'lin-mo',s.secrets.human!);assert.equal(s.status,'TIEBREAK');assert.equal(resolveCipherTiebreak(s,createSeededRng(1)).status,'FINISHED');
});
test('cipher same-round ties prefer stronger cumulative logical deductions and never inspect hidden secrets to rank clues',()=>{
  const s=cipher(),secret=[0,1,2,3];
  const first={round:1,guess:[0,1,2,4],...scoreMastermind(secret,[0,1,2,4])},second={round:1,guess:[4,5,0,1],...scoreMastermind(secret,[4,5,0,1])};
  assert.notEqual(cipherInformationScore([first]),cipherInformationScore([second]));
  const tied={...s,status:'TIEBREAK' as const,attempts:{human:[first],'lin-mo':[second]}};
  const expected=cipherInformationScore([first])>cipherInformationScore([second])?'human':'lin-mo';
  assert.equal(resolveCipherTiebreak(tied,()=>0).winnerId,expected);assert.equal(resolveCipherTiebreak({...tied,secrets:{human:[4,3,2,1],'lin-mo':[1,2,3,4]}},()=>.99).winnerId,expected);
});
test('either seat can win in the same fair round when the other fails to solve',()=>{
  let s=cipher();s=submitCipherGuess(s,'human',s.secrets['lin-mo']!);s=submitCipherGuess(s,'lin-mo',[1,2,3,0]);assert.equal(s.winnerId,'human');
  s=cipher();const wrong=ALL_CIPHERS.find(c=>c.join('')!==s.secrets['lin-mo']!.join(''))!;s=submitCipherGuess(s,'human',wrong);s=submitCipherGuess(s,'lin-mo',s.secrets.human!);assert.equal(s.winnerId,'lin-mo');
});
test('cipher AI filters constraints and all levels avoid previous guesses without observing the target secret',()=>{
  const s=cipher(),a=buildCipherObservation(s,'lin-mo'),different={...s,secrets:{...s.secrets,human:[2,3,4,5]}};assert.deepEqual(a,buildCipherObservation(different,'lin-mo'));
  for(const difficulty of ['rookie','pro','god'] as const){const input={...a,difficulty},g=chooseCipherGuess(input,createSeededRng(3));assert.equal(validCipher(g),true);assert.deepEqual(g,chooseCipherGuess({...buildCipherObservation(different,'lin-mo'),difficulty},createSeededRng(3)));}
  const next=submitCipherGuess(s,'human',[1,2,3,4]);const obs=buildCipherObservation(next,'human');assert.ok(cipherCandidates(obs).some(c=>c.join('')===s.secrets['lin-mo']!.join('')));
  const guess=chooseCipherGuess({...obs,difficulty:'pro'},createSeededRng(6));assert.notEqual(guess.join(''),'1234');assert.ok(cipherCandidates(obs).some(c=>c.join('')===guess.join('')));
});
test('cipher purchases reveal a true distinct symbol without position and prohibit duplicate payment in the same round',()=>{
  const s=cipher(),n=revealCipherSymbol(s,'human',createSeededRng(1));assert.equal(n.revealed.human!.length,1);assert.ok(s.secrets['lin-mo']!.includes(n.revealed.human![0]!));assert.equal(n.players[0]!.pieces.length,2);assert.throws(()=>revealCipherSymbol(n,'human',createSeededRng(1)));assert.equal(validateDualCipherRuntime(JSON.parse(JSON.stringify(n))),true);
});
test('cipher duplicate guesses and corrupted feedback are rejected rather than granting a reset on restore',()=>{
  let s=cipher();const wrong=ALL_CIPHERS.find(c=>c.join('')!==s.secrets['lin-mo']!.join(''))!;s=submitCipherGuess(s,'human',wrong);s=submitCipherGuess(s,'lin-mo',[1,2,3,0]);assert.throws(()=>submitCipherGuess(s,'human',wrong));
  const bad=structuredClone(s);bad.attempts.human![0]!.bulls=99;assert.equal(validateDualCipherRuntime(bad),false);
});
function snapshot(season:ReturnType<typeof createConfiguredSeason>,runtime:PluginRuntimeSnapshot):RunSnapshot{return {season,runtimeSnapshots:{[runtime.matchId]:runtime},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:1};}
test('all four new plugin private runtimes round-trip through manual save slots and restore deterministic streams',()=>{
  for(const id of ['commonsPlunder','goldenMean','indianPoker','dualCipher']){let season=createConfiguredSeason('save-new',createSeasonConfig('grand_5d','pro',25));let state:unknown;let token:string;
    if(id==='commonsPlunder'||id==='goldenMean'){season={...season,mainSchedule:[id,...season.mainSchedule!.slice(1)]};season=enterMainMatch(season,createSeededRng(1));token=season.mainMatchId;state=prepareNewMain(createNewMain(id,{...ctx(),players:season.players,matchId:token}),createSeededRng(2));}
    else{season={...season,phase:'DEATH_MATCH',eliminationPair:['human','lin-mo'],duelId:1,deathGameId:id};token=`${season.sessionId}-duel-1`;state=id==='indianPoker'?createIndianPoker({...death(),matchId:token},createSeededRng(1)):createDualCipher({...death(),matchId:token},createSeededRng(1));}
    const runtime={pluginId:id,matchId:token,state,rngStep:13,profileDelta:{}};assert.equal(isRunSnapshot(snapshot(season,runtime)),true,id);const slots=emptySaveSlots();slots.slot_1=createSaveRecord('slot_1',snapshot(season,runtime));const restored=parseSaveSlots(serializeSaveSlots(slots));assert.equal(restored.notice,null);assert.deepEqual(restored.slots.slot_1!.snapshot.runtimeSnapshots[token]!.state,JSON.parse(JSON.stringify(state)));}
});
test('real three-candidate nomination belongs to the nominated party and selection survives save before the duel',()=>{
  let s=createConfiguredSeason('three-choice',createSeasonConfig('grand_5d','pro',3));s={...s,phase:'ELIMINATION_PICK',mainResult:{rankingIds:s.players.map(p=>p.id),winnerId:'gu-an',loserId:'human',detainedPlayerId:'lin-mo'}};
  s=pickEliminationOpponent(s,'lin-mo',createSeededRng(1));assert.equal(s.phase,'DEATH_MATCH_SELECT');assert.equal(s.deathChooserId,'lin-mo');assert.equal(s.deathCandidates!.length,3);assert.equal(new Set(s.deathCandidates).size,3);
  assert.throws(()=>chooseDeathGame(s,'futureGame'));assert.equal(chooseDeathGame(s,'indianPoker').deathGameId,'indianPoker');assert.equal(chooseDeathGame(s,'dualCipher').phase,'DEATH_MATCH');
});
test('host death privileges validate scope, per-round tokens and whole-match limits without minting currency',()=>{
  let s=createConfiguredSeason('burn-new',createSeasonConfig('grand_5d','pro',1));s={...s,phase:'DEATH_MATCH',eliminationPair:['human','lin-mo'],deathGameId:'dualCipher',duelId:1,players:funded(ctx(8)).players};
  const before=s.players[0]!.pieces.length;s=burnSeasonPiece(s,'human','DC_SYMBOL:1');assert.equal(s.players[0]!.pieces.length,before-1);assert.throws(()=>burnSeasonPiece(s,'human','DC_SYMBOL:1'));assert.throws(()=>burnSeasonPiece(s,'human','IP_PROBE:2'));s=burnSeasonPiece(s,'human','DC_SYMBOL:2');assert.throws(()=>burnSeasonPiece(s,'human','DC_SYMBOL:3'));
});
test('burn round aliases and malformed new-game runtime data cannot bypass the restored payment ledger',()=>{
  let s=createConfiguredSeason('aliases',createSeasonConfig('grand_5d','pro',1));s={...s,phase:'DEATH_MATCH',eliminationPair:['human','lin-mo'],deathGameId:'dualCipher',duelId:1,players:funded(ctx(8)).players};
  assert.throws(()=>burnSeasonPiece(s,'human','DC_SYMBOL:01'));assert.throws(()=>burnSeasonPiece(s,'human','DC_SYMBOL:1:extra'));
  assert.equal(validateNewMainRuntime({...createNewMain('commonsPlunder',ctx()),players:[null,null,null]}),false);
  assert.equal(validateIndianPokerRuntime({...createIndianPoker(death(),createSeededRng(1)),players:[null,null]}),false);
  const bad={...cipher(),attempts:{human:[null],'lin-mo':[]}};assert.equal(validateDualCipherRuntime(bad),false);
});
test('M3 aggregate telemetry persists in the original profile namespace without removing old values',()=>{
  const data=new Map<string,string>(),storage={getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>{data.set(k,v);},removeItem:(k:string)=>{data.delete(k);}};
  const m=createMetaStore({storage,saveId:'m3-meta'});m.getState().recordProfile({cardsPlayed:4,pokerHands:8,pokerFolds:3,commonsRaids:2,cipherGuesses:4},'m3-run');
  const restored=createMetaStore({storage,saveId:'fallback'}).getState();assert.equal(restored.playerProfile.cardsPlayed,4);assert.equal(restored.playerProfile.pokerFolds,3);assert.equal(restored.playerProfile.commonsRaids,2);assert.equal(restored.playerProfile.cipherGuesses,4);
});
test('profile ledger IDs survive refresh, cannot collide with legacy counters and deduplicate replayed slot events',()=>{
  const data=new Map<string,string>(),storage={getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>{data.set(k,v);},removeItem:(k:string)=>{data.delete(k);}};
  const base=createConfiguredSeason('refresh-ledger',createSeasonConfig('grand_5d','pro',3));
  const meta=createMetaStore({storage});meta.getState().recordProfile({agreementsMade:1},`${base.sessionId}-transition-1`);
  const ended={...base,phase:'SEASON_END' as const,runProfile:{agreementsMade:1,seasonsPlayed:1,cipherGuesses:4}};
  const key=profileLedgerEventId(ended);meta.getState().recordProfile({seasonsPlayed:1,cipherGuesses:4},key);
  const refreshed=createMetaStore({storage});assert.equal(refreshed.getState().playerProfile.seasonsPlayed,1);
  const replay={...ended,runProfile:{cipherGuesses:4,seasonsPlayed:1,agreementsMade:1}};
  assert.equal(profileLedgerEventId(replay),key);refreshed.getState().recordProfile({seasonsPlayed:1,cipherGuesses:4},profileLedgerEventId(replay));
  assert.equal(refreshed.getState().playerProfile.seasonsPlayed,1);assert.equal(refreshed.getState().playerProfile.cipherGuesses,4);
  assert.notEqual(profileLedgerEventId({...ended,runProfile:{...ended.runProfile,piecesBurned:1}}),key);
});
test('season-store elimination after load records career and new-game metrics exactly once across slot replay',async()=>{
  useMetaStore.getState().resetAllProgress();useSeasonStore.getState().startSeason(createSeasonConfig('grand_5d','rookie',29));
  const initial=useSeasonStore.getState().season,sessionId=initial.sessionId;
  useSeasonStore.setState({season:{...initial,phase:'DEATH_MATCH',duelId:1,deathGameId:'dualCipher',eliminationPair:['human','lin-mo'],runProfile:{}}});
  await Promise.resolve();await Promise.resolve();assert.equal(useSeasonStore.getState().saveRun('slot_1'),true);
  // This was the legacy counter ID reused by the first transition after a browser refresh.
  useMetaStore.getState().recordProfile({piecesBurned:1},`${sessionId}-transition-1`);
  const result={winnerIds:['lin-mo'],loserId:'human',pieceRewards:{},summaryLog:[],playerStatsDelta:{bluffsAttempted:0,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:0},profileDelta:{cipherGuesses:4,cipherSolved:0}};
  useSeasonStore.getState().complete(result,sessionId,1);
  assert.equal(useMetaStore.getState().playerProfile.seasonsPlayed,1);assert.equal(useMetaStore.getState().playerProfile.cipherGuesses,4);
  assert.equal(useSeasonStore.getState().loadRun('slot_1'),true);useSeasonStore.getState().complete(result,sessionId,1);
  assert.equal(useMetaStore.getState().playerProfile.seasonsPlayed,1);assert.equal(useMetaStore.getState().playerProfile.cipherGuesses,4);
  assert.equal(useSeasonStore.getState().season.runProfile!.seasonsPlayed,1);
  useSeasonStore.getState().discardRun();useSaveStore.getState().clearAll();await Promise.resolve();
});
test('optional M3 modifiers are seeded, preserve old games and enforce both no-burn and final-round scoring',()=>{
  const base=createConfiguredSeason('modifiers',createSeasonConfig({mode:'grand_5d',rngSeed:8,ruleModifiers:true}));const staged={...base,phase:'MAIN_MATCH' as const,mainMatchId:'one',mainSchedule:['commonsPlunder',...base.mainSchedule!.slice(1)]};
  assert.deepEqual(mountM3Modifier(staged).activeModifier,mountM3Modifier({...staged,sessionId:'another'}).activeModifier);
  const s=createNewMain('commonsPlunder',{...funded(ctx(3)),modifier:{id:'no-burn',name:'禁止烧',description:'test',appliesTo:'both',disablePieceBurn:true}});assert.equal(canBurnNewMain(prepareNewMain(s,createSeededRng(1)),'human'),false);
  const final={...createNewMain('goldenMean',ctx(3)),round:5,modifier:{id:'double',name:'双倍',description:'test',appliesTo:'main' as const,doubleFinalRound:true}};const result=resolveNewMain(seal(final,id=>id==='human'?24:id==='lin-mo'?30:36));assert.equal(result.scores.human,4);
});
test('expanded five-day schedule runs real new mains and three-way death selection through all seven eliminations',()=>{
  let s=createConfiguredSeason('m3-full-season',createSeasonConfig('grand_5d','pro',74));
  for(let day=1;day<=5;day++){
    s=enterMainMatch(s,createSeededRng(day));const id=s.mainSchedule![day-1]!;
    // Real new engines are used whenever the seeded schedule selects them.
    if(id==='commonsPlunder'||id==='goldenMean')s=completeMainMatch(s,getNewMainResult(fullMain(createNewMain(id as 'commonsPlunder'|'goldenMean',{...ctx(),players:s.players.filter(p=>p.isAlive),relationships:s.relationships,contracts:s.contracts,day,matchId:s.mainMatchId}))),s.mainMatchId);
    else {const rankingIds=s.players.filter(p=>p.isAlive).map(p=>p.id);s=completeMainMatch(s,{gameId:id,matchId:s.mainMatchId,rankingIds,winnerIds:[rankingIds[0]!],loserId:rankingIds.at(-1)!,pieceRewards:{},breaches:[],summaryLog:[],playerStatsDelta:{bluffsAttempted:0,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:0}},s.mainMatchId);}
    s=pickEliminationOpponent(s,s.mainResult!.loserId==='human'?getEligibleOpponents(s)[0]!.id:undefined,createSeededRng(day+10));assert.equal(s.deathCandidates!.length,3);s=chooseDeathGame(s,day%2?'indianPoker':'dualCipher');
    const pair=s.eliminationPair!,winner=pair.includes('human')?'human':pair[0],loser=pair.find(p=>p!==winner)!;
    s=completeSeasonDuel(s,{winnerIds:[winner],loserId:loser,pieceRewards:{},summaryLog:[],playerStatsDelta:{bluffsAttempted:0,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:0}},s.duelId);
    assert.equal(s.players.filter(p=>p.isAlive).length,8-day);assert.equal(s.phase,'NIGHT_SHIFT');if(day<5)s=nextDay(s);
  }
  for(let final=0;final<2;final++){s=nextDay(s);s=chooseDeathGame(s,'dualCipher');const pair=s.eliminationPair!,winner=pair.includes('human')?'human':pair[0],loser=pair.find(p=>p!==winner)!;s=completeSeasonDuel(s,{winnerIds:[winner],loserId:loser,pieceRewards:{},summaryLog:[],playerStatsDelta:{bluffsAttempted:0,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:0}},s.duelId);}
  assert.equal(s.phase,'SEASON_END');assert.equal(s.championId,'human');assert.equal(s.settledDuelIds.length,7);
});
