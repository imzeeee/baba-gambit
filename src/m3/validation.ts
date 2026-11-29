import type {Player} from '../types/game';

export const record = (value:unknown):value is Record<string,unknown> => Boolean(value) && typeof value==='object' && !Array.isArray(value);
const validPersonality=(value:unknown)=>record(value)&&['logic','risk','loyalty','vengeance'].every(k=>typeof value[k]==='number'&&Number.isFinite(value[k])&&Number(value[k])>=0&&Number(value[k])<=1);
export function validM3Players(value:unknown, count:number|[number,number], expected?:readonly Player[]):value is Player[] {
  if(!Array.isArray(value)||!(typeof count==='number'?value.length===count:value.length>=count[0]&&value.length<=count[1]))return false;
  if(!value.every(p=>record(p)&&typeof p.id==='string'&&typeof p.name==='string'&&typeof p.codename==='string'&&typeof p.avatarSeed==='string'
    &&typeof p.isHuman==='boolean'&&['calm','smirk','sweat','tilt'].includes(String(p.emotion))&&validPersonality(p.personality)
    &&Array.isArray(p.pieces)&&p.pieces.every(c=>record(c)&&typeof c.id==='string'&&['NONE','A','B','C','D'].includes(String(c.glyphId)))))return false;
  return new Set(value.map(p=>p.id)).size===value.length&&(!expected||expected.length===value.length&&expected.every(p=>value.some(q=>p.id===q.id)));
}
