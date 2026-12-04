import type {DeathGameMetadata} from '../catalog';
import type {QuickLookCard} from '../../v31/quicklookData';
import type {RulebookDefinition,LoopholeDefinition} from '../../v3/intrigue/rulebookData';
export const DOUBLE_RULES=[
 '两人各30筹码，最多8手或一方归零结束。每手双方各交1底注，首手先手由种子确定，之后逐手互换；终场筹码相同时依开局公开的优先席裁决。60筹码全程守恒。',
 '专用50张牌包含全部1至10正面与异奇偶背面的组合，每种正面对应5种异奇偶背面。本手两张无放回发牌，双方正面公开；背面仅本人、合法透视者或本手实际摊牌授权者可见。',
 '先手先选择正面或背面作为本手对决面，再下注。普通过牌、跟注、加注1至5或弃牌；双方过牌或跟足即摊牌，同点平分底池。每手最多4次加注，无边池，下注不得超过双方可匹配余额。',
 '任一方可在自己下注时先宣告双面下注，追加额为当前最高注额的两倍（尚未下注按1算），并先跟足旧差额。本手只允许一方宣告；对手只能跟足或弃牌，不能再加注，宣告者不得撤回。',
 '双面宣告者须正面和背面都严格大于对方所选面对决数才胜；任一面相等也算失败。成功收底池并从对方另夺10筹码赏金；失败则对方收底池并另获等于底池的赔款，合计双倍底池。',
 '双面下注前须预留全部清算额：宣告者跟足后仍能支付一个最终底池的额外赔款，对手跟足后仍留10赏金。任一余额不足禁用且不扣费，筹码不可为负。对手弃牌则宣告者收现有底池与10赏金，双方背面继续封存。',
 '允许在看到公开正面后用双面声明逼退对方。登记双面钓弃不创造筹码；只有真实双面获胜或使对手弃牌、且本人净获利，才留下破局记录。对方仍可跟注揭穿。',
 '每手最多一次烧1匹斯，私看对手当前背面精确数字；只能在择面或下注期使用。禁烧、无币、重复或封盘不扣费。普通正面摊牌不公开未参与的背面，弃牌不揭赢家背面。',
] as const;
export const DOUBLE_QUICK_LOOK:QuickLookCard={gameId:'doubleSidedPoker',name:'双面扑克',kind:'death',goal:'八手比筹码，双面豪赌有额外赔款。',steps:[{icon:'①',text:'看正面选对决面'},{icon:'②',text:'下注或宣告双面'},{icon:'③',text:'摊牌核对两面'}],example:{left:'己方8／7',right:'对方所选6',outcome:'双面全胜收池加10；任一面平负赔双池。'}};
export const DOUBLE_LOOPHOLE:LoopholeDefinition={id:'doubleSidedPoker',gameId:'doubleSidedPoker',name:'双面钓弃',clauseId:'doubleSidedPoker:clause-7',clue:'“正面的数都看得见，另一面谁敢担保？可要是跟下来，你就得把两面都摊开。”',operation:'下注前登记，再以正常双面宣告造成对手弃牌或两面实胜，只有真实净获利才记破局。',cost:'登记不收费；双面筹码与赔款准备金照常锁定。'};
export const DOUBLE_RULEBOOK:RulebookDefinition={gameId:'doubleSidedPoker',name:'双面扑克',kind:'death',clauses:DOUBLE_RULES.map((text,i)=>({id:`doubleSidedPoker:clause-${i+1}`,code:`条款 ${String(i+1).padStart(2,'0')}`,text,isLoopholeClause:i===6,...(i===6?{loopholeId:DOUBLE_LOOPHOLE.id}:{})}))};
export const DOUBLE_META:DeathGameMetadata={id:'doubleSidedPoker',name:'双面扑克',title:'双面扑克',kind:'DEATH_MATCH',minPlayers:2,maxPlayers:2,maxRounds:8,quickLook:DOUBLE_QUICK_LOOK,rules:DOUBLE_RULES,privileges:{DOUBLE_PEEK:{limit:8,description:'每手一次，私读对方背面精确数字'}}};
