import test from 'node:test';
import assert from 'node:assert/strict';
import {createV2SeasonPlayers} from '../src/data/npcs';
import {createSeededRng} from '../src/utils/rng';
import {createDualCipher,setCipherSecret,applyCipherTactic,canCipherTactic,cipherTactics,cipherFeedbackHidden,buildCipherObservation,cipherCandidates,submitCipherGuess,upgradeDualCipherRuntime,validateDualCipherRuntime} from '../src/minigames/dualCipher/engine';
import {buildCipherDashboard,buildCipherLedgerFrame} from '../src/v3/deathAdapters';

function ready(){let s=createDualCipher({players:createV2SeasonPlayers(8,createSeededRng(4)).slice(0,2),contracts:[],day:2,matchId:'v34-cipher',difficulty:'pro'},createSeededRng(19));s=setCipherSecret(s,'human',[0,1,2,3]);return s;}
test('cipher tactics have two independent points and never burn pieces or reveal a code',()=>{
  const s=ready(),target=s.players[1]!.id,coins=s.players.map(p=>p.pieces.length),a=applyCipherTactic(s,'human','JAM',()=>.5),b=applyCipherTactic(a,'human','BLUFF',()=>.99);
  assert.deepEqual(cipherTactics(s).remaining,{human:2,[target]:2});assert.equal(cipherTactics(b).remaining.human,0);assert.deepEqual(b.players.map(p=>p.pieces.length),coins);assert.deepEqual(b.secrets,s.secrets);assert.deepEqual(b.revealed,s.revealed);assert.equal(canCipherTactic(b,'human','JAM'),false);assert.throws(()=>applyCipherTactic(b,'human','BLUFF',()=>0));assert.equal(b.players[1]!.psyche!.panic>0,true);assert.equal(validateDualCipherRuntime(b),true);
});
test('same-round repeated tactic, wrong turn, setup and finished actions cannot charge points',()=>{
  const s=ready(),a=applyCipherTactic(s,'human','JAM',()=>0);assert.throws(()=>applyCipherTactic(a,'human','JAM',()=>0));assert.equal(cipherTactics(a).remaining.human,1);assert.throws(()=>applyCipherTactic(s,s.players[1]!.id,'BLUFF',()=>0));assert.equal(canCipherTactic({...s,status:'SETUP'},'human','BLUFF'),false);assert.equal(canCipherTactic({...s,status:'FINISHED'},'human','JAM'),false);
});
test('jamming withholds one full deduction turn then returns the exact original receipt',()=>{
  let s=ready();const npc=s.players[1]!.id;s=applyCipherTactic(s,'human','JAM',()=>0);s=submitCipherGuess(s,'human',[5,4,3,2]);s=submitCipherGuess(s,npc,[1,0,2,4]);
  const receipt=s.attempts[npc]![0]!;assert.equal(cipherFeedbackHidden(s,npc,receipt),true);assert.equal(buildCipherObservation(s,npc).attempts.length,0);assert.equal(buildCipherObservation(s,npc).usedGuesses.length,1);assert.equal(cipherCandidates(buildCipherObservation(s,npc)).length,360);
  s=submitCipherGuess(s,'human',[4,5,2,3]);assert.equal(cipherFeedbackHidden(s,npc,receipt),true);s=submitCipherGuess(s,npc,[0,2,1,4]);assert.equal(cipherFeedbackHidden(s,npc,receipt),false);assert.deepEqual(buildCipherObservation(s,npc).attempts[0],receipt);
});
test('jammed dashboard and ledger never expose withheld numeric feedback',()=>{
  let s=ready();const npc=s.players[1]!.id;s=applyCipherTactic(s,'human','JAM',()=>0);s=submitCipherGuess(s,'human',[5,4,3,2]);s=submitCipherGuess(s,npc,[1,0,2,4]);
  const row=s.attempts[npc]![0]!;Object.defineProperty(row,'bulls',{get(){throw Error('withheld bulls read');}});Object.defineProperty(row,'cows',{get(){throw Error('withheld cows read');}});
  assert.doesNotThrow(()=>buildCipherObservation(s,npc));const dashboard=buildCipherDashboard(s);const text=JSON.stringify(dashboard);assert.ok(text.includes('"hidden":true'));assert.doesNotThrow(()=>buildCipherLedgerFrame(s));assert.equal(buildCipherObservation(s,npc).attempts.length,0);
});
test('jamming does not change exact-match or equal final opportunity adjudication',()=>{
  let s=ready();const npc=s.players[1]!.id;s=applyCipherTactic(s,'human','JAM',()=>0);s=submitCipherGuess(s,'human',s.secrets[npc]!);assert.equal(s.status,'PLAYING');s=submitCipherGuess(s,npc,s.secrets.human!);assert.equal(s.status,'TIEBREAK');assert.equal(cipherFeedbackHidden(s,npc,s.attempts[npc]![0]!),false);assert.equal(s.solvedAt.human,1);assert.equal(s.solvedAt[npc],1);
});
test('bluff is reproducible, raises panic and rational god opponents can recognize it',()=>{
  const s=ready(),a=applyCipherTactic(s,'human','BLUFF',createSeededRng(1)),b=applyCipherTactic(s,'human','BLUFF',createSeededRng(1));assert.deepEqual(a,b);
  const calm=applyCipherTactic({...s,difficulty:'god'},'human','BLUFF',()=>0),rushed=applyCipherTactic({...s,difficulty:'god'},'human','BLUFF',()=>.999);assert.equal(cipherTactics(calm).reactions[0]!.recognized,true);assert.equal(cipherTactics(rushed).reactions[0]!.recognized,false);assert.ok(calm.players[1]!.psyche!.panic<rushed.players[1]!.psyche!.panic);
});
test('v3.3 cipher saves acquire defaults without altering secrets, attempts, pieces or input',()=>{
  const s=ready();delete s.tactics;const original=JSON.stringify(s),up=upgradeDualCipherRuntime(s) as typeof s;assert.equal(JSON.stringify(s),original);assert.deepEqual(up.secrets,s.secrets);assert.equal(cipherTactics(up).remaining.human,2);assert.equal(validateDualCipherRuntime(up),true);assert.deepEqual(upgradeDualCipherRuntime(up),up);
});
test('corrupt tactic counters and non-array duplicate receipts are safely rejected',()=>{
  const s=ready();for(const used of ['bad',{},[1]]){const bad=structuredClone(s) as any;bad.tactics.used.human=used;assert.doesNotThrow(()=>validateDualCipherRuntime(bad));assert.equal(validateDualCipherRuntime(bad),false);}const bad=structuredClone(s);bad.tactics!.remaining.human=-1;assert.equal(validateDualCipherRuntime(bad),false);
});
