import type {QuickLookCard} from '../../v31/quicklookData';
import type {DeathGameMetadata} from '../catalog';
import type {RulebookDefinition,LoopholeDefinition} from '../../v3/intrigue/rulebookData';
export const ZERO_RULES:readonly string[]=[
 '16张牌为0、1、2、3各四张，四种颜色只作识别。两人各20筹码，每手各交1底注、各发四张暗牌，总和归零。最多6手或任一方结算归零后结束；首手按种子公示先手，以后逐手交替。',
 '每次行动先下注，再由该行动者出一张牌。无人待跟时可过牌直接出牌、加注1至3或弃牌；加注后对方必须跟注、再加注或弃牌。每次出牌前最多两次加注，全额匹配后才回到原行动者出牌，不因应价改变出牌顺位。',
 '加注上限取双方可匹配余额，无边池、无借贷；余额为零仍可免费出牌。弃牌者立即输本手，对方收走底池，未打出的手牌不公开。每次完成出牌后重开下注窗口，本次已付下注不转为下一次待跟。',
 '打出的牌加入公开总和。总和9仍安全；推至10或更高者立即输掉本手，全部底池归对手。0不改变总和但照常消耗手牌。双方八张全部出完且总和不超过9，底池平均退给双方。',
 '总和为9时，持0者允许声明控零，照常下注并打0，将下一次出牌交给对方。仅实际在9出0、随后赢下本手且净增筹码才登记控零破局；声明不改胜负、不额外奖励、不保证对方没有0。',
 '每手本人下注、应价或出牌窗口可烧1匹斯查一次对方当前剩余0的张数。只返回0的数量，不返回其他点数、排列或未来牌；重复、无匹斯、禁烧或非本人窗口不扣费。读取后对方后续出牌仍按公开记录自行推演。',
 '每手结算后重新洗16张牌并发四张，不沿用上手余牌。筹码与底池全程合计40，平分只发生在双方匹配下注或无人加注，故底池必为偶数。',
 '第6手后按余筹较多者胜；完全同筹按开局公开的终裁优先席判胜。筹码归零者败，烧匹斯不改变局内筹码，不将筹码兑成匹斯。',
];
export const ZERO_QUICK_LOOK:QuickLookCard={gameId:'zeroNim',name:'零式尼姆',kind:'death',goal:'轮流出牌累加，逼对方越过9。',steps:[{icon:'①',text:'先下注应价再出牌'},{icon:'②',text:'0不加数仍消耗牌'},{icon:'③',text:'爆到10立即输底池'}],example:{left:'总和9＋0＝9',right:'对方出1爆牌',outcome:'八牌安全平分，六手后比余筹。'}};
export const ZERO_LOOPHOLE:LoopholeDefinition={id:'zeroNim',gameId:'zeroNim',name:'控零锁九',clauseId:'zeroNim:clause-5',clue:'“加到九不算输。手里还留着零的人，可以再把问题递回去。”',operation:'总和为9且手持0时声明控零，下注后实际出0；对方爆牌或弃牌令自己净赢底池，才计破局成功。',cost:'每手声明一次，不收匹斯，不赠筹码；对方也有0时可继续周旋。'};
export const ZERO_META:DeathGameMetadata={id:'zeroNim',name:'零式尼姆',title:'零式尼姆',kind:'DEATH_MATCH',minPlayers:2,maxPlayers:2,maxRounds:6,quickLook:ZERO_QUICK_LOOK,rules:ZERO_RULES,privileges:{ZERO_PEEK:{limit:6,description:'每手一次，只查对方剩余0的数量'}}};
export const ZERO_RULEBOOK:RulebookDefinition={gameId:'zeroNim',name:'零式尼姆',kind:'death',clauses:ZERO_RULES.map((text,i)=>({id:`zeroNim:clause-${i+1}`,code:`条款 ${String(i+1).padStart(2,'0')}`,text,isLoopholeClause:i===4,...(i===4?{loopholeId:'zeroNim'}:{})}))};
