import type { PersonalityVector, Player } from '../types/game';
import { shuffle, type RandomSource } from '../utils/rng';
import {getFoodPreset,FOOD_PROTAGONIST} from '../story/foodRoster';

export interface ContestantPreset {
  id: string;
  name: string;
  codename: string;
  roleTitle: string;
  archetype: string;
  accent: string;
  avatarSeed: string;
  personality: PersonalityVector;
  isHuman: boolean;
  debtLabel?: string;
  profileStages?: {surface: string; weakness: string; relic: string};
}

export const CONTESTANT_PRESETS: readonly ContestantPreset[] = [
  { id: 'human', name: '你', codename: '06', roleTitle: '未知变量', archetype: '未知变量', accent: '#2ec4b6', avatarSeed: 'subject-06', isHuman: true, personality: { logic: 0.7, risk: 0.5, loyalty: 0.5, vengeance: 0.3 } },
  { id: 'lin-mo', name: '林默', codename: '01', roleTitle: '量化交易员', archetype: '精算师', accent: '#81b8dc', avatarSeed: 'lin-mo-actuary', isHuman: false, personality: { logic: 0.92, risk: 0.22, loyalty: 0.65, vengeance: 0.30 } },
  { id: 'lu-xiao', name: '陆骁', codename: '02', roleTitle: '地下德扑手', archetype: '疯赌徒', accent: '#e06f60', avatarSeed: 'lu-xiao-gambler', isHuman: false, personality: { logic: 0.42, risk: 0.88, loyalty: 0.45, vengeance: 0.50 } },
  { id: 'su-wan', name: '苏晚', codename: '03', roleTitle: '危机公关总监', archetype: '阴谋家', accent: '#bb98df', avatarSeed: 'su-wan-strategist', isHuman: false, personality: { logic: 0.76, risk: 0.55, loyalty: 0.20, vengeance: 0.88 } },
  { id: 'chen-yu', name: '陈屿', codename: '04', roleTitle: '辩护律师', archetype: '守序者', accent: '#84c49b', avatarSeed: 'chen-yu-lawyer', isHuman: false, personality: { logic: 0.80, risk: 0.35, loyalty: 0.90, vengeance: 0.65 } },
  { id: 'xia-zhi', name: '夏栀', codename: '05', roleTitle: '行为心理学者', archetype: '搅局者', accent: '#deb76b', avatarSeed: 'xia-zhi-observer', isHuman: false, personality: { logic: 0.65, risk: 0.72, loyalty: 0.50, vengeance: 0.40 } },
];

