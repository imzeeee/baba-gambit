import type {MainGameMetadata} from '../catalog';
import type {QuickLookCard} from '../../v31/quicklookData';
import type {RulebookDefinition,LoopholeDefinition} from '../../v3/intrigue/rulebookData';
export const HORROR_RULES=[
 '4至8席，五只怪物各自在起点0独立站位，尚未叠放。终点12，水坑为6与11。每席开局秘密应援两只不同怪物；中途不可更换，应援组合仅本人可见。',
 '最多10轮。每轮先将全桌3×人数枚怪物币均衡配成牌堆，五类数量相差至多1，再洗混私发每人3枚，允许同类重复。本人将三枚币分别暗投1、2、3步区，可全部投同一区；全部锁定才同时公开本轮币与投向。',
 '依1、2、3步区核票。只看该区每只怪物的币数，最高票若并列，那一级全部作废，依次顺延至下一档唯一正票怪物。0票永不胜出，无唯一正票则该区无人前进；已冲线怪物仍可得票，但不再移动。',
 '胜出怪物按区域前进1、2或3格。叠堆自底至顶：移下层带走它上面的全部怪物，移上层不带下层；到已有怪物的位置即叠在原堆顶部。途中首次到6或11立刻停下，余步作废；从水坑出发不受起点水坑阻挡。',
 '至少三只冲线或10轮后终裁。冲线先后优先；同次携带冲线按堆顶至底依次记名。某区结算达到三只冲线后，后续区域立即封盘。未冲线者按位置远者先，同堆顶部先；不同堆同位按开局公示怪物顺序。',
 '怪物前3名分别值3、2、1分，其余0分，每席两只应援合计。相同总分比应援中最好名次，再同按开局公示座次。唯有整场终裁后公开全员两只应援；中盘仅本人可见暂列分，不发布对手应援积分。',
 '投币没有必须支持己方怪物的限制。可故意补出高票并列，取消领跑怪物，让低票唯一的己方怪物顺延前进。须本人实际改变他怪独赢为作废并列、且己方怪物真实获移，才计平票冷门顺延破局；只登记不算获益。',
 '本人投币前，每轮最多烧1匹斯查一名对手的一只应援；同一目标整场只解一只，永不解第二只。禁烧、无币、已查目标或重复操作不收费。当前票未公开前不得透视投向，后续币永不提前公开；刷新保留投币、堆叠、查询凭据与私密应援。',
]as const;
export const HORROR_QUICK:QuickLookCard={gameId:'horrorRace',name:'恐怖竞速',kind:'main',goal:'暗投三币，应援怪物挤进前三。',steps:[{icon:'①',text:'秘密应援两怪'},{icon:'②',text:'三币分投步数区'},{icon:'③',text:'唯一正票前进叠堆'}],example:{left:'甲3票／乙3票',right:'丙2票独胜',outcome:'高票作废，丙顺延；前三值3／2／1分。'}};
export const HORROR_LOOPHOLE:LoopholeDefinition={id:'horrorRace',gameId:'horrorRace',name:'平票冷门顺延',clauseId:'horrorRace:clause-7',clue:'“最高那一档都一样多，就全不算。你真想让它走，未必该把票投给它。”',operation:'补票制造领跑怪物的高票并列，让低一档唯一正票的应援怪物真实获移。',cost:'三枚币照常消耗；猜错别人的暗投可能反而推走对手。'};
export const HORROR_BOOK:RulebookDefinition={gameId:'horrorRace',name:'恐怖竞速',kind:'main',clauses:HORROR_RULES.map((text,i)=>({id:`horrorRace:clause-${i+1}`,code:`条款 ${i+1}`,text,isLoopholeClause:i===6,...(i===6?{loopholeId:'horrorRace'}:{})}))};
export const HORROR_META:MainGameMetadata={id:'horrorRace',name:'恐怖竞速',title:'恐怖竞速',kind:'MAIN_MATCH',minPlayers:4,maxPlayers:8,initialTempChips:0,maxWinners:1,reward:'PODIUM',breachScope:'NO_ATTACK',maxRounds:10,privileges:{HORROR_SUPPORT:{limit:10,perRound:true,description:'本人投币前，查对手的一只应援，同目标整场一次'}},quickLook:HORROR_QUICK,rules:HORROR_RULES,ruleSummary:'应援两怪，三枚私币分投1／2／3步区；高票并列作废顺延，叠堆携带，水坑刹停，前三3／2／1分。',proposalTemplates:[]};
