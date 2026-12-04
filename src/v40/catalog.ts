import type {MainMatchPlugin,DeathMatchPlugin} from '../v2/pluginTypes';
import type {GameExtension} from './extensions';
export const GAME_ARCHETYPES=['信息盲赌','资源拍卖','社会困境','阵营推理','空间零和','心理读心'] as const;
export type GameArchetype=typeof GAME_ARCHETYPES[number];
export type CatalogueKind='main'|'knockout';
export interface RuntimeModule extends GameExtension {plugin:MainMatchPlugin<any>|DeathMatchPlugin<any>}
export interface GameDescriptor {id:string;name:string;kind:CatalogueKind;archetype:GameArchetype;aiArchetype:'math'|'bluff'|'social'|'board';description:string;order:number;minPlayers:number;maxPlayers:number;loader:()=>Promise<RuntimeModule>}
type Row=readonly [string,string,CatalogueKind,GameArchetype,string,GameDescriptor['aiArchetype'],number,()=>Promise<RuntimeModule>,number?];
const rows:readonly Row[]=[
 ['blindAuction','盲注竞拍','main','资源拍卖','私有碎片估价，全支付暗标争盲盒。','bluff',3,()=>import('../minigames/blindAuction/runtime')],
 ['minorityGame','少数决','main','心理读心','五轮非对称赔率，操盘后匿名分流。','social',3,()=>import('../minigames/minorityGame/runtime')],
 ['commonsPlunder','公地掠夺','main','社会困境','共筑公共池，防单人收割与盟约背刺。','social',3,()=>import('../minigames/commonsPlunder/plugin').then(m=>({plugin:m.commonsPlunderPlugin}))],
 ['goldenMean','黄金均数','main','心理读心','秘密报数逼近均值八成，逐轮追加条款。','math',3,()=>import('../minigames/goldenMean/plugin').then(m=>({plugin:m.goldenMeanPlugin}))],
 ['darkHorseRace','暗股赛马','main','资源拍卖','局部赛道情报，交易股份并推马争名次。','social',3,()=>import('../minigames/darkHorseRace/plugin').then(m=>({plugin:m.darkHorseRacePlugin}))],
 ['silentContact','潜伏接触','main','阵营推理','读接触链与信任，守住健康和积分。','social',3,()=>import('../minigames/silentContact/plugin').then(m=>({plugin:m.silentContactPlugin}))],
 ['formulaRush','公式竞逐','main','空间零和','公共抢牌卡位，留一张底牌封盘亮式。','math',3,()=>import('../minigames/formulaRush/plugin').then(m=>({plugin:m.formulaRushPlugin}))],
 ['uniqueMinimum','唯一最小数','main','心理读心','亮二锁一，撞号作废，最小唯一牌得分。','math',4,()=>import('../minigames/uniqueMinimum/plugin').then(m=>({plugin:m.uniqueMinimumPlugin}))],
 ['lifetimeAuction','寿命拍卖','main','资源拍卖','六百秒全支付暗标，只公开胜点归属。','bluff',4,()=>import('../minigames/lifetimeAuction/plugin').then(m=>({plugin:m.lifetimeAuctionPlugin}))],
 ['auditLedger','真伪账本','main','阵营推理','质询四条流水，交叉对账辨做账证词。','social',4,()=>import('../minigames/auditLedger/plugin').then(m=>({plugin:m.auditLedgerPlugin}))],
 ['smuggling','走私通关','main','社会困境','双阵营交替运箱，报额查扣或承担赔付。','bluff',4,()=>import('../minigames/smuggling/plugin').then(m=>({plugin:m.smugglingPlugin}))],
 ['heavyThirteen','沉重 13','main','社会困境','三盘承重，逆序过牌，按清除张数计罚。','math',4,()=>import('../minigames/heavyThirteen/runtime')],
 ['blackAndWhite','黑与白','knockout','心理读心','九张黑白牌，看颜色决定高低胜负。','bluff',2,()=>import('../minigames/blackAndWhite/runtime')],
 ['indianPoker','印第安扑克','knockout','信息盲赌','只看对方盲牌，用下注压力推断强弱。','bluff',2,()=>import('../minigames/indianPoker/plugin').then(m=>({plugin:m.indianPokerPlugin}))],
 ['dualCipher','双向密码战','knockout','阵营推理','约束推理破解四符号，用战术打乱节奏。','math',2,()=>import('../minigames/dualCipher/plugin').then(m=>({plugin:m.dualCipherPlugin}))],
 ['limitedRps','限定卡片猜拳','knockout','心理读心','固定手牌记牌，暗扣后下注争底池。','bluff',2,()=>import('../minigames/limitedRps/plugin').then(m=>({plugin:m.limitedRpsPlugin}))],
 ['liarsDice','吹牛骰盅','knockout','信息盲赌','看己方骰面，估概率叫价或开盅。','bluff',2,()=>import('../minigames/liarsDice/plugin').then(m=>({plugin:m.liarsDicePlugin}))],
 ['twelveShogi','十二将棋','knockout','空间零和','小棋盘走子与俘虏打入，吃将或安全突入。','board',2,()=>import('../minigames/twelveShogi/plugin').then(m=>({plugin:m.twelveShogiPlugin}))],
 ['nineGridFlip','九宫翻色棋','knockout','空间零和','四向数值接边，翻色争九格归属。','board',2,()=>import('../minigames/nineGridFlip/plugin').then(m=>({plugin:m.nineGridFlipPlugin}))],
 ['sniperPoker','狙击扑克','knockout','信息盲赌','两暗四公六选五，准星命中最佳牌型作废。','bluff',2,()=>import('../minigames/sniperPoker/plugin').then(m=>({plugin:m.sniperPokerPlugin}))],
 ['siegeBlockade','围城封锁','knockout','空间零和','走零至两格后筑墙，以独占封闭领地决胜。','board',2,()=>import('../minigames/siegeBlockade/plugin').then(m=>({plugin:m.siegeBlockadePlugin}))],
 ['unknownLaw','未知法则','knockout','阵营推理','翻滚六色立方体，观察异动反推隐藏条文。','board',2,()=>import('../minigames/unknownLaw/plugin').then(m=>({plugin:m.unknownLawPlugin}))],
 ['buckshotRoulette','恶魔轮盘','knockout','信息盲赌','核对余弹与桌面道具，三局两胜保住电量。','bluff',2,()=>import('../minigames/buckshotRoulette/runtime')],
 ['choiceHoldem','选择德州','knockout','信息盲赌','一明一暗由后手选牌，两段下注争底池。','bluff',2,()=>import('../minigames/choiceHoldem/runtime')],
 ['liarsDeck','骗子牌','main','信息盲赌','核验真假牌，单张恶魔反制，弹巢空枪不重装。','bluff',4,()=>import('../minigames/liarsDeck/runtime'),6],
 ['doubleSidedPoker','双面扑克','knockout','信息盲赌','一奇一偶双面牌，择面下注与双胜赏金。','bluff',2,()=>import('../minigames/doubleSidedPoker/runtime')],
 ['onePoker','单张扑克','knockout','信息盲赌','公开Up/Down数量，留两张暗牌，以2反制A。','bluff',2,()=>import('../minigames/onePoker/runtime')],
 ['eCard','E 卡','knockout','心理读心','帝民奴逆克制，奴隶押注五倍回报，三轮换边。','bluff',2,()=>import('../minigames/eCard/runtime')],
 ['mysteryStock','神秘股市','main','心理读心','七股十二轮，分段解锁公式，隐匿量价建仓。','math',4,()=>import('../minigames/mysteryStock/runtime')],
 ['zoo','动物园','main','资源拍卖','低总价组进场，高单价者重力摆放秘密动物目标。','math',4,()=>import('../minigames/zoo/runtime'),6],
 ['negativeAuction','负数拍卖','main','资源拍卖','拒绝付筹码，收牌折连号，暗查缺口。','math',4,()=>import('../minigames/negativeAuction/runtime')],
 ['zeroNim','零式尼姆','knockout','信息盲赌','下注再出零至三，公共总和超九立即熔断。','bluff',2,()=>import('../minigames/zeroNim/runtime')],
 ['farmBattle','决战农场','main','社会困境','三人屋五态清算，六间等权，双狐互咬反杀。','social',4,()=>import('../minigames/farmBattle/runtime')],
 ['ambidex','AB 博弈','main','社会困境','三点手环，合作或背叛，九号门与六分陷阱。','social',4,()=>import('../minigames/ambidex/runtime')],
 ['eden','伊甸园游戏','main','社会困境','红金银秘密投箱，防孤红与失乐园红线。','social',4,()=>import('../minigames/eden/runtime')],
 ['gradation','渐变','knockout','心理读心','七阶递增容器，三十总额，公开边界逐罐锁数。','math',2,()=>import('../minigames/gradation/runtime')],
 ['pointRoulette','点数俄罗斯轮盘','main','信息盲赌','十六隐点查弹转枪，公共凑六暗换弹巢。','bluff',4,()=>import('../minigames/pointRoulette/runtime')],
 ['roulette24','24 发俄罗斯轮盘','knockout','资源拍卖','秘密埋弹，一二四八十六跳费，空枪收池。','bluff',2,()=>import('../minigames/roulette24/runtime')],
 ['hitStay','要牌/停牌','main','信息盲赌','八面骰上限，三牌择一明，搏负牌反杀。','bluff',4,()=>import('../minigames/hitStay/runtime')],
 ['choicePoker','选择扑克','knockout','资源拍卖','五牌一次换，竞价夺High或Low定义权。','bluff',2,()=>import('../minigames/choicePoker/runtime')],
 ['balanceMancala','平衡播棋','main','空间零和','十四槽播撒，补短板或恶魔盘捧杀。','math',4,()=>import('../minigames/balanceMancala/runtime')],
 ['pointOmok','点数五子棋','knockout','资源拍卖','三路全支付暗标，高价落子争五连。','board',2,()=>import('../minigames/pointOmok/runtime')],
 ['monorail','单轨铁路','knockout','空间零和','双站共轨闭环，无解宣言须经反证。','board',2,()=>import('../minigames/monorail/runtime')],
 ['wallGo2','墙壁围棋 II','knockout','空间零和','方子直行圆子拐角，移子筑墙争领地。','board',2,()=>import('../minigames/wallGo2/runtime')],
 ['grassLaying','铺草坪','main','空间零和','九轮异形拼接，禁贴敌边争实心方。','math',4,()=>import('../minigames/grassLaying/runtime')],
 ['threeStoryOmok','三层五子棋','knockout','空间零和','六角三层叠塔，三条胜线同时逼宫。','board',2,()=>import('../minigames/threeStoryOmok/runtime')],
 ['cardChess','卡牌国际象棋','knockout','空间零和','五卡公开循环，守堡与残局升后。','board',2,()=>import('../minigames/cardChess/runtime')],
 ['cardJanggi','卡牌将棋','knockout','空间零和','暗排五张动物指令，逐对亮卡吃王。','board',2,()=>import('../minigames/cardJanggi/runtime')],
 ['predictionRace','预测竞速','main','心理读心','封存名次，四区竞卡，跨车装槽控速。','bluff',4,()=>import('../minigames/predictionRace/runtime')],
 ['horrorRace','恐怖竞速','main','心理读心','暗藏应援，三区投币，叠怪越坑争前三。','bluff',4,()=>import('../minigames/horrorRace/runtime')],
 ['fruitStand','水果摊','main','资源拍卖','两份经营权，最低价分客流，隐匿换果做局。','social',4,()=>import('../minigames/fruitStand/runtime')],
 ['auctionBingo','拍卖宾果','main','资源拍卖','有限实体硬币竞图案，小额精算连线。','math',4,()=>import('../minigames/auctionBingo/runtime')],
 ['runningMate','竞选搭档','main','信息盲赌','十二选八，叫约暗换，刺客反杀独裁者。','bluff',4,()=>import('../minigames/runningMate/runtime')],
 ['secretNumber','秘密数字','main','信息盲赌','密室四算卡留线索，六轮联立推断再填表。','math',4,()=>import('../minigames/secretNumber/runtime')],
 ['zombieHunt','僵尸狩猎','main','社会困境','八轮配对暗出招，感染、治愈与阵营清算。','social',4,()=>import('../minigames/zombieHunt/runtime')],
 ['rpsChess','猜拳国际象棋','knockout','空间零和','按顶面精确翻滚，落地克制吃子与底线据守。','board',2,()=>import('../minigames/rpsChess/runtime')],
 ['airPoker','空气扑克','knockout','信息盲赌','五轮水下供氧，组牌争氧与天灾反转。','bluff',2,()=>import('../minigames/airPoker/runtime')],
 ['handkerchief','丢手绢','knockout','心理读心','丢下检查争时间差，毒槽累积与分钟陷阱。','bluff',2,()=>import('../minigames/handkerchief/runtime')],
 ['dotty','多蒂游戏','knockout','信息盲赌','秘密封珠，公开区间推总数与塔顶虚报。','math',2,()=>import('../minigames/dotty/runtime')],
 ['blackWhite2','黑与白II','knockout','资源拍卖','九十九点全支付暗标，五盏灯控预算。','bluff',2,()=>import('../minigames/blackWhite2/runtime')],
];
export const GAME_CATALOGUE:readonly GameDescriptor[]=rows.map(([id,name,kind,archetype,description,aiArchetype,minPlayers,loader,maximum],order)=>({id,name,kind,archetype,aiArchetype,description,minPlayers,maxPlayers:maximum??(kind==='main'?8:2),order,loader}));
export interface GameFilter {kind?:CatalogueKind|'all';archetype?:GameArchetype|'all';query?:string}
export function filterGames(games:readonly GameDescriptor[],filter:GameFilter={}):GameDescriptor[]{const q=(filter.query??'').trim().toLocaleLowerCase();return games.filter(g=>(!filter.kind||filter.kind==='all'||g.kind===filter.kind)&&(!filter.archetype||filter.archetype==='all'||g.archetype===filter.archetype)&&(!q||`${g.id} ${g.name} ${g.description} ${g.archetype}`.toLocaleLowerCase().includes(q))).sort((a,b)=>a.order-b.order);}



