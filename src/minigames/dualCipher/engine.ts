import type {DeathMatchInitContext} from '../../v2/pluginTypes';
import {mentalPolicy} from '../../v3/psychology/decision';
import type {Player} from '../../types/game';
import type {MinigameResult} from '../../types/minigame';
import {scoreMastermind} from '../../meta/puzzles';
import {shuffle,type RandomSource} from '../../utils/rng';
import {validM3Players} from '../../m3/validation';
export const CIPHER_SYMBOLS=['◆','●','■','▲','✚','◇'] as const;
export interface CipherGuess {round:number;guess:number[];bulls:number;cows:number}
export interface DualCipherState {matchId:string;players:Player[];status:'SETUP'|'PLAYING'|'TIEBREAK'|'FINISHED';round:number;turn:string;
  secrets:Record<string,number[]>;attempts:Record<string,CipherGuess[]>;revealed:Record<string,number[]>;probeRounds:Record<string,number[]>;solvedAt:Record<string,number|null>;winnerId:string|null;difficulty:'rookie'|'pro'|'god';modifier?:DeathMatchInitContext['modifier']}
export const validCipher=(value:unknown):value is number[]=>Array.isArray(value)&&value.length===4&&new Set(value).size===4&&value.every(n=>Number.isInteger(n)&&n>=0&&n<6);
const other=(s:DualCipherState,id:string)=>s.players.find(p=>p.id!==id)!.id;
export function createDualCipher(ctx:DeathMatchInitContext,rng:RandomSource):DualCipherState {
  if(ctx.players.length!==2||new Set(ctx.players.map(p=>p.id)).size!==2)throw new Error('密码战需要两名参赛者。');
  const players=structuredClone(ctx.players).sort((a,b)=>Number(b.isHuman)-Number(a.isHuman));
  const secrets=Object.fromEntries(players.map(p=>[p.id,p.isHuman?[]:shuffle([0,1,2,3,4,5],rng).slice(0,4)]));
  return {matchId:ctx.matchId,players,status:players.some(p=>p.isHuman)?'SETUP':'PLAYING',round:1,turn:players[0]!.id,secrets,
    attempts:Object.fromEntries(players.map(p=>[p.id,[]])),revealed:Object.fromEntries(players.map(p=>[p.id,[]])),probeRounds:{},solvedAt:Object.fromEntries(players.map(p=>[p.id,null])),winnerId:null,difficulty:ctx.difficulty??'pro',modifier:ctx.modifier};
}
export function setCipherSecret(s:DualCipherState,id:string,secret:number[]):DualCipherState {
  if(s.status!=='SETUP'||!s.players.some(p=>p.id===id)||s.secrets[id]?.length||!validCipher(secret))throw new Error('密码须为四个不同符号，设定后不能更改。');
  const secrets={...s.secrets,[id]:[...secret]};return {...s,secrets,status:Object.values(secrets).every(validCipher)?'PLAYING':'SETUP'};
}
export function buildCipherObservation(s:DualCipherState,id:string) {
  if(!s.players.some(p=>p.id===id))throw new Error('观察者无效。');
  const actor=s.players.find(p=>p.id===id)!;
  return {actorId:id,round:s.round,difficulty:s.difficulty,attempts:structuredClone(s.attempts[id]!),revealed:[...s.revealed[id]!],opponentSolved:s.solvedAt[other(s,id)]!==null,...(actor.psyche?{mentalActor:{id:actor.id,personality:{...actor.personality},psyche:structuredClone(actor.psyche)}}:{})};
}
export type CipherObservation=ReturnType<typeof buildCipherObservation>;
export const ALL_CIPHERS:number[][]=[];
for(let a=0;a<6;a++)for(let b=0;b<6;b++)for(let c=0;c<6;c++)for(let d=0;d<6;d++)if(new Set([a,b,c,d]).size===4)ALL_CIPHERS.push([a,b,c,d]);
export function cipherCandidates(o:CipherObservation):number[][] {
  return ALL_CIPHERS.filter(candidate=>o.revealed.every(n=>candidate.includes(n))&&o.attempts.every(a=>{const f=scoreMastermind(candidate,a.guess);return f.bulls===a.bulls&&f.cows===a.cows;}));
}
export function chooseCipherGuess(o:CipherObservation,rng:RandomSource):number[] {
  const policy=o.mentalActor?mentalPolicy(o.mentalActor,{gameId:'dualCipher',round:o.round}):null;
  const unused=(pool:number[][])=>pool.filter(c=>!o.attempts.some(a=>a.guess.join('')===c.join('')));
  const candidates=unused(cipherCandidates(o));if(!candidates.length)throw new Error('反馈不一致，候选集为空。');
  if(candidates.length===1)return [...candidates[0]!];
  if(policy&&(policy.collapse!=='NONE'||policy.signatureIds.includes('k-logic-leak'))){const pool=unused(ALL_CIPHERS).filter(c=>o.revealed.every(n=>c.includes(n)));return [...pool[Math.floor(rng()*pool.length)]!];}
  if(o.difficulty==='rookie'&&rng()<.18){const pool=unused(ALL_CIPHERS).filter(c=>o.revealed.every(n=>c.includes(n)));return [...pool[Math.floor(rng()*pool.length)]!];}
  if(o.difficulty!=='god'||o.attempts.length===0)return [...candidates[Math.floor(rng()*candidates.length)]!];
  // At most 96 probes × 360 candidates; first-move symmetry avoids needless exhaustive work.
  const probes=unused(ALL_CIPHERS).filter((_,index)=>index%4===0).slice(0,88).concat(candidates.slice(0,8));
  let best=candidates[0]!,entropy=-1;
  for(const guess of probes){const buckets=new Map<string,number>();for(const secret of candidates){const f=scoreMastermind(secret,guess),key=`${f.bulls}/${f.cows}`;buckets.set(key,(buckets.get(key)??0)+1);}
    const h=-[...buckets.values()].reduce((sum,count)=>{const p=count/candidates.length;return sum+p*Math.log2(p);},0);
    if(h>entropy+1e-9){entropy=h;best=guess;}}
  return [...best];
}
export function submitCipherGuess(s:DualCipherState,id:string,guess:number[]):DualCipherState {
  if(s.status!=='PLAYING'||s.turn!==id||!validCipher(guess)||s.attempts[id]!.some(a=>a.guess.join('')===guess.join('')))throw new Error('轮次、符号或重复猜测无效。');
  const feedback=scoreMastermind(s.secrets[other(s,id)]!,guess),attempts={...s.attempts,[id]:[...s.attempts[id]!,{round:s.round,guess:[...guess],...feedback}]};
  const solvedAt={...s.solvedAt,[id]:feedback.bulls===4?s.round:s.solvedAt[id]!};
  const first=s.players[0]!.id,last=s.players[1]!.id;
  if(id===first)return {...s,attempts,solvedAt,turn:last};
  const a=solvedAt[first],b=solvedAt[last];
  if(a!==null||b!==null){const winnerId=a!==null&&b!==null?null:a!==null?first:last;return {...s,attempts,solvedAt,winnerId,status:winnerId?'FINISHED':'TIEBREAK'};}
  return {...s,attempts,solvedAt,turn:first,round:s.round===8?8:s.round+1,status:s.round===8?'TIEBREAK':'PLAYING'};
}
/** Cumulative eliminated candidates reward useful early deductions, using public feedback only. */
export function cipherInformationScore(attempts:readonly CipherGuess[]):number {
  let candidates=ALL_CIPHERS,score=0;
  for(const attempt of attempts){candidates=candidates.filter(secret=>{const f=scoreMastermind(secret,attempt.guess);return f.bulls===attempt.bulls&&f.cows===attempt.cows;});score+=ALL_CIPHERS.length-candidates.length;}
  return score;
}
export function resolveCipherTiebreak(s:DualCipherState,rng:RandomSource):DualCipherState {
  if(s.status!=='TIEBREAK')throw new Error('当前不是加赛。');
  const scores=s.players.map(p=>cipherInformationScore(s.attempts[p.id]!));
  if(scores[0]!==scores[1])return {...s,status:'FINISHED',winnerId:s.players[scores[0]!>scores[1]!?0:1]!.id};
  const draw=shuffle([1,2,3,4,5,6,7,8,9,10],rng);return {...s,status:'FINISHED',winnerId:s.players[draw[0]!>draw[1]!?0:1]!.id};
}
export function canRevealCipher(s:DualCipherState,id:string):boolean{return s.status==='PLAYING'&&s.turn===id&&!s.modifier?.disablePieceBurn&&(s.probeRounds[id]?.length??0)<2&&!s.probeRounds[id]?.includes(s.round)&&!!s.players.find(p=>p.id===id)?.pieces.length;}
export function revealCipherSymbol(s:DualCipherState,id:string,rng:RandomSource):DualCipherState {
  if(!canRevealCipher(s,id))throw new Error('本轮已揭示、每场两次用尽或匹斯不足。');
  const pool=s.secrets[other(s,id)]!.filter(n=>!s.revealed[id]!.includes(n));
  if(!pool.length)throw new Error('没有尚未揭示的符号。');const symbol=pool[Math.floor(rng()*pool.length)]!;
  return {...s,players:s.players.map(p=>p.id===id?{...p,pieces:p.pieces.slice(1)}:p),probeRounds:{...s.probeRounds,[id]:[...(s.probeRounds[id]??[]),s.round]},revealed:{...s.revealed,[id]:[...s.revealed[id]!,symbol]}};
}
export function getCipherResult(s:DualCipherState):MinigameResult {
  if(s.status!=='FINISHED'||!s.winnerId)throw new Error('密码战尚未结束。');const human=s.players.find(p=>p.isHuman);
  return {winnerIds:[s.winnerId],loserId:other(s,s.winnerId),pieceRewards:{},playerStatsDelta:{bluffsAttempted:0,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:human?s.probeRounds[human.id]?.length??0:0},
    profileDelta:human?{cipherGuesses:s.attempts[human.id]!.length,cipherSolved:Number(s.solvedAt[human.id]!==null)}:{},
    summaryLog:[...s.players.map(p=>`${p.name}：${s.attempts[p.id]!.length}次推理${s.solvedAt[p.id]!==null?'，已破解':'，未破解'}。`),
      `累计有效线索（仅平局采用）：${s.players.map(p=>`${p.name} ${cipherInformationScore(s.attempts[p.id]!)}`).join(' / ')}。`,`${s.players.find(p=>p.id===s.winnerId)!.name}赢下双向密码战。`]};
}
export function validateDualCipherRuntime(v:unknown,players?:readonly Player[],matchId?:string):v is DualCipherState {
  if(!v||typeof v!=='object')return false;const s=v as DualCipherState;
  if(!validM3Players(s.players,2,players)||!['rookie','pro','god'].includes(s.difficulty)||matchId&&s.matchId!==matchId
    ||!Number.isInteger(s.round)||s.round<1||s.round>8||!['SETUP','PLAYING','TIEBREAK','FINISHED'].includes(s.status)||![s.secrets,s.attempts,s.probeRounds,s.revealed,s.solvedAt].every(o=>o&&typeof o==='object')||!s.players.some(p=>p.id===s.turn))return false;
  return s.players.every(p=>{const secret=s.secrets[p.id],attempts=s.attempts[p.id],hints=s.revealed[p.id];
    return Array.isArray(p.pieces)&&(s.status==='SETUP'&&p.isHuman&&Array.isArray(secret)&&secret.length===0||validCipher(secret))
      &&Array.isArray(attempts)&&attempts.length<=8&&attempts.every(a=>a&&typeof a==='object'&&validCipher(a.guess))&&new Set(attempts.map(a=>a.guess?.join(''))).size===attempts.length
      &&attempts.every(a=>validCipher(a.guess)&&Number.isInteger(a.round)&&a.round>=1&&a.round<=8&&Number.isInteger(a.bulls)&&Number.isInteger(a.cows)&&(()=>{const f=scoreMastermind(s.secrets[other(s,p.id)]!,a.guess);return f.bulls===a.bulls&&f.cows===a.cows;})())
      &&Array.isArray(hints)&&new Set(hints).size===hints.length&&hints.length<=2&&hints.every(n=>s.secrets[other(s,p.id)]?.includes(n))
      &&(s.probeRounds[p.id]===undefined||Array.isArray(s.probeRounds[p.id])&&s.probeRounds[p.id]!.length<=2&&new Set(s.probeRounds[p.id]).size===s.probeRounds[p.id]!.length)
      &&(s.solvedAt[p.id]===null||Number.isInteger(s.solvedAt[p.id])&&attempts.some(a=>a.bulls===4&&a.round===s.solvedAt[p.id]));})
    &&(s.winnerId===null||s.players.some(p=>p.id===s.winnerId));
}
