import type {MainGameMetadata} from '../catalog';
import type {QuickLookCard} from '../../v31/quicklookData';
import type {RulebookDefinition,LoopholeDefinition} from '../../v3/intrigue/rulebookData';
export const BINGO_RULES=[
 '四至八席共七轮，人人持相同3×3拉丁方卡：圆、三角、星各三格，每横行和纵列各含三种图形。初始每人十枚独立编号硬币，面值为1、1、1、2、2、2、3、3、5、10，总额30；不能拆币、找零或补发。',
 '前六轮圆、三角、星各拍两次，顺序开局封存；第七轮固定万能。每轮对手先封存选币清单，你随后秘密选择自己仍持有的若干枚硬币，零枚即弃标；封标前不扣币。',
 '所有人封标后，正数标按金额从高到低取前⌈人数÷2⌉席；金额相同比硬币枚数少者优先，仍同按本轮公示轮换席序。零标永不中标，正数人数不足则只取实际正数席。',
 '只有中标席永久交出所选的实体硬币，败标席原样取回，不能将中标价改成另一种硬币组合。公开中标金额和硬币枚数，不公布败标组合与当前未开暗标。',
 '每名中标者自由点亮一个本轮图形对应的未亮格，万能轮可选任意未亮格。若对应三格已全部点亮，则本轮不再亮格，已中标费用仍须照付；不得换图或退款。',
 '七轮后先比横三、竖三、斜二共八条完整连线数，再比已亮格数，再比剩余硬币总额；仍全同按开局公示座次。只能整条点满才计一线，不计半线。',
 '本人封标前每轮可烧一匹斯，只查对手正数标人数及对手平均剩余币值。不给任何单人的报价、持币组合或余额；重复查询、禁烧、无匹斯、错误窗口均不收费。',
 '允许提前保存小面额币，末段以低价连线，不必追逐最高价。第4轮起本人用至少两枚、合计不超过6币中标并新增完整连线，且同轮另一中标席付至少10币，才记小币卡线破局；登记本身不加线。',
] as const;
export const BINGO_QUICK:QuickLookCard={gameId:'auctionBingo',name:'拍卖宾果',kind:'main',goal:'竞拍图形，七轮比完整连线。',steps:[{icon:'①',text:'实体硬币秘密封标'},{icon:'②',text:'前半席中标才扣币'},{icon:'③',text:'自由点亮对应图形格'}],example:{left:'同价：10币1枚',right:'优于10币3枚',outcome:'末轮万能；同线比亮格、余币。'}};
export const BINGO_LOOPHOLE:LoopholeDefinition={id:'auctionBingo',gameId:'auctionBingo',name:'小币卡线',clauseId:'auctionBingo:clause-8',clue:'“十块钱买一格，和两枚小币买一格，亮起来是一样的。别先把找不开的花光。”',operation:'第4轮起以至少两枚、合计≤6币中标新增连线，同轮另一赢家至少付10币。',cost:'硬币不能拆换；若抢不到中标席，再好的空格也不能点亮。'};
export const BINGO_BOOK:RulebookDefinition={gameId:'auctionBingo',name:'拍卖宾果',kind:'main',clauses:BINGO_RULES.map((text,i)=>({id:`auctionBingo:clause-${i+1}`,code:`条款 ${i+1}`,text,isLoopholeClause:i===7,...(i===7?{loopholeId:'auctionBingo'}:{})}))};
export const BINGO_META:MainGameMetadata={id:'auctionBingo',name:'拍卖宾果',title:'拍卖宾果',kind:'MAIN_MATCH',minPlayers:4,maxPlayers:8,initialTempChips:0,maxWinners:1,reward:'PODIUM',breachScope:'NO_ATTACK',maxRounds:7,rules:BINGO_RULES,quickLook:BINGO_QUICK,ruleSummary:'十枚实体币竞拍七轮，前半席中标才扣币，自选亮格；终盘比八向完整连线。',proposalTemplates:[],privileges:{BINGO_SCOUT:{limit:7,perRound:true,description:'封标前只查对手正数标人数与平均余额'}}};
