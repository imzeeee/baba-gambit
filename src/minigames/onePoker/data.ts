import type {QuickLookCard} from '../../v31/quicklookData';
import type {DeathGameMetadata} from '../catalog';
import type {RulebookDefinition,LoopholeDefinition} from '../../v3/intrigue/rulebookData';
export const ONE_RULES:readonly string[]=[
 '两人各20筹码，标准52张牌仅保留点数2至A各四张。最多10手或任一方结算后归零结束。每人两张暗牌；每手交1底注，双方可匹配余额不足时停止发牌，无边池。',
 '桌面实时公开双方两张手牌的Up／Down张数。Up为8、9、10、J、Q、K、A，Down为2至7；只公布张数，不公开点数或另一人的已暗扣选择。',
 '每手双方秘密从两张中选一张出战。先手首手按种子决定并公示，此后逐手交替。选牌后按顺位过牌、跟注、加注1至5或弃牌，每手最多4次加注，不得超过双方可匹配余额。',
 '双方完成过牌或跟注后同步亮出本手出战牌。A最大、2最小，唯一例外是2对A时2获胜。相同点数底池不退、全部滚存下一手；弃牌不公开任何未摊暗牌。',
 '允许持双Down者公开声称留有2，但声明不证明真实点数、不强制对方弃牌。只有正常赢池且确为2反杀A，或对方主动弃牌才登记双Down钓A，不凭声明加发筹码。',
 '每手结束只消耗本手暗扣的牌（弃牌也消耗），未选的牌仍在手内。下一手从剩余牌库补一张恢复两张；牌库耗尽只洗回弃牌，不得复制仍在手中的牌。',
 '每手本人行动窗口最多一次烧1匹斯，从对手当前两牌中按种子私抽一张，仅告知2–4／5–7／8–10／J–A区间，不告诉位置、具体点数或是否被选中。错过窗口、重复、禁烧或余额不足不收费。',
 '十手后按余筹较多者胜。最后一手仍平局，悬空底池全部归开局明示的种子优先席，再比余筹；完全同筹也由该席胜。全程40筹码守恒，不将局内筹码兑换匹斯。',
];
export const ONE_QUICK_LOOK:QuickLookCard={gameId:'onePoker',name:'单张扑克',kind:'death',goal:'十手争筹码，留住一张底牌。',steps:[{icon:'①',text:'看Up／Down灯牌'},{icon:'②',text:'两张暗选一张下注'},{icon:'③',text:'亮牌比大小补一张'}],example:{left:'2 对 A',right:'2逆转获胜',outcome:'同点滚池；弃牌不亮暗牌，十手比余筹。'}};
export const ONE_LOOPHOLE:LoopholeDefinition={id:'onePoker',gameId:'onePoker',name:'双Down钓A',clauseId:'onePoker:clause-5',clue:'“两张Down不一定有2。可拿A的人总得把这笔风险算进去。”',operation:'手持双Down时在本手声明留2，随后按正常选牌与下注；真实2胜A或逼对方弃牌取得底池才记成功。',cost:'每手声明一次，不收匹斯，不改变牌面和胜负。'};
export const ONE_META:DeathGameMetadata={id:'onePoker',name:'单张扑克',title:'单张扑克',kind:'DEATH_MATCH',minPlayers:2,maxPlayers:2,maxRounds:10,quickLook:ONE_QUICK_LOOK,rules:ONE_RULES,privileges:{ONE_PEEK:{limit:10,description:'每手一次，仅探随机一张对方暗牌的细分区间'}}};
export const ONE_RULEBOOK:RulebookDefinition={gameId:'onePoker',name:'单张扑克',kind:'death',clauses:ONE_RULES.map((text,i)=>({id:`onePoker:clause-${i+1}`,code:`条款 ${String(i+1).padStart(2,'0')}`,text,isLoopholeClause:i===4,...(i===4?{loopholeId:'onePoker'}:{})}))};
