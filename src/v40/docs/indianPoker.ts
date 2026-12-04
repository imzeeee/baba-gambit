import type {RulebookDefinition} from '../../v3/intrigue/rulebookData';
import type {QuickLookCard} from '../../v31/quicklookData';
export const rulebook:RulebookDefinition={
  "gameId": "indianPoker",
  "name": "印第安扑克",
  "kind": "death",
  "clauses": [
    {
      "id": "indianPoker:clause-1",
      "code": "条款 01",
      "text": "双方各有独立1–10牌组，每人标准20临时筹码。只能看到对手当前牌，自己的牌暗扣；每局双方底注1。",
      "isLoopholeClause": false
    },
    {
      "id": "indianPoker:clause-2",
      "code": "条款 02",
      "text": "轮流过牌、跟注、加注或弃牌。每次加注1–5，不能超过双方可匹配余额，每局最多4次加注。",
      "isLoopholeClause": false
    },
    {
      "id": "indianPoker:clause-3",
      "code": "条款 03",
      "text": "无人弃牌时翻开两牌，大者收池，同点退回各自下注；弃牌者输掉已下注部分。",
      "isLoopholeClause": false
    },
    {
      "id": "indianPoker:clause-4",
      "code": "条款 04",
      "text": "持有10号牌却弃牌，除常规输注外还要额外向对手转移最多3筹码；余额不足时仅转移实际剩余，不得负债。",
      "isLoopholeClause": false
    },
    {
      "id": "indianPoker:clause-5",
      "code": "条款 05",
      "text": "每轮一次烧1枚匹斯，秘密检测自己当前牌的奇偶或1–5／6–10区间。线索不直接给出具体点数。",
      "isLoopholeClause": false
    },
    {
      "id": "indianPoker:clause-6",
      "code": "条款 06",
      "text": "八局或一方筹码归零后收束，按筹码与既有公开加赛规则分胜负。只可依据对方明牌、公开回收记录与下注推算，自己的暗牌始终背向本人。",
      "isLoopholeClause": false
    }
  ]
};
export const quickLook:QuickLookCard={
  "gameId": "indianPoker",
  "name": "印第安扑克",
  "kind": "death",
  "goal": "只看敌牌下注，八局后筹码多者胜。",
  "steps": [
    {
      "icon": "①",
      "text": "看明牌"
    },
    {
      "icon": "②",
      "text": "下注或弃牌"
    },
    {
      "icon": "③",
      "text": "亮牌结算"
    }
  ],
  "example": {
    "left": "弃10",
    "right": "额外−3",
    "outcome": "持10弃牌，最多另赔3筹码；已下注照输。"
  }
};
