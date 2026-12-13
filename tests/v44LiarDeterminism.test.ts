import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createV2SeasonPlayers} from '../src/data/npcs';
import {createRelationshipMatrix} from '../src/ai/relationships';
import {neutralProfiler,observeAction} from '../src/ai/kernel';
import {createSeededRng} from '../src/utils/rng';
import {searchIsmcts} from '../src/ai/ismcts/search';
import {liarIsmctsAdapter as adapter} from '../src/ai/ismcts/games/liarsDeck';
import {createLiarsDeck,buildLiarObservation,playLiarCards,burnLiarCheck,type LiarObservation} from '../src/minigames/liarsDeck/engine';

function states(count:number,seed:number){
 const players=createV2SeasonPlayers(8,createSeededRng(21)).slice(0,count).map(p=>({...p,psyche:undefined,aiBrain:{enabled:true as const,profile:neutralProfiler()},pieces:[{id:p.id,source:'TRADE' as const,glyphId:'NONE' as const,isFlipped:false,rotation:0 as const}]}));
 const initial=createLiarsDeck({players,relationships:createRelationshipMatrix(players),contracts:[],socialSignals:[],day:1,matchId:'liar-compat',rngSeed:seed,difficulty:'god'});
 let played=initial;for(let i=0;i<count;i++)played=playLiarCards(played,played.turn,[played.hands[played.turn]![0]!.id]);return [initial,burnLiarCheck(played,played.turn)] as const;
}
function extremeProfile(){let p=neutralProfiler();for(let i=0;i<6;i++)p=observeAction(p,{id:`p:${i}`,gameId:'liarsDeck',round:i+1,visibility:'revealed',values:{bluffRate:1,aggressionRate:1,conservatismRate:0,trapRate:.8,betrayalRate:1}});return p;}

test('v44 liar allocation changes preserve all 72 pre-optimization complete search and PRNG signatures',()=>{
 const reference=JSON.parse(readFileSync(new URL('./fixtures/v44LiarReference.json',import.meta.url),'utf8')) as {rows:{count:number;seed:number;stage:number;difficulty:'rookie'|'pro'|'god';profile:boolean;draws:number;signature:string}[]};
 assert.equal(reference.rows.length,72);const cache=new Map<string,ReturnType<typeof states>>(),profile=extremeProfile();
 for(const row of reference.rows){const key=`${row.count}:${row.seed}`;if(!cache.has(key))cache.set(key,states(row.count,row.seed));const s=cache.get(key)![row.stage]!,obs=buildLiarObservation(s,s.turn),snapshot=structuredClone(obs);let draws=0;const random=createSeededRng(99+row.seed);
  const result=searchIsmcts(obs,adapter,{actorId:obs.actorId,difficulty:row.difficulty,profile:row.profile?profile:undefined,collectWorlds:true,rng:()=>{draws++;return random();}});
  assert.equal(draws,row.draws,key+'/'+row.difficulty);assert.equal(createHash('sha256').update(JSON.stringify({result,draws})).digest('hex'),row.signature,key+'/'+row.stage+'/'+row.difficulty+'/'+row.profile);assert.deepEqual(obs,snapshot);
 }
});

test('v44 liar public templates cannot leak mutations between generated worlds or reused observations',()=>{
 const s=states(4,21)[1],o=buildLiarObservation(s,s.turn),snapshot=structuredClone(o),first=adapter.determinize(o,createSeededRng(33)),expected=structuredClone(first);
 for(const hand of Object.values(first.hands))if(hand[0]){hand[0].id='mutated-world-only';hand[0].devil=!hand[0].devil;}if(first.pile?.cards[0])first.pile.cards[0].rank='Joker';
 assert.deepEqual(o,snapshot);assert.deepEqual(adapter.determinize(o,createSeededRng(33)),expected);
 const replacementState=states(5,414)[0],base=buildLiarObservation(replacementState,replacementState.turn),replacement:LiarObservation={...base,round:2,ownHand:base.ownHand.map(c=>({...c,id:c.id.replace(/^1:/,'2:')}))};for(const key of Object.keys(o))delete (o as unknown as Record<string,unknown>)[key];Object.assign(o,replacement);
 assert.deepEqual(adapter.determinize(o,createSeededRng(41)),adapter.determinize(structuredClone(replacement),createSeededRng(41)));
 // Own previously played cards also get fresh copies in the self-pile branch.
 assert.ok(snapshot.ownPlayed?.length);const ownPile:LiarObservation={...snapshot,lastPlay:{...snapshot.lastPlay!,actorId:snapshot.actorId,count:1},peek:null},before=structuredClone(ownPile),world=adapter.determinize(ownPile,createSeededRng(4));world.pile!.cards[0]!.rank=world.pile!.cards[0]!.rank==='A'?'K':'A';assert.deepEqual(ownPile,before);
});

test('v44 liar legal subset templates return independent actions and copy-on-write never changes an input world',()=>{
 const s=states(4,414)[0],o=buildLiarObservation(s,s.turn),world=adapter.determinize(o,createSeededRng(3)),snapshot=structuredClone(world),actions=adapter.getLegalActions(world,world.turn),play=actions.find(a=>a.kind==='PLAY')!;
 const expected=structuredClone(actions);if(play.kind==='PLAY')play.cardIds[0]='mutated-action-only';assert.deepEqual(adapter.getLegalActions(world,world.turn),expected);
 const next=adapter.step(world,adapter.getLegalActions(world,world.turn)[0]!,createSeededRng(3));assert.deepEqual(world,snapshot);assert.ok(next!==world);
 const challenge=adapter.getLegalActions(next,next.turn).find(a=>a.kind==='CHALLENGE');assert.ok(challenge);const nextSnapshot=structuredClone(next);adapter.step(next,challenge!,createSeededRng(8));assert.deepEqual(next,nextSnapshot);
});
