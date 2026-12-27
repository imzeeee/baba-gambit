import type {SeasonState} from '../types/season';
import {createSeededRng, randomIndex, shuffle} from '../utils/rng';
import {JUDAS_CANDIDATES, TRACE_GROUPS, traceFor, trapReply, type TraceId, type TrapId} from './judasRoster';
import {openPcsDay, type PcsDay} from './judasLedger';

export interface Testimony {
  day: number;
  actorId: string;
  trap: TrapId;
  quote: string;
  mark: '?' | '';
}

export interface JudasCase {
  /** Private ground truth. Null is reserved for incompatible pre-M1 seating plans. */
  judasId: string | null;
  ledger: PcsDay[];
  statements: Testimony[];
  /** Private annotations by the player, never proof or input to the AI. */
  marks?: Partial<Record<string,PencilState>>;
  accusedId?: string;
  judasEliminatedEarly?: boolean;
  eliminatedDay?: number;
}

export type PencilState = 'exclude' | 'suspect' | 'lock';
const validPencil=(v:unknown):v is PencilState=>v==='exclude'||v==='suspect'||v==='lock';

export function cyclePencil(s:SeasonState,id:string):SeasonState {
  const file=s.judas;
  if(!s.coldroom||!file?.judasId||s.config?.playMode==='pure'||s.developerSkipMain||s.developerOverridePreview||
      !s.players.some(p=>!p.isHuman&&p.id===id))return s;
  const marks={...file.marks};
  if(marks[id]==='lock')delete marks[id];
  else marks[id]=marks[id]==='exclude'?'suspect':marks[id]==='suspect'?'lock':'exclude';
  const judas:JudasCase={...file,marks};
  if(!Object.keys(marks).length)delete judas.marks;
  return {...s,judas};
}

const stableSeats = ['xia-zhi', 'solo-garlic', 'zhou-mingyuan'];
const allIds = Object.values(TRACE_GROUPS).flatMap(g => [...g.candidates, ...g.innocent]);

/** Independent of dealing, session IDs and the order in which the player opens rooms.
 * Seat both eligible suspects of the matching material: even knowing all eight
 * possible culprits must not turn a mirror fragment into a singleton. */
export function generateJudasRoster(seed: number, days: 3 | 5) {
  const rng = createSeededRng(`${seed}:judas:${days}`);
  const judasId = JUDAS_CANDIDATES[randomIndex(JUDAS_CANDIDATES.length, rng)]!;
  const trace = traceFor(judasId)!;
  const group = TRACE_GROUPS[trace];
  const seats: string[] = [...group.candidates];
  if (rng() < .5) seats.push(group.innocent[randomIndex(group.innocent.length, rng)]!);
  const others = shuffle(allIds.filter(id => traceFor(id) !== trace), rng);
  const cover = others.find(id => stableSeats.includes(id))!;
  const third = others.find(id => traceFor(id) !== traceFor(cover))!;
  seats.push(cover, third);
  const count = days === 3 ? 5 : 7;
  seats.push(...others.filter(id => !seats.includes(id)).slice(0, count - seats.length));
  return {judasId, opponentIds: shuffle(seats, rng)};
}

function restoreIdentity(s: SeasonState, ids: string[]) {
  const seed = s.rngSeed ?? s.config?.rngSeed ?? 1;
  const plan = generateJudasRoster(seed, s.players.length === 6 ? 3 : 5);
  if (ids.length === plan.opponentIds.length && plan.opponentIds.every(id => ids.includes(id))) return plan.judasId;

  // A historical save owns its seats, even if its original random draw could
  // never pass today's constraints. Never replace a player or frame an exempt ID.
  if (ids.length !== s.players.length - 1 || new Set(ids.map(traceFor)).size < 3) return null;
  const eligible = ids.filter(id => {
    if (!JUDAS_CANDIDATES.includes(id)) return false;
    const count = ids.filter(other => traceFor(other) === traceFor(id)).length;
    return count >= 2 && count <= 3 && ids.length - count >= 2;
  });
  const pick = shuffle(eligible, createSeededRng(`${seed}:legacy-case`));
  return pick.find(id => s.players.some(p => p.id === id && p.isAlive)) ?? null;
}

