import type {Player} from '../types/game';

/** A payment receipt never contains the secret vote. Coins retain their identity. */
export function minorityBribeReceipt(reason:string):{round:number;targetId:string}|null {
  const match=/^MINORITY_BRIBE:([1-9]\d*):([^:]+)$/.exec(reason);
  if(!match||!Number.isSafeInteger(Number(match[1])))return null;
  return {round:Number(match[1]),targetId:match[2]!};
}
export function transferMinorityBribe(players:readonly Player[],actorId:string,reason:string):Player[]|null {
  const receipt=minorityBribeReceipt(reason),from=players.find(p=>p.id===actorId&&p.isHuman&&p.isAlive),to=receipt&&players.find(p=>p.id===receipt.targetId&&!p.isHuman&&p.isAlive);
  if(!receipt||!from?.pieces.length||!to||to.pieces.some(coin=>coin.id===from.pieces[0]!.id))return null;
  const coin=from.pieces[0]!;
  return players.map(p=>p.id===from.id?{...p,pieces:p.pieces.slice(1)}:p.id===to.id?{...p,pieces:[...p.pieces,coin]}:p);
}
/** Only newly awarded coins are pooled. Bribes, prior wealth and immunity stay intact. */
export function shareNewHedgeRewards(before:readonly Player[],awarded:readonly Player[],pairs:readonly (readonly [string,string])[]):Player[] {
  const oldIds=new Set(before.flatMap(p=>p.pieces.map(c=>c.id))),seen=new Set<string>();let players=awarded as Player[];
  for(const members of pairs){
    const key=[...members].sort().join(':');if(seen.has(key)||members[0]===members[1]||!members.every(id=>players.some(p=>p.id===id&&p.isAlive)))continue;seen.add(key);
    const additions=members.map(id=>players.find(p=>p.id===id)!.pieces.filter(c=>!oldIds.has(c.id))),pool=additions.flat();if(!pool.length)continue;
    const first=Math.floor(pool.length/2)+(pool.length%2&&additions[0]!.length>=additions[1]!.length?1:0);
    players=players.map(p=>!members.includes(p.id)?p:{...p,pieces:[...p.pieces.filter(c=>oldIds.has(c.id)),...pool.slice(p.id===members[0]?0:first,p.id===members[0]?first:pool.length)]});
  }
  return players;
}
