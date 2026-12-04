import type {RulebookDefinition} from '../../v3/intrigue/rulebookData';
import type {QuickLookCard} from '../../v31/quicklookData';
export const rulebook:RulebookDefinition={
  "gameId": "goldenMean",
  "name": "黄金均数",
  "kind": "main",
  "clauses": [
    {
      "id": "goldenMean:clause-1",
      "code": "条款 01",
      "text": "3–8人标准五轮，每人秘密提交0–100整数。目标为所有有效提交的平均值×0.8，距离使用整数比例比较，避免浮点误判。",
      "isLoopholeClause": false
    },
    {
      "id": "goldenMean:clause-2",
      "code": "条款 02",
      "text": "第1轮允许撞数；第2轮起相同数字全部无效。无效数字仍参与平均值计算，但不能赢分；全员无效则全部0分。",
      "isLoopholeClause": false
    },
    {
      "id": "goldenMean:clause-3",
      "code": "条款 03",
      "text": "最近有效数字者各得1分；第3轮起精确命中目标改得2分，同距者并列得分。",
      "isLoopholeClause": false
    },
    {
      "id": "goldenMean:clause-4",
      "code": "条款 04",
      "text": "两人工具局第4轮起，0对100时由100胜出；正常3–8人主赛不会额外因积分淘汰参赛者。",
      "isLoopholeClause": false
    },
    {
      "id": "goldenMean:clause-5",
      "code": "条款 05",
      "text": "每场最多两次、每轮一次烧1枚匹斯，查看一个已封存对手数字的低0–33／中34–66／高67–100区间，再提交自己的最终数字一次。区间不等于具体值。",
      "isLoopholeClause": false
    },
    {
      "id": "goldenMean:clause-6",
      "code": "条款 06",
      "text": "高位锚定与防撞分流依契约期限、角色与真实报数核验。按累计分、编号排名，标准前二奖励2／1匹斯；词条另行挂载。",
      "isLoopholeClause": false
    }
  ]
};
export const quickLook:QuickLookCard={
  "gameId": "goldenMean",
  "name": "黄金均数",
  "kind": "main",
  "goal": "报数最接近均值八成得分。",
  "steps": [
    {
      "icon": "①",
      "text": "看历轮目标"
    },
    {
      "icon": "②",
      "text": "暗报0至100"
    },
    {
      "icon": "③",
      "text": "算均值判最近"
    }
  ],
  "example": {
    "left": "10／20／30",
    "right": "目标16",
    "outcome": "20最近，得分；后续撞数会失效。"
  }
};
