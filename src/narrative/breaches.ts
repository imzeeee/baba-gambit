import type {SeasonState} from '../types/season';

/** What this run actually proved, including the receipt being filed now. */
export function provenBreaches(s:SeasonState):string[]{
  const m=s.mystery;
  if(!m)return [];
  const known:string[]=[];
  if(m.revisited.includes('egg_rule_poster'))known.push('coarse');
  if(m.keys.includes('KEY_PRICE')&&m.revisited.includes('egg_torn_menu'))known.push('price');
  if(m.elderConfessed)known.push('elder');
  if(s.beats?.history.some(h=>h.id==='E18')||
      m.revisited.includes('egg_damp_soil')&&(m.revisited.includes('egg_box_mirror')||m.evidence.includes('scale'))){
    known.push('swap');
  }
  return known;
}
