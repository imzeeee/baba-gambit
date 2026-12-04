import type {RulebookDefinition} from '../../v3/intrigue/rulebookData';
import type {QuickLookCard} from '../../v31/quicklookData';
export const rulebook:RulebookDefinition={
  "gameId": "commonsPlunder",
  "name": "公地掠夺",
  "kind": "main",
  "clauses": [
    {
      "id": "commonsPlunder:clause-1",
      "code": "条款 01",
      "text": "3–8人标准六轮同步暗选独耕、共筑或掠夺；独耕稳定取得2分。",
      "isLoopholeClause": false
    },
    {
      "id": "commonsPlunder:clause-2",
      "code": "条款 02",
      "text": "有n名共筑者时公共池为n×4＋⌊n²／2⌋，由共筑者整数平分，余数按编号依次补齐。",
      "isLoopholeClause": false
    },
    {
      "id": "commonsPlunder:clause-3",
      "code": "条款 03",
      "text": "只有一名掠夺者时，拿走所有未受保护的共筑份额；被战术保护锁定的份额仍归其主人。",
      "isLoopholeClause": false
    },
    {
      "id": "commonsPlunder:clause-4",
      "code": "条款 04",
      "text": "单轮选择掠夺的人数达到或超过2人时，所有掠夺者本轮收益归零，共筑者保留其收益。规则不禁止出资雇佣另一人选择掠夺，雇佣费须为现有匹斯。",
      "isLoopholeClause": true,
      "loopholeId": "commonsPlunder"
    },
    {
      "id": "commonsPlunder:clause-5",
      "code": "条款 05",
      "text": "每场最多两次、每轮一次烧1枚匹斯，为本人本轮共筑份额上锁；非共筑选择不产生额外收入。重复或非法支付不扣费。",
      "isLoopholeClause": false
    },
    {
      "id": "commonsPlunder:clause-6",
      "code": "条款 06",
      "text": "共筑与诱敌契约按实际选择核对，签共筑而改选掠夺构成背刺。中盘迷雾只遮分数，不遮已公开的选择。",
      "isLoopholeClause": false
    },
    {
      "id": "commonsPlunder:clause-7",
      "code": "条款 07",
      "text": "按累计分、编号排名，前两名标准奖励2／1匹斯，第一名获豁免，末名进入提名。积分缩轮及末轮翻倍按本场词条执行。",
      "isLoopholeClause": false
    }
  ]
};
export const quickLook:QuickLookCard={
  "gameId": "commonsPlunder",
  "name": "公地掠夺",
  "kind": "main",
  "goal": "选准独耕、共筑或掠夺，累计积分。",
  "steps": [
    {
      "icon": "①",
      "text": "看公开旧账"
    },
    {
      "icon": "②",
      "text": "暗选一项"
    },
    {
      "icon": "③",
      "text": "揭晓计分"
    }
  ],
  "example": {
    "left": "1人掠夺",
    "right": "2人掠夺",
    "outcome": "单人拿未保护收益；多人掠夺各得0分。"
  }
};
