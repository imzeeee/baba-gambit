import type {RulebookDefinition} from '../../v3/intrigue/rulebookData';
import type {QuickLookCard} from '../../v31/quicklookData';
export const rulebook:RulebookDefinition={
  "gameId": "limitedRps",
  "name": "限定卡片猜拳",
  "kind": "death",
  "clauses": [
    {
      "id": "limitedRps:clause-1",
      "code": "条款 01",
      "text": "双方各持石头／剪刀／布各3张，共9张与标准20临时筹码。双方先暗扣一张，再进行下注。",
      "isLoopholeClause": false
    },
    {
      "id": "limitedRps:clause-2",
      "code": "条款 02",
      "text": "底注1，可跟注、加注1–5或弃牌；每轮最多4次加注，不能超过双方可匹配的余额。",
      "isLoopholeClause": false
    },
    {
      "id": "limitedRps:clause-3",
      "code": "条款 03",
      "text": "同时翻牌后按石头胜剪刀、剪刀胜布、布胜石头结算；同花色平局，退还各自下注，不滚入下一轮。",
      "isLoopholeClause": false
    },
    {
      "id": "limitedRps:clause-4",
      "code": "条款 04",
      "text": "弃牌仍消耗并公开本轮双方牌面，胜者收池。历史出牌与剩余总量公开，押注期间，双方均不得获知对手当前暗扣的牌面。",
      "isLoopholeClause": false
    },
    {
      "id": "limitedRps:clause-5",
      "code": "条款 05",
      "text": "每轮一次烧1枚匹斯，在对手扣牌前封锁其一种花色；若该花色已耗尽或对手只剩该花色，则非法且不扣费。",
      "isLoopholeClause": false
    },
    {
      "id": "limitedRps:clause-6",
      "code": "条款 06",
      "text": "九轮或一方筹码归零后结束；筹码相同则公开无放回抽牌加赛，保证分出胜负。",
      "isLoopholeClause": false
    }
  ]
};
export const quickLook:QuickLookCard={
  "gameId": "limitedRps",
  "name": "限定卡片猜拳",
  "kind": "death",
  "goal": "记已出牌，用有限石剪布争筹码。",
  "steps": [
    {
      "icon": "①",
      "text": "暗扣一张"
    },
    {
      "icon": "②",
      "text": "下注或弃牌"
    },
    {
      "icon": "③",
      "text": "亮牌收底池"
    }
  ],
  "example": {
    "left": "石头",
    "right": "剪刀",
    "outcome": "石头胜剪刀；平手退注，弃牌也耗牌。"
  }
};
