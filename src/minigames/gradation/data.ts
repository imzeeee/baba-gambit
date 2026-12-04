import type {QuickLookCard} from '../../v31/quicklookData';
import type {DeathGameMetadata} from '../catalog';
import type {RulebookDefinition,LoopholeDefinition} from '../../v3/intrigue/rulebookData';
export const GRADATION_RULES:readonly string[]=[
 '两人各秘密装填七个渐变罐，色阶1至7由浅至深。数字须为非负整数、严格递增，七数总和不超过30。颜色只标顺位，不改变数字大小。双方装填封存后不得改数。',
 '最多七轮，每轮各自秘密派一个未用色阶；双方均锁定后同时公示本轮色阶和内部数字。数字大者得1胜点，相同各得0分；已用罐永久移除，未开的罐继续保密。',
 '首次选罐顺位按局号公示，随后逐轮交替。先锁定不公开所选色阶，不给后选方偷看窗口。只在双方锁定后同步开盖。',
 '推演条只按已公开的色阶数字、本人合法透视结果及严格递增／总和不超过30两条约束，枚举所有合法装填并取每阶最小、最大值。区间可能缩为单数，不等于额外透视。',
 '允许弃小保大、以较浅罐反杀深罐，或用恰高于已锁定数学上界的最小己方罐取胜。派罐前可登记田忌反制；真实赢得本轮并满足以上之一才记破局，不额外增加胜点。',
 '选罐前本人行动窗口，每轮可烧1匹斯透视对手一个未开、未曾透视的指定色阶。仅该罐数字私密公开，其他罐仍按数学区间显示；同一罐不重复收费，已开、禁烧、无匹斯或错过窗口不扣费。',
 '只有至少4胜且胜场差严格大于剩余轮数、对手连平分都追不上时才提前终裁。已无机会追平者败。其余情况打满七轮，平局轮不赠分。',
 '终裁先比胜场，多者胜；同胜比已开数字总和，较小者胜；仍同比尚未用罐中的最高数字，较大者胜。七罐全开已无余罐且仍全同时，按开局公示的终裁优先席判胜，不追加暗罐或改动胜点。',
];
export const GRADATION_QUICK:QuickLookCard={gameId:'gradation',name:'渐变',kind:'death',goal:'七罐递增，总和至多30，争七轮胜场。',steps:[{icon:'①',text:'秘密装填七个整数'},{icon:'②',text:'按公开区间暗派一罐'},{icon:'③',text:'同步开盖大数得一分'}],example:{left:'浅罐5',right:'深罐4',outcome:'5胜；同数零分，同胜比已开和小。'}};
export const GRADATION_LOOPHOLE:LoopholeDefinition={id:'gradation',gameId:'gradation',name:'田忌反制',clauseId:'gradation:clause-5',clue:'“色阶只排自家的数。你的浅罐，未必比我的深罐小。”',operation:'派罐前登记，实际用较浅色阶胜过对手深阶，或以高于对手数学上界的最小己方罐获胜才记成功。',cost:'每轮登记一次，不收匹斯，不改变开盖胜负或额外送分。'};
export const GRADATION_META:DeathGameMetadata={id:'gradation',name:'渐变',title:'渐变',kind:'DEATH_MATCH',minPlayers:2,maxPlayers:2,maxRounds:7,rules:GRADATION_RULES,quickLook:GRADATION_QUICK,privileges:{GRADATION_PEEK:{limit:7,description:'每轮一次，透视一个未开且未知的指定色阶'}}};
export const GRADATION_BOOK:RulebookDefinition={gameId:'gradation',name:'渐变',kind:'death',clauses:GRADATION_RULES.map((text,i)=>({id:`gradation:clause-${i+1}`,code:`条款 ${String(i+1).padStart(2,'0')}`,text,isLoopholeClause:i===4,...(i===4?{loopholeId:'gradation'}:{})}))};

