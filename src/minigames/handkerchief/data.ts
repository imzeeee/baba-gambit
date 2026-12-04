import type {DeathGameMetadata} from '../catalog';
import type {QuickLookCard} from '../../v31/quicklookData';
import type {RulebookDefinition,LoopholeDefinition} from '../../v3/intrigue/rulebookData';
export const HAND_RULES=[
 '两席各从0秒毒槽开始，四大轮共八半场；每半场轮换D丢下与C检查，首位丢下者和最终同额优先席开局公示。每人恰好四次检查。',
 '标准世界钟每半场60秒。D秘密锁定1至60秒丢下，C秘密锁定1至60秒检查；C检查时D已丢下，即tC≥tD，检查成功，差额tC−tD累入C毒槽。相同时间是成功。',
 'C提前检查或到分钟终点仍未检查，注射量为60秒加检查前毒槽。注射量小于300秒则复苏，原毒槽永久再加60秒；注射量达到或超过300秒立即败。成功累积毒槽本身不直接触发死亡。',
 '每半场严格以标准世界时该分钟终点为准，含天文闰秒。种子在第6或第7半场安插恰一次61秒分钟，预先不通知；公共钟到60秒才显多出一拍并允许锁定61秒。D在61秒丢而C在60秒查属于提前检查。',
 '实时操作一现实秒等于四游戏秒，D开始后松手丢下，C开始后点击检查；时间以已到达的整数拍封存。直填模式同一秒数同一结算，核对分钟终点只公开本分钟，不可倒填早于当前钟面的时间。',
 '实时拟投每一游戏秒封存；刷新或切换模式将已计时落点结算一次，不回拨、不重抽。每半场封盘后双方时点及注射回执公开，未来计划与未来闰秒仍不公开。八半场后依毒槽低、成功检查多、公示优先席破平。',
 '本人封盘前每半场最多烧1匹斯：当C时仅查D计划是否不晚于30秒；当D时仅查C是否不晚于30秒。终点跟钟一律属于晚段，不报精确时点，不暴露未来分钟。无币、禁烧、重复及封盘后不收费。',
 '规则不禁止D等待已公开的61秒再丢下。先登记分钟陷阱，实际遇到加秒且61秒落下诱中60秒检查，并最终赢局才计获益。也允许累积毒槽施压；初始0且仅四次检查，正常八半场最多累积240秒，300秒为统一复苏上限。',
]as const;
export const HAND_QUICK:QuickLookCard={gameId:'handkerchief',name:'丢手绢',kind:'death',goal:'八半场轮换，毒槽低者胜。',steps:[{icon:'①',text:'按住计时或直填'},{icon:'②',text:'检查不早于丢下'},{icon:'③',text:'失败注射六十加旧毒'}],example:{left:'丢下40秒',right:'检查45秒',outcome:'成功毒槽加5秒；早查加60。'}};
export const HAND_LOOPHOLE:LoopholeDefinition={id:'handkerchief',gameId:'handkerchief',name:'分钟终点陷阱',clauseId:'handkerchief:clause-8',clue:'“那只钟偶尔会多走一拍。先别回头，听清最后一声。”',operation:'登记后核对当前分钟，在真实加秒半场61秒丢下，诱中对手60秒检查并赢局。',cost:'必须等当前世界钟确实走到60秒后才能选择61；下一半场不保留。'};
export const HAND_BOOK:RulebookDefinition={gameId:'handkerchief',name:'丢手绢',kind:'death',clauses:HAND_RULES.map((text,i)=>({id:`handkerchief:clause-${i+1}`,code:`条款 ${i+1}`,text,isLoopholeClause:i===7,...(i===7?{loopholeId:'handkerchief'}:{})}))};
export const HAND_META:DeathGameMetadata={id:'handkerchief',name:'丢手绢',title:'丢手绢',kind:'DEATH_MATCH',minPlayers:2,maxPlayers:2,maxRounds:8,rules:HAND_RULES,quickLook:HAND_QUICK,privileges:{HAND_TIMING:{limit:8,description:'每半场一次，只查对手前30秒／后段倾向'}}};
