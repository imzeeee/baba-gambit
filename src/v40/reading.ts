import type {RulebookDefinition,LoopholeDefinition} from '../v3/intrigue/rulebookData';
import type {QuickLookCard} from '../v31/quicklookData';
import {getGameExtension,extensionLoopholes} from './extensions';
import {listMainMetadata,listDeathMetadata} from '../minigames/catalog';
import {LOOPHOLE_DEFINITIONS} from './docs/loopholeIndex';
import {HISTORICAL_CLAUSE_COUNTS} from './docs/clauseIndex';
import {M2_LOOPHOLES} from '../v34m2/loopholeData';
import {M3_LOOPHOLES} from '../v34m3/loopholeData';
import {M4_LOOPHOLES} from '../v34m4/loopholeData';

interface ReadingDocument {rulebook:RulebookDefinition;quickLook:QuickLookCard}
interface ReadingFallbacks {rulebook?:(gameId:string)=>RulebookDefinition|undefined;quickLook?:(gameId:string)=>QuickLookCard|undefined}
const documents=new Map<string,ReadingDocument>(),pending=new Map<string,Promise<void>>();
let historical:ReadingFallbacks={};
/** The old synchronous authoring/test entries opt in; production never imports them. */
export const installReadingFallbacks=(fallbacks:ReadingFallbacks)=>{historical={...historical,...fallbacks};};
const loaders:Readonly<Record<string,()=>Promise<ReadingDocument>>>={
 blindAuction:()=>import('./docs/blindAuction'),minorityGame:()=>import('./docs/minorityGame'),
 commonsPlunder:()=>import('./docs/commonsPlunder'),goldenMean:()=>import('./docs/goldenMean'),
 darkHorseRace:()=>import('./docs/darkHorseRace'),silentContact:()=>import('./docs/silentContact'),
 formulaRush:()=>import('./docs/formulaRush'),blackAndWhite:()=>import('./docs/blackAndWhite'),
 indianPoker:()=>import('./docs/indianPoker'),dualCipher:()=>import('./docs/dualCipher'),
 limitedRps:()=>import('./docs/limitedRps'),liarsDice:()=>import('./docs/liarsDice'),
 twelveShogi:()=>import('./docs/twelveShogi'),nineGridFlip:()=>import('./docs/nineGridFlip'),
};
export function ensureGameDocumentation(gameId:string):Promise<void>{
 if(documents.has(gameId)||!loaders[gameId])return Promise.resolve();
 const active=pending.get(gameId);if(active)return active;
 const request=loaders[gameId]!().then(document=>{documents.set(gameId,document);}).finally(()=>pending.delete(gameId));
 pending.set(gameId,request);return request;
}
const metadata=(gameId:string)=>[...listMainMetadata(),...listDeathMetadata()].find(g=>g.id===gameId);
export const isKnownReadingGame=(gameId:string)=>HISTORICAL_CLAUSE_COUNTS[gameId]!==undefined||!!metadata(gameId);
export function getQuickLookCard(gameId:string):QuickLookCard|undefined{return documents.get(gameId)?.quickLook??historical.quickLook?.(gameId)??metadata(gameId)?.quickLook;}
export function getLoopholeDefinition(gameId:string):LoopholeDefinition|undefined{return [...extensionLoopholes(),...LOOPHOLE_DEFINITIONS,...M2_LOOPHOLES,...M3_LOOPHOLES,...M4_LOOPHOLES].find(d=>d.gameId===gameId);}
/** Persisted collection identities remain valid before their full authored page is loaded. */
export const isKnownLoopholeGame=(gameId:string)=>['heavyThirteen','liarsDeck','doubleSidedPoker','onePoker','eCard','mysteryStock','zoo','negativeAuction','zeroNim','farmBattle','ambidex','eden','gradation','pointRoulette','roulette24','hitStay','choicePoker','balanceMancala','pointOmok','monorail','wallGo2','grassLaying','threeStoryOmok','cardChess','cardJanggi','predictionRace','horrorRace','fruitStand','auctionBingo','runningMate','secretNumber','zombieHunt','rpsChess','airPoker','handkerchief','dotty','blackWhite2'].includes(gameId)||!!getLoopholeDefinition(gameId);
export const listLoopholeDefinitions=():readonly LoopholeDefinition[]=>[...extensionLoopholes(),...LOOPHOLE_DEFINITIONS,...M2_LOOPHOLES,...M3_LOOPHOLES.filter(d=>listMainMetadata().some(g=>g.id===d.gameId)),...M4_LOOPHOLES.filter(d=>listDeathMetadata().some(g=>g.id===d.gameId))];
export function getRulebookDefinition(gameId:string):RulebookDefinition|undefined{
 const authored=getGameExtension(gameId)?.rulebook??documents.get(gameId)?.rulebook??historical.rulebook?.(gameId);if(authored)return authored;
 const meta=metadata(gameId);if(!meta?.rules)return undefined;
 return {gameId,name:meta.name,kind:meta.kind==='MAIN_MATCH'?'main':'death',clauses:meta.rules.map((text,index)=>{const n=index+1,id=`${gameId}:clause-${n}`,loophole=getLoopholeDefinition(gameId);return {id,code:`条款 ${String(n).padStart(2,'0')}`,text,isLoopholeClause:loophole?.clauseId===id,...(loophole?.clauseId===id?{loopholeId:loophole.id}:{})};})};
}
/** Clause identities preserve old marks during hydration without loading any printed rules. */
export function isKnownRuleClause(id:string):boolean {
 const match=/^(.+):clause-([1-9]\d*)$/.exec(id);if(!match)return false;
 const gameId=match[1]!,n=Number(match[2]),count=HISTORICAL_CLAUSE_COUNTS[gameId];
 return count!==undefined?n<=count:!!getRulebookDefinition(gameId)?.clauses.some(c=>c.id===id);
}



