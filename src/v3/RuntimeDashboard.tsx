import {getRuntimeContract} from '../v34/runtimeRegistry';
import type {Player} from '../types/game';
import type {PluginRuntimeSnapshot} from '../v2/pluginTypes';
import {buildAuctionDashboard,buildMinorityDashboard,buildCommonsDashboard,buildGoldenDashboard,buildFormulaDashboard,readOwnMinorityVotes} from './mainAdapters';
import {AuctionPanel,MinorityPanel,CommonsPanel,GoldenPanel,FormulaPanel} from './MainPanels';
import {buildHorseDashboard,buildContactDashboard} from './strategicAdapters';
import {HorseDashboardPanel,ContactDashboardPanel} from './StrategicPanels';
import {buildPokerDashboard,buildRpsDashboard,buildDiceDashboard,buildBlackWhiteDashboard,buildCipherDashboard,buildShogiDashboard,buildFlipDashboard} from './deathAdapters';
import {PokerDashboard,RpsDashboard,DiceDashboard,BlackWhiteDashboard,CipherDashboard,ShogiDashboard,FlipDashboard} from './DeathPanels';

function CipherSnapshot({data,savedNotes}:{data:ReturnType<typeof buildCipherDashboard>;savedNotes:unknown}){
  const notes=Array.from({length:6},(_,i)=>{const n=Array.isArray(savedNotes)?savedNotes[i]:0;return n===1||n===2?n:0;});
  return <CipherDashboard data={data} notes={notes} onNote={()=>{}} readOnly/>;
}

/** A read-only replay: every panel receives the same fair-view DTO as its live match.
 * Never remount a game, call a rule engine or advance the saved random cursor. */
export default function RuntimeDashboard({runtime,players,humanId='human'}:{runtime:PluginRuntimeSnapshot;players:readonly Player[];humanId?:string}){
  if(!runtime||!runtime.state||typeof runtime.state!=='object')return null;
  try{
    const s=runtime.state;
    switch(runtime.pluginId){
      case 'blindAuction':return <AuctionPanel data={buildAuctionDashboard(s as Parameters<typeof buildAuctionDashboard>[0])}/>;
      case 'minorityGame':return <MinorityPanel data={buildMinorityDashboard(s as Parameters<typeof buildMinorityDashboard>[0],humanId,readOwnMinorityVotes(runtime.ui?.minorityOwnVotes))}/>;
      case 'commonsPlunder':case 'commonsRaid':return <CommonsPanel data={buildCommonsDashboard(s as Parameters<typeof buildCommonsDashboard>[0])}/>;
      case 'goldenMean':return <GoldenPanel data={buildGoldenDashboard(s as Parameters<typeof buildGoldenDashboard>[0])}/>;
      case 'darkHorseRace':return <HorseDashboardPanel data={buildHorseDashboard(s as Parameters<typeof buildHorseDashboard>[0],humanId)}/>;
      case 'silentContact':return <ContactDashboardPanel data={buildContactDashboard(s as Parameters<typeof buildContactDashboard>[0],humanId)}/>;
      case 'formulaRush':return <FormulaPanel data={buildFormulaDashboard(s as Parameters<typeof buildFormulaDashboard>[0],humanId)}/>;
      case 'indianPoker':return <PokerDashboard data={buildPokerDashboard(s as Parameters<typeof buildPokerDashboard>[0])}/>;
      case 'limitedRps':return <RpsDashboard data={buildRpsDashboard(s as Parameters<typeof buildRpsDashboard>[0])}/>;
      case 'liarsDice':return <DiceDashboard data={buildDiceDashboard(s as Parameters<typeof buildDiceDashboard>[0])}/>;
      case 'dualCipher':return <CipherSnapshot key={runtime.matchId} data={buildCipherDashboard(s as Parameters<typeof buildCipherDashboard>[0])} savedNotes={runtime.ui?.cipherNotes}/>;
      case 'twelveShogi':return <ShogiDashboard data={buildShogiDashboard(s as Parameters<typeof buildShogiDashboard>[0])}/>;
      case 'nineGridFlip':return <FlipDashboard data={buildFlipDashboard(s as Parameters<typeof buildFlipDashboard>[0])}/>;
      case 'blackAndWhite':{
        const ids=runtime.ui?.participantIds;
        const pair=ids===undefined?(players.length===2?[...players]:[]):Array.isArray(ids)&&ids.length===2&&ids[0]!==ids[1]?ids.map(id=>players.find(p=>p.id===id)).filter((p):p is Player=>!!p):[];
        if(pair.length!==2||!pair.some(p=>p.id===humanId&&p.isHuman)||!pair.some(p=>!p.isHuman))return null;
        const match='match' in s&&s.match&&typeof s.match==='object'?s.match:s;
        return <BlackWhiteDashboard data={buildBlackWhiteDashboard(match as Parameters<typeof buildBlackWhiteDashboard>[0])}/>;
      }
      default:return getRuntimeContract(runtime.pluginId)?.replay?.(runtime,humanId)??null;
    }
  }catch{
    // Old or partial optional snapshots remain unavailable, never reconstructed from secrets.
    return null;
  }
}
