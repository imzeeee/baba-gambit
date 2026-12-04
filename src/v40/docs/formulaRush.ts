import type {RulebookDefinition} from '../../v3/intrigue/rulebookData';
import type {QuickLookCard} from '../../v31/quicklookData';
export const rulebook:RulebookDefinition={
  "gameId": "formulaRush",
  "name": "公式竞逐",
  "kind": "main",
  "clauses": [
    {
      "id": "formulaRush:clause-1",
      "code": "条款 01",
      "text": "3–8人五轮。每轮发放目标整数、基础数字与符号明牌，另各持1张暗扣终极底牌，仅本人可见；公共池包含数字及四则运算符。",
      "isLoopholeClause": false
    },
    {
      "id": "formulaRush:clause-2",
      "code": "条款 02",
      "text": "公共池按轮换编号进行三轮蛇形轮抽，每次取1张且立即移出可选池，不能重复争取已拿走的牌。可放弃本轮下一次抽选，将该名额顺延到下一轮优先领取2张符号；随后正常轮抽照常进行。",
      "isLoopholeClause": true,
      "loopholeId": "formulaRush"
    },
    {
      "id": "formulaRush:clause-3",
      "code": "条款 03",
      "text": "只可用自己拥有的牌组成算式，每张牌按持有次数使用，至多4个数字。遵循乘除优先，禁止非法字符、非法语法与除以零；算式栏会即时显示核算结果。",
      "isLoopholeClause": false
    },
    {
      "id": "formulaRush:clause-4",
      "code": "条款 04",
      "text": "精准命中目标得15分，其余按距离越近得分越高；累计分、编号依次排名。标准前二奖励2／1匹斯。",
      "isLoopholeClause": false
    },
    {
      "id": "formulaRush:clause-5",
      "code": "条款 05",
      "text": "每轮一次烧1枚真实匹斯，可重抽一张手牌符号或将＋／－、×／÷互换；重复、非法或支付失败不生效。",
      "isLoopholeClause": false
    },
    {
      "id": "formulaRush:clause-6",
      "code": "条款 06",
      "text": "互补协议按本人实际选到的保留符号核对，抢盟友保留牌属于违约；联合封锁要求在轮到自己且目标符号仍可取时真实参与。所有人的底牌及封存算式在本轮结算前不向他人开放，封盘后同步揭晓。",
      "isLoopholeClause": false
    },
    {
      "id": "formulaRush:clause-7",
      "code": "条款 07",
      "text": "顺延必须在本轮尚未取得普通公共牌时声明，不能用于最后一轮。预留顺位不创造额外匹斯或数字手牌。",
      "isLoopholeClause": false
    }
  ]
};
export const quickLook:QuickLookCard={
  "gameId": "formulaRush",
  "name": "公式竞逐",
  "kind": "main",
  "goal": "抢公共牌卡位，用暗扣底牌逼近目标。",
  "steps": [
    {
      "icon": "①",
      "text": "轮流抢牌"
    },
    {
      "icon": "②",
      "text": "明牌拼式加底牌"
    },
    {
      "icon": "③",
      "text": "封盘同步揭晓"
    }
  ],
  "example": {
    "left": "6×4＝24",
    "right": "目标24",
    "outcome": "精确命中得15分；先抢走×，对手无法再取。"
  }
};