const validTrap = (trap: unknown): trap is TrapId => trap === 'A' || trap === 'B' || trap === 'C';
const statement = (actorId: string, trap: TrapId, day: number, judasId: string): Testimony => ({
  actorId, trap, day, quote: trapReply(actorId, trap, actorId === judasId), mark: actorId === judasId ? '?' : '',
});

function readCase(s: SeasonState): JudasCase {
  const ids = s.players.filter(p => !p.isHuman && traceFor(p.id)).map(p => p.id);
  const raw = s.judas;
  const judasId = raw?.judasId && ids.includes(raw.judasId) && JUDAS_CANDIDATES.includes(raw.judasId)
    ? raw.judasId : restoreIdentity(s, ids);
  const validDay = (day: number) => Number.isInteger(day) && day > 0 && day <= s.day;
  const ledger: PcsDay[] = [], statements: Testimony[] = [];
  if (Array.isArray(raw?.ledger)) for (const page of raw.ledger) {
    if (!page || !validDay(page.day) || ledger.some(p => p.day === page.day)
        || !Array.isArray(page.standings) || page.standings.length !== s.players.length
        || !page.standings.every(row => row && s.players.some(p => p.id === row.id)
          && Number.isSafeInteger(row.pcs) && row.pcs >= 0 && Number.isInteger(row.rank) && row.rank >= 0
          && Number.isInteger(row.tiedThrough) && row.tiedThrough >= row.rank && row.tiedThrough <= s.players.length)
        || new Set(page.standings.map(row=>row.id)).size !== s.players.length
        || !Array.isArray(page.transfers) || !page.transfers.every(t => t && ids.includes(t.from)
          && ids.includes(t.to) && t.from !== t.to && Number.isSafeInteger(t.amount) && t.amount > 0)
        || !Array.isArray(page.alibis) || (page.alibis.length !== 0 && page.alibis.length !== 2)
        || !page.alibis.every(id => ids.includes(id) && id !== judasId)
        || (page.closeCall !== undefined && page.closeCall !== judasId)) continue;
    ledger.push(page);
  }
  if (judasId && Array.isArray(raw?.statements)) for (const q of raw.statements) {
    if (q && ids.includes(q.actorId) && validTrap(q.trap) && validDay(q.day)
        && !statements.some(t => t.actorId === q.actorId && t.trap === q.trap)) {
      statements.push(statement(q.actorId, q.trap, q.day, judasId));
    }
  }
  const day = raw?.eliminatedDay;
  const lost = judasId && s.players.some(p => p.id === judasId && !p.isAlive);
  const marks:JudasCase['marks']={};
  if(judasId)for(const id of ids){
    const mark=raw?.marks?.[id];
    if(validPencil(mark))marks[id]=mark;
  }
  return {judasId, ledger, statements,
    ...(Object.keys(marks).length?{marks}:{}),
    ...(lost && day && validDay(day) && day <= 3 ? {judasEliminatedEarly:true, eliminatedDay:day} : {}),
    ...(raw?.accusedId && ids.includes(raw.accusedId) ? {accusedId:raw.accusedId} : {})};
}

export function syncJudasCase(previous: SeasonState | undefined, s: SeasonState): SeasonState {
  let judas = previous && s.judas ? s.judas : readCase(s);
  const id = judas.judasId;
  if (id && !judas.eliminatedDay && s.players.some(p => p.id === id && !p.isAlive)) {
    const day = previous?.sessionId === s.sessionId && previous.finalStage==='NONE' && previous.players.some(p => p.id === id && p.isAlive)
      ? previous.day : s.mystery?.firstLoss?.id === id ? s.mystery.firstLoss.day : undefined;
    if (day && day <= 3) judas = {...judas, judasEliminatedEarly:true, eliminatedDay:day};
  }
  return openPcsDay(previous, {...s, judas}, judas);
}

