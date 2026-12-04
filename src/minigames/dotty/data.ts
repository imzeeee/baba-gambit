import type {QuickLookCard} from '../../v31/quicklookData';
import type {DeathGameMetadata} from '../catalog';
import type {RulebookDefinition,LoopholeDefinition} from '../../v3/intrigue/rulebookData';
export const DOTTY_RULES:readonly string[]=[
 '两人各自秘密选1至10枚珠子并封袋，总数为2至20。三局两胜，每局轮流先猜；第一局先手按局号确定并公开。珠数只在本局猜中后揭晓。',
 '室内猜测必须为本人珠数加1至10之间的整数。所有人本局已经报过的总数不可再次猜测；报错立即交换猜数权，首个报中真实总数者赢本局。',
 '普通室内报数S公开说明报数者至少有max(1,S−10)枚、至多有min(10,S−1)枚。多个室内报数区间取交集；失败总数也可排除。界面只从这些公开事实作推导。',
 '每人每局可用一次塔顶猜测，允许报任意未猜过的2至20，不受本人珠数限制。塔顶来源向全场标明，不能拿塔顶报数当作真实珠数边界。',
 '准确报中后立刻结束本局，公开双方珠数、总数与胜局比分；一方先得2胜即终裁。未分胜负时下一局重新选珠、恢复塔顶次数并交换先手，旧局报数不占新局名额。',
 '轴线的可用、已报与塔顶区域相互区分。本人珠数及本人取得的匹斯区间属于私密线索；对方未公开珠数、私密区间和下一局内容不得提前展示。',
 '轮到本人猜数时，每局最多烧1匹斯查对方珠数在1至5还是6至10。只揭示所选对手本局的五数区间，不给精确值；本局跨步复看不再收费，禁烧、无匹斯或错过窗口不扣费。',
 '规则未禁止用塔顶报出本人室内不可能的极端总数诱导误判；但塔顶仍不改变真正区间。实际虚报后对方至少再猜错一次，且本人最终赢下本局，才登记塔顶虚报破局，不额外赠分。',
];
export const DOTTY_QUICK:QuickLookCard={gameId:'dotty',name:'多蒂游戏',kind:'death',goal:'各藏1至10珠，猜总数先赢两局。',steps:[{icon:'①',text:'秘密选珠并封袋'},{icon:'②',text:'室内猜本人加1至10'},{icon:'③',text:'塔顶一次可跳出区间'}],example:{left:'你5珠',right:'对方4珠',outcome:'猜9即赢；报错换人，旧数不能重猜。'}};
export const DOTTY_LOOPHOLE:LoopholeDefinition={id:'dotty',gameId:'dotty',name:'塔顶虚报',clauseId:'dotty:clause-8',clue:'“从塔顶喊二十，不代表口袋里真装了十枚。先看他从哪里喊。”',operation:'从塔顶报出本人室内范围外的数；对方随后至少猜错一次，本人最终猜中本局才记破局。',cost:'每局一次塔顶，不收匹斯，不改变真实总数与公开数学边界。'};
export const DOTTY_META:DeathGameMetadata={id:'dotty',name:'多蒂游戏',title:'多蒂游戏',kind:'DEATH_MATCH',minPlayers:2,maxPlayers:2,maxRounds:60,rules:DOTTY_RULES,quickLook:DOTTY_QUICK,privileges:{DOTTY_BAND:{limit:3,description:'每局一次，只看对方1至5或6至10的珠数区间'}}};
export const DOTTY_BOOK:RulebookDefinition={gameId:'dotty',name:'多蒂游戏',kind:'death',clauses:DOTTY_RULES.map((text,i)=>({id:`dotty:clause-${i+1}`,code:`条款 ${String(i+1).padStart(2,'0')}`,text,isLoopholeClause:i===7,...(i===7?{loopholeId:'dotty'}:{})}))};
