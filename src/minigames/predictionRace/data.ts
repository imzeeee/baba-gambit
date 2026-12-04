import type {MainGameMetadata} from '../catalog';
import type {QuickLookCard} from '../../v31/quicklookData';
import type {RulebookDefinition,LoopholeDefinition} from '../../v3/intrigue/rulebookData';
export const RACE_RULES=[
 '四至八席，四五席四车道，六至八席六车道，终点16格。种子决定公开座次及起跑车道，超出车道数的车同格叠放，上车压住下车。赛前每人密封预测自己的物理名次，不能更改。',
 '每轮公开四区各三张移动卡：1、2、3各三张，另有4、0及倒车各一张，洗牌分区。每人从1至5竞拍卡选一张暗押一区，输赢均消耗，五张用尽即补全。',
 '同区最高数若重复，全部剔除并降看下一档，最高唯一者取得该区三张卡，无唯一数则流拍。全部竞拍锁定后公开分区、押卡及赢家；不能偷看他席未锁定的出价。',
 '获标者按本轮公开顺位依次装卡，可将任意张装入任意非冷却赛车的空左槽或右槽，也可弃置。不足两张留至后轮，双槽填满才在移动阶段执行；每轮首席移到末席轮换。',
 '双数相等直进该数；不同先直进较小数，再向较大槽所在侧斜进差值格。倒车配非零数字后退该数且不低于0，倒车配0或双倒车不产生基础位移。起动时同道前一格有车先享尾流+2，再按卡执行。',
 '斜进撞边当步前进一格后停在边道，翻车后下一整轮不能装卡或移动，轮末复原。落同格压在最上，仅最上车可动，下车双槽保留。第一车到16立即终裁，或16轮后封盘。',
 '物理名次按距离、较小车道、同格上层、公开座次排序。预测命中者整体排在未命中者前，两组内部仍按物理名次。本人操作窗每轮可烧1匹斯查看一名未看过对手的预测，不能再看同一目标。',
 '装卡条款没有要求只能装自己的车。可给别人塞倒车或诱导撞墙；仅真实影响其运动且最终本人预测命中，才计控速破局。除本人预测与单目标合法透视外，所有预测直到终裁才公开。',
] as const;
export const RACE_QUICK:QuickLookCard={gameId:'predictionRace',name:'预测竞速',kind:'main',goal:'命中名次比跑得快更重要。',steps:[{icon:'①',text:'密封名次，暗押卡区'},{icon:'②',text:'夺三卡，装任意空槽'},{icon:'③',text:'双槽行车，冲线终裁'}],example:{left:'预测第3且跑第3',right:'第1但预测失准',outcome:'命中者优先，组内比车位。'}};
export const RACE_LOOPHOLE:LoopholeDefinition={id:'predictionRace',gameId:'predictionRace',name:'跨车装槽控速',clauseId:'predictionRace:clause-8',clue:'“没写必须给自己的车装。倒车卡放哪儿，你再想想。”',operation:'获标后向他车合法空槽装卡，使其倒车或翻车，最终让自己的预测命中。',cost:'仍需先中标；不能覆盖已有槽或向冷却车装卡。'};
export const RACE_BOOK:RulebookDefinition={gameId:'predictionRace',name:'预测竞速',kind:'main',clauses:RACE_RULES.map((text,i)=>({id:`predictionRace:clause-${i+1}`,code:`条款 ${i+1}`,text,isLoopholeClause:i===7,...(i===7?{loopholeId:'predictionRace'}:{})}))};
export const RACE_META:MainGameMetadata={id:'predictionRace',name:'预测竞速',title:'预测竞速',kind:'MAIN_MATCH',minPlayers:4,maxPlayers:8,initialTempChips:0,maxWinners:1,reward:'PODIUM',breachScope:'NO_ATTACK',maxRounds:16,privileges:{RACE_PREDICT:{limit:16,perRound:true,description:'每轮一次查看一名未看过对手的预测名次'}},quickLook:RACE_QUICK,rules:RACE_RULES,ruleSummary:'密封预测名次，四区竞卡自由装槽；倒车、尾流与叠车改变位次，终裁命中者优先。',proposalTemplates:[]};
