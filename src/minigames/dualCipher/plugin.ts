import type {DeathMatchPlugin} from '../../v2/pluginTypes';
import {createTrackedRng} from '../../v2/random';
import {CIPHER_META} from '../../m3/metadata';
import DualCipherView from './View';
import {createDualCipher,submitCipherGuess,resolveCipherTiebreak,chooseCipherGuess,buildCipherObservation,getCipherResult,validateDualCipherRuntime,upgradeDualCipherRuntime,canCipherTactic,applyCipherTactic,type DualCipherState} from './engine';
export const dualCipherPlugin:DeathMatchPlugin<DualCipherState>={...CIPHER_META,subtitle:'候选约束与公平追平竞速',archetype:'math',metadata:CIPHER_META,View:DualCipherView,
  createInitialState:ctx=>createDualCipher(ctx,createTrackedRng(ctx.rngSeed??1).next),getAiDecision:(s,id,difficulty,rng)=>chooseCipherGuess({...buildCipherObservation(s,id),difficulty},rng??(()=>.5)),getResult:getCipherResult,
  upgradeRuntime:upgradeDualCipherRuntime,validateRuntime:(v,ctx)=>validateDualCipherRuntime(v,ctx.players,ctx.matchId),onModifierMount:(ctx,modifier)=>({...ctx,modifier}),
  simulate:(ctx,rng)=>{if(ctx.players.some(p=>p.isHuman))throw new Error('玩家参赛不能模拟。');let s=createDualCipher(ctx,rng);for(let i=0;i<20&&s.status!=='FINISHED';i++){const kind=s.round%2?'BLUFF':'JAM';if(canCipherTactic(s,s.turn,kind)&&rng()<.45)s=applyCipherTactic(s,s.turn,kind,rng);s=s.status==='TIEBREAK'?resolveCipherTiebreak(s,rng):submitCipherGuess(s,s.turn,chooseCipherGuess(buildCipherObservation(s,s.turn),rng));}return getCipherResult(s);}};
