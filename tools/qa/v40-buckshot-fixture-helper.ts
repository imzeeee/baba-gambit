import type {DeathMatchInitContext} from '../../src/v2/pluginTypes';
import {createBuckshot,canUseBuckshotItem,buildBuckshotObservation,chooseBuckshotAction,applyBuckshotAction,advanceBuckshot,validateBuckshotRuntime,type BuckshotItem,type BuckshotState} from '../../src/minigames/buckshotRoulette/engine';

/** Choose a natural deal, never inject a shell or an item into a QA checkpoint. */
export function findBuckshotOpening(ctx:DeathMatchInitContext,wanted:readonly BuckshotItem[]=['MAGNIFIER','SAW','CUFFS']){
 const owner=ctx.players.find(p=>p.isHuman)?.id??ctx.players[0]!.id;
 for(let seed=4000;seed<24000;seed++){
  const state=createBuckshot({...ctx,rngSeed:seed});
  if(wanted.every(item=>state.items[owner]!.includes(item))){
   if(!validateBuckshotRuntime(state,ctx.players,ctx.matchId))throw Error('Natural buckshot opening failed replay validation');
   return {state,seed,owner,itemIndices:wanted.map(item=>state.items[owner]!.indexOf(item))};
  }
 }
 throw Error('No natural opening with requested inventory');
}

/** A real item chain followed by a shot. Suitable for restore and receipt checks. */
export function buckshotComboCheckpoint(ctx:DeathMatchInitContext){
 const opening=findBuckshotOpening(ctx);let state=opening.state;
 for(const item of ['MAGNIFIER','SAW','CUFFS'] as const){state=applyBuckshotAction(state,opening.owner,{kind:'USE',item});state=advanceBuckshot(state);}
 const target=buildBuckshotObservation(state,opening.owner).ownReceipts.find(r=>r.index===state.cursor)?.shell==='BLANK'?'SELF':'OPPONENT';
 state=applyBuckshotAction(state,opening.owner,{kind:'FIRE',target});
 if(!validateBuckshotRuntime(state,ctx.players,ctx.matchId))throw Error('Buckshot combo checkpoint failed validation');
 return {...opening,state};
}

export function firstUsableBuckshotTool(state:BuckshotState,id:string){
 return state.items[id]!.map((item,index)=>({item,index})).find(({item})=>item!=='ADRENALINE'&&canUseBuckshotItem(state,id,item));
}

/** Test-only complete play using exactly the actor-local production observation. */
export function playBuckshotToEnd(state:BuckshotState){
 let live=state,actions=0;
 while(live.status!=='FINISHED'&&actions++<5000)live=live.status==='PLAYING'?applyBuckshotAction(live,live.turn,chooseBuckshotAction(buildBuckshotObservation(live,live.turn))):advanceBuckshot(live);
 if(live.status!=='FINISHED'||!validateBuckshotRuntime(live,live.players,live.matchId))throw Error('Buckshot did not complete a legal match');
 return {state:live,actions};
}
