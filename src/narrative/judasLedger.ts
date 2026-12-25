import type {Player} from '../types/game';
import type {SeasonState} from '../types/season';
import {createSeededRng, shuffle} from '../utils/rng';
import type {JudasCase} from './judasCase';
import {JUDAS_CANDIDATES,traceFor} from './judasRoster';
import {isJudasProtected} from './judasAi';

interface PcsTransfer {from:string; to:string; amount:number}
export interface PcsDay {
  day:number;
  /** Opening balances, including the human. Zero rank means eliminated. */
  standings:{id:string; pcs:number; rank:number; tiedThrough:number}[];
  transfers:PcsTransfer[];
  /** Mutual witnesses to the incident, discovered on this day's napkin. */
  alibis:string[];
  closeCall?:string;
}

function snapshot(players: Player[]) {
  const active = players.filter(p => p.isAlive);
  return players.map(({id, pieces, isAlive}) => ({
    id, pcs:pieces.length,
    rank:isAlive ? 1 + active.filter(p => p.pieces.length > pieces.length).length : 0,
    tiedThrough:isAlive ? active.filter(p => p.pieces.length >= pieces.length).length : 0,
  }));
}

/** A private pre-broadcast PCS exchange, never a rewrite of a table's result.
 * Use a tied rank interval (all-zero wallets can occupy any seat). The two
 * ends of the interval are sufficient to find the nearest safe balance. */
function balancePcs(players: Player[], id: string, transfers: PcsTransfer[]) {
  const active = players.filter(p => p.isAlive).sort((a,b) => b.pieces.length - a.pieces.length);
  const actor = active.find(p => p.id === id);
  if (!actor || active.length < 3) return players;
  const lower = players.length === 6 ? 2 : 3;
  const upper = Math.min(lower + 2, active.length);
  const pcs = actor.pieces.length;
  const high = active[lower - 1]!.pieces.length;
  const low = active[upper - 1]!.pieces.length;
  if (pcs >= low && pcs <= high) return players;

  // Only other living NPCs can take part. Choose the closest seat on the
  // relevant side of the band; never take any piece from NO.09.
  const partners = active.filter(p => !p.isHuman && p.id !== id);
  const giving = pcs > high;
  const partner = giving ? partners.find(p => p.pieces.length <= high) : partners[0];
  if (!partner) return players;
  const from = giving ? actor : partner, to = giving ? partner : actor;
  const amount = Math.min(giving ? pcs - high : low - pcs, from.pieces.length);
  if (!amount) return players;
  transfers.push({from:from.id, to:to.id, amount});
  return players.map(p => p === from ? {...p, pieces:p.pieces.slice(0,-amount)}
    : p === to ? {...p, pieces:[...p.pieces,...from.pieces.slice(-amount)]} : p);
}

/** The napkin records two witnesses to the pre-season incident, not a claim
 * about their current alliance. Prefer checking the least typical PCS curve
 * first. Keep one same-material foil and at least one outside the group. */
function napkinPair(s: SeasonState, file: JudasCase, standings: PcsDay['standings']): string[] {
  if (s.day < 2 || !file.judasId) return [];
  const trace = traceFor(file.judasId);
  const checked = new Set(file.ledger.flatMap(p => p.alibis));
  const seats = standings.filter(r => traceFor(r.id) && r.id !== file.judasId && !checked.has(r.id));
  const center = s.players.length === 6 ? 3 : 4;
  const byDistance = shuffle(seats, createSeededRng(`${s.rngSeed}:napkin:${s.day}`))
    .sort((a,b) => Math.abs(b.rank - center) - Math.abs(a.rank - center));
  // Prefer corroborating the third seat. The two plausible candidates
  // should remain distinguishable by interrogation, not by a static ID list.
  const same = byDistance.filter(p => traceFor(p.id) === trace)
    .sort((a,b) => Number(JUDAS_CANDIDATES.includes(a.id)) - Number(JUDAS_CANDIDATES.includes(b.id)));
  const outside = byDistance.filter(p => traceFor(p.id) !== trace);
  const pair = [...same.slice(0,-1), ...outside.slice(0,-1)].slice(0,2);
  return pair.length === 2 ? pair.map(w => w.id) : [];
}

export function openPcsDay(previous: SeasonState | undefined, s: SeasonState, file: JudasCase): SeasonState {
  const today = file.ledger.find(page => page.day === s.day);
  if (today) {
    if (!today.closeCall && previous?.phase === 'DEATH_MATCH' && s.phase === 'NIGHT_SHIFT'
        && isJudasProtected(previous) && file.judasId && s.lastDuelResult?.winnerIds.includes(file.judasId)) {
      return {...s, judas:{...file, ledger:file.ledger.map(p => p === today ? {...p,closeCall:file.judasId!} : p)}};
    }
    return s;
  }
  // Loading a save must never settle money. A receipt is created exactly once
  // at the real NIGHT_SHIFT -> PRE_MATCH_SOCIAL transition.
  const dawn = previous?.sessionId === s.sessionId && previous.phase === 'NIGHT_SHIFT'
    && previous.day + 1 === s.day && s.phase === 'PRE_MATCH_SOCIAL' && s.finalStage === 'NONE';
  const transfers: PcsTransfer[] = [];
  const players = dawn && file.judasId ? balancePcs(s.players,file.judasId,transfers) : s.players;
  const standings = snapshot(players);
  const page:PcsDay = {day:s.day, standings, transfers, alibis:napkinPair(s,file,standings)};
  return {...s, players, judas:{...file, ledger:[...file.ledger,page]}};
}
