import {buildMainRecap} from './mainRecaps';
import {buildSealedRecap} from './sealedRecaps';
import {buildBoardRecap} from './boardRecaps';
import {buildBlackWhiteRecap} from './blackWhiteRecap';
import type {RecapBuilder} from './recapTypes';
import {registeredRecap} from '../v40/extensions';
export type {RoundRecap,RecapHighlight} from './recapTypes';
/** No generic spreading of checkpoint fields: each game owns an explicit public projection. */
export const buildRoundRecap:RecapBuilder=(runtime,players,viewerId='human')=>{
 try{return registeredRecap(runtime,players,viewerId)??buildMainRecap(runtime,players,viewerId)??buildSealedRecap(runtime,players,viewerId)??buildBoardRecap(runtime,players,viewerId)??buildBlackWhiteRecap(runtime,players,viewerId);}catch{return null;}
};
