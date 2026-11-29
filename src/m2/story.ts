import { V2_CONTESTANT_PRESETS } from '../data/npcs';
import type { EmotionState, Player } from '../types/game';
import type { SeasonState } from '../types/season';
import type { M2State } from './types';

export type StoryKind = 'opening' | 'elimination' | 'betrayal' | 'encounter';
export interface StoryLine {
  speakerId: string; speakerName: string; avatarSeed: string; accent: string;
  emotion: EmotionState; text: string;
}
export interface StoryEvent { id: string; kind: StoryKind; title: string; lines: StoryLine[] }
const KINDS: readonly StoryKind[] = ['opening', 'elimination', 'betrayal', 'encounter'];
const EMOTIONS: readonly EmotionState[] = ['calm', 'smirk', 'sweat', 'tilt'];
const textWithin = (value: unknown, length: number): value is string => typeof value === 'string' && value.length > 0 && value.length <= length;

/** Save readers can validate a dialogue without importing a React component or hidden AI state. */
export function sanitizeStoryEvent(value: unknown): StoryEvent | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const event = value as Record<string, unknown>;
  if (!textWithin(event.id, 400) || !KINDS.includes(event.kind as StoryKind) || !textWithin(event.title, 120)
    || !Array.isArray(event.lines) || event.lines.length < 3 || event.lines.length > 5) return null;
  const lines: StoryLine[] = [];
  for (const item of event.lines) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
    const line = item as Record<string, unknown>;
    if (!textWithin(line.speakerId, 100) || !textWithin(line.speakerName, 80) || !textWithin(line.avatarSeed, 200)
      || !textWithin(line.text, 800) || !EMOTIONS.includes(line.emotion as EmotionState)
      || typeof line.accent !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(line.accent)) return null;
    lines.push({speakerId: line.speakerId, speakerName: line.speakerName, avatarSeed: line.avatarSeed, accent: line.accent,
      text: line.text, emotion: line.emotion as EmotionState});
  }
  return {id: event.id, kind: event.kind as StoryKind, title: event.title, lines};
}

function line(state: SeasonState, speakerId: string, text: string, emotion: EmotionState = 'calm'): StoryLine {
  const player = state.players.find((entry) => entry.id === speakerId);
  const preset = V2_CONTESTANT_PRESETS.find((entry) => entry.id === speakerId);
  return {speakerId, speakerName: player ? player.isHuman ? '你 · 陈默' : player.name : '清算广播',
    avatarSeed: player?.avatarSeed ?? 'black-box-announcer', accent: preset?.accent ?? '#83929b', emotion, text};
}

export function createOpeningStory(state: SeasonState): StoryEvent {
  const humanId = state.players.find((entry) => entry.isHuman)?.id ?? 'human';
  return {id: `${state.sessionId}:story:opening`, kind: 'opening', title: '入场记录 / 债务豁免协议', lines: [
    line(state, humanId, '最后一份手术通知没有签名。费用栏的数字，比我余下的人生还长。', 'sweat'),
    line(state, 'system', '债务人陈默。你已自愿签署《黑箱豁免协议》。从现在起，外部追偿暂时冻结。'),
    line(state, 'system', `本届共 ${state.players.length} 名参赛者。胜者获得债务清零与新身份；其余账户执行资产清算。`),
    line(state, humanId, '他们把人写成账户，把承诺标成价格。我只需要拿到女儿的下一次预约。', 'calm'),
    line(state, 'system', '匹斯余额：零。请前往规则大厅，认识与你分担这笔代价的人。'),
  ]};
}

const DEPARTURE: Record<string, string> = {
  human: '预约卡还在口袋里。请别把那张纸也算进抵押物。',
  'lin-mo': '模型没错。我只是忘了把自己的命算作有限资产。',
  'lu-xiao': '欠条上是我的名字。别再去找我弟弟。',
  'su-wan': '访客证已经作废了。最后一次，让我自己选择离场的表情。',
  'chen-yu': '这笔账记清楚。留在这里的人，别把承诺也赔进去。',
  'xia-zhi': '录音笔别关。如果听见一个和我相似的声音，替我问他的名字。',
  'zhou-mingyuan': '账册第一页都是工人的名字。先还他们，剩下的再说。',
  'gu-an': '我算出了每种解法。唯独没算出该相信谁。',
};
const ENCOUNTER: Record<string, string> = {
  human: '手术台上不能迟疑。在这里，我却每一步都得先想代价。',
  'lin-mo': '数据墙的数字一直在变。奇怪的是，追债那一列从不减少。',
  'lu-xiao': '烟不是给我的。以前等我弟弟收摊，总会多带一根。',
  'su-wan': '我替很多人写过体面的说辞。轮到自己，一句也用不上。',
  'chen-yu': '警报响之前，总有两秒安静。我习惯在那两秒里清点人数。',
  'xia-zhi': '别对着监控念自己的真名。有人听见过，却再没回来。',
  'zhou-mingyuan': '这张桌子够八个人吃饭。到最后，空椅子恐怕比人多。',
  'gu-an': '我在纸上推了整夜。可他们出手之前，根本不看纸。',
};

