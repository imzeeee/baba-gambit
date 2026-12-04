import type {DeathGameMetadata} from '../catalog';
import type {QuickLookCard} from '../../v31/quicklookData';
import type {RulebookDefinition,LoopholeDefinition} from '../../v3/intrigue/rulebookData';
export const JANGGI_RULES=[
 '5×5盘，三盘两胜。双方各1大棋和3卫：大棋在各底行中央，卫在左右及大棋前一格。首盘先手抽定，随后每盘交换先后，开局公示完全平局的优先席。',
 '双方同持鼠、马、猴、象、长颈鹿五张卡。鼠正交1格，马八向日字跳，猴八邻1格，象斜跳2格，鹿直跳2格。所有跳跃可越子，落己子禁止，落敌子吃子。',
 '每个五步循环各自秘密排满五张不同卡并锁定，未锁前可点击整理或随机排序，部分草稿也存档；双方锁定后五张耗尽前不可更改。其他人的未亮顺序始终暗扣。',
 '每步双方同时亮出当前一张，固定先手先走、后手再走。按己卡移动一枚己子；确无该卡合法步才自动跳过。双方走完翻下一对，第五对结束重新暗排。',
 '吃掉敌方大棋，或己大棋抵达敌大棋初始格，立即赢本盘；率先赢两盘获胜。每盘100次行棋或跳过、或同一公开局面第三次重复，依剩子数、大棋距目标近者、公示优先席判盘胜。',
 '本人暗排或行棋窗口每次烧1匹斯，只看敌方下一张尚未亮动物卡。敌序须先锁定，同一暗槽不重复收费，不暴露其余未亮卡；第五对已经全亮时不收费。',
 '可登记后排断链，先吃掉敌卫减少其下一张未亮卡的合法指令。该下一张真正翻开后，若敌方合法走法确已缩减才记破局；只登记、未吃子或猜错不计。',
 '盘面、已亮卡、吃子与比分公开；暗排序列和付费线索只归本人。AI仅用自己的五卡、公开棋盘和对手已亮卡推演，不读取对手其余暗槽。每步战报不中断，盘结算单可复看。',
]as const;
export const JANGGI_QUICK:QuickLookCard={gameId:'cardJanggi',name:'卡牌将棋',kind:'death',goal:'吃掉大棋，或大棋闯入敌王位。',steps:[{icon:'①',text:'五动物暗排并锁定'},{icon:'②',text:'同时亮卡，先后行棋'},{icon:'③',text:'五步再排，赢两盘过关'}],example:{left:'象斜跳两格',right:'落敌大棋格',outcome:'立即赢本盘，暗排不提前翻。'}};
export const JANGGI_LOOPHOLE:LoopholeDefinition={id:'cardJanggi',gameId:'cardJanggi',name:'后排指令断链',clauseId:'cardJanggi:clause-7',clue:'“卡已经封住。先吃掉能执行它的那枚棋子，后头那一手就得另算。”',operation:'本人行棋前登记，吃敌卫缩减下一张未亮卡的合法走法，待翻卡核验才记收益。',cost:'仍须按本步已亮卡合法行棋，预判失误不获收益。'};
export const JANGGI_BOOK:RulebookDefinition={gameId:'cardJanggi',name:'卡牌将棋',kind:'death',clauses:JANGGI_RULES.map((text,i)=>({id:`cardJanggi:clause-${i+1}`,code:`条款 ${i+1}`,text,isLoopholeClause:i===6,...(i===6?{loopholeId:'cardJanggi'}:{})}))};
export const JANGGI_META:DeathGameMetadata={id:'cardJanggi',name:'卡牌将棋',title:'卡牌将棋',kind:'DEATH_MATCH',minPlayers:2,maxPlayers:2,maxRounds:500,rules:JANGGI_RULES,quickLook:JANGGI_QUICK,privileges:{JANGGI_NEXT:{limit:300,description:'下一张未亮敌卡，同一暗槽不重复收费'}}};