/** Only observed clues flow into the deduction. No answer key, hidden roles,
 * future events or undiscovered slips are arguments to the intersection. */
export interface CaseEvidence {
  suspects: string[];
  trace?: TraceId;
  alibis: string[];
  statements: Testimony[];
}
export function observedEvidence(s: SeasonState): CaseEvidence {
  const file = s.judas, m = s.mystery;
  return {
    suspects: s.players.filter(p => !p.isHuman).map(p => p.id),
    trace: file?.judasId && m?.revisited.includes('egg_box_mirror') ? traceFor(file.judasId) : undefined,
    alibis: [...new Set([
      ...(m?.keys.includes('KEY_OIL') ? file?.ledger.flatMap(p => p.alibis)??[] : []),
      ...s.beats?.history.flatMap(r=>r.alibis)??[],
    ])],
    statements: file?.statements.map(q => ({...q})) ?? [],
  };
}

export function deduceSuspects({suspects, trace, alibis, statements}: CaseEvidence) {
  const physical = suspects.filter(id => !trace || traceFor(id) === trace);
  const accounts = suspects.filter(id => !alibis.includes(id));
  // Unasked witnesses remain possible. A '?' is a transcript, never a verdict.
  const testimony = suspects.filter(id => !statements.some(q => q.actorId === id && q.mark === ''));
  const intersection = physical.filter(id => accounts.includes(id) && testimony.includes(id));
  // A process of elimination without the actual slip is only a suspicion.
  const confirmed = trace && alibis.length && intersection.length === 1
    && statements.some(q => q.actorId === intersection[0] && q.mark === '?') ? intersection[0] : undefined;
  return {physical, accounts, testimony, intersection, confirmed};
}

export function hasTrapEvidence(s: SeasonState, trap: TrapId) {
  const m = s.mystery;
  if (!m) return false;
  switch (trap) {
    case 'A': return m.revisited.includes('egg_rule_poster');
    case 'B': return m.revisited.includes('egg_box_mirror') && m.evidence.includes('scale');
    case 'C': return m.revisited.includes('egg_wall_scratches');
  }
}

/** The formal room action supplies proximity. Only a witnessed slip gets a red mark. */
export function questionSuspect(s: SeasonState, actorId: string, trap: TrapId): SeasonState {
  const file = s.judas;
  if (!file?.judasId || !s.coldroom || s.config?.playMode === 'pure' || s.developerSkipMain || s.developerOverridePreview
      || s.phase !== 'PRE_MATCH_SOCIAL' || s.m2?.pendingNegotiationId || !Number.isInteger(s.actionPoints) || s.actionPoints < 1
      || !s.players.some(p => p.isAlive && p.isHuman) || !s.players.some(p => p.isAlive && !p.isHuman && p.id === actorId)
      || !validTrap(trap) || !hasTrapEvidence(s, trap)
      || file.statements.some(q => q.actorId === actorId && q.trap === trap)) return s;
  const reply = statement(actorId, trap, s.day, file.judasId);
  return {...s, actionPoints:s.actionPoints - 1,
    mystery:s.mystery && {...s.mystery, testimonyUnread:true},
    judas:{...file, statements:[...file.statements, reply]}};
}

/** Keep the player's accusation separate from any computed answer. */
export function accuseSuspect(s: SeasonState, actorId: string): SeasonState {
  if (!s.judas?.judasId || s.judas.accusedId || !s.coldroom || s.config?.playMode === 'pure'
      || s.developerSkipMain || s.developerOverridePreview || !s.players.some(p => p.isHuman && p.isAlive)
      || !['PRE_MATCH_SOCIAL','NIGHT_SHIFT'].includes(s.phase)
      || !s.players.some(p => p.isAlive && !p.isHuman && p.id === actorId)) return s;
  return {...s, judas:{...s.judas, accusedId:actorId}};
}
