import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createV2SeasonPlayers} from '../src/data/npcs';
import {createSeededRng} from '../src/utils/rng';
import {neutralProfiler,clearAiDecisionTraces,getAiDecisionTraces} from '../src/ai/kernel';
import {cfrTableKeys,cfrTableRow,type CfrTable} from '../src/ai/cfr/resolver';
import {createECard,buildECardObservation,chooseECardAction,setECardStake,selectECard} from '../src/minigames/eCard/engine';
import {createOnePoker,buildOneObservation,chooseOneAction,selectOneCard,applyOneBet} from '../src/minigames/onePoker/engine';
import {createDoubleSidedPoker,buildDoubleObservation,chooseDoubleAction,selectDoubleFace,applyDoubleBet} from '../src/minigames/doubleSidedPoker/engine';
import {createIndianPoker,getIndianPokerObservation,choosePokerAction,applyPokerAction} from '../src/minigames/indianPoker/engine';
import {createMatch,buildAiObservation,lockCard} from '../src/minigames/blackAndWhite/engine';
import {chooseCard} from '../src/minigames/blackAndWhite/ai';
import {readPsyche} from '../src/v3/psychology/engine';
import {mentalPolicy} from '../src/v3/psychology/decision';
import '../src/minigames/blackAndWhite/runtime';
import * as ec from '../src/ai/cfr/games/eCard';
import * as one from '../src/ai/cfr/games/onePoker';
import * as indian from '../src/ai/cfr/games/indianPoker';
import * as double from '../src/ai/cfr/games/doubleSidedPoker';
import * as bw from '../src/ai/cfr/games/blackAndWhite';

