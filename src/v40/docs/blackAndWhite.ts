import type {RulebookDefinition} from '../../v3/intrigue/rulebookData';
import type {QuickLookCard} from '../../v31/quicklookData';
export const rulebook:RulebookDefinition={
  "gameId": "blackAndWhite",
  "name": "黑与白",
  "kind": "death",
  "clauses": [
    {
      "id": "blackAndWhite:clause-1",
      "code": "条款 01",
      "text": "1v1各持0–8九张牌，偶数白、奇数黑。每张只可使用一次，双方轮换先后手。",
      "isLoopholeClause": false
    },
    {
      "id": "blackAndWhite:clause-2",
      "code": "条款 02",
      "text": "先手扣牌后，后手仅能看到颜色，不得看到点数。双方均锁定后比较大小，大者得1分、平局不加分。",
      "isLoopholeClause": false
    },
    {
      "id": "blackAndWhite:clause-3",
      "code": "条款 03",
      "text": "先到5分者获胜；九轮结束比分领先者胜。完全同分使用独立抽牌加赛，平局继续，不沿用已消耗手牌。",
      "isLoopholeClause": false
    },
    {
      "id": "blackAndWhite:clause-4",
      "code": "条款 04",
      "text": "每人每局一次，在己方出牌前烧1枚匹斯：对方已扣牌时窥视该牌点数，否则得知对方剩余最大牌。已扣牌／结束等非法阶段或余额不足时禁用，不重复扣费。",
      "isLoopholeClause": false
    },
    {
      "id": "blackAndWhite:clause-5",
      "code": "条款 05",
      "text": "公开履历保留已发生的颜色、比分与合法所得线索；对手未公开的牌点不因仪表盘或读心免费开放。",
      "isLoopholeClause": false
    },
    {
      "id": "blackAndWhite:clause-6",
      "code": "条款 06",
      "text": "败者淘汰，全部剩余匹斯转给胜者；赛季奖励与悬赏另由幂等账本结算。终局覆写战的当回合指令仅在对应规则栏另列。",
      "isLoopholeClause": false
    }
  ]
};
export const quickLook:QuickLookCard={
  "gameId": "blackAndWhite",
  "name": "黑与白",
  "kind": "death",
  "goal": "各持0至8，先到5分或九轮领先者胜。",
  "steps": [
    {
      "icon": "①",
      "text": "先手暗扣牌"
    },
    {
      "icon": "②",
      "text": "后手看颜色"
    },
    {
      "icon": "③",
      "text": "亮牌，大数得分"
    }
  ],
  "example": {
    "left": "8",
    "right": "3",
    "outcome": "8胜3得1分；平手不加，每张仅用一次。"
  }
};
