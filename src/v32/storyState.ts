export interface PrologueProgress {version:1;stage:'quote'|'comic'|'complete';panel:number}
export type PrologueAction='NEXT'|'SKIP';
export const emptyPrologueProgress=():PrologueProgress=>({version:1,stage:'quote',panel:0});
const object=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==='object'&&!Array.isArray(value);
/** A legacy completed book remains completed; an unfinished queued book can continue. */
export function readPrologueProgress(value:unknown,legacyComic?:unknown):PrologueProgress {
  if(object(value)&&value.version===1&&['quote','comic','complete'].includes(String(value.stage))){
    const stage=value.stage as PrologueProgress['stage'];return {version:1,stage,panel:stage==='quote'?0:stage==='complete'?7:typeof value.panel==='number'&&Number.isSafeInteger(value.panel)?Math.max(0,Math.min(7,value.panel)):0};
  }
  if(object(legacyComic)&&legacyComic.version===1&&typeof legacyComic.introStep==='number'&&Number.isFinite(legacyComic.introStep))return legacyComic.introStep>=7?{version:1,stage:'complete',panel:7}:{version:1,stage:'comic',panel:Math.max(0,Math.min(7,Math.floor(legacyComic.introStep)))};
  return emptyPrologueProgress();
}
export function advancePrologue(value:unknown,action:PrologueAction='NEXT'):PrologueProgress {
  const before=readPrologueProgress(value);
  if(before.stage==='complete')return before;
  if(action==='SKIP')return {version:1,stage:'complete',panel:7};
  if(before.stage==='quote')return {version:1,stage:'comic',panel:0};
  return before.panel>=7?{version:1,stage:'complete',panel:7}:{...before,panel:before.panel+1};
}
const rank=(progress:PrologueProgress)=>progress.stage==='quote'?0:progress.stage==='complete'?9:progress.panel+1;
export function mergePrologueProgress(saved:unknown,incoming:unknown):PrologueProgress {
  const before=readPrologueProgress(saved),next=readPrologueProgress(incoming);return rank(next)>=rank(before)?next:before;
}
export function prologuePage(panel:number):1|2|3 {return panel<3?1:panel<6?2:3;}
export function panelsOnPage(page:number):readonly number[]{return page===1?[0,1,2]:page===2?[3,4,5]:[6,7];}
