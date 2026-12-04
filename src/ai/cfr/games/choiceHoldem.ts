import type {ChoiceObservation,ChoiceDecision} from '../../../minigames/choiceHoldem/engine';
import type {RandomSource} from '../../../utils/rng';
import type {AiCandidate} from '../../kernel';
import {resolveCfrAction,type CfrCandidate,type CfrTable} from '../resolver';
import {choiceInfoSetKey,choiceStrength} from './bFeatures';
import table from '../tables/choiceHoldem.cfr.json';
export {choiceInfoSetKey as buildInfoSetKey};
export function choiceCfrCandidates(o:ChoiceObservation,rows:readonly AiCandidate<ChoiceDecision>[]):CfrCandidate<ChoiceDecision>[] {return rows.map(row=>{const a=row.action;let cfrAction:string;if(a.kind==='ARRANGE'){const cards=o.splitCandidates!;const strengths=cards.map(c=>choiceStrength([...o.ownCards,c,...o.publicCards])*12+c),weaker=strengths[0]!<=strengths[1]!?0:1;cfrAction=a.openIndex===weaker?'OPEN_WEAK':'OPEN_STRONG';}else if(a.kind==='PICK')cfrAction=a.selection==='OPEN'?'PICK_OPEN':'PICK_HIDDEN';else cfrAction=a.kind;return {...row,cfrAction};});}
export function chooseChoiceCfr(o:ChoiceObservation,rows:readonly AiCandidate<ChoiceDecision>[],rng:RandomSource):ChoiceDecision {return resolveCfrAction({gameId:'choiceHoldem',actor:{id:o.actorId,name:o.actorName,personality:o.personality,psyche:o.psyche,aiBrain:o.aiBrain},difficulty:o.difficulty,round:o.round},choiceCfrCandidates(o,rows),table as CfrTable,choiceInfoSetKey(o),rng);}
