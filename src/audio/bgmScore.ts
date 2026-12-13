export type BgmStage=0|1|2;
export type HiddenBgmCue='uprising'|'forgotten_root'|'speedrun_fries';
export type BgmCue='reversal'|'eliminated'|HiddenBgmCue|null;
export interface BgmStoryContext {stage:BgmStage;ducked:boolean;cue?:BgmCue;cueId?:string}
export const DEFAULT_BGM_CONTEXT:BgmStoryContext={stage:0,ducked:false,cue:null};
export const WARM_BPM=106;
export const BGM_PHRASE_STEPS=64;
export const BGM_LOOKAHEAD_SECONDS=.12;
export const BGM_SCHEDULER_MS=25;
// Two four-bar answers, with rests. A 32-beat phrase replaces the old eight-note loop.
export const WARM_MELODY_A=[72,0,76,79,0,76,74,0,72,76,0,81,79,0,76,0,74,0,77,79,0,77,76,74,72,0,67,0,69,71,72,0] as const;
export const WARM_MELODY_B=[76,0,79,84,0,81,79,0,77,79,0,76,74,0,72,0,69,0,74,77,0,76,74,71,72,76,0,67,0,71,72,0] as const;
export const WARM_MELODY=[...WARM_MELODY_A,...WARM_MELODY_B] as const;
export const WARM_BASS=[48,55,53,55,45,52,50,55] as const;
/** Authored cadences are performance-only: neither seeded randomness nor match state enters them. */
export const ENDING_MUSIC={
 uprising:{bpm:120,voice:'triangle',volume:.085,notes:[72,76,79,0,79,81,79,76,77,0,76,74,72,76,79,84],bass:[48,55,53,55],duration:.42},
 forgotten_root:{bpm:72,voice:'sine',volume:.07,notes:[72,0,76,0,79,0,76,74,72,0,69,0,67,0,72,0],bass:[48,45,53,48],duration:1.2},
 speedrun_fries:{bpm:138,voice:'sawtooth',volume:.045,notes:[67,0,67,72,76,0,79,0,78,79,84,0,79,76,72,0],bass:[48,55,48,48],duration:.25},
} as const;
export const isHiddenBgmCue=(cue:BgmCue):cue is HiddenBgmCue=>cue==='uprising'||cue==='forgotten_root'||cue==='speedrun_fries';
export function normalizeBgmContext(value:Partial<BgmStoryContext>|undefined):BgmStoryContext {
 return {stage:value?.stage===1?1:value?.stage===2?2:0,ducked:value?.ducked===true,cue:value?.cue==='reversal'||value?.cue==='eliminated'||isHiddenBgmCue(value?.cue??null)?value!.cue:null,...(typeof value?.cueId==='string'?{cueId:value.cueId.slice(0,160)}:{})};
}
export function midiFrequency(note:number){return 440*2**((note-69)/12);}
export function swingStepSeconds(step:number,bpm=WARM_BPM){const eighth=60/bpm/2;return eighth*(step%2===0?1.12:.88);}
export function melodyNote(stage:BgmStage,step:number){
 if(stage===2)return 0;const note=WARM_MELODY[((step%BGM_PHRASE_STEPS)+BGM_PHRASE_STEPS)%BGM_PHRASE_STEPS]!;
 if(!note||stage===0)return note;
 // C minor and a restrained chromatic approach at the end of each eight-bar answer.
 if(step%32===29)return 71;const pitch=note%12;return [4,9,11].includes(pitch)?note-1:note;
}
export function bassNote(stage:BgmStage,step:number){const note=WARM_BASS[Math.floor(step/8)%WARM_BASS.length]!;return stage===0?note:stage===1?note-3:29;}
