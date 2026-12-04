import type {RulebookDefinition} from '../../v3/intrigue/rulebookData';
import type {QuickLookCard} from '../../v31/quicklookData';
export const rulebook:RulebookDefinition={
  "gameId": "blindAuction",
  "name": "盲注竞拍",
  "kind": "main",
  "clauses": [
    {
      "id": "blindAuction:clause-1",
      "code": "条款 01",
      "text": "3–8人进行五轮全支付暗标竞拍。标准初始30临时筹码；难度与资源词条可调整开局余额。每轮先公开争夺或避让意向，再秘密提交不超过余额的非负整数出价。",
      "isLoopholeClause": false
    },
    {
      "id": "blindAuction:clause-2",
      "code": "条款 02",
      "text": "每件盲盒真实价值为10–50整数。各人开拍前私获一条真实局部线索，只可根据自有或交换所得线索估价。所有出价均扣除，最高唯一价赢取真值积分；撞价逐档抵消，无唯一价则流拍。结算揭晓真值与中标价差，价差只供复盘、不另行加分。",
      "isLoopholeClause": false
    },
    {
      "id": "blindAuction:clause-3",
      "code": "条款 03",
      "text": "严禁参赛者在赛中互相转让局内临时筹码。本人拟价可在截止前自愿向盟友展示，展示不代替最终提交，也不保证真实。",
      "isLoopholeClause": true,
      "loopholeId": "blindAuction"
    },
    {
      "id": "blindAuction:clause-4",
      "code": "条款 04",
      "text": "赛前契约按约定的轮次与公开争夺意图核对；在有效避让协议中抢标，或针对协议生效时拒绝参拍，会记为违约并反写关系。",
      "isLoopholeClause": false
    },
    {
      "id": "blindAuction:clause-5",
      "code": "条款 05",
      "text": "每场最多两次，各烧1枚匹斯兑换10临时筹码；另可每场一次烧1枚，查看一名已提交对手本轮出价的低0–4／中5–10／高11+区间。自己出价锁定后不得改写。",
      "isLoopholeClause": false
    },
    {
      "id": "blindAuction:clause-6",
      "code": "条款 06",
      "text": "按累计积分、剩余临时筹码、编号依次排名。主赛胜者获奖励与本轮豁免，垫底进入提名，倒数第二按赛季规则判定隔离。临时筹码不带出本场。",
      "isLoopholeClause": false
    }
  ]
};
export const quickLook:QuickLookCard={
  "gameId": "blindAuction",
  "name": "盲注竞拍",
  "kind": "main",
  "goal": "看私密线索估价，唯一高标拿盲盒。",
  "steps": [
    {
      "icon": "①",
      "text": "估真值10至50"
    },
    {
      "icon": "②",
      "text": "暗标人人付费"
    },
    {
      "icon": "③",
      "text": "揭价累计积分"
    }
  ],
  "example": {
    "left": "6／6／4",
    "right": "真值30",
    "outcome": "4独得30分，赚差26；撞价相互抵消。"
  }
};
