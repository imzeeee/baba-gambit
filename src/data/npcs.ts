import type { PersonalityVector, Player } from '../types/game';

interface ContestantPreset {
  id: string;
  name: string;
  codename: string;
  roleTitle: string;
  archetype: string;
  accent: string;
  avatarSeed: string;
  personality: PersonalityVector;
  isHuman: boolean;
}

export const CONTESTANT_PRESETS: readonly ContestantPreset[] = [
  { id: 'human', name: '你', codename: '06', roleTitle: '未知变量', archetype: '未知变量', accent: '#2ec4b6', avatarSeed: 'subject-06', isHuman: true, personality: { logic: 0.7, risk: 0.5, loyalty: 0.5, vengeance: 0.3 } },
  { id: 'lin-mo', name: '林默', codename: '01', roleTitle: '量化交易员', archetype: '精算师', accent: '#81b8dc', avatarSeed: 'lin-mo-actuary', isHuman: false, personality: { logic: 0.92, risk: 0.22, loyalty: 0.65, vengeance: 0.30 } },
  { id: 'lu-xiao', name: '陆骁', codename: '02', roleTitle: '地下德扑手', archetype: '疯赌徒', accent: '#e06f60', avatarSeed: 'lu-xiao-gambler', isHuman: false, personality: { logic: 0.42, risk: 0.88, loyalty: 0.45, vengeance: 0.50 } },
  { id: 'su-wan', name: '苏晚', codename: '03', roleTitle: '危机公关总监', archetype: '阴谋家', accent: '#bb98df', avatarSeed: 'su-wan-strategist', isHuman: false, personality: { logic: 0.76, risk: 0.55, loyalty: 0.20, vengeance: 0.88 } },
  { id: 'chen-yu', name: '陈屿', codename: '04', roleTitle: '辩护律师', archetype: '守序者', accent: '#84c49b', avatarSeed: 'chen-yu-lawyer', isHuman: false, personality: { logic: 0.80, risk: 0.35, loyalty: 0.90, vengeance: 0.65 } },
  { id: 'xia-zhi', name: '夏栀', codename: '05', roleTitle: '行为心理学者', archetype: '搅局者', accent: '#deb76b', avatarSeed: 'xia-zhi-observer', isHuman: false, personality: { logic: 0.65, risk: 0.72, loyalty: 0.50, vengeance: 0.40 } },
];

export function getContestantPresentation(id: string): { accent: string; archetype: string } {
  const preset = CONTESTANT_PRESETS.find((entry) => entry.id === id);
  return { accent: preset?.accent ?? '#2ec4b6', archetype: preset?.archetype ?? '参赛者' };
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
