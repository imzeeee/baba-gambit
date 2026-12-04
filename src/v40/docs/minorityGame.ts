import type {RulebookDefinition} from '../../v3/intrigue/rulebookData';
import type {QuickLookCard} from '../../v31/quicklookData';
export const rulebook:RulebookDefinition={
  "gameId": "minorityGame",
  "name": "少数决",
  "kind": "main",
  "clauses": [
    {
      "id": "minorityGame:clause-1",
      "code": "条款 01",
      "text": "每轮每名有效参赛者必须在A／B阵营匿名选择其一；先公开表态，再封存选票。可事先约定反向分流与胜者平分实际奖励，匿名投票规则照常生效。",
      "isLoopholeClause": true,
      "loopholeId": "minorityGame"
    },
    {
      "id": "minorityGame:clause-2",
      "code": "条款 02",
      "text": "全员进行五轮积分赛，中途无人出局。每轮A／B各有2–4分的不同赔率，开投前公示；暗投时可选择1x或2x信心倍率。少数方按赔率×倍率加分，多数方按倍率扣分。",
      "isLoopholeClause": false
    },
    {
      "id": "minorityGame:clause-3",
      "code": "条款 03",
      "text": "平票或空边时全员按各自倍率扣分，不重投；公开总票数与累计分，但不公开个体暗票、他人信心倍率与未揭晓结果。五轮总分、现有匹斯、编号依次排名。",
      "isLoopholeClause": false
    },
    {
      "id": "minorityGame:clause-4",
      "code": "条款 04",
      "text": "每场可烧1枚匹斯投放一次指定A或B的匿名幽灵票；仅改变票数，不能让完全没有真实成员的一侧成为赢家。",
      "isLoopholeClause": false
    },
    {
      "id": "minorityGame:clause-5",
      "code": "条款 05",
      "text": "同投、分流和定向误导契约只在约定轮次内生效；实际投票与已核实违约由清算席据实登记，未公开的选票不得交给其他参赛者。",
      "isLoopholeClause": false
    },
    {
      "id": "minorityGame:clause-6",
      "code": "条款 06",
      "text": "每轮2点操盘行动力，可直接投票；交叉分流可保底分红，买票成交锁定指定阵营且拒绝退费，公开造势可能动摇他人或被识破。对冲只分摊实际奖励，不改变赔率、倍率或平票边界。",
      "isLoopholeClause": false
    }
  ]
};
export const quickLook:QuickLookCard={
  "gameId": "minorityGame",
  "name": "少数决",
  "kind": "main",
  "goal": "五轮积分，赔率不同，少数才加分。",
  "steps": [
    {
      "icon": "①",
      "text": "操盘或跳过"
    },
    {
      "icon": "②",
      "text": "选A/B与1x/2x"
    },
    {
      "icon": "③",
      "text": "按赔率计分"
    }
  ],
  "example": {
    "left": "A两人赔率2",
    "right": "B三人",
    "outcome": "A选2x得4分；B或平票选2x扣2分。"
  }
};
