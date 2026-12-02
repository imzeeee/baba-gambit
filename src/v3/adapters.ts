import {getRuntimeContract} from '../v34/runtimeRegistry';
import type {PluginRuntimeSnapshot} from '../v2/pluginTypes';
import type {Player} from '../types/game';
import type {LedgerFrame} from './ledger';
import {buildAuctionLedgerFrame,buildMinorityLedgerFrame,buildCommonsLedgerFrame,buildGoldenLedgerFrame,buildFormulaLedgerFrame,readOwnMinorityVotes} from './mainAdapters';
import {buildHorseLedgerFrame,buildContactLedgerFrame} from './strategicAdapters';
import {buildPokerLedgerFrame,buildRpsLedgerFrame,buildDiceLedgerFrame,buildBlackWhiteLedgerFrame,buildCipherLedgerFrame,buildShogiLedgerFrame,buildFlipLedgerFrame} from './deathAdapters';

/** Project persisted engine histories through the same allowlists used by the dashboards.
 * Old snapshots need no migration, RNG call, or new private telemetry. */
export function buildRuntimeLedgerFrame(runtime:PluginRuntimeSnapshot,players:readonly Player[],humanId='human'):LedgerFrame {
  const empty:LedgerFrame={gameId:runtime.pluginId,matchId:runtime.matchId,round:0,actors:[],events:[]};
  try {
    let frame:LedgerFrame;
    switch(runtime.pluginId){
      case 'blindAuction':frame=buildAuctionLedgerFrame(runtime.state as Parameters<typeof buildAuctionLedgerFrame>[0],humanId);break;
      case 'minorityGame':frame=buildMinorityLedgerFrame(runtime.state as Parameters<typeof buildMinorityLedgerFrame>[0],humanId,readOwnMinorityVotes(runtime.ui?.minorityOwnVotes));break;
      case 'commonsPlunder':frame=buildCommonsLedgerFrame(runtime.state as Parameters<typeof buildCommonsLedgerFrame>[0],humanId);break;
      case 'goldenMean':frame=buildGoldenLedgerFrame(runtime.state as Parameters<typeof buildGoldenLedgerFrame>[0],humanId);break;
      case 'darkHorseRace':frame=buildHorseLedgerFrame(runtime.state as Parameters<typeof buildHorseLedgerFrame>[0],humanId);break;
      case 'silentContact':frame=buildContactLedgerFrame(runtime.state as Parameters<typeof buildContactLedgerFrame>[0],humanId);break;
      case 'formulaRush':frame=buildFormulaLedgerFrame(runtime.state as Parameters<typeof buildFormulaLedgerFrame>[0],humanId);break;
      case 'indianPoker':frame=buildPokerLedgerFrame(runtime.state as Parameters<typeof buildPokerLedgerFrame>[0]);break;
      case 'limitedRps':frame=buildRpsLedgerFrame(runtime.state as Parameters<typeof buildRpsLedgerFrame>[0]);break;
      case 'liarsDice':frame=buildDiceLedgerFrame(runtime.state as Parameters<typeof buildDiceLedgerFrame>[0]);break;
      case 'dualCipher':frame=buildCipherLedgerFrame(runtime.state as Parameters<typeof buildCipherLedgerFrame>[0]);break;
      case 'twelveShogi':frame=buildShogiLedgerFrame(runtime.state as Parameters<typeof buildShogiLedgerFrame>[0]);break;
      case 'nineGridFlip':frame=buildFlipLedgerFrame(runtime.state as Parameters<typeof buildFlipLedgerFrame>[0]);break;
      case 'blackAndWhite': {
        const ids=runtime.ui?.participantIds;
        const pair=ids===undefined?(players.length===2?[...players]:[]):Array.isArray(ids)&&ids.length===2&&ids[0]!==ids[1]?ids.map(id=>players.find(p=>p.id===id)).filter((p):p is Player=>!!p):[];
        if(pair.length!==2||!pair.some(p=>p.isHuman)||!pair.some(p=>!p.isHuman))return empty;
        frame=buildBlackWhiteLedgerFrame(runtime.state as Parameters<typeof buildBlackWhiteLedgerFrame>[0],pair,runtime.matchId);break;
      }
      default:frame=getRuntimeContract(runtime.pluginId)?.ledger?.(runtime.state,humanId)??empty;
    }
    return {...frame,matchId:runtime.matchId};
  } catch {
    // Missing fields in legacy checkpoints remain unknown, never copied from hidden state.
    return empty;
  }
}
