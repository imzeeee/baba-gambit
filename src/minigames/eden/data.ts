import type {MainGameMetadata} from '../catalog';
import type {QuickLookCard} from '../../v31/quicklookData';
import type {RulebookDefinition,LoopholeDefinition} from '../../v3/intrigue/rulebookData';
export const EDEN_RULES=[
 '4至8人，初始账户各0亿，最多8轮。每轮仍在席者各投一枚红、金或银苹果，退席者不再投票。亿为整数记账单位，不是匹斯，也不直接改变赛季全局存活名单。',
 '进入密室前，玩家本轮可喊话一次，或直接略过喊话。随后各席独立封票，封票不可修改。开箱仅公开三色总票数、各席账户变动及唯一红票身份；其余个人投票继续保密。',
 '全员投红：各入账1亿。至少两枚红且仅一枚金或银：唯一非红入账2亿，其余红票各扣1亿。',
 '至少两枚红且金银合计至少两枚：所有金银各入账1亿，所有红票各扣1亿。',
 '仅一枚红时，无论其余金银怎样分布，孤红独扣10亿并公开身份，其他各入账1亿。两人残局也优先执行孤红条款。可利用公开红票滑坡或合法查红后转投金银；条款未要求跟随喊话，只有真实避免孤红并获利才记破局。',
 '没有红票：全同金或全同银，各扣1亿；金银并存时，多数色各入账1亿、少数色各扣1亿；金银同票则全场0变动。',
 '账户累计≤−5亿当场失乐园退席，本场不再投票。有效席只剩一人或全员退席，立即终止；否则第8轮终止。存活者优先，存活者按余额高者；退席者按退场较晚、余额较高者；仍同则公开号升序。无人存活也按此顺序终裁，不重开。',
 '每轮本人封票前可烧1枚匹斯核查一名已封票对手是否投红，只返回投红/非红，不区分金银、不查其他席。每轮仅一次；无币、禁烧、退席、重复或未进密室不扣费。喊话不能在查红后重开投票。',
] as const;
export const EDEN_QUICK:QuickLookCard={gameId:'eden',name:'伊甸园游戏',kind:'main',goal:'避开孤红，八轮保住账户。',steps:[{icon:'①',text:'喊话或直接进密室'},{icon:'②',text:'秘密投红、金、银'},{icon:'③',text:'开箱计账，失乐园退席'}],example:{left:'仅你投红：−10亿',right:'其余金银：各+1亿',outcome:'余额≤−5，本场退席。'}};
export const EDEN_LOOPHOLE:LoopholeDefinition={id:'eden',gameId:'eden',name:'孤红窗口跳车',clauseId:'eden:clause-5',clue:'“箱里上轮才两枚红。还等那声全红，就只剩你一个人替他们垫账了。”',operation:'封票前登记；在上轮红票≤2或合法查出对手非红后转投金银，本轮红票≤1且本人真实入账才记成功。',cost:'不改票、不免罚；必须承担选错金银阵营的风险。'};
export const EDEN_BOOK:RulebookDefinition={gameId:'eden',name:'伊甸园游戏',kind:'main',clauses:EDEN_RULES.map((text,i)=>({id:`eden:clause-${i+1}`,code:`条款 ${String(i+1).padStart(2,'0')}`,text,isLoopholeClause:i===4,...(i===4?{loopholeId:'eden'}:{})}))};
export const EDEN_META:MainGameMetadata={id:'eden',name:'伊甸园游戏',title:'伊甸园游戏',kind:'MAIN_MATCH',minPlayers:4,maxPlayers:8,initialTempChips:0,maxWinners:1,reward:'PODIUM',breachScope:'COOP_VOTE',maxRounds:8,privileges:{EDEN_RED:{limit:8,perRound:true,description:'每轮封票前核查一名对手是否投红，不区分金银'}},quickLook:EDEN_QUICK,rules:EDEN_RULES,ruleSummary:'八轮秘密投三色苹果，仅开总票；全红互利，孤红独罚10亿，账户≤−5亿本场退席。',proposalTemplates:[]};
