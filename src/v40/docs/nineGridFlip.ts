import type {RulebookDefinition} from '../../v3/intrigue/rulebookData';
import type {QuickLookCard} from '../../v31/quicklookData';
export const rulebook:RulebookDefinition={
  "gameId": "nineGridFlip",
  "name": "九宫翻色棋",
  "kind": "death",
  "clauses": [
    {
      "id": "nineGridFlip:clause-1",
      "code": "条款 01",
      "text": "3×3棋盘，双方各5张上／右／下／左数值1–9的卡，每方初始总预算100点，在开局发放；未打出的对方手牌暗扣。",
      "isLoopholeClause": false
    },
    {
      "id": "nineGridFlip:clause-2",
      "code": "条款 02",
      "text": "双方轮流选自己一张牌放入空格，不能移动、覆盖或重复使用已打出的牌。",
      "isLoopholeClause": false
    },
    {
      "id": "nineGridFlip:clause-3",
      "code": "条款 03",
      "text": "落子后逐边比较接触的敌方卡牌，自己的对应边严格大于敌方接触边，才把那一张翻为己色；相等不翻。",
      "isLoopholeClause": false
    },
    {
      "id": "nineGridFlip:clause-4",
      "code": "条款 04",
      "text": "翻色不产生连锁。9格填满后按棋盘归属数量决胜，奇数格数不出现平局；剩余未打手牌不计入比分。",
      "isLoopholeClause": false
    },
    {
      "id": "nineGridFlip:clause-5",
      "code": "条款 05",
      "text": "每局最多两次、每己方回合一次烧1枚匹斯，持续展示对方剩余暗牌中四向总值最高的未亮一张；全亮时不扣费。",
      "isLoopholeClause": false
    },
    {
      "id": "nineGridFlip:clause-6",
      "code": "条款 06",
      "text": "当前棋盘、己方手牌、公开消耗与合法亮牌均可查阅；对方剩余暗牌在正式打出前不得查看。最终淘汰战利品由赛季统一结算。",
      "isLoopholeClause": false
    }
  ]
};
export const quickLook:QuickLookCard={
  "gameId": "nineGridFlip",
  "name": "九宫翻色棋",
  "kind": "death",
  "goal": "九格染成己色，多占一格就能赢。",
  "steps": [
    {
      "icon": "①",
      "text": "选四向数值牌"
    },
    {
      "icon": "②",
      "text": "落入空格"
    },
    {
      "icon": "③",
      "text": "比边翻色"
    }
  ],
  "example": {
    "left": "接边8",
    "right": "接边6",
    "outcome": "8翻6，数值相同不翻；九格填满占5格即胜。"
  }
};
