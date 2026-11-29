import {searchShogi,type ShogiObservation} from './engine';
import {createTrackedRng} from '../../v2/random';

// The worker receives only the public board, hands and actor's requested search tier.
self.onmessage=(event:MessageEvent<{observation:ShogiObservation;seed:number;step:number}>)=>{
  try{const rng=createTrackedRng(event.data.seed,event.data.step),result=searchShogi(event.data.observation,rng.next);
    self.postMessage({...result,step:rng.getStep()});
  }catch(error){self.postMessage({error:error instanceof Error?error.message:'搜索未完成。'});}
};
