import type {MainGameMetadata} from '../catalog';
import type {QuickLookCard} from '../../v31/quicklookData';
import type {RulebookDefinition,LoopholeDefinition} from '../../v3/intrigue/rulebookData';
export const GRASS_RULES=[
 '4至5人用13×13盘，6至8人用15×15盘，各一格对称分散基地，共9轮，每轮各拼一块。公共四砖为3至5格连通形，可90°旋转和水平镜像，拿走后补一块。',
 '每块须全占空格，至少一边接己方旧地；任何一格均不得正交贴敌地，斜角接触允许。永久巨石不可覆盖，基地也算所属领地。',
 '每人初始两张换砖券，一张刷新全部四砖。若四砖所有旋转镜像均无合法落位，本手可免费补一次；仍无解才安全跳过，不能凭空无限刷新。',
 '落石格被草坪覆盖后，每格给一次向任意空格投永久石的机会，可放弃；换砖格立即+1券，沃土格+1沃土分。预置特殊格成中心对称，盖过即核销，不重复领奖。',
 '九轮后精确计算己方最大完整实心正方形边长L：≤2得−3，3得−2，4得−1，5得0，6得1，7得2，≥8得3。仅边长评分，零碎面积不折算边长。',
 '全场最大边长者含并列各+3，再加沃土分。按综合分、最大边长、领地总格数、公示座次排名。未用券不计分，不能盖敌地或已有石。',
 '本人拼接前每手一次烧1匹斯，二选一精准投石或定向四块高方正度砖包。投石仍占空格且不代替本手拼接；无币、禁烧、重复或终局不收费。',
 '允许在禁贴边规则内伸出一格隔离触角。实际合法拼接缩小领跑对手的可用边缘时才记边界封锁获益；全部盘面、砖池、特殊格和最大方形公开。',
]as const;
export const GRASS_QUICK:QuickLookCard={gameId:'grassLaying',name:'铺草坪',kind:'main',goal:'九轮拼成更大的完整方形。',steps:[{icon:'①',text:'选砖旋转或镜像'},{icon:'②',text:'接己边，禁贴敌边'},{icon:'③',text:'盖特殊格，框实心方'}],example:{left:'己方6×6',right:'基础1＋最大3',outcome:'沃土另加分，零碎不算边长。'}};
export const GRASS_LOOPHOLE:LoopholeDefinition={id:'grassLaying',gameId:'grassLaying',name:'一格边界隔离',clauseId:'grassLaying:clause-8',clue:'“没碰他的地。他却不能再往那一格上铺了。”',operation:'登记后合法伸展领地，利用禁正交贴边限制真实减少领跑者可用边缘。',cost:'仍须接己方旧地、全占空格，不得直接贴敌地或覆盖巨石。'};
export const GRASS_BOOK:RulebookDefinition={gameId:'grassLaying',name:'铺草坪',kind:'main',clauses:GRASS_RULES.map((text,i)=>({id:`grassLaying:clause-${i+1}`,code:`条款 ${i+1}`,text,isLoopholeClause:i===7,...(i===7?{loopholeId:'grassLaying'}:{})}))};
export const GRASS_META:MainGameMetadata={id:'grassLaying',name:'铺草坪',title:'铺草坪',kind:'MAIN_MATCH',minPlayers:4,maxPlayers:8,initialTempChips:0,maxWinners:1,reward:'PODIUM',breachScope:'NO_ATTACK',maxRounds:72,privileges:{GRASS_POWER:{limit:72,perRound:true,description:'本人拼接前一次，精准投石或方正砖包'}},quickLook:GRASS_QUICK,rules:GRASS_RULES,ruleSummary:'九轮公共异形拼接，接己边禁贴敌边；比最大实心正方形、沃土与全场最大边长奖励。',proposalTemplates:[]};
