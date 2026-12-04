import {A_ACTIONS,indianKey} from '../../../src/ai/cfr/keys/aFeatures';
import {wagerGame,sign,type WagerDeal} from './aShared';
export const actions=[...A_ACTIONS.indianPoker];
export const abstraction='Exact1..10 independent double-deck rank prior and visible enemy forehead rank; own rank is never in acting infoset. Explicit hidden10 fold penalty, bankroll threshold, pot/history3 buckets. Finite one-raise response subgame; depletion and repeat raises are abstracted.';
export const models=[];
for(const penalty of [false,true])for(let p=0;p<3;p++)for(let h=0;h<3;h++){
 const deals:WagerDeal[]=[];
 for(let own=1;own<=10;own++)for(let enemy=1;enemy<=10;enemy++)deals.push({weight:own===enemy?1:2,firstKey:indianKey(enemy,penalty,p,h),secondKey:`visible${own}`,strength:sign(own,enemy),foldPenalty:own===10?(penalty?1:3):0,responseFoldPenalty:enemy===10?3:0});
 models.push({id:`indian-${Number(penalty)}-${p}-${h}`,game:wagerGame(deals,{pot:[2,8,18][p]!,call:h?[1,3][h-1]!:0,raise:1}),iterations:5000,exportKeys:[...new Set(deals.map(d=>d.firstKey))]});
}
