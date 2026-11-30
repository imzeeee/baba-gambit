import type {Player} from '../../types/game';
import type {DeathMatchInitContext} from '../../v2/pluginTypes';
import {mentalPolicy} from '../../v3/psychology/decision';
import type {MinigameResult} from '../../types/minigame';
import type {DifficultyLevel} from '../../v2/types';
import type {RandomSource} from '../../utils/rng';
import {record,validM3Players} from '../../m3/validation';

export type ShogiSeat=0|1;
export type ShogiKind='KING'|'ROOK'|'BISHOP'|'PAWN'|'HEN';
export type CaptiveKind='ROOK'|'BISHOP'|'PAWN';
export interface ShogiPiece {owner:ShogiSeat;kind:ShogiKind}
export type ShogiHand=Record<CaptiveKind,number>;
export interface ShogiPosition {board:(ShogiPiece|null)[];hands:[ShogiHand,ShogiHand];turn:ShogiSeat}
export type ShogiAction={kind:'MOVE';from:number;to:number}|{kind:'DROP';piece:CaptiveKind;to:number};
export interface ShogiTurn {actorId:string;round:number;action:ShogiAction;before:ShogiPosition;captured:ShogiKind|null;promoted:boolean;line:string}
export interface ShogiTelemetry {moves:number;captures:number;drops:number;undos:number;tryWins:number}
export interface TwelveShogiState extends ShogiPosition {
  matchId:string;players:Player[];round:number;status:'PLAYING'|'FINISHED';difficulty:DifficultyLevel;
  history:ShogiTurn[];positions:string[];undoUsedIds:string[];telemetry:Record<string,ShogiTelemetry>;
  winnerId:string|null;reason:null|'CAPTURE'|'TRY'|'IMMOBILE'|'REPETITION'|'MOVE_LIMIT';tiePriority:ShogiSeat;
}
export const SHOGI_LABELS:Record<ShogiKind,string>={KING:'将',ROOK:'车',BISHOP:'相',PAWN:'兵',HEN:'侯'};
export const CAPTIVE_KINDS:readonly CaptiveKind[]=['ROOK','BISHOP','PAWN'];
export const SHOGI_MAX_PLIES=80;
const kinds:ShogiKind[]=['KING','ROOK','BISHOP','PAWN','HEN'];
const other=(side:ShogiSeat):ShogiSeat=>side===0?1:0;
const coord=(index:number)=>({x:index%3,y:Math.floor(index/3)});
const square=(value:unknown):value is number=>Number.isInteger(value)&&Number(value)>=0&&Number(value)<12;
const emptyHand=():ShogiHand=>({ROOK:0,BISHOP:0,PAWN:0});
const emptyStats=():ShogiTelemetry=>({moves:0,captures:0,drops:0,undos:0,tryWins:0});
const clonePosition=(p:ShogiPosition):ShogiPosition=>({board:p.board.map(piece=>piece?{...piece}:null),hands:[{...p.hands[0]},{...p.hands[1]}],turn:p.turn});
export function shogiPositionKey(p:ShogiPosition):string{return JSON.stringify([p.turn,p.board.map(piece=>piece?`${piece.owner}:${piece.kind}`:null),p.hands.map(h=>CAPTIVE_KINDS.map(k=>h[k]))]);}
export function createTwelveShogi(ctx:DeathMatchInitContext):TwelveShogiState {
  if(!validM3Players(ctx.players,2))throw new Error('十二将棋需要两名不同参赛者。');
  const players=structuredClone(ctx.players).sort((a,b)=>Number(b.isHuman)-Number(a.isHuman));
  const board:(ShogiPiece|null)[]=[{owner:1,kind:'ROOK'},{owner:1,kind:'KING'},{owner:1,kind:'BISHOP'},null,{owner:1,kind:'PAWN'},null,null,{owner:0,kind:'PAWN'},null,{owner:0,kind:'BISHOP'},{owner:0,kind:'KING'},{owner:0,kind:'ROOK'}];
  const position:ShogiPosition={board,hands:[emptyHand(),emptyHand()],turn:0};
  return {...position,matchId:ctx.matchId,players,round:1,status:'PLAYING',difficulty:ctx.difficulty??'pro',history:[],positions:[shogiPositionKey(position)],undoUsedIds:[],telemetry:Object.fromEntries(players.map(p=>[p.id,emptyStats()])),winnerId:null,reason:null,tiePriority:((ctx.rngSeed??1)&1) as ShogiSeat};
}
export function shogiDestinations(board:readonly (ShogiPiece|null)[],from:number):number[] {
  const piece=board[from];if(!square(from)||!piece)return [];
  const f=piece.owner===0?-1:1;
  const vectors=piece.kind==='KING'?[[0,-1],[0,1],[-1,0],[1,0],[-1,-1],[1,-1],[-1,1],[1,1]]
    :piece.kind==='ROOK'?[[0,-1],[0,1],[-1,0],[1,0]]:piece.kind==='BISHOP'?[[-1,-1],[1,-1],[-1,1],[1,1]]
      :piece.kind==='PAWN'?[[0,f]]:[[0,-1],[0,1],[-1,0],[1,0],[-1,f],[1,f]];
  const {x,y}=coord(from);
  return vectors.map(([dx,dy])=>({x:x+dx!,y:y+dy!})).filter(p=>p.x>=0&&p.x<3&&p.y>=0&&p.y<4)
    .map(p=>p.y*3+p.x).filter(to=>board[to]?.owner!==piece.owner);
}
export function shogiSquareAttacked(board:readonly (ShogiPiece|null)[],target:number,attacker:ShogiSeat):boolean {
  return board.some((piece,from)=>piece?.owner===attacker&&shogiDestinations(board,from).includes(target));
}
export function isSafeShogiTry(board:readonly (ShogiPiece|null)[],side:ShogiSeat):boolean {
  const king=board.findIndex(piece=>piece?.owner===side&&piece.kind==='KING');
  return king>=0&&coord(king).y===(side===0?0:3)&&!shogiSquareAttacked(board,king,other(side));
}
function rawActions(p:ShogiPosition):ShogiAction[] {
  const moves:ShogiAction[]=[];
  p.board.forEach((piece,from)=>{if(piece?.owner===p.turn)for(const to of shogiDestinations(p.board,from))moves.push({kind:'MOVE',from,to});});
  for(const piece of CAPTIVE_KINDS)if(p.hands[p.turn][piece]>0)p.board.forEach((occupied,to)=>{if(!occupied)moves.push({kind:'DROP',piece,to});});
  return moves;
}
function stepPosition(p:ShogiPosition,action:ShogiAction):{position:ShogiPosition;captured:ShogiKind|null;promoted:boolean} {
  const next=clonePosition(p);let captured:ShogiKind|null=null,promoted=false;
  if(action.kind==='DROP'){next.hands[p.turn][action.piece]--;next.board[action.to]={kind:action.piece,owner:p.turn};}
  else {
    const piece={...next.board[action.from]!},victim=next.board[action.to];captured=victim?.kind??null;
    if(victim&&victim.kind!=='KING')next.hands[p.turn][victim.kind==='HEN'?'PAWN':victim.kind]++;
    if(piece.kind==='PAWN'&&coord(action.to).y===(p.turn===0?0:3)){piece.kind='HEN';promoted=true;}
    next.board[action.from]=null;next.board[action.to]=piece;
  }
  next.turn=other(p.turn);return {position:next,captured,promoted};
}
export function legalShogiActions(p:ShogiPosition):ShogiAction[] {
  return rawActions(p).filter(action=>{const next=stepPosition(p,action).position,king=next.board.findIndex(piece=>piece?.owner===p.turn&&piece.kind==='KING');return king>=0&&!shogiSquareAttacked(next.board,king,other(p.turn));});
}
const sameAction=(a:ShogiAction,b:ShogiAction)=>a.kind===b.kind&&a.to===b.to&&(a.kind==='MOVE'&&b.kind==='MOVE'?a.from===b.from:a.kind==='DROP'&&b.kind==='DROP'&&a.piece===b.piece);
const values:Record<ShogiKind,number>={KING:0,ROOK:5,BISHOP:5,PAWN:2,HEN:4};
export function shogiAdjudicationScores(p:ShogiPosition):[number,number] {
  return ([0,1] as const).map(side=>{
    const material=p.board.reduce((n,piece)=>n+(piece?.owner===side?values[piece.kind]:0),0)+CAPTIVE_KINDS.reduce((n,kind)=>n+p.hands[side][kind]*values[kind],0);
    const king=p.board.findIndex(piece=>piece?.owner===side&&piece.kind==='KING');
    return material*10+(king>=0?(side===0?3-coord(king).y:coord(king).y):0);
  }) as [number,number];
}
function positionWinner(p:ShogiPosition,mover:ShogiSeat,captured:ShogiKind|null):{seat:ShogiSeat;reason:TwelveShogiState['reason']}|null {
  if(captured==='KING')return {seat:mover,reason:'CAPTURE'};
  if(isSafeShogiTry(p.board,mover))return {seat:mover,reason:'TRY'};
  if(!legalShogiActions(p).length)return {seat:mover,reason:'IMMOBILE'};
  return null;
}
export function applyShogiAction(s:TwelveShogiState,actorId:string,action:ShogiAction):TwelveShogiState {
  if(s.status!=='PLAYING'||s.players[s.turn]?.id!==actorId||!legalShogiActions(s).some(candidate=>sameAction(candidate,action)))throw new Error('当前不是你的回合，或这一步不合法／会令己将被吃。');
  const before=clonePosition(s),mover=s.turn,{position,captured,promoted}=stepPosition(s,action),positions=[...s.positions,shogiPositionKey(position)];
  let terminal=positionWinner(position,mover,captured);
  if(!terminal&&(positions.filter(key=>key===positions.at(-1)).length>=3||s.round>=SHOGI_MAX_PLIES)){
    const scores=shogiAdjudicationScores(position);terminal={seat:scores[0]===scores[1]?s.tiePriority:scores[0]>scores[1]?0:1,reason:s.round>=SHOGI_MAX_PLIES?'MOVE_LIMIT':'REPETITION'};
  }
  const line=action.kind==='MOVE'?`${s.players[mover]!.name} ${SHOGI_LABELS[before.board[action.from]!.kind]} ${action.from+1}→${action.to+1}${captured?`，吃${SHOGI_LABELS[captured]}`:''}${promoted?'，升侯':''}`:`${s.players[mover]!.name}打入${SHOGI_LABELS[action.piece]}至${action.to+1}`;
  const prior=s.telemetry[actorId]!;
  return {...s,...position,round:s.round+1,status:terminal?'FINISHED':'PLAYING',winnerId:terminal?s.players[terminal.seat]!.id:null,reason:terminal?.reason??null,positions,
    history:[...s.history,{actorId,round:s.round,action:{...action},before,captured,promoted,line}],
    telemetry:{...s.telemetry,[actorId]:{...prior,moves:prior.moves+1,captures:prior.captures+Number(captured!==null),drops:prior.drops+Number(action.kind==='DROP'),tryWins:prior.tryWins+Number(terminal?.seat===mover&&terminal.reason==='TRY')}},
    players:s.players.map((p,i)=>({...p,emotion:terminal?(i===terminal.seat?'smirk':'tilt'):captured&&i===mover?'smirk':'calm'}))};
}
export function canUndoShogi(s:TwelveShogiState,id:string):boolean{return s.status==='PLAYING'&&s.players[s.turn]?.id===id&&!s.undoUsedIds.includes(id)&&!!s.players.find(p=>p.id===id)?.pieces.length&&s.history.some(h=>h.actorId===id);}
export function undoShogiMove(s:TwelveShogiState,id:string):TwelveShogiState {
  if(!canUndoShogi(s,id))throw new Error('只能在己方回合、尚未分胜负时重演上次落子；每局一次且需1匹斯。');
  let index=s.history.length-1;while(s.history[index]?.actorId!==id)index--;
  const entry=s.history[index]!;
  return {...s,...clonePosition(entry.before),round:entry.round,history:s.history.slice(0,index),positions:s.positions.slice(0,index+1),undoUsedIds:[...s.undoUsedIds,id],
    players:s.players.map(p=>p.id===id?{...p,pieces:p.pieces.slice(1)}:p),telemetry:{...s.telemetry,[id]:{...s.telemetry[id]!,undos:s.telemetry[id]!.undos+1}}};
}
export function buildShogiObservation(s:TwelveShogiState,actorId:string) {
  const side=s.players.findIndex(p=>p.id===actorId);if(side<0)throw new Error('观察者不在场。');
  const actor=s.players[side]!;
  return {...clonePosition(s),actorSide:side as ShogiSeat,difficulty:s.difficulty,round:s.round,...(actor.psyche?{mentalActor:{id:actor.id,personality:{...actor.personality},psyche:structuredClone(actor.psyche)}}:{})};
}
export type ShogiObservation=ReturnType<typeof buildShogiObservation>;
function evaluate(p:ShogiPosition,side:ShogiSeat):number {
  const scores=shogiAdjudicationScores(p),king=p.board.findIndex(piece=>piece?.owner===side&&piece.kind==='KING'),foe=other(side);
  return (scores[side]-scores[foe])*10+(king>=0&&shogiSquareAttacked(p.board,king,foe)?-90:0);
}
function orderedActions(p:ShogiPosition):ShogiAction[]{return legalShogiActions(p).sort((a,b)=>{
  const order=(action:ShogiAction)=>action.kind==='DROP'?1:((p.board[action.to]?.kind==='KING'?1000:p.board[action.to]?values[p.board[action.to]!.kind]*10:0)+(p.board[action.from]?.kind==='KING'?3:0));return order(b)-order(a);
});}
export interface ShogiSearchResult {action:ShogiAction;nodes:number;depth:number}
/** Public-board alpha-beta; bounded iterative deepening is also callable outside the UI worker. */
export function searchShogi(o:ShogiObservation,rng:RandomSource):ShogiSearchResult {
  if(o.turn!==o.actorSide)throw new Error('AI不能替对方走棋。');
  const root=orderedActions(o);if(!root.length)throw new Error('没有合法走法。');
  const policy=o.mentalActor?mentalPolicy(o.mentalActor,{gameId:'twelveShogi',round:o.round}):null;
  const target=policy&&policy.collapse!=='NONE'?1:policy?.signatureIds.includes('gu-level')?policy.reasoningLevel:o.difficulty==='rookie'?1:o.difficulty==='god'?5:3,budget=o.difficulty==='rookie'?300:o.difficulty==='god'?10000:3000;
  let nodes=0,best=root[0]!,completedDepth=0,selected:ShogiAction[]=[best];
  const stopped={};
  const visit=(p:ShogiPosition,depth:number,alpha:number,beta:number,side:ShogiSeat):number=>{
    if(++nodes>budget)throw stopped;
    if(depth<=0)return evaluate(p,side);
    const actions=orderedActions(p);if(!actions.length)return -100000-depth;
    let score=-Infinity;
    for(const action of actions){const move=stepPosition(p,action),end=positionWinner(move.position,p.turn,move.captured);
      const value=end?(end.seat===side?100000+depth:-100000-depth):-visit(move.position,depth-1,-beta,-alpha,other(side));
      score=Math.max(score,value);alpha=Math.max(alpha,score);if(alpha>=beta)break;}
    return score;
  };
  for(let depth=1;depth<=target;depth++){
    let value=-Infinity,candidates:ShogiAction[]=[];
    try{for(const action of root){const move=stepPosition(o,action),end=positionWinner(move.position,o.turn,move.captured),score=end?100000+depth:-visit(move.position,depth-1,-Infinity,Infinity,other(o.actorSide));
      if(score>value){value=score;candidates=[action];}else if(score===value)candidates.push(action);}
      selected=candidates;best=candidates[0]!;completedDepth=depth;
    }catch(error){if(error!==stopped)throw error;break;}
  }
  // A small rookie error samples a legal, nonterminal alternative, never an illegal move.
  if(o.difficulty==='rookie'&&root.length>1&&rng()<.10)selected=root.slice(0,Math.min(3,root.length));
  if(selected.length)best=selected[Math.min(selected.length-1,Math.floor(rng()*selected.length))]!;
  return {action:{...best},nodes:Math.min(nodes,budget),depth:completedDepth};
}
export function chooseShogiAction(o:ShogiObservation,rng:RandomSource):ShogiAction{return searchShogi(o,rng).action;}
export function getShogiResult(s:TwelveShogiState):MinigameResult {
  if(s.status!=='FINISHED'||!s.winnerId)throw new Error('十二将棋尚未分出胜负。');
  const human=s.players.find(p=>p.isHuman),stats=human?s.telemetry[human.id]!:emptyStats();
  return {winnerIds:[s.winnerId],loserId:s.players.find(p=>p.id!==s.winnerId)!.id,pieceRewards:{},playerStatsDelta:{bluffsAttempted:0,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:stats.undos},
    profileDelta:human?{shogiMoves:stats.moves,shogiCaptures:stats.captures,shogiDrops:stats.drops,shogiUndos:stats.undos,shogiTryWins:stats.tryWins}:{},
    summaryLog:[...s.history.map(h=>h.line),`十二将棋：${s.players.find(p=>p.id===s.winnerId)!.name}获胜，${s.reason==='CAPTURE'?'吃将':s.reason==='TRY'?'安全突入 Try':s.reason==='IMMOBILE'?'对手无合法走法':s.reason==='REPETITION'?'三次同局面战力裁决':'80手上限战力裁决'}。${s.undoUsedIds.length?'重演未返还已烧匹斯。':''}`]};
}
function positionValid(value:unknown,terminal=false):value is ShogiPosition {
  if(!record(value)||(value.turn!==0&&value.turn!==1)||!Array.isArray(value.board)||value.board.length!==12||!value.board.every(p=>p===null||record(p)&&(p.owner===0||p.owner===1)&&kinds.includes(p.kind as ShogiKind))||!Array.isArray(value.hands)||value.hands.length!==2||!value.hands.every(h=>record(h)&&CAPTIVE_KINDS.every(k=>Number.isInteger(h[k])&&Number(h[k])>=0&&Number(h[k])<=2)))return false;
  const p=value as unknown as ShogiPosition;
  for(const kind of CAPTIVE_KINDS){const n=p.board.filter(piece=>piece?.kind===kind||kind==='PAWN'&&piece?.kind==='HEN').length+p.hands[0][kind]+p.hands[1][kind];if(n!==2)return false;}
  const kings=p.board.filter(piece=>piece?.kind==='KING');return (terminal?kings.length>=1&&kings.length<=2:kings.length===2)&&new Set(kings.map(k=>k!.owner)).size===kings.length;
}
export function validateTwelveShogiRuntime(v:unknown,players?:readonly Player[],matchId?:string):v is TwelveShogiState {
  if(!record(v))return false;const s=v as unknown as TwelveShogiState;
  if(!validM3Players(s.players,2,players)||typeof s.matchId!=='string'||matchId&&s.matchId!==matchId||!['PLAYING','FINISHED'].includes(s.status)||!['rookie','pro','god'].includes(s.difficulty)
    ||!Number.isInteger(s.round)||s.round<1||s.round>81||!positionValid(s,s.status==='FINISHED')||![0,1].includes(s.tiePriority)||!Array.isArray(s.history)||s.history.length!==s.round-1||!Array.isArray(s.positions)||s.positions.length!==s.round||!s.positions.every(k=>typeof k==='string')||!Array.isArray(s.undoUsedIds)||new Set(s.undoUsedIds).size!==s.undoUsedIds.length||!s.undoUsedIds.every(id=>s.players.some(p=>p.id===id))||!record(s.telemetry))return false;
  if(!s.players.every(p=>record(s.telemetry[p.id])&&['moves','captures','drops','undos','tryWins'].every(k=>Number.isInteger((s.telemetry[p.id] as unknown as Record<string,unknown>)[k])&&Number((s.telemetry[p.id] as unknown as Record<string,unknown>)[k])>=0)&&s.telemetry[p.id]!.undos===Number(s.undoUsedIds.includes(p.id))))return false;
  if(!s.history.every((h,index)=>record(h)&&h.round===index+1&&positionValid(h.before)&&h.actorId===s.players[h.before.turn]!.id&&record(h.action)&&square(h.action.to)&&(h.action.kind==='MOVE'?square(h.action.from):h.action.kind==='DROP'&&CAPTIVE_KINDS.includes(h.action.piece as CaptiveKind))&&typeof h.line==='string'&&typeof h.promoted==='boolean'&&(h.captured===null||kinds.includes(h.captured))))return false;
  for(let index=0;index<s.history.length;index++){
    const h=s.history[index]!;
    if(shogiPositionKey(h.before)!==s.positions[index]||!legalShogiActions(h.before).some(action=>sameAction(action,h.action)))return false;
    const next=stepPosition(h.before,h.action);if(shogiPositionKey(next.position)!==s.positions[index+1]||next.captured!==h.captured||next.promoted!==h.promoted)return false;
  }
  if(shogiPositionKey(s)!==s.positions.at(-1))return false;
  if(s.status==='PLAYING')return s.winnerId===null&&s.reason===null&&legalShogiActions(s).length>0;
  if(!s.players.some(p=>p.id===s.winnerId)||!['CAPTURE','TRY','IMMOBILE','REPETITION','MOVE_LIMIT'].includes(s.reason??''))return false;
  const winner=s.players.findIndex(p=>p.id===s.winnerId) as ShogiSeat;
  if(s.reason==='CAPTURE')return !s.board.some(p=>p?.owner===other(winner)&&p.kind==='KING');
  if(s.reason==='TRY')return isSafeShogiTry(s.board,winner);
  if(s.reason==='IMMOBILE')return !legalShogiActions(s).length;
  return s.reason==='MOVE_LIMIT'?s.history.length===80:s.positions.filter(k=>k===s.positions.at(-1)).length>=3;
}
