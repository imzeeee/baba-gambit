import table from '../tables/indianPoker.cfr.json';
import {resolveCfrAction,type CfrCandidate,type CfrTable} from '../resolver';
import {indianKey,potBucket,wagerHistory} from '../keys/aFeatures';
import type {PokerObservation,PokerAction} from '../../../minigames/indianPoker/engine';
import type {KernelActor} from '../../kernel';
import type {RandomSource} from '../../../utils/rng';
export function buildInfoSetKey(o:PokerObservation):string{return `${o.hint?'hint:':''}${indianKey(o.opponentCard,o.chips[o.actorId]!<3,potBucket(o.pot,o.chips[o.actorId]!),wagerHistory(o.limits.toCall,o.raises))}`;}
export function chooseCfrIndian(o:PokerObservation,actor:KernelActor,candidates:readonly CfrCandidate<PokerAction>[],rng:RandomSource):PokerAction{return resolveCfrAction({gameId:'indianPoker',actor:{...actor,id:o.actorId},difficulty:o.difficulty,round:o.round},candidates,table as CfrTable,buildInfoSetKey(o),rng);}
