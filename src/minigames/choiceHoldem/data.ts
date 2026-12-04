import type {QuickLookCard} from '../../v31/quicklookData';
import type {DeathGameMetadata} from '../catalog';
import type {RulebookDefinition} from '../../v3/intrigue/rulebookData';
export const CHOICE_RULES=[
 '两人各20筹码，最多八手；每手使用全新20张无花色牌，1至5各四张。底注第1至3手为1，第4至6手为2，第7至8手为3，不足时双方同额付可匹配底注。先手每手交替。',
 '各发一张私牌、桌面公开三张。第一段可过牌、跟注、加注或弃牌。每段最多四次加注，每次1至5且不超过双方可匹配余额；无边池。加注后须跟注或弃牌，双方过牌或完成跟注进入下一阶段。',
 '第一段结束，先手暗检两张候选，将一张明置、一张暗置。后手自由选一张作自己的第二张私牌，另一张归先手。选择不翻开暗置牌，明置牌归属公开；两张候选仅先手知全貌。',
 '随后第二段下注。以两私牌加三公共牌共五张比较：四条＞葫芦＞顺子12345＞三条＞两对＞一对＞高牌；同型依主点与踢脚由大到小比较，无同花、无环绕顺子。',
 '弃牌者输掉本手全部下注，胜者收走包含旧滚池的底池；弃牌不摊暗牌。摊牌完全相同则底池滚存至下一手，不退注、不凭空发钱。八手或一方结算后归零结束。',
 '终手若全平仍有滚池，按开局明示的种子优先席归属全部滚池，再比筹码；最终同筹仍由该优先席胜出。整场筹码恒为40，结束不留悬空资金。',
 '每手最多一次烧1匹斯。先手在第一段或摆牌前，可看后手初始暗牌；后手在二选一前，可看台面暗置牌。只授权该张，不能读取对方其余暗牌；禁烧、无币、重复或错过窗口不扣费。',
] as const;
export const CHOICE_QUICK_LOOK:QuickLookCard={gameId:'choiceHoldem',name:'选择德州',kind:'death',goal:'八手比筹码，分好一明一暗。',steps:[{icon:'①',text:'一私三公先下注'},{icon:'②',text:'先手摆牌后手选'},{icon:'③',text:'再下注比五张'}],example:{left:'三条4',right:'两对5和3',outcome:'三条胜两对；同型全平底池滚到下一手。'}};
export const CHOICE_META:DeathGameMetadata={id:'choiceHoldem',name:'选择德州',title:'选择德州',kind:'DEATH_MATCH',minPlayers:2,maxPlayers:2,quickLook:CHOICE_QUICK_LOOK,rules:CHOICE_RULES,maxRounds:8,privileges:{CHOICE_PEEK:{limit:8,description:'每手一次，仅窥一张获授权暗牌'}}};
export const CHOICE_RULEBOOK:RulebookDefinition={gameId:'choiceHoldem',name:'选择德州',kind:'death',clauses:CHOICE_RULES.map((text,i)=>({id:`choiceHoldem:clause-${i+1}`,code:`条款 ${String(i+1).padStart(2,'0')}`,text,isLoopholeClause:false}))};
