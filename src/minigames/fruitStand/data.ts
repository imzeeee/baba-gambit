import type {MainGameMetadata} from '../catalog';
import type {QuickLookCard} from '../../v31/quicklookData';
import type {RulebookDefinition,LoopholeDefinition} from '../../v3/intrigue/rulebookData';
export const FRUIT_NAMES={APPLE:'苹果',BANANA:'香蕉',MELON:'哈密瓜',GRAPE:'葡萄',WATERMELON:'西瓜'}as const;
export const FRUIT_RULES=[
 '4至8人经营4轮。4至5人用4种水果，6至8人用5种。每席开局公开持有两种不同销售权，每种开局由2至4席经营；资产从零累计，四轮总营收高者胜，同额按公开号。',
 '每轮每种水果固定10名顾客，商家分别暗报1000、2000、3000、4000或5000元。各席报价封存后同时结算；唯一最低价独占10人，并列最低价精确平分客流，其他商家零营收。',
 '营收为最低单价乘10再除最低价商家数，以约分数精确记账，不舍入。例如三家同报5000，每家营收50000/3元，不凭空增减。',
 '每席每轮可公开喊话一次：邀请同果商家5000元高价联盟，或发出压价威胁。响应名单只表示公开承诺，报价仍可背离；联盟内低价抢走客流构成背刺。',
 '每席整局各有一次Secret与一次Change，独立使用、不互斥。Secret指定本人一种水果，封存该轮该果成交价、赢家与他人营收，仅本人知道自己进账；受影响累计资产持续遮蔽，终局只可公开排名，封存历史不解密。',
 'Change将本人一种销售权换成未持有水果，始终保留两种不同销售权。2至4商家仅约束开局，换果后可改变各果人数。两技能同轮须先Change后Secret，先Secret则Change留到下轮。',
 '本人封价前每轮一次烧1匹斯，尽调一名同果对手已封存的该果报价，只知低档1000至2000／中档3000／高档4000至5000；未封价、不同果、禁烧、重复或匹斯不足均不扣费。',
 '规则不禁止先组成高价联盟、以Secret秘密压价独吞，再于次轮Change换果。登记后须真实压价独享客流才记破局；暗价与未公开收入不写入旁人履历，商家只凭本人情报、公开历史和已得档位决策。',
]as const;
export const FRUIT_QUICK:QuickLookCard={gameId:'fruitStand',name:'水果摊',kind:'main',goal:'四轮营收最高者胜。',steps:[{icon:'①',text:'两果先喊价结盟'},{icon:'②',text:'暗报千至五千元'},{icon:'③',text:'低价得客，同价均分'}],example:{left:'三家同报3000',right:'每家分10/3客',outcome:'各收10000元；隐价、换果各一次。'}};
export const FRUIT_LOOPHOLE:LoopholeDefinition={id:'fruitStand',gameId:'fruitStand',name:'隐价换摊',clauseId:'fruitStand:clause-8',clue:'“招牌能换，账款也能封。答应五千的人，可没抵押自己的摊位。”',operation:'先喊高价联盟并登记，在Secret下压价独享客流；次轮仍可Change换掉销售权。',cost:'盟友被挤走客流会记账；封存账款不会替你消除敌意。'};
export const FRUIT_BOOK:RulebookDefinition={gameId:'fruitStand',name:'水果摊',kind:'main',clauses:FRUIT_RULES.map((text,i)=>({id:`fruitStand:clause-${i+1}`,code:`条款 ${i+1}`,text,isLoopholeClause:i===7,...(i===7?{loopholeId:'fruitStand'}:{})}))};
export const FRUIT_META:MainGameMetadata={id:'fruitStand',name:'水果摊',title:'水果摊',kind:'MAIN_MATCH',minPlayers:4,maxPlayers:8,initialTempChips:0,maxWinners:1,reward:'PODIUM',breachScope:'NO_ATTACK',maxRounds:4,severeBreach:true,privileges:{FRUIT_DUE:{limit:4,perRound:true,description:'同果报价尽调：只读一名对手的该果价格档位'}},quickLook:FRUIT_QUICK,rules:FRUIT_RULES,ruleSummary:'四轮两果暗价，最低价平分10客流；Secret与Change整局各一次，隐价账款永久封存。',proposalTemplates:[]};
