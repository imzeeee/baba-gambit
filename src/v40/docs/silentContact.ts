import type {RulebookDefinition} from '../../v3/intrigue/rulebookData';
import type {QuickLookCard} from '../../v31/quicklookData';
export const rulebook:RulebookDefinition={
  "gameId": "silentContact",
  "name": "潜伏接触",
  "kind": "main",
  "clauses": [
    {
      "id": "silentContact:clause-1",
      "code": "条款 01",
      "text": "3–8人五轮：3–6人初始1名载体、7–8人初始2名，在开局秘密指定。每轮可发起邀约、回应来邀或主动独处，每人最多配对一次。",
      "isLoopholeClause": false
    },
    {
      "id": "silentContact:clause-2",
      "code": "条款 02",
      "text": "双方明确接受后建立接触，各得3分。奇数人数或未配成对者轮空，不等同主动独处；接受来邀会替换自己的外邀。",
      "isLoopholeClause": false
    },
    {
      "id": "silentContact:clause-3",
      "code": "条款 03",
      "text": "每次接触后的状态变化仅在接触双方之间秘密生效，新感染者在本人下一轮获知变化。邀约可公开点名，拒绝可被公开观察，但拒绝不等于感染证据。",
      "isLoopholeClause": true,
      "loopholeId": "silentContact"
    },
    {
      "id": "silentContact:clause-4",
      "code": "条款 04",
      "text": "只要接触一方已感染，另一方会被秘密传播。其他人只能根据公开接触链和合法检测推断，不能免费读取未确认身份。",
      "isLoopholeClause": false
    },
    {
      "id": "silentContact:clause-5",
      "code": "条款 05",
      "text": "连续主动独处从第2次起每轮扣1分，终局全场接触不足2次再扣2分；普通轮空不受独处罚。",
      "isLoopholeClause": false
    },
    {
      "id": "silentContact:clause-6",
      "code": "条款 06",
      "text": "每轮一次烧1枚匹斯，秘密检测上轮接触者或本轮拟邀约对象的当前状态；旧检测会过期，不保证后续健康。",
      "isLoopholeClause": false
    },
    {
      "id": "silentContact:clause-7",
      "code": "条款 07",
      "text": "终局健康者优先并按分排序；全员感染时初始载体优先，再按积分＋每次传播2分排序。最后按编号打破并列，前二标准奖励2／1匹斯。",
      "isLoopholeClause": false
    },
    {
      "id": "silentContact:clause-8",
      "code": "条款 08",
      "text": "互保不要求三人同轮互触，合法轮空不违约；明知自身带毒仍接触互保盟友属于重度背刺。公开点名只制造行为压力，不会修改真实身份。",
      "isLoopholeClause": false
    }
  ]
};
export const quickLook:QuickLookCard={
  "gameId": "silentContact",
  "name": "潜伏接触",
  "kind": "main",
  "goal": "争接触积分，优先保住健康。",
  "steps": [
    {
      "icon": "①",
      "text": "邀约或独处"
    },
    {
      "icon": "②",
      "text": "同意才接触"
    },
    {
      "icon": "③",
      "text": "得分，状态后知"
    }
  ],
  "example": {
    "left": "健康6分",
    "right": "感染9分",
    "outcome": "有健康者时，健康排在前；拒绝不等于感染。"
  }
};
