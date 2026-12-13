import {readAiSpeed,type AiSpeed} from './types';
let current:AiSpeed='1x';
const listeners=new Set<()=>void>();
export function getAiSpeed():AiSpeed{return current;}
export function subscribeAiSpeed(listener:()=>void){listeners.add(listener);return()=>{listeners.delete(listener);};}
/** Kept separate from Zustand so scheduling and presentation engines never import game state. */
export function setRuntimeAiSpeed(value:unknown){const next=readAiSpeed(value);if(next===current)return;current=next;for(const listener of listeners)listener();}
