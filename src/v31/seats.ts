import {getGameExtension} from '../v40/extensions';
import type {Player} from '../types/game';
import type {PluginRuntimeSnapshot} from '../v2/pluginTypes';
/** The rail reads only public balances/scores. Anonymous votes, hands and identities are not accepted. */
export function publicSeats(runtime:PluginRuntimeSnapshot|undefined,players:readonly Player[]){
  const custom=runtime&&getGameExtension(runtime.pluginId)?.publicSeatResources;if(custom)return custom(runtime!.state,'human',players);
  const state=runtime?.state as {players?:Player[];cash?:Record<string,number>;chips?:Record<string,number>;scores?:Record<string,number>;modifier?:{hideMidStats?:boolean}}|undefined;
  const source=state?.players??players;
  return source.map(p=>{const money=state?.cash?.[p.id]??state?.chips?.[p.id]??(runtime?.pluginId==='blindAuction'?p.tempChips:undefined),score=state?.modifier?.hideMidStats?undefined:state?.scores?.[p.id]??(runtime?.pluginId==='blackAndWhite'?state?.scores?.[p.isHuman?'human':'ai']:undefined);return {id:p.id,name:p.name,resource:money!==undefined?`筹码 ${money} · ◇${p.pieces.length}`:`◇${p.pieces.length}`,score:score===undefined?undefined:`${score} 分`};});
}
