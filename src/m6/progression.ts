import type {SeasonState} from '../types/season';

export const HONORS = [
  {id:'normal_clear',name:'完美受试者',description:'赢得任意一次常规赛季冠军',symbol:'◇'},
  {id:'true_clear',name:'打破黑箱',description:'击败终局镜像观测单元',symbol:'⌁'},
  {id:'grand_champion',name:'五日生还者',description:'赢得5日8人大赛季',symbol:'Ⅴ'},
  {id:'god_champion',name:'黑箱炼狱',description:'以赌神级铁人规则赢得赛季',symbol:'♜'},
  {id:'endless_5',name:'不熄信号',description:'无尽死斗达到5连胜',symbol:'⑤'},
  {id:'endless_10',name:'黑箱之外',description:'无尽死斗达到10连胜',symbol:'⑩'},
] as const;
export type HonorId = typeof HONORS[number]['id'];
export interface HonorRecord {unlockedAt:number;runId:string}
export interface PureStats {runs:number;wins:number;bestScore:number}
export interface ProgressState {
  pureUnlocked:boolean;
  honors:Partial<Record<HonorId,HonorRecord>>;
  pureStats:PureStats;
  pureRunIds:string[];
  bestEndlessStreak:number;
}
export const emptyProgress=():ProgressState=>({pureUnlocked:false,honors:{},pureStats:{runs:0,wins:0,bestScore:0},pureRunIds:[],bestEndlessStreak:0});
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const count=(v:unknown)=>typeof v==='number'&&Number.isFinite(v)?Math.max(0,Math.min(Number.MAX_SAFE_INTEGER,Math.floor(v))):0;
const text=(v:unknown):v is string=>typeof v==='string'&&v.length>0&&v.length<=200;
export function sanitizeProgress(value:unknown):ProgressState {
  const result=emptyProgress();if(!object(value))return result;
  result.pureUnlocked=value.pureUnlocked===true;
  if(object(value.honors))for(const {id} of HONORS){const entry=value.honors[id];if(object(entry)&&text(entry.runId)&&typeof entry.unlockedAt==='number'&&Number.isFinite(entry.unlockedAt)&&entry.unlockedAt>=0)result.honors[id]={runId:entry.runId,unlockedAt:entry.unlockedAt};}
  if(object(value.pureStats)){result.pureStats={runs:count(value.pureStats.runs),wins:count(value.pureStats.wins),bestScore:count(value.pureStats.bestScore)};result.pureStats.wins=Math.min(result.pureStats.wins,result.pureStats.runs);}
  if(Array.isArray(value.pureRunIds))result.pureRunIds=[...new Set(value.pureRunIds.filter(text))].slice(-5000);
  result.bestEndlessStreak=count(value.bestEndlessStreak);
  return result;
}
function unlock(progress:ProgressState,id:HonorId,runId:string,now:number):void {if(!progress.honors[id])progress.honors[id]={runId,unlockedAt:now};}
export function isHumanChampion(s:SeasonState):boolean {
  const human=s.players.find(p=>p.isHuman);
  return !!human&&human.isAlive&&s.championId===human.id&&s.endReason==='CHAMPION'&&(s.phase==='SEASON_END'||s.phase==='OVERRIDE');
}
/** A score is public: 100 for champion, 10 per survived regular day, plus unspent pieces. */
export function pureTournamentScore(s:SeasonState):number {
  const days=s.config?.days??3,human=s.players.find(p=>p.isHuman);
  return (isHumanChampion(s)?100:0)+Math.max(0,Math.min(days,s.day)-(s.endReason==='HUMAN_ELIMINATED'?1:0))*10+(human?.pieces.length??0);
}
export function recordSeasonProgress(before:ProgressState,s:SeasonState,now=Date.now()):ProgressState {
  if(!text(s.sessionId)||!Number.isFinite(now)||now<0)return before;
  const next=structuredClone(before);
  if(isHumanChampion(s)){
    next.pureUnlocked=true;unlock(next,'normal_clear',s.sessionId,now);
    if(s.config?.mode==='grand_5d')unlock(next,'grand_champion',s.sessionId,now);
    if(s.config?.difficulty==='god')unlock(next,'god_champion',s.sessionId,now);
    if(s.ending==='TRUE')unlock(next,'true_clear',s.sessionId,now);
  }
  if(s.config?.playMode==='pure'&&s.phase==='SEASON_END'&&!next.pureRunIds.includes(s.sessionId)){
    next.pureRunIds=[...next.pureRunIds,s.sessionId].slice(-5000);
    next.pureStats.runs=Math.min(Number.MAX_SAFE_INTEGER,next.pureStats.runs+1);
    next.pureStats.wins=Math.min(next.pureStats.runs,next.pureStats.wins+Number(isHumanChampion(s)));
    next.pureStats.bestScore=Math.max(next.pureStats.bestScore,pureTournamentScore(s));
  }
  return next;
}
export function recordEndlessProgress(before:ProgressState,runId:string,streak:number,now=Date.now()):ProgressState {
  if(!text(runId)||!Number.isSafeInteger(streak)||streak<0||!Number.isFinite(now)||now<0)return before;
  const next=structuredClone(before);next.bestEndlessStreak=Math.max(next.bestEndlessStreak,streak);
  if(streak>=5)unlock(next,'endless_5',runId,now);
  if(streak>=10)unlock(next,'endless_10',runId,now);
  return next;
}
/** Only validated legacy badges and completed champion records grant progress. No source is mutated. */
export function importLegacyProgress(before:ProgressState,meta:unknown,slots:unknown,now=Date.now()):ProgressState {
  let next=structuredClone(before);
  if(object(meta)&&object(meta.state)){
    const m=meta.state,b=m.trueEndingBadge;
    if(m.trueEndingUnlocked===true&&object(b)&&text(b.runId)&&typeof b.unlockedAt==='number'&&Number.isFinite(b.unlockedAt)&&b.unlockedAt>=0){next.pureUnlocked=true;unlock(next,'true_clear',b.runId,b.unlockedAt);unlock(next,'normal_clear',b.runId,b.unlockedAt);}
  }
  if(object(slots)&&object(slots.slots))for(const slot of Object.values(slots.slots)){
    if(!object(slot)||!object(slot.meta)||slot.meta.schemaVersion!==2||!object(slot.snapshot)||!object(slot.snapshot.season))continue;
    const s=slot.snapshot.season;
    if(!text(s.sessionId)||slot.meta.runId!==s.sessionId||typeof s.day!=='number'||!Number.isSafeInteger(s.day)||s.day<3||s.day>6||!Array.isArray(s.players)||!s.players.every(p=>object(p)&&typeof p.id==='string'&&Array.isArray(p.pieces))||!s.players.some(p=>p.isHuman===true&&p.isAlive===true&&p.id===s.championId)||s.endReason!=='CHAMPION'||!['SEASON_END','OVERRIDE'].includes(String(s.phase)))continue;
    // The full legacy slot validator remains responsible for live play; this minimal migration never loads a run.
    next=recordSeasonProgress(next,s as unknown as SeasonState,now);
  }
  return next;
}
export function getHonorFrameClass(honors:ProgressState['honors']):string {
  return honors.god_champion?'m6-frame-gold':honors.true_clear?'m6-frame-override':honors.normal_clear?'m6-frame-clear':'';
}
