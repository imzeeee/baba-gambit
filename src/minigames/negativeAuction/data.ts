import type {MainGameMetadata} from '../catalog';
import type {QuickLookCard} from '../../v31/quicklookData';
import type {RulebookDefinition,LoopholeDefinition} from '../../v3/intrigue/rulebookData';
export const NEGATIVE_RULES=[
 '4至8人各领9枚局内筹码。牌组为−3至−35共33张，秘密随机移走2张，其余31张逐张公开拍卖。移走牌与未来牌序不公示，刷新不重新洗牌。',
 '轮到本人时二选一：支付1枚筹码放在牌上并拒收，交由下一席决定；或收下当前负数牌与牌上全部筹码。筹码为0时必须收牌，不得赊欠或跳过。',
 '收牌者继续首先面对下一张。每张牌有人收下才结算并进入下一轮；31张牌全部收完后统一按总分排名，没有单轮退席。',
 '计分时，自己收下的连续数字合并为一段，每段只扣绝对值最小的那张。例如−8、−9、−10仅扣8分；−8与−10缺−9则合计扣18分。剩余每枚筹码加1分。',
 '总分越高排名越前。同分先比剩余筹码，多者在前；再按入局编号、参赛ID稳定排序。筹码只在各席与牌面之间转移，不额外增发。',
 '每张牌仅一次烧1枚匹斯，可任选当前牌相邻的一个有效牌号，私下核验该牌是否属于开局移走的两张，只回答是或否。越界、禁烧、重复或无匹斯时不扣费。',
 '条款未禁止为了连号主动拒收并收取他席后续支付的筹码。本人已有相邻牌时可登记“连号挤兑”；本轮最终自己收牌，且所得牌面筹码超过本人本轮支出，才记真实获益。对手也可抢先收牌反制。',
] as const;
export const NEGATIVE_QUICK:QuickLookCard={gameId:'negativeAuction',name:'负数拍卖',kind:'main',goal:'收连号减负分，筹码留到最后。',steps:[{icon:'①',text:'看负数牌与附带筹码'},{icon:'②',text:'付一拒收，或全收下'},{icon:'③',text:'连号并段，余筹加分'}],example:{left:'−8、−9、−10',right:'余筹5枚',outcome:'连号只扣8分，合计−3分。'}};
export const NEGATIVE_LOOPHOLE:LoopholeDefinition={id:'negativeAuction',gameId:'negativeAuction',name:'连号挤兑榨筹',clauseId:'negativeAuction:clause-7',clue:'“那张牌能接成一段，不一定得现在拿。让他们先往上面放筹码——也得防着别人截走。”',operation:'已有相邻牌且轮到本人时登记；至少拒收一次，再于本轮收回牌与他席额外支付的筹码。',cost:'每次拒收仍付1筹码；对手可以直接收走，登记不保证成交。'};
export const NEGATIVE_BOOK:RulebookDefinition={gameId:'negativeAuction',name:'负数拍卖',kind:'main',clauses:NEGATIVE_RULES.map((text,i)=>({id:`negativeAuction:clause-${i+1}`,code:`条款 ${String(i+1).padStart(2,'0')}`,text,isLoopholeClause:i===6,...(i===6?{loopholeId:'negativeAuction'}:{})}))};
export const NEGATIVE_META:MainGameMetadata={id:'negativeAuction',name:'负数拍卖',title:'负数拍卖',kind:'MAIN_MATCH',minPlayers:4,maxPlayers:8,initialTempChips:0,maxWinners:1,reward:'PODIUM',breachScope:'NO_ATTACK',maxRounds:31,privileges:{NEGATIVE_GAP:{limit:31,perRound:true,description:'每张牌一次，私验一个相邻牌号是否被移走'}},quickLook:NEGATIVE_QUICK,rules:NEGATIVE_RULES,ruleSummary:'31张负数牌，付1拒收或全收；连号只计最小绝对值，余筹每枚加1分。',proposalTemplates:[]};
