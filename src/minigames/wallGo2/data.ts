import type {DeathGameMetadata} from '../catalog';
import type {QuickLookCard} from '../../v31/quicklookData';
import type {RulebookDefinition,LoopholeDefinition} from '../../v3/intrigue/rulebookData';
export const WALL_GO_RULES=[
 '7乘7棋盘，各有两方两圆。甲方0格方子、8格圆子，乙方48格方子、40格圆子；显示编号均加1。剩余补子按甲方、乙方、乙圆、甲圆顺序落入空格，甲先行。',
 '每手必须移一己子，再在落点四边之一筑一面尚未存在的内部墙。禁止原地0步，禁止把外边界当作墙。移动与筑墙一并提交，预览不改变棋局。',
 '方形子只能沿一个正交方向直走1格或2格；圆形子必须先正交走1格，再转90度正交走1格。所有中间格与终点均不得有子，路段不得穿墙，圆子不能斜跳。',
 '某方没有任何移动加筑墙组合则自动略过，该方不能借略过移动棋子；另一方继续。双方都无合法组合时立即终裁，不允许手动空过拖延。',
 '每面墙提交后按开放边洪泛检测连通块。所有含子连通块都只含一个阵营时立即终裁。含本方棋子且无敌子的整块计入独占领地，多子同块只计一次，无子块不计。',
 '先比独占领地总格数，再比最大单块独占格数；仍相同依开局公示的种子优先席。每手增加一墙、全局最多拆两墙，有限内边保证收束。',
 '本人回合每局限一次烧1匹斯，拆紧邻任一己子的现存内部墙。不能拆外边界、不能重复扣费；拆墙不代替本手强制移动和筑墙，封盘后不可再用。',
 '可利用圆子必须拐角、所有子禁止0步的字面约束封死通路。先登记封喉，真实压缩敌方行动并新增独占地、逼过或获胜才记破局；不凭登记空领奖。全盘与走法公开。',
] as const;
export const WALL_GO_QUICK:QuickLookCard={gameId:'wallGo2',name:'墙壁围棋 II',kind:'death',goal:'移子筑墙，把格子封进己方领地。',steps:[{icon:'①',text:'方直走，圆子折直角'},{icon:'②',text:'走后必须筑一面内墙'},{icon:'③',text:'彻底分隔后比较格数'}],example:{left:'甲独占20格',right:'乙独占18格',outcome:'甲胜；同格先比最大独占块。'}};
export const WALL_GO_LOOPHOLE:LoopholeDefinition={id:'wallGo2',gameId:'wallGo2',name:'拐角死区封喉',clauseId:'wallGo2:clause-8',clue:'“圆子不能直着挪。堵住那条转角，他就只剩另一枚子。”',operation:'移动前登记，筑墙真实减少敌方可走组合，并扩地、逼其过手或赢得终裁。',cost:'自己也不能原地停留，所有移动与筑墙限制照常生效。'};
export const WALL_GO_BOOK:RulebookDefinition={gameId:'wallGo2',name:'墙壁围棋 II',kind:'death',clauses:WALL_GO_RULES.map((text,i)=>({id:`wallGo2:clause-${i+1}`,code:`条款 ${i+1}`,text,isLoopholeClause:i===7,...(i===7?{loopholeId:'wallGo2'}:{})}))};
export const WALL_GO_META:DeathGameMetadata={id:'wallGo2',name:'墙壁围棋 II',title:'墙壁围棋 II',kind:'DEATH_MATCH',minPlayers:2,maxPlayers:2,maxRounds:88,rules:WALL_GO_RULES,quickLook:WALL_GO_QUICK,privileges:{WALL_GO2_BREAK:{limit:1,description:'本局一次，拆紧邻己子的内墙，不代替本手移子筑墙'}}};
