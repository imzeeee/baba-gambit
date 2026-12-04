import type {DeathGameMetadata} from '../catalog';
import type {QuickLookCard} from '../../v31/quicklookData';
import type {RulebookDefinition,LoopholeDefinition} from '../../v3/intrigue/rulebookData';
export const E_CARD_RULES=[
 '双方各20筹码，共6轮；开局按编号种子确定皇帝方，前3轮阵营不变，第4轮起互换皇帝与奴隶。筹码归零提前结束；6轮后比筹码，同筹由开局公示的优先席获胜。',
 '每轮重新发5张：皇帝方1张皇帝、4张市民；奴隶方1张奴隶、4张市民。皇帝胜市民、市民胜奴隶、奴隶胜皇帝；市民同出则双方弃掉该张，继续本轮下一张，押注不重定。',
 '每张双方各自秘密选择一张，封齐后统一揭晓。条款不规定王牌必须第几张出；可以先用市民消耗，改变对方对王牌时机的判断。对方未揭卡槽与剩余暗牌不公开。',
 '开轮仅由奴隶方选择1至5筹码押注，不能超过自己余额。皇帝获胜，从奴隶处转入1倍押注；奴隶获胜，从皇帝处转入5倍押注。无底注、无其他暗扣，市民对消不转筹码。',
 '全部赔付以输方当时实际余额为上限，无负债、无追加铸币。例如奴隶押3胜皇帝，实收15；押5而皇帝只剩20，实收20并令皇帝归零。40筹码全程守恒。',
 '每张双方封槽后、揭晓前可烧1匹斯，仅得对方当前槽是否王牌的布尔线索。也可在对手已封槽而自己尚未出牌时使用；每槽一次，禁烧、无币、重复或未封槽不收费。',
 '获得本槽探测后，若自己已封牌，可免费改选一次再揭晓；不能改对手卡槽，也不能看其余手牌排列。改选记录、已付匹斯和线索均保存，刷新不返还次数。',
 '市民延迟钓王：首张揭晓前可登记本轮计划；只有本人作为奴隶，真实对消至少两张市民后再以奴隶击败皇帝，才记盲区破局。登记本身不加筹码、不保证对方跟出市民。',
] as const;
export const E_CARD_QUICK_LOOK:QuickLookCard={gameId:'eCard',name:'E 卡',kind:'death',goal:'六轮读出王牌时机，保住筹码。',steps:[{icon:'①',text:'奴隶先押一至五筹'},{icon:'②',text:'暗扣一张同步翻开'},{icon:'③',text:'市民同出继续对决'}],example:{left:'奴隶对皇帝',right:'押3得15筹',outcome:'皇帝胜得3筹；同民继续，第4轮换边。'}};
export const E_CARD_LOOPHOLE:LoopholeDefinition={id:'eCard',gameId:'eCard',name:'市民延迟钓王',clauseId:'eCard:clause-3',clue:'“只写了每次压一张，没说那张特别的牌必须先出。先用两张市民，看看他还沉不沉得住气。”',operation:'首张揭晓前登记计划；作为奴隶先让至少两张市民对消，再以奴隶抓住皇帝，按原5倍赔率获益后记入图鉴。',cost:'登记不收费、不另加分；对消期间仍可能被对手提前出皇帝打断。'};
export const E_CARD_RULEBOOK:RulebookDefinition={gameId:'eCard',name:'E 卡',kind:'death',clauses:E_CARD_RULES.map((text,i)=>({id:`eCard:clause-${i+1}`,code:`条款 ${String(i+1).padStart(2,'0')}`,text,isLoopholeClause:i===2,...(i===2?{loopholeId:'eCard'}:{})}))};
export const E_CARD_META:DeathGameMetadata={id:'eCard',name:'E 卡',title:'E 卡',kind:'DEATH_MATCH',minPlayers:2,maxPlayers:2,maxRounds:6,rules:E_CARD_RULES,quickLook:E_CARD_QUICK_LOOK,privileges:{ECARD_PEEK:{limit:30,description:'探测当槽是否王牌，每张一次'}}};
