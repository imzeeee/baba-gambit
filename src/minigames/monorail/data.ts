import type {DeathGameMetadata} from '../catalog';
import type {QuickLookCard} from '../../v31/quicklookData';
import type {RulebookDefinition,LoopholeDefinition} from '../../v3/intrigue/rulebookData';
export const RAIL_RULES=[
 '7×7盘，中央两座水平双口车站固定相接，双方共用16块轨道。直轨或90°弯轨可旋转，无分叉；开局公示先手。',
 '每回合一次铺1至3块。所有新块须同行或同列且连续，占空格；新旧开口必须接通，不能指向边界或邻轨封口。盘面始终为一条连通双端路径。',
 '只要全部已铺轨和双站恰成唯一无悬口闭环，刚铺轨者立即赢。可不耗尽16块，未使用的板块不必加入回路。',
 '回合初未铺任何块时可宣Impossible。以剩余块数在盘内核验：确实无法闭环则宣言方赢；仍有解则宣言方输，并展示一组虚线闭环反证。',
 '16块用尽仍未闭环，最后铺块者输。没有空操作或跳过；无可铺之处可宣Impossible。已开始预摆必须先清空，才能宣言或诊断。',
 '每回合初烧1匹斯，只返回存在闭环解或已无解，不提供具体拼法。每回合最多一次，重复、无币、禁烧或终局后不收费。',
 '允许先登记端口逼困，利用边角和余轨限制使对手走进死局；随后真实喊中无解才记破局。宣言被反证不能获益。',
 '所有轨道、开放端口、共用剩余块与战报均公开。仅付费诊断读数归本人；对手不读取该读数，仍可依公开盘面独立推演。',
]as const;
export const RAIL_QUICK:QuickLookCard={gameId:'monorail',name:'单轨铁路',kind:'death',goal:'接成唯一闭环，或喊中无解。',steps:[{icon:'①',text:'同线铺一至三块轨道'},{icon:'②',text:'旋转双口，接通双站'},{icon:'③',text:'宣无解，错喊即落败'}],example:{left:'还剩2块',right:'闭环至少还需四块轨道',outcome:'余轨不足，宣无解就赢。'}};
export const RAIL_LOOPHOLE:LoopholeDefinition={id:'monorail',gameId:'monorail',name:'端口逼困',clauseId:'monorail:clause-7',clue:'“轨道够不够，不看格子有多空。两头绕不过去，就没得接。”',operation:'登记后利用公开端口与剩余轨数推断，真实宣中Impossible无解。',cost:'可解时宣言立刻输，闭环反证公开。'};
export const RAIL_BOOK:RulebookDefinition={gameId:'monorail',name:'单轨铁路',kind:'death',clauses:RAIL_RULES.map((text,i)=>({id:`monorail:clause-${i+1}`,code:`条款 ${i+1}`,text,isLoopholeClause:i===6,...(i===6?{loopholeId:'monorail'}:{})}))};
export const RAIL_META:DeathGameMetadata={id:'monorail',name:'单轨铁路',title:'单轨铁路',kind:'DEATH_MATCH',minPlayers:2,maxPlayers:2,maxRounds:17,rules:RAIL_RULES,quickLook:RAIL_QUICK,privileges:{RAIL_DIAG:{limit:16,description:'本回合初只诊断是否存在闭环解'}}};
