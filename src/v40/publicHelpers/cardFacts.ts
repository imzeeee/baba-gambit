import type {FormulaRushState,FormulaCard} from '../../minigames/formulaRush/engine';
import type {DualCipherState,CipherGuess} from '../../minigames/dualCipher/engine';
import type {FlipCell} from '../../minigames/nineGridFlip/engine';

/** Shared public facts. This leaf has no runtime import of a game engine or AI. */
export const HORSE_TRACKS=['赭红轨','青铜轨','灰蓝轨','苍白轨'] as const;
export const RPS_SUITS=['ROCK','SCISSORS','PAPER'] as const;
export const CIPHER_SYMBOLS=['◆','●','■','▲','✚','◇'] as const;
export const formulaHand=(s:Pick<FormulaRushState,'hands'|'ultimates'>,id:string):FormulaCard[]=>[...(s.hands[id]??[]),...(s.ultimates[id]?[s.ultimates[id]!]:[])];
/** Withhold one full reasoning turn, releasing it after the next submission or terminal ruling. */
export function cipherFeedbackHidden(s:Pick<DualCipherState,'status'|'round'|'attempts'>,id:string,a:CipherGuess):boolean{return s.status==='PLAYING'&&a.obscuredUntilRound!==undefined&&s.round<=a.obscuredUntilRound&&!s.attempts[id]?.some(next=>next.round>a.round);}
export function flipScores(board:readonly (FlipCell|null)[],ids:readonly string[]):Record<string,number>{return Object.fromEntries(ids.map(id=>[id,board.filter(cell=>cell?.ownerId===id).length]));}
