import test from 'node:test';
import assert from 'node:assert/strict';
import {createConfiguredSeason} from '../src/season/engine';
import {createSeasonConfig} from '../src/v2/types';
import {createSeededRng} from '../src/utils/rng';
import {createPsyche,evolvePsyche} from '../src/v3/psychology/engine';
import {mentalPolicy,mentalMemory} from '../src/v3/psychology/decision';
import type {Player} from '../src/types/game';
import type {NpcPsyche} from '../src/v3/psychology/types';
import type {DeathMatchInitContext,MainMatchInitContext} from '../src/v2/pluginTypes';
import type {SecretContract} from '../src/types/social';
import {createIndianPoker,getIndianPokerObservation,choosePokerAction,applyPokerAction} from '../src/minigames/indianPoker/engine';
import {createLiarsDice,buildDiceObservation,chooseDiceAction,legalDiceBid} from '../src/minigames/liarsDice/engine';
import {createLimitedRps,sealRpsCard,buildRpsObservation,chooseRpsBet,chooseRpsCard} from '../src/minigames/limitedRps/engine';
import {createMatch,buildAiObservation} from '../src/minigames/blackAndWhite/engine';
import {chooseCard} from '../src/minigames/blackAndWhite/ai';
import {createAuction} from '../src/minigames/blindAuction/engine';
import {buildAuctionObservation,chooseAuctionBid} from '../src/minigames/blindAuction/ai';
import {createMinorityGame,buildMinorityObservation} from '../src/minigames/minorityGame/engine';
import {scoreMinorityVotes} from '../src/minigames/minorityGame/ai';
import {createNewMain,buildNewMainObservation,chooseNewMain} from '../src/m3/mainEngine';
import {createDarkHorse,buildHorseObservation,chooseHorseOrder,isHorseOrderLegal} from '../src/minigames/darkHorseRace/engine';
import {createSilentContact,getSilentContactObservation,chooseContactAcceptance} from '../src/minigames/silentContact/engine';
import {createFormulaRush,buildFormulaObservation,chooseFormulaBid,chooseFormulaExpression} from '../src/minigames/formulaRush/engine';
import {createDualCipher,buildCipherObservation,chooseCipherGuess,validCipher} from '../src/minigames/dualCipher/engine';
import {createTwelveShogi,buildShogiObservation,searchShogi,legalShogiActions} from '../src/minigames/twelveShogi/engine';
import {createNineGridFlip,buildFlipObservation,chooseFlipMove} from '../src/minigames/nineGridFlip/engine';
import {evaluateNegotiation} from '../src/m2/negotiation';
import {getSocialResponseCandidates} from '../src/ai/socialEngine';

const season=()=>createConfiguredSeason('psych-ai',createSeasonConfig('grand_5d','pro',19));
function actor(id='lu-xiao',extra:Partial<NpcPsyche>={}):Player{const p=season().players.find(p=>p.id===id)!;return {...p,psyche:{...createPsyche(p),...extra}};}
function ctx(p=actor()):MainMatchInitContext {const s=season();return {players:s.players.map(x=>x.id===p.id?p:x),day:1,matchId:'psych-main',rngSeed:14,relationships:s.relationships,contracts:[],socialSignals:[],difficulty:'pro',m2Enabled:true};}
function death(p=actor()):DeathMatchInitContext{return {players:[season().players[0]!,p],day:1,matchId:'psych-death',rngSeed:14,contracts:[],difficulty:'pro'};}
const forbidden=()=>{throw new Error('forbidden hidden information');};

