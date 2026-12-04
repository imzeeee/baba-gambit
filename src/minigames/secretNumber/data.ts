import type {MainGameMetadata} from '../catalog';
import type {QuickLookCard} from '../../v31/quicklookData';
import type {RulebookDefinition,LoopholeDefinition} from '../../v3/intrigue/rulebookData';
export const NUMBER_RULES=[
 '四至八席，各随机封存一个1至100且互不相同的整数。任何席连自己的数也不知道。各持加、乘、除、零卡各两张，六轮密室核算后终局填表，终局前不公开真实数字。',
 '本人每轮选一个对手和双方都有余量的一种卡，同时各耗一张。其余席按轮换顺序后台配对，每席每轮至多一次。奇数或已无共同卡者轮空，不扣卡不补卡；本人有共同卡时不能主动轮空。全场只公开配对与卡种。',
 '加卡返回精确和；和小于20只给3至19区间，大于180只给181至199区间，20和180仍精确。乘卡仅返回乘积个位0至9。除卡返回较大数除较小数的向下取整整数商。',
 '零卡只数严格介于两数之间的整十数10、20、…、90，两端不算。例如10与20返回0，9与21返回2。每次结果仅参与密室的两席持有，不能查阅其他密室的答案。',
 '草稿器只按本人亲历回执、已买属性与数字互异约束筛选。可选单条回执或全部交集，切换目标并手动划除候选；划除仅是本人草稿，不会改变真数，也不自动提交答案。候选不保证已唯一锁定。',
 '终局同步封表：自数可留空得0，猜中加5，猜错扣5；另可选猜最多两名不同他席，每中一席本人加3、目标扣2，猜错不扣。总分高者先，完全同分按开局公示座次；全部交卷后才公开各席真实数。',
 '本人配对或终局填表前可烧1匹斯买己数属性，整局最多两次且每轮一次：首次知奇偶及是否大于50，第二次知精确十位区间，1至9按0至9、100按100至100。错误窗口、重复、无币或禁烧均不扣费。',
 '不禁止与同一对象跨轮换卡核算。以加与除的合法回执联立，同时唯一锁定己数及该对手，并在终局双双猜中，才记联立核查破局；登记不保证得分，不得用旁人的私密回执补齐方程。',
]as const;
export const NUMBER_QUICK:QuickLookCard={gameId:'secretNumber',name:'秘密数字',kind:'main',goal:'六轮核算，推回自己的秘密数。',steps:[{icon:'①',text:'选同卡对手进密室'},{icon:'②',text:'凭本人回执划候选'},{icon:'③',text:'终局猜己数与两人'}],example:{left:'自己猜中＋5',right:'猜中他席＋3',outcome:'被猜中扣2；己数留空可止损。'}};
export const NUMBER_LOOPHOLE:LoopholeDefinition={id:'secretNumber',gameId:'secretNumber',name:'联立核查',clauseId:'secretNumber:clause-8',clue:'“一次查和，一次查倍数。你们进的是两间屋，算的还是那两个数。”',operation:'跨轮与同一席使用加、除回执，将两个候选集都收紧至唯一数，终局同时猜中。',cost:'双方对应卡照常消耗，密室回执不会向第三席公开。'};
export const NUMBER_BOOK:RulebookDefinition={gameId:'secretNumber',name:'秘密数字',kind:'main',clauses:NUMBER_RULES.map((text,i)=>({id:`secretNumber:clause-${i+1}`,code:`条款 ${i+1}`,text,isLoopholeClause:i===7,...(i===7?{loopholeId:'secretNumber'}:{})}))};
export const NUMBER_META:MainGameMetadata={id:'secretNumber',name:'秘密数字',title:'秘密数字',kind:'MAIN_MATCH',minPlayers:4,maxPlayers:8,initialTempChips:0,maxWinners:1,reward:'PODIUM',breachScope:'NO_ATTACK',maxRounds:7,privileges:{NUMBER_TRAIT:{limit:2,perRound:true,description:'两层己数属性：奇偶及过半，再查十位区间'}},rules:NUMBER_RULES,quickLook:NUMBER_QUICK,ruleSummary:'各有未知数字，六轮共同卡配对核算；以本人回执筛数，终局自猜及狙击两席。',proposalTemplates:[]};
