import type {MainGameMetadata} from '../catalog';
import type {QuickLookCard} from '../../v31/quicklookData';
import type {RulebookDefinition,LoopholeDefinition} from '../../v3/intrigue/rulebookData';
export const ZOO_RULES=[
 '4至6人，每席秘密持30竞拍积分、一个有顺序的三动物目标与一张数量条件卡；仅目标首只动物公开。预算、完整目标与条件不公开，局内竞拍积分不能兑换匹斯。',
 '共5轮，每轮公开A/B两组各4块动物。各席选一组并秘密报0至本人余额内的整数，全员封存后所有出价永久支付，包括落败组与未获摆放权的席位。仅公布组总价，不公布各席暗标。',
 '有参与者的组中总价较低者胜。空组不参胜；两非空组同总价，由本轮公开轮转首席所选组胜。轮转首席从首席开始每轮顺延一位。',
 '胜组内最高个体暗标取得全部四块摆放权；同标按本轮轮转顺位先者。条款不要求争高价，可低价潜入冷门组；以至多2分获摆放权且真实改善本人序列得分，才记冷门破局。',
 '摆放者依组内公示顺序逐块选列，板块落至5×5盘该列最低空格，不得改变组内顺序，不得投向满列。五轮共落20块，盘面与摆放者公开。',
 '终盘沿横、竖、斜的8个有向方向，逐个三连窗口匹配本人有序目标；正反各自核验，回文目标的同一窗口两方向分别计数。每个匹配得1分，可重叠。',
 '若终盘本人条件卡指定动物X数量严格多于Y，序列分翻倍；相等不翻倍。总分高者胜，同分按公开号升序。公布终分，不公开他席完整目标、条件或余额。',
 '每轮本人暗标封存前可烧1枚匹斯，秘密读取一名已封存对手本轮所选A/B组，仅返回组别，绝不读取暗标或目标。每轮最多一次；已封存、禁烧、无币或重复不扣费。',
] as const;
export const ZOO_QUICK:QuickLookCard={gameId:'zoo',name:'动物园',kind:'main',goal:'拼三动物顺序，争高分。',steps:[{icon:'①',text:'选组暗标，全员支付'},{icon:'②',text:'低价组高标摆四块'},{icon:'③',text:'重力落盘，八向计分'}],example:{left:'A总价3，B总价8',right:'A组高标摆四块',outcome:'目标连1条，条件达标得2分。'}};
export const ZOO_LOOPHOLE:LoopholeDefinition={id:'zoo',gameId:'zoo',name:'冷门低价入场',clauseId:'zoo:clause-4',clue:'“都盯着那组抢，反倒抬贵了。冷门组花两分，也能拿走四块。”',operation:'封存前登记，选冷门组并报0至2分；取得摆放权、真正增加本人序列得分才记成功。',cost:'全支付照常，登记不增加预算，不保证对手避让。'};
export const ZOO_BOOK:RulebookDefinition={gameId:'zoo',name:'动物园',kind:'main',clauses:ZOO_RULES.map((text,i)=>({id:`zoo:clause-${i+1}`,code:`条款 ${String(i+1).padStart(2,'0')}`,text,isLoopholeClause:i===3,...(i===3?{loopholeId:'zoo'}:{})}))};
export const ZOO_META:MainGameMetadata={id:'zoo',name:'动物园',title:'动物园',kind:'MAIN_MATCH',minPlayers:4,maxPlayers:6,initialTempChips:0,maxWinners:1,reward:'PODIUM',breachScope:'NO_ATTACK',maxRounds:5,privileges:{ZOO_PEEK:{limit:5,perRound:true,description:'本人封存前读取一名对手的A/B组别'}},quickLook:ZOO_QUICK,rules:ZOO_RULES,ruleSummary:'30点秘密预算全支付竞拍，非空低价组获胜，组内高标摆四块；5×5重力排阵，八向有序三连计分。',proposalTemplates:[]};
