import type {RulebookDefinition} from '../../v3/intrigue/rulebookData';
import type {QuickLookCard} from '../../v31/quicklookData';
export const rulebook:RulebookDefinition={
  "gameId": "dualCipher",
  "name": "双向密码战",
  "kind": "death",
  "clauses": [
    {
      "id": "dualCipher:clause-1",
      "code": "条款 01",
      "text": "双方各从六种符号设定4位不重复密码，密码只对本人可见；轮流猜测对方的4位不重复符号。",
      "isLoopholeClause": false
    },
    {
      "id": "dualCipher:clause-2",
      "code": "条款 02",
      "text": "每次反馈Bull为符号与位置均正确数量，Cow为符号正确但位置不对数量，同一符号不会重复计数。",
      "isLoopholeClause": false
    },
    {
      "id": "dualCipher:clause-3",
      "code": "条款 03",
      "text": "先手破译后，后手保留本轮一次平等追平机会；不能抢先弹出结果剥夺后手。",
      "isLoopholeClause": false
    },
    {
      "id": "dualCipher:clause-4",
      "code": "条款 04",
      "text": "同轮双方破解或八轮均未破译时，比较累计反馈排除候选数量；完全相同才公开抽取两张不重复数字决胜，不固定偏向先手。",
      "isLoopholeClause": false
    },
    {
      "id": "dualCipher:clause-5",
      "code": "条款 05",
      "text": "每场最多两次、每轮一次烧1枚匹斯，获知对方真实包含的一个尚未得知符号，不含位置。没有可揭示符号时不扣费。",
      "isLoopholeClause": false
    },
    {
      "id": "dualCipher:clause-6",
      "code": "条款 06",
      "text": "每人全局2点战术点。己方猜测前可用信号干扰暂封对方下一次提交的反馈，至其下一次提交后恢复；或诈称破译施压，对手可能识破，同轮同类动作不能重复。干扰不改变真实判定与平等追平。猜测与已开放反馈可查阅，敌方密码仍保密。",
      "isLoopholeClause": false
    }
  ]
};
export const quickLook:QuickLookCard={
  "gameId": "dualCipher",
  "name": "双向密码战",
  "kind": "death",
  "goal": "推断四位密码，两次战术打乱对手。",
  "steps": [
    {
      "icon": "①",
      "text": "设不重复密码"
    },
    {
      "icon": "②",
      "text": "猜测或干扰施压"
    },
    {
      "icon": "③",
      "text": "全对后手可追平"
    }
  ],
  "example": {
    "left": "信号受扰",
    "right": "下轮恢复",
    "outcome": "反馈暂封一轮；四位全对照常判破译。"
  }
};