const players=createV2SeasonPlayers(8,createSeededRng(991)).slice(0,2).map(p=>({...p,aiBrain:{enabled:true as const,profile:neutralProfiler()}}));
const context=(difficulty:'rookie'|'pro'|'god'='god')=>({players,contracts:[],day:1,matchId:'cfr-a',rngSeed:71001,difficulty});
const table=(id:string)=>JSON.parse(readFileSync(new URL(`../src/ai/cfr/tables/${id}.cfr.json`,import.meta.url),'utf8'));
function proof(id:string){const trace=getAiDecisionTraces().filter(t=>t.gameId===id).at(-1);assert.ok(trace,`Missing real kernel ${id}`);assert.equal(trace.policy?.source,'cfr',`${id}: expected actual CFR policy lookup`);assert.ok(trace.policy.infoSetKey.startsWith(`${id}:I:`));return trace;}
for(const difficulty of ['rookie','pro','god'] as const){
 test(`CFR A ECard ${difficulty} stake and actual card selection stay legal and deterministic`,()=>{let s=createECard(context(difficulty));const o=buildECardObservation(s,s.turn),rng=createSeededRng(1);clearAiDecisionTraces();const a=chooseECardAction(o,rng);assert.deepEqual(a,chooseECardAction(o,createSeededRng(1)));assert.equal(a.kind,'STAKE');if(a.kind==='STAKE')s=setECardStake(s,s.turn,a.amount);const c=chooseECardAction(buildECardObservation(s,s.turn),createSeededRng(2));assert.equal(c.kind,'SELECT');if(c.kind==='SELECT')assert.doesNotThrow(()=>selectECard(s,s.turn,c.index));if(difficulty!=='rookie')proof('eCard');});
 test(`CFR A OnePoker ${difficulty} both selection and wagering apply legally`,()=>{let s=createOnePoker(context(difficulty));for(let turn=0;turn<2;turn++){const o=buildOneObservation(s,s.turn),a=chooseOneAction(o,createSeededRng(turn));assert.deepEqual(a,chooseOneAction(o,createSeededRng(turn)));assert.equal(a.kind,'SELECT');if(a.kind==='SELECT')s=selectOneCard(s,s.turn,a.index);}clearAiDecisionTraces();const a=chooseOneAction(buildOneObservation(s,s.turn),createSeededRng(9));assert.notEqual(a.kind,'SELECT');if(a.kind!=='SELECT')assert.doesNotThrow(()=>applyOneBet(s,s.turn,a));if(difficulty!=='rookie')proof('onePoker');});
 test(`CFR A DoublePoker ${difficulty} face and wagering apply legally`,()=>{let s=createDoubleSidedPoker(context(difficulty));const a=chooseDoubleAction(buildDoubleObservation(s,s.turn),createSeededRng(1));assert.equal(a.kind,'FACE');if(a.kind==='FACE')s=selectDoubleFace(s,s.turn,a.face);clearAiDecisionTraces();const o=buildDoubleObservation(s,s.turn),b=chooseDoubleAction(o,createSeededRng(2));assert.deepEqual(b,chooseDoubleAction(o,createSeededRng(2)));assert.notEqual(b.kind,'FACE');if(b.kind!=='FACE')assert.doesNotThrow(()=>applyDoubleBet(s,s.turn,b));if(difficulty!=='rookie')proof('doubleSidedPoker');});
 test(`CFR A IndianPoker ${difficulty} actual blind action stays legal`,()=>{const s=createIndianPoker(context(difficulty),createSeededRng(8)),actor=players.find(p=>p.id===s.turn)!,o=getIndianPokerObservation(s,s.turn);clearAiDecisionTraces();const a=choosePokerAction(o,actor,createSeededRng(1));assert.deepEqual(a,choosePokerAction(o,actor,createSeededRng(1)));assert.doesNotThrow(()=>applyPokerAction(s,s.turn,a));if(difficulty!=='rookie')proof('indianPoker');});
 test(`CFR A BlackWhite ${difficulty} actual card stays legal`,()=>{const s=createMatch(),o=buildAiObservation(s,'human');clearAiDecisionTraces();const a=chooseCard(o,players[0]!,1,createSeededRng(1),difficulty);assert.deepEqual(a,chooseCard(o,players[0]!,1,createSeededRng(1),difficulty));assert.ok(o.ownHand.includes(a.card));assert.doesNotThrow(()=>lockCard(s,'human',a.card));if(difficulty!=='rookie')proof('blackAndWhite');});
}
test('CFR A ECard key/action never read enemy sealed card or remaining order',()=>{const s=createECard(context()),id=s.turn,other=players.find(p=>p.id!==id)!.id,o=buildECardObservation(s,id),a=chooseECardAction(o,createSeededRng(5)),k=ec.buildInfoSetKey(o);s.hands[other]=[...s.hands[other]!].reverse();s.committed[other]=4;assert.equal(ec.buildInfoSetKey(buildECardObservation(s,id)),k);assert.deepEqual(chooseECardAction(buildECardObservation(s,id),createSeededRng(5)),a);});
test('CFR A OnePoker hidden opponent rank/selection never influence key or action',()=>{const s=createOnePoker(context()),id=s.turn,enemy=players.find(p=>p.id!==id)!.id,o=buildOneObservation(s,id),a=chooseOneAction(o,createSeededRng(5)),k=one.buildInfoSetKey(o);const up=s.counts[enemy]!.up;s.hands[enemy]=up===2?[9,14]:up===1?[5,12]:[2,6];s.selected[enemy]=1;assert.equal(one.buildInfoSetKey(buildOneObservation(s,id)),k);assert.deepEqual(chooseOneAction(buildOneObservation(s,id),createSeededRng(5)),a);});
test('CFR A Indian Poker own blind card is inaccessible to key and policy',()=>{const s=createIndianPoker(context(),createSeededRng(8)),id=s.turn,p=players.find(p=>p.id===id)!,o=getIndianPokerObservation(s,id),a=choosePokerAction(o,p,createSeededRng(5)),k=indian.buildInfoSetKey(o);for(let card=1;card<=10;card++){s.cards[id]=card;const obs=getIndianPokerObservation(s,id);assert.equal(indian.buildInfoSetKey(obs),k);assert.deepEqual(choosePokerAction(obs,p,createSeededRng(5)),a);}});
test('CFR A Double Poker unread back is inaccessible to key and policy',()=>{const s=createDoubleSidedPoker(context()),id=s.turn,enemy=players.find(p=>p.id!==id)!.id,o=buildDoubleObservation(s,id),a=chooseDoubleAction(o,createSeededRng(5)),k=double.buildInfoSetKey(o);for(const back of [1,3,5,7,9]){s.cards[enemy]!.back=back;const obs=buildDoubleObservation(s,id);assert.equal(double.buildInfoSetKey(obs),k);assert.deepEqual(chooseDoubleAction(obs,createSeededRng(5)),a);}});
test('CFR A BlackWhite unshown exact enemy cards never enter key or policy',()=>{const s=createMatch(),o=buildAiObservation(s,'human'),a=chooseCard(o,players[0]!,1,createSeededRng(5),'god'),k=bw.buildInfoSetKey(o);s.hands.ai=[8,7,6,5,4,3,2,1,0];assert.equal(bw.buildInfoSetKey(buildAiObservation(s,'human')),k);assert.deepEqual(chooseCard(buildAiObservation(s,'human'),players[0]!,1,createSeededRng(5),'god'),a);});
for(const id of ['eCard','onePoker','indianPoker','doubleSidedPoker','blackAndWhite'])test(`CFR A ${id} compact exported integer distributions conserve100`,()=>{const t=table(id) as CfrTable;assert.ok(Buffer.byteLength(JSON.stringify(t))<25000);assert.ok(cfrTableKeys(t).length>20);for(const key of cfrTableKeys(t)){const values=cfrTableRow(t,key)!;assert.equal(values.length,t.a.length);assert.equal(values.reduce((a,b)=>a+b,0),100);assert.ok(values.every(n=>Number.isInteger(n)&&n>=0&&n<=100));}});
test('CFR A ECard publicly depleted enemy bankroll changes stake to exact capped optimum',()=>{const t=table('eCard'),s=createECard(context()),o=buildECardObservation(s,s.slaveId);for(const enemy of [1,3,5,10,15,20,25,39]){const changed={...o,chips:{...o.chips,[o.opponentId]:enemy}},key=ec.buildInfoSetKey(changed),row=t.s[key] as number[],values=[1,2,3,4,5].map(stake=>Math.min(enemy,stake*5)/5-4*stake/5),best=Math.max(...values);assert.ok(row);for(let stake=1;stake<=5;stake++)if(row[t.a.indexOf(`STAKE_${stake}`)]>0)assert.ok(values[stake-1]!>=best-.001);}});
test('CFR A blackwhite table is registered only by lazy runtime and not root mirror AI',()=>{const ai=readFileSync(new URL('../src/minigames/blackAndWhite/ai.ts',import.meta.url),'utf8'),runtime=readFileSync(new URL('../src/minigames/blackAndWhite/runtime.ts',import.meta.url),'utf8');assert.doesNotMatch(ai,/from ['"][^'"]*(?:cfr\/games|\.cfr\.json)/);assert.match(ai,/registerBlackWhiteCfr/);assert.match(runtime,/import.*cfr\/games\/blackAndWhite/);});
test('CFR A blackwhite exact remaining-category masks always retain legal policy mass',()=>{const t=table('blackAndWhite') as CfrTable;for(let mask=1;mask<512;mask++)for(const leader of ['human','ai'] as const)for(const color of leader==='human'?[null]:['black','white'] as const){const s=createMatch(),hand=s.hands.human.filter((_,i)=>mask&(1<<i)),o={...buildAiObservation(s,'human'),ownHand:hand,leader,currentOpponentColor:color};const key=bw.buildInfoSetKey(o),row=cfrTableRow(t,key);assert.ok(row,`missing ${mask}/${leader}/${color}`);const legal=new Set(hand.map(n=>`${n<=2?'LOW':n<=5?'MID':'HIGH'}_${n%2?'BLACK':'WHITE'}`));assert.ok(row.some((p,i)=>p>0&&legal.has(t.a[i]!)),`no legal mass ${mask}/${leader}/${color}`);}});

// Production hosts always attach a real psyche, whose normal collapse value is the truthy string NONE.
// The previous no-psyche fixtures could not detect accidental rejection of this normal state.
for(const gameId of ['eCard','onePoker','doubleSidedPoker','indianPoker','blackAndWhite'] as const)test(`CFR A ${gameId} real calm psyche enters policy while ALL_IN/FOLLOW remain authoritative`,()=>{
 const list=players.map((p,i)=>{const actor={...p,id:i===0?'human':'cfr-calm-npc',personality:{logic:.55,risk:.5,loyalty:.5,vengeance:.5}};return {...actor,psyche:readPsyche(undefined,actor)};});
 const ctx={...context(),players:list};
 let actor=list[0]!,decide:()=>any;
 if(gameId==='eCard'){const s=createECard(ctx);actor=s.players.find(p=>p.id===s.turn)! as typeof actor;decide=()=>chooseECardAction(buildECardObservation(s,s.turn),createSeededRng(77));}
 else if(gameId==='onePoker'){let s=createOnePoker(ctx);s=selectOneCard(s,s.turn,0);s=selectOneCard(s,s.turn,0);actor=s.players.find(p=>p.id===s.turn)! as typeof actor;decide=()=>chooseOneAction(buildOneObservation(s,s.turn),createSeededRng(77));}
 else if(gameId==='doubleSidedPoker'){let s=createDoubleSidedPoker(ctx);s=selectDoubleFace(s,s.turn,'FRONT');actor=s.players.find(p=>p.id===s.turn)! as typeof actor;decide=()=>chooseDoubleAction(buildDoubleObservation(s,s.turn),createSeededRng(77));}
 else if(gameId==='indianPoker'){const s=createIndianPoker(ctx,createSeededRng(8));actor=s.players.find(p=>p.id===s.turn)! as typeof actor;decide=()=>choosePokerAction(getIndianPokerObservation(s,s.turn),actor,createSeededRng(77));}
 else {const s=createMatch();decide=()=>chooseCard(buildAiObservation(s,'human'),actor,1,createSeededRng(77),'god');}
 assert.equal(mentalPolicy(actor,{gameId,round:1})?.collapse,'NONE');
 clearAiDecisionTraces();decide();proof(gameId);
 for(const [risk,collapse]of [[.9,'ALL_IN'],[.1,'FOLLOW']] as const){
  actor.personality.risk=risk;actor.psyche=readPsyche({...actor.psyche,panic:100},actor);
  assert.equal(mentalPolicy(actor,{gameId,round:1})?.collapse,collapse);
  clearAiDecisionTraces();const decision=decide();
  assert.ok(!getAiDecisionTraces().some(t=>t.gameId===gameId&&t.policy?.source==='cfr'),`${collapse} must take precedence over CFR`);
  if(gameId==='eCard')assert.equal(decision.amount,collapse==='ALL_IN'?4:1);
  if(gameId==='onePoker')assert.equal(decision.kind,collapse==='ALL_IN'?'RAISE':'CHECK');
  if(gameId==='doubleSidedPoker')assert.equal(decision.kind,collapse==='ALL_IN'?'DOUBLE':'CHECK');
  if(gameId==='indianPoker')assert.equal(decision.kind,collapse==='ALL_IN'?'RAISE':'CHECK');
  if(gameId==='blackAndWhite')assert.equal(decision.card,collapse==='ALL_IN'?8:0);
 }
});
