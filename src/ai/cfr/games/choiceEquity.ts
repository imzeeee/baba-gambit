import {evaluateChoiceHand,compareChoiceHands} from '../../../v40/publicHelpers/choiceEvaluation';
import type {ChoiceObservation} from '../../../minigames/choiceHoldem/engine';
const cache=new Map<string,number>();
/** Enumerate rank multisets only, with exact without-replacement multiplicities.
 * No referee state, random rollout, private opponent field or future card is accepted. */
export function observableChoiceEquity(o:Pick<ChoiceObservation,'ownCards'|'publicCards'|'opponentKnownSecond'|'peek'>):number {
 const own=[...o.ownCards],board=[...o.publicCards],knownInitial=o.peek?.kind==='INITIAL'?o.peek.value:null,knownSecond=o.opponentKnownSecond;
 const key=JSON.stringify([own,board,knownInitial,knownSecond]),saved=cache.get(key);if(saved!==undefined)return saved;
 const counts=[0,4,4,4,4,4];for(const n of [...own,...board,...(knownInitial===null?[]:[knownInitial]),...(knownSecond===null?[]:[knownSecond])])counts[n]!--;
 if(counts.some(v=>v<0)||board.length!==3||own.length<1||own.length>2)return .5;
 const unknown:('own'|'first'|'second')[]=[...(own.length===1?['own' as const]:[]),...(knownInitial===null?['first' as const]:[]),...(knownSecond===null?['second' as const]:[])];
 const cards:{own?:number;first?:number;second?:number}={};let win=0,total=0;
 function enumerate(index:number,weight:number){if(index===unknown.length){const ourHand=[...own,...(own.length===1?[cards.own!]:[]),...board],theirHand=[knownInitial??cards.first!,knownSecond??cards.second!,...board],comparison=compareChoiceHands(evaluateChoiceHand(ourHand),evaluateChoiceHand(theirHand));win+=weight*(comparison>0?1:comparison===0?.5:0);total+=weight;return;}
  const slot=unknown[index]!;for(let rank=1;rank<=5;rank++){const count=counts[rank]!;if(count<=0)continue;counts[rank]!--;cards[slot]=rank;enumerate(index+1,weight*count);counts[rank]!++;}
 }
 enumerate(0,1);const equity=total?win/total:.5;if(cache.size>=2048)cache.clear();cache.set(key,equity);return equity;
}
