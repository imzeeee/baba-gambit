import type {SeasonState} from '../types/season';
import {deriveRngSeed,createTrackedRng} from '../v2/random';
export function mountM3Modifier(s:SeasonState):SeasonState {
  if(!s.config?.ruleModifiers)return s;
  const main=s.phase==='MAIN_MATCH',gameId=main?s.mainSchedule?.[s.day-1]:s.deathGameId;
  if(!(main?['commonsPlunder','goldenMean']:['indianPoker','dualCipher']).includes(gameId??''))return {...s,activeModifier:undefined};
  const rng=createTrackedRng(deriveRngSeed(s.rngSeed??1,`modifier-${main?'main-'+s.day:'death-'+s.duelId}`));
  const roll=rng.next();
  return {...s,activeModifier:roll<.35?undefined:main&&roll>.7?{id:'last-double',name:'末轮双倍',description:'仅最后一个主赛回合所得分数翻倍。',appliesTo:'main',doubleFinalRound:true}
    :{id:'no-burn',name:'禁止烧匹斯',description:'本场不能支付匹斯购买特权。',appliesTo:'both',disablePieceBurn:true}};
}
