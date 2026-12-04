import type {DeathGameMetadata} from '../catalog';
import type {QuickLookCard} from '../../v31/quicklookData';
import type {RulebookDefinition,LoopholeDefinition} from '../../v3/intrigue/rulebookData';
export const RPSC_RULES=[
 '两席在8×8盘对决，各四枚骰子棋，双方底行中四格镜像排布，初始顶面依次为剪、石、布、剪。每骰三组相对面分别同为剪、石、布，任意时刻六面各型恰两面；双方全部朝向公开。',
 '本手精确步数由起步顶面决定：剪刀3格、石头4格、布5格。每格可上下左右转向，不能重踩本手路径任何一格，也不能返回起点；棋盘之外不可走。',
 '每滚一格必须按方向将六面旋转90度，中间格不能有任何棋子。最后格可为空或敌子，禁止落己子；相同终点不同路径可能产生不同终面，须选定完整路径。',
 '只有落地后的顶面严格克制敌子当前顶面才可吃：剪刀克布、布克石、石克剪。相同或被克的敌格不合法；起步拳型只定步数，不能代替落地拳型判吃。',
 '全歼敌四子立即胜。任一己子到敌底行后，须原子持续留底行并存活熬过对方两次行动才胜；沿同底行移动不重置，离开即清零。仅余一子并不直接判胜，仍须全歼或据守。',
 '对方无任何合法完整路径立即败；最多60次行棋。达到步限按存活子数多、最近棋子距敌底行短、公示优先席依次终裁。烧币和查阅不算行棋步，不延迟据守。',
 '本人移动前每手最多烧1匹斯，将己方指定骰子以合法立方旋转改成另一个顶面；其余五面随转，不重掷、不改敌子、不代替行棋。无币、禁烧、同面、错席、重复或终局不收费。',
 '允许以起步3／4／5步差选择绕行变拳。先登记，实际用不同起落拳型克制吃子并最终获胜，才记变拳反杀获益；每次落地都严格按可见六面计算，没有暗中改骰。',
]as const;
export const RPSC_QUICK:QuickLookCard={gameId:'rpsChess',name:'猜拳国际象棋',kind:'death',goal:'全歼敌子，或守住敌底两敌手。',steps:[{icon:'①',text:'看顶面走三四五格'},{icon:'②',text:'每步翻滚，不可回头'},{icon:'③',text:'落地拳型克制才吃'}],example:{left:'剪起步走3格',right:'落地石克敌剪',outcome:'看终面，不按起步面吃子。'}};
export const RPSC_LOOPHOLE:LoopholeDefinition={id:'rpsChess',gameId:'rpsChess',name:'绕行变拳反杀',clauseId:'rpsChess:clause-8',clue:'“走几格看现在的面，能不能吃看最后的面。这中间，可不是一条直线。”',operation:'登记后选定无重复路径，让起步与落地拳型不同并真实克制吃子，最终赢局。',cost:'路径必须走满3／4／5格，不穿子，不可用同拳强吃。'};
export const RPSC_BOOK:RulebookDefinition={gameId:'rpsChess',name:'猜拳国际象棋',kind:'death',clauses:RPSC_RULES.map((text,i)=>({id:`rpsChess:clause-${i+1}`,code:`条款 ${i+1}`,text,isLoopholeClause:i===7,...(i===7?{loopholeId:'rpsChess'}:{})}))};
export const RPSC_META:DeathGameMetadata={id:'rpsChess',name:'猜拳国际象棋',title:'猜拳国际象棋',kind:'DEATH_MATCH',minPlayers:2,maxPlayers:2,maxRounds:61,rules:RPSC_RULES,quickLook:RPSC_QUICK,privileges:{RPS_FACE:{limit:60,description:'每手移动前一次，合法旋转指定己子顶面'}}};
