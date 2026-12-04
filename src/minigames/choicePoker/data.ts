import type {DeathGameMetadata} from '../catalog';
import type {QuickLookCard} from '../../v31/quicklookData';
import type {RulebookDefinition,LoopholeDefinition} from '../../v3/intrigue/rulebookData';
export const CHOICE_RULES=[
 '两人各50筹，最多6手或一方筹码归零终裁。每手底注2，不足以余额全压；先手交替。标准52张加一个Joker，种子洗牌，每席5暗牌。',
 '双方各一次换牌窗口，勾0至5张弃置，按牌库顺序补足相同张数。换牌数公开，弃牌面与未抽牌不公开；换完才进竞价。',
 '强牌排序：五条、同花顺、四条、葫芦、同花、顺子、三条、两对、一对、高牌；同类逐项比点。A2345为5高顺，10JQKA为A高顺。花色不破平。',
 'Joker在High选择使牌型最大的替代，可与已有牌同点成五条。Low选择不重复已有实体牌、使整手最弱的合法散牌替代；已有四牌形成的对子或同花结构不会被消除。Low完全反转同一牌型及踢脚点数排序。',
 '本手不许弃牌、没有跟注。轮到本人只可抬到严格高于双方当前承诺总额，或停止抬价；加价按钮+2/+5/+10或全压，所有已承诺资金都留底池，不要求另一席补齐。',
 '任一席停抬或双方资金全压即结束竞价，高承诺者获选择权；同价按本手后手获权。获权者宣High或Low，双方同步摊五牌，依选定方向胜者通吃；完全同型同点精确平分。终场同筹按开局公示优先席。',
 '双方换牌后、尚未开竞价前，真人可烧1匹斯私看敌方随机一张暗牌。每手一次，只给该张，不透露其他四张或对手强弱意向；禁烧、无币、重查或错窗口不扣费。',
 '允许持极弱牌抬价抢Low定义权。本人持高牌或一对时登记，实际夺权选Low并击败至少葫芦的对手才记破局。AI只用自手、公开竞价、换牌数与合法单牌线索，绝不读取敌暗手。',
] as const;
export const CHOICE_QUICK:QuickLookCard={gameId:'choicePoker',name:'选择扑克',kind:'death',goal:'抢选择权，让强牌或弱牌赢。',steps:[{icon:'①',text:'五暗牌，各换一次'},{icon:'②',text:'只抬价或停，无弃跟'},{icon:'③',text:'高价定High或Low摊牌'}],example:{left:'高牌对葫芦',right:'高牌方夺权选Low',outcome:'弱牌反胜；承诺留池。'}};
export const CHOICE_LOOPHOLE:LoopholeDefinition={id:'choicePoker',gameId:'choicePoker',name:'弱牌夺权',clauseId:'choicePoker:clause-8',clue:'“我不怕你牌好。我怕你有钱替这手牌定规矩。”',operation:'持高牌或一对登记，夺选择权选Low，真实击败至少葫芦的敌牌。',cost:'所有承诺仍入底池，无法弃牌止损。'};
export const CHOICE_BOOK:RulebookDefinition={gameId:'choicePoker',name:'选择扑克',kind:'death',clauses:CHOICE_RULES.map((text,i)=>({id:`choicePoker:clause-${i+1}`,code:`条款 ${i+1}`,text,isLoopholeClause:i===7,...(i===7?{loopholeId:'choicePoker'}:{})}))};
export const CHOICE_META:DeathGameMetadata={id:'choicePoker',name:'选择扑克',title:'选择扑克',kind:'DEATH_MATCH',minPlayers:2,maxPlayers:2,maxRounds:6,rules:CHOICE_RULES,quickLook:CHOICE_QUICK,privileges:{CHOICE_PEEK:{limit:6,description:'每手竞价前一次，随机看敌方一牌'}}};


