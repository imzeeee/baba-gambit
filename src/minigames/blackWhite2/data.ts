import type {DeathGameMetadata} from '../catalog';
import type {QuickLookCard} from '../../v31/quicklookData';
import type {RulebookDefinition,LoopholeDefinition} from '../../v3/intrigue/rulebookData';
export const BW2_RULES:readonly string[]=[
 '两席各持99点秘密预算，最多9轮，先得5胜立即获胜。每轮按先后顺序封存0至本人余点的整数；不论胜负，投入立即永久扣除，可投0点。',
 '开局先手由局号确定并公示；其后上轮胜者先手，平局保留原先手。封存后不可撤销或改价。先手封存后，后手只看见黑白信号与预算灯档。',
 '投入0至9点亮黑信号，10点及以上亮白信号。每次支付后立即更新预算灯：80–99点亮5灯，60–79亮4灯，40–59亮3灯，20–39亮2灯，1–19亮1灯，0点全灭。',
 '双方封存后比较真实投入，严格较大者得1胜，同数双方均不加分。只公告胜者、黑白和灯档，不公告对方的精确投入与余点，终裁后同样保密。',
 '后手可在自己封存前烧1匹斯；先手须等对方也已封存、裁决前才可烧。每席每轮限1次，只获对方本轮投入四档之一：0–9、10–19、20–39、40以上。不透露精确值，不允许借此修改已封存投入。',
 '双方均封存后进入核验窗口，点击裁决才结算本轮。禁烧词条、匹斯不足、对方未封存、已查过或本轮已结算时，查询不扣费。自己的精确余点始终可查，对手只显示公开灯档。',
 '打满9轮后先比胜场；同胜比较秘密剩余点数，多者胜；仍同则第9轮胜者获胜。第9轮也平时按开局公示的终裁优先席定胜，不加赛、不返还已付点数，不公布秘密余额。',
 '灯档不等于本轮投入。允许在灯档边界仅支付少量点数制造降灯，以引出后手过度支付。封存前可登记控灯；本轮自己黑标降灯、对手白标赢轮时，实际以小额换取对手更高支出才记破局，不改原有胜点。',
];
export const BW2_QUICK:QuickLookCard={gameId:'blackWhite2',name:'黑与白II',kind:'death',goal:'99点争九轮，先得五胜。',steps:[{icon:'①',text:'先手暗付亮黑白灯档'},{icon:'②',text:'后手据灯档秘密跟价'},{icon:'③',text:'大数得一胜双方扣点'}],example:{left:'暗付8点',right:'暗付12点',outcome:'12胜；不公开敌数，同胜比秘密余点。'}};
export const BW2_LOOPHOLE:LoopholeDefinition={id:'blackWhite2',gameId:'blackWhite2',name:'临界控灯',clauseId:'blackWhite2:clause-8',clue:'“60到59，只花一点，灯却掉了一整档。后手看见的不是你的账。”',operation:'封存前登记控灯，在灯档临界用黑标降灯；实际引出对方白标夺轮、以少换其多付后记录破局。',cost:'登记不扣匹斯，不改变胜点，不返还投入。'};
export const BW2_META:DeathGameMetadata={id:'blackWhite2',name:'黑与白II',title:'黑与白II',kind:'DEATH_MATCH',minPlayers:2,maxPlayers:2,maxRounds:9,rules:BW2_RULES,quickLook:BW2_QUICK,privileges:{BW2_RANGE:{limit:9,description:'每轮一次，查已封存对手的四档投入区间'}}};
export const BW2_BOOK:RulebookDefinition={gameId:'blackWhite2',name:'黑与白II',kind:'death',clauses:BW2_RULES.map((text,i)=>({id:`blackWhite2:clause-${i+1}`,code:`条款 ${String(i+1).padStart(2,'0')}`,text,isLoopholeClause:i===7,...(i===7?{loopholeId:'blackWhite2'}:{})}))};
