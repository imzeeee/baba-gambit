import type {RulebookDefinition} from '../../v3/intrigue/rulebookData';
import type {QuickLookCard} from '../../v31/quicklookData';
export const rulebook:RulebookDefinition={
  "gameId": "twelveShogi",
  "name": "十二将棋",
  "kind": "death",
  "clauses": [
    {
      "id": "twelveShogi:clause-1",
      "code": "条款 01",
      "text": "3×4棋盘轮流行动。将走周围8方向一格，车走上下左右一格，相走四斜角一格，兵走己方正前方一格。",
      "isLoopholeClause": false
    },
    {
      "id": "twelveShogi:clause-2",
      "code": "条款 02",
      "text": "兵进入敌方底线自动升侯，侯走前后左右与前方两斜角共6方向一格；不可走出棋盘、占据己方格或主动送将。",
      "isLoopholeClause": false
    },
    {
      "id": "twelveShogi:clause-3",
      "code": "条款 03",
      "text": "吃掉敌棋后收入俘虏区，侯还原为兵。己方回合可把俘虏打入任意合法空格，仍需满足不送将。",
      "isLoopholeClause": false
    },
    {
      "id": "twelveShogi:clause-4",
      "code": "条款 04",
      "text": "吃掉敌将立即获胜；将安全进入敌方底线且对方下一手无法立即吃将，构成Try立即获胜。危险底线不算Try。",
      "isLoopholeClause": false
    },
    {
      "id": "twelveShogi:clause-5",
      "code": "条款 05",
      "text": "无合法动作判负；第三次重复局面或80手按公开物力与将的推进度裁决，同分用本局开局预定的优先方。",
      "isLoopholeClause": false
    },
    {
      "id": "twelveShogi:clause-6",
      "code": "条款 06",
      "text": "每局一次、己方回合且尚未终局时，可烧1枚匹斯重演至自己上次落子前；已花匹斯与悔棋次数不回滚。",
      "isLoopholeClause": false
    },
    {
      "id": "twelveShogi:clause-7",
      "code": "条款 07",
      "text": "棋盘与双方俘虏均公开，走子、打入与安全突入按当前盘面核对；并列裁决的优先方在开局确定。",
      "isLoopholeClause": false
    }
  ]
};
export const quickLook:QuickLookCard={
  "gameId": "twelveShogi",
  "name": "十二将棋",
  "kind": "death",
  "goal": "吃敌将或安全突入底线，即刻获胜。",
  "steps": [
    {
      "icon": "①",
      "text": "选棋子或俘虏"
    },
    {
      "icon": "②",
      "text": "走子或打入"
    },
    {
      "icon": "③",
      "text": "核对胜负"
    }
  ],
  "example": {
    "left": "将抵底线",
    "right": "敌方吃不到",
    "outcome": "下一手吃不到才算安全；兵到底线升侯。"
  }
};
