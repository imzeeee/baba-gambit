export type CinematicKind='INTRO'|'BROADCAST'|'ELIMINATION';
export interface CinematicEvent {id:string;kind:CinematicKind;title?:string;codename?:string;name?:string;detail?:string}
export interface PresentationProgress {version:1;seenIds:string[]}
export interface IntroTrigger {newSeason:boolean;skipStory?:boolean;pure?:boolean;seenIds?:readonly string[];eventId:string}
export const INTRO_PANEL_MS=5200;
export const BROADCAST_MS=1000;
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const id=(v:unknown):v is string=>typeof v==='string'&&v.length>0&&v.length<=400;
export function readCinematicEvent(value:unknown):CinematicEvent|null {
  if(!obj(value)||!id(value.id)||!['INTRO','BROADCAST','ELIMINATION'].includes(String(value.kind)))return null;
  const result:CinematicEvent={id:value.id,kind:value.kind as CinematicKind};
  for(const key of ['title','codename','name','detail'] as const)if(typeof value[key]==='string'&&value[key].length<=400)result[key]=value[key];
  return result;
}
/** Missing v2/M1–M3 optional progress does not replay a new-season intro. */
export function readPresentationProgress(value:unknown):PresentationProgress {
  return {version:1,seenIds:obj(value)&&Array.isArray(value.seenIds)?[...new Set(value.seenIds.filter(id))].slice(-2048):[]};
}
export function markPresentationSeen(value:unknown,eventId:string):PresentationProgress {
  const progress=readPresentationProgress(value);return !id(eventId)||progress.seenIds.includes(eventId)?progress:{...progress,seenIds:[...progress.seenIds,eventId].slice(-2048)};
}
export function shouldPlayIntro(input:IntroTrigger):boolean {
  return input.newSeason&&!input.skipStory&&!input.pure&&id(input.eventId)&&!input.seenIds?.includes(input.eventId);
}
export interface CinematicFrame {phase:'panel'|'broadcast'|'collar'|'black'|'stamp'|'complete';panel:number;remaining:number;duration:number}
/** Presentation time never enters a game RNG, score or resource settlement. */
export function cinematicPhase(event:CinematicEvent,elapsedMs:number,reducedMotion=false):CinematicFrame {
  const elapsed=Number.isFinite(elapsedMs)?Math.max(0,elapsedMs):0;
  if(event.kind==='INTRO')return {phase:elapsed>=INTRO_PANEL_MS*5?'complete':'panel',panel:Math.min(4,Math.floor(elapsed/INTRO_PANEL_MS)),remaining:Math.max(0,INTRO_PANEL_MS*5-elapsed),duration:INTRO_PANEL_MS*5};
  if(event.kind==='BROADCAST'){const duration=reducedMotion?300:BROADCAST_MS;return {phase:elapsed>=duration?'complete':'broadcast',panel:0,remaining:Math.max(0,duration-elapsed),duration};}
  const collar=reducedMotion?120:600,black=reducedMotion?120:450,stamp=reducedMotion?850:1700,duration=collar+black+stamp;
  return {phase:elapsed<collar?'collar':elapsed<collar+black?'black':elapsed<duration?'stamp':'complete',panel:0,remaining:Math.max(0,duration-elapsed),duration};
}
export interface FilterInput {archive?:boolean;opening?:boolean;override?:boolean;danger?:boolean;shock?:boolean;reducedMotion?:boolean}
export interface ScreenFilterState {grain:boolean;vignette:boolean;glitch:boolean;shake:boolean;reduced:boolean}
/** Only explicit public presentation facts are accepted: no hands, infection or private intentions. */
export function deriveScreenFilters(input:FilterInput):ScreenFilterState {
  const reduced=input.reducedMotion===true;
  return {grain:input.archive===true||input.opening===true,vignette:input.danger===true,glitch:input.override===true||input.shock===true,shake:input.shock===true&&!reduced,reduced};
}
