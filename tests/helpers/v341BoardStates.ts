import type {Player} from '../../src/types/game';
import type {DeathMatchInitContext} from '../../src/v2/pluginTypes';
import {createConfiguredSeason} from '../../src/season/engine';
import {createSeasonConfig} from '../../src/v2/types';
import {createSeededRng} from '../../src/utils/rng';
import {createDualCipher,setCipherSecret,submitCipherGuess} from '../../src/minigames/dualCipher/engine';
import {createTwelveShogi,applyShogiAction} from '../../src/minigames/twelveShogi/engine';
import {createNineGridFlip,placeFlipCard} from '../../src/minigames/nineGridFlip/engine';
import {createSiegeBlockade,putSiegePiece,applySiegeAction} from '../../src/minigames/siegeBlockade/engine';
import {createUnknownLaw,applyUnknownMove} from '../../src/minigames/unknownLaw/engine';
import {createLimitedRps,sealRpsCard,applyRpsBet} from '../../src/minigames/limitedRps/engine';
import {createLiarsDice,submitDiceBid,challengeDice} from '../../src/minigames/liarsDice/engine';
export function boardRecapContext(id:string):DeathMatchInitContext {
 const s=createConfiguredSeason(`qa341-${id}`,createSeasonConfig('grand_5d','pro',341));
 return {players:s.players.slice(0,2).map(p=>({...p,pieces:[{id:`${id}-${p.id}-1`,source:'TRADE' as const,glyphId:'NONE' as const,isFlipped:false,rotation:0 as const}]})),contracts:[],day:1,matchId:`qa341-${id}-duel-1`,rngSeed:341,difficulty:'pro'};
}
/** Only legal engine actions; all checkpoints can pass their game's existing validator. */
export function makeBoardRecapStates():Record<string,{state:unknown;players:Player[]}> {
 const states:Record<string,{state:unknown;players:Player[]}>={};
 {const c=boardRecapContext('dualCipher'),rng=createSeededRng(341);let s=setCipherSecret(createDualCipher(c,rng),'human',[0,1,2,3]);s=submitCipherGuess(s,'human',[5,4,3,2]);s=submitCipherGuess(s,c.players[1]!.id,[4,3,2,1]);states.dualCipher={state:s,players:c.players};}
 {const c=boardRecapContext('twelveShogi'),s=applyShogiAction(createTwelveShogi(c),'human',{kind:'MOVE',from:7,to:4});states.twelveShogi={state:s,players:c.players};}
 {const c=boardRecapContext('nineGridFlip');let s=createNineGridFlip(c,createSeededRng(341));const mine=[...s.hands.human!].sort((a,b)=>a.edges[1]-b.edges[1])[0]!,foe=[...s.hands[c.players[1]!.id]!].sort((a,b)=>b.edges[3]-a.edges[3])[0]!;s=placeFlipCard(s,'human',mine.id,0);s=placeFlipCard(s,c.players[1]!.id,foe.id,1);states.nineGridFlip={state:s,players:c.players};}
 {const c=boardRecapContext('siegeBlockade');let s=createSiegeBlockade(c);for(const cell of [16,30,32,18])s=putSiegePiece(s,s.players[s.turn]!.id,cell);s=applySiegeAction(s,'human',{from:0,to:0,wall:'0:1'});s=applySiegeAction(s,c.players[1]!.id,{from:40,to:40,wall:'40:41'});s=applySiegeAction(s,'human',{from:0,to:0,wall:'0:7'});states.siegeBlockade={state:s,players:c.players};}
 {const c=boardRecapContext('unknownLaw'),s=applyUnknownMove(createUnknownLaw(c),'human','UP');states.unknownLaw={state:s,players:c.players};}
 {const c=boardRecapContext('limitedRps');let s=createLimitedRps(c);s=sealRpsCard(s,'human','ROCK');s=sealRpsCard(s,c.players[1]!.id,'SCISSORS');s=applyRpsBet(s,'human',{kind:'RAISE',amount:2});s=applyRpsBet(s,c.players[1]!.id,{kind:'CALL'});states.limitedRps={state:s,players:c.players};}
 {const c=boardRecapContext('liarsDice');let s=createLiarsDice(c,createSeededRng(341));s=submitDiceBid(s,'human',10,6);s=challengeDice(s,c.players[1]!.id);states.liarsDice={state:s,players:c.players};}
 return states;
}
