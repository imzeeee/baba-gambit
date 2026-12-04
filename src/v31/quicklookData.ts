import {installReadingFallbacks} from '../v40/reading';
import {quickLook as card0} from '../v40/docs/blindAuction';
import {quickLook as card1} from '../v40/docs/minorityGame';
import {quickLook as card2} from '../v40/docs/commonsPlunder';
import {quickLook as card3} from '../v40/docs/goldenMean';
import {quickLook as card4} from '../v40/docs/darkHorseRace';
import {quickLook as card5} from '../v40/docs/silentContact';
import {quickLook as card6} from '../v40/docs/formulaRush';
import {quickLook as card7} from '../v40/docs/blackAndWhite';
import {quickLook as card8} from '../v40/docs/indianPoker';
import {quickLook as card9} from '../v40/docs/dualCipher';
import {quickLook as card10} from '../v40/docs/limitedRps';
import {quickLook as card11} from '../v40/docs/liarsDice';
import {quickLook as card12} from '../v40/docs/twelveShogi';
import {quickLook as card13} from '../v40/docs/nineGridFlip';
import {listMainMetadata,listDeathMetadata} from '../minigames/catalog';
export interface QuickLookStep {icon:'①'|'②'|'③';text:string}
export interface QuickLookExample {left:string;right:string;outcome:string}
export interface QuickLookCard {
  gameId:string;name:string;kind:'main'|'death';goal:string;
  steps:readonly [QuickLookStep,QuickLookStep,QuickLookStep];example:QuickLookExample;
}
/** Historical synchronous entry; the application reads one requested document at a time. */
export const QUICK_LOOK_CARDS:readonly QuickLookCard[]=[card0,card1,card2,card3,card4,card5,card6,card7,card8,card9,card10,card11,card12,card13];
export const getQuickLookCard=(gameId:string):QuickLookCard|undefined=>QUICK_LOOK_CARDS.find(card=>card.gameId===gameId)??[...listMainMetadata(),...listDeathMetadata()].find(g=>g.id===gameId)?.quickLook;
/** All copy within the three diagrams, including short headings, step icons, arrows and vs. */
export function quickLookCopyLength(card:QuickLookCard):number {
  return Array.from('目标三步例子'+card.goal+card.steps.map(step=>step.icon+step.text).join('→')+card.example.left+'vs'+card.example.right+card.example.outcome).length;
}

installReadingFallbacks({quickLook:getQuickLookCard});
