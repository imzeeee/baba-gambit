import type {DeathGameMetadata} from '../catalog';
import type {QuickLookCard} from '../../v31/quicklookData';
import type {RulebookDefinition,LoopholeDefinition} from '../../v3/intrigue/rulebookData';
export const AIR_RULES=[
 '两席各25氧量、独立52张标准牌与5枚公开金属和值。每枚和值由己方五张不重叠初始牌生成，A计1、J/Q/K计11/12/13；花色只参与牌型与灾难判定。',
 '最多五轮。每轮先呼吸消耗1氧量，再各缴1/2/3/4/5递增底注。任何时刻氧量归零立即窒息败；双方同时归零按公示优先席终裁。五轮后依氧量、胜轮、公示优先席破平。',
 '先各暗选一枚未用金属，双方封存后同时亮和值。本轮无论摊牌或弃牌均消耗该金属。首轮下注先手按公开优先顺序另行抽定，此后逐轮交替。',
 '依次过牌、跟注、加注或弃牌。加注增量最多为当前底池的一半向上取整且至少1；须付清差额，不可透支。两次过牌或一次跟注结束下注；投入最后氧量立即窒息，不能靠全压等待救回。',
 '未弃牌者各从己方未用52牌池选五张，点数和必须等于已亮金属。扣除后还须能为己方剩余全部金属拼出互不重叠五牌；会耗尽关键点数的组合拒绝封存，手动、备选及对手均适用。',
 '双方封存后同亮五牌：同花顺、四条、葫芦、同花、顺子、三条、两对、一对、高牌依次比较，再比同级主点与踢脚。A可作2345或10JQK之端点。全同平分池；弃牌局不展示暗牌且不消耗实体牌。',
 '摊牌若双方五牌中至少一张花色与点数完全相同，触发同源灾难。先照牌型分池，再由败方向赢家追加本轮全部已投氧量；不足按实际余量全付并立即窒息，平局不罚。本人下注前每轮可烧1匹斯查对手公开和值的理论最高牌型，不是其实际手牌。',
 '规则不禁止利用独立同源牌组制造灾难。登记同源灾难反制，合法保全余轮、实际用更强牌型撞中同源实体牌且收得追加氧量，才记盲区获益；未摊开的计划和私牌始终不公布。',
]as const;
export const AIR_QUICK:QuickLookCard={gameId:'airPoker',name:'空气扑克',kind:'death',goal:'保住氧量，用五牌争池并防同源灾难。',steps:[{icon:'①',text:'暗选金属同亮和值'},{icon:'②',text:'跟注或弃牌保氧'},{icon:'③',text:'五牌凑和同步摊牌'}],example:{left:'同源牌触发灾难',right:'赢家收池再收罚氧',outcome:'五轮比余氧，归零立即败。'}};
export const AIR_LOOPHOLE:LoopholeDefinition={id:'airPoker',gameId:'airPoker',name:'同源灾难反制',clauseId:'airPoker:clause-8',clue:'“两副牌来自同一个模子。你能凑出的那张，对面也可能有。”',operation:'先登记，按公开已用牌推算同源风险，以更强五牌实际撞出灾难并收到追加氧量。',cost:'必须凑准和值并保全己方所有余轮；不能查看未摊私牌。'};
export const AIR_BOOK:RulebookDefinition={gameId:'airPoker',name:'空气扑克',kind:'death',clauses:AIR_RULES.map((text,i)=>({id:`airPoker:clause-${i+1}`,code:`条款 ${i+1}`,text,isLoopholeClause:i===7,...(i===7?{loopholeId:'airPoker'}:{})}))};
export const AIR_META:DeathGameMetadata={id:'airPoker',name:'空气扑克',title:'空气扑克',kind:'DEATH_MATCH',minPlayers:2,maxPlayers:2,maxRounds:5,rules:AIR_RULES,quickLook:AIR_QUICK,privileges:{AIR_CATEGORY:{limit:5,description:'每轮下注前查公开和值的理论最高牌型，不揭实际五牌'}}};
