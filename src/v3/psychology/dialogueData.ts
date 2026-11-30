import {EVENT_LINES} from './eventDialogueData';
import type {DialogueSituation,EmotionBand} from './types';
/** Legacy vocabulary exports remain readable by archives; generation selects whole sentences. */
export const CHARACTER_VOICES:Readonly<Record<string,{name:string;prefix:readonly string[]}>>=Object.fromEntries(Object.entries(EVENT_LINES).map(([id,lines])=>[id,{name:id,prefix:[...Object.values(lines).flat().map(line=>line.slice(0,4)),'《','第']}]));
export const EMOTION_FRAGMENTS:Readonly<Record<EmotionBand,readonly string[]>>={CALM:[],TENSE:[],PANIC:[],EUPHORIC:[]};
export const SITUATION_FRAGMENTS:Readonly<Record<DialogueSituation,readonly string[]>>={LEADING:[],TRAILING:[],BLUFFING:[],BETRAYED:[],REVEAL:[],NEGOTIATION:[],PROBE:[],RAISE:[],FOLD:[]};
