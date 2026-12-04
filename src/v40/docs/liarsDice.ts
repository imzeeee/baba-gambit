import type {RulebookDefinition} from '../../v3/intrigue/rulebookData';
import type {QuickLookCard} from '../../v31/quicklookData';
export const rulebook:RulebookDefinition={
  "gameId": "liarsDice",
  "name": "吹牛骰盅",
  "kind": "death",
  "clauses": [
    {
      "id": "liarsDice:clause-1",
      "code": "条款 01",
      "text": "双方各5颗私密骰子，每盅重新摇。只见自己的骰面；1点不万能，全部按纯点数统计。",
      "isLoopholeClause": false
    },
    {
      "id": "liarsDice:clause-2",
      "code": "条款 02",
      "text": "轮流叫价“全场至少X个Y点”，数量优先、点数次之，必须严格大于上次叫价，且X不能超过全场现存骰子数。",
      "isLoopholeClause": false
    },
    {
      "id": "liarsDice:clause-3",
      "code": "条款 03",
      "text": "当前行动者也可开盅质疑，双方骰面公开后统计真实同点数量；足够则质疑者输，不足则被质疑者输。",
      "isLoopholeClause": false
    },
    {
      "id": "liarsDice:clause-4",
      "code": "条款 04",
      "text": "每次输家失去1颗骰子，下盅由输家先手。先失去所有骰子者败，最多9次质疑结束。",
      "isLoopholeClause": false
    },
    {
      "id": "liarsDice:clause-5",
      "code": "条款 05",
      "text": "每盅一次烧1枚匹斯，随机偷看对手一颗尚未看过的骰子，标记实际序号；已全亮或重复使用不扣费。重摇后旧透视不作当前答案。",
      "isLoopholeClause": false
    },
    {
      "id": "liarsDice:clause-6",
      "code": "条款 06",
      "text": "双方只可依据自己的骰面、对方骰数、已合法透视与公开叫价推算，未透视的对方骰面仍须保密。",
      "isLoopholeClause": false
    }
  ]
};
export const quickLook:QuickLookCard={
  "gameId": "liarsDice",
  "name": "吹牛骰盅",
  "kind": "death",
  "goal": "叫价或质疑，保住己方骰子。",
  "steps": [
    {
      "icon": "①",
      "text": "看己方骰"
    },
    {
      "icon": "②",
      "text": "加码或开盅"
    },
    {
      "icon": "③",
      "text": "输家减骰，1点不万能"
    }
  ],
  "example": {
    "left": "叫3个6",
    "right": "实有2个6",
    "outcome": "不足3个6，质疑成功；先归零者败。"
  }
};
