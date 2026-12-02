import type {MatchModifier,MainMatchInitContext,DeathMatchInitContext} from '../v2/pluginTypes';
import type {DifficultyLevel} from '../v2/types';
import {createTrackedRng,deriveRngSeed} from '../v2/random';

export type ModifierKind='main'|'death';
export interface RuleModifier extends MatchModifier {compatibleGameIds:readonly string[]}
const MAIN=['blindAuction','minorityGame','commonsPlunder','goldenMean','darkHorseRace','silentContact','formulaRush'];
const DEATH=['blackAndWhite','indianPoker','dualCipher','limitedRps','liarsDice','twelveShogi','nineGridFlip'];
const CHIPS=['blindAuction','formulaRush','darkHorseRace','indianPoker','limitedRps'];
const SCORING=['commonsPlunder','goldenMean'];
const FINAL_POINTS=[...SCORING,'uniqueMinimum','lifetimeAuction'];

/** Rules own explicit allowlists. New plugins must opt in instead of inheriting an unsafe effect. */
export class RuleModifierRegistry {
  private entries=new Map<string,RuleModifier>();
  register(rule:RuleModifier):void {
    if(!rule.id||this.entries.has(rule.id))throw new Error('词条ID为空或重复。');
    if(!['main','death','both'].includes(rule.appliesTo)||!rule.compatibleGameIds.length||new Set(rule.compatibleGameIds).size!==rule.compatibleGameIds.length)throw new Error('词条必须声明适用类型与唯一游戏集合。');
    if(rule.resourceMultiplier!==undefined&&(!Number.isFinite(rule.resourceMultiplier)||rule.resourceMultiplier<=0||rule.compatibleGameIds.some(id=>!CHIPS.includes(id))))throw new Error('局内筹码词条只能挂载筹码类游戏。');
    if(rule.roundLimit!==undefined&&(!Number.isInteger(rule.roundLimit)||rule.roundLimit<1||rule.compatibleGameIds.some(id=>!SCORING.includes(id))))throw new Error('缩轮词条仅适用支持缩轮的积分游戏。');
    if(rule.hideMidStats&&rule.compatibleGameIds.some(id=>!SCORING.includes(id)))throw new Error('迷雾词条仅适用支持私密中盘统计的游戏。');
    if(rule.doubleFinalRound&&rule.compatibleGameIds.some(id=>!FINAL_POINTS.includes(id)))throw new Error('末轮积分词条只能挂载积分游戏。');
    if(rule.rewardMultiplier!==undefined&&(!Number.isFinite(rule.rewardMultiplier)||rule.rewardMultiplier<1))throw new Error('奖励倍率无效。');
    if(rule.winnerBonus!==undefined&&(!Number.isInteger(rule.winnerBonus)||rule.winnerBonus<0))throw new Error('悬赏奖励无效。');
    this.entries.set(rule.id,Object.freeze({...rule,compatibleGameIds:Object.freeze([...rule.compatibleGameIds])}));
  }
  extendCompatibility(id:string,gameIds:readonly string[]):void {
    const previous=this.entries.get(id);if(!previous)throw new Error('词条未登记。');
    const next={...previous,compatibleGameIds:[...new Set([...previous.compatibleGameIds,...gameIds])]};
    const checked=new RuleModifierRegistry();checked.register(next);this.entries.set(id,checked.get(id)!);
  }
  get(id:string):RuleModifier|undefined{return this.entries.get(id);}
  list():RuleModifier[]{return [...this.entries.values()];}
  compatible(gameId:string,kind:ModifierKind):RuleModifier[]{return this.list().filter(rule=>(rule.appliesTo==='both'||rule.appliesTo===kind)&&rule.compatibleGameIds.includes(gameId));}
}
export const ruleModifierRegistry=new RuleModifierRegistry();
const rules:RuleModifier[]=[
  {id:'no-burn',name:'裸装博弈',description:'本场禁止烧匹斯购买任何局内特权；现有匹斯保留。',appliesTo:'both',compatibleGameIds:[...MAIN,...DEATH],disablePieceBurn:true},
  {id:'high-stakes',name:'高压奖池',description:'本轮主赛最终发放的匹斯奖励翻倍；积分规则保持原值。',appliesTo:'main',compatibleGameIds:MAIN,rewardMultiplier:2},
  {id:'tight-resources',name:'资源紧缩',description:'双方／全员初始临时筹码减半并向下取整，底注照常扣除。',appliesTo:'both',compatibleGameIds:CHIPS,resourceMultiplier:.5},
  {id:'generous-resources',name:'弹药补给',description:'双方／全员初始临时筹码增至150%并向下取整，底注照常扣除。',appliesTo:'both',compatibleGameIds:CHIPS,resourceMultiplier:1.5},
  {id:'fog',name:'盲盘迷雾',description:'中盘不显示累计积分与逐轮得分，双方AI也不能读取；仅保留公开选项，终场完整揭晓。',appliesTo:'main',compatibleGameIds:SCORING,hideMidStats:true},
  {id:'lightning',name:'闪电赛制',description:'本场仅进行3轮，按三轮累计分决出排名；进阶规则仍随轮次生效。',appliesTo:'main',compatibleGameIds:SCORING,roundLimit:3},
  {id:'last-double',name:'末轮双倍',description:'仅最后一个主赛回合所得分数翻倍。',appliesTo:'main',compatibleGameIds:SCORING,doubleFinalRound:true},
  {id:'bounty',name:'悬赏猎杀',description:'本场每名胜者在原有奖励或淘汰战利品之外额外获得1枚匹斯。',appliesTo:'both',compatibleGameIds:[...MAIN,...DEATH],winnerBonus:1},
];
rules.forEach(rule=>ruleModifierRegistry.register(rule));
export const listModifiers=():RuleModifier[]=>ruleModifierRegistry.list();
export const getModifier=(id:string):RuleModifier|undefined=>ruleModifierRegistry.get(id);
export const listCompatibleModifiers=(gameId:string,kind:ModifierKind):RuleModifier[]=>ruleModifierRegistry.compatible(gameId,kind);
export function isCompatibleModifier(gameId:string,kind:ModifierKind,modifier:MatchModifier|undefined):boolean {
  if(!modifier)return true;
  return listCompatibleModifiers(gameId,kind).some(rule=>rule.id===modifier.id);
}
/** Separate derived stream: previews, reloads and candidate order never advance the match's deal RNG. */
export function drawModifier(gameId:string,kind:ModifierKind,difficulty:DifficultyLevel,seed:number,token:string,enabled=difficulty!=='rookie'):RuleModifier|undefined {
  if(!enabled)return undefined;
  const pool=listCompatibleModifiers(gameId,kind).filter(rule=>difficulty!=='rookie'||['bounty','generous-resources'].includes(rule.id)),rng=createTrackedRng(deriveRngSeed(seed,`m6-modifier:${kind}:${token}:${gameId}`));
  if(!pool.length||rng.next()<.25)return undefined;
  return pool[Math.floor(rng.next()*pool.length)];
}
export function modifierInitialResource(base:number,modifier?:MatchModifier):number {
  return Math.max(2,Math.min(100,Math.floor(base*(modifier?.resourceMultiplier??1))));
}
export function modifierRoundLimit(base:number,modifier?:MatchModifier):number{return Math.min(base,modifier?.roundLimit??base);}
export function modifierRewardMultiplier(modifier?:MatchModifier):number{return modifier?.rewardMultiplier??1;}
export function modifierWinnerBonus(modifier?:MatchModifier):number{return modifier?.winnerBonus??0;}
/** Host calls once inside its idempotent settlement; never mutate raw plugin facts or a previous reward ledger. */
export function applyModifierRewards(baseAmounts:Record<string,number>,winnerIds:readonly string[],modifier?:MatchModifier):Record<string,number>{
  const amounts=Object.fromEntries(Object.entries(baseAmounts).map(([id,value])=>[id,Math.floor(value*modifierRewardMultiplier(modifier))]));
  for(const id of new Set(winnerIds))amounts[id]=(amounts[id]??0)+modifierWinnerBonus(modifier);
  return amounts;
}
export function mountMainModifier(gameId:string,ctx:MainMatchInitContext,modifier:MatchModifier):MainMatchInitContext {
  if(!isCompatibleModifier(gameId,'main',modifier))throw new Error('该主赛不兼容此词条。');return {...ctx,modifier:{...getModifier(modifier.id)!}};
}
export function mountDeathModifier(gameId:string,ctx:DeathMatchInitContext,modifier:MatchModifier):DeathMatchInitContext {
  if(!isCompatibleModifier(gameId,'death',modifier))throw new Error('该淘汰赛不兼容此词条。');return {...ctx,modifier:{...getModifier(modifier.id)!}};
}

/** New game compatibility becomes visible together with its playable registrations. */
export function enableV34M2ModifierSupport():void {
  for(const id of ['no-burn','high-stakes','bounty','last-double'])ruleModifierRegistry.extendCompatibility(id,['uniqueMinimum','lifetimeAuction']);
}

/** Fixed money/round budgets stay intact; only matching reward and burn rules opt in. */
export function enableV34M3ModifierSupport():void {
  for(const id of ['no-burn','high-stakes','bounty'])ruleModifierRegistry.extendCompatibility(id,['auditLedger','smuggling']);
}

/** The new duels keep their fixed resources and board geometry. */
export function enableV34M4ModifierSupport():void {for(const id of ['no-burn','bounty'])ruleModifierRegistry.extendCompatibility(id,['sniperPoker','siegeBlockade','unknownLaw']);}
