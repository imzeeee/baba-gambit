import type {MainGameMetadata} from '../catalog';
import type {QuickLookCard} from '../../v31/quicklookData';
import type {RulebookDefinition,LoopholeDefinition} from '../../v3/intrigue/rulebookData';
export const HIT_RULES=[
 '4至8人各30筹，最多8轮，剩1有效席或本人筹码归零提前结束。底注第1/2轮1、第3/4轮2、第5/6轮3、第7/8轮5，不足底注全压；全压仍有本轮已付底池参与权，次轮才退席。',
 '每轮35牌重洗：7一张、6两张、5三张、4四张、3五张、2六张、1七张、−1七张。掷5至12等概率八面骰定上限，每席发3牌、自选1张亮面，另2张暗扣。',
 '先一段下注，再要停循环，最后第二段下注摊牌。可过牌／跟差额／加注／弃牌，每段最多2次加注；总注以上场最小有效余额封顶，不设边池，零余额席仅过牌保留底池资格。',
 '未弃者轮流HIT明抽一张，或STAY本轮永久停牌。总和暂超限仍可搏−1，不按暗手提前判爆；全员停牌或35牌抽空才转第二段下注。',
 '摊牌总和严格大于上限才爆牌。未爆者总和最大者胜，同和比手牌张数多者；仍全同或全员爆牌，未弃者精确平分。筹码用约分数精确记账，不做四舍五入，不凭空增减。',
 '只余一席未弃直接收池，其他人只看已公开的面牌，赢家未摊暗牌不翻开。次轮有筹席继续；终局存活筹码多者先、再按公开号，退席只影响本场，不改变赛季存活名单。',
 '要停阶段本人行动时每轮一次烧1匹斯，只读牌库顶属于负牌−1／小牌1至3／大牌4至7。下一人抽牌后旧读数失效；重复、禁烧、无币或错窗口不收费。',
 '允许已超限时搏−1减分并用多张牌破平。登记后本人真抽到−1且未爆赢池才记破局；AI只读自手、公开消耗与合法区间，不看牌库顺序或敌方两暗牌。',
] as const;
export const HIT_QUICK:QuickLookCard={gameId:'hitStay',name:'要牌/停牌',kind:'main',goal:'贴近骰子上限，赢走底池。',steps:[{icon:'①',text:'三牌选一明，先下注'},{icon:'②',text:'要牌明抽，停牌锁手'},{icon:'③',text:'再下注摊牌，爆者败'}],example:{left:'上限10，手牌11',right:'再抽−1变10',outcome:'未爆大者赢；同和比张数。'}};
export const HIT_LOOPHOLE:LoopholeDefinition={id:'hitStay',gameId:'hitStay',name:'负牌压边反杀',clauseId:'hitStay:clause-8',clue:'“超了也不算现在输。那七张负牌，不是白放进去的。”',operation:'要牌前登记，真实抽到−1并在未爆状态赢得本轮底池。',cost:'要牌可能继续超限，所有下注仍不可退。'};
export const HIT_BOOK:RulebookDefinition={gameId:'hitStay',name:'要牌/停牌',kind:'main',clauses:HIT_RULES.map((text,i)=>({id:`hitStay:clause-${i+1}`,code:`条款 ${i+1}`,text,isLoopholeClause:i===7,...(i===7?{loopholeId:'hitStay'}:{})}))};
export const HIT_META:MainGameMetadata={id:'hitStay',name:'要牌/停牌',title:'要牌/停牌',kind:'MAIN_MATCH',minPlayers:4,maxPlayers:8,initialTempChips:30,maxWinners:1,reward:'PODIUM',breachScope:'NO_ATTACK',maxRounds:8,privileges:{HIT_TOP:{limit:8,perRound:true,description:'要停阶段每轮一次，读顶牌负/小/大区间'}},quickLook:HIT_QUICK,rules:HIT_RULES,ruleSummary:'八轮35阶梯牌，三张择一明，骰限5至12；两段下注，要停间搏负牌压边。',proposalTemplates:[]};

