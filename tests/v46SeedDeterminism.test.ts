import test from 'node:test';
import assert from 'node:assert/strict';
import {createConfiguredSeason,enterMainMatch,prepareDeathChoice,simulateSeasonDuel,social} from '../src/season/engine';
import {activateBackground} from '../src/v32/backgroundCampaign';
import {encodeSeedCode,parseSeedCode} from '../src/season/seedCode';
import {createTrackedRng} from '../src/v2/random';
import {listDeathMetadata} from '../src/minigames/catalog';
import {triggerIngredientBanter} from '../src/story/ingredientBanter';
import {getAiSpeed,setRuntimeAiSpeed} from '../src/tempo/runtime';
import type {AiSpeed} from '../src/tempo/types';

/** Real seeded setup, repeated legal social actions and AI-vs-AI Black & White.
 * Candidate probes cover each schedule day; they are not a fabricated full season. */
function trace(code:string,sessionId:string,speed:AiSpeed){
  const decoded=parseSeedCode(code);assert.ok(decoded.ok);if(!decoded.ok)throw Error("种子码解析失败");
  setRuntimeAiSpeed(speed);
  let state=createConfiguredSeason(sessionId,decoded.value.config);
  if(decoded.value.backgroundId!=='plain')state=activateBackground(state,decoded.value.backgroundId);
  const random=createTrackedRng(state.rngSeed!,state.rngStep),initial=structuredClone(state),rounds=[];
  const npcs=state.players.filter(p=>!p.isHuman).map(p=>p.id);
  for(let day=1;day<=state.config!.days;day++){
    state={...state,day,phase:'PRE_MATCH_SOCIAL',actionPoints:4};
    const banter=triggerIngredientBanter({rngSeed:state.rngSeed!,round:day,aliveIds:state.players.map(p=>p.id)},state.ingredientBanter);
    state={...state,ingredientBanter:banter.progress};
    state=social(state,{kind:'PROBE',targetId:npcs[0]!,paid:false},random.next);
    state=enterMainMatch(state,random.next);
    const candidate=prepareDeathChoice({...state,phase:'DEATH_MATCH',eliminationPair:[npcs[0]!,npcs[1]!]},npcs[1]!,listDeathMetadata().map(game=>game.id),random.next);
    const result=simulateSeasonDuel({...candidate,phase:'DEATH_MATCH',deathGameId:'blackAndWhite'},random.next);
    rounds.push({day,banterId:banter.banter?.id,players:state.players,relationships:state.relationships,contracts:state.contracts,socialSignals:state.socialSignals,
      candidates:candidate.deathCandidates,chooser:candidate.deathChooserId,result,step:random.getStep()});
  }
  return JSON.parse(JSON.stringify({initial,rounds}).replaceAll(sessionId,'<shared-run>')) as unknown;
}

for(const seed of [0,0x80000000,0xffffffff])for(const mask of [0,1,3,16,31])test(`v4.6 same code seed ${seed} mask ${mask} preserves setup/candidates/banter/AI at all three speeds`,()=>{
  const previous=getAiSpeed();
  try{
    const code=encodeSeedCode({rngSeed:seed,modifierMask:mask,mode:mask%2?'compact_3d':'grand_5d',difficulty:mask===31?'god':'pro',backgroundId:mask%2?'insolvency_risk':'forensic_auditor',modifierMode:'random'});
    const normal=trace(code,'v46-seed-one','1x');
    assert.deepEqual(trace(code.toLowerCase(),'v46-seed-two','2x'),normal);
    assert.deepEqual(trace(code.replaceAll('-',''),'v46-seed-three','fast'),normal);
  }finally{setRuntimeAiSpeed(previous);}
});

test('v4.6 decoding and creating one run cannot mutate a later run from the same code',()=>{
  const code=encodeSeedCode({rngSeed:0xffffffff,modifierMask:31}),a=parseSeedCode(code),b=parseSeedCode(code);assert.ok(a.ok&&b.ok);if(!a.ok||!b.ok)throw Error('fixture');
  const snapshot=structuredClone(b);
  a.value.chefModifiers.length=0;a.value.config.chefModifiers!.length=0;a.value.config.rngSeed=1;
  assert.deepEqual(b,snapshot);
  const first=createConfiguredSeason('first',b.value.config),second=createConfiguredSeason('second',b.value.config),players=structuredClone(second.players);
  first.players[0]!.pieces.push({id:'only-first',source:'TRADE',glyphId:'NONE',rotation:0,isFlipped:false});first.mainSchedule!.reverse();
  assert.deepEqual(second.players,players);assert.notStrictEqual(first.players,second.players);assert.notStrictEqual(first.mainSchedule,second.mainSchedule);
});
