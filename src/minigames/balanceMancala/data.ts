import type {MainGameMetadata} from '../catalog';
import type {QuickLookCard} from '../../v31/quicklookData';
import type {RulebookDefinition,LoopholeDefinition} from '../../v3/intrigue/rulebookData';
export const MANCALA_RULES=[
 '4至8席：4人各4子，5至6人各3子，7至8人各2子。14槽顺时针为白、红蓝绿红蓝绿、黑、红蓝绿红蓝绿，白黑对立，三色各4槽。布子按座次一人一枚轮流；可一键按同一公开规则推荐布完。',
 '主回合按原座次轮流。只能选含至少1枚己子的一槽，抓起全堆，包含他人的子也全部拿走。按该堆自底向顶的公开先入先出顺序，从下一槽起顺时针一槽一枚；超过14继续绕行，不跳任何槽。',
 '只由最后落下的那枚棋子的主人得分。加分量为最后落点此刻的总棋子数，包括原有棋子及本次落入的所有棋子；不是抓取者得分，也不逐枚计分。',
 '落在红蓝绿槽，加对应颜色分。落白天使，加该主人的最低色；落黑恶魔，加最高色。同低或同高一律依红、蓝、绿顺序取先。棋子不被吃走，不增不减。',
 '任意席任意单色达到30立即结束；否则最多60步。终局分=2×最低色−最高色，分高者先；同分比最低色高者，再比三色总和高者，仍同按开局公示座次先者。不按三色总和直接排名。',
 '本人播撒前每回合一次可烧1匹斯激活全局极差沙盘，显示所有含己子起手格对自己和当前领跑者最终公式分的准确变化。公开落点路径与末子归属免费；无币、禁烧、错回合或重复不收费。',
 '可将领跑者的末子送进黑恶魔盘，抬高最高色而压低其公式分。本人实际播至恶魔盘、末子归另一位当前领跑者且令其公式分下降，才计恶魔盘捧杀破局；登记不改变堆叠或得分。',
 '全盘棋子、堆叠次序、三色分与公式积分均公开，未发布任何对手心理数值。每步仅刷新高对比战报顶条，不打断连续走子；刷新保留局面、原座次和已付预览凭据。',
]as const;
export const MANCALA_QUICK:QuickLookCard={gameId:'balanceMancala',name:'平衡播棋',kind:'main',goal:'补最低色，压住最高色。',steps:[{icon:'①',text:'选含己子的整堆'},{icon:'②',text:'顺时针逐槽播撒'},{icon:'③',text:'末子主人获落点子数'}],example:{left:'红10／蓝6／绿6',right:'2×6−10＝2分',outcome:'黑盘加最高色，反会掉分。'}};
export const MANCALA_LOOPHOLE:LoopholeDefinition={id:'balanceMancala',gameId:'balanceMancala',name:'恶魔盘捧杀',clauseId:'balanceMancala:clause-7',clue:'“黑盘给得越多，他的最高色反而越重。末尾是谁的子，先数清楚。”',operation:'抓含己子的混堆，把当前领跑者的末子播进黑盘，真实压低其极差积分。',cost:'照公开堆叠顺序播撒；可能给他人补最低色，不能撤回。'};
export const MANCALA_BOOK:RulebookDefinition={gameId:'balanceMancala',name:'平衡播棋',kind:'main',clauses:MANCALA_RULES.map((text,i)=>({id:`balanceMancala:clause-${i+1}`,code:`条款 ${i+1}`,text,isLoopholeClause:i===6,...(i===6?{loopholeId:'balanceMancala'}:{})}))};
export const MANCALA_META:MainGameMetadata={id:'balanceMancala',name:'平衡播棋',title:'平衡播棋',kind:'MAIN_MATCH',minPlayers:4,maxPlayers:8,initialTempChips:0,maxWinners:1,reward:'PODIUM',breachScope:'NO_ATTACK',maxRounds:60,privileges:{MANCALA_PREVIEW:{limit:60,perRound:true,description:'本人播撒前一次，预览全合法手极差变化'}},quickLook:MANCALA_QUICK,rules:MANCALA_RULES,ruleSummary:'十四槽公开整堆播撒，末子主人得落点总数；天使补低、恶魔抬高，最终比2×最低−最高。',proposalTemplates:[]};
