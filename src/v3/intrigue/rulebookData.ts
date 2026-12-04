import {installReadingFallbacks} from '../../v40/reading';
import {rulebook as book0} from '../../v40/docs/blindAuction';
import {rulebook as book1} from '../../v40/docs/minorityGame';
import {rulebook as book2} from '../../v40/docs/commonsPlunder';
import {rulebook as book3} from '../../v40/docs/goldenMean';
import {rulebook as book4} from '../../v40/docs/darkHorseRace';
import {rulebook as book5} from '../../v40/docs/silentContact';
import {rulebook as book6} from '../../v40/docs/formulaRush';
import {rulebook as book7} from '../../v40/docs/blackAndWhite';
import {rulebook as book8} from '../../v40/docs/indianPoker';
import {rulebook as book9} from '../../v40/docs/dualCipher';
import {rulebook as book10} from '../../v40/docs/limitedRps';
import {rulebook as book11} from '../../v40/docs/liarsDice';
import {rulebook as book12} from '../../v40/docs/twelveShogi';
import {rulebook as book13} from '../../v40/docs/nineGridFlip';
import {getGameExtension,extensionLoopholes} from '../../v40/extensions';
import {M4_PRINTED_GAMES} from '../../v34m4/ruleData';
import {M4_LOOPHOLES} from '../../v34m4/loopholeData';
import {M3_PRINTED_GAMES} from '../../v34m3/ruleData';
import {M3_LOOPHOLES} from '../../v34m3/loopholeData';
import {M2_PRINTED_GAMES} from '../../v34m2/ruleData';
import {M2_LOOPHOLES} from '../../v34m2/loopholeData';
import {listMainMetadata,listDeathMetadata} from '../../minigames/catalog';
/** Printed rules are static data, never assembled from a hidden engine state. */
export interface RuleClause {id:string;code:string;text:string;isLoopholeClause:boolean;loopholeId?:string}
export interface RulebookDefinition {gameId:string;name:string;kind:'main'|'death';clauses:readonly RuleClause[]}
export interface LoopholeDefinition {id:string;gameId:string;name:string;clauseId:string;clue:string;operation:string;cost:string}
export {LOOPHOLE_DEFINITIONS} from '../../v40/docs/loopholeIndex';
import {LOOPHOLE_DEFINITIONS} from '../../v40/docs/loopholeIndex';
export const listLoopholeDefinitions=():readonly LoopholeDefinition[]=>[...extensionLoopholes(),...LOOPHOLE_DEFINITIONS,...M2_LOOPHOLES,...M3_LOOPHOLES.filter(d=>listMainMetadata().some(g=>g.id===d.gameId)),...M4_LOOPHOLES.filter(d=>listDeathMetadata().some(g=>g.id===d.gameId))];
const loopholeFor=(gameId:string,n:number)=>[...extensionLoopholes(),...LOOPHOLE_DEFINITIONS,...M2_LOOPHOLES,...M3_LOOPHOLES,...M4_LOOPHOLES].find(l=>l.gameId===gameId&&l.clauseId===`${gameId}:clause-${n}`);
const make=(gameId:string,name:string,kind:RulebookDefinition['kind'],lines:readonly string[]):RulebookDefinition=>({gameId,name,kind,clauses:lines.map((text,index)=>{const n=index+1,loophole=loopholeFor(gameId,n);return {id:`${gameId}:clause-${n}`,code:`条款 ${String(n).padStart(2,'0')}`,text,isLoopholeClause:!!loophole,...(loophole?{loopholeId:loophole.id}:{})};})});
export const RULEBOOKS:readonly RulebookDefinition[]=[book0,book1,book2,book3,book4,book5,book6,book7,book8,book9,book10,book11,book12,book13];
export const getRulebookDefinition=(gameId:string):RulebookDefinition|undefined=>{const extra=getGameExtension(gameId)?.rulebook;if(extra)return extra;const authored=RULEBOOKS.find(book=>book.gameId===gameId);if(authored)return authored;const printed=M2_PRINTED_GAMES[gameId as keyof typeof M2_PRINTED_GAMES]??M3_PRINTED_GAMES[gameId as keyof typeof M3_PRINTED_GAMES];if(printed)return make(gameId,printed.name,'main',printed.rules);const death=M4_PRINTED_GAMES[gameId as keyof typeof M4_PRINTED_GAMES];if(death)return make(gameId,death.name,'death',death.rules);const meta=[...listMainMetadata(),...listDeathMetadata()].find(g=>g.id===gameId);return meta?.rules?make(meta.id,meta.name,meta.kind==='MAIN_MATCH'?'main':'death',[...meta.rules]):undefined;};
export const getLoopholeDefinition=(gameId:string):LoopholeDefinition|undefined=>[...extensionLoopholes(),...LOOPHOLE_DEFINITIONS,...M2_LOOPHOLES,...M3_LOOPHOLES,...M4_LOOPHOLES].find(loophole=>loophole.gameId===gameId);

installReadingFallbacks({rulebook:getRulebookDefinition});
