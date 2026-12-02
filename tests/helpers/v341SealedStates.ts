import {createV2SeasonPlayers} from '../../src/data/npcs';
import {createRelationshipMatrix} from '../../src/ai/relationships';
import {createSeededRng} from '../../src/utils/rng';
import type {Player} from '../../src/types/game';
import type {MainMatchInitContext} from '../../src/v2/pluginTypes';
import {createUniqueMinimum,lockUniqueOffer,lockUniqueChoice,resolveUniqueRound} from '../../src/minigames/uniqueMinimum/engine';
import {createLifetimeAuction,submitLifetimePlayerBid,resolveLifetimeRound} from '../../src/minigames/lifetimeAuction/engine';
import {createAuditLedger,openAuditBetting,submitAuditPlayerBet,resolveAuditRound} from '../../src/minigames/auditLedger/engine';
import {createSmuggling,currentSmugglingPlan,lockSmugglingLoad,resolveSmugglingInspection} from '../../src/minigames/smuggling/engine';
import {createSniperPoker,applySniperBet,lockSniperTarget,resolveSniperRound} from '../../src/minigames/sniperPoker/engine';
import {createIndianPoker,applyPokerAction} from '../../src/minigames/indianPoker/engine';

export function sealedRecapContext(seed=341,n=8):MainMatchInitContext {
 const players=createV2SeasonPlayers(8,createSeededRng(seed)).slice(0,n).map(p=>({...p,pieces:Array.from({length:5},(_,i)=>({id:`recap-${p.id}-${i}`,source:'TRADE' as const,glyphId:'NONE' as const,isFlipped:false,rotation:0 as const}))}));
 return {players,relationships:createRelationshipMatrix(players),contracts:[],socialSignals:[],day:1,matchId:`qa341-sealed-${seed}`,rngSeed:seed,difficulty:'pro',m2Enabled:true};
}
/** Real rule transitions, not fabricated payoff rows, for unit and isolated browser fixtures. */
export function makeSealedRecapStates():Record<string,{state:unknown;players:Player[]}> {
 const ctx=sealedRecapContext(),death={...ctx,players:ctx.players.slice(0,2),contracts:[]};
 let unique=createUniqueMinimum(ctx);unique=lockUniqueOffer(unique,'human',[1,2],createSeededRng(3));unique=resolveUniqueRound(lockUniqueChoice(unique,'human',2));
 const lifetime=resolveLifetimeRound(submitLifetimePlayerBid(createLifetimeAuction(ctx),'human',45,createSeededRng(6)));
 let audit=createAuditLedger(ctx);const answer=audit.briefs[0]!.truth;audit=openAuditBetting(audit);audit=resolveAuditRound(submitAuditPlayerBet(audit,'human',{truth:answer,multiplier:2},createSeededRng(7)));
 let smuggling=createSmuggling(ctx);smuggling=lockSmugglingLoad(smuggling,'human',0);smuggling=resolveSmugglingInspection(smuggling,currentSmugglingPlan(smuggling).inspectorId,'DOUBT',50);
 let sniper=createSniperPoker(death);for(let i=0;i<4;i++)sniper=applySniperBet(sniper,sniper.turn,{kind:'CHECK'});for(const p of sniper.players)sniper=lockSniperTarget(sniper,p.id,{kind:'HIGH',main:1});sniper=resolveSniperRound(sniper);
 let indian=createIndianPoker(death,createSeededRng(8));indian=applyPokerAction(indian,indian.turn,{kind:'CHECK'});indian=applyPokerAction(indian,indian.turn,{kind:'CHECK'});
 return {uniqueMinimum:{state:unique,players:unique.players},lifetimeAuction:{state:lifetime,players:lifetime.players},auditLedger:{state:audit,players:audit.players},smuggling:{state:smuggling,players:smuggling.players},sniperPoker:{state:sniper,players:sniper.players},indianPoker:{state:indian,players:indian.players}};
}
