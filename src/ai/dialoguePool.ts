import type { Player } from '../types/game';
import type { SocialDecision } from '../types/social';

const ACCEPT: Record<string, string> = {
  'lin-mo': '这份合作有正期望。我同意，按约定办。',
  'lu-xiao': '行，这一手我跟你。别先眨眼。',
  'su-wan': '当然。把后背交给我吧。',
  'chen-yu': '契约成立。请记住，你我承担同等义务。',
  'xia-zhi': '好啊，看看我们能改变谁的选择。',
};
const REFUSE: Record<string, string> = {
  'lin-mo': '风险大于收益。拒绝。',
  'lu-xiao': '这点筹码，还不够让我点头。',
  'su-wan': '很动人的提议，可惜时机不对。',
  'chen-yu': '我无法承诺这件事，因此拒绝签约。',
  'xia-zhi': '你越想让我同意，我越好奇另一种可能。',
};

/** DECEIVE intentionally shares the same visible line as ACCEPT. */
export function socialReply(player: Pick<Player, 'id' | 'name'>, decision: SocialDecision): string {
  return `${player.name}：“${decision === 'REFUSE' ? REFUSE[player.id] ?? '这次我拒绝。' : ACCEPT[player.id] ?? '合作成立。'}”`;
}
