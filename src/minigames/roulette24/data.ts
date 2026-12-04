import type {DeathGameMetadata} from '../catalog';
import type {QuickLookCard} from '../../v31/quicklookData';
import type {RulebookDefinition,LoopholeDefinition} from '../../v3/intrigue/rulebookData';
export const R24_RULES=[
 '双方150筹码，各秘密标三个不同的1至24槽。真人先埋，后手冲突槽由种子改签至未占槽，保留其合法原位，最终恰六实弹。每人仅知本人最终坐标与相对间隔，不看敌方坐标。',
 '荷官只在装填后秘密旋转一次起点，以后逐格前进，不重洗。环上展示的是已走序号，不是原始坐标，自己埋弹也不能凭槽号直接知道下一发。',
 '扣扳机推进一格、连续跳过归零。空枪由扣者收走桌面旧池；响枪由扣者转给对手50筹码（余额不足以余额为限），对手另收桌面旧池，不从扣者重复扣旧池。',
 '跳过不动弹膛，支付依次1、2、4、8、16至桌池，交给对方。连续第五跳累计31全部由荷官没收，推进一格且不击发，不公开越过槽真假，跳过计数归零。余额不够不能跳。',
 '六发实弹真正击发、24格全部走过或任一方归零即终止。终止时未结池归仍有筹码一方；按筹码多者胜，同筹按响枪较少者，再按开局公示优先席。筹码加桌池加荷官没收恒等300。',
 '本人行动时每个当前格可烧1匹斯，读取当前与其后尚未走过的至多三格是否有实弹，仅布尔值。已付同格不得重复，跳过不刷新；无币、禁烧或错窗口不收。',
 '允许利用公开历史与本人埋弹相对间隔钓鱼；登记后在空枪真实收回至少15旧池才记安全窗破局，不改变弹序与分配。未知越过格不能用余实弹数反推，公示仅六减已响枪的账面数。',
 '双方轮流行动，射空、响枪赔付、跳费及没收有明确回执。AI只依据本人埋弹、公开结果与本人合法预警估计所有可能起点，不读取真实起点或敌方坐标。刷新保存原弹序及付费凭据。',
] as const;
export const R24_QUICK:QuickLookCard={gameId:'roulette24',name:'24 发俄罗斯轮盘',kind:'death',goal:'算弹间距，保住更多筹码。',steps:[{icon:'①',text:'各埋三弹，起点封存'},{icon:'②',text:'扣枪或付递增跳过费'},{icon:'③',text:'空收池，响枪赔五十'}],example:{left:'连跳1＋2＋4＋8',right:'第五次付16',outcome:'没收31并越格；弹性封存。'}};
export const R24_LOOPHOLE:LoopholeDefinition={id:'roulette24',gameId:'roulette24',name:'安全窗钓鱼',clauseId:'roulette24:clause-7',clue:'“连空的距离，和你自己埋的三发总能对上几个起点。”',operation:'本人行动时登记，在公开历史支持的安全窗射空并收至少15旧池。',cost:'仍承担响枪赔付风险，登记不改变弹序。'};
export const R24_BOOK:RulebookDefinition={gameId:'roulette24',name:'24 发俄罗斯轮盘',kind:'death',clauses:R24_RULES.map((text,i)=>({id:`roulette24:clause-${i+1}`,code:`条款 ${i+1}`,text,isLoopholeClause:i===6,...(i===6?{loopholeId:'roulette24'}:{})}))};
export const R24_META:DeathGameMetadata={id:'roulette24',name:'24 发俄罗斯轮盘',title:'24 发俄罗斯轮盘',kind:'DEATH_MATCH',minPlayers:2,maxPlayers:2,maxRounds:24,rules:R24_RULES,quickLook:R24_QUICK,privileges:{R24_SCAN:{limit:24,description:'当前格一次，读未来三格含实弹布尔预警'}}};

