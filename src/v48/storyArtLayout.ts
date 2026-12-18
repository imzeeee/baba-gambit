import type {PixelAsset} from '../coldroom/pixelAssets';

export interface StoryArtFrame {sourceWidth:number;sourceHeight:number;top:number;bottom:number}
/** Measured edges of the uniform letterbox matte in the supplied originals; source bytes stay intact. */
export const STORY_ART_FRAMES:Readonly<Record<string,StoryArtFrame>>={
 prologue_fall:{sourceWidth:2720,sourceHeight:1530,top:254,bottom:1276},
 prologue_coldroom:{sourceWidth:2720,sourceHeight:1530,top:254,bottom:1276},
 intermission_first_blood:{sourceWidth:2720,sourceHeight:1530,top:254,bottom:1276},
 intermission_mid_pressure:{sourceWidth:2720,sourceHeight:1530,top:254,bottom:1276},
 intermission_final_eve:{sourceWidth:2688,sourceHeight:1512,top:251,bottom:1262},
 ending_false_victory:{sourceWidth:2688,sourceHeight:1512,top:251,bottom:1262},
 ending_michelin:{sourceWidth:2720,sourceHeight:1530,top:254,bottom:1276},
 ending_solanine:{sourceWidth:2720,sourceHeight:1530,top:253,bottom:1276},
 ending_dealer:{sourceWidth:2720,sourceHeight:1530,top:253,bottom:1276},
 ending_eliminated:{sourceWidth:2688,sourceHeight:1512,top:251,bottom:1262},
};
export interface StoryImagePlacement {x:number;y:number;width:number;height:number;crop:{left:number;top:number;width:number;height:number}}
/** Cover the 960×480 stage after removing only the authored top/bottom matte; never stretch. */
export function storyImagePlacement(sceneId:string):StoryImagePlacement{
 const frame=STORY_ART_FRAMES[sceneId];
 if(!frame)return {x:0,y:0,width:960,height:480,crop:{left:0,top:0,width:960,height:480}};
 const height=frame.bottom-frame.top,width=Math.min(frame.sourceWidth,height*2),left=(frame.sourceWidth-width)/2,scale=960/width;
 return {x:-left*scale,y:-frame.top*scale,width:frame.sourceWidth*scale,height:frame.sourceHeight*scale,crop:{left,top:frame.top,width,height:width/2}};
}
export const FINAL_STORY_SEATS={human:{x:84,footY:456},opponent:{x:876,footY:456}} as const;
/** Every food lands on the same visible floor baseline, including wide lobster and narrow radish. */
export function finalStorySeat(asset:Pick<PixelAsset,'width'|'height'|'footX'|'footY'>,side:keyof typeof FINAL_STORY_SEATS){
 const seat=FINAL_STORY_SEATS[side],scale=Math.min(188/asset.height,158/asset.width);
 return {x:seat.x-asset.footX*scale,y:seat.footY-asset.footY*scale,width:asset.width*scale,height:asset.height*scale,scale,baselineX:seat.x,baselineY:seat.footY};
}
