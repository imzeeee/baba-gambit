import {createConfiguredSeason} from '../../src/season/engine';
import {createSeasonConfig} from '../../src/v2/types';
import type {MainMatchInitContext} from '../../src/v2/pluginTypes';
import type {Player} from '../../src/types/game';
import {createSeededRng} from '../../src/utils/rng';
import {createAuction,declareAuctionInterest,prepareAuctionBids,lockAuctionBid,resolveAuctionRound} from '../../src/minigames/blindAuction/engine';
import {createMinorityGame,declareMinorityRound,lockMinorityVotes,resolveMinorityRound} from '../../src/minigames/minorityGame/engine';
import {createNewMain,prepareNewMain,lockNewMain,resolveNewMain} from '../../src/m3/mainEngine';
import {createDarkHorse,prepareHorseOrders,lockHorseOrder,resolveHorseRound} from '../../src/minigames/darkHorseRace/engine';
import {createSilentContact,prepareContactRound,lockContactChoice,respondToContactInvitations,resolveContactRound} from '../../src/minigames/silentContact/engine';
import {createFormulaRush,prepareFormulaDraft,lockFormulaPick,availableFormulaPool,formulaHand,lockFormulaExpression,resolveFormulaRound} from '../../src/minigames/formulaRush/engine';

export function mainRecapContext(gameId:string):MainMatchInitContext {
 const s=createConfiguredSeason(`recap-${gameId}`,createSeasonConfig('grand_5d','pro',341));
 return {players:s.players,relationships:s.relationships,contracts:[],socialSignals:[],day:1,matchId:`recap-${gameId}-main-1`,rngSeed:341,difficulty:'pro',m2Enabled:true};
}
/** Actual public settlements, suitable for official save validation and headless replay. */
export function makeMainRecapStates():Record<string,{state:unknown;players:Player[]}> {
 const out:Record<string,{state:unknown;players:Player[]}>={};
 const trace=(id:string)=>{if(process.env.RECAP_TRACE)console.error(id);};
 {
  trace('blindAuction');const c=mainRecapContext('blindAuction'),rng=createSeededRng(341);
  let s=createAuction({...c,allowExpandedPlayers:true,initialChips:30},rng);s=declareAuctionInterest(s,'human',true);s=prepareAuctionBids(s,rng);s=lockAuctionBid(s,'human',7);s=resolveAuctionRound(s);out.blindAuction={state:s,players:s.players};
 }
 {
  trace('minorityGame');const c=mainRecapContext('minorityGame'),rng=createSeededRng(341);let s=createMinorityGame({...c,allowExpandedPlayers:true});s=declareMinorityRound(s,'A',rng);s=lockMinorityVotes(s,'B',rng,2);s=resolveMinorityRound(s);out.minorityGame={state:s,players:s.players};
 }
 for(const id of ['commonsPlunder','goldenMean'] as const){trace(id);const c=mainRecapContext(id),rng=createSeededRng(341);let s=createNewMain(id,c);s=prepareNewMain(s,rng);s=lockNewMain(s,'human',id==='commonsPlunder'?'BUILD':24);s=resolveNewMain(s);out[id]={state:s,players:s.players};}
 {
  trace('darkHorseRace');const c=mainRecapContext('darkHorseRace'),rng=createSeededRng(341);let s=createDarkHorse(c,rng);s=prepareHorseOrders(s,rng);s=lockHorseOrder(s,'human',{trade:'BUY',trackIndex:0,quantity:2,pushTrack:0,push:1});s=resolveHorseRound(s);out.darkHorseRace={state:s,players:s.players};
 }
 {
  trace('silentContact');const c=mainRecapContext('silentContact'),rng=createSeededRng(341);let s=createSilentContact(c,rng);s=prepareContactRound(s,rng);s=lockContactChoice(s,'human',s.players[1]!.id,rng);if(s.status==='RESPONDING')s=respondToContactInvitations(s,'human',null);s=resolveContactRound(s);out.silentContact={state:s,players:s.players};
 }
 {
  trace('formulaRush');const c=mainRecapContext('formulaRush'),rng=createSeededRng(341);let s=createFormulaRush(c,rng);s=prepareFormulaDraft(s,rng);while(s.status==='CHOOSING')s=lockFormulaPick(s,'human',availableFormulaPool(s)[0]?.id??null,rng);const firstNumber=formulaHand(s,'human').find(c=>c.kind==='NUMBER')!;s=lockFormulaExpression(s,'human',[firstNumber.id]);s=resolveFormulaRound(s);out.formulaRush={state:s,players:s.players};
 }
 return out;
}
