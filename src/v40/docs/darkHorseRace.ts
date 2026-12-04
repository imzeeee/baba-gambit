import type {RulebookDefinition} from '../../v3/intrigue/rulebookData';
import type {QuickLookCard} from '../../v31/quicklookData';
export const rulebook:RulebookDefinition={
  "gameId": "darkHorseRace",
  "name": "暗股赛马",
  "kind": "main",
  "clauses": [
    {
      "id": "darkHorseRace:clause-1",
      "code": "条款 01",
      "text": "3–8人、四条赛道、五轮交易。所有加速／减速事件在开局封存，尚未揭晓事件保持隐藏。",
      "isLoopholeClause": false
    },
    {
      "id": "darkHorseRace:clause-2",
      "code": "条款 02",
      "text": "开局系统向每人私密发放1条赛道事件情报，系统不公开。持有者可自愿在交易期向全场转述真或假的消息；转述不改变原始事件。",
      "isLoopholeClause": true,
      "loopholeId": "darkHorseRace"
    },
    {
      "id": "darkHorseRace:clause-3",
      "code": "条款 03",
      "text": "每人每轮只可提交一笔买入／卖出／持有指令，不能同轮反复买卖；持仓不得为负，买入须有足够现金支付成交额与手续费1。",
      "isLoopholeClause": false
    },
    {
      "id": "darkHorseRace:clause-4",
      "code": "条款 04",
      "text": "按全场净买盘统一浮动成交，单轮涨跌最多±3、底价2。每人可再用0–3局内筹码推动一条赛道。",
      "isLoopholeClause": false
    },
    {
      "id": "darkHorseRace:clause-5",
      "code": "条款 05",
      "text": "阶段性揭晓身位与到期事件。终局按赛道最终名次，每股兑付14／9／5／2，加剩余现金为最终资产排名。",
      "isLoopholeClause": false
    },
    {
      "id": "darkHorseRace:clause-6",
      "code": "条款 06",
      "text": "每轮一次烧1枚匹斯，秘密窥探一条尚未公开的事件；只有自有、交换所得、购买所得或已公开的情报可进入决策。",
      "isLoopholeClause": false
    },
    {
      "id": "darkHorseRace:clause-7",
      "code": "条款 07",
      "text": "情报互换可谎报，原事件公开时追责；联手坐庄期内末轮前砸盘构成违约。公开喊单可影响对手判断，但假消息揭穿会损失信任。前二标准奖励2／1匹斯。",
      "isLoopholeClause": false
    }
  ]
};
export const quickLook:QuickLookCard={
  "gameId": "darkHorseRace",
  "name": "暗股赛马",
  "kind": "main",
  "goal": "靠股份兑付与现金争第一。",
  "steps": [
    {
      "icon": "①",
      "text": "看自有情报"
    },
    {
      "icon": "②",
      "text": "买卖一笔并推马"
    },
    {
      "icon": "③",
      "text": "揭晓推进后兑付"
    }
  ],
  "example": {
    "left": "首名2股",
    "right": "尾名2股",
    "outcome": "兑付28对4；加现金，扣交易费。"
  }
};
