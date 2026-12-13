import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createV2SeasonPlayers} from '../src/data/npcs';
import {createRelationshipMatrix} from '../src/ai/relationships';
import {createSeededRng} from '../src/utils/rng';
import {neutralProfiler,observeAction} from '../src/ai/kernel';
import {searchIsmcts} from '../src/ai/ismcts/search';
import {hitIsmctsAdapter as adapter} from '../src/ai/ismcts/games/hitStay';
import {createHitStay,buildHitObservation,revealHitCard,applyHitBet,applyHitDraw,burnHitPeek} from '../src/minigames/hitStay/engine';

function states(count:number,seed:number){
 const players=createV2SeasonPlayers(8,createSeededRng(21)).slice(0,count).map(p=>({...p,psyche:undefined,pieces:[{id:p.id,source:'TRADE' as const,glyphId:'NONE' as const,isFlipped:false,rotation:0 as const}]}));
 let s=createHitStay({players,relationships:createRelationshipMatrix(players),contracts:[],socialSignals:[],day:1,matchId:'hit-compat',rngSeed:seed,difficulty:'god'});const rows=[s];
 while(s.status==='REVEAL')s=revealHitCard(s,s.turn,0);rows.push(s);while(s.status==='BETTING_1')s=applyHitBet(s,s.turn,{kind:'CHECK'});rows.push(burnHitPeek(s,s.turn));while(s.status==='DRAWING')s=applyHitDraw(s,s.turn,'STAY');rows.push(s);return rows;
}
function extremeProfile(){let p=neutralProfiler();for(let i=0;i<6;i++)p=observeAction(p,{id:`p:${i}`,gameId:'hitStay',round:i+1,visibility:'revealed',values:{bluffRate:1,conservatismRate:1}});return p;}

test('v44 hit public multiset and copy-on-write preserve 96 original complete search/PRNG signatures',()=>{
 const reference=JSON.parse(readFileSync(new URL('./fixtures/v44HitReference.json',import.meta.url),'utf8')) as {rows:{count:number;seed:number;stage:number;difficulty:'rookie'|'pro'|'god';profile:boolean;draws:number;signature:string}[]};
 assert.equal(reference.rows.length,96);const cache=new Map<string,ReturnType<typeof states>>(),profile=extremeProfile();
 for(const row of reference.rows){const key=`${row.count}:${row.seed}`;if(!cache.has(key))cache.set(key,states(row.count,row.seed));const s=cache.get(key)![row.stage]!,obs=buildHitObservation(s,s.turn),snapshot=structuredClone(obs);let draws=0;const rng=createSeededRng(99+row.seed);
  const result=searchIsmcts(obs,adapter,{actorId:obs.actorId,difficulty:row.difficulty,profile:row.profile?profile:undefined,collectWorlds:true,rng:()=>{draws++;return rng();}});
  assert.equal(draws,row.draws);assert.equal(createHash('sha256').update(JSON.stringify({result,draws})).digest('hex'),row.signature,key+'/'+row.stage+'/'+row.difficulty+'/'+row.profile);assert.deepEqual(obs,snapshot);
 }
});

test('v44 hit generated worlds own their decks and simulated actions never mutate inputs',()=>{
 for(const s of states(4,414)){
  const obs=buildHitObservation(s,s.turn),before=structuredClone(obs),world=adapter.determinize(obs,createSeededRng(33)),expected=structuredClone(world);world.deck.splice(0,2,99);world.hands[world.root]![0]=99;
  assert.deepEqual(obs,before);assert.deepEqual(adapter.determinize(obs,createSeededRng(33)),expected);
  const fresh=adapter.determinize(obs,createSeededRng(9));for(const action of adapter.getLegalActions(fresh,fresh.turn)){const snapshot=structuredClone(fresh);adapter.step(fresh,action,createSeededRng(4));assert.deepEqual(fresh,snapshot,action.kind);}
 }
});