test('psych poker breakdown overrides rational EV with a legal maximum raise, without an own hidden-card read',()=>{
  const p=actor('lin-mo',{panic:99}),s=createIndianPoker(death(p),createSeededRng(2));
  Object.defineProperty(s.cards,p.id,{get:forbidden});
  const o=getIndianPokerObservation(s,p.id),action=choosePokerAction(o,p,createSeededRng(1));
  assert.deepEqual(action,{kind:'RAISE',amount:o.limits.maxRaise});assert.ok(!('ownCard' in o));
});
test('psych follower breakdown folds under pressure while an old-K two-loss habit raises before panic threshold',()=>{
  const p=actor('chen-yu',{panic:99});let s=createIndianPoker(death(p),createSeededRng(4));s=applyPokerAction(s,'human',{kind:'RAISE',amount:3});
  assert.deepEqual(choosePokerAction(getIndianPokerObservation(s,p.id),p,createSeededRng(4)),{kind:'FOLD'});
  const k=actor('lu-xiao',{lossStreak:2,panic:30}),b=createIndianPoker(death(k),createSeededRng(4));
  assert.equal(choosePokerAction(getIndianPokerObservation(b,k.id),k,createSeededRng(4)).kind,'RAISE');
});
test('psych honest security chief never bluffs into a visible ten, across all difficulty tiers',()=>{
  const p=actor('chen-yu'),s=createIndianPoker(death(p),createSeededRng(2)),o={...getIndianPokerObservation(s,p.id),opponentCard:10};
  for(const difficulty of ['rookie','pro','god'] as const)for(let seed=0;seed<12;seed++)assert.notEqual(choosePokerAction({...o,difficulty},p,createSeededRng(seed)).kind,'RAISE');
});
test('psych dice all-in and follower overrides stay legal and do not read opponent dice',()=>{
  const p=actor('lu-xiao',{panic:99}),s=createLiarsDice(death(p),createSeededRng(3));Object.defineProperty(s.dice,'human',{get:forbidden});
  const o=buildDiceObservation(s,p.id),action=chooseDiceAction(o,createSeededRng(3));assert.equal(action.kind,'BID');if(action.kind==='BID')assert.equal(legalDiceBid(action,o.bid,10),true);
  const q=actor('chen-yu',{panic:99}),normal=createLiarsDice(death(q),createSeededRng(3)),v=buildDiceObservation(normal,q.id);
  assert.deepEqual(chooseDiceAction({...v,bid:{actorId:'human',quantity:1,face:1}},createSeededRng(3)),{kind:'CHALLENGE'});
});
test('psych RPS uses public remaining cards, preserves locks, and caps panic raises at legal funds',()=>{
  const p=actor('lu-xiao',{panic:99});let s=createLimitedRps(death(p));
  const pre=buildRpsObservation(s,p.id),card=chooseRpsCard(pre,createSeededRng(2));assert.ok(pre.ownHand.includes(card));
  s=sealRpsCard(s,p.id,card);Object.defineProperty(s.sealed,'human',{get:forbidden});
  const o=buildRpsObservation(s,p.id),bet=chooseRpsBet(o,createSeededRng(2));assert.deepEqual(bet,{kind:'RAISE',amount:o.limits.maxRaise});
  assert.throws(()=>chooseRpsBet(pre,createSeededRng(2)),/先暗扣/);
});
test('psych BW breakdown chooses only an owned legal card and cold leader habit avoids an opening low bluff',()=>{
  const o=buildAiObservation(createMatch());
  const p=actor('lin-mo',{panic:99});assert.equal(chooseCard(o,p,1,createSeededRng(2)).card,8);
  const q=actor('chen-yu',{panic:99});assert.equal(chooseCard(o,q,1,createSeededRng(2)).card,0);
  const leader=actor('lin-mo');assert.ok(chooseCard({...o,scores:{human:0,ai:2}},leader,1,createSeededRng(2)).card>=5);
});
test('psych auction resource panic and provocation consume no hidden bid information',()=>{
  const p=actor('zhou-mingyuan',{lastProvokedRound:1,panic:30}),s=createAuction({...ctx(p),allowExpandedPlayers:true});
  Object.defineProperty(s,'bids',{get:forbidden});const o=buildAuctionObservation(s,p.id);
  assert.equal(chooseAuctionBid(o,p,createSeededRng(2)).bid,p.tempChips||o.ownChips);
  const lin=actor('lin-mo',{lossStreak:2,panic:75}),game=createAuction({...ctx(lin),allowExpandedPlayers:true}),view=buildAuctionObservation(game,lin.id);
  assert.equal(chooseAuctionBid(view,lin,createSeededRng(2)).bid,Math.min(view.ownChips,Math.ceil(view.ownChips*view.gem/view.remainingGemValue)*2));
});
test('psych commons collapse raids, but the doctor never initiates a betrayal of a real build pact',()=>{
  const p=actor('lu-xiao',{panic:99}),s=createNewMain('commonsPlunder',ctx(p));assert.equal(chooseNewMain(buildNewMainObservation(s,p.id),createSeededRng(2)),'RAID');
  const doctor=actor('human',{panic:99}),contract:SecretContract={id:'doctors-pact',members:['human','lin-mo'],dayCreated:1,scope:'NO_ATTACK',isBroken:false,plannedBetrayerIds:['human'],tactical:{proposalId:'p',type:'commons_pact',roundsCovered:3}};
  const a=createNewMain('commonsPlunder',{...ctx(doctor),contracts:[contract]});assert.equal(chooseNewMain(buildNewMainObservation(a,'human'),createSeededRng(2)),'BUILD');
});
test('psych golden mean student changes level-k depth by round using the same fixed random sample',()=>{
  const p=actor('gu-an'),s=createNewMain('goldenMean',ctx(p)),o=buildNewMainObservation(s,p.id);
  assert.equal(chooseNewMain(o,()=>.5),40);assert.equal(chooseNewMain({...o,round:3},()=>.5),26);
});
test('psych memories alter minority utility against the public player declaration, without reading ballots',()=>{
  const p=actor('lin-mo'),s=createMinorityGame({...ctx(p),allowExpandedPlayers:true});s.declarations=Object.fromEntries(s.players.map(p=>[p.id,p.id==='human'?'A':'B']));
  Object.defineProperty(s,'votes',{get:forbidden});const o=buildMinorityObservation(s,p.id),normal=scoreMinorityVotes(o);
  const hurt={...p,psyche:evolvePsyche(p.psyche!,p,{id:'betrayed',kind:'BETRAYED',day:2,round:2,gameId:'commonsPlunder',severity:100,targetId:'human'})};
  const changed=scoreMinorityVotes({...o,actor:hurt});
  const gap=(c:typeof normal)=>(c.candidates.find(c=>c.action==='A')?.utility??0)-(c.candidates.find(c=>c.action==='B')?.utility??0);
  assert.ok(gap(changed)>gap(normal));assert.ok(mentalMemory(hurt).voteAgainstPlayer>0);
});
test('psych rejected reporter offers name the verified lie event and bypass even a rich deposit',()=>{
  let p=actor('xia-zhi');p={...p,psyche:evolvePsyche(p.psyche!,p,{id:'lie',kind:'CAUGHT_LIE',day:2,round:1,gameId:'darkHorseRace',severity:90,targetId:'human'})};
  const s={...season(),players:season().players.map(x=>x.id===p.id?p:x)};
  const proposal={id:'offer',matchId:s.mainMatchId,type:'auction_yield' as const,proposerId:'human',targetIds:[p.id],depositPieces:10,roundsCovered:5};
  const answer=evaluateNegotiation(s,proposal,p,forbidden);assert.equal(answer.status,'rejected');assert.match(answer.dialogueLine,/第2天《暗股赛马》/);
  assert.deepEqual(getSocialResponseCandidates(s.players[0]!,p,{trust:90,grudge:0,contractIds:[]},'ALLIANCE').map(c=>c.action),['REFUSE']);
});
test('psych contact rejection follows remembered deceit without accessing real infection states',()=>{
  const p=actor('xia-zhi',{caughtPlayerLying:true}),s=createSilentContact(ctx(p),createSeededRng(1));
  Object.defineProperty(s,'infected',{get:forbidden});const o=getSilentContactObservation(s,p.id);
  assert.equal(chooseContactAcceptance(o,'human',forbidden),false);
});
test('psych horse follower holds and aggressive risk still produces an affordable legal market order',()=>{
  for(const id of ['chen-yu','lu-xiao']){const p=actor(id,{panic:99}),s=createDarkHorse(ctx(p),createSeededRng(3));Object.defineProperty(s,'events',{get:forbidden});const o=buildHorseObservation(s,p.id),order=chooseHorseOrder(o,createSeededRng(3));assert.equal(isHorseOrderLegal(s,p.id,order),true);if(id==='chen-yu')assert.equal(order.trade,'HOLD');}
});
test('psych formula collapse picks public cards without a cash debit and expression search remains legal',()=>{
  const p=actor('lu-xiao',{panic:99}),s=createFormulaRush(ctx(p),createSeededRng(2)),o=buildFormulaObservation(s,p.id),bid=chooseFormulaBid(o,createSeededRng(2));
  assert.equal(bid.amount,0);assert.ok(o.pool.some(c=>c.id===bid.cardId));assert.ok(chooseFormulaExpression(o).every(id=>o.hand.some(c=>c.id===id)));
});
test('psych cipher panic uses only own feedback and never guesses an invalid or already tried code',()=>{
  const p=actor('lu-xiao',{panic:99}),s=createDualCipher(death(p),createSeededRng(2));Object.defineProperty(s,'secrets',{get:forbidden});
  const o=buildCipherObservation(s,p.id),guess=chooseCipherGuess(o,createSeededRng(2));assert.equal(validCipher(guess),true);assert.ok(!('secrets' in o));
});
test('psych shogi breakdown lowers depth while retaining full legality, and flip never sees hidden enemy hand',()=>{
  const p=actor('lu-xiao',{panic:99}),s=createTwelveShogi(death(p)),o=buildShogiObservation(s,s.players[0]!.id);
  const mental={...o,mentalActor:{id:p.id,personality:p.personality,psyche:p.psyche!}},result=searchShogi(mental,createSeededRng(2));assert.equal(result.depth,1);assert.ok(legalShogiActions(s).some(a=>JSON.stringify(a)===JSON.stringify(result.action)));
  const f=createNineGridFlip(death(p),createSeededRng(2));f.turn=p.id;Object.defineProperty(f.hands,'human',{get:forbidden});const v=buildFlipObservation(f,p.id),move=chooseFlipMove(v,createSeededRng(2));assert.ok(v.ownHand.some(c=>c.id===move.cardId));assert.equal(v.board[move.cell],null);
});
test('psych absent cognition remains inactive and does not call random or inspect private actor fields',()=>{
  const p=season().players[1]!;Object.defineProperty(p,'memory',{get:forbidden});assert.equal(mentalPolicy(p),null);
});
