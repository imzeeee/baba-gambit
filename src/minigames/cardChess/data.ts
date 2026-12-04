import type {DeathGameMetadata} from '../catalog';
import type {QuickLookCard} from '../../v31/quicklookData';
import type {RulebookDefinition,LoopholeDefinition} from '../../v3/intrigue/rulebookData';
export const CHESS_RULES=[
 '三盘两胜，每盘5×5，双方底行各5子，中间为己堡。每盘洗分5张公开卡：双方各2张、等待区1张，首盘按种子先行，后续盘交替先手。',
 '直行突进向自身前1或2格、横1格，前2不能越子；斜影切入四斜1；铁骑马跳向前两翼日字可越子；越子奇袭跨相邻八方向任意一子落其后1格；侧翼包抄前1或横1。',
 '每手选己卡移动一己子，不能落己子格，落敌子格即吃。打出卡换入等待区，原等待卡回手。只有两卡均无任何合法移动，才可任选一张换等待卡并跳步。',
 '棋子初始面向敌底。到所朝向的尽头底行即转向180°；返回另一底行再次反转，横走底行不反复转。某方余子≤2时全部剩子永久升后，任意卡额外允许八邻1格。',
 '全歼敌子立即赢单盘。任一己子进入敌堡并存活到己方下次回合开局，立刻赢单盘；对方完整一手可吃掉该子解除警戒。先赢2盘获整场胜利。',
 '单盘96手或同完整局面第三次终裁：先比棋子数，再比最接近敌堡的曼哈顿压迫值，再按开局公示优先席。局面包括朝向、后、卡池、轮次方与占堡子编号，不能无限换卡。',
 '本人行动前每手一次烧1匹斯，将己方任选公开手卡与等待卡互换；不代替当手移动，也不暗改敌卡。重复、无币、禁烧、错回合或终局后不收费。',
 '允许故意卖子触发≤2子全升后。先登记，之后本盘真实升后并赢盘才记残局反击获益；仍须按既定卡池与占堡条件获胜。双方全部棋子、卡池和朝向始终公开。',
]as const;
export const CHESS_QUICK:QuickLookCard={gameId:'cardChess',name:'卡牌国际象棋',kind:'death',goal:'全歼或守住敌堡，先赢两盘。',steps:[{icon:'①',text:'选己卡移动并吃子'},{icon:'②',text:'用过卡换等待卡'},{icon:'③',text:'敌底转向，残局升后'}],example:{left:'己子留在敌堡',right:'敌一手未吃掉',outcome:'轮回己方立即赢盘。'}};
export const CHESS_LOOPHOLE:LoopholeDefinition={id:'cardChess',gameId:'cardChess',name:'残局升后反击',clauseId:'cardChess:clause-8',clue:'“只剩两枚不一定是坏账。等它们都能斜着走，那座堡就不好守了。”',operation:'登记后承担减员风险，实际触发己方余子全升后，再赢下本盘。',cost:'被吃的棋子不退还；升后不跳过敌方守堡回合。'};
export const CHESS_BOOK:RulebookDefinition={gameId:'cardChess',name:'卡牌国际象棋',kind:'death',clauses:CHESS_RULES.map((text,i)=>({id:`cardChess:clause-${i+1}`,code:`条款 ${i+1}`,text,isLoopholeClause:i===7,...(i===7?{loopholeId:'cardChess'}:{})}))};
export const CHESS_META:DeathGameMetadata={id:'cardChess',name:'卡牌国际象棋',title:'卡牌国际象棋',kind:'DEATH_MATCH',minPlayers:2,maxPlayers:2,maxRounds:300,rules:CHESS_RULES,quickLook:CHESS_QUICK,privileges:{CHESS_SWAP:{limit:288,description:'每手行棋前一次，交换己卡与等待卡'}}};
