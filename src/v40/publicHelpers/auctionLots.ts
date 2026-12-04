import type {AuctionState} from '../../minigames/blindAuction/engine';
/** Only completed auction settlements can publish a lot's value. No clue schedule is accepted. */
export function auctionPublicLots(state:Pick<AuctionState,'history'>){return Array.from({length:5},(_,i)=>({round:i+1,trueValue:state.history.find(h=>h.round===i+1)?.trueValue??null}));}