export function createEncounterStory(state: SeasonState, npcId: string, occasion: 'night' | 'room' = 'night'): StoryEvent | null {
  const npc = state.players.find((entry) => entry.id === npcId && !entry.isHuman && entry.isAlive);
  const human = state.players.find((entry) => entry.isHuman && entry.isAlive);
  if (!npc || !human) return null;
  return {id: `${state.sessionId}:story:encounter:${occasion}:${state.day}:${npc.id}`, kind: 'encounter',
    title: occasion === 'night' ? '熄灯之后 / 偶遇' : '作息之外 / 异常接触', lines: [
      line(state, npc.id, ENCOUNTER[npc.id] ?? '今晚谁都没睡。只是有人不愿意承认。', 'sweat'),
      line(state, human.id, '你还在等外面的人？', 'calm'),
      line(state, npc.id, npc.personality.loyalty >= 0.7 ? '在等。所以明天说好的事，我会记住。' : '在等。但这里的承诺，只能活到下一次开价。', npc.personality.loyalty >= 0.7 ? 'calm' : 'smirk'),
    ]};
}

function betrayalStory(previous: SeasonState, next: SeasonState, contractId: string, members: string[]): StoryEvent {
  const ranked = members.map((id) => {
    const otherId = members.find((entry) => entry !== id)!;
    return {id, harm: (previous.relationships[id]?.[otherId]?.trust ?? 0) - (next.relationships[id]?.[otherId]?.trust ?? 0)
      + (next.relationships[id]?.[otherId]?.grudge ?? 0) - (previous.relationships[id]?.[otherId]?.grudge ?? 0)};
  }).sort((a, b) => b.harm - a.harm);
  const victimId = ranked[0]!.id, betrayerId = members.find((entry) => entry !== victimId)!;
  return {id: `${next.sessionId}:story:betrayal:${contractId}`, kind: 'betrayal', title: '承诺失效 / 已发生的背刺', lines: [
    line(next, victimId, '你刚才答应过我。那句话在这里，一枚匹斯都不值吗？', 'tilt'),
    line(next, betrayerId, '记住这次选择吧。这张桌子不会替任何人付账。', 'sweat'),
    line(next, victimId, '我会记住。不是记在合同上。', 'calm'),
  ]};
}

/** Only completed/public events qualify; an AI's future betrayal plan never produces dialogue. */
export function deriveStoryEvents(previous: SeasonState | null, next: SeasonState): StoryEvent[] {
  if (!previous || previous.sessionId !== next.sessionId) return next.day === 1 && next.phase === 'PRE_MATCH_SOCIAL' ? [createOpeningStory(next)] : [];
  const events: StoryEvent[] = [];
  const human = next.players.find((entry) => entry.isHuman);
  for (const contract of next.contracts) if (contract.isBroken && contract.members.includes(human?.id ?? '')
    && previous.contracts.some((entry) => entry.id === contract.id && !entry.isBroken)) {
    events.push(betrayalStory(previous, next, contract.id, contract.members));
  }
  const result = next.lastDuelResult;
  if (result && next.settledDuelIds.includes(next.duelId) && !previous.settledDuelIds.includes(next.duelId)) {
    const loser = next.players.find((entry) => entry.id === result.loserId), winner = next.players.find((entry) => entry.id === result.winnerIds[0]);
    if (loser && winner && !loser.isAlive) events.push({id: `${next.sessionId}:story:elimination:${next.duelId}`, kind: 'elimination',
      title: '清算时刻 / 最后一件随身物品', lines: [
        line(next, loser.id, DEPARTURE[loser.id] ?? '把我的名字留下。别只记得那笔债。', 'sweat'),
        line(next, winner.id, winner.personality.loyalty >= 0.7 ? '我记住了。还有你刚才没有说完的那句话。' : '我会活到外面。至于那之后，还不能答应你。', 'calm'),
        line(next, 'system', `账户 ${loser.codename} 停止计息。剩余匹斯转移完毕。请幸存者离开清算台。`),
      ]});
  }
  if (next.phase === 'NIGHT_SHIFT' && previous.phase !== 'NIGHT_SHIFT' && human?.isAlive) {
    const npc = next.players.filter((entry) => !entry.isHuman && entry.isAlive).sort((a, b) =>
      (next.relationships[b.id]?.[human.id]?.trust ?? 0) - (next.relationships[a.id]?.[human.id]?.trust ?? 0)
      || a.codename.localeCompare(b.codename))[0];
    const event = npc && createEncounterStory(next, npc.id);
    if (event) events.push(event);
  } else {
    const before = (previous as SeasonState & {m2?: M2State}).m2, after = (next as SeasonState & {m2?: M2State}).m2;
    if (next.phase === 'PRE_MATCH_SOCIAL' && after?.currentRoomId && before?.currentRoomId !== after.currentRoomId) {
      const npc = next.players.find((entry: Player) => !entry.isHuman && entry.isAlive && after.locations[entry.id] === after.currentRoomId && after.anomalies[entry.id]);
      const event = npc && createEncounterStory(next, npc.id, 'room');
      if (event) events.push(event);
    }
  }
  return events;
}
