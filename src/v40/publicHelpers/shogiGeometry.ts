import type {ShogiPiece,ShogiSeat,ShogiKind,CaptiveKind} from '../../minigames/twelveShogi/engine';

/** Public board geometry, shared verbatim by rules, AI and the dashboard. */
export const SHOGI_LABELS:Record<ShogiKind,string>={KING:'将',ROOK:'车',BISHOP:'相',PAWN:'兵',HEN:'侯'};
export const CAPTIVE_KINDS:readonly CaptiveKind[]=['ROOK','BISHOP','PAWN'];
const coord=(index:number)=>({x:index%3,y:Math.floor(index/3)});
const square=(value:unknown):value is number=>Number.isInteger(value)&&Number(value)>=0&&Number(value)<12;
const other=(side:ShogiSeat):ShogiSeat=>side===0?1:0;
export function shogiDestinations(board:readonly (ShogiPiece|null)[],from:number):number[]{
  const piece=board[from];if(!square(from)||!piece)return [];
  const f=piece.owner===0?-1:1;
  const vectors=piece.kind==='KING'?[[0,-1],[0,1],[-1,0],[1,0],[-1,-1],[1,-1],[-1,1],[1,1]]
    :piece.kind==='ROOK'?[[0,-1],[0,1],[-1,0],[1,0]]:piece.kind==='BISHOP'?[[-1,-1],[1,-1],[-1,1],[1,1]]
      :piece.kind==='PAWN'?[[0,f]]:[[0,-1],[0,1],[-1,0],[1,0],[-1,f],[1,f]];
  const {x,y}=coord(from);
  return vectors.map(([dx,dy])=>({x:x+dx!,y:y+dy!})).filter(p=>p.x>=0&&p.x<3&&p.y>=0&&p.y<4)
    .map(p=>p.y*3+p.x).filter(to=>board[to]?.owner!==piece.owner);
}
export function shogiSquareAttacked(board:readonly (ShogiPiece|null)[],target:number,attacker:ShogiSeat):boolean{return board.some((piece,from)=>piece?.owner===attacker&&shogiDestinations(board,from).includes(target));}
export function isSafeShogiTry(board:readonly (ShogiPiece|null)[],side:ShogiSeat):boolean{
  const king=board.findIndex(piece=>piece?.owner===side&&piece.kind==='KING');
  return king>=0&&coord(king).y===(side===0?0:3)&&!shogiSquareAttacked(board,king,other(side));
}
