import type {MainGameMetadata} from '../catalog';
import type {QuickLookCard} from '../../v31/quicklookData';
import type {RulebookDefinition,LoopholeDefinition} from '../../v3/intrigue/rulebookData';
export const MATE_RULES=[
 '四至八席，每席严格四桌，每桌四人。四人同桌四轮；多人按种子循环四席窗口组成N桌，主角所在四桌为主回合，其余NPC补桌在结算后台完成，全员四桌等权，无需等看补桌。每桌独立洗66牌：红黄绿蓝1至16各一张、独裁者与刺客各一张，各发12选8，桌内顺位逐轮轮转。',
 '按顺位各叫一次王牌色与1至8目标墩数，须严格高于前叫或跳过。0墩优先级最高，立即定主且固定孤战；全过则末席以红色4墩强制定主。其他三席各暗交一牌，主导者看过后按公开座次各暗还一牌，所有人恢复八张；只有交还当事人可知暗牌。',
 '主导者可报1至16召搭档或不报孤战。报数时本人手里已有该数则整桌孤战；否则首位打出该数的非主导者成为搭档，先前赢墩一并计入。未现身前不得提前公开持有人，叫0不能召搭档。',
 '共八墩，主导者先领、后由赢家领。领出花色取该墩第一张普通数字牌，手里有此色就必须跟花；缺门可任意垫牌或出王牌。独裁者与刺客随时可出，无视跟花；没有独裁者时刺客最低。',
 '同墩独裁者与刺客同时在场，刺客反杀赢墩；否则独裁者最大，再比最高王牌、最高领出花色。主导阵营合计至少目标墩数成功；已足或即便未来搭档现身也无法达标即提前清算。0墩赢一墩即失败，八墩一墩未赢才成功。',
 '常规奖池为目标×2。已现身2对2：成功两名队员各得目标分，失败两名对手各得目标分。孤战1对3：成功主导者独得目标×2，失败其余三人各得ceil(目标×2/3)。0墩成功主导者+15；失败主导者−15，其余三人各+5。四桌积分高者先，同分按公示座次。',
 '本人打墩前每轮限一次烧1匹斯，仅返回其余三人剩手合起来是否仍有独裁者、是否仍有刺客两个布尔值；不返回持有人、数字手牌或弃掉的牌。无币、禁烧、重复或已收桌不收费，刷新保留授权。',
 '条款未禁止扣留刺客等独裁者先出。登记后本人真实完成同墩反杀且本轮获得正积分，才记刺客反杀破局。中途只公开已出牌、叫约、现身搭档与赢墩；未打手牌、退选牌、暗换牌和其他桌未出的牌始终不补揭。',
]as const;
export const MATE_QUICK:QuickLookCard={gameId:'runningMate',name:'竞选搭档',kind:'main',goal:'四桌兑现叫约，积分高胜。',steps:[{icon:'①',text:'十二选八，竞叫定王牌'},{icon:'②',text:'暗换牌，报数召搭档'},{icon:'③',text:'跟花吃墩，刺客反杀'}],example:{left:'独裁者同墩出场',right:'刺客随后打出',outcome:'刺客赢墩；叫零必须一墩不赢。'}};
export const MATE_LOOPHOLE:LoopholeDefinition={id:'runningMate',gameId:'runningMate',name:'刺客伏击',clauseId:'runningMate:clause-8',clue:'“最大的牌不是最后一张。那张没花色的，一直还没露过。”',operation:'在合法出牌窗口扣住刺客，待独裁者同墩出现后反杀并拿到正积分。',cost:'正常消耗这张刺客；不能预看其他人的暗手，反杀不保证叫约成功。'};
export const MATE_BOOK:RulebookDefinition={gameId:'runningMate',name:'竞选搭档',kind:'main',clauses:MATE_RULES.map((text,i)=>({id:`runningMate:clause-${i+1}`,code:`条款 ${i+1}`,text,isLoopholeClause:i===7,...(i===7?{loopholeId:'runningMate'}:{})}))};
export const MATE_META:MainGameMetadata={id:'runningMate',name:'竞选搭档',title:'竞选搭档',kind:'MAIN_MATCH',minPlayers:4,maxPlayers:8,initialTempChips:0,maxWinners:1,reward:'PODIUM',breachScope:'NO_ATTACK',maxRounds:4,privileges:{MATE_PRESENCE:{limit:4,perRound:true,description:'本人打墩前每轮一次，仅查其余三席两种特殊牌的存在布尔值'}},quickLook:MATE_QUICK,rules:MATE_RULES,ruleSummary:'四桌12选8、竞叫暗换与隐形搭档；严格跟花，刺客反杀独裁者，叫0孤战15分。',proposalTemplates:[]};
