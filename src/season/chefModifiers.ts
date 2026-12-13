import type {DifficultyLevel, SeasonConfig} from '../v2/types';
import type {Player} from '../types/game';

export const CHEF_MODIFIER_IDS = ['overexposed','double_grudge','tight_pantry','master_chef_ai','iron_stakes'] as const;
export type ChefModifierId = typeof CHEF_MODIFIER_IDS[number];
export const CHEF_MODIFIERS: readonly {id:ChefModifierId;name:string;description:string}[] = [
  {id:'overexposed',name:'顶灯过曝',description:'开局以 Stage 1 顶灯与高压配乐启动，全员恐慌的正向增长乘以 1.35；剧情进度照常。'},
  {id:'double_grudge',name:'全员记仇',description:'NPC 仇恨的正向增长翻倍，正向信任恢复减半；原有上下限保持。'},
  {id:'tight_pantry',name:'缩水冷链',description:'NO.09 每场可收紧的开局筹码或资源减少约 25%，保留安全下限；固定棋盘、牌库及规则必需资源保持。'},
  {id:'master_chef_ai',name:'特级评委',description:'所有 NPC 使用赌神级零窥牌决策，淘汰赛抽选略偏向高博弈烈度项目；基础难度与存档权限保持。'},
  {id:'iron_stakes',name:'猛火重注',description:'主赛匹斯奖励和淘汰赛收缴所得、悬赏乘以 1.5 后向下取整；不改变局内积分、赌注成本或淘汰归零规则。'},
];
export function readChefModifiers(value:unknown):ChefModifierId[]{
  return Array.isArray(value)?CHEF_MODIFIER_IDS.filter(id=>value.includes(id)):[];
}
export function validChefModifiers(value:unknown):boolean {
  return value===undefined||Array.isArray(value)&&new Set(value).size===value.length&&value.every(id=>CHEF_MODIFIER_IDS.includes(id));
}
type ChefInput = Pick<SeasonConfig,'chefModifiers'>|readonly ChefModifierId[]|undefined;
export function hasChefModifier(input:ChefInput,id:ChefModifierId):boolean {
  return (Array.isArray(input)?input:(input as Pick<SeasonConfig,'chefModifiers'>|undefined)?.chefModifiers)?.includes(id)??false;
}
export function chefPresentationStage(config:ChefInput,actualStage:0|1|2):0|1|2 {
  return hasChefModifier(config,'overexposed')&&actualStage===0?1:actualStage;
}
export function chefAiDifficulty(config:Pick<SeasonConfig,'difficulty'|'chefModifiers'>|undefined):DifficultyLevel {
  return hasChefModifier(config,'master_chef_ai')?'god':config?.difficulty??'pro';
}
/** Bounded, deterministic integer settlement; costs and engine scores are never rewritten. */
export function chefStakeAmount(value:number,config:ChefInput):number {
  if(!hasChefModifier(config,'iron_stakes'))return value;
  if(!Number.isFinite(value))return 0;
  return Math.min(1_000_000,Math.max(0,Math.floor(value*1.5)));
}
export function chefPositiveDelta(before:number,after:number,multiplier:number,min=0,max=100):number {
  return Math.max(min,Math.min(max,before+(after>before?(after-before)*multiplier:after-before)));
}
/** This weighting reads project identity only, never an opponent's cards or intended action. */
export const CHEF_INTENSE_DEATH_GAMES = ['buckshotRoulette','choiceHoldem','liarsDeck','airPoker','pointRoulette','roulette24','hitStay','choicePoker','onePoker','eCard'] as const;

/** Apply before antes and precomputed plans. Fixed game pieces and decks never use this adapter. */
export function chefInitialResource(actor:Pick<Player,'isHuman'|'chefModifiers'>|undefined,base:number,safetyFloor=2):number {
  if(!actor?.isHuman||!hasChefModifier(actor.chefModifiers,'tight_pantry'))return base;
  return Math.min(base,Math.max(safetyFloor,Math.floor(base*.75)));
}
export function chefResourceMap(players:readonly Player[],base:number,safetyFloor=2,alreadyPaid=0):Record<string,number> {
  return Object.fromEntries(players.map(p=>[p.id,chefInitialResource(p,base,safetyFloor)-alreadyPaid]));
}
export function chefChallengeSession(config:SeasonConfig,fallback:string):string {
  if(!config.seedCodeImported)return fallback;
  const mask=CHEF_MODIFIER_IDS.reduce((n,id,i)=>n+(hasChefModifier(config,id)?1<<i:0),0);
  return `challenge-${config.rngSeed}-${config.mode}-${config.difficulty}-${mask}-${config.modifierMode??'legacy'}-${Number(config.ruleModifiers===true)}`;
}
