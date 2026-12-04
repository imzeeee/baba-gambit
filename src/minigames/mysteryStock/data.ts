import type {MainGameMetadata} from '../catalog';
import type {QuickLookCard} from '../../v31/quicklookData';
import type {RulebookDefinition,LoopholeDefinition} from '../../v3/intrigue/rulebookData';
export const STOCK_RULES=[
 '4至8人，12轮。7股各以10000开盘，价格下限100；各席100000现金、单股持仓上限20份。以终场现金加持股市值排名；并列比较盘中最低总资产，高者优先，再按公开编号。',
 '各股绑定不同涨跌公式。第3、6、9轮依次公开关键字，第10轮完整公开。解锁前只能读取公开量价、自己合法取得的公式片段，不得调阅其他席的私有指令。',
 '每轮为各股填写净买卖指令：负数卖出、正数买入、0不动。收盘先卖后买，按旧价成交；现金不足自动缩量，单股持仓不得超过20，无借贷。指令在封盘前可免费修改。',
 '各席整场一次Secret，可将一股从当前轮起连续两轮的股价、买卖量与总持股封存。多人同轮指定同股不叠加，均消耗技能。隐匿期仅公开全员排名，精确总资产封存；已隐匿历史行不补录。',
 '隐匿股可用最后公开参考价拟单，但实际以封存旧价成交。本人现金与持仓仍属本人私有；不公开任何其他席的现金、指令或成交明细。允许小额试单后利用隐匿股建立头寸，获益才记破局。',
 '前9轮每轮最多烧1枚匹斯：私解指定股下一阶段公式，或直接兑换10000现金，二者共享次数。公式已完整时不能重复付费；第10轮起不收此特权费用。',
 '每轮收盘公示未隐匿股票的新价、买量、卖量、全市场持仓与排名。被隐匿股只显示封存标记。第12轮按真实终价结算顺位，隐匿仍有效时不公布精确资产额。',
] as const;
export const STOCK_QUICK:QuickLookCard={gameId:'mysteryStock',name:'神秘股市',kind:'main',goal:'十二轮，争最高资产。',steps:[{icon:'①',text:'读量价与公式片段'},{icon:'②',text:'定买卖，可隐匿一股'},{icon:'③',text:'收盘重估，继续交易'}],example:{left:'现金九万',right:'一股涨至一万二',outcome:'持一股共十万二；隐匿时仅报排名。'}};
export const STOCK_LOOPHOLE:LoopholeDefinition={id:'mysteryStock',gameId:'mysteryStock',name:'试单反推 / 隐匿建仓',clauseId:'mysteryStock:clause-5',clue:'“报价看不见，不代表不准下单。先拿小单核对旧流水。”',operation:'登记后对隐匿股买入；本轮真实资产增长才记录获益。',cost:'不修改公式，不免交易成本；限本人合法现金与持仓。'};
export const STOCK_BOOK:RulebookDefinition={gameId:'mysteryStock',name:'神秘股市',kind:'main',clauses:STOCK_RULES.map((text,i)=>({id:`mysteryStock:clause-${i+1}`,code:`条款 ${String(i+1).padStart(2,'0')}`,text,isLoopholeClause:i===4,...(i===4?{loopholeId:'mysteryStock'}:{})}))};
export const STOCK_META:MainGameMetadata={id:'mysteryStock',name:'神秘股市',title:'神秘股市',kind:'MAIN_MATCH',minPlayers:4,maxPlayers:8,initialTempChips:0,maxWinners:1,reward:'PODIUM',breachScope:'NO_ATTACK',maxRounds:12,privileges:{STOCK_FORMULA:{limit:9,perRound:true,description:'前9轮私解一股下一阶段公式，与现金路线共用次数'},STOCK_CASH:{limit:9,perRound:true,description:'前9轮兑换10000虚拟现金，与公式路线共用次数'}},quickLook:STOCK_QUICK,rules:STOCK_RULES,ruleSummary:'七股十二轮，公式分段公示；一次隐匿两轮量价，按终场资产结算。',proposalTemplates:[]};

