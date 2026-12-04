import type {PluginRuntimeSnapshot} from '../../v2/pluginTypes';
import type {Player} from '../../types/game';
export interface MatchAtmosphereFacts {id:string;death:boolean;critical:boolean;pressure:number;shock:boolean}
const deathIds=new Set(['blackAndWhite','indianPoker','dualCipher','limitedRps','liarsDice','twelveShogi','nineGridFlip','sniperPoker','siegeBlockade','unknownLaw','buckshotRoulette','choiceHoldem','doubleSidedPoker','onePoker','eCard','zeroNim','gradation','roulette24','choicePoker','pointOmok','monorail','wallGo2','threeStoryOmok','cardChess','cardJanggi','rpsChess','airPoker','handkerchief','dotty','blackWhite2']);
const chipIds=new Set(['blindAuction','darkHorseRace','formulaRush','indianPoker','limitedRps','choiceHoldem']);
/** A presentation DTO reads own resources and public phase only, never concealed cards/identities. */
export function matchAtmosphereFacts(runtime:PluginRuntimeSnapshot|undefined,players:readonly Player[],id:string,gameId:string,highPressureCue=false):MatchAtmosphereFacts {
  const state=runtime?.state as {round?:number;maxRounds?:number;status?:string;phase?:string;cash?:Record<string,number>;chips?:Record<string,number>;players?:Player[];loopholes?:{uses?:{benefit?:boolean}[]}}|undefined;
  const human=(state?.players??players).find(p=>p.isHuman),ownCash=human?state?.cash?.[human.id]??state?.chips?.[human.id]??human.tempChips:undefined;
  const critical=Number(state?.round??1)>=Number(state?.maxRounds??9)-1;
  const resources=chipIds.has(gameId)&&ownCash!==undefined?Math.max(0,Math.min(1,(8-ownCash)/8)):human&&human.pieces.length<=1?.72:.1;
  const pressure=Math.max(resources,critical?.75:0,highPressureCue?1:0);
  return {id,death:deathIds.has(gameId),critical,pressure,shock:Array.isArray(state?.loopholes?.uses)&&state.loopholes.uses.some(u=>u.benefit===true)};
}
let current:MatchAtmosphereFacts|null=null;
const listeners=new Set<()=>void>();
export const getMatchAtmosphere=()=>current;
export const subscribeMatchAtmosphere=(listener:()=>void)=>{listeners.add(listener);return()=>{listeners.delete(listener);};};
export function publishMatchAtmosphere(value:MatchAtmosphereFacts|null,owner?:string):void {
  if(value===null&&owner&&current?.id!==owner)return;
  if(JSON.stringify(value)===JSON.stringify(current))return;
  current=value;for(const listener of listeners)listener();
}
export type AmbientScene='daily_tension'|'main_match_cool'|'high_stakes_dm'|'night_shadow'|'reversal_climax';
export interface AmbientMoment {key:string;scene:AmbientScene;duration:number}
let moment:AmbientMoment|null=null;
const momentListeners=new Set<()=>void>();
export function requestAmbientMoment(key:string,scene:AmbientScene,duration=1800):void {moment={key,scene,duration:Math.max(100,Math.min(5000,duration))};for(const notify of momentListeners)notify();}
export const getAmbientMoment=()=>moment;
export const subscribeAmbientMoment=(listener:()=>void)=>{momentListeners.add(listener);return()=>{momentListeners.delete(listener);};};
export function clearAmbientMoment(key:string){if(moment?.key!==key)return;moment=null;for(const notify of momentListeners)notify();}



