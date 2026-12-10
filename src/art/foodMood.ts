export type FoodMood='idle'|'smug'|'panic'|'eliminated';
export const FOOD_MOODS=['idle','smug','panic','eliminated'] as const;
export interface FoodMoodInput{mood?:FoodMood;emotion?:string;panic?:number;eliminated?:boolean;won?:boolean;chips?:number;isNominated?:boolean}
/** Public presentation signals only; this never reads a private hand or AI intent. */
export function resolveFoodMood(input:FoodMoodInput={}):FoodMood{
 if(input.mood&&FOOD_MOODS.includes(input.mood))return input.mood;
 if(input.eliminated||['eliminated','out','dead'].includes(input.emotion??''))return 'eliminated';
 if(input.isNominated||(Number.isFinite(input.panic)&&input.panic!>65)||(Number.isFinite(input.chips)&&input.chips!<=1)||['panic','sweat','tilt','hesitant','shaken'].includes(input.emotion??''))return 'panic';
 if(input.won||['smug','smirk','happy','bluff-win','ecstatic'].includes(input.emotion??''))return 'smug';
 return 'idle';
}
