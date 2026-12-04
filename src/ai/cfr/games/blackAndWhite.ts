import table from '../tables/blackAndWhite.cfr.json';
import {resolveCfrAction,type CfrCandidate,type CfrTable} from '../resolver';
import {bwKey,bwCardAction,bwPresenceMask} from '../keys/aFeatures';
import type {AiObservation,CardValue} from '../../../minigames/blackAndWhite/engine';
import type {KernelActor,DifficultyInput} from '../../kernel';
import type {RandomSource} from '../../../utils/rng';
export function buildInfoSetKey(o:AiObservation):string{const own=o.scores[o.ownSeat],other=o.scores[o.ownSeat==='human'?'ai':'human'];return bwKey(o.round<=3?0:o.round<=6?1:2,own<other?0:own===other?1:2,o.leader===o.ownSeat,o.currentOpponentColor==='black'?1:o.currentOpponentColor==='white'?2:0,bwPresenceMask(o.ownHand));}
export function chooseCfrBlackWhite(o:AiObservation,actor:KernelActor,difficulty:DifficultyInput,rng:RandomSource):CardValue{
 const candidates:CfrCandidate<CardValue>[]=o.ownHand.map(card=>({action:card,cfrAction:bwCardAction(card),baseScore:12+card*.8-(9-o.round)*card*.16,tags:card<=2?['bluff','defense']:['offense']}));
 return resolveCfrAction({gameId:'blackAndWhite',actor,difficulty,round:o.round},candidates,table as CfrTable,buildInfoSetKey(o),rng);
}
