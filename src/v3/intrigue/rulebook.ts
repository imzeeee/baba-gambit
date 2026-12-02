import {deriveRngSeed} from '../../v2/random';
import {getRulebookDefinition,getLoopholeDefinition,listLoopholeDefinitions,RULEBOOKS} from './rulebookData';

export interface BookState {version:1;marks:string[];clues:string[]}
const object=(value:unknown):Record<string,unknown>=>value!==null&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:{};
const knownClauses=new Set(RULEBOOKS.flatMap(book=>book.clauses.map(clause=>clause.id)));
function knownClause(id:string):boolean {
  if(knownClauses.has(id))return true;
  const separator=id.lastIndexOf(':clause-');
  return separator>0&&!!getRulebookDefinition(id.slice(0,separator))?.clauses.some(clause=>clause.id===id);
}
const knownGame=(id:string)=>!!getLoopholeDefinition(id);
export const emptyBookState=():BookState=>({version:1,marks:[],clues:[]});
/** Only authored or currently registered clause IDs survive; no arbitrary prose is copied. */
export function readBookState(value:unknown):BookState {
  const raw=object(value);
  return {version:1,
    marks:Array.isArray(raw.marks)?[...new Set(raw.marks.filter((id):id is string=>typeof id==='string'&&knownClause(id)))]:[],
    clues:Array.isArray(raw.clues)?[...new Set(raw.clues.filter((id):id is string=>typeof id==='string'&&knownGame(id)))]:[],
  };
}
export function discoverRuleClue(value:unknown,gameId:string):BookState {
  const state=readBookState(value);
  return knownGame(gameId)&&!state.clues.includes(gameId)?{...state,clues:[...state.clues,gameId]}:state;
}
export function isLoopholeKnown(value:unknown,gameId:string):boolean {
  const state=readBookState(value),loophole=getLoopholeDefinition(gameId);
  return !!loophole&&(state.clues.includes(gameId)||state.marks.includes(loophole.clauseId));
}
export interface MarkResult {state:BookState;hit:boolean;changed:boolean;message:string}
/** The audit skill points to adjacent printed wording, never to a hidden game value. */
export function isAuditNeighbour(gameId:string,clauseId:string):boolean {
  const book=getRulebookDefinition(gameId),blind=getLoopholeDefinition(gameId);if(!book||!blind)return false;
  const index=book.clauses.findIndex(c=>c.id===clauseId),loophole=book.clauses.findIndex(c=>c.id===blind.clauseId);
  return index>=0&&loophole>=0&&Math.abs(index-loophole)===1;
}
/** Marking a blind clause gives a lead, never a paid privilege or an outcome guarantee. */
export function markRuleClause(value:unknown,gameId:string,clauseId:string):MarkResult {
  const state=readBookState(value),clause=getRulebookDefinition(gameId)?.clauses.find(line=>line.id===clauseId);
  if(!clause)return {state,hit:false,changed:false,message:'未找到本局条款。'};
  const changed=!state.marks.includes(clauseId),marked=changed?{...state,marks:[...state.marks,clauseId]}:state;
  return {state:clause.isLoopholeClause?discoverRuleClue(marked,gameId):marked,hit:clause.isLoopholeClause,changed,
    message:clause.isLoopholeClause?'发现潜在规则盲区。查看操作说明，并核对当局触发条件。':'该条款字面严密，无明显空子可钻。'};
}
export interface RuleClueContext {seed:number;day:number;source:'room'|'night';roomId?:string}
export interface FoundRuleClue {gameId:string;text:string;state:BookState}
/** Independent hash stream; rereading the same place cannot reroll a different clue. */
export function pickRuleClue(context:RuleClueContext,value:unknown):FoundRuleClue|null {
  const state=readBookState(value);
  if(!Number.isInteger(context.seed)||!Number.isInteger(context.day)||context.day<1||!['room','night'].includes(context.source))return null;
  const definitions=listLoopholeDefinitions();
  const index=deriveRngSeed(context.seed,`v3-clue:${context.day}:${context.source}:${context.roomId??''}`)%definitions.length;
  const clue=definitions[index]!;
  if(state.clues.includes(clue.gameId))return null;
  return {gameId:clue.gameId,text:context.source==='night'?`残缺笔记：${clue.clue}`:clue.clue,state:discoverRuleClue(state,clue.gameId)};
}
