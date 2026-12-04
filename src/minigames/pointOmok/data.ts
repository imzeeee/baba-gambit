import type {DeathGameMetadata} from '../catalog';
import type {QuickLookCard} from '../../v31/quicklookData';
import type {RulebookDefinition,LoopholeDefinition} from '../../v3/intrigue/rulebookData';
export const OMOK_RULES=[
 '两席各100竞拍点，9×9交叉点盘。每轮按固定种子从空点抽取A、B、C三个不同候选，已有子周边两格及中心权重更高；不足三空点时只抽实际余点。',
 '双方秘密分配三个非负整数，合计不得超过各自剩余点；未出现的候选位必须报0。对手先封存暗标，再由你操作；对手作价时只读其自有状态与公开旧账，不能读取你的草稿。',
 '全部确认才同步开三标：某点出价严格高者落己子，同价含0比0留空。无论胜负或平标，双方三项投入全部扣除，不退价、不补点、不设最低投入。',
 '三点同时全部落定后统一检查横、竖与两斜向，连续至少五子即胜。双方同轮五连先比本轮总投入高，再比余点多；仍同按开局公示优先席。',
 '无五连且双方点数都耗尽、无空点或第54轮结束时，按最长连续子数、全盘己子总数、剩余点数逐项比较；仍全同按开局公示优先席，防止双方永远报0拖延。',
 '每轮本人开标前可烧1匹斯，只获对手已封存最高投入的候选编号A/B/C；并列最高按A、B、C先后，三项全0只提示全放弃。不给任何具体出价，重查、禁烧、无币或错窗口不收费。',
 '已开标的三项报价、得点归属与余额全部公开。当前未开暗标不进入盘面、履历、回执或任何推演提示，刷新保持当前候选与原封存暗标。',
 '允许将高威胁点留给重价对手，低价分路拿其放弃位置。本人先登记，实际以1点拿下一处敌报0的交叉点，且敌本轮另处总花费至少8点，才记分路低价破局。',
] as const;
export const OMOK_QUICK:QuickLookCard={gameId:'pointOmok',name:'点数五子棋',kind:'death',goal:'暗标抢交叉点，先连五子。',steps:[{icon:'①',text:'看A/B/C三处候选'},{icon:'②',text:'分配百点，双方封标'},{icon:'③',text:'高价落子，平标留空'}],example:{left:'A点：3比2',right:'你得A，双方扣价',outcome:'五连即胜；耗尽比连珠。'}};
export const OMOK_LOOPHOLE:LoopholeDefinition={id:'pointOmok',gameId:'pointOmok',name:'分路低价取点',clauseId:'pointOmok:clause-8',clue:'“那处活三值多少？他把点押在那里，另两处就未必舍得管。”',operation:'开标前登记，以1点拿到敌报0的位置，敌另处本轮共花至少8点。',cost:'全支付照扣，不能收回诱饵价；拿零散点不等于一定连五。'};
export const OMOK_BOOK:RulebookDefinition={gameId:'pointOmok',name:'点数五子棋',kind:'death',clauses:OMOK_RULES.map((text,i)=>({id:`pointOmok:clause-${i+1}`,code:`条款 ${i+1}`,text,isLoopholeClause:i===7,...(i===7?{loopholeId:'pointOmok'}:{})}))};
export const OMOK_META:DeathGameMetadata={id:'pointOmok',name:'点数五子棋',title:'点数五子棋',kind:'DEATH_MATCH',minPlayers:2,maxPlayers:2,maxRounds:54,rules:OMOK_RULES,quickLook:OMOK_QUICK,privileges:{OMOK_MAX:{limit:54,description:'每轮开标前一次，仅查敌最高投入候选编号'}}};