/** M1 adds the data and portrait variants only; later profile-unlock conversations are not implemented here. */
export const V2_CONTESTANT_PRESETS: readonly ContestantPreset[] = [
  { ...CONTESTANT_PRESETS[0]!, roleTitle: '前外科医生', archetype: '债务受试者', avatarSeed: 'v2-chen-mo-doctor',
    debtLabel: '陈默 · 女儿的手术借款', personality: {logic: 0.84, risk: 0.2, loyalty: 0.95, vengeance: 0.45},
    profileStages: {surface: '停职医生，为女儿筹集手术费用而签署豁免协议。', weakness: '害怕失去唯一能救人的机会，资源枯竭时倾向保守。', relic: '磨损的手术排班卡，背面留着未完成的预约。'} },
  { ...CONTESTANT_PRESETS[1]!, name: '林晚', roleTitle: '破产量化精算师', archetype: '冷静套利者', avatarSeed: 'v2-lin-wan-quant',
    debtLabel: '杠杆爆仓 · 高利贷追偿', personality: {logic: 0.97, risk: 0.25, loyalty: 0.22, vengeance: 0.3},
    profileStages: {surface: '爆仓后被债权人送入实验，仍习惯以期望值计算每个承诺。', weakness: '一旦收益转负，关系也会被列入可抛售资产。', relic: '被冻结的交易终端截图，角落有一行手写检修代码。'} },
  { ...CONTESTANT_PRESETS[2]!, name: '老K', roleTitle: '地下牌局老千', archetype: '高压诈唬者', avatarSeed: 'v2-old-k-cardsharp',
    debtLabel: '替弟偿赌债 · 连带担保',
    profileStages: {surface: '把弟弟的赌债记在自己名下，熟悉一切见不得光的牌桌。', weakness: '残局喜欢夸大筹码实力，越焦虑越不愿示弱。', relic: '一张折过四次的旧欠条，签名处已经磨白。'} },
  { ...CONTESTANT_PRESETS[3]!, name: '白露', roleTitle: '失势公关顾问', archetype: '利益掮客', avatarSeed: 'v2-bai-lu-pr',
    debtLabel: '封口费债务 · 档案回购',
    profileStages: {surface: '曾替财团管理舆论，如今必须买回自己的负面档案。', weakness: '擅长建立关系，却把忠诚视作可再次议价的合同。', relic: '一枚无效的访客证，照片中的笑容与监控里不同。'} },
  { ...CONTESTANT_PRESETS[4]!, name: '陆沉', roleTitle: '退伍安保主管', archetype: '沉默守约者', avatarSeed: 'v2-lu-chen-security',
    debtLabel: '事故赔偿金 · 家属追偿',
    profileStages: {surface: '一次安保事故的赔偿耗尽全部积蓄，习惯把承诺说得很少。', weakness: '重诺且记仇，被背叛后可能放弃更安全的收益。', relic: '被刮掉公司标志的工牌，边缘有整齐的刻痕。'} },
  { ...CONTESTANT_PRESETS[5]!, name: '苏晴', roleTitle: '调查记者', archetype: '证据搜集者', avatarSeed: 'v2-su-qing-reporter',
    debtLabel: '调查经费欠款 · 寻找兄长', personality: {logic: 0.88, risk: 0.4, loyalty: 0.6, vengeance: 0.9},
    profileStages: {surface: '借调查经费进入地下清债计划，寻找上届失踪的兄长。', weakness: '无法容忍假情报，报复有时比自保更急切。', relic: '录音笔里只剩一段监控红灯的电流声。'} },
  { id: 'zhou-mingyuan', name: '周明远', codename: '07', roleTitle: '破产包工头', archetype: '义气赌徒', accent: '#a28b74',
    avatarSeed: 'v2-zhou-mingyuan-contractor', isHuman: false, personality: {logic: 0.52, risk: 0.79, loyalty: 0.75, vengeance: 0.6},
    debtLabel: '工程欠薪 · 抵押房产',
    profileStages: {surface: '工程款断裂后自行承担工人工资，房产已进入执行程序。', weakness: '看重义气，也容易被激将推向过高风险。', relic: '一本写满姓名与欠薪数字的账册，没有一笔给自己。'} },
  { id: 'gu-an', name: '顾安', codename: '08', roleTitle: '休学竞赛生', archetype: '紧张推理者', accent: '#8cabb5',
    avatarSeed: 'v2-gu-an-student', isHuman: false, personality: {logic: 0.98, risk: 0.5, loyalty: 0.62, vengeance: 0.4},
    debtLabel: '家族担保债 · 被迫休学',
    profileStages: {surface: '为偿还家族连带担保债休学，对数字比对人更有把握。', weakness: '擅长独立推理，却会被多人政治压力打乱节奏。', relic: '一张未寄出的复学申请，夹在公式笔记中。'} },
];

export function getContestantPresentation(id: string): { accent: string; archetype: string } {
  const food=getFoodPreset(id);
  if(food)return {accent:food.accent,archetype:food.archetype};
  if(id==='human')return {accent:FOOD_PROTAGONIST.accent,archetype:FOOD_PROTAGONIST.archetype};
  const preset = CONTESTANT_PRESETS.find((entry) => entry.id === id) ?? V2_CONTESTANT_PRESETS.find((entry) => entry.id === id);
  return { accent: preset?.accent ?? '#2ec4b6', archetype: preset?.archetype ?? '参赛者' };
}

export function createV2SeasonPlayers(count: 6 | 8, rng: RandomSource): Player[] {
  const human = V2_CONTESTANT_PRESETS.find((preset) => preset.isHuman)!;
  const npcs = V2_CONTESTANT_PRESETS.filter((preset) => !preset.isHuman);
  const selected = count === 8 ? [human, ...npcs] : [human, ...shuffle(npcs, rng).slice(0, 5)];
  return selected.map((preset) => ({
    id: preset.id, name: preset.name, codename: preset.codename, roleTitle: preset.roleTitle,
    isHuman: preset.isHuman, isAlive: true, hasImmunity: false, isDetained: false,
    pieces: [], tempChips: 0, emotion: 'calm', isTilted: false,
    personality: {...preset.personality}, memory: {observedPlayerBluffs: 0, observedPlayerBetrayals: 0, trustTowardPlayer: 0, grudgeByTarget: {}},
    avatarSeed: preset.avatarSeed, debtLabel: preset.debtLabel,
    profileStages: preset.profileStages ? {...preset.profileStages} : undefined,
  }));
}

/** Every restart receives fresh inventories, personality objects, memories and relationship maps. */
export function createSeasonPlayers(): Player[] {
  return CONTESTANT_PRESETS.map((preset) => ({
    id: preset.id,
    name: preset.name,
    codename: preset.codename,
    roleTitle: preset.roleTitle,
    isHuman: preset.isHuman,
    isAlive: true,
    hasImmunity: false,
    isDetained: false,
    pieces: [],
    tempChips: 0,
    emotion: 'calm',
    isTilted: false,
    personality: { ...preset.personality },
    memory: {
      observedPlayerBluffs: 0,
      observedPlayerBetrayals: 0,
      trustTowardPlayer: 0,
      grudgeByTarget: {},
    },
    avatarSeed: preset.avatarSeed,
  }));
}
